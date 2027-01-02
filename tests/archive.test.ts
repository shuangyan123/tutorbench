import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { buildWebsite } from "../src/cli/website-build.js";
import {
  ARCHIVE_PAGES,
  archiveEvaluatorSide,
  archivePinnedLines,
  archivePlainText,
  archiveRecordPath,
  archiveReferences,
  archiveRoutes,
  checkArchive,
  isArchivePublic,
  loadArchive,
  parseArchiveRecord,
  publicArchive,
  renderArchiveInline,
  type Archive,
} from "../src/site/archive.js";

// The Teachometry Archive indexes the project's research, open questions and ideas (archive/). A record
// reaches the website only after the founder approves it; until then it stays in the repository and in
// the founder's review preview, never on a page. These checks keep the IDs permanent, the four statuses
// apart, the evidence links pointing at what they cite, and unapproved records off the site.

const run = promisify(execFile);
const repository = process.cwd();
const spectrumSource = join(repository, "website/prototypes/spectrum");

// Every ID ever issued, with the date it was issued. IDs are never removed, renumbered or reused: a
// record that is superseded or withdrawn keeps its ID and says so. Add an entry when a record is
// opened; never change or remove one.
const ISSUED: Readonly<Record<string, string>> = {
  "RESEARCH-001": "2026-12-04",
  "RESEARCH-002": "2026-12-05",
  "RESEARCH-003": "2026-12-05",
  "RESEARCH-004": "2026-12-05",
  "RESEARCH-005": "2026-12-05",
  "RESEARCH-006": "2026-12-11",
  "RESEARCH-007": "2026-12-16",
  "RESEARCH-008": "2026-12-19",
  "RESEARCH-009": "2026-12-31",
  "QUESTION-001": "2026-12-05",
  "QUESTION-002": "2026-12-05",
  "QUESTION-003": "2026-12-05",
  "QUESTION-004": "2026-12-05",
  "QUESTION-005": "2026-12-05",
  "QUESTION-006": "2026-12-05",
  "QUESTION-007": "2026-12-05",
  "QUESTION-008": "2026-12-05",
  "QUESTION-009": "2026-12-05",
  "QUESTION-010": "2026-12-05",
  "QUESTION-011": "2026-12-05",
  "QUESTION-012": "2026-12-05",
  "QUESTION-013": "2026-12-06",
  "THOUGHT-001": "2026-12-05",
  "THOUGHT-002": "2026-12-05",
};

let archive: Archive;
let root = "";
let spectrum = "";
let legacy = "";
const SITE_URL = "https://example.org/tb";

test.before(async () => {
  archive = await loadArchive(repository);
  root = await mkdtemp(join(tmpdir(), "tutorbench-archive-"));
  spectrum = join(root, "spectrum");
  legacy = join(root, "legacy");
  await buildWebsite({ outputDirectory: spectrum, siteUrl: SITE_URL, basePath: "/tb", site: "spectrum" });
  await buildWebsite({ outputDirectory: legacy, siteUrl: SITE_URL, basePath: "/tb" });
});

test.after(async () => {
  await rm(root, { recursive: true, force: true });
});

const recordJson = async (id: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(join(repository, "archive/records", `${id.toLowerCase()}.json`), "utf8")) as Record<string, unknown>;

async function files(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(directory.length + 1).replaceAll("\\", "/")).sort();
}

test("every issued ID keeps its record and its date, and numbers run without a gap", () => {
  const issued = Object.fromEntries(archive.records.map((record) => [record.id, record.issued]));
  assert.deepEqual(issued, ISSUED, "add a new record to ISSUED; never remove or change an entry");
  // the parser's own check: a gap means an ID was removed
  const withoutTwo = { ...archive, records: archive.records.filter((record) => record.id !== "QUESTION-002") };
  assert.throws(() => checkArchive(withoutTwo, withoutTwo.records.map((record) => `${record.id.toLowerCase()}.json`)), /never removed or reused/u);
});

test("each record keeps its four statuses apart and its revisions in order", () => {
  for (const record of archive.records) {
    const { research, evidence } = record.status;
    if (record.type === "thought") assert.equal(research.value, "not-a-study", `${record.id}: a thought record is not a study`);
    else assert.notEqual(research.value, "not-a-study", record.id);
    // an evidence level above exploratory needs people outside the project, or learners
    if (evidence.value === "reviewed" || evidence.value === "supported") {
      assert.ok(evidence.basis.includes("independent") || evidence.basis.includes("learners"), `${record.id}: ${evidence.value} without independent evidence`);
    }
    const dates = record.revisions.map((revision) => revision.date);
    assert.deepEqual(dates, [...dates].sort(), `${record.id}: revisions are added in date order`);
  }
  // the research progress of a record never follows from its engineering: RESEARCH-001's engineering is complete, the research is not
  const first = archive.records.find((record) => record.id === "RESEARCH-001");
  assert.equal(first?.status.engineering.value, "completed");
  assert.equal(first?.status.research.value, "open");
});

test("a record is public only with the founder's approval date and a published revision", async () => {
  const base = await recordJson("RESEARCH-003");
  const file = "archive/records/research-003.json";
  assert.throws(() => parseArchiveRecord({ ...base, publication: { public: true } }, file), /date the founder approved/u);
  assert.throws(() => parseArchiveRecord({ ...base, publication: { public: true, approved: "2026-12-06" } }, file), /"published" revision/u);
  const revisions = [...(base.revisions as unknown[]), { date: "2026-12-06", event: "published", note: { en: "Approved by the founder.", zh: "经创始人批准。" } }];
  assert.equal(isArchivePublic(parseArchiveRecord({ ...base, revisions, publication: { public: true, approved: "2026-12-06" } }, file)), true);
  const pending = { en: "The original report is not in the repository.", zh: "原始报告不在仓库中。" };
  assert.throws(() => parseArchiveRecord({ ...base, pending, revisions, publication: { public: true, approved: "2026-12-06" } }, file), /pending cannot be public/u);
  // nothing is public by default
  for (const record of archive.records) if (isArchivePublic(record)) assert.ok(record.publication.approved !== undefined, record.id);
});

test("records keep private material out: no local paths, addresses or unlinked internal sources", async () => {
  const base = await recordJson("THOUGHT-002");
  const file = "archive/records/thought-002.json";
  const withText = (en: string): unknown => ({ ...base, line: { en, zh: "内部" } });
  assert.throws(() => parseArchiveRecord(withText("see D:\\downloads\\package.zip"), file), /local file path/u);
  assert.throws(() => parseArchiveRecord(withText("see /mnt/project-files/x"), file), /local file path/u);
  assert.throws(() => parseArchiveRecord(withText("write to someone@example.com"), file), /email address/u);
  assert.throws(() => parseArchiveRecord(withText("a 中文 word"), file), /Chinese characters/u);
  const sources = [{ kind: "internal", label: { en: "Package", zh: "包" }, ref: "https://example.com/package.zip" }];
  assert.throws(() => parseArchiveRecord({ ...base, sources }, file), /no public link/u);
  for (const record of archive.records) {
    for (const source of record.sources) if (source.kind === "internal" || source.kind === "pending") assert.equal(source.ref, undefined, `${record.id}: ${source.kind} source with a link`);
  }
});

test("a record's surface only restates its sections, in plain words, and never names more than they hold", async () => {
  const base = await recordJson("RESEARCH-001");
  const file = "archive/records/research-001.json";
  const surface = base.surface as Record<string, unknown>;
  const reach = surface.reach as Record<string, unknown>[];
  const withSurface = (change: Record<string, unknown>): unknown => ({ ...base, surface: { ...surface, ...change } });
  const row = (change: Record<string, unknown>): unknown => withSurface({ reach: [{ ...reach[0], ...change }] });
  assert.throws(() => parseArchiveRecord(withSurface({ finding: { en: "One finding. And a second one.", zh: "一个发现。" } }), file), /one sentence/u);
  assert.throws(() => parseArchiveRecord(withSurface({ finding: { en: "See [PR #446](pr:446).", zh: "见 PR #446。" } }), file), /plain text/u);
  assert.throws(() => parseArchiveRecord(withSurface({ figure: { src: "cores.webp" } }), file), /not a figure of this record/u);
  assert.throws(() => parseArchiveRecord(withSurface({ figure: { src: "verdict-{lang}.webp", detail: [0.5, 0, 0.2, 1] } }), file), /left, top, right, bottom/u);
  assert.throws(() => parseArchiveRecord(row({ see: ["nowhere"] }), file), /no section "nowhere"/u);
  assert.throws(() => parseArchiveRecord(row({ mark: "proven" }), file), /not one of covered, partly, not-yet/u);
  assert.throws(() => parseArchiveRecord(withSurface({ reach: [reach[2], reach[0]] }), file), /in the order covered, partly, not-yet/u);
  const question = await recordJson("QUESTION-001");
  assert.throws(() => parseArchiveRecord({ ...question, surface }, "archive/records/question-001.json"), /no surface/u);
  // RESEARCH-001: its surface keeps the founder's narrowed readings (cases and criteria exist for the four
  // states, which is not "covered"; real Judges, learners and any human review are not yet there)
  const first = archive.records.find((record) => record.id === "RESEARCH-001");
  const rows = first?.surface?.reach ?? [];
  assert.deepEqual(rows.map((r) => r.mark), ["covered", "partly", "not-yet"]);
  assert.equal(rows[0]?.note?.en, "in synthetic material only");
  assert.ok(!rows[0]?.items.some((item) => /four|answer-and-reasoning state/iu.test(item.en)), "the four states have cases and criteria; that is not coverage");
  for (const needed of ["Real Judges", "Real learners", "independent or human review"]) assert.ok(rows[2]?.items.some((item) => item.en.includes(needed)), `not yet: ${needed}`);
});

test("a record page with a surface keeps every section, source and revision beneath it, each folded and reachable by its anchor", async () => {
  const html = await readFile(join(spectrumSource, "archive/research-001/index.html"), "utf8");
  const record = archive.records.find((r) => r.id === "RESEARCH-001");
  assert.ok(record?.surface);
  assert.match(html, /<p class="en ax-finding">A rule verdict of Good does not mean every teaching criterion passed/u);
  for (const id of [...record.sections.map((section) => section.id), "related", "sources", "code", "missing", "history"]) {
    assert.match(html, new RegExp(`<details class="ax-part" id="${id}">`, "u"), `${id} is a folded part`);
  }
  // every revision and every pinned link is still on the page, the pinned ones also listed line by line
  for (const revision of record.revisions) assert.ok(html.includes(archivePlainText(revision.note.en).slice(-36).replaceAll("&", "&amp;")), `${revision.date} ${revision.event}`);
  const pinned = [...new Set(archiveReferences({ ...archive, records: [record] }).flatMap((ref) => (ref.kind === "repo" && ref.commit !== undefined ? [ref.url] : [])))];
  assert.ok(pinned.length > 0);
  const codePart = html.slice(html.indexOf('<details class="ax-part" id="code">'), html.indexOf('<details class="ax-part" id="missing">'));
  for (const url of pinned) assert.ok(codePart.includes(`href="${url}"`), `the code part lists ${url}`);
  // the surface's figure is a detail; the whole figure stays in its section
  assert.match(html, /<figure class="ax-fig detail">/u);
  assert.match(html, /<figure class="ax-fig" id="fig-1">/u);
});

// the width and height a WebP file holds (lossy, lossless or extended)
const webpSize = (file: Buffer): [number, number] => {
  assert.equal(file.toString("ascii", 0, 4), "RIFF");
  assert.equal(file.toString("ascii", 8, 12), "WEBP");
  const chunk = file.toString("ascii", 12, 16);
  if (chunk === "VP8 ") return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
  if (chunk === "VP8L") {
    const bits = file.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  assert.equal(chunk, "VP8X");
  return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
};

test("a figure's sharper copy holds twice the pixels of the file the record names, and dense screens are offered it", async () => {
  const folder = join(spectrumSource, "assets/archive");
  const sharp = (await readdir(folder)).filter((name) => /-2x\.webp$/u.test(name));
  assert.ok(sharp.length > 0);
  for (const name of sharp) {
    const [w, h] = webpSize(await readFile(join(folder, name.replace(/-2x\.webp$/u, ".webp"))));
    assert.deepEqual(webpSize(await readFile(join(folder, name))), [w * 2, h * 2], name);
  }
  // RESEARCH-001's surface detail and its whole figure both name the copy for their language
  const html = await readFile(join(spectrumSource, "archive/research-001/index.html"), "utf8");
  for (const lang of ["en", "zh"]) {
    assert.equal(html.split(`src="../../assets/archive/verdict-${lang}.webp" srcset="../../assets/archive/verdict-${lang}-2x.webp 2x"`).length - 1, 2, lang);
  }
});

test("every sharper copy on the site is the same picture with clearly more pixels, and the pages say its true width", async () => {
  const assets = join(spectrumSource, "assets");
  const all = await readdir(spectrumSource, { recursive: true });
  const sharp = all.map((name) => name.replaceAll("\\", "/")).filter((name) => /^assets\/.*-(?:2x|4k)\.webp$/u.test(name)).map((name) => name.slice("assets/".length));
  for (const name of ["about/press-2x.webp", "method/price-tag-2x.webp", "archive/cores-wide-2x.webp", "journal/stones-2x.webp", "cases/cabinet-4k.webp"]) assert.ok(sharp.includes(name), name);
  for (const name of sharp) {
    const [w, h] = webpSize(await readFile(join(assets, name.replace(/-(?:2x|4k)\.webp$/u, ".webp"))));
    const [W, H] = webpSize(await readFile(join(assets, name)));
    assert.ok(W >= w * 1.3, `${name}: ${W} px is hardly more than ${w}`);
    assert.ok(Math.abs(H - (W * h) / w) <= 2, `${name}: ${W} x ${H} is not cut like ${w} x ${h}`);
  }
  // a wrong width in srcset makes the browser pick a picture that is too small, or load one that is too large
  let widths = 0;
  for (const page of all.filter((name) => name.endsWith(".html"))) {
    const html = await readFile(join(spectrumSource, page), "utf8");
    for (const [tag] of html.matchAll(/<(?:img|source)\b[^>]*\ssrcset="[^"]*"[^>]*>/gu)) {
      const src = /\ssrc="([^"]+)"/u.exec(tag)?.[1];
      for (const candidate of /\ssrcset="([^"]*)"/u.exec(tag)![1]!.split(",")) {
        const [file, size] = candidate.trim().split(/\s+/u);
        if (!file?.endsWith(".webp") || size === undefined) continue;
        const [W] = webpSize(await readFile(join(spectrumSource, page, "..", file)));
        const named = size.endsWith("w") ? Number(size.slice(0, -1)) : Number(size.slice(0, -1)) * webpSize(await readFile(join(spectrumSource, page, "..", src!)))[0];
        assert.equal(W, named, `${page}: ${candidate.trim()}`);
        widths += 1;
      }
    }
  }
  assert.ok(widths > 100, String(widths));
  const offered: readonly (readonly [string, string])[] = [["about/index.html", "about/press-2x"], ["methodology/index.html", "method/price-tag-2x"], ["archive/index.html", "archive/cores-wide-2x"], ["data/cases/index.html", "cases/cabinet-4k"], ["methodology/index.html", "method/wring-4k"]];
  for (const [page, picture] of offered) {
    const html = await readFile(join(spectrumSource, page), "utf8");
    assert.match(html, new RegExp(`srcset="[^"]*${picture.replace("/", "\\/")}\\.webp (?:2x|\\d{4}w)`, "u"), page);
  }
});

test("a link pinned to a commit names a file that existed there, with the lines it cites", async (t) => {
  const pinned = archiveReferences(archive).filter((ref) => ref.kind === "repo" && ref.commit !== undefined);
  assert.ok(pinned.length > 0);
  const shallow = (await run("git", ["rev-parse", "--is-shallow-repository"], { cwd: repository })).stdout.trim() === "true";
  for (const ref of pinned) {
    if (ref.kind !== "repo" || ref.commit === undefined) continue;
    let text: string;
    try {
      text = (await run("git", ["show", `${ref.commit}:${ref.path}`], { cwd: repository, maxBuffer: 64 * 1024 * 1024 })).stdout;
    } catch (error) {
      // a shallow checkout (as in CI) does not hold the commit; a full clone must
      if (shallow) {
        t.diagnostic(`not checked in a shallow clone: ${ref.commit.slice(0, 7)}:${ref.path}`);
        continue;
      }
      throw error;
    }
    const lines = /^#L(\d+)(?:-L(\d+))?$/u.exec(ref.anchor);
    if (lines !== null) {
      const last = Number(lines[2] ?? lines[1]);
      assert.ok(text.split("\n").length >= last, `${ref.path} at ${ref.commit.slice(0, 7)} has fewer than ${last} lines`);
    }
  }
});

test("the lines of code a record opens in place are the lines at that commit", async (t) => {
  const folder = join(spectrumSource, "assets/archive/code");
  const published = publicArchive(archive);
  for (const record of published.records) {
    const pinned = archiveReferences({ ...published, records: [record], principles: [], strata: [] }).flatMap((ref) => (ref.kind === "repo" && archivePinnedLines(ref) !== undefined ? [ref] : []));
    if (pinned.length === 0) continue;
    const text = await readFile(join(folder, `${record.id.toLowerCase()}.json`), "utf8");
    assert.doesNotMatch(text, /evaluatorOnly|evaluatorReferenceState|groundTruth/iu, `${record.id}: lines from the evaluator's side stay in the repository`);
    const kept = JSON.parse(text) as Record<string, { path: string; commit: string; from: number; lines: string[] }>;
    const linked = new Set(pinned.map((ref) => ref.url));
    assert.ok(Object.keys(kept).every((url) => linked.has(url)), `${record.id}: run website/prototypes/spectrum/tools/archive-code.mjs`);
    for (const ref of pinned) {
      const range = archivePinnedLines(ref);
      if (ref.commit === undefined || range === undefined) continue;
      const place = kept[ref.url];
      assert.equal(place?.path ?? ref.path, ref.path);
      assert.equal(place?.from ?? range[0], range[0]);
      const source = await run("git", ["show", `${ref.commit}:${ref.path}`], { cwd: repository, maxBuffer: 64 * 1024 * 1024 }).then((result) => result.stdout, () => undefined);
      const lines = source?.split("\n").slice(range[0] - 1, range[1]);
      if (lines === undefined) t.diagnostic(`not compared in a shallow clone: ${ref.commit.slice(0, 7)}:${ref.path}`);
      else if (place === undefined) assert.ok(archiveEvaluatorSide(lines), `${ref.url} does not open in place: run website/prototypes/spectrum/tools/archive-code.mjs`);
      else assert.deepEqual(place.lines, lines, ref.url);
    }
  }
});

test("inline links draw only what may be shown", () => {
  const html = renderArchiveInline("see [`case-001`](repo:docs/roadmap.md) and [QUESTION-001](record:QUESTION-001)", (ref) => (ref.kind === "record" ? undefined : "https://example.org/x"));
  assert.match(html, /<a class="link" href="https:\/\/example\.org\/x" rel="noopener"><code>case-001<\/code><\/a>/u);
  assert.ok(html.endsWith(" and QUESTION-001"), "a record that is not shown is named, not linked");
  assert.equal(archivePlainText("[`a`](pr:1), *b*"), "a, b");
});

test("the principles and strata point to public sources, never to a record", () => {
  const withRecord = {
    ...archive,
    principles: [{ ...archive.principles[0]!, where: { en: "[RESEARCH-001](record:RESEARCH-001)", zh: "[RESEARCH-001](record:RESEARCH-001)" } }],
  };
  assert.throws(() => checkArchive(withRecord, withRecord.records.map((record) => `${record.id.toLowerCase()}.json`)), /not to records/u);
});

test("a public record never names a record that is not public", () => {
  const names = (id: string) => ({ en: `See [${id}](record:${id}).`, zh: `见 [${id}](record:${id})。` });
  const records = archive.records.map((record) => {
    if (record.id === "RESEARCH-002") return { ...record, publication: { public: false } };
    if (record.id === "QUESTION-001") return { ...record, abstract: names("RESEARCH-002"), publication: { public: true, approved: "2026-12-05" } };
    return record;
  });
  assert.throws(() => checkArchive({ ...archive, records }, records.map((record) => `${record.id.toLowerCase()}.json`)), /QUESTION-001 is public but names RESEARCH-002/u);
});

test("the committed Archive pages are what the generator writes from the records", async () => {
  // A change to the generator, its styles' markup or a record must be followed by a rebuild, or the
  // site ships pages that no longer match their stylesheet.
  const { stdout } = await run(process.execPath, [join(spectrumSource, "tools/build-archive.mjs"), "--check"], { cwd: repository });
  assert.match(stdout, /up to date/u);
});

test("the site's Archive pages hold only approved records, and every page they need exists", async () => {
  const published = publicArchive(archive);
  const hidden = archive.records.filter((record) => !isArchivePublic(record));
  const pages = (await files(join(spectrumSource, "archive"))).map((path) => `archive/${path}`);
  const expected = archiveRoutes(published).map((route) => `${route.slice(1)}index.html`).sort();
  assert.deepEqual(pages, expected, "run website/prototypes/spectrum/tools/build-archive.mjs");
  for (const path of pages) {
    const html = await readFile(join(spectrumSource, path), "utf8");
    assert.doesNotMatch(html, /ax-preview|ax-stamp|Awaiting approval|待批准/u, `${path}: a preview was committed`);
    assert.doesNotMatch(html, /fonts\.googleapis\.com/u, `${path}: the site serves its own fonts`);
    for (const record of hidden) {
      const slug = record.id.toLowerCase();
      assert.doesNotMatch(html, new RegExp(`href="[^"]*(?:archive/|\\.\\./)${slug}/|#${slug}"`, "u"), `${path} links ${record.id}, which is not public`);
      for (const title of [archivePlainText(record.title.en), archivePlainText(record.title.zh)]) assert.ok(!html.includes(title), `${path} shows the title of ${record.id}, which is not public`);
    }
  }
  for (const record of published.records) {
    const [file, anchor] = archiveRecordPath(record.id).split("#");
    const html = await readFile(join(spectrumSource, `${file}index.html`), "utf8");
    assert.ok(html.includes(record.id) && (anchor === undefined || html.includes(`id="${anchor}"`)), `${record.id} is public but not on the site`);
  }
});

test("the published Archive has its routes in both languages, with metadata and a share card", async () => {
  for (const path of Object.values(ARCHIVE_PAGES)) {
    for (const [file, lang] of [[`${path}index.html`, "en"], [`zh-cn/${path}index.html`, "zh"]] as const) {
      const html = await readFile(join(spectrum, file), "utf8");
      assert.ok(html.includes(`<link rel="canonical" href="${SITE_URL}/${file.replace(/index\.html$/u, "")}">`), `${file}: canonical`);
      assert.ok(html.includes(`/assets/share/archive-${lang}.jpg`), `${file}: share card`);
      assert.match(html, lang === "zh" ? /<html lang="zh-CN"/u : /<html lang="en"/u, file);
      const legacyHtml = await readFile(join(legacy, file), "utf8");
      assert.match(legacyHtml, /data-source-content/u, `${file}: generated page`);
    }
  }
  const sitemap = await readFile(join(spectrum, "sitemap.xml"), "utf8");
  for (const path of Object.values(ARCHIVE_PAGES)) assert.ok(sitemap.includes(`${SITE_URL}/${path}</loc>`), `sitemap: ${path}`);
  const home = await readFile(join(spectrum, "index.html"), "utf8");
  assert.ok((home.match(/href="[^"]*archive\/"/gu) ?? []).length >= 2, "the Archive is reached from the menu and the footer");
});
