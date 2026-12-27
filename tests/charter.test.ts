import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildWebsite } from "../src/cli/website-build.js";
import {
  assertCharterEditionsAligned,
  CHARTER_FILES,
  charterNoteText,
  charterRevisionId,
  charterTexts,
  isCharterApproved,
  parseCharter,
  type CharterDocument,
} from "../src/site/charter.js";

// The Teachometry Charter is kept as two editions at the repository root: the founder's Chinese text
// (CHARTER.zh-CN.md) and its English translation (CHARTER.md). Both are read by the website, so the
// /charter/ pages cannot say anything the files do not. These checks keep the editions aligned, keep
// the text from changing without a new draft number or revision date, and keep the pages in step with
// the files. They check structure and integrity only: whether the two editions say the same thing is a
// matter for human review (the Charter's note on automated checks says so).

const repository = process.cwd();
const read = (path: string): Promise<string> => readFile(join(repository, path), "utf8");
const editions = async (): Promise<{ en: CharterDocument; zh: CharterDocument }> => ({
  en: parseCharter(await read(CHARTER_FILES.en)),
  zh: parseCharter(await read(CHARTER_FILES["zh-CN"])),
});

const SECTION_IDS = ["mission", "flourishing", "accessibility", "global", "integrity", "openness", "independence", "competition", "accountability", "conflicts", "governance"];

// One fingerprint per edition of each text in the revision history, keyed by its identity: "v0.x.y" for
// a draft, the ISO date of approval or revision once the Charter is approved. Changing a word of the
// Charter (a title, a paragraph, an item, the closing, a normative note) changes its fingerprint: that
// change belongs in a new draft number or revision date with its own row in both revision histories,
// approved as the Charter requires, and only then a new entry here. Entries are only ever added: an
// earlier entry is the record of an earlier text. Never update a fingerprint to make an edit pass.
const FINGERPRINTS: Record<string, { en: string; "zh-CN": string }> = {
  "v0.3.0": {
    en: "16da1124d23d7fc72575ef6db28acf3a98c35df9342c79e3969e77348cb39edf",
    "zh-CN": "b103c1fb50fd1e9247b9813a8451c311cafc67b642205777ae1adf8543d4c2c7",
  },
  "v0.4.0": {
    en: "4d108612cdf94036e087bc3ca6c2ff5fc4c9592f127487f6def6f19472ad88c2",
    "zh-CN": "5013448cd6cf591d307d8e47e66c9686a435d9a7497b63447dc8f30928b686bd",
  },
  "v0.4.1": {
    en: "48eaeb646bb7f017ad139c0573a189e8782a3158a4d4a5fa2dc4c7160e147313",
    "zh-CN": "8430c540b8573cba55c2702a9a17fb6bb10061bb7c7dfa7b5ee61c10be55f17d",
  },
  // approved by the founder on 2026-12-01
  "2026-12-01": {
    en: "d0150c8b24c87d8d40207d9c651d01ea0fe25d0612eabecd7258c2f116124244",
    "zh-CN": "7654a49ab7f70536aee3e0ff8710518c00ec0c7620f27fa77bf162b161bfc2f5",
  },
};

// the notes join the fingerprint only when a text has them, so the v0.3.0 entries (from before the
// notes existed) still verify against that text in the repository's history
function fingerprint(document: CharterDocument): string {
  const text = JSON.stringify([
    document.sections.map((section) => [section.id, section.numeral ?? null, section.title, section.blocks]),
    document.closing,
    ...(document.notes.length === 0 ? [] : [document.notes.map((note) => [note.id, note.title, note.parts])]),
  ]);
  return createHash("sha256").update(text).digest("hex");
}

test("the two editions parse, align, and name the same version, status and date", async () => {
  const { en, zh } = await editions();
  assertCharterEditionsAligned(en, zh);
  assert.equal(en.language, "en");
  assert.equal(zh.language, "zh-CN");
  assert.equal(en.title, "The Teachometry Charter");
  assert.equal(zh.title, "Teachometry 宪章");
  // approved by the founder on 2026-12-01: identified by its date from here on
  assert.equal(charterRevisionId(en), "2026-12-01");
  assert.equal(en.status, "Approved");
  assert.equal(en.version, undefined);
  assert.equal(en.date, "2026-12-01");
  assert.deepEqual(en.sections.map((section) => section.id), SECTION_IDS);
  assert.deepEqual(zh.sections.map((section) => section.id), SECTION_IDS);
  assert.deepEqual(en.sections.map((section) => section.numeral ?? ""), ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "", ""]);
  assert.equal(charterTexts(en).length, charterTexts(zh).length);
  assert.equal(en.closing.length, 2, "the closing keeps its English and its Chinese stanza");
  assert.deepEqual(en.revisions.map((revision) => revision.version), zh.revisions.map((revision) => revision.version));
});

test("the Charter's text does not change without a new draft number or revision date", async () => {
  const { en, zh } = await editions();
  const id = charterRevisionId(en);
  const expected = FINGERPRINTS[id];
  assert.ok(expected, `${id} has no fingerprint: a new text needs one (see the comment above FINGERPRINTS)`);
  assert.equal(fingerprint(en), expected.en, `CHARTER.md changed inside ${id}`);
  assert.equal(fingerprint(zh), expected["zh-CN"], `CHARTER.zh-CN.md changed inside ${id}`);
  // every text the history records has its fingerprint here, and nothing else does
  assert.deepEqual(Object.keys(FINGERPRINTS).sort(), en.revisions.map(charterRevisionId).sort(), "FINGERPRINTS and the revision history list different texts");
});

test("a draft says it is a draft; the Charter adds no claim the founder did not make", async () => {
  const { en, zh } = await editions();
  for (const [file, edition] of [[CHARTER_FILES.en, en], [CHARTER_FILES["zh-CN"], zh]] as const) {
    const text = await read(file);
    if (isCharterApproved(edition)) {
      assert.doesNotMatch(text, /not yet formally approved|尚未正式批准/u, `${file} is approved and must not call itself a draft`);
    } else {
      assert.match(text, /not yet formally approved|尚未正式批准/u, `${file} must say it is not yet approved`);
    }
    assert.match(text, /founder's explicit authorization|创始人明确授权/u, `${file} must say approval needs the founder`);
  }
  const english = [...charterTexts(en), ...en.notes.map(charterNoteText)].join("\n");
  // the founder's text sets no scoring weight, claims no proven learning gain and no legal force
  assert.doesNotMatch(english, /\bweight(?:ed|s)?\b.*\blearners?\b/iu);
  assert.doesNotMatch(english, /\b(?:proven|demonstrated) (?:to )?(?:improve|raise|increase)/iu);
  assert.doesNotMatch(english, /legally binding|binding on/iu);
});

test("the notes carry the founder's decisions on languages, independence, amendment, license and legal status", async () => {
  const { en, zh } = await editions();
  assert.deepEqual(en.notes.map((note) => note.id), ["languages", "research-independence", "amendment", "major-amendments", "dates", "automated-checks", "license", "legal-status"]);
  const note = (edition: CharterDocument, id: string): string => charterNoteText(edition.notes.find((item) => item.id === id) ?? assert.fail(`no note ${id}`));
  // English-first, not English-only: the two texts are equally authoritative
  assert.match(note(en, "languages"), /equally authoritative/u);
  assert.match(note(zh, "languages"), /同等规范地位/u);
  assert.match(note(zh, "legal-status"), /不构成法律合同/u);
  assert.match(note(en, "legal-status"), /not in itself a legal contract/u);
  for (const edition of [en, zh]) {
    const license = edition.notes.find((item) => item.id === "license");
    assert.deepEqual(license?.parts.filter((part) => part.href !== undefined), [{ text: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" }]);
  }
});

test("the parser refuses a Charter it cannot read exactly", async () => {
  const source = await read(CHARTER_FILES.en);
  const meta = (attributes: string): string => source.replace(/<!-- charter [^>]*-->/u, `<!-- charter ${attributes} lang="en" -->`);
  const broken: [string, string, RegExp][] = [
    ["a section without its anchor", source.replace('<!-- section id="integrity" -->\n', ""), /has no id comment/u],
    ["markup inside the text", source.replace("Evidence should take precedence over authority", "Evidence should take **precedence** over authority"), /markup in .*integrity/u],
    ["a paragraph broken over two lines", source.replace("Evidence should take precedence over authority, and", "Evidence should take precedence over authority,\nand"), /spans two lines/u],
    ["a repeated anchor", source.replace('<!-- section id="openness" -->', '<!-- section id="integrity" -->'), /section id integrity repeats/u],
    ["a date with no revision row", meta('status="Approved" date="2099-12-31"'), /is not this text/u],
    ["a draft number the version line does not name", meta('version="0.4.2" status="Founding Draft" date="2026-12-01"'), /does not name v0\.4\.2/u],
    ["no closing lines", source.replace(/<!-- closing -->[\s\S]*?<!-- charter:end -->/u, "<!-- charter:end -->"), /no closing lines/u],
    ["a draft numbered like a software release", meta('version="1.0.0" status="Founding Draft" date="2026-12-01"'), /needs a v0\.x number/u],
    ["an approved Charter with a version number", meta('version="0.9.0" status="Approved" date="2026-12-01"'), /has no version number/u],
    ["markup in a note", source.replace("is not in itself a legal contract", "is not in itself a **legal** contract"), /markup in note legal-status/u],
    ["a link that is not https", source.replace("(https://creativecommons.org/licenses/by/4.0/)", "(http://creativecommons.org/licenses/by/4.0/)"), /markup in note license/u],
    ["a repeated note", source.replace('<!-- note id="dates" -->', '<!-- note id="amendment" -->'), /note id amendment repeats/u],
  ];
  for (const [name, markdown, error] of broken) assert.throws(() => parseCharter(markdown), error, name);
});

test("an approved Charter is identified by its dates, not by a version number", async () => {
  const source = await read(CHARTER_FILES.en);
  const current = parseCharter(source);
  assert.equal(current.version, undefined);
  assert.equal(isCharterApproved(current), true);
  // a made-up later revision, for the parser only: real dates are the founder's to record
  const revised = source
    .replace(/<!-- charter [^>]*-->/u, '<!-- charter status="Approved" date="2099-01-02" lang="en" -->')
    .replace("| --- | --- | --- | --- |\n", "| --- | --- | --- | --- |\n| — | 2099-01-02 | Approved | Revised. |\n");
  const document = parseCharter(revised);
  assert.equal(document.version, undefined);
  assert.equal(isCharterApproved(document), true);
  assert.equal(charterRevisionId(document), "2099-01-02");
  assert.deepEqual(document.revisions.map(charterRevisionId).slice(0, 2), ["2099-01-02", charterRevisionId(current)]);
  // a later revision is a new dated row, newest first
  assert.throws(() => parseCharter(revised.replace("| — | 2099-01-02 |", "| — | 2001-01-02 |").replace('date="2099-01-02"', 'date="2001-01-02"')), /newest revision first/u);
  assert.throws(() => parseCharter(revised.replace(/^(\*\*Approved [^*\n]*)\*\*$/mu, "$1 · v1.0.0**")), /names a version/u);
});

test("editions that drift apart are refused", async () => {
  const { en, zh } = await editions();
  const fewer = { ...zh, sections: zh.sections.slice(0, -1) };
  assert.throws(() => assertCharterEditionsAligned(en, fewer), /sections differ/u);
  const shorter = { ...zh, sections: zh.sections.map((section, i) => (i === 4 ? { ...section, blocks: section.blocks.slice(1) } : section)) };
  assert.throws(() => assertCharterEditionsAligned(en, shorter), /sections differ/u);
  const reversioned = { ...zh, version: "0.9.9" };
  assert.throws(() => assertCharterEditionsAligned(en, reversioned), /disagree on version/u);
  const fewerNotes = { ...zh, notes: zh.notes.slice(1) };
  assert.throws(() => assertCharterEditionsAligned(en, fewerNotes), /notes differ/u);
  const untranslatedNote = { ...en, notes: en.notes.map((note, i) => (i === 0 ? { ...note, parts: [{ text: "本宪章最初以中文起草。" }] } : note)) };
  assert.throws(() => assertCharterEditionsAligned(untranslatedNote, zh), /Chinese text in the English note/u);
  const untranslated = { ...en, sections: en.sections.map((section, i) => (i === 1 ? { ...section, blocks: [{ kind: "paragraph" as const, text: "教育的最终价值" }, ...section.blocks.slice(1)] } : section)) };
  assert.throws(() => assertCharterEditionsAligned(untranslated, zh), /Chinese text in the English edition/u);
});

const SITE_URL = "https://example.org/tb";
let root = "";
let spectrum = "";
let legacy = "";
// pages escape what HTML requires; quotes may or may not be written as entities
const page = async (directory: string, path: string): Promise<string> =>
  (await readFile(join(directory, path), "utf8")).replace(/&#(?:39|x27);/gu, "'").replace(/&quot;/gu, '"');
const shown = (text: string): string => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");

test.before(async () => {
  root = await mkdtemp(join(tmpdir(), "tutorbench-charter-"));
  spectrum = join(root, "spectrum");
  legacy = join(root, "legacy");
  await buildWebsite({ outputDirectory: spectrum, siteUrl: SITE_URL, basePath: "/tb", site: "spectrum" });
  await buildWebsite({ outputDirectory: legacy, siteUrl: SITE_URL, basePath: "/tb" });
});

test.after(async () => {
  await rm(root, { recursive: true, force: true });
});

test("the published Charter pages show every paragraph of their edition, under stable anchors", async () => {
  const { en, zh } = await editions();
  for (const [file, edition, locale] of [["charter/index.html", en, "en"], ["zh-cn/charter/index.html", zh, "zh-CN"]] as const) {
    // Chinese display lines carry <wbr> between words (breakChineseTitles) and hold their last words together
    // (class nw, breakShortChinese): where a line may break, not text
    const source = (await page(spectrum, file)).replaceAll("<wbr>", "").replace(/<span class="nw">([^<]*)<\/span>/gu, "$1");
    // the sentences a revision wrote are marked, so the revision history can point at them: a mark, not text
    const WROTE = /<span class="ch-was" data-wrote="([^"]+)" data-s="\d+">([^<]+)<\/span>/gu;
    const versions = new Set(edition.revisions.map((revision) => revision.version ?? revision.date));
    const said = charterTexts(edition).map(shown);
    const wrote = [...source.matchAll(WROTE)];
    assert.ok(wrote.length > 0, `${file}: no sentence is marked with its revision`);
    for (const [, revision, words] of wrote) {
      assert.ok(versions.has(revision ?? ""), `${file}: a mark names ${revision}, which is not in the history`);
      assert.ok(said.some((text) => text.includes(words ?? "")), `${file}: a mark holds words the Charter does not: ${words?.slice(0, 50)}`);
    }
    const unmarked = source.replace(WROTE, "$2");
    // the sentences the Archive's principles quote carry an anchor of their own (ch-q): a place to land, not text
    const QUOTED = /<span class="ch-q" id="(q-[\w-]+)">([^<]+)<\/span>/gu;
    const principles = await page(spectrum, file.replace("charter/", "archive/principles/"));
    const quoted = [...unmarked.matchAll(QUOTED)].map((match) => match[1] ?? "");
    assert.ok(quoted.length > 0, `${file}: no quoted sentence has an anchor`);
    for (const id of quoted) assert.ok(principles.includes(`charter/#${id}"`), `${file}: no principle links #${id}`);
    const html = unmarked.replace(QUOTED, "$2");
    assert.match(html, new RegExp(`<html lang="${locale}"`, "u"), file);
    for (const text of charterTexts(edition)) assert.ok(html.includes(shown(text)), `${file} does not show: ${text.slice(0, 50)}`);
    for (const section of edition.sections) {
      assert.ok(html.includes(`id="${section.id}"`), `${file}: no anchor #${section.id}`);
      assert.ok(html.includes(`href="#${section.id}"`), `${file}: the contents do not link #${section.id}`);
      assert.ok(html.includes(shown(section.title)), `${file}: no title ${section.title}`);
    }
    for (const line of edition.closing[0] ?? []) assert.ok(html.includes(shown(line)), `${file}: closing line missing: ${line}`);
    assert.ok(html.includes('id="history"') && html.includes('href="#history"'), `${file}: no revision history`);
    for (const revision of edition.revisions) assert.ok(html.includes(charterRevisionId(revision)), `${file}: revision ${charterRevisionId(revision)} missing`);
    for (const note of edition.notes) {
      assert.ok(html.includes(`id="note-${note.id}"`), `${file}: no note #note-${note.id}`);
      assert.ok(html.includes(shown(note.title)), `${file}: note title missing: ${note.title}`);
      for (const part of note.parts) assert.ok(html.includes(shown(part.text)), `${file}: note text missing: ${part.text.slice(0, 50)}`);
    }
    assert.ok(html.includes('rel="license" href="https://creativecommons.org/licenses/by/4.0/"'), `${file}: the license note does not link CC BY 4.0`);
    // like a published charter, the page carries no version number at the top: draft numbers live in
    // the revision table at the foot of the page and in the files
    const head = html.slice(html.indexOf('<header class="ch-head">'), html.indexOf("</header>", html.indexOf('<header class="ch-head">')));
    assert.ok(head.length > 0, `${file}: no title page`);
    assert.doesNotMatch(head, /\bv\d+\.\d+/u, `${file}: a version number at the top of the page`);
    // a draft is marked as one on the page; an approved Charter is not
    const draftMark = locale === "en" ? /Not yet formally approved\./u : /尚未正式批准。/u;
    if (isCharterApproved(edition)) assert.doesNotMatch(html, draftMark, file);
    else assert.match(html, draftMark, file);
    assert.ok(html.includes(`/blob/main/${CHARTER_FILES.en}`) && html.includes(`/blob/main/${CHARTER_FILES["zh-CN"]}`), `${file}: no link to the source files`);
    // a document, not a landing page: no pictures, no scripts of its own
    const main = html.slice(html.indexOf('<main id="main"'), html.indexOf("</main>"));
    assert.doesNotMatch(main, /<img\b|<picture\b|<video\b|<canvas\b|<script\b/u, `${file}: the Charter is set in type alone`);
  }
});

test("the Charter page has its own search metadata, share card and alternate language", async () => {
  for (const [file, lang, title] of [["charter/index.html", "en", "The Teachometry Charter"], ["zh-cn/charter/index.html", "zh", "Teachometry 宪章"]] as const) {
    const html = await page(spectrum, file);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE_URL}/${file.replace(/index\.html$/u, "")}">`), `${file}: canonical`);
    assert.ok(html.includes(`hreflang="zh-Hans" href="${SITE_URL}/zh-cn/charter/"`), `${file}: Chinese alternate`);
    assert.ok(html.includes(`hreflang="en" href="${SITE_URL}/charter/"`), `${file}: English alternate`);
    assert.match(html, new RegExp(`<title>${title}`, "u"), file);
    assert.ok(html.includes(`/assets/share/charter-${lang}.jpg`), `${file}: share card`);
  }
  assert.match(await readFile(join(spectrum, "sitemap.xml"), "utf8"), /\/charter\/<\/loc>/u);
  assert.ok((await readFile(join(spectrum, "llms.txt"), "utf8")).includes(`(${SITE_URL}/charter/)`));
});

test("every page reaches the Charter from the menu and the footer, and About points to it", async () => {
  for (const file of ["index.html", "zh-cn/index.html", "blog/index.html", "methodology/index.html", "zh-cn/contact/index.html"]) {
    const html = await page(spectrum, file);
    const links = html.match(/href="[^"]*charter\/"/gu) ?? [];
    assert.ok(links.length >= 2, `${file}: the Charter should be linked from the menu and the footer (${links.length})`);
  }
  assert.match(await page(spectrum, "about/index.html"), /Read the Teachometry Charter/u);
  assert.match(await page(spectrum, "zh-cn/about/index.html"), /阅读 Teachometry 宪章/u);
});

test("the generated (legacy) site carries the same text, kept out of the interface dictionary", async () => {
  const { en, zh } = await editions();
  for (const [file, edition] of [["charter/index.html", en], ["zh-cn/charter/index.html", zh]] as const) {
    const html = await page(legacy, file);
    assert.match(html, /data-source-content lang="(?:en|zh-CN)"/u, file);
    for (const text of charterTexts(edition)) assert.ok(html.includes(shown(text)), `${file} does not show: ${text.slice(0, 50)}`);
    for (const note of edition.notes) for (const part of note.parts) assert.ok(html.includes(shown(part.text)), `${file}: note text missing: ${part.text.slice(0, 50)}`);
  }
});
