import { describe, expect, it } from "vitest";

import { fakeClient, FakeServer, json, pgError } from "@/test/fakeSupabase";

import { createResultsApi, parseCsv, parseResults, parseTyped } from "./results";

describe("parseResults", () => {
  it("reads Bulgarian headers, lowercases e-mails, empty place = participant", () => {
    const r = parseResults([
      ["Място", "Име", "Имейл"],
      [1, "Ана Петрова", "Ana@Example.com"],
      ["", "Иван", "ivan@example.com"],
      ["3-то", "Мария", "maria@example.com"],
    ]);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { full_name: "Ана Петрова", email: "ana@example.com", rank: 1 },
      { full_name: "Иван", email: "ivan@example.com", rank: null },
      { full_name: "Мария", email: "maria@example.com", rank: 3 },
    ]);
  });

  it("English headers and no place column work too", () => {
    const r = parseResults([
      ["Name", "E-mail"],
      ["Ann", "ann@example.com"],
    ]);
    expect(r.rows).toEqual([{ full_name: "Ann", email: "ann@example.com", rank: null }]);
  });

  it("missing columns are reported before anything else", () => {
    expect(parseResults([["Място", "Име"]]).errors).toEqual(["Няма колона „Имейл“."]);
  });

  it("reports bad rows with the Excel row number and skips empty lines", () => {
    const r = parseResults([
      ["Име", "Имейл", "Място"],
      ["Ана", "ana@example.com", 1],
      ["", "", ""],
      ["Иван", "not-an-email", 2],
      ["Мария", "ana@example.com", 3],
      ["Петя", "petya@example.com", "първо"],
    ]);
    expect(r.errors).toEqual([
      "Ред 4: „not-an-email“ не е имейл.",
      "Ред 5: имейлът се повтаря.",
      "Ред 6: мястото „първо“ не е число.",
    ]);
  });

  it("an empty sheet says so", () => {
    expect(parseResults([["Име", "Имейл"]]).errors).toEqual(["Файлът няма редове с участници."]);
  });
});

describe("parseCsv", () => {
  it("handles semicolons, quotes and a BOM", () => {
    expect(parseCsv('﻿Име;Имейл\n"Петров; Иван";ivan@example.com\n')).toEqual([
      ["Име", "Имейл"],
      ["Петров; Иван", "ivan@example.com"],
    ]);
  });
});

describe("upload", () => {
  it("sends the rows and returns the summary", async () => {
    const server = new FakeServer();
    server.on("POST /rest/v1/rpc/upload_results", () =>
      json([{ total: 3, matched: 1, badges: 1 }]),
    );
    const api = createResultsApi(fakeClient(server));
    const rows = [{ full_name: "Ана", email: "ana@example.com", rank: 1 }];
    expect(await api.upload("opp1", rows)).toEqual({ total: 3, matched: 1, badges: 1 });
    const req = server.requests.find((r) => r.url.pathname.endsWith("upload_results"))!;
    expect(req.body).toEqual({ p_opportunity_id: "opp1", p_rows: rows });
  });

  it("a refusal (not the organizer / not verified) becomes a Bulgarian message", async () => {
    const server = new FakeServer();
    server.on("POST /rest/v1/rpc/upload_results", () => pgError("42501", 403));
    const api = createResultsApi(fakeClient(server));
    await expect(api.upload("opp1", [])).rejects.toThrow("Нямаш права за това.");
  });
});

describe("typed ranking", () => {
  it("uses the same checks, with table row numbers and no file wording", () => {
    const r = parseTyped([
      { name: "Ана", email: "ana@example.com", rank: "1" },
      { name: "Иван", email: "bad", rank: "" },
      { name: "", email: "", rank: "" },
    ]);
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toEqual(["Ред 2: „bad“ не е имейл."]);
    expect(parseTyped([{ name: "", email: "", rank: "" }]).errors).toEqual([
      "Въведи поне един участник.",
    ]);
  });

  it("loads what was saved, best place first", async () => {
    const server = new FakeServer();
    server.on("GET /rest/v1/event_results", () =>
      json([{ full_name: "Ана", email: "ana@example.com", rank: 1 }]),
    );
    const api = createResultsApi(fakeClient(server));
    expect(await api.listForOpp("opp1")).toEqual([
      { full_name: "Ана", email: "ana@example.com", rank: 1 },
    ]);
    const q = server.requests.find((r) => r.url.pathname.endsWith("event_results"))!.url
      .searchParams;
    expect(q.get("opportunity_id")).toBe("eq.opp1");
    expect(q.get("order")).toBe("rank.asc.nullslast,full_name.asc");
  });
});
