import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Share2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { inputClass, useBusy } from "@/components/forms";
import { InterestPicker } from "@/components/InterestPicker";
import { Nav } from "@/components/Nav";
import { ProfileHeader, Section } from "@/components/ProfileHeader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { ACCOUNT_TYPE_LABEL, ORG_TYPE_LABEL } from "@/lib/auth";
import { atUniversity, publicProfileUrl, type MyProfile, type ProfilePatch } from "@/lib/profiles";
import { summarize } from "@/lib/dashboard";
import { useInterestTags, useMyInterestIds, useMyProfile, useMyStats } from "@/lib/queries";
import { isUnder14, validateDisplayName, validateOrgName } from "@/lib/validators";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [{ title: "Моят профил — NO FUTURE?" }, { name: "robots", content: "noindex" }],
  }),
  component: Profile,
});

const VERIFICATION: Record<string, string> = {
  verified: "Организацията ти е проверена — можеш да публикуваш.",
  rejected: "Проверката на организацията е отказана. Пиши ни, за да я прегледаме пак.",
  pending: "Организацията ти чака проверка. Дотогава обявите ти остават чернови.",
};

function Profile() {
  const me = useMyProfile();
  const cache = useQueryClient();
  const [editing, setEditing] = useState(false);

  async function update(p: ProfilePatch, okMsg?: string) {
    try {
      await api.profiles.updateMine(p);
      await cache.invalidateQueries({ queryKey: ["me"] });
      if (p.interests) {
        await cache.invalidateQueries({ queryKey: ["interests"] });
        // Different interests mean a different "For you" feed.
        await cache.invalidateQueries({ queryKey: ["recommended"] });
      }
      if (okMsg) toast.success(okMsg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
    }
  }

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-8">
        {me.isPending ? (
          <div className="zine h-72 animate-pulse bg-muted" aria-busy="true" />
        ) : me.isError || !me.data ? (
          <div className="zine bg-card p-6" role="alert">
            <p>Профилът не се зареди.</p>
            <button
              onClick={() => void me.refetch()}
              className="zine-pink jitter mt-3 bg-ink px-4 py-2 font-heavy text-xl text-paper"
            >
              ПАК
            </button>
          </div>
        ) : (
          <Body me={me.data} onEdit={() => setEditing(true)} onUpdate={update} />
        )}
        {me.data && editing && (
          <EditDialog
            me={me.data}
            onClose={() => setEditing(false)}
            onSave={async (p) => {
              await update(p, "Профилът е запазен");
              setEditing(false);
            }}
          />
        )}
      </main>
    </div>
  );
}

function Body({
  me,
  onEdit,
  onUpdate,
}: {
  me: MyProfile;
  onEdit: () => void;
  onUpdate: (p: ProfilePatch) => Promise<void>;
}) {
  const s = me.student;
  const o = me.organizer;
  const cache = useQueryClient();
  const [avatarBusy, setAvatarBusy] = useState(false);

  async function avatar(action: () => Promise<void>, okMsg: string) {
    setAvatarBusy(true);
    try {
      await action();
      await cache.invalidateQueries({ queryKey: ["me"] });
      toast.success(okMsg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
    } finally {
      setAvatarBusy(false);
    }
  }

  const hiddenForAge = s != null && isUnder14(s.birthDate, new Date()) && !s.consentGranted;
  const subtitle = [
    `@${me.username}`,
    s && atUniversity(s) ? "студент" : ACCOUNT_TYPE_LABEL[me.type],
    s?.city,
  ]
    .filter(Boolean)
    .join(" · ");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicProfileUrl(me.username, window.location.origin));
      toast.success("Линкът е копиран.");
    } catch {
      toast.error("Браузърът не позволи копиране.");
    }
  }

  return (
    <>
      <ProfileHeader
        displayName={me.organizer?.orgName ?? me.displayName}
        subtitle={subtitle}
        avatarUrl={me.avatarUrl}
        avatarBusy={avatarBusy}
        onPickAvatar={(f) => void avatar(() => api.profiles.uploadAvatar(f), "Снимката е сменена.")}
        onRemoveAvatar={() => void avatar(() => api.profiles.removeAvatar(), "Снимката е махната.")}
        action={
          <button
            onClick={onEdit}
            className="zine jitter flex items-center gap-2 bg-secondary px-4 py-2 font-heavy text-xl text-secondary-foreground"
          >
            <Pencil className="h-5 w-5" />
            РЕДАКТИРАЙ
          </button>
        }
      >
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {s && (
            <label className="flex items-center gap-3">
              <Switch
                checked={s.isPublic}
                onCheckedChange={(v) => void onUpdate({ isPublic: v })}
              />
              <span>{s.isPublic ? "Профилът ти е публичен" : "Профилът ти е скрит"}</span>
            </label>
          )}
          <button
            onClick={() => void copyLink()}
            className="jitter flex items-center gap-2 border-[3px] border-ink px-3 py-1 font-heavy text-lg"
          >
            <Share2 className="h-4 w-4" />
            КОПИРАЙ ЛИНК
          </button>
        </div>
        {hiddenForAge && (
          <p className="zine mt-4 bg-accent p-3 text-sm text-accent-foreground">
            Под 14 г.: профилът остава скрит, докато родител не даде съгласие.{" "}
            <Link to="/settings" className="font-bold underline">
              Поискай съгласие
            </Link>
          </p>
        )}
      </ProfileHeader>
      {s && (
        <>
          <Section title="ЗА МЕН" text={s.bio} />
          <Section
            title={atUniversity(s) ? "УНИВЕРСИТЕТ" : "УЧИЛИЩЕ"}
            text={[s.school, s.grade ? `${s.grade} клас` : null].filter(Boolean).join(" · ")}
          />
          <MyInterests />
        </>
      )}
      {o && (
        <>
          <Section
            title="ОРГАНИЗАЦИЯ"
            text={[o.orgName, ORG_TYPE_LABEL[o.orgType], o.website].filter(Boolean).join(" · ")}
          />
          <Section title="ПРОВЕРКА" text={VERIFICATION[o.verificationStatus]} />
          <DashboardTeaser />
        </>
      )}
    </>
  );
}

/** The organizer's headline numbers; the full dashboard is at /dashboard. */
function DashboardTeaser() {
  const stats = useMyStats(true);
  const s = summarize(stats.data ?? []);
  const tiles = [
    { n: s.published, label: "публикувани", cls: "bg-accent" },
    { n: s.drafts, label: "чернови", cls: "bg-card" },
    { n: s.saves, label: "запазвания", cls: "bg-primary text-primary-foreground" },
  ];
  return (
    <section>
      <h2 className="mb-4 font-heavy text-3xl">
        <span className="ransom">ТАБЛО</span>
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        {stats.isPending ? (
          <div className="zine h-16 w-64 animate-pulse bg-muted" aria-busy="true" />
        ) : (
          tiles.map((t) => (
            <div key={t.label} className={`zine flex items-end gap-2 px-5 py-3 ${t.cls}`}>
              <span className="font-heavy text-4xl leading-none">{t.n}</span>
              <span className="font-hand text-2xl leading-none">{t.label}</span>
            </div>
          ))
        )}
        <Link
          to="/dashboard"
          className="zine jitter bg-secondary px-4 py-2 font-heavy text-xl text-secondary-foreground"
        >
          ОТВОРИ ТАБЛОТО →
        </Link>
      </div>
    </section>
  );
}

function MyInterests() {
  const ids = useMyInterestIds(true);
  const tags = useInterestTags();
  const names = (tags.data ?? []).filter((t) => ids.data?.includes(t.id)).map((t) => t.name);
  return (
    <section>
      <h2 className="mb-4 font-heavy text-3xl">
        <span className="ransom">ИНТЕРЕСИ</span>
      </h2>
      {names.length ? (
        <div className="flex flex-wrap gap-2">
          {names.map((n, i) => (
            <span
              key={n}
              className={`border-[3px] border-ink px-3 py-1 font-heavy text-xl text-secondary-foreground ${i % 2 ? "bg-secondary" : "bg-accent"}`}
            >
              {n}
            </span>
          ))}
        </div>
      ) : (
        !ids.isPending && (
          <p className="zine bg-card p-4 font-hand text-2xl">
            Още нямаш избрани интереси. Натисни „Редактирай“ и ги избери — по тях ти подреждаме
            обявите.
          </p>
        )
      )}
    </section>
  );
}

function EditDialog({
  me,
  onClose,
  onSave,
}: {
  me: MyProfile;
  onClose: () => void;
  onSave: (p: ProfilePatch) => Promise<void>;
}) {
  const { busy, run } = useBusy();
  const [error, setError] = useState<string | null>(null);
  const s = me.student;
  const o = me.organizer;
  const saved = useMyInterestIds(s != null);
  // null = the person hasn't touched the picker: keep what's saved.
  const [picked, setPicked] = useState<number[] | null>(null);
  const interests = picked ?? saved.data ?? [];
  // School pupils have a grade; university students don't (grade null — the feed relies on it).
  const [level, setLevel] = useState<"school" | "university">(
    s && atUniversity(s) ? "university" : "school",
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? "").trim();
    // Organizations have no person's name: their display name follows the org name.
    const name = o ? get("orgName") : get("displayName");
    const err = o ? validateOrgName(name) : validateDisplayName(name);
    const gradeText = get("grade");
    const grade = level === "school" && gradeText ? Number(gradeText) : null;
    if (err) return setError(err);
    // A pupil without a grade would count as a university student in the feed.
    if (
      s &&
      level === "school" &&
      !(grade != null && Number.isInteger(grade) && grade >= 1 && grade <= 12)
    )
      return setError("Въведи клас от 1 до 12.");
    if (s && get("bio").length > 1000) return setError("„За мен“ е до 1000 знака.");
    setError(null);
    const p: ProfilePatch = {};
    if (name !== me.displayName) p.displayName = name;
    if (s) {
      if (get("city") !== (s.city ?? "")) p.city = get("city");
      if (get("school") !== (s.school ?? "")) p.school = get("school");
      if (grade !== s.grade) p.grade = grade; // null clears it
      if (get("bio") !== (s.bio ?? "")) p.bio = get("bio");
      if (picked) p.interests = picked;
    }
    if (o) {
      if (get("orgName") !== o.orgName) p.orgName = get("orgName");
      if (get("website") !== (o.website ?? "")) p.website = get("website");
    }
    await run(() => onSave(p));
  }

  const field = (
    name: string,
    label: string,
    value: string | number | null | undefined,
    extra = {},
  ) => (
    <label className="block text-sm font-bold">
      {label}
      <input name={name} defaultValue={value ?? ""} className={inputClass} {...extra} />
    </label>
  );

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-[3px] border-ink bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-heavy text-4xl">НАПРАВИ ГО СВОЙ</DialogTitle>
          <DialogDescription>Промени каквото искаш. Празно поле маха стойността.</DialogDescription>
        </DialogHeader>
        <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
          {s && (
            <>
              {field("displayName", "Име", me.displayName)}
              {field("city", "Град", s.city)}
              <div className="text-sm font-bold">
                Уча в
                <div className="mt-1 flex gap-2" role="radiogroup" aria-label="Уча в">
                  {(
                    [
                      ["school", "Училище"],
                      ["university", "Университет"],
                    ] as const
                  ).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={level === v}
                      onClick={() => setLevel(v)}
                      className={`border-[3px] border-ink px-3 py-1 font-heavy text-lg transition-colors ${level === v ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {field("school", level === "school" ? "Училище" : "Университет", s.school)}
              {level === "school" &&
                field("grade", "Клас (1–12)", s.grade, { inputMode: "numeric" })}
              <label className="block text-sm font-bold">
                За мен
                <textarea name="bio" rows={4} defaultValue={s.bio ?? ""} className={inputClass} />
              </label>
              <InterestPicker value={interests} onChange={setPicked} />
            </>
          )}
          {o && (
            <>
              {field("orgName", "Име на организацията", o.orgName)}
              {o.verificationStatus === "verified" && (
                <p className="text-sm text-muted-foreground">
                  Смяна на името пуска организацията на нова проверка.
                </p>
              )}
              {field("website", "Уебсайт", o.website)}
            </>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="border-[3px] border-ink px-4 py-2 font-heavy text-lg"
            >
              ОТКАЗ
            </button>
            <button
              type="submit"
              disabled={busy}
              className="zine-pink jitter bg-ink px-4 py-2 font-heavy text-lg text-paper"
            >
              {busy ? "ЗАПАЗВАМ…" : "ЗАПАЗИ"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
