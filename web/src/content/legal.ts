// The legal texts shown at /terms and /privacy. Owners: Боги, Антон.
//
// To publish a text: fill in `updated` and `sections` below. While `sections` is empty, the
// page says the text is being prepared. Each section is a heading and its paragraphs (plain
// text; a blank line in `body` is not needed — each array item is one paragraph).

export type LegalSection = { heading: string; body: string[] };

export type LegalDoc = {
  title: string;
  /** Date of the current version, e.g. "2026-12-01". Null until the text is written. */
  updated: string | null;
  sections: LegalSection[];
};

export const TERMS: LegalDoc = {
  title: "Условия за ползване",
  updated: null,
  sections: [
    // { heading: "1. Кой сме ние", body: ["..."] },
  ],
};

export const PRIVACY: LegalDoc = {
  title: "Политика за личните данни",
  updated: null,
  sections: [
    // { heading: "1. Какви данни събираме", body: ["..."] },
  ],
};
