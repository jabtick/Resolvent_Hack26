import { describe, expect, it } from "vitest";

import { fakeClient, FakeServer, fakeUid, json } from "@/test/fakeSupabase";

import { createNotificationsApi, safeLink, timeAgo } from "./notifications";

async function setup(signedIn = true) {
  const server = new FakeServer();
  const db = fakeClient(server);
  if (signedIn)
    await db.auth.signInWithPassword({ email: "p@example.com", password: "abcdefghi1" });
  return { server, api: createNotificationsApi(db) };
}

describe("helpers", () => {
  it("timeAgo in Bulgarian", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    expect(timeAgo("2026-11-28T11:59:30Z", now)).toBe("сега");
    expect(timeAgo("2026-11-28T11:55:00Z", now)).toBe("преди 5 мин");
    expect(timeAgo("2026-11-28T09:00:00Z", now)).toBe("преди 3 ч");
    expect(timeAgo("2026-11-27T10:00:00Z", now)).toBe("вчера");
  });

  it("safeLink follows only paths inside the site", () => {
    expect(safeLink("/achievements")).toBe("/achievements");
    expect(safeLink("//evil.example")).toBeNull();
    expect(safeLink("https://evil.example")).toBeNull();
    expect(safeLink(null)).toBeNull();
  });
});

describe("notifications", () => {
  it("maps the list; read = has read_at", async () => {
    const { server, api } = await setup();
    server.on("GET /rest/v1/notifications", () =>
      json([
        {
          id: 1,
          kind: "badge",
          title: "Нова значка",
          link: "/achievements",
          read_at: null,
          created_at: "2026-11-28T10:00:00Z",
        },
        {
          id: 2,
          kind: "new_opportunity",
          title: "Клуб публикува",
          link: "/opp/x",
          read_at: "2026-11-28T11:00:00Z",
          created_at: "2026-11-28T09:00:00Z",
        },
      ]),
    );
    const list = await api.list();
    expect(list.map((n) => n.read)).toEqual([false, true]);
  });

  it("markAllRead touches only unread rows and only read_at", async () => {
    const { server, api } = await setup();
    await api.markAllRead();
    const w = server.writesTo("notifications")[0]!;
    expect(w.method).toBe("PATCH");
    expect(w.url.searchParams.get("read_at")).toBe("is.null");
    expect(Object.keys(w.body as object)).toEqual(["read_at"]);
  });
});

describe("following", () => {
  it("follow upserts me → organizer; unfollow deletes that pair", async () => {
    const { server, api } = await setup();
    await api.setFollowing("org1", true);
    await api.setFollowing("org1", false);
    const w = server.writesTo("follows");
    expect(w[0]!.body).toEqual({ follower_id: fakeUid, organizer_id: "org1" });
    expect(w[1]!.method).toBe("DELETE");
    expect(w[1]!.url.searchParams.get("organizer_id")).toBe("eq.org1");
  });

  it("signed out: not following, nothing asked; following needs an account", async () => {
    const { server, api } = await setup(false);
    expect(await api.isFollowing("org1")).toBe(false);
    expect(server.readsOf("follows")).toHaveLength(0);
    await expect(api.setFollowing("org1", true)).rejects.toThrow("Влез в профила си.");
  });

  it("follower count comes back as a number", async () => {
    const { server, api } = await setup(false);
    server.on("POST /rest/v1/rpc/follower_count", () => json("7"));
    expect(await api.followerCount("org1")).toBe(7);
  });
});
