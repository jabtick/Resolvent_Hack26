import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Clock, FileSpreadsheet, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useBusy } from "@/components/forms";
import { Nav } from "@/components/Nav";
import { OppDialog } from "@/components/OppDialog";
import { ResultsDialog } from "@/components/ResultsDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { inDays, summarize } from "@/lib/dashboard";
import { formatWhen, OPP_TYPE_LABEL, type OppStat } from "@/lib/opps";
import { useMyProfile, useMyStats, useRefreshOpps } from "@/lib/queries";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [{ title: "Табло — NO FUTURE?" }, { name: "robots", content: "noindex" }],
  }),
  component: DashboardPage,
});

const STATUS_LABEL = { published: "публикувана", draft: "чернова", archived: "архив" } as const;
type Filter = "all" | OppStat["status"];
const FILTERS: [Filter, string][] = [
  ["all", "Всички"],
  ["published", "Публикувани"],
  ["draft", "Чернови"],
  ["archived", "Архив"],
];

const VERIFICATION = {
  verified: null,
  pending: "Организацията ти чака проверка. Дотогава обявите ти се пазят като чернови.",
  rejected: "Проверката на организацията е отказана. Пиши ни, за да я прегледаме пак.",
} as const;

function DashboardPage() {
  const me = useMyProfile();
  const org = me.data?.organizer ?? null;
  const [adding, setAdding] = useState(false);

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-hand text-2xl text-primary">как вървят обявите ти</p>
            <h1 className="font-heavy text-6xl">
              <span className="ransom">ТАБЛО</span>
            </h1>
            {org && <p className="mt-1 font-bold">{org.orgName}</p>}
          </div>
          {org && (
            <button
              onClick={() => setAdding(true)}
              className="zine jitter flex h-12 items-center gap-2 bg-secondary px-4 font-heavy text-2xl text-secondary-foreground"
            >
              <Plus />
              НОВА ОБЯВА
            </button>
          )}
        </div>

        {me.isPending ? (
          <div className="zine h-40 animate-pulse bg-muted" aria-busy="true" />
        ) : !org ? (
          <p className="zine bg-card p-6 text-lg">
            Таблото е за организатори.{" "}
            <Link to="/" className="font-bold underline">
              Към фийда
            </Link>
          </p>
        ) : (
          <>
            {VERIFICATION[org.verificationStatus] && (
              <p className="zine mb-6 bg-accent p-4 text-accent-foreground">
                {VERIFICATION[org.verificationStatus]}
              </p>
            )}
            <Board verified={org.verificationStatus === "verified"} />
          </>
        )}

        {adding && org && (
          <OppDialog
            verified={org.verificationStatus === "verified"}
            onClose={() => setAdding(false)}
          />
        )}
      </main>
    </div>
  );
}

function Board({ verified }: { verified: boolean }) {
  const stats = useMyStats(true);
  const rows = useMemo(() => stats.data ?? [], [stats.data]);
  const s = useMemo(() => summarize(rows), [rows]);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<OppStat | null>(null);
  const [results, setResults] = useState<OppStat | null>(null);

  if (stats.isPending) {
    return <div className="zine h-64 animate-pulse bg-muted" aria-busy="true" />;
  }
  if (stats.isError) {
    return (
      <p className="zine bg-card p-4" role="alert">
        Таблото не се зареди.{" "}
        <button onClick={() => void stats.refetch()} className="font-bold underline">
          Пак
        </button>
      </p>
    );
  }

  const tiles = [
    { n: s.published, label: "публикувани", cls: "bg-accent text-accent-foreground" },
    { n: s.open, label: "със записване", cls: "bg-card" },
    { n: s.drafts, label: "чернови", cls: "bg-card" },
    { n: s.saves, label: "запазвания", cls: "bg-primary text-primary-foreground" },
  ];
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const maxSaves = Math.max(1, ...s.mostSaved.map((r) => r.saves));

  return (
    <div className="space-y-10">
      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={`zine flex flex-col gap-1 px-5 py-4 ${t.cls}`}>
            <span className="font-heavy text-5xl leading-none">{t.n}</span>
            <span className="font-hand text-2xl leading-none">{t.label}</span>
          </div>
        ))}
      </div>

      {!rows.length ? (
        <p className="zine bg-card p-6 font-hand text-2xl">
          Още нямаш обяви. Натисни „НОВА ОБЯВА“ горе вдясно.
        </p>
      ) : (
        <>
          <div className="grid gap-8 lg:grid-cols-2">
            {/* Next deadlines and starts */}
            <section>
              <h2 className="mb-4 font-heavy text-3xl">ПРЕДСТОИ</h2>
              {s.upcoming.length ? (
                <ul className="zine divide-y-[3px] divide-ink bg-card">
                  {s.upcoming.map((e) => (
                    <li key={`${e.id}-${e.kind}`} className="flex items-center gap-3 p-3">
                      {e.kind === "deadline" ? (
                        <Clock className="size-5 shrink-0 text-primary" aria-hidden />
                      ) : (
                        <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden />
                      )}
                      <div className="min-w-0 flex-1">
                        <Link
                          to="/opp/$id"
                          params={{ id: e.id }}
                          className="block truncate font-bold hover:text-primary"
                        >
                          {e.title}
                        </Link>
                        <span className="text-sm text-muted-foreground">
                          {e.kind === "deadline" ? "Край на записване" : "Начало на събитие"}{" "}
                          {formatWhen(e.at)}
                        </span>
                      </div>
                      <span className="shrink-0 font-heavy">{inDays(e.at)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="zine bg-card p-4 text-sm">
                  Няма предстоящи срокове или събития в публикуваните ти обяви.
                </p>
              )}
            </section>

            {/* Saves per item: one series, so no legend; the heading names it. */}
            <section>
              <h2 className="mb-4 font-heavy text-3xl">НАЙ-ЗАПАЗВАНИ</h2>
              {s.mostSaved.length ? (
                <ul className="zine space-y-3 bg-card p-4" aria-label="Запазвания по обява">
                  {s.mostSaved.map((r) => (
                    <li
                      key={r.id}
                      className="group"
                      title={`${r.title}: ${r.saves} ${r.saves === 1 ? "запазване" : "запазвания"}`}
                    >
                      <div className="mb-1 truncate text-sm font-bold">{r.title}</div>
                      <div className="flex items-center gap-2">
                        <div className="h-3 flex-1">
                          <div
                            className="h-full rounded-r-[4px] bg-primary transition-opacity group-hover:opacity-80"
                            style={{ width: `${(r.saves / maxSaves) * 100}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-heavy tabular-nums">{r.saves}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="zine bg-card p-4 text-sm">
                  Още никой не е запазил обява. Запазванията се появяват тук.
                </p>
              )}
            </section>
          </div>

          {/* All items */}
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heavy text-3xl">ОБЯВИ</h2>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Кои обяви">
                {FILTERS.map(([v, label]) => (
                  <button
                    key={v}
                    role="tab"
                    aria-selected={filter === v}
                    onClick={() => setFilter(v)}
                    className={`border-[3px] border-ink px-3 py-1 font-heavy text-lg transition-colors ${filter === v ? "bg-secondary text-secondary-foreground" : "bg-card hover:bg-accent"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {shown.length ? (
              <div className="zine overflow-x-auto bg-card">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b-[3px] border-ink font-heavy text-base">
                    <tr>
                      <th className="p-3">Обява</th>
                      <th className="p-3">Статус</th>
                      <th className="p-3">Край на записване</th>
                      <th className="p-3">Начало</th>
                      <th className="p-3 text-right">Запазвания</th>
                      <th className="p-3">
                        <span className="sr-only">Действия</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-ink/30">
                    {shown.map((r) => {
                      const closed = r.deadlineAt != null && new Date(r.deadlineAt) < new Date();
                      return (
                        <tr key={r.id}>
                          <td className="max-w-[18rem] p-3">
                            <Link
                              to="/opp/$id"
                              params={{ id: r.id }}
                              className="block truncate font-bold hover:text-primary"
                            >
                              {r.title}
                            </Link>
                            {r.type && (
                              <span className="text-muted-foreground">
                                {OPP_TYPE_LABEL[r.type]}
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className="border-2 border-ink px-2 text-xs font-bold uppercase">
                              {STATUS_LABEL[r.status]}
                            </span>
                          </td>
                          <td className="p-3 tabular-nums">
                            {r.deadlineAt ? (
                              <>
                                {formatWhen(new Date(r.deadlineAt))}
                                {closed && (
                                  <span className="text-muted-foreground"> (изтекъл)</span>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground">без срок</span>
                            )}
                          </td>
                          <td className="p-3 tabular-nums">
                            {r.startsAt ? formatWhen(new Date(r.startsAt)) : "—"}
                          </td>
                          <td className="p-3 text-right font-heavy tabular-nums">{r.saves}</td>
                          <td className="p-3">
                            <div className="flex justify-end gap-2">
                              {r.status === "published" && verified && (
                                <button
                                  type="button"
                                  onClick={() => setResults(r)}
                                  className="jitter border-2 border-ink p-1"
                                  aria-label={`Качи резултати за „${r.title}“`}
                                  title="Качи резултати (Excel)"
                                >
                                  <FileSpreadsheet className="size-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditing(r.id)}
                                className="jitter border-2 border-ink p-1"
                                aria-label={`Промени „${r.title}“`}
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(r)}
                                className="jitter border-2 border-ink p-1 text-destructive"
                                aria-label={`Изтрий „${r.title}“`}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="zine bg-card p-4 text-sm">Няма обяви в този изглед.</p>
            )}
          </section>
        </>
      )}

      {editing && (
        <OppDialog verified={verified} editId={editing} onClose={() => setEditing(null)} />
      )}
      {deleting && <DeleteDialog opp={deleting} onClose={() => setDeleting(null)} />}
      {results && <ResultsDialog opp={results} onClose={() => setResults(null)} />}
    </div>
  );
}

function DeleteDialog({ opp, onClose }: { opp: OppStat; onClose: () => void }) {
  const refresh = useRefreshOpps();
  const { busy, run } = useBusy();
  async function remove() {
    await run(async () => {
      await api.opps.remove(opp.id);
      await refresh();
      toast.success("Обявата е изтрита");
      onClose();
    });
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="border-[3px] border-ink bg-card">
        <DialogHeader>
          <DialogTitle className="font-heavy text-3xl">ИЗТРИЙ ОБЯВАТА?</DialogTitle>
          <DialogDescription>
            „{opp.title}“ изчезва от фийда завинаги
            {opp.saves > 0 ? `, и от запазените на ${opp.saves} души` : ""}. Това не може да се
            върне.
          </DialogDescription>
        </DialogHeader>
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
            onClick={() => void remove()}
            disabled={busy}
            className="bg-destructive px-4 py-2 font-heavy text-lg text-destructive-foreground"
          >
            {busy ? "ТРИЯ…" : "ИЗТРИЙ"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
