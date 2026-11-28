import { expect, it } from "vitest";

import { fakeClient, FakeServer, json } from "@/test/fakeSupabase";

import { createConsentApi } from "./consent";

const FN = "POST /functions/v1/parental-consent";
const setup = () => {
  const server = new FakeServer();
  return { server, consent: createConsentApi(fakeClient(server)) };
};

it("request sends the parent's email to the function", async () => {
  const { server, consent } = setup();
  server.on(FN, () => json({ sent: true }));
  expect(await consent.request("  mama@example.com ")).toEqual({ sent: true });
  const call = server.requests.find((r) => r.url.pathname === "/functions/v1/parental-consent");
  expect(call?.body).toEqual({ action: "request", guardianEmail: "mama@example.com" });
});

it("a bad email is refused before calling the server", async () => {
  const { server, consent } = setup();
  await expect(consent.request("mama")).rejects.toThrow("Провери имейла на родителя.");
  expect(server.requests).toHaveLength(0);
});

it("the function's error codes become Bulgarian messages", async () => {
  const { server, consent } = setup();
  server.on(FN, () => json({ error: "own_email", message: "x" }, 400));
  await expect(consent.request("petya@example.com")).rejects.toThrow("Това е твоят имейл");
  server.on(FN, () => json({ error: "email_not_configured" }, 503));
  await expect(consent.request("mama@example.com")).rejects.toThrow("още не е включено");
  server.on(FN, () => json({ error: "invalid_token" }, 404));
  await expect(consent.preview("old-token-old-token-old")).rejects.toThrow("невалиден");
});

it("preview and grant pass the token from the link", async () => {
  const { server, consent } = setup();
  server.on(FN, (r) =>
    json({
      displayName: "Петя",
      username: "petya",
      granted: (r.body as { action: string }).action === "grant",
    }),
  );
  expect(await consent.preview("t".repeat(43))).toMatchObject({
    displayName: "Петя",
    granted: false,
  });
  expect(await consent.grant("t".repeat(43))).toMatchObject({ granted: true });
  expect(server.requests.map((r) => (r.body as { action: string }).action)).toEqual([
    "preview",
    "grant",
  ]);
});
