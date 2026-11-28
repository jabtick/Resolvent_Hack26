import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { inputClass, useBusy } from "@/components/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import {
  type ParsedResults,
  parseResults,
  parseTyped,
  readSheet,
  type ResultRow,
} from "@/lib/results";

type Line = { name: string; email: string; rank: string };
const empty = (): Line => ({ name: "", email: "", rank: "" });
const toLine = (r: ResultRow): Line => ({
  name: r.full_name,
  email: r.email ?? "",
  rank: r.rank == null ? "" : String(r.rank),
});

/**
 * The final ranking of one of my published items: typed in the site (default) or from an
 * Excel/CSV file. Saving replaces the previous ranking and gives out the badges.
 */
export function ResultsDialog({
  opp,
  onClose,
}: {
  opp: { id: string; title: string };
  onClose: () => void;
}) {
  const { busy, run } = useBusy();
  const [mode, setMode] = useState<"type" | "file">("type");
  const saved = useQuery({
    queryKey: ["results", opp.id],
    queryFn: () => api.results.listForOpp(opp.id),
  });
  const [lines, setLines] = useState<Line[]>([empty(), empty(), empty()]);
  useEffect(() => {
    if (saved.data?.length) setLines(saved.data.map(toLine));
  }, [saved.data]);

  const [file, setFile] = useState<string | null>(null);
  const [fromFile, setFromFile] = useState<ParsedResults | null>(null);
  const [reading, setReading] = useState(false);

  const typed = parseTyped(lines);
  const parsed: ParsedResults | null = mode === "type" ? typed : fromFile;
  const ok = parsed != null && parsed.rows.length > 0 && parsed.errors.length === 0;

  const set = (i: number, k: keyof Line, v: string) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  async function pick(f: File | undefined) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setFromFile({ rows: [], errors: ["Файлът е над 5 MB."] });
      return;
    }
    setFile(f.name);
    setReading(true);
    try {
      setFromFile(parseResults(await readSheet(f)));
    } catch {
      setFromFile({
        rows: [],
        errors: ["Файлът не може да се прочете. Запази го като .xlsx или .csv."],
      });
    } finally {
      setReading(false);
    }
  }

  async function save() {
    if (!ok) return;
    await run(async () => {
      try {
        const s = await api.results.upload(opp.id, parsed.rows);
        toast.success(
          `Класирането е запазено: ${s.total} участници, ${s.badges} получиха значка сега. Останалите я получават, щом си направят профил.`,
        );
        onClose();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
      }
    });
  }

  const tab = (on: boolean) =>
    `border-[3px] border-ink px-3 py-1 font-heavy text-lg ${on ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`;

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-[3px] border-ink bg-card sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heavy text-3xl">КРАЙНО КЛАСИРАНЕ</DialogTitle>
          <DialogDescription>
            {opp.title}. Място 1, 2, 3 дава значка за място; празно — за участие. Запазването заменя
            предишното класиране.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2" role="tablist">
          <button
            role="tab"
            aria-selected={mode === "type"}
            onClick={() => setMode("type")}
            className={tab(mode === "type")}
          >
            ВЪВЕДИ ТУК
          </button>
          <button
            role="tab"
            aria-selected={mode === "file"}
            onClick={() => setMode("file")}
            className={tab(mode === "file")}
          >
            ОТ EXCEL
          </button>
        </div>

        {mode === "type" ? (
          saved.isPending ? (
            <div className="zine h-32 animate-pulse bg-muted" aria-busy="true" />
          ) : (
            <div className="space-y-2">
              <div className="hidden grid-cols-[4.5rem_1fr_1fr_2rem] gap-2 text-sm font-bold sm:grid">
                <span>Място</span>
                <span>Име</span>
                <span>Имейл</span>
              </div>
              {lines.map((l, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[4.5rem_1fr_2rem] gap-2 sm:grid-cols-[4.5rem_1fr_1fr_2rem]"
                >
                  <input
                    aria-label={`Място, ред ${i + 1}`}
                    inputMode="numeric"
                    placeholder="—"
                    value={l.rank}
                    onChange={(e) => set(i, "rank", e.target.value)}
                    className={inputClass}
                  />
                  <input
                    aria-label={`Име, ред ${i + 1}`}
                    placeholder="Име и фамилия"
                    value={l.name}
                    onChange={(e) => set(i, "name", e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [empty()]))
                    }
                    className="self-center justify-self-center sm:order-last"
                    aria-label={`Махни ред ${i + 1}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                  <input
                    aria-label={`Имейл, ред ${i + 1}`}
                    type="email"
                    placeholder="имейл"
                    value={l.email}
                    onChange={(e) => set(i, "email", e.target.value)}
                    className={`${inputClass} col-span-3 sm:col-span-1`}
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setLines((ls) => [...ls, empty()])}
                className="jitter flex items-center gap-1 border-[3px] border-ink px-3 py-1 font-heavy"
              >
                <Plus className="size-4" />
                ДОБАВИ УЧАСТНИК
              </button>
            </div>
          )
        ) : (
          <>
            <p className="text-sm">
              Файл .xlsx или .csv с колони <b>Име</b>, <b>Имейл</b> и по желание <b>Място</b>.
            </p>
            <label className="zine jitter flex cursor-pointer items-center justify-center gap-2 bg-secondary px-4 py-3 font-heavy text-xl text-secondary-foreground">
              <FileSpreadsheet className="size-5" />
              {file ? `ДРУГ ФАЙЛ (${file})` : "ИЗБЕРИ ФАЙЛ"}
              <input
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="sr-only"
                onChange={(e) => void pick(e.target.files?.[0])}
              />
            </label>
            {reading && <p className="text-sm">Чета файла…</p>}
            {fromFile && fromFile.rows.length > 0 && (
              <p className="text-sm font-bold">{fromFile.rows.length} участници във файла.</p>
            )}
          </>
        )}

        {parsed &&
          parsed.errors.length > 0 &&
          (mode === "file" || lines.some((l) => l.name || l.email || l.rank)) && (
            <div className="zine bg-accent p-3 text-sm text-accent-foreground" role="alert">
              <p className="mb-1 font-bold">Оправи това:</p>
              <ul className="list-disc pl-5">
                {parsed.errors.slice(0, 10).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {parsed.errors.length > 10 && <p>…и още {parsed.errors.length - 10}.</p>}
            </div>
          )}

        <p className="text-xs text-muted-foreground">
          Значка получава ученик с профил и потвърден имейл, същият като тук. Имената и имейлите
          вижда само ти.
        </p>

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
            type="button"
            onClick={() => void save()}
            disabled={!ok || busy}
            className="zine-pink jitter bg-ink px-4 py-2 font-heavy text-lg text-paper disabled:opacity-50"
          >
            {busy ? "ЗАПАЗВАМ…" : "ЗАПАЗИ И РАЗДАЙ ЗНАЧКИ"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
