/**
 * The Teachometry Charter as data, read from its two Markdown editions at the repository root
 * (CHARTER.md and CHARTER.zh-CN.md). Those files are the only source of the Charter's text: the
 * website's /charter/ pages (the Spectrum page from website/prototypes/spectrum/tools/build-charter.mjs
 * and the generated page in src/site/pages/charter.ts) are built from what this module parses, so the
 * site and the files cannot drift apart.
 *
 * The parser is deliberately strict. It accepts only the few constructs the Charter uses (section
 * headings with a stable id comment, one-line paragraphs, one list, the closing lines, the normative
 * notes and the revision table) and rejects Markdown markup inside the Charter's text, so nothing in
 * the text is ever read as markup on the page (the notes may carry plain https links, nothing else).
 * `assertCharterEditionsAligned` checks that the two editions have the same shape: the same identity,
 * sections, anchors, paragraph and list counts, closing, notes and revision history.
 *
 * Identity. While the Charter is a draft, each text is numbered v0.x (`version` in the metadata
 * comment, a status such as "Founding Draft"). Once the founder approves it, the status is "Approved",
 * there is no version number, and each text is identified by its date: the date of approval, then the
 * date of each later revision (the revision table shows "—" in the version column for those rows).
 * `charterRevisionId` gives the identity either way ("v0.4.0" or "2027-01-15").
 */

export const CHARTER_FILES = { en: "CHARTER.md", "zh-CN": "CHARTER.zh-CN.md" } as const;

export type CharterLanguage = keyof typeof CHARTER_FILES;

/** The status of an approved Charter; every other status is a draft. */
export const CHARTER_APPROVED_STATUS = "Approved";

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
  /** "0.4.0" for a draft; absent for an approved text, which is identified by its date. */
  readonly version?: string;
  readonly date: string;
  readonly status: string;
  readonly change: string;
}

/** A run of a note's text; `href` (https only) when the run is a link. */
export interface CharterInline {
  readonly text: string;
  readonly href?: string;
}

/**
 * One of the normative notes under "About this document" (between `<!-- notes:begin -->` and
 * `<!-- notes:end -->`): part of the Charter's approved text, fingerprinted like the body.
 */
export interface CharterNote {
  readonly id: string;
  /** The note's title, without its closing full stop. */
  readonly title: string;
  readonly parts: readonly CharterInline[];
}

export interface CharterDocument {
  readonly language: CharterLanguage;
  /** This edition's title (the first heading). */
  readonly title: string;
  /** The other edition's title, shown under this one. */
  readonly alternateTitle: string;
  /** The draft number ("0.4.0"); absent once the Charter is approved. */
  readonly version?: string;
  /** The status as recorded in the metadata comment, in English ("Founding Draft", "Approved"). */
  readonly status: string;
  /** ISO date of this text: of the draft, or of the approval or latest revision. */
  readonly date: string;
  readonly sections: readonly CharterSection[];
  /** The closing lines, in stanzas (English, then Chinese), identical in both editions. */
  readonly closing: readonly (readonly string[])[];
  /** The normative notes, in order (none in drafts before v0.4.0). */
  readonly notes: readonly CharterNote[];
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

/** A note's text: plain text and `[label](https://…)` links, nothing else. */
const LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s()<>]+)\)/gu;

function inlineText(text: string, where: string): CharterInline[] {
  // apart from its links, a note is plain text like the rest of the Charter
  plainText(text.replace(LINK, "link"), where);
  const parts: CharterInline[] = [];
  let from = 0;
  for (const match of text.trim().matchAll(LINK)) {
    if (match.index > from) parts.push({ text: text.trim().slice(from, match.index) });
    parts.push({ text: plainText(match[1] ?? "", `a link in ${where}`), href: match[2] ?? "" });
    from = match.index + match[0].length;
  }
  if (from < text.trim().length) parts.push({ text: text.trim().slice(from) });
  return parts;
}

const DRAFT_NUMBER = /^0\.\d+\.\d+$/u;

/** The identity of a text or of a revision row: "v0.4.0" for a draft, the ISO date once approved. */
export function charterRevisionId(revision: { readonly version?: string; readonly date: string }): string {
  return revision.version === undefined ? revision.date : `v${revision.version}`;
}

export function isCharterApproved(document: CharterDocument): boolean {
  return document.status === CHARTER_APPROVED_STATUS;
}

function tableCells(line: string): string[] {
  if (!line.startsWith("|") || !line.endsWith("|")) fail(`malformed table row: ${line}`);
  return line.slice(1, -1).split("|").map((cell) => cell.trim());
}

/** Reads one edition of the Charter. Throws on anything the Charter's own format does not allow. */
export function parseCharter(markdown: string): CharterDocument {
  const text = markdown.replace(/\r\n?/gu, "\n");
  const title = /^# (.+)$/mu.exec(text)?.[1]?.trim() ?? fail("no title heading");
  const meta = /<!-- charter((?: [a-z]+="[^"]*")+) -->/u.exec(text);
  if (meta === null) fail("no metadata comment");
  const attributes = new Map([...(meta[1] ?? "").matchAll(/ ([a-z]+)="([^"]*)"/gu)].map((pair) => [pair[1] ?? "", pair[2] ?? ""]));
  for (const key of attributes.keys()) if (!["version", "status", "date", "lang"].includes(key)) fail(`unknown metadata attribute ${key}`);
  const status = attributes.get("status") ?? fail("the metadata has no status");
  const date = attributes.get("date") ?? fail("the metadata has no date");
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) fail(`metadata date ${date}`);
  const lang = attributes.get("lang");
  if (lang !== "en" && lang !== "zh-CN") fail(`metadata lang ${lang ?? "(none)"}`);
  const language: CharterLanguage = lang;
  const version = attributes.get("version");
  const approved = status === CHARTER_APPROVED_STATUS;
  // drafts are numbered v0.x; an approved Charter is identified by its date and has no version number
  if (approved && version !== undefined) fail(`an approved Charter has no version number (found ${version})`);
  if (!approved && (version === undefined || !DRAFT_NUMBER.test(version))) fail(`a draft needs a v0.x number (found ${version ?? "none"})`);
  const afterMeta = text.slice(meta.index + meta[0].length);
  const alternateTitle = /^\*\*([^*\n]+)\*\*$/mu.exec(afterMeta)?.[1]?.trim() ?? fail("no alternate title line");
  const versionLine = [...afterMeta.matchAll(/^\*\*([^*\n]+)\*\*$/gmu)][1]?.[1] ?? fail("no version line");
  if (version !== undefined && !versionLine.includes(`v${version}`)) fail(`version line "${versionLine}" does not name v${version}`);
  if (version === undefined && /\bv\d/u.test(versionLine)) fail(`the version line of an approved Charter names a version: ${versionLine}`);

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

  const notes = parseNotes(text.slice(end));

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
    // "—" marks an approved text, identified by its date alone
    if (revision !== "—" && !DRAFT_NUMBER.test(revision)) fail(`revision version ${revision}`);
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(revisionDate)) fail(`revision date ${revisionDate}`);
    return {
      ...(revision === "—" ? {} : { version: revision }),
      date: revisionDate,
      status: plainText(revisionStatus, "a revision status"),
      change: plainText(change, "a revision note"),
    };
  });
  const newest = revisions[0];
  if (newest === undefined || newest.version !== version || newest.date !== date) {
    fail(`the newest revision (${newest === undefined ? "none" : charterRevisionId(newest)}) is not this text (${charterRevisionId({ ...(version === undefined ? {} : { version }), date })})`);
  }
  const ids = revisions.map(charterRevisionId);
  if (new Set(ids).size !== ids.length) fail(`a revision is listed twice: ${ids.join(", ")}`);
  for (let i = 1; i < revisions.length; i += 1) {
    if ((revisions[i]?.date ?? "") > (revisions[i - 1]?.date ?? "")) fail("the revision history must list the newest revision first");
  }

  return { language, title, alternateTitle, ...(version === undefined ? {} : { version }), status, date, sections, closing, notes, revisions };
}

/** The normative notes after the body, if any: `<!-- note id="…" -->` then one `**Title.** text` line. */
function parseNotes(apparatus: string): CharterNote[] {
  const begin = apparatus.indexOf("<!-- notes:begin -->");
  const end = apparatus.indexOf("<!-- notes:end -->");
  if (begin < 0 && end < 0) return [];
  if (begin < 0 || end < begin) fail("no <!-- notes:begin --> … <!-- notes:end --> block");
  if (apparatus.indexOf("<!-- notes:begin -->", begin + 1) >= 0 || apparatus.indexOf("<!-- notes:end -->", end + 1) >= 0) fail("notes markers repeat");
  const notes: CharterNote[] = [];
  let pending: string | undefined;
  for (const raw of apparatus.slice(begin + "<!-- notes:begin -->".length, end).split("\n")) {
    const line = raw.trim();
    if (line === "") continue;
    const marker = /^<!-- note id="([a-z][a-z0-9-]*)" -->$/u.exec(line);
    if (marker !== null) {
      if (pending !== undefined) fail(`note ${pending} has no text`);
      pending = marker[1] ?? "";
      if (notes.some((note) => note.id === pending)) fail(`note id ${pending} repeats`);
      continue;
    }
    if (pending === undefined) fail(`text in the notes without a note id: ${line.slice(0, 60)}`);
    const match = /^\*\*([^*\n]+?)[.。]\*\* (.+)$/u.exec(line) ?? fail(`note ${pending} must be one "**Title.** text" line`);
    notes.push({ id: pending, title: plainText(match[1] ?? "", `the title of note ${pending}`), parts: inlineText(match[2] ?? "", `note ${pending}`) });
    pending = undefined;
  }
  if (pending !== undefined) fail(`note ${pending} has no text`);
  if (notes.length === 0) fail("the notes block is empty");
  return notes;
}

function shape(document: CharterDocument): string {
  return JSON.stringify(document.sections.map((section) => [
    section.id,
    section.numeral ?? "",
    section.englishTitle,
    section.blocks.map((block) => (block.kind === "list" ? `list:${block.items.length}` : "p")),
  ]));
}

/** A note's text with its links read as plain words. */
export function charterNoteText(note: CharterNote): string {
  return note.parts.map((part) => part.text).join("");
}

/**
 * Checks that the English and Chinese editions are the same document in two languages: one version,
 * status and date; the same sections with the same anchors, numerals and English titles; the same
 * number of paragraphs and list items in each section; the same closing; the same notes, with the same
 * links; the same revision history. Each edition's own text must be in its own language.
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
  const history = (document: CharterDocument): string => JSON.stringify(document.revisions.map(charterRevisionId));
  if (history(english) !== history(chinese)) fail("the editions' revision histories differ");
  const noteShape = (document: CharterDocument): string => JSON.stringify(document.notes.map((note) => [note.id, note.parts.flatMap((part) => (part.href === undefined ? [] : [part.href]))]));
  if (noteShape(english) !== noteShape(chinese)) fail(`the editions' notes differ:\n  en ${noteShape(english)}\n  zh ${noteShape(chinese)}`);
  for (const note of english.notes) if (CJK.test(note.title + charterNoteText(note))) fail(`Chinese text in the English note ${note.id}`);
  for (const note of chinese.notes) if (!CJK.test(note.title) || !CJK.test(charterNoteText(note))) fail(`untranslated text in the Chinese note ${note.id}`);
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
