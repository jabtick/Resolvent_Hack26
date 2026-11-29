import { describe, expect, it } from "vitest";

import { SAMPLE_OPPS } from "@/data/sampleOpps";
import { fakeClient, FakeServer, fakeUid, json, pgError } from "@/test/fakeSupabase";

import {
  colorFor,
  createOppsApi,
  formatDeadline,
  formatWhen,
  formatStatus,
  hostOf,
  isOngoing,
  daysOf,
  markDates,
  periodOf,
  placeOf,
  titleFontSize,
  whyText,
  toLocalInput,
  gradeRangeOf,
  isLevelTag,
  matchesLevels,
  pinFeatured,
  safeImageUrl,
} from "./opps";

it("'за кого?' filter: grade groups and university", () => {
  const olympiad = {
    tags: ["Математика", "8.–10. клас", "11.–12. клас"],
    audience: "school" as const,
  };
  const only11 = { tags: ["Информатика", "11.–12. клас"], audience: "school" as const };
  const noGrades = { tags: ["Информатика"], audience: "school" as const }; // most olympiads
  const uni = { tags: ["Инженерни науки"], audience: "university" as const };
  const both = { tags: ["Екология"], audience: "both" as const };

  expect(matchesLevels(olympiad, [])).toBe(true);
  expect(matchesLevels(only11, ["grades-8-10"])).toBe(false);
  expect(matchesLevels(only11, ["grades-11-12"])).toBe(true);
  expect(matchesLevels(noGrades, ["grades-8-10"])).toBe(true); // school item without grades stays
  expect(matchesLevels(uni, ["grades-8-10"])).toBe(false);
  expect(matchesLevels(uni, ["university"])).toBe(true);
  expect(matchesLevels(both, ["university"])).toBe(true);
  expect(matchesLevels(noGrades, ["university"])).toBe(false);
  expect(matchesLevels(only11, ["grades-8-10", "university"])).toBe(false);
  // old tag names (without dots) still count
  expect(matchesLevels({ tags: ["8–10 клас"], audience: "school" }, ["grades-8-10"])).toBe(true);

  expect(isLevelTag("1.–4. клас")).toBe(true);
  expect(isLevelTag("5–7 клас")).toBe(true);
  expect(isLevelTag("За студенти")).toBe(true);
  expect(isLevelTag("Математика")).toBe(false);
  expect(gradeRangeOf("11.–12. клас")).toEqual([11, 12]);
});

it("calendar: every day an event runs is marked, the full period on hover", () => {
  // local times, so the test doesn't depend on the machine's time zone
  const hack = {
    deadlineAt: new Date(2026, 10, 20, 23, 59).toISOString(),
    startsAt: new Date(2026, 10, 27, 14, 0).toISOString(),
    endsAt: new Date(2026, 10, 29, 16, 30).toISOString(),
  };
  const scholarship = {
    deadlineAt: new Date(2026, 11, 6, 23, 59).toISOString(),
    startsAt: null,
    endsAt: null,
  };
  const noDates = { deadlineAt: null, startsAt: null, endsAt: null };
  // all three days of the hackathon, not its deadline; a scholarship is marked on its deadline
  expect(markDates([hack, scholarship, noDates])).toEqual([
    new Date(2026, 10, 27),
    new Date(2026, 10, 28),
    new Date(2026, 10, 29),
    new Date(2026, 11, 6),
  ]);
  expect(daysOf({ from: new Date(2026, 11, 31, 18), to: new Date(2027, 0, 1, 2) })).toEqual([
    new Date(2026, 11, 31),
    new Date(2027, 0, 1),
  ]);
  expect(periodOf(hack)).toEqual({
    from: new Date(2026, 10, 27, 14, 0),
    to: new Date(2026, 10, 29, 16, 30),
  });
  expect(periodOf(noDates)).toBeNull();
});

it("card titles shrink to fit the card; the card size never changes", () => {
  const cqw = (t: string) => Number(/min\(([\d.]+)cqw/.exec(titleFontSize(t))![1]);
  expect(titleFontSize("LiberHack")).toBe("min(11cqw, 3rem)"); // short: the old size
  // a 19-letter word must fit on one line without breaking: 19 × 0.8em ≤ 84cqw
  const ceoi = cqw("Централноевропейска олимпиада по информатика CEOI");
  expect(ceoi).toBeLessThanOrEqual(84 / (19 * 0.8));
  const long =
    "Пролетни състезания по информатика, съвместно с Международен турнир по информатика за напреднали";
  expect(cqw(long)).toBeLessThan(cqw("Национална олимпиада по математика"));
  expect(cqw(long)).toBeGreaterThanOrEqual(3);
});

const ORG = "22222222-2222-2222-2222-222222222222";
const OPP = "33333333-3333-3333-3333-333333333333";

function setup() {
  const server = new FakeServer();
  return { server, db: fakeClient(server), api: createOppsApi(fakeClient(server)) };
}

describe("feed", () => {
  it("maps rows, names organizers, labels scraped items by their site", async () => {
    const { server, api } = setup();
    server.opportunities = [
      {
        id: OPP,
        title: "Стаж",
        type: "internship",
        city: "Бургас",
        is_online: false,
        deadline_at: "2026-12-20T00:00:00Z",
        starts_at: null,
        description: null,
        external_url: null,
        source_url: null,
        organizer_id: ORG,
        opportunity_tags: [{ tags: { name: "Програмиране" } }],
      },
      {
        id: "44444444-4444-4444-4444-444444444444",
        title: "Олимпиада",
        type: "competition",
        city: null,
        is_online: true,
        deadline_at: null,
        starts_at: null,
        description: "x",
        external_url: null,
        source_url: "https://www.infos.bg/olimpiada",
        organizer_id: null,
        opportunity_tags: [],
      },
    ];
    server.organizers = [{ profile_id: ORG, org_name: "Код Академия" }];
    const feed = await api.listFeed();
    expect(feed).toHaveLength(2);
    expect(feed[0]).toMatchObject({ org: "Код Академия", tags: ["Програмиране"], isSample: false });
    expect(feed[1]).toMatchObject({
      org: "infos.bg",
      externalUrl: "https://www.infos.bg/olimpiada",
    });
    const q = server.readsOf("opportunities")[0]!.url.searchParams;
    expect(q.get("status")).toBe("eq.published");
  });

  it("shows samples while the table is empty", async () => {
    const { api } = setup();
    const feed = await api.listFeed();
    expect(feed).toBe(SAMPLE_OPPS);
    expect(feed.every((o) => o.isSample)).toBe(true);
  });

  it("a failing load is an error, not samples", async () => {
    const { server, api } = setup();
    server.on("GET /rest/v1/opportunities", () => pgError("XX000"));
    await expect(api.listFeed()).rejects.toThrow("Нещо се обърка. Опитай пак.");
  });

  it("get: samples by id, bad ids are null without a request", async () => {
    const { server, api } = setup();
    expect(await api.get("sample-1")).toBe(SAMPLE_OPPS[0]);
    expect(await api.get("not-a-uuid")).toBeNull();
    expect(server.readsOf("opportunities")).toHaveLength(0);
  });
});

describe("saved", () => {
  it("signed out: nothing saved, saving asks to sign in", async () => {
    const { api } = setup();
    expect((await api.savedIds()).size).toBe(0);
    await expect(api.setSaved({ id: OPP, isSample: false }, true)).rejects.toThrow(
      "Влез, за да запазваш обяви.",
    );
  });

  it("save and unsave write the right rows", async () => {
    const server = new FakeServer();
    const db = fakeClient(server);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    const api = createOppsApi(db);
    await api.setSaved({ id: OPP, isSample: false }, true);
    await api.setSaved({ id: OPP, isSample: false }, false);
    const w = server.writesTo("saved_opportunities");
    expect(w[0]).toMatchObject({
      method: "POST",
      body: { profile_id: fakeUid, opportunity_id: OPP },
    });
    expect(w[1]!.method).toBe("DELETE");
    expect(w[1]!.url.searchParams.get("opportunity_id")).toBe(`eq.${OPP}`);
  });

  it("samples cannot be saved", async () => {
    const server = new FakeServer();
    const db = fakeClient(server);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    await expect(createOppsApi(db).setSaved(SAMPLE_OPPS[0]!, true)).rejects.toThrow(
      "Това е примерна обява — не може да се запази.",
    );
  });
});

it("formatting helpers", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  expect(formatWhen(new Date(2026, 10, 20, 23, 59), now)).toBe("20.11 23:59");
  expect(formatWhen(new Date(2026, 10, 27), now)).toBe("27.11"); // whole day: no time
  expect(formatWhen(new Date(2027, 0, 5, 9, 0), now)).toBe("05.01.2027 09:00");
  expect(formatDeadline(null, now)).toBe("без срок");
  expect(formatDeadline("2026-11-01T00:00:00Z", now)).toBe("изтекъл");
  expect(formatDeadline("2026-12-20T12:00:00Z", now)).toBe("до 20 дек");
  expect(placeOf({ city: "Бургас", online: true })).toBe("Бургас · онлайн");
  expect(placeOf({ city: null, online: true })).toBe("Онлайн");
  expect(hostOf("https://www.infos.bg/x")).toBe("infos.bg");
  expect(hostOf(null)).toBe("Изскрейпено");
  expect(colorFor("abc")).toBe(colorFor("abc"));
});

it("ongoing events say 'тече сега' even after the registration deadline", () => {
  // LiberHack Edition 2: registration closed 20 Nov, event 27 Nov 16:00 – 29 Nov 18:30 (Sofia time).
  const hack = {
    deadlineAt: "2026-11-20T21:59:00Z",
    startsAt: "2026-11-27T14:00:00Z",
    endsAt: "2026-11-29T16:30:00Z",
  };
  expect(formatStatus(hack, new Date("2026-11-28T10:00:00Z"))).toBe("тече сега");
  expect(isOngoing(hack, new Date("2026-11-27T13:00:00Z"))).toBe(false); // before the start
  expect(formatStatus(hack, new Date("2026-11-27T13:00:00Z"))).toBe("изтекъл");
  expect(formatStatus(hack, new Date("2026-11-30T10:00:00Z"))).toBe("изтекъл"); // over
  // No end date: ongoing only on the start day.
  const oneDay = { deadlineAt: null, startsAt: "2026-12-05T08:00:00Z", endsAt: null };
  expect(formatStatus(oneDay, new Date("2026-12-05T12:00:00Z"))).toBe("тече сега");
  expect(formatStatus(oneDay, new Date("2026-12-07T12:00:00Z"))).toBe("без срок");
});

it("the feed reads ends_at", async () => {
  const { server, api } = setup();
  server.opportunities = [
    {
      id: OPP,
      title: "LiberHack",
      type: "competition",
      city: "Бургас",
      is_online: false,
      deadline_at: "2026-11-20T21:59:00Z",
      starts_at: "2026-11-27T14:00:00Z",
      ends_at: "2026-11-29T16:30:00Z",
      description: null,
      external_url: "https://liberhack.org/",
      source_url: "https://liberhack.org/",
      organizer_id: null,
      opportunity_tags: [],
    },
  ];
  const [o] = await api.listFeed();
  expect(o).toMatchObject({ endsAt: "2026-11-29T16:30:00Z" });
  const q = server.readsOf("opportunities")[0]!.url.searchParams;
  expect(q.get("select")).toContain("ends_at");
});

describe("organizer posts", () => {
  it("creates an opportunity with only the granted columns", async () => {
    const server = new FakeServer();
    const db = fakeClient(server);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    await createOppsApi(db).create({
      title: "Хакатон",
      type: "competition",
      city: "Бургас",
      online: false,
      startsAt: "2026-12-10T09:00:00.000Z",
      deadlineAt: "2026-12-05T21:00:00.000Z",
      description: "48 часа",
      externalUrl: "https://example.com",
      publish: false,
    });
    const body = server.writesTo("opportunities")[0]!.body as Record<string, unknown>;
    expect(body).toEqual({
      title: "Хакатон",
      type: "competition",
      city: "Бургас",
      is_online: false,
      starts_at: "2026-12-10T09:00:00.000Z",
      deadline_at: "2026-12-05T21:00:00.000Z",
      description: "48 часа",
      external_url: "https://example.com",
      status: "draft",
    });
    expect(body).not.toHaveProperty("organizer_id");
    expect(body).not.toHaveProperty("source");
  });

  it("an unverified organizer cannot publish (RLS) and is told why", async () => {
    const server = new FakeServer();
    server.on("POST /rest/v1/opportunities", () => pgError("42501", 403));
    const db = fakeClient(server);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    await expect(
      createOppsApi(db).create({
        title: "X",
        type: "competition",
        city: null,
        online: true,
        startsAt: null,
        deadlineAt: null,
        description: "",
        externalUrl: null,
        publish: true,
      }),
    ).rejects.toThrow("Публикуването е само за проверени организатори. Запази като чернова.");
  });
});

describe("organizer pages and dashboard", () => {
  it("lists only that organizer's published items", async () => {
    const { server, api } = setup();
    server.opportunities = [
      { id: OPP, title: "Купа", type: "competition", is_online: false, organizer_id: ORG },
    ];
    server.organizers = [{ profile_id: ORG, org_name: "TechSchool" }];
    const list = await api.listByOrganizer(ORG);
    expect(list.map((o) => o.org)).toEqual(["TechSchool"]);
    const q = server.readsOf("opportunities")[0]!.url.searchParams;
    expect(q.get("organizer_id")).toBe(`eq.${ORG}`);
    expect(q.get("status")).toBe("eq.published");
  });

  it("dashboard stats: numbers come back as numbers", async () => {
    const { server, api } = setup();
    server.stats = [{ opportunity_id: OPP, title: "Купа", status: "draft", saves: "3" }];
    expect(await api.myStats()).toEqual([
      {
        id: OPP,
        title: "Купа",
        status: "draft",
        saves: 3,
        type: null,
        deadlineAt: null,
        startsAt: null,
        endsAt: null,
      },
    ]);
  });

  it("dashboard stats: each item gets its type and dates", async () => {
    const { server, db } = setup();
    const api = createOppsApi(db);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    server.stats = [{ opportunity_id: OPP, title: "Купа", status: "published", saves: 5 }];
    server.opportunities = [
      {
        id: OPP,
        type: "competition",
        deadline_at: "2026-12-01T21:59:00Z",
        starts_at: "2026-12-10T08:00:00Z",
        ends_at: null,
      },
    ];
    expect(await api.myStats()).toEqual([
      expect.objectContaining({
        saves: 5,
        type: "competition",
        deadlineAt: "2026-12-01T21:59:00Z",
        startsAt: "2026-12-10T08:00:00Z",
      }),
    ]);
    const q = server.requests.find((r) => r.url.pathname === "/rest/v1/opportunities")!;
    expect(q.url.searchParams.get("organizer_id")).toMatch(/^eq\./);
  });
});

describe("recommended (for you)", () => {
  const OPP2 = "44444444-4444-4444-4444-444444444444";
  const row = (id: string, title: string) => ({
    id,
    title,
    type: "competition",
    is_online: true,
    organizer_id: null,
    source_url: "https://example.org/x",
  });

  it("keeps the database order (best first) and attaches the rating and reasons", async () => {
    const { server, api } = setup();
    // The database says OPP2 is better, but the opportunities query returns OPP first.
    server.recommended = [
      { opportunity_id: OPP2, rating: "0.9", interest: 0.9, history: 0, location: 1, urgency: 0.1 },
      { opportunity_id: OPP, rating: 0.6, interest: 0.2, history: 0, location: 0, urgency: 0.7 },
    ];
    server.opportunities = [row(OPP, "Първа"), row(OPP2, "Втора")];
    const list = await api.recommended();
    expect(list.map((r) => r.opp.title)).toEqual(["Втора", "Първа"]);
    expect(list[0]).toMatchObject({
      rating: 0.9,
      why: ["съвпада с интересите ти", "в твоя град или онлайн"],
    });
    expect(list[1]!.why).toEqual(["срокът наближава"]);
  });

  it("nothing rated → empty, and no second request", async () => {
    const { server, api } = setup();
    expect(await api.recommended()).toEqual([]);
    expect(server.readsOf("opportunities")).toHaveLength(0);
  });

  it("an item that vanished between the two requests is dropped", async () => {
    const { server, api } = setup();
    server.recommended = [
      { opportunity_id: OPP, rating: 0.8, interest: 1, history: 0, location: 0, urgency: 0 },
    ];
    server.opportunities = [];
    expect(await api.recommended()).toEqual([]);
  });

  it("whyText gives at most two reasons, none for a weak match", () => {
    expect(whyText({ interest: 0.1, history: 0.1, location: 0.5, urgency: 0.1 })).toEqual([]);
    expect(whyText({ interest: 1, history: 1, location: 1, urgency: 1 })).toHaveLength(2);
  });
});

describe("organizer: edit, delete, tags", () => {
  const draft = {
    title: "Хакатон",
    type: "competition" as const,
    city: "Бургас",
    online: false,
    startsAt: null,
    deadlineAt: null,
    description: "",
    externalUrl: null,
    publish: false,
  };

  async function signedIn() {
    const server = new FakeServer();
    const db = fakeClient(server);
    await db.auth.signInWithPassword({ email: "petya@example.com", password: "abcdefghi1" });
    return { server, api: createOppsApi(db) };
  }

  it("create returns the new id and attaches the chosen tags", async () => {
    const { server, api } = await signedIn();
    const id = await api.create({ ...draft, tagIds: [3, 7, 3] });
    expect(id).toBe(server.newOppId);
    const w = server.writesTo("opportunity_tags");
    expect(w[0]!.method).toBe("DELETE");
    expect(w[1]!.body).toEqual([
      { opportunity_id: id, tag_id: 3 },
      { opportunity_id: id, tag_id: 7 },
    ]);
  });

  it("create without tags does not touch opportunity_tags", async () => {
    const { server, api } = await signedIn();
    await api.create(draft);
    expect(server.writesTo("opportunity_tags")).toHaveLength(0);
  });

  it("update writes the granted columns on my own item, then replaces tags", async () => {
    const { server, api } = await signedIn();
    server.on("PATCH /rest/v1/opportunities", () => json([{ id: OPP }]));
    await api.update(OPP, { ...draft, publish: true, tagIds: [] });
    const [w] = server.writesTo("opportunities");
    expect(w!.method).toBe("PATCH");
    expect(w!.body).toMatchObject({ title: "Хакатон", status: "published" });
    expect(w!.body).not.toHaveProperty("organizer_id");
    expect(w!.url.searchParams.get("id")).toBe(`eq.${OPP}`);
    expect(w!.url.searchParams.get("organizer_id")).toBe(`eq.${fakeUid}`);
    const tags = server.writesTo("opportunity_tags");
    expect(tags.map((t) => t.method)).toEqual(["DELETE"]); // cleared, nothing to add
  });

  it("update of someone else's item (no row changed) says so", async () => {
    const { server, api } = await signedIn();
    server.on("PATCH /rest/v1/opportunities", () => json([]));
    await expect(api.update(OPP, draft)).rejects.toThrow("Обявата я няма или не е твоя.");
  });

  it("unverified organizer publishing on update is told why", async () => {
    const { server, api } = await signedIn();
    server.on("PATCH /rest/v1/opportunities", () => pgError("42501", 403));
    await expect(api.update(OPP, { ...draft, publish: true })).rejects.toThrow(
      "Публикуването е само за проверени организатори.",
    );
  });

  it("remove deletes only my own item", async () => {
    const { server, api } = await signedIn();
    server.on("DELETE /rest/v1/opportunities", () => json([{ id: OPP }]));
    await api.remove(OPP);
    const [w] = server.writesTo("opportunities");
    expect(w!.method).toBe("DELETE");
    expect(w!.url.searchParams.get("organizer_id")).toBe(`eq.${fakeUid}`);
  });

  it("remove of an item that isn't mine fails", async () => {
    const { server, api } = await signedIn();
    server.on("DELETE /rest/v1/opportunities", () => json([]));
    await expect(api.remove(OPP)).rejects.toThrow("Обявата я няма или не е твоя.");
  });

  const IMG_BASE = "https://test.supabase.co/storage/v1/object/public/opportunity-images/";
  const png = () => new File(["x"], "logo.png", { type: "image/png" });

  it("uploadImage puts the file in my own folder and returns its public URL", async () => {
    const { server, api } = await signedIn();
    const url = await api.uploadImage(png());
    const up = server.requests.find(
      (r) =>
        r.method === "POST" && r.url.pathname.startsWith("/storage/v1/object/opportunity-images/"),
    )!;
    const path = up.url.pathname.slice("/storage/v1/object/opportunity-images/".length);
    expect(path).toMatch(new RegExp(`^${fakeUid}/\\d+\\.png$`));
    expect(url).toBe(`${IMG_BASE}${path}`);
    // …and the feed shows it (it is in our own Storage).
    expect(safeImageUrl(url, "https://test.supabase.co/storage/v1/object/public/")).toBe(url);
  });

  it("a wrong picture never reaches the server", async () => {
    const { server, api } = await signedIn();
    const svg = new File(["<svg/>"], "x.svg", { type: "image/svg+xml" });
    await expect(api.uploadImage(svg)).rejects.toThrow(/JPG, PNG или WebP/);
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "x.png", { type: "image/png" });
    await expect(api.uploadImage(big)).rejects.toThrow(/2 MB/);
    expect(server.requests.some((r) => r.url.pathname.startsWith("/storage/"))).toBe(false);
  });

  it("saves the picture and backdrop; leaving them out doesn't touch them", async () => {
    const { server, api } = await signedIn();
    server.on("PATCH /rest/v1/opportunities", () => json([{ id: OPP }]));
    await api.update(OPP, {
      ...draft,
      imageUrl: `${IMG_BASE}${fakeUid}/1.png`,
      imageBackdrop: "dark",
    });
    await api.update(OPP, draft);
    const [a, b] = server.writesTo("opportunities");
    expect(a!.body).toMatchObject({
      image_url: `${IMG_BASE}${fakeUid}/1.png`,
      image_backdrop: "dark",
    });
    expect(b!.body).not.toHaveProperty("image_url");
    expect(b!.body).not.toHaveProperty("image_backdrop");
  });

  it("removeImage deletes only my own files", async () => {
    const { server, api } = await signedIn();
    await api.removeImage(`${IMG_BASE}someone-else/1.png`);
    await api.removeImage("/feed/liberhack.webp");
    await api.removeImage(`${IMG_BASE}${fakeUid}/../x.png`);
    expect(server.requests.some((r) => r.method === "DELETE")).toBe(false);
    await api.removeImage(`${IMG_BASE}${fakeUid}/1.png`);
    const del = server.requests.find((r) => r.method === "DELETE")!;
    expect(del.url.pathname).toBe("/storage/v1/object/opportunity-images");
    expect(del.body).toEqual({ prefixes: [`${fakeUid}/1.png`] });
  });

  it("remove also deletes the item's picture", async () => {
    const { server, api } = await signedIn();
    server.on("DELETE /rest/v1/opportunities", () =>
      json([{ id: OPP, image_url: `${IMG_BASE}${fakeUid}/1.png` }]),
    );
    await api.remove(OPP);
    const del = server.requests.find(
      (r) => r.method === "DELETE" && r.url.pathname === "/storage/v1/object/opportunity-images",
    )!;
    expect(del.body).toEqual({ prefixes: [`${fakeUid}/1.png`] });
  });

  it("signed out: edit and delete ask to sign in", async () => {
    const api = createOppsApi(fakeClient(new FakeServer()));
    await expect(api.update(OPP, draft)).rejects.toThrow("Влез");
    await expect(api.remove(OPP)).rejects.toThrow("Влез");
    expect(await api.getForEdit(OPP)).toBeNull();
  });

  it("getForEdit maps my item, including tag ids and status", async () => {
    const { server, api } = await signedIn();
    server.opportunities = [
      {
        id: OPP,
        title: "Купа",
        type: "internship",
        city: null,
        is_online: true,
        starts_at: "2026-12-10T09:00:00Z",
        deadline_at: null,
        description: null,
        external_url: "https://x.bg",
        image_url: "/feed/x.webp",
        image_backdrop: "dark",
        status: "draft",
        opportunity_tags: [{ tag_id: 4 }, { tag_id: 9 }],
      },
    ];
    expect(await api.getForEdit(OPP)).toEqual({
      id: OPP,
      title: "Купа",
      type: "internship",
      city: null,
      online: true,
      startsAt: "2026-12-10T09:00:00Z",
      deadlineAt: null,
      description: "",
      externalUrl: "https://x.bg",
      imageUrl: "/feed/x.webp",
      imageBackdrop: "dark",
      publish: false,
      status: "draft",
      tagIds: [4, 9],
    });
    const q = server.readsOf("opportunities")[0]!.url.searchParams;
    expect(q.get("organizer_id")).toBe(`eq.${fakeUid}`);
  });

  it("listTags reads the tag list A to Z", async () => {
    const { server, api } = await signedIn();
    server.tags = [{ id: 1, name: "Математика" }];
    expect(await api.listTags()).toEqual([{ id: 1, name: "Математика" }]);
    expect(server.readsOf("tags")[0]!.url.searchParams.get("order")).toBe("name.asc");
  });
});

it("toLocalInput gives a datetime-local value in local time", () => {
  const d = new Date(2026, 11, 10, 9, 5); // 10 Dec 2026 09:05 local
  expect(toLocalInput(d.toISOString())).toBe("2026-12-10T09:05");
  expect(toLocalInput(null)).toBe("");
  expect(toLocalInput("nonsense")).toBe("");
});

describe("pinFeatured", () => {
  it("moves pinned items to the top by rank, the rest keep their order", () => {
    const list = [
      { id: "x", featuredRank: null },
      { id: "b", featuredRank: 2 },
      { id: "y" },
      { id: "a", featuredRank: 1 },
    ];
    expect(pinFeatured(list).map((o) => o.id)).toEqual(["a", "b", "x", "y"]);
  });
  it("leaves a feed without pinned items alone", () => {
    const list = [{ id: "x" }, { id: "y", featuredRank: null }];
    expect(pinFeatured(list)).toBe(list);
  });
});

describe("safeImageUrl", () => {
  const STORAGE = "https://test.supabase.co/storage/v1/object/public/";
  it("allows site paths and our own Storage", () => {
    expect(safeImageUrl("/feed/liberhack.webp", STORAGE)).toBe("/feed/liberhack.webp");
    expect(safeImageUrl(`${STORAGE}logos/a.png`, STORAGE)).toBe(`${STORAGE}logos/a.png`);
  });
  it("drops anything else", () => {
    for (const bad of [
      null,
      "",
      "https://tracker.example/p.gif",
      "//tracker.example/p.gif",
      "javascript:alert(1)",
      "/feed/../../x",
      "https://test.supabase.co.evil.example/storage/v1/object/public/a.png",
    ]) {
      expect(safeImageUrl(bad, STORAGE)).toBeNull();
    }
  });
});

describe("feed logos", () => {
  it("maps image_url, image_backdrop and featured_rank; ignores foreign images", async () => {
    const { server, api } = setup();
    const row = {
      title: "X",
      type: "competition",
      city: null,
      is_online: false,
      deadline_at: null,
      starts_at: null,
      description: "x",
      external_url: null,
      source_url: null,
      organizer_id: null,
      opportunity_tags: [],
    };
    server.opportunities = [
      {
        ...row,
        id: "11111111-1111-1111-1111-111111111111",
        image_url: "/feed/liberhack.webp",
        image_backdrop: "dark",
        featured_rank: 1,
      },
      {
        ...row,
        id: "22222222-2222-2222-2222-222222222222",
        image_url: "https://tracker.example/p.gif",
        image_backdrop: "light",
        featured_rank: null,
      },
    ];
    const [a, b] = await api.listFeed();
    expect(a).toMatchObject({
      logo: { src: "/feed/liberhack.webp", backdrop: "dark" },
      featuredRank: 1,
    });
    expect(b!.logo).toBeUndefined();
    expect(b!.featuredRank).toBeNull();
    const select = server.readsOf("opportunities")[0]!.url.searchParams.get("select");
    expect(select).toContain("image_url");
    expect(select).toContain("featured_rank");
  });
});
