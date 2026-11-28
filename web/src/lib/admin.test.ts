import { describe, expect, it } from "vitest";

import { fakeClient, FakeServer, json, pgError } from "@/test/fakeSupabase";

import { createAdminApi } from "./admin";

function setup() {
  const server = new FakeServer();
  return { server, api: createAdminApi(fakeClient(server)) };
}

describe("admin", () => {
  it("isAdmin: true only when the database says exactly true", async () => {
    const { server, api } = setup();
    server.on("POST /rest/v1/rpc/is_admin", () => json(true));
    expect(await api.isAdmin()).toBe(true);
    server.on("POST /rest/v1/rpc/is_admin", () => json(false));
    expect(await api.isAdmin()).toBe(false);
    server.on("POST /rest/v1/rpc/is_admin", () => pgError("42501", 403));
    expect(await api.isAdmin()).toBe(false);
  });

  it("lists organizers by status and maps the rows", async () => {
    const { server, api } = setup();
    server.on("POST /rest/v1/rpc/admin_list_organizers", () =>
      json([
        {
          profile_id: "p1",
          username: "klub",
          display_name: "Клуб",
          email: "klub@example.org",
          org_name: "Клуб по роботика",
          org_type: "ngo",
          website: null,
          verification_status: "pending",
          verified_at: null,
          created_at: "2026-11-28T10:00:00Z",
        },
      ]),
    );
    const list = await api.listOrganizers("pending");
    expect(list[0]).toMatchObject({
      profileId: "p1",
      orgName: "Клуб по роботика",
      status: "pending",
    });
    const req = server.requests.find((r) => r.url.pathname.endsWith("admin_list_organizers"))!;
    expect(req.body).toEqual({ p_status: "pending" });
  });

  it("sends the decision; a non-admin gets a Bulgarian refusal", async () => {
    const { server, api } = setup();
    await api.setVerification("p1", "verified");
    const req = server.requests.find((r) => r.url.pathname.endsWith("admin_set_verification"))!;
    expect(req.body).toEqual({ p_profile_id: "p1", p_status: "verified" });
    server.on("POST /rest/v1/rpc/admin_set_verification", () => pgError("42501", 403));
    await expect(api.setVerification("p1", "rejected")).rejects.toThrow("Нямаш права за това.");
  });
});
