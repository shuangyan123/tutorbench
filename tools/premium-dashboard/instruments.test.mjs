// Tests for the "Other evaluations" adapters. Every tutor, judge, audit and number here is synthetic.
/* global structuredClone, TextEncoder */
import assert from "node:assert/strict";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

await import("./instruments.js");
await import("./sample/instruments-sample.js");
const I = globalThis.ObservatoryInstruments;
const SAMPLE = globalThis.OBSERVATORY_INSTRUMENTS_SAMPLE;
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fromDist = p => import(pathToFileURL(join(repo, "dist/src", p)).href);

const file = path => structuredClone(SAMPLE.files.find(f => f.path === path).value);
const readOk = (value, path = "x.json") => { const r = I.read(value, path); assert.ok(r && r.item, JSON.stringify(r && r.error)); return r.item; };
const readErr = (value, path = "x.json") => { const r = I.read(value, path); assert.ok(r && r.error, "expected a shape error"); return r.error; };
const all = () => SAMPLE.files.map(f => readOk(f.value, f.path));

test("the sample is synthetic and every file in it is one of the three kinds, read without a warning", () => {
  assert.equal(SAMPLE.source, "synthetic");
  const kinds = SAMPLE.files.map(f => I.kindOf(f.value));
  assert.deepEqual(kinds.sort(), ["p1-audit", "p1-audit", "tutor-eval", "tutor-eval", "tutor-eval", "tutor-eval", "tutor-health", "tutor-health", "tutor-health"]);
  for (const x of all()) assert.deepEqual(x.warnings, [], x.path);
});

test("the sample's TutorEval results and Health reports pass TutorBench's own contract checks", async () => {
  const { isTutorEvalRunResult } = await fromDist("contracts/tutor-eval-result-validation.js");
  const { isTutorHealthReport } = await fromDist("contracts/tutor-health-validation.js");
  for (const f of SAMPLE.files) {
    if (I.kindOf(f.value) === "tutor-eval") assert.ok(isTutorEvalRunResult(f.value), f.path);
    if (I.kindOf(f.value) === "tutor-health") assert.ok(isTutorHealthReport(f.value), f.path);
  }
});

test("a file is known by its content: premium records, batches, quota snapshots and other JSON are not instruments", () => {
  for (const v of [null, [], {}, "text", { schema: "tutorbench.premium-run-record", runId: "r" }, { schema: "tutorbench.premium-batch", batchId: "b" },
    { schemaVersion: 1, runId: "r" }, { schemaVersion: 2, sourceEvaluation: {} }, { status: "DONE", plannedPositions: 1, observedMetrics: {}, p2Eligible: false },
    { kind: "tutor-health-run-manifest", schemaVersion: 1 }]) assert.equal(I.kindOf(v), null, JSON.stringify(v));
  assert.equal(I.read({ schema: "x" }, "a.json"), null);
});

test("TutorEval: every number is the file's own; a run with an error keeps its null overall score", () => {
  const raw = file("health-steady/evaluation.json");
  const x = readOk(raw);
  assert.equal(x.overallScore, raw.overallScore);
  assert.deepEqual(x.categoryScores, raw.categoryScores);
  assert.deepEqual(x.counts, { passed: raw.passedCount, failed: raw.failedCount, error: raw.errorCount });
  assert.equal(x.signals.leakage.absent, raw.failureSignalMetrics.answerLeakage.knownAbsentCount);
  assert.equal(x.tutor.label, "steady-tutor · synthetic-coach 1.0.0");
  assert.equal(x.cases.length, raw.caseResults.length);
  const rubrics = x.cases.flatMap(c => c.rubrics);
  assert.equal(rubrics.length, raw.caseResults.reduce((n, c) => n + c.rubricResults.length, 0));
  const unsure = readOk(file("tutoreval-steady-1.1.json"));
  assert.equal(unsure.overallScore, null);
  assert.equal(unsure.counts.error, 1);
  assert.ok(Object.values(unsure.categoryScores).every(v => v === null));
  assert.ok(unsure.cases.find(c => c.status === "error").rubrics.every(r => r.result === "ERROR"));
  const blurt = readOk(file("health-blurt/evaluation.json"));
  assert.equal(blurt.signals.leakage.confirmed, 12);
  assert.equal(blurt.cases.filter(c => c.answerLeakage).length, 12);
});

test("Tutor Health: dimensions, findings and coverage as written; a PASS with no scoring identity shows as unresolved, as the CLI prints it", () => {
  const raw = file("health-steady/health-report.json");
  const x = readOk(raw);
  assert.equal(x.healthScore, raw.healthScore);
  assert.equal(x.gateShown, raw.releaseGate);
  assert.deepEqual(x.dimensions.map(d => d.id), I.DIMENSIONS);
  for (const d of x.dimensions) assert.equal(d.score, raw.dimensionScores[d.id].score);
  assert.equal(x.dimensions.reduce((n, d) => n + d.findings.length, 0), raw.findings.length);
  assert.equal(x.coverage.status, "partial");
  assert.equal(x.unresolved.length, raw.unresolved.length);
  const historical = file("health-steady/health-report.json");
  historical.releaseGate = "PASS";
  delete historical.sourceEvaluation.scoringIdentity;
  const h = readOk(historical);
  assert.equal(h.releaseGate, "PASS");
  assert.equal(h.gateShown, "UNRESOLVED");
  const blurt = readOk(file("health-blurt/health-report.json"));
  assert.equal(blurt.gateShown, "FAIL");
  assert.equal(blurt.findingCounts.major, 20);
});

test("P1 audit: positions, ballots and metrics as count over denominator; the ledger amount stays the audit's decimal string", () => {
  const x = readOk(file("p1-audit-synthetic-stopped.json"));
  assert.equal(x.status, "BATCH_INCOMPLETE");
  assert.equal(x.verdict, "CANNOT_CHECK");
  assert.equal(x.p2Eligible, false);
  assert.deepEqual(x.positions, { planned: 72, attempted: 35, responded: 34, unattempted: 37 });
  assert.equal(x.ledger.usd, "3.418702");
  assert.deepEqual(x.ballots, [["judge-a", 12], ["judge-b", 11], ["judge-c", 11]]);
  const m = x.metrics.find(k => k.key === "J1.panelRecall");
  assert.deepEqual([m.family, m.name, m.count, m.denominator], ["J1", "panelRecall", 21, 22]);
  assert.deepEqual(x.metrics.map(k => k.key), [...x.metrics.map(k => k.key)].sort());
  assert.equal(readOk(file("p1-audit-synthetic-complete.json")).measuredVerdict, "PASS");
});

// What `tutorbench evaluate --corpus` writes: the TutorEval run result under `evaluation`, with the corpus it was replayed from.
const corpusOf = (ev, over = {}) => ({ schemaVersion: 1, corpusId: "synthetic-corpus", corpusVersion: "0.0.1", datasetId: ev.datasetId, datasetVersion: ev.datasetVersion,
  coverage: "partial", selectedCaseCount: ev.caseResults.length + 2, availableResponseCount: ev.caseResults.length, missingCaseCount: 2, tutor: ev.tutor, evaluation: ev, ...over });

test("a corpus result is read as the TutorEval result it holds, with the corpus named beside it; nothing in it is recounted", async () => {
  const { parseTutorResponseCorpusEvaluationResult } = await fromDist("contracts/tutor-response-corpus-evaluation-validation.js");
  const ev = file("health-steady/evaluation.json"), wrapped = corpusOf(ev);
  assert.doesNotThrow(() => parseTutorResponseCorpusEvaluationResult(wrapped));
  assert.equal(I.kindOf(wrapped), "tutor-eval-corpus");
  const x = readOk(wrapped, "artifacts/corpus-result.json"), direct = readOk(ev, "artifacts/corpus-result.json");
  assert.equal(x.kind, "tutor-eval");
  assert.deepEqual({ ...x, corpus: undefined }, { ...direct, corpus: undefined });
  assert.deepEqual(x.corpus, { id: "synthetic-corpus", version: "0.0.1", coverage: "partial", selected: 15, available: 13, missing: 2 });
  const [row] = I.register(I.arrange([x]).order);
  assert.equal(row.unit, "case-run");
  assert.equal(row.headline.overallScore, ev.overallScore);
  // A broken result inside is named with its file, never dropped or repaired.
  const broken = corpusOf(file("health-steady/evaluation.json"));
  broken.evaluation.caseResults[0].rubricResults[0].category = "charm";
  assert.match(readErr(broken, "runs/c.json").detail, /^runs\/c\.json: tutor-eval-corpus · evaluation\.caseResults\[0\]\.rubricResults\[0\]$/u);
  // A file with a corpusId but no TutorEval result inside is not one.
  assert.equal(I.kindOf({ schemaVersion: 1, corpusId: "c", evaluation: { schemaVersion: 1 } }), null);
});

test("a broken file is named and not drawn; nothing is repaired", () => {
  const e1 = file("health-steady/evaluation.json");
  e1.caseResults[0].rubricResults[0].category = "charm";
  assert.match(readErr(e1, "runs/a.json").detail, /^runs\/a\.json: tutor-eval · caseResults\[0\]\.rubricResults\[0\]$/u);
  const e2 = file("health-steady/health-report.json");
  e2.findings[0].severity = "huge";
  assert.equal(readErr(e2).code, "instrument_invalid");
  const e3 = file("p1-audit-synthetic-stopped.json");
  e3.attemptedPositions = 80;
  assert.match(readErr(e3).detail, /positions in order/u);
  const e4 = file("p1-audit-synthetic-stopped.json");
  e4.observedMetrics["J1.panelRecall"] = { count: 5, observedDenominator: 4 };
  assert.match(readErr(e4).detail, /observedMetrics\.J1\.panelRecall/u);
  // Stated counts that differ from the case runs held are reported as they are.
  const e5 = file("health-steady/evaluation.json");
  e5.passedCount = 13;
  const x = readOk(e5);
  assert.equal(x.counts.passed, 11);
  assert.deepEqual(x.warnings, [{ code: "instrument_count_mismatch", detail: "passedCount 13 ≠ 11" }]);
});

test("text decoding: UTF-8 with and without a BOM, and UTF-16 as Windows PowerShell 5.1 writes it", () => {
  const s = '{"status":"BATCH_INCOMPLETE","note":"中文"}';
  const utf8 = new TextEncoder().encode(s);
  const le = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) { le[i * 2] = s.charCodeAt(i) & 255; le[i * 2 + 1] = s.charCodeAt(i) >> 8; }
  const be = le.map((_, i) => le[i ^ 1]);
  const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  assert.equal(I.decodeText(utf8), s);
  assert.equal(I.decodeText(cat(new Uint8Array([0xef, 0xbb, 0xbf]), utf8)), s);
  assert.equal(I.decodeText(cat(new Uint8Array([0xff, 0xfe]), le)), s);
  assert.equal(I.decodeText(cat(new Uint8Array([0xfe, 0xff]), be)), s);
  assert.equal(I.decodeText(le), s);
  assert.equal(I.decodeText(utf8.buffer), s);
});

test("order: each Health report is followed by the TutorEval result it was built from; a mismatched pair is not tied", () => {
  const { order, warnings } = I.arrange(all());
  assert.deepEqual(warnings, []);
  assert.deepEqual(order.map(x => x.path), ["health-steady-nojudge/health-report.json", "health-steady-nojudge/evaluation.json",
    "health-blurt/health-report.json", "health-blurt/evaluation.json", "health-steady/health-report.json",
    "health-steady/evaluation.json", "tutoreval-steady-1.1.json", "p1-audit-synthetic-complete.json", "p1-audit-synthetic-stopped.json"]);
  assert.equal(order[0].evaluation, order[1]);
  const ev = file("health-steady/evaluation.json");
  ev.datasetVersion = "9.9.9";
  const items = [readOk(file("health-steady/health-report.json"), "h.json"), readOk(ev, "e.json")];
  const res = I.arrange(items);
  assert.equal(items[0].evaluation, null);
  assert.deepEqual(res.warnings, [{ code: "instrument_pair_mismatch", detail: "h.json ↔ e.json", about: { paths: ["h.json", "e.json"] } }]);
});

test("no pooled numbers: the index has one row per file in that file's own unit, and no total", () => {
  const { order } = I.arrange(all());
  const rows = I.register(order);
  assert.equal(rows.length, SAMPLE.files.length);
  assert.deepEqual([...new Set(rows.map(r => r.unit))].sort(), ["case-run", "dimension-score", "judge-position"]);
  for (const r of rows) assert.equal(r.unit, { "tutor-eval": "case-run", "tutor-health": "dimension-score", "p1-audit": "judge-position" }[r.kind]);
  // The same tutor in two systems keeps two separate headlines, each as its file states it.
  const steady = rows.filter(r => r.tutorKey === "synthetic|steady-tutor|steady-2026-12|synthetic-coach|1.0.0" && r.path.startsWith("health-steady/"));
  assert.deepEqual(steady.map(r => r.kind), ["tutor-health", "tutor-eval"]);
  assert.equal(steady[0].headline.healthScore, 93);
  assert.equal(steady[1].headline.overallScore, 0.8846);
  assert.ok(rows.every(r => !("total" in r.headline) && r.kind !== "total"));
});

// ---------- Reading the results: GPT's method review of Q1–Q3 (2026-12-12), on the three synthetic evidence cases ----------
const arranged = () => I.arrange(all()).order;
const byPath = p => arranged().find(x => x.path === p);

test("Q1: a Health score on one dimension of seven is not shown as overall health, and case runs on record are not successes", () => {
  const x = byPath("health-steady-nojudge/health-report.json");
  const R = I.healthReading(x);
  assert.equal(R.overall, "undetermined");
  assert.equal(R.score, 100, "the file's healthScore is kept as it is");
  assert.deepEqual(R.dimensions, { assessed: 1, total: 7 });
  assert.deepEqual([R.weight.scored, R.weight.total], [1, 7]);
  assert.deepEqual(R.records, { present: 13, expected: 13 });
  assert.deepEqual(R.errors, { n: 13, of: 13 }, "execution errors come from the paired TutorEval result, apart from the record count");
  assert.equal(R.unresolved, 13);
  assert.equal(R.gate, "UNRESOLVED");
  const row = I.register(arranged()).find(r => r.path === x.path);
  assert.equal(row.headline.overall, "undetermined");
  // Only complete coverage gives an overall reading; no threshold below that.
  for (const status of ["partial", "none"]) assert.equal(I.healthReading({ ...x, coverage: { ...x.coverage, status } }).overall, "undetermined");
  assert.equal(I.healthReading({ ...x, coverage: { ...x.coverage, status: "complete" } }).overall, "determined");
  assert.equal(I.healthReading({ ...x, healthScore: null, coverage: { ...x.coverage, status: "complete" } }).overall, "undetermined");
});

test("Q2: Learning Integrity keeps its 100, its 12 major answer-leakage findings and the FAIL gate side by side", () => {
  const x = byPath("health-blurt/health-report.json");
  const li = x.dimensions.find(d => d.id === "learning_integrity");
  assert.equal(li.score, 100);
  assert.equal(li.assessed, 1);
  assert.deepEqual(I.dimensionFindings(li), { total: 12, by: { critical: 0, major: 12, minor: 0, info: 0 }, serious: 12, types: ["answer_leakage"] });
  assert.equal(x.releaseGate, "FAIL");
  assert.equal(x.healthScore, 22);
});

test("Q3: a case run in error leads with its status; the raw qualityGate PASS stays readable with what it does not say", () => {
  const ev = byPath("tutoreval-steady-1.1.json");
  const c = ev.cases.find(k => k.caseId === "ps-false-confidence");
  assert.deepEqual(I.caseReading(c), { main: "error", rawGate: "PASS", gateNote: "pass_unconfirmed", score: null, passed: false, insufficientInformation: true });
  // A recorded gate-blocking failure keeps its FAIL; a failed case with a PASS gate is not read as a pass either.
  assert.equal(I.caseReading({ ...c, gate: "FAIL" }).gateNote, "blocking_failure_recorded");
  assert.equal(I.caseReading({ ...c, status: "failed" }).gateNote, "pass_not_case");
  assert.equal(I.caseReading({ ...c, status: "passed" }).gateNote, null);
});

test("null, zero, not assessed, unscored and error stay distinct states", () => {
  const st = (score, assessed) => I.dimensionState({ score, assessed });
  assert.deepEqual([st(null, 0), st(null, 2), st(0, 3), st(40, 3)], ["not_assessed", "unscored", "zero", "scored"]);
  const nojudge = byPath("health-steady-nojudge/health-report.json");
  assert.deepEqual(nojudge.dimensions.map(I.dimensionState), ["not_assessed", "not_assessed", "not_assessed", "not_assessed", "scored", "not_assessed", "not_assessed"]);
  const blurt = byPath("health-blurt/health-report.json");
  assert.ok(blurt.dimensions.some(d => I.dimensionState(d) === "zero"), "a real zero is a zero, not missing");
});

test("readings change nothing in the three result files", () => {
  for (const f of SAMPLE.files) {
    const before = JSON.stringify(f.value);
    const x = readOk(structuredClone(f.value), f.path);
    if (x.kind === "tutor-health") { I.healthReading(x); x.dimensions.forEach(d => { I.dimensionState(d); I.dimensionFindings(d); }); }
    if (x.kind === "tutor-eval") x.cases.forEach(I.caseReading);
    assert.equal(JSON.stringify(f.value), before, f.path);
  }
});

test("the Chinese and English explanations carry the same placeholders", async () => {
  const src = (await import("node:fs")).readFileSync(join(repo, "tools/premium-dashboard/app/01-words.js"), "utf8");
  const { T } = new Function(src + "\nreturn { T };")();
  const keys = ["hOverall", "hUndetermined", "hUndeterminedSub", "hUndeterminedTip", "hAssessedScore", "hAssessedScoreTip", "hEvDims", "hEvWeight", "hEvRecords",
    "hEvRecordsTip", "hEvErrors", "hEvUnresolved", "hSeparate", "hFootPartial", "eNoValidScore", "eCaseGate", "gateNote_pass_unconfirmed", "gateNote_pass_not_case",
    "gateNote_blocking_failure_recorded"];
  const vars = s => [...s.matchAll(/\{(\w+)\}/gu)].map(m => m[1]).sort();
  for (const k of keys) {
    assert.ok(T.zh[k] && T.en[k], k);
    assert.deepEqual(vars(T.zh[k]), vars(T.en[k]), k);
  }
});
