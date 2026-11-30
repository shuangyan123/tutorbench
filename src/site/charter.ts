/**
 * The Teachometry Charter as data, read from its two Markdown editions at the repository root
 * (CHARTER.md and CHARTER.zh-CN.md). Those files are the only source of the Charter's text: the
 * website's /charter/ pages (the Spectrum page from website/prototypes/spectrum/tools/build-charter.mjs
 * and the generated page in src/site/pages/charter.ts) are built from what this module parses, so the
 * site and the files cannot drift apart.
 *
 * The parser is deliberately strict. It accepts only the few constructs the Charter uses (section
 * headings with a stable id comment, one-line paragraphs, one list, the closing lines and the revision
 * table) and rejects Markdown markup inside the Charter's text, so nothing in the text is ever read as
 * markup on the page. `assertCharterEditionsAligned` checks that the two editions have the same shape:
 * the same version, sections, anchors, paragraph and list counts, closing and revision history.
 */

export const CHARTER_FILES = { en: "CHARTER.md", "zh-CN": "CHARTER.zh-CN.md" } as const;

export type CharterLanguage = keyof typeof CHARTER_FILES;

export type CharterBlock =
  | { readonly kind: "paragraph"; readonly text: string }
  | { readonly kind: "list"; readonly items: readonly string[] };

export interface CharterSection {
  /** Stable anchor, the same in both editions (from the `<!-- section id="..." -->` comment). */
  readonly id: string;
  /** "I" … "VIII" for the eight principles; absent for the mission, conflicts and governance. */
  readonly numeral?: string;
  /** The section title in this edition's language. */
  readonly title: string;
  /** The English title (the Chinese edition carries it beside its own, as the founder wrote it). */
  readonly englishTitle: string;
  readonly blocks: readonly CharterBlock[];
}

export interface CharterRevision {
  readonly version: string;
  readonly date: string;
  readonly status: string;
  readonly change: string;
}

export interface CharterDocument {
  readonly language: CharterLanguage;
  /** This edition's title (the first heading). */
  readonly title: string;
  /** The other edition's title, shown under this one. */
  readonly alternateTitle: string;
  readonly version: string;
  /** The status as recorded in the metadata comment, in English ("Founding Draft"). */
  readonly status: string;
  /** ISO date of this version. */
  readonly date: string;
  readonly sections: readonly CharterSection[];
  /** The closing lines, in stanzas (English, then Chinese), identical in both editions. */
  readonly closing: readonly (readonly string[])[];
  /** Newest first, as the table lists them. */
  readonly revisions: readonly CharterRevision[];
}

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;
const CJK = /[⺀-鿿豈-﫿＀-￯]/u;
/** Markdown that would change how a line renders; the Charter's text uses none of it. */
const MARKUP = /[*_`<>[\]#|\\]/u;

function fail(message: string): never {
  throw new Error(`Charter: ${message}`);
}

function plainText(text: string, where: string): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) fail(`empty text in ${where}`);
  if (MARKUP.test(trimmed)) fail(`markup in ${where}: ${trimmed.slice(0, 60)}`);
  return trimmed;
}

function tableCells(line: string): string[] {
  if (!line.startsWith("|") || !line.endsWith("|")) fail(`malformed table row: ${line}`);
  return line.slice(1, -1).split("|").map((cell) => cell.trim());
}

/** Reads one edition of the Charter. Throws on anything the Charter's own format does not allow. */
export function parseCharter(markdown: string): CharterDocument {
  const text = markdown.replace(/\r\n?/gu, "\n");
  const title = /^# (.+)$/mu.exec(text)?.[1]?.trim() ?? fail("no title heading");
  const meta = /<!-- charter version="(\d+\.\d+\.\d+)" status="([^"]+)" date="(\d{4}-\d{2}-\d{2})" lang="(en|zh-CN)" -->/u.exec(text);
  if (meta === null) fail("no metadata comment");
  const [, version = "", status = "", date = "", lang = ""] = meta;
  const language = lang as CharterLanguage;
  const afterMeta = text.slice(meta.index + meta[0].length);
  const alternateTitle = /^\*\*([^*\n]+)\*\*$/mu.exec(afterMeta)?.[1]?.trim() ?? fail("no alternate title line");
  const versionLine = [...afterMeta.matchAll(/^\*\*([^*\n]+)\*\*$/gmu)][1]?.[1] ?? fail("no version line");
  if (!versionLine.includes(`v${version}`)) fail(`version line "${versionLine}" does not name v${version}`);

  const begin = text.indexOf("<!-- charter:begin -->");
  const end = text.indexOf("<!-- charter:end -->");
  if (begin < 0 || end < begin) fail("no <!-- charter:begin --> … <!-- charter:end --> body");
  if (text.indexOf("<!-- charter:begin -->", begin + 1) >= 0 || text.indexOf("<!-- charter:end -->", end + 1) >= 0) fail("body markers repeat");
  const lines = text.slice(begin + "<!-- charter:begin -->".length, end).split("\n");

  const sections: { id: string; numeral?: string; title: string; englishTitle: string; blocks: CharterBlock[] }[] = [];
  const closing: string[][] = [];
  let inClosing = false;
  let previous: "blank" | "paragraph" | "list" | "other" = "blank";
  let stanza: string[] | undefined;

  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? "").trimEnd();
    const current = sections.at(-1);
    if (line.trim() === "") {
      previous = "blank";
      stanza = undefined;
      continue;
    }
    if (inClosing) {
      const match = /^\*([^*]+)\*(\\?)$/u.exec(line) ?? fail(`closing line must be *italic*: ${line}`);
      const words = plainText(match[1] ?? "", "the closing");
      if (stanza === undefined) {
        if (previous !== "blank") fail("closing stanza must start after a blank line");
        stanza = [];
        closing.push(stanza);
      }
      stanza.push(words);
      // a line that does not end in a hard break ("\") ends its stanza
      if (match[2] === "") stanza = undefined;
      previous = "other";
      continue;
    }
    if (line === "<!-- closing -->") {
      if (current === undefined) fail("closing before any section");
      inClosing = true;
      previous = "other";
      continue;
    }
    const heading = /^## (.+)$/u.exec(line);
    if (heading !== null) {
      const numbered = /^([IVX]+)\. (.+)$/u.exec(heading[1] ?? "");
      const numeral = numbered?.[1];
      if (numeral !== undefined && !(NUMERALS as readonly string[]).includes(numeral)) fail(`unknown numeral ${numeral}`);
      const name = numbered?.[2] ?? heading[1] ?? "";
      const [englishTitle = "", localTitle] = name.split(" — ");
      let next = index + 1;
      while ((lines[next] ?? "").trim() === "") next += 1;
      const id = /^<!-- section id="([a-z][a-z0-9-]*)" -->$/u.exec((lines[next] ?? "").trim())?.[1] ?? fail(`section "${name}" has no id comment`);
      if (sections.some((section) => section.id === id)) fail(`section id ${id} repeats`);
      sections.push({
        id,
        ...(numeral === undefined ? {} : { numeral }),
        title: plainText(localTitle ?? englishTitle, `the title of ${id}`),
        englishTitle: plainText(englishTitle, `the English title of ${id}`),
        blocks: [],
      });
      index = next;
      previous = "other";
      continue;
    }
    if (current === undefined) fail(`text before the first section: ${line.slice(0, 60)}`);
    if (line.startsWith("- ")) {
      const item = plainText(line.slice(2), `a list item in ${current.id}`);
      const last = current.blocks.at(-1);
      if (previous === "list" && last?.kind === "list") current.blocks[current.blocks.length - 1] = { kind: "list", items: [...last.items, item] };
      else current.blocks.push({ kind: "list", items: [item] });
      previous = "list";
      continue;
    }
    // each paragraph is one line, so a paragraph never depends on how lines are joined
    if (previous === "paragraph" || previous === "list") fail(`a paragraph in ${current.id} spans two lines: ${line.slice(0, 60)}`);
    current.blocks.push({ kind: "paragraph", text: plainText(line, `a paragraph in ${current.id}`) });
    previous = "paragraph";
  }

  if (sections.length === 0) fail("no sections");
  for (const section of sections) if (section.blocks.length === 0) fail(`section ${section.id} is empty`);
  if (closing.length === 0) fail("no closing lines");

  const historyHeading = /^## (?:Revision history|修订历史)$/mu.exec(text.slice(end));
  if (historyHeading === null) fail("no revision history");
  const historyLines = text.slice(end + historyHeading.index + historyHeading[0].length).split("\n").map((row) => row.trim());
  const firstRow = historyLines.findIndex((row) => row.startsWith("|"));
  if (firstRow < 0) fail("revision history has no table");
  const rows: string[] = [];
  for (const row of historyLines.slice(firstRow)) {
    if (!row.startsWith("|")) break;
    rows.push(row);
  }
  if (rows.length < 3 || !/^\|(?:\s*-+\s*\|)+$/u.test(rows[1] ?? "")) fail("revision table needs a header, a rule and a row");
  const revisions = rows.slice(2).map((row) => {
    const cells = tableCells(row);
    if (cells.length !== 4) fail(`revision row needs four cells: ${row}`);
    const [revision = "", revisionDate = "", revisionStatus = "", change = ""] = cells;
    if (!/^\d+\.\d+\.\d+$/u.test(revision)) fail(`revision version ${revision}`);
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(revisionDate)) fail(`revision date ${revisionDate}`);
    return { version: revision, date: revisionDate, status: plainText(revisionStatus, "a revision status"), change: plainText(change, "a revision note") };
  });
  if (revisions[0]?.version !== version || revisions[0]?.date !== date) fail(`the newest revision (${revisions[0]?.version} ${revisions[0]?.date}) is not this version (${version} ${date})`);

  return { language, title, alternateTitle, version, status, date, sections, closing, revisions };
}

function shape(document: CharterDocument): string {
  return JSON.stringify(document.sections.map((section) => [
    section.id,
    section.numeral ?? "",
    section.englishTitle,
    section.blocks.map((block) => (block.kind === "list" ? `list:${block.items.length}` : "p")),
  ]));
}

/**
 * Checks that the English and Chinese editions are the same document in two languages: one version,
 * status and date; the same sections with the same anchors, numerals and English titles; the same
 * number of paragraphs and list items in each section; the same closing; the same revision history.
 * Each edition's own text must be in its own language.
 */
export function assertCharterEditionsAligned(english: CharterDocument, chinese: CharterDocument): void {
  if (english.language !== "en") fail("the English edition is not marked lang=\"en\"");
  if (chinese.language !== "zh-CN") fail("the Chinese edition is not marked lang=\"zh-CN\"");
  for (const key of ["version", "status", "date"] as const) {
    if (english[key] !== chinese[key]) fail(`the editions disagree on ${key}: ${english[key]} / ${chinese[key]}`);
  }
  if (english.title !== chinese.alternateTitle || chinese.title !== english.alternateTitle) fail("the editions' titles do not name each other");
  if (shape(english) !== shape(chinese)) fail(`the editions' sections differ:\n  en ${shape(english)}\n  zh ${shape(chinese)}`);
  for (const section of english.sections) {
    if (section.title !== section.englishTitle) fail(`English section ${section.id} carries a second title`);
  }
  if (JSON.stringify(english.closing) !== JSON.stringify(chinese.closing)) fail("the editions' closing lines differ");
  const history = (document: CharterDocument): string => JSON.stringify(document.revisions.map((revision) => [revision.version, revision.date]));
  if (history(english) !== history(chinese)) fail("the editions' revision histories differ");
  const texts = (document: CharterDocument): string[] => document.sections.flatMap((section) => [
    section.title,
    ...section.blocks.flatMap((block) => (block.kind === "list" ? block.items : [block.text])),
  ]);
  for (const textLine of texts(english)) if (CJK.test(textLine)) fail(`Chinese text in the English edition: ${textLine.slice(0, 40)}`);
  for (const textLine of texts(chinese)) if (!CJK.test(textLine)) fail(`untranslated text in the Chinese edition: ${textLine.slice(0, 40)}`);
}

/** Every paragraph and list item of an edition, in reading order (for checks that a page shows them all). */
export function charterTexts(document: CharterDocument): string[] {
  return document.sections.flatMap((section) => section.blocks.flatMap((block) => (block.kind === "list" ? block.items : [block.text])));
}
