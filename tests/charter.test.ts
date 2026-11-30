import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildWebsite } from "../src/cli/website-build.js";
import { assertCharterEditionsAligned, CHARTER_FILES, charterTexts, parseCharter, type CharterDocument } from "../src/site/charter.js";

// The Teachometry Charter is kept as two editions at the repository root: the founder's Chinese text
// (CHARTER.zh-CN.md) and its English translation (CHARTER.md). Both are read by the website, so the
// /charter/ pages cannot say anything the files do not. These checks keep the editions aligned, keep
// the founding text from changing without a new version, and keep the pages in step with the files.

const repository = process.cwd();
const read = (path: string): Promise<string> => readFile(join(repository, path), "utf8");
const editions = async (): Promise<{ en: CharterDocument; zh: CharterDocument }> => ({
  en: parseCharter(await read(CHARTER_FILES.en)),
  zh: parseCharter(await read(CHARTER_FILES["zh-CN"])),
});

const SECTION_IDS = ["mission", "flourishing", "accessibility", "global", "integrity", "openness", "independence", "competition", "accountability", "conflicts", "governance"];

// One fingerprint per edition of each version. Changing a word of the Charter (a title, a paragraph, an
// item, the closing) changes its fingerprint: that change belongs in a new version with its own row in
// both revision histories, approved as the Charter's Governance and Amendment section requires, and
// only then a new line here. Never update a fingerprint to make an edit of the current version pass.
const FINGERPRINTS: Record<string, { en: string; "zh-CN": string }> = {
  "0.3.0": {
    en: "16da1124d23d7fc72575ef6db28acf3a98c35df9342c79e3969e77348cb39edf",
    "zh-CN": "b103c1fb50fd1e9247b9813a8451c311cafc67b642205777ae1adf8543d4c2c7",
  },
};

function fingerprint(document: CharterDocument): string {
  const text = JSON.stringify([
    document.sections.map((section) => [section.id, section.numeral ?? null, section.title, section.blocks]),
    document.closing,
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
  assert.equal(en.version, "0.3.0");
  assert.equal(en.status, "Founding Draft");
  assert.equal(en.date, "2026-11-30");
  assert.deepEqual(en.sections.map((section) => section.id), SECTION_IDS);
  assert.deepEqual(zh.sections.map((section) => section.id), SECTION_IDS);
  assert.deepEqual(en.sections.map((section) => section.numeral ?? ""), ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "", ""]);
  assert.equal(charterTexts(en).length, charterTexts(zh).length);
  assert.equal(en.closing.length, 2, "the closing keeps its English and its Chinese stanza");
  assert.deepEqual(en.revisions.map((revision) => revision.version), zh.revisions.map((revision) => revision.version));
});

test("the founding text does not change without a new version", async () => {
  const { en, zh } = await editions();
  const expected = FINGERPRINTS[en.version];
  assert.ok(expected, `v${en.version} has no fingerprint: a new version needs one (see the comment above FINGERPRINTS)`);
  assert.equal(fingerprint(en), expected.en, `CHARTER.md changed inside v${en.version}`);
  assert.equal(fingerprint(zh), expected["zh-CN"], `CHARTER.zh-CN.md changed inside v${en.version}`);
});

test("the Charter says it is a draft and adds no claim the founder did not make", async () => {
  for (const file of [CHARTER_FILES.en, CHARTER_FILES["zh-CN"]]) {
    const text = await read(file);
    assert.match(text, /not yet formally approved|尚未正式批准/u, `${file} must say it is not yet approved`);
    assert.match(text, /founder's explicit authorization|创始人明确授权/u, `${file} must say approval needs the founder`);
  }
  const { en } = await editions();
  const english = charterTexts(en).join("\n");
  // the founder's text sets no scoring weight, claims no proven learning gain and no legal force
  assert.doesNotMatch(english, /\bweight(?:ed|s)?\b.*\blearners?\b/iu);
  assert.doesNotMatch(english, /\b(?:proven|demonstrated) (?:to )?(?:improve|raise|increase)/iu);
  assert.doesNotMatch(english, /legally binding|binding on/iu);
});

test("the parser refuses a Charter it cannot read exactly", async () => {
  const source = await read(CHARTER_FILES.en);
  const broken: [string, string, RegExp][] = [
    ["a section without its anchor", source.replace('<!-- section id="integrity" -->\n', ""), /has no id comment/u],
    ["markup inside the text", source.replace("Evidence should take precedence over authority", "Evidence should take **precedence** over authority"), /markup in .*integrity/u],
    ["a paragraph broken over two lines", source.replace("Evidence should take precedence over authority, and", "Evidence should take precedence over authority,\nand"), /spans two lines/u],
    ["a repeated anchor", source.replace('<!-- section id="openness" -->', '<!-- section id="integrity" -->'), /section id integrity repeats/u],
    ["a version with no revision row", source.replace('version="0.3.0"', 'version="0.3.1"'), /does not name v0\.3\.1|is not this version/u],
    ["no closing lines", source.replace(/<!-- closing -->[\s\S]*?<!-- charter:end -->/u, "<!-- charter:end -->"), /no closing lines/u],
  ];
  for (const [name, markdown, error] of broken) assert.throws(() => parseCharter(markdown), error, name);
});

test("editions that drift apart are refused", async () => {
  const { en, zh } = await editions();
  const fewer = { ...zh, sections: zh.sections.slice(0, -1) };
  assert.throws(() => assertCharterEditionsAligned(en, fewer), /sections differ/u);
  const shorter = { ...zh, sections: zh.sections.map((section, i) => (i === 4 ? { ...section, blocks: section.blocks.slice(1) } : section)) };
  assert.throws(() => assertCharterEditionsAligned(en, shorter), /sections differ/u);
  const reversioned = { ...zh, version: "0.3.1" };
  assert.throws(() => assertCharterEditionsAligned(en, reversioned), /disagree on version/u);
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
    const html = await page(spectrum, file);
    assert.match(html, new RegExp(`<html lang="${locale}"`, "u"), file);
    for (const text of charterTexts(edition)) assert.ok(html.includes(shown(text)), `${file} does not show: ${text.slice(0, 50)}`);
    for (const section of edition.sections) {
      assert.ok(html.includes(`id="${section.id}"`), `${file}: no anchor #${section.id}`);
      assert.ok(html.includes(`href="#${section.id}"`), `${file}: the contents do not link #${section.id}`);
      assert.ok(html.includes(shown(section.title)), `${file}: no title ${section.title}`);
    }
    for (const line of edition.closing[0] ?? []) assert.ok(html.includes(shown(line)), `${file}: closing line missing: ${line}`);
    assert.ok(html.includes('id="history"') && html.includes('href="#history"'), `${file}: no revision history`);
    for (const revision of edition.revisions) assert.ok(html.includes(`v${revision.version}`), `${file}: revision v${revision.version} missing`);
    assert.match(html, locale === "en" ? /Not yet formally approved\./u : /尚未正式批准。/u, file);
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
  }
});
