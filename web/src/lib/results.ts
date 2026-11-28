// Organizers upload event results (Excel or CSV) -> the database gives out badges.
// The file is read in the browser; only the clean rows go to `upload_results`, which checks
// that the caller is the verified organizer of that opportunity and does the matching.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { mapError } from "./errors";
import { validateEmail } from "./validators";

type Db = SupabaseClient<Database>;

export type ResultRow = { full_name: string; email: string | null; rank: number | null };
export type ParsedResults = { rows: ResultRow[]; errors: string[] };
export type UploadSummary = { total: number; matched: number; badges: number };

export const MAX_RESULT_ROWS = 2000;

type Cell = string | number | boolean | Date | null | undefined;

// Header words we recognise (lowercase, Bulgarian and English).
const NAME = ["име", "имена", "име и фамилия", "участник", "name", "full name", "participant"];
const EMAIL = ["имейл", "имейл адрес", "е-мейл", "email", "e-mail", "mail"];
const RANK = ["място", "класиране", "ранг", "place", "rank", "position"];

const norm = (c: Cell) =>
  String(c ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

/**
 * Turns a sheet (rows of cells, first row = headers) into result rows.
 * Needs a name column and an e-mail column; the place column is optional
 * (empty place = took part). Returns the rows and every problem found, with row numbers
 * as the organizer sees them in Excel.
 */
export function parseResults(sheet: Cell[][]): ParsedResults {
  const errors: string[] = [];
  const header = (sheet[0] ?? []).map(norm);
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = col(NAME);
  const iEmail = col(EMAIL);
  const iRank = col(RANK);
  if (iName < 0) errors.push("Няма колона „Име“.");
  if (iEmail < 0) errors.push("Няма колона „Имейл“.");
  if (errors.length) return { rows: [], errors };

  const rows: ResultRow[] = [];
  const seen = new Set<string>();
  sheet.slice(1).forEach((cells, i) => {
    const line = i + 2; // Excel row number (row 1 is the header)
    const full_name = String(cells[iName] ?? "").trim();
    const emailRaw = String(cells[iEmail] ?? "")
      .trim()
      .toLowerCase();
    const rankRaw = iRank >= 0 ? String(cells[iRank] ?? "").trim() : "";
    if (!full_name && !emailRaw && !rankRaw) return; // empty line
    if (!full_name) return void errors.push(`Ред ${line}: няма име.`);
    if (full_name.length > 120) return void errors.push(`Ред ${line}: името е над 120 знака.`);
    if (!emailRaw) return void errors.push(`Ред ${line}: няма имейл.`);
    if (validateEmail(emailRaw) != null)
      return void errors.push(`Ред ${line}: „${emailRaw}“ не е имейл.`);
    if (seen.has(emailRaw)) return void errors.push(`Ред ${line}: имейлът се повтаря.`);
    let rank: number | null = null;
    if (rankRaw) {
      const n = Number(rankRaw.replace(/[^\d]/g, ""));
      if (!Number.isInteger(n) || n < 1 || n > 32767)
        return void errors.push(`Ред ${line}: мястото „${rankRaw}“ не е число.`);
      rank = n;
    }
    seen.add(emailRaw);
    rows.push({ full_name, email: emailRaw, rank });
  });
  if (!rows.length && !errors.length) errors.push("Файлът няма редове с участници.");
  if (rows.length > MAX_RESULT_ROWS) errors.push(`Най-много ${MAX_RESULT_ROWS} участници.`);
  return { rows, errors };
}

/** Minimal CSV reader (comma or semicolon, "quoted" cells) for files saved as CSV. */
export function parseCsv(text: string): string[][] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const sep = (lines[0] ?? "").split(";").length > (lines[0] ?? "").split(",").length ? ";" : ",";
  return lines
    .filter((l) => l.trim())
    .map((l) => {
      const out: string[] = [];
      let cur = "";
      let q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i]!;
        if (q) {
          if (ch === '"' && l[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === sep) {
          out.push(cur);
          cur = "";
        } else cur += ch;
      }
      out.push(cur);
      return out;
    });
}

/** Reads an .xlsx or .csv file into rows of cells. */
export async function readSheet(file: File): Promise<Cell[][]> {
  if (/\.csv$/i.test(file.name) || file.type === "text/csv") return parseCsv(await file.text());
  const { default: readXlsxFile } = await import("read-excel-file");
  return (await readXlsxFile(file)) as Cell[][];
}

/** Rows typed in the site's table -> the same checks as a file (one code path). */
export function parseTyped(rows: { name: string; email: string; rank: string }[]): ParsedResults {
  const r = parseResults([
    ["Име", "Имейл", "Място"],
    ...rows.map((x) => [x.name, x.email, x.rank]),
  ]);
  return {
    rows: r.rows,
    // Numbers as the organizer sees them in the table (no header row), and no "file" wording.
    errors: r.errors.map((e) =>
      e
        .replace(/^Ред (\d+):/, (_, n: string) => `Ред ${Number(n) - 1}:`)
        .replace("Файлът няма редове с участници.", "Въведи поне един участник."),
    ),
  };
}

export function createResultsApi(db: Db) {
  return {
    /** What was uploaded for one of my items, best place first (organizer only, by RLS). */
    listForOpp: async (opportunityId: string): Promise<ResultRow[]> => {
      try {
        const { data, error } = await db
          .from("event_results")
          .select("full_name, email, rank")
          .eq("opportunity_id", opportunityId)
          .order("rank", { ascending: true, nullsFirst: false })
          .order("full_name");
        if (error) throw error;
        return (data ?? []).map((r) => ({ full_name: r.full_name, email: r.email, rank: r.rank }));
      } catch (e) {
        throw mapError(e);
      }
    },

    upload: async (opportunityId: string, rows: ResultRow[]): Promise<UploadSummary> => {
      try {
        const { data, error } = await db.rpc("upload_results", {
          p_opportunity_id: opportunityId,
          p_rows: rows,
        });
        if (error) throw error;
        const r = data?.[0];
        return { total: r?.total ?? 0, matched: r?.matched ?? 0, badges: r?.badges ?? 0 };
      } catch (e) {
        throw mapError(e);
      }
    },
  };
}
