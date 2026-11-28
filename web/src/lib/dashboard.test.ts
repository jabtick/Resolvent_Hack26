import { expect, it } from "vitest";

import { inDays, summarize } from "./dashboard";
import type { OppStat } from "./opps";

const now = new Date(2026, 10, 28, 12, 0);
const item = (p: Partial<OppStat> & Pick<OppStat, "id">): OppStat => ({
  title: p.id,
  status: "published",
  saves: 0,
  type: "competition",
  deadlineAt: null,
  startsAt: null,
  endsAt: null,
  ...p,
});

it("counts items by status, saves, and open registrations", () => {
  const s = summarize(
    [
      item({ id: "a", saves: 4, deadlineAt: new Date(2026, 11, 5).toISOString() }),
      item({ id: "b", saves: 1, deadlineAt: new Date(2026, 10, 1).toISOString() }), // closed
      item({ id: "c" }), // no deadline: open
      item({ id: "d", status: "draft", saves: 2 }),
      item({ id: "e", status: "archived" }),
    ],
    now,
  );
  expect(s).toMatchObject({ published: 3, drafts: 1, archived: 1, saves: 7, open: 2 });
});

it("upcoming: only published, only future, soonest first", () => {
  const s = summarize(
    [
      item({
        id: "a",
        deadlineAt: new Date(2026, 11, 5).toISOString(),
        startsAt: new Date(2026, 11, 1).toISOString(),
      }),
      item({ id: "past", deadlineAt: new Date(2026, 10, 1).toISOString() }),
      item({ id: "draft", status: "draft", deadlineAt: new Date(2026, 11, 2).toISOString() }),
    ],
    now,
  );
  expect(s.upcoming.map((e) => `${e.id}:${e.kind}`)).toEqual(["a:start", "a:deadline"]);
});

it("most saved: only items with saves, most first, capped", () => {
  const rows = [1, 5, 0, 3, 2, 4, 6].map((n, i) => item({ id: `i${i}`, saves: n }));
  expect(summarize(rows, now).mostSaved.map((r) => r.saves)).toEqual([6, 5, 4, 3, 2]);
});

it("in days", () => {
  expect(inDays(new Date(2026, 10, 28, 23, 0), now)).toBe("днес");
  expect(inDays(new Date(2026, 10, 29, 1, 0), now)).toBe("утре");
  expect(inDays(new Date(2026, 11, 1), now)).toBe("след 3 дни");
});
