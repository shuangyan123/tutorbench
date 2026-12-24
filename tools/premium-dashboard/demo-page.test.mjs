// The website's copy of the page (demo-page.mjs): what it writes, the policy it carries, and the sample it opens on.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import vm from "node:vm";
import { DEMO_CSP, DEMO_ON_REQUEST, DEMO_SAMPLES, demoHtml, pageScripts, writeDemo, writeDemoFiles } from "./demo-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
await import("./model.js");
const M = globalThis.PremiumDashboardModel;
const index = readFileSync(join(here, "index.html"), "utf8");
// A sample script run as the page runs it: it sets globalThis.PREMIUM_SAMPLE.
const readBundle = text => { const g = {}; vm.runInNewContext(text, { globalThis: g }); return JSON.parse(JSON.stringify(g.PREMIUM_SAMPLE)); };
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

test("the demo page: demo mode, noindex, no connections at all, no sample loaded before the first paint", () => {
  const html = demoHtml(index);
  assert.match(html, /<meta name="observatory-mode" content="demo">/u);
  assert.match(html, /<meta name="robots" content="noindex">/u);
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html)[1];
  assert.equal(csp, DEMO_CSP);
  assert.match(csp, /connect-src 'none'/u);
  assert.match(csp, /img-src 'self' data:; font-src 'self'/u, "its pictures and its type come from beside the page");
  assert.doesNotMatch(csp, /file:|https?:|\*/u, "nothing beyond the page's own site");
  assert.doesNotMatch(html, /src="sample\//u);
  assert.doesNotMatch(html, /observatory-workbench/u, "no helper token");
  // Everything else is index.html as it is.
  const strip = s => s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/u, "").replace(/<meta name="(observatory-mode|robots)"[^>]*>\n/gu, "").split("\n").filter(l => !l.startsWith('<script src="sample/')).join("\n");
  assert.equal(strip(html), strip(index));
  assert.throws(() => demoHtml("<html><head></head></html>"), /Content-Security-Policy/u);
});

test("writeDemo copies the page's scripts, its look and the synthetic samples, unchanged, and nothing else", t => {
  const out = mkdtempSync(join(tmpdir(), "observatory-demo-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const r = writeDemo(out);
  const written = walk(out).map(f => relative(out, f).split("\\").join("/")).sort();
  assert.deepEqual(written, [...r.files].sort());
  for (const f of written) assert.doesNotMatch(f, /server|test|generate|quota-sample|README/u);
  const html = readFileSync(join(out, "index.html"), "utf8");
  for (const [, src] of html.matchAll(/\ssrc="([^"]+)"/gu)) assert.ok(existsSync(join(out, src)), src);
  // The sample files the page loads in demo mode (app/02-core.js) are the ones copied.
  const core = readFileSync(join(here, "app/02-core.js"), "utf8");
  assert.deepEqual(JSON.parse(/const DEMO_SAMPLE_FILES = (\[[^\]]+\]);/u.exec(core)[1]), DEMO_SAMPLES);
  // The comparison demonstration is loaded only when asked for (app/21-compare.js), from the file copied beside the page.
  const compare = readFileSync(join(here, "app/21-compare.js"), "utf8");
  assert.deepEqual([JSON.parse(/const CMP_DEMO_FILE = ("[^"]+");/u.exec(compare)[1])], DEMO_ON_REQUEST);
  for (const f of DEMO_ON_REQUEST) assert.ok(written.includes(f), f);
  // Byte for byte the files here.
  for (const f of written.filter(f => f !== "index.html")) assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(here, f))), f);
  // The look: every picture and typeface the stylesheet names, but not the scripts that render them.
  const css = readFileSync(join(here, "look/look.css"), "utf8");
  for (const [, url] of css.matchAll(/url\("?([^")]+)"?\)/gu)) if (!url.startsWith("data:")) assert.ok(written.includes("look/" + url), url);
  for (const hour of ["morning", "day", "evening", "night"]) for (const pile of [0, 1, 11]) assert.ok(written.includes(`look/desk-${hour}-${pile}.webp`), `${hour} ${pile}`);
  assert.ok(!written.some(f => f.startsWith("look/render/")), "the render scripts stay in the repository");
  // The website build copies the same files without the page (it makes its own).
  const site = mkdtempSync(join(tmpdir(), "observatory-site-"));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  assert.deepEqual([...writeDemoFiles(site)].sort(), written.filter(f => f !== "index.html"));
});

test("the sample the demo opens on: synthetic, at most 500 KB compressed, with something for every view", () => {
  const text = readFileSync(join(here, "sample/sample-data.js"));
  assert.ok(gzipSync(text, { level: 9 }).length <= 500 * 1024, "at most 500 KB compressed");
  const d = readBundle(text.toString("utf8"));
  assert.equal(d.source, "synthetic");
  assert.match(d.note, /Synthetic sample/u);
  const ds = M.buildDataset({ records: d.records, batches: d.batches, index: M.parseJsonl(d.index), reports: d.reports, expectations: d.expectations,
    reviews: d.reviews, gates: d.gates, probeSets: d.probes });
  assert.ok(M.calibrationBatches(ds).some(b => b.kind === "calibration"));
  assert.ok(M.probeBatches(ds).length >= 1);
  assert.ok(new Set(d.records.filter(r => r.batchKind === "evaluation").map(r => r.tutor.label + "/" + r.tutor.id)).size >= 2);
  // Nothing in it points at anyone's computer or account.
  assert.doesNotMatch(text.toString("utf8"), /[A-Z]:\\\\|\/home\/|\/Users\/|@gmail|sk-[A-Za-z0-9]{10}/u);
  for (const f of [...DEMO_SAMPLES.slice(1), ...DEMO_ON_REQUEST]) assert.doesNotMatch(readFileSync(join(here, f), "utf8"), /[A-Z]:\\\\(?!runs)|\/home\/|\/Users\/|@gmail|sk-[A-Za-z0-9]{10}/u, f);
});

// Safari before 16.4 (iOS 16.3 and older) cannot parse a regular expression with a look-behind: one such pattern stops
// its whole script from loading, and the page then breaks wherever that script's names are used (it did in
// app/10-instruments.js until DM-001-F). The page and the website's copy load the same scripts, so none may hold one.
test("no script the page loads uses a look-behind, which Safari before 16.4 cannot parse", () => {
  const scripts = pageScripts(index);
  assert.ok(scripts.length >= 20, "index.html loads its scripts");
  const found = scripts.flatMap(file => readFileSync(join(here, file), "utf8").split("\n")
    .flatMap((line, i) => (/\(\?<[=!]/u.test(line) ? [file + ":" + (i + 1)] : [])));
  assert.deepEqual(found, []);
});
