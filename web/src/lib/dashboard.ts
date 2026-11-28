// What the organizer dashboard shows, worked out from the organizer's own items
// (`api.opps.myStats`). Pure functions, so they are tested without a server.
import type { OppStat } from "./opps";

export type DashboardEvent = {
  id: string;
  title: string;
  kind: "deadline" | "start";
  at: Date;
};

export type DashboardSummary = {
  published: number;
  drafts: number;
  archived: number;
  /** Saves across all items. */
  saves: number;
  /** Published items whose registration is still open (deadline in the future or none). */
  open: number;
  /** The next deadlines and starts of published items, soonest first. */
  upcoming: DashboardEvent[];
  /** Items with at least one save, most saved first. */
  mostSaved: OppStat[];
};

export function summarize(rows: OppStat[], now = new Date(), limit = 5): DashboardSummary {
  const published = rows.filter((r) => r.status === "published");
  const upcoming: DashboardEvent[] = [];
  for (const r of published) {
    if (r.deadlineAt && new Date(r.deadlineAt) >= now)
      upcoming.push({ id: r.id, title: r.title, kind: "deadline", at: new Date(r.deadlineAt) });
    if (r.startsAt && new Date(r.startsAt) >= now)
      upcoming.push({ id: r.id, title: r.title, kind: "start", at: new Date(r.startsAt) });
  }
  upcoming.sort((a, b) => a.at.getTime() - b.at.getTime());
  return {
    published: published.length,
    drafts: rows.filter((r) => r.status === "draft").length,
    archived: rows.filter((r) => r.status === "archived").length,
    saves: rows.reduce((n, r) => n + r.saves, 0),
    open: published.filter((r) => !r.deadlineAt || new Date(r.deadlineAt) >= now).length,
    upcoming: upcoming.slice(0, limit),
    mostSaved: rows
      .filter((r) => r.saves > 0)
      .sort((a, b) => b.saves - a.saves || a.title.localeCompare(b.title, "bg"))
      .slice(0, limit),
  };
}

/** Whole days from `now` to `at`, for "след 3 дни"; 0 = today. */
export function daysUntil(at: Date, now = new Date()): number {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((day(at) - day(now)) / 86_400_000);
}

/** "днес", "утре", "след 3 дни". */
export function inDays(at: Date, now = new Date()): string {
  const n = daysUntil(at, now);
  if (n <= 0) return "днес";
  if (n === 1) return "утре";
  return `след ${n} дни`;
}
