import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Pencil, Share2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { useAccount } from "@/components/AccountProvider";
import { ConsentRequest } from "@/components/ConsentRequest";
import { Field, useBusy } from "@/components/forms";
import { Nav } from "@/components/Nav";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { ACCOUNT_TYPE_LABEL } from "@/lib/auth";
import { atUniversity, publicProfileUrl, type MyProfile } from "@/lib/profiles";
import { useMyProfile } from "@/lib/queries";
import { THEMES, useTheme } from "@/lib/theme";
import { isUnder14, validatePassword } from "@/lib/validators";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [{ title: "Настройки — NO FUTURE?" }, { name: "robots", content: "noindex" }],
  }),
  component: SettingsPage,
});

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="zine bg-card p-5">
      <h2 className="mb-4 font-heavy text-3xl">
        <span className="ransom">{title}</span>
      </h2>
      {children}
    </section>
  );
}

/** One "label: value" line. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex flex-wrap gap-x-2 text-sm">
      <span className="text-muted-foreground">{label}:</span>
      <b className="break-all">{children}</b>
    </p>
  );
}

function SettingsPage() {
  const [theme, setTheme] = useTheme();
  const { status, signOut } = useAccount();
  const me = useMyProfile();
  const email = useQuery({
    queryKey: ["email", status],
    queryFn: () => api.auth.myEmail(),
    enabled: status === "signedIn",
  });
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="font-heavy text-6xl">НАСТРОЙКИ</h1>

        <Card title="ПРОФИЛ">
          {me.data ? (
            <ProfileSettings me={me.data} email={email.data ?? null} />
          ) : (
            <p className="text-sm">{me.isError ? "Профилът не се зареди." : "Зареждам…"}</p>
          )}
        </Card>

        <Card title="ПАРОЛА">
          <PasswordForm />
        </Card>

        <Card title="ТЕМА">
          {/* One column per theme, so the buttons are equal and reach both edges of the card. */}
          <div
            className="grid w-full gap-3"
            style={{ gridTemplateColumns: `repeat(${THEMES.length}, minmax(0, 1fr))` }}
          >
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                aria-pressed={theme === t.id}
                className={`jitter w-full border-[3px] border-ink py-4 text-center font-heavy text-2xl transition-colors ${theme === t.id ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Card>

        <Card title="ТВОИТЕ ДАННИ">
          {me.data && <DataSettings me={me.data} />}
          <div className="mt-5 flex flex-wrap gap-4 border-t-[3px] border-ink pt-5">
            <button
              onClick={() => void signOut()}
              className="zine jitter bg-card px-4 py-2 font-heavy text-xl"
            >
              ИЗХОД
            </button>
            <button
              onClick={() => setDeleting(true)}
              className="border-[3px] border-destructive px-4 py-2 font-heavy text-xl text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
            >
              ИЗТРИЙ АКАУНТА
            </button>
          </div>
        </Card>

        {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
      </main>
    </div>
  );
}

function ProfileSettings({ me, email }: { me: MyProfile; email: string | null }) {
  const cache = useQueryClient();
  const [saving, setSaving] = useState(false);
  const s = me.student;
  const o = me.organizer;
  const hiddenForAge = s != null && isUnder14(s.birthDate, new Date()) && !s.consentGranted;
  const type = s && atUniversity(s) ? "студент" : ACCOUNT_TYPE_LABEL[me.type];

  async function setPublic(v: boolean) {
    setSaving(true);
    try {
      await api.profiles.updateMine({ isPublic: v });
      await cache.invalidateQueries({ queryKey: ["me"] });
      toast.success(v ? "Профилът ти е публичен." : "Профилът ти е скрит.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicProfileUrl(me.username, window.location.origin));
      toast.success("Линкът е копиран.");
    } catch {
      toast.error("Браузърът не позволи копиране.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Row label="Имейл">{email ?? "…"}</Row>
        <Row label="Потребителско име">@{me.username}</Row>
        <Row label="Тип акаунт">{type}</Row>
        {o && (
          <Row label="Проверка на организацията">
            {o.verificationStatus === "verified"
              ? "потвърдена"
              : o.verificationStatus === "rejected"
                ? "отказана"
                : "чака проверка"}
          </Row>
        )}
      </div>

      {s && (
        <div>
          <label className="flex items-center gap-3">
            <Switch
              checked={s.isPublic}
              disabled={saving}
              onCheckedChange={(v) => void setPublic(v)}
            />
            <span className="font-bold">
              {s.isPublic ? "Профилът ти е публичен" : "Профилът ти е скрит"}
            </span>
          </label>
          <p className="mt-1 text-sm text-muted-foreground">
            {s.isPublic
              ? "Всеки с линка вижда името, снимката, „За мен“, училището, интересите и значките ти."
              : "Само ти виждаш профила си. Линкът към него не работи за другите."}
          </p>
          {hiddenForAge && (
            <div className="zine mt-3 space-y-3 bg-accent p-3 text-accent-foreground">
              <p className="text-sm">
                Под 14 г.: профилът остава скрит, докато родител не даде съгласие. Въведи имейла му
                и ще му пратим линк.
              </p>
              <ConsentRequest />
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Link
          to="/profile"
          className="jitter flex items-center gap-2 border-[3px] border-ink px-3 py-1 font-heavy text-lg"
        >
          <Pencil className="h-4 w-4" />
          РЕДАКТИРАЙ ПРОФИЛА
        </Link>
        <button
          onClick={() => void copyLink()}
          className="jitter flex items-center gap-2 border-[3px] border-ink px-3 py-1 font-heavy text-lg"
        >
          <Share2 className="h-4 w-4" />
          КОПИРАЙ ЛИНК
        </button>
      </div>
    </div>
  );
}

function PasswordForm() {
  const { busy, run } = useBusy();
  const [errors, setErrors] = useState<
    Partial<Record<"current" | "next" | "repeat", string | undefined>>
  >({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const current = String(d.get("current") ?? "");
    const next = String(d.get("next") ?? "");
    const repeat = String(d.get("repeat") ?? "");
    const errs = {
      current: current ? undefined : "Въведи сегашната парола.",
      next: validatePassword(next) ?? undefined,
      repeat: next === repeat ? undefined : "Паролите не съвпадат.",
    };
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    await run(async () => {
      await api.auth.changePassword(current, next);
      form.reset();
      toast.success("Паролата е сменена.");
    });
  }

  return (
    <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
      <Field
        label="Сегашна парола"
        name="current"
        type="password"
        autoComplete="current-password"
        error={errors.current}
      />
      <Field
        label="Нова парола"
        name="next"
        type="password"
        autoComplete="new-password"
        error={errors.next}
      />
      <Field
        label="Повтори новата парола"
        name="repeat"
        type="password"
        autoComplete="new-password"
        error={errors.repeat}
      />
      <button
        type="submit"
        disabled={busy}
        className="zine jitter bg-secondary px-4 py-2 font-heavy text-xl text-secondary-foreground disabled:opacity-50"
      >
        {busy ? "СМЕНЯМ…" : "СМЕНИ ПАРОЛАТА"}
      </button>
    </form>
  );
}

function DataSettings({ me }: { me: MyProfile }) {
  const s = me.student;
  const under14 = s != null && isUnder14(s.birthDate, new Date());
  return (
    <div className="space-y-3 text-sm">
      <p>
        Имейлът и датата на раждане не се показват на никого. Датата ни трябва само за да знаем дали
        е нужно съгласие от родител.
      </p>
      {s && under14 && (
        <Row label="Съгласие от родител">
          {s.consentGranted ? "дадено" : "още чакаме — профилът е скрит дотогава"}
        </Row>
      )}
      <p className="text-muted-foreground">
        Изтриването на акаунта маха профила, значките и запазените обяви завинаги.
      </p>
      <p className="flex flex-wrap gap-x-4">
        <Link to="/terms" className="font-bold underline">
          Условия за ползване
        </Link>
        <Link to="/privacy" className="font-bold underline">
          Политика за личните данни
        </Link>
      </p>
    </div>
  );
}

/** Deleting is forever, so it asks for the word ИЗТРИЙ. */
function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { deleteAccount } = useAccount();
  const navigate = useNavigate();
  const { busy, run } = useBusy();
  const [word, setWord] = useState("");
  const ok = word.trim() === "ИЗТРИЙ";
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="border-[3px] border-ink bg-card">
        <DialogHeader>
          <DialogTitle className="font-heavy text-3xl">ИЗТРИВАНЕ НА АКАУНТА</DialogTitle>
          <DialogDescription>
            Профилът, постиженията и всичко, което си запазил(а), се изтриват завинаги. Това не може
            да се върне.
          </DialogDescription>
        </DialogHeader>
        <label className="block text-sm font-bold">
          Напиши ИЗТРИЙ, за да потвърдиш:
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            className="mt-1 w-full border-[3px] border-ink bg-background p-3 outline-none"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="border-[3px] border-ink px-4 py-2 font-heavy text-lg"
          >
            ОТКАЗ
          </button>
          <button
            disabled={!ok || busy}
            onClick={() =>
              void run(async () => {
                await deleteAccount();
                await navigate({ to: "/" });
              })
            }
            className="bg-destructive px-4 py-2 font-heavy text-lg text-destructive-foreground transition-opacity disabled:opacity-40"
          >
            {busy ? "ИЗТРИВАМ…" : "ИЗТРИЙ ЗАВИНАГИ"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
