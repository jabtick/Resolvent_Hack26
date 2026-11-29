// The organizer's form for a new item (from the calendar) or for editing one of
// their own (from /dashboard). Publishing needs a verified org;
// the database enforces that too, this only hides the option.
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { inputClass, useBusy } from "@/components/forms";
import { backdrop as backdropClass } from "@/components/oppColors";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import {
  OPP_IMAGE_ACCEPT,
  OPP_TYPE_LABEL,
  OPP_TYPES,
  toLocalInput,
  validateOppImage,
  type Backdrop,
  type EditableOpp,
  type OppType,
} from "@/lib/opps";
import { useRefreshOpps, useTags } from "@/lib/queries";

type Props = {
  verified: boolean;
  /** Edit this item; leave out for a new one. */
  editId?: string | undefined;
  onClose: () => void;
};

export function OppDialog({ verified, editId, onClose }: Props) {
  const existing = useQuery({
    queryKey: ["oppEdit", editId],
    queryFn: () => api.opps.getForEdit(editId!),
    enabled: !!editId,
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-[3px] border-ink bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-heavy text-4xl">
            {editId ? "ПРОМЕНИ ОБЯВАТА" : "НОВА ОБЯВА"}
          </DialogTitle>
          <DialogDescription>
            {verified
              ? "Организацията ти е проверена — можеш да публикуваш."
              : "Организацията ти чака проверка. Дотогава обявите ти остават чернови."}
          </DialogDescription>
        </DialogHeader>
        {!editId ? (
          <OppForm verified={verified} onClose={onClose} />
        ) : existing.isPending ? (
          <div className="h-64 animate-pulse bg-muted" aria-busy="true" />
        ) : existing.isError || !existing.data ? (
          <p role="alert">Обявата не се зареди или не е твоя.</p>
        ) : (
          <OppForm verified={verified} initial={existing.data} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function OppForm({
  verified,
  initial,
  onClose,
}: {
  verified: boolean;
  initial?: EditableOpp | undefined;
  onClose: () => void;
}) {
  const refresh = useRefreshOpps();
  const tags = useTags();
  const { busy, run } = useBusy();
  const [error, setError] = useState<string | null>(null);
  const [tagIds, setTagIds] = useState<number[]>(initial?.tagIds ?? []);
  // Which button was pressed, so only that one says "…" while saving.
  const [saving, setSaving] = useState<"publish" | "draft" | null>(null);
  // Picture: a newly picked file (uploaded on save), or the saved URL, or none.
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.imageUrl ?? null);
  const [imageBackdrop, setImageBackdrop] = useState<Backdrop>(initial?.imageBackdrop ?? "light");
  const preview = useObjectUrl(file) ?? imageUrl;

  function pick(f: File | undefined) {
    if (!f) return;
    const problem = validateOppImage(f);
    if (problem) return setError(problem);
    setError(null);
    setFile(f);
  }

  function flip(id: number) {
    setTagIds((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? "").trim();
    const iso = (k: string) => (get(k) ? new Date(get(k)).toISOString() : null);
    if (!get("title")) return setError("Въведи заглавие.");
    if (get("title").length > 200) return setError("Заглавието е до 200 знака.");
    setError(null);
    // Two submit buttons: "publish" and "draft". Enter in a field counts as the first one.
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const publish = canPublish && (submitter?.getAttribute("value") ?? "publish") === "publish";
    setSaving(publish ? "publish" : "draft");
    await run(async () => {
      const old = initial?.imageUrl ?? null;
      const uploaded = file ? await api.opps.uploadImage(file) : null;
      const finalUrl = uploaded ?? imageUrl;
      const p = {
        title: get("title"),
        type: get("type") as OppType,
        city: get("city") || null,
        online: d.get("online") === "on",
        startsAt: iso("startsAt"),
        deadlineAt: iso("deadlineAt"),
        description: get("description"),
        externalUrl: get("externalUrl") || null,
        publish,
        tagIds,
        imageUrl: finalUrl,
        imageBackdrop,
      };
      try {
        if (initial) await api.opps.update(initial.id, p);
        else await api.opps.create(p);
      } catch (err) {
        if (uploaded) void api.opps.removeImage(uploaded).catch(() => {});
        throw err;
      }
      // The old picture was replaced or removed: delete its file (best effort).
      if (old && old !== finalUrl) void api.opps.removeImage(old).catch(() => {});
      await refresh();
      toast.success(
        publish
          ? wasPublished
            ? "Промените са запазени"
            : "Публикувано"
          : wasPublished
            ? "Обявата е свалена — вече е чернова"
            : "Запазено като чернова",
      );
      onClose();
    });
    setSaving(null);
  }

  // The database lets only verified orgs save a published item, so an org that lost
  // verification (e.g. renamed) turns it back into a draft by saving.
  const canPublish = verified;
  const wasPublished = initial?.status === "published";
  const willUnpublish = !verified && wasPublished;
  // Keep a type the form no longer offers (open_day, …) selectable for old items.
  const types =
    initial && !OPP_TYPES.includes(initial.type) ? [...OPP_TYPES, initial.type] : OPP_TYPES;

  return (
    <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
      <label className="block text-sm font-bold">
        Заглавие
        <input name="title" defaultValue={initial?.title} className={inputClass} />
      </label>
      <label className="block text-sm font-bold">
        Вид
        <select name="type" defaultValue={initial?.type ?? "competition"} className={inputClass}>
          {types.map((t) => (
            <option key={t} value={t}>
              {OPP_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-bold">
          Начало
          <input
            name="startsAt"
            type="datetime-local"
            defaultValue={toLocalInput(initial?.startsAt ?? null)}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-bold">
          Край на записване
          <input
            name="deadlineAt"
            type="datetime-local"
            defaultValue={toLocalInput(initial?.deadlineAt ?? null)}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm font-bold">
        Град
        <input name="city" defaultValue={initial?.city ?? ""} className={inputClass} />
      </label>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input
          name="online"
          type="checkbox"
          defaultChecked={initial?.online}
          className="h-5 w-5 accent-[var(--primary)]"
        />
        Онлайн
      </label>
      <label className="block text-sm font-bold">
        Линк за кандидатстване
        <input
          name="externalUrl"
          type="url"
          placeholder="https://"
          defaultValue={initial?.externalUrl ?? ""}
          className={inputClass}
        />
      </label>
      <fieldset>
        <legend className="text-sm font-bold">Снимка / лого</legend>
        <p className="text-xs text-muted-foreground">
          Показва се като фон на обявата във фийда. JPG, PNG или WebP, до 2 MB.
        </p>
        <div className="mt-2 flex flex-wrap items-start gap-3">
          <div
            className={`grid aspect-[4/3] w-40 shrink-0 place-items-center overflow-hidden border-[3px] border-ink ${backdropClass[imageBackdrop]}`}
          >
            {preview ? (
              <img src={preview} alt="" className="h-[70%] w-[84%] object-contain" />
            ) : (
              <ImagePlus className="h-8 w-8 opacity-40" aria-hidden />
            )}
          </div>
          <div className="space-y-2">
            <label className="jitter inline-flex cursor-pointer items-center gap-2 border-[3px] border-ink bg-card px-3 py-1 font-heavy text-lg focus-within:shadow-brutal-pink">
              <ImagePlus className="h-4 w-4" />
              {preview ? "СМЕНИ" : "ИЗБЕРИ СНИМКА"}
              <input
                type="file"
                accept={OPP_IMAGE_ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {preview && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setImageUrl(null);
                }}
                className="flex items-center gap-1 text-sm font-bold underline"
              >
                <Trash2 className="h-4 w-4" /> махни снимката
              </button>
            )}
            <div role="radiogroup" aria-label="Фон зад снимката" className="flex gap-2">
              {(
                [
                  ["light", "СВЕТЪЛ ФОН"],
                  ["dark", "ТЪМЕН ФОН"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={imageBackdrop === v}
                  onClick={() => setImageBackdrop(v)}
                  className={`border-2 border-ink px-2 py-0.5 text-sm font-bold ${imageBackdrop === v ? "bg-ink text-paper" : "bg-card"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </fieldset>
      <label className="block text-sm font-bold">
        Описание
        <textarea
          name="description"
          rows={4}
          defaultValue={initial?.description}
          className={inputClass}
        />
      </label>
      <fieldset>
        <legend className="text-sm font-bold">
          Тагове {tagIds.length > 0 && <span className="font-normal">({tagIds.length})</span>}
        </legend>
        {tags.isPending ? (
          <div className="mt-1 h-20 animate-pulse bg-muted" aria-busy="true" />
        ) : tags.isError ? (
          <p className="mt-1 text-sm">Таговете не се заредиха.</p>
        ) : (
          <div className="mt-1 flex max-h-40 flex-wrap gap-2 overflow-y-auto border-[3px] border-ink p-2">
            {(tags.data ?? []).map((t) => {
              const on = tagIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => flip(t.id)}
                  className={`border-2 border-ink px-2 py-0.5 text-sm font-bold ${on ? "bg-ink text-paper" : "bg-card"}`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      {initial && canPublish && (
        <p className="text-sm text-muted-foreground">
          {wasPublished
            ? "Обявата е публикувана и се вижда във фийда."
            : "Обявата е чернова — вижда я само твоята организация."}
        </p>
      )}
      {willUnpublish && (
        <p className="bg-accent p-2 text-sm font-bold">
          Организацията ти вече не е проверена — след запазване обявата става чернова.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="border-[3px] border-ink px-4 py-2 font-heavy text-lg"
        >
          ОТКАЗ
        </button>
        {canPublish ? (
          <>
            {/* The main action comes first in the DOM, so Enter in a field does it. */}
            <button
              type="submit"
              value="publish"
              disabled={busy}
              className="zine-pink jitter order-last bg-ink px-4 py-2 font-heavy text-lg text-paper"
            >
              {saving === "publish"
                ? "ЗАПАЗВАМ…"
                : wasPublished
                  ? "ЗАПАЗИ ПРОМЕНИТЕ"
                  : "ПУБЛИКУВАЙ"}
            </button>
            <button
              type="submit"
              value="draft"
              disabled={busy}
              className="border-[3px] border-ink bg-card px-4 py-2 font-heavy text-lg"
            >
              {saving === "draft"
                ? "ЗАПАЗВАМ…"
                : wasPublished
                  ? "СВАЛИ В ЧЕРНОВА"
                  : "ЗАПАЗИ ЧЕРНОВА"}
            </button>
          </>
        ) : (
          <button
            type="submit"
            value="draft"
            disabled={busy}
            className="zine-pink jitter bg-ink px-4 py-2 font-heavy text-lg text-paper"
          >
            {busy ? "ЗАПАЗВАМ…" : "ЗАПАЗИ ЧЕРНОВА"}
          </button>
        )}
      </div>
    </form>
  );
}

/** A preview URL for a picked file, freed again when the file changes. */
function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}
