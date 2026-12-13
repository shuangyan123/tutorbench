// The website's copy of the page (demo-page.mjs): what it writes, the policy it carries, and the demo sample it makes.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { DEMO_CSP, demoHtml, writeDemo } from "./demo-page.mjs";
import { DEMO_BATCHES, demoSample, readBundle } from "./sample/generate-demo.mjs";

const here = dirname(fileURLToPath(import.meta.url));
await import("./model.js");
const M = globalThis.PremiumDashboardModel;
const index = readFileSync(join(here, "index.html"), "utf8");
const full = readBundle(readFileSync(join(here, "sample/sample-data.js"), "utf8"));
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

test("the demo page: demo mode, noindex, no connections at all, no sample loaded before the first paint", () => {
  const html = demoHtml(index);
  assert.match(html, /<meta name="observatory-mode" content="demo">/u);
  assert.match(html, /<meta name="robots" content="noindex">/u);
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html)[1];
  assert.equal(csp, DEMO_CSP);
  assert.match(csp, /connect-src 'none'/u);
  assert.doesNotMatch(csp, /file:|https?:|\*/u, "nothing beyond the page's own site");
  assert.doesNotMatch(html, /src="sample\//u);
  assert.doesNotMatch(html, /observatory-workbench/u, "no helper token");
  // Everything else is index.html as it is.
  const strip = s => s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/u, "").replace(/<meta name="(observatory-mode|robots)"[^>]*>\n/gu, "").replace(/<script src="sample\/[^"]+"><\/script>\n/gu, "");
  assert.equal(strip(html), strip(index));
  assert.throws(() => demoHtml("<html><head></head></html>"), /Content-Security-Policy/u);
});

test("writeDemo copies the page's scripts and the demo sample, and nothing else", t => {
  const out = mkdtempSync(join(tmpdir(), "observatory-demo-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const r = writeDemo(out);
  const written = walk(out).map(f => relative(out, f).split("\\").join("/")).sort();
  assert.deepEqual(written, [...r.files].sort());
  for (const f of written) assert.doesNotMatch(f, /server|test|generate|sample-data|quota-sample|README/u);
  const html = readFileSync(join(out, "index.html"), "utf8");
  for (const [, src] of html.matchAll(/<script src="([^"]+)"><\/script>/gu)) assert.ok(existsSync(join(out, src)), src);
  // The sample files the page loads in demo mode (app/02-core.js) are all there.
  const core = readFileSync(join(here, "app/02-core.js"), "utf8");
  const files = JSON.parse(/const DEMO_SAMPLE_FILES = (\[[^\]]+\]);/u.exec(core)[1]);
  assert.deepEqual(files.filter(f => !existsSync(join(out, f))), []);
  // The copied scripts are byte for byte the ones here.
  for (const f of written.filter(f => f !== "index.html" && f !== "sample/demo-sample.js")) {
    assert.equal(readFileSync(join(out, f), "utf8"), readFileSync(join(here, f), "utf8"), f);
  }
  const demo = readFileSync(join(out, "sample/demo-sample.js"));
  assert.ok(gzipSync(demo, { level: 9 }).length <= 500 * 1024, "the demo sample is at most 500 KB compressed");
  assert.equal(readBundle(demo.toString("utf8")).records.length, r.records);
});

test("the demo sample: whole batches of the synthetic sample, left as written, with something for every view", () => {
  const d = demoSample(full);
  assert.equal(d.source, "synthetic");
  assert.deepEqual(d.batches.map(b => b.batchId).sort(), [...DEMO_BATCHES].sort());
  // Nothing edited: every record, batch, report, review and gate is the full sample's own, and every record of a kept
  // batch is kept.
  const same = (part, key) => { for (const x of d[part]) assert.deepEqual(x, full[part].find(y => key(y) === key(x)), part + " " + key(x)); };
  same("records", r => r.runId); same("batches", b => b.batchId); same("reports", r => r.batchId); same("reviews", r => r.batchId);
  for (const id of DEMO_BATCHES) assert.equal(d.records.filter(r => r.batchId === id).length, full.records.filter(r => r.batchId === id).length, id);
  const lines = d.index.trim().split("\n").map(l => JSON.parse(l));
  assert.deepEqual(lines.map(l => l.runId).sort(), d.records.map(r => r.runId).sort(), "one index line per record");
  assert.ok(d.records.length >= 40 && d.records.length <= 80, d.records.length + " conversations");
  // Every view: evaluations with two setups to compare, a calibration batch and a probe batch with their files.
  const ds = M.buildDataset({ records: d.records, batches: d.batches, index: M.parseJsonl(d.index), reports: d.reports, expectations: d.expectations,
    reviews: d.reviews, gates: d.gates, probeSets: d.probes });
  assert.deepEqual(ds.warnings, []);
  assert.ok(M.calibrationBatches(ds).some(b => b.kind === "calibration"));
  assert.ok(M.probeBatches(ds).length >= 1);
  assert.ok(d.reports.length >= 2 && d.reviews.length >= 1 && d.gates.length === 1 && d.probes.length === 1);
  assert.ok(new Set(d.records.filter(r => r.batchKind === "evaluation").map(r => r.tutor.label + "/" + r.tutor.id)).size >= 2);
  assert.throws(() => demoSample(full, ["no-such-batch"]), /not in the sample/u);
});
