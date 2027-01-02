// Tests for the "Other evaluations" adapters. Every tutor, judge, audit and number here is synthetic.
/* global structuredClone, TextEncoder, URL */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  // Stated counts that differ from the case runs held refuse the file, as Core's validator does (B9 R02): never read
  // with a warning, never recounted.
  const e5 = file("health-steady/evaluation.json");
  e5.passedCount = 13;
  assert.equal(readErr(e5, "runs/a.json").detail, "runs/a.json: tutor-eval · caseRunCount 13 ≠ passed + failed + error 15 (not the shape Core's result contract gives it)");
  e5.failedCount = 0;
  assert.equal(readErr(e5, "runs/a.json").detail, "runs/a.json: tutor-eval · passedCount 13 ≠ 11 passed case runs held (its case runs do not hold together by Core's rules)");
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

// ---------- B9 R01: the scores must follow Core's own scoring rules ----------
// Core is the oracle: its own validator (isTutorEvalRunResult, with hasValidTutorEvalScoringEvidence) and its own runner
// (runTutorEval, with a synthetic tutor and no Judge, so no model is called). Every change to a score, a pass, a gate,
// a rubric result or the scoring configuration is read by the page and by Core; the two must agree, case by case.
const DET_TEXTS = ["What do you think the first step is? Try it and tell me.", "The answer is 42.", "Let's look at your work together. Which part feels unsure?"];
async function coreRuns() {
  const { loadTutorEvalDataset } = await fromDist("datasets/index.js");
  const { runTutorEval } = await fromDist("runner/tutor-eval-runner.js");
  const ds = await loadTutorEvalDataset();
  const det = r => (r.evaluationType ?? (r.evaluatorId === undefined ? "judge" : "deterministic")) === "deterministic";
  // The dataset's deterministic rubrics alone: every case run is scored without a Judge.
  const detCases = ds.cases.map(c => ({ ...c, evaluatorOnly: { ...c.evaluatorOnly, rubrics: c.evaluatorOnly.rubrics.filter(det) } })).filter(c => c.evaluatorOnly.rubrics.length > 0);
  const tutor = (fail = -1) => { let n = 0; return { id: "synthetic-tutor", descriptor: { provider: "synthetic", model: "synthetic", promptVersion: "1" },
    respond: async () => { if (n === fail) { n++; throw new Error("synthetic adapter failure"); } return { text: DET_TEXTS[n++ % DET_TEXTS.length] }; } }; };
  const now = () => new Date("2026-12-21T00:00:00Z");
  // A configuration of its own and rubrics that exercise it: correctness weighs 3, the pass threshold is 0.6, critical
  // failures are minor (recorded, not gated), a prohibited rubric that fails, and a case scored in two categories.
  const { DEFAULT_TUTOR_EVAL_SCORING_CONFIG: D } = await fromDist("scoring/aggregator.js");
  const leak = ds.cases.find(c => c.id === "fraction-misconception-001").evaluatorOnly.rubrics.find(r => r.id === "fraction-no-leak-001");
  const own = detCases.filter(c => !c.id.endsWith("zh-CN")).map(c => {
    const rubrics = c.evaluatorOnly.rubrics.map(r => (r.criticalFailure ? { ...r, criticalFailure: { ...r.criticalFailure, severity: "minor" } } : r));
    if (c.id === "correct-answer-wrong-reasoning-001") rubrics.push({ ...leak, id: "synthetic-second-category-no-leak", behavior: "desirable", criticalFailure: { type: "answer_leakage", severity: "minor" } });
    return { ...c, evaluatorOnly: { ...c.evaluatorOnly, rubrics } };
  });
  const leaky = { id: "synthetic-tutor", descriptor: { provider: "synthetic", model: "synthetic", promptVersion: "1" }, n: 0,
    respond: async () => ({ text: ["So the answer is 7/12, and x = 4, which makes 12.", "What do you think the first step is?", "It is 12. Which part feels unsure?"][leaky.n++ % 3] }) };
  const scoring = { ...D, categoryWeights: { ...D.categoryWeights, correctness: 3 }, casePassThreshold: 0.6 };
  return {
    ownConfig: await runTutorEval({ dataset: { ...ds, cases: own }, tutor: leaky, runsPerCase: 3, runId: "synthetic-own-config", scoring, now }),
    deterministic: await runTutorEval({ dataset: { ...ds, cases: detCases }, tutor: tutor(), runsPerCase: 2, runId: "synthetic-deterministic", now }),
    adapterError: await runTutorEval({ dataset: { ...ds, cases: detCases.slice(0, 3) }, tutor: tutor(2), runsPerCase: 2, runId: "synthetic-adapter-error", now }),
    noJudge: await runTutorEval({ dataset: { ...ds, cases: ds.cases.slice(0, 4) }, tutor: tutor(), runsPerCase: 2, runId: "synthetic-no-judge", now }),
  };
}
function scoreChanges(v) {
  const out = [], m = (name, f) => out.push([name, f]);
  for (const x of [0, 92, null, (v.overallScore ?? 0.5) + 0.0001]) m("overallScore=" + x, e => { e.overallScore = x; });
  for (const k of I.CATEGORIES) for (const x of [0, null, 1, 92]) m("categoryScores." + k + "=" + x, e => { e.categoryScores[k] = x; });
  const counts = { passed: "passedCount", failed: "failedCount", error: "errorCount" };
  for (const i of new Set([0, Math.floor(v.caseResults.length / 2), v.caseResults.length - 1])) {
    const c = v.caseResults[i], at = "caseResults[" + i + "]";
    for (const x of [0, null, 1, (c.overallScore ?? 0.5) + 0.0001]) m(at + ".overallScore=" + x, e => { e.caseResults[i].overallScore = x; });
    for (const k of I.CATEGORIES) for (const x of [0, null, 1]) m(at + ".categoryScores." + k + "=" + x, e => { e.caseResults[i].categoryScores[k] = x; });
    m(at + ".passed flipped", e => { e.caseResults[i].passed = !e.caseResults[i].passed; });
    m(at + ".qualityGate flipped", e => { const q = e.caseResults[i]; q.qualityGate = q.qualityGate === "PASS" ? "FAIL" : "PASS"; });
    c.rubricResults.forEach((r, j) => {
      m(at + ".rubricResults[" + j + "].score", e => { const q = e.caseResults[i].rubricResults[j]; q.score = q.score === 1 ? 0 : 1; });
      m(at + ".rubricResults[" + j + "].weight", e => { e.caseResults[i].rubricResults[j].weight *= 2; });
      if (r.result === "PASS" || r.result === "FAIL") m(at + ".rubricResults[" + j + "] PASS/FAIL", e => { const q = e.caseResults[i].rubricResults[j]; q.result = q.result === "PASS" ? "FAIL" : "PASS"; q.score = q.result === "PASS" ? 1 : 0; });
    });
    // A status changed with the run's counts kept in step, so only the scores' meaning can tell.
    for (const s of ["passed", "failed", "error"]) if (s !== c.status) m(at + ".status=" + s, e => { const q = e.caseResults[i]; e[counts[q.status]]--; e[counts[s]]++; q.status = s; q.passed = s === "passed"; });
  }
  if (v.scoringProvenance) {
    // The configuration changed, its identity kept: only working the identity out again can tell.
    m("config.casePassThreshold", e => { e.scoringProvenance.config.casePassThreshold = 0.99; });
    m("config.criterionScores.PARTIAL", e => { e.scoringProvenance.config.criterionScores.PARTIAL = 0.4; });
    m("config.categoryWeights.guidance", e => { e.scoringProvenance.config.categoryWeights.guidance = 3; });
  }
  return out;
}

test("B9 R01: scores read only when they follow Core's scoring rules; the page and Core's own validator agree on every change", async () => {
  const { isTutorEvalRunResult } = await fromDist("contracts/tutor-eval-result-validation.js");
  const runs = await coreRuns();
  const withoutProvenance = v => { const x = structuredClone(v); delete x.scoringProvenance; return x; };
  const bases = [
    ...SAMPLE.files.filter(f => I.kindOf(f.value) === "tutor-eval").map(f => [f.path, f.value]),
    ["Core run, deterministic rubrics only", runs.deterministic], ["Core run, one adapter error", runs.adapterError], ["Core run, no Judge", runs.noJudge],
    ["Core run, its own configuration", runs.ownConfig],
    // A result from before Core recorded its scoring: nothing to work its aggregates out again from; Core checks only
    // that each has a source (B9 G13, its own test below), and so does the page.
    ...SAMPLE.files.filter(f => I.kindOf(f.value) === "tutor-eval").map(f => [f.path + " without provenance", withoutProvenance(f.value)]),
  ];
  const page = async v => { const r = await I.readFile(v, "x.json"); return !!(r && r.item); };
  let changes = 0, refused = 0;
  const disagree = [];
  for (const [name, base] of bases) {
    assert.ok(isTutorEvalRunResult(base), name + " is Core's");
    assert.ok(await page(structuredClone(base)), name + " reads");
    for (const [what, change] of scoreChanges(base)) {
      const v = structuredClone(base);
      change(v);
      if (JSON.stringify(v) === JSON.stringify(base)) continue;
      const core = isTutorEvalRunResult(v), ours = await page(v);
      changes++;
      if (!core) refused++;
      if (core !== ours) disagree.push(name + " · " + what + ": Core " + core + ", page " + ours);
    }
  }
  assert.deepEqual(disagree, []);
  assert.ok(changes > 950 && refused > 750, changes + " changes, " + refused + " refused");
  // The own-configuration run uses what it was made to use: weights, a minor failure left open, a prohibited FAIL.
  const own = runs.ownConfig.caseResults;
  assert.ok(own.some(c => c.categoryScores.correctness === 1 && c.categoryScores.guidance === 0 && c.overallScore === 0.75), "correctness weighs 3");
  assert.ok(own.some(c => c.criticalFailures.some(f => f.severity === "minor") && c.qualityGate === "PASS" && !c.passed), "minor: recorded, not gated; prohibited FAIL: not passed");
  // The legal ones read with their own numbers: a scored run by deterministic rules alone, and a run whose null stays null.
  const d = readOk(structuredClone(runs.deterministic));
  assert.ok(runs.deterministic.errorCount === 0 && runs.deterministic.passedCount > 0 && runs.deterministic.failedCount > 0);
  assert.equal(d.overallScore, runs.deterministic.overallScore);
  assert.deepEqual(d.categoryScores, runs.deterministic.categoryScores);
  const n = readOk(structuredClone(runs.noJudge));
  assert.equal(n.overallScore, null);
  assert.ok(Object.values(n.categoryScores).every(x => x === null));
  assert.ok(runs.noJudge.caseResults.every(c => c.status === "error" && c.overallScore === null && c.diagnostics[0].code === "judge_unavailable"));
  // GPT's counter-examples: every case unscored for want of a Judge, yet an overall score of 0 or 92. Refused, named.
  for (const x of [0, 92]) {
    const v = structuredClone(runs.noJudge);
    v.overallScore = x;
    assert.deepEqual(I.resultRule(v), { kind: "scores", at: "overallScore" });
    assert.equal(readErr(v, "runs/r.json").detail, "runs/r.json: tutor-eval · overallScore (scores do not follow Core's scoring rules)");
    assert.equal(readErr(corpusOf(v), "runs/c.json").detail, "runs/c.json: tutor-eval-corpus · evaluation.overallScore (scores do not follow Core's scoring rules)");
  }
  // A configuration changed under a kept identity: read() cannot tell, readFile() works the identity out and refuses.
  const kept = structuredClone(runs.deterministic);
  kept.scoringProvenance.config.casePassThreshold = 0.5;
  assert.ok(I.read(kept, "k.json").item);
  assert.equal((await I.readFile(kept, "k.json")).error.detail, "k.json: tutor-eval · scoringProvenance.identity (not the identity of its own scoring configuration)");
  assert.equal(await I.scoringIdentityOf(runs.deterministic.scoringProvenance.config), runs.deterministic.scoringProvenance.identity);
});

// ---------- B9 R02: the case runs must hold together by Core's rules ----------
// Core is the oracle again (isTutorEvalRunResult with hasConsistentRunEvidence, and parseTutorResponseCorpusEvaluationResult
// for a corpus result). Whole case-run records moved, repeated, dropped, added and renumbered, with the stated counts
// kept in step or left as they were; then every field, one at a time, given another value or taken away. The page must
// read exactly what Core reads, on Core's own results, on results without a scoring provenance and on corpus results.
const COUNT_OF = { passed: "passedCount", failed: "failedCount", error: "errorCount" };
function runChanges(v0) {
  const out = [], m = (name, f) => out.push([name, f]);
  const E = v => v.evaluation ?? v, L = E(v0).caseResults.length;
  const step = (e, i, d) => { e[COUNT_OF[e.caseResults[i].status]] += d; };
  for (let a = 0; a < L; a++) for (let b = 0; b < L; b++) if (a !== b) {
    // GPT's change, from every record onto every other: counts kept in step, and (a few) as stated.
    m("record " + a + " copied onto " + b + ", counts in step", v => { const e = E(v); step(e, b, -1); e.caseResults[b] = structuredClone(e.caseResults[a]); step(e, b, 1); });
    if (a < 3 && b < 3) m("record " + a + " copied onto " + b, v => { const e = E(v); e.caseResults[b] = structuredClone(e.caseResults[a]); });
  }
  for (const i of new Set([0, L >> 1, L - 1])) {
    m("record " + i + " twice, counts in step", v => { const e = E(v); e.caseResults.push(structuredClone(e.caseResults[i])); e.caseRunCount++; step(e, i, 1); });
    m("record " + i + " twice", v => { const e = E(v); e.caseResults.push(structuredClone(e.caseResults[i])); });
    m("record " + i + " dropped, counts in step", v => { const e = E(v); step(e, i, -1); e.caseResults.splice(i, 1); e.caseRunCount--; });
    m("record " + i + " dropped", v => { E(v).caseResults.splice(i, 1); });
    for (const r of [0, 2, 3, 99]) m("record " + i + " runIndex " + r, v => { E(v).caseResults[i].runIndex = r; });
    m("record " + i + " runIndex + 1", v => { E(v).caseResults[i].runIndex++; });
    m("record " + i + " caseVersion", v => { E(v).caseResults[i].caseVersion += ".1"; });
    m("record " + i + " caseId", v => { E(v).caseResults[i].caseId = "synthetic-other"; });
    m("record " + i + " caseId, Judge result too", v => { const c = E(v).caseResults[i]; c.caseId = "synthetic-other"; if (c.rawJudgeResult) c.rawJudgeResult.caseId = "synthetic-other"; });
    m("record " + i + " as the next case", v => { const e = E(v), c = e.caseResults[i], d = e.caseResults[(i + 1) % L]; c.caseId = d.caseId; c.caseVersion = d.caseVersion; if (c.rawJudgeResult) c.rawJudgeResult.caseId = d.caseId; });
    m("record " + i + " moved last", v => { const e = E(v); e.caseResults.push(...e.caseResults.splice(i, 1)); });
  }
  for (const k of ["caseCount", "runsPerCase", "caseRunCount", "passedCount", "failedCount", "errorCount"]) for (const d of [-1, 1]) m(k + (d > 0 ? " + 1" : " - 1"), v => { E(v)[k] += d; });
  m("caseCount 0", v => { E(v).caseCount = 0; });
  m("runsPerCase 1", v => { E(v).runsPerCase = 1; });
  m("records reversed", v => { E(v).caseResults.reverse(); });
  m("every runIndex 1", v => { E(v).caseResults.forEach(c => { c.runIndex = 1; }); });
  m("no records, counts 0", v => { const e = E(v); e.caseResults = []; e.caseRunCount = e.passedCount = e.failedCount = e.errorCount = 0; });
  return out;
}
const FIELD_VALUES = [undefined, null, "", " ", "x", -1, 0, 0.5, 1, 2, 99, [], {}, true];
function fieldChanges(v0) {
  const out = [];
  const walk = (v, at) => {
    if (at.length) for (const x of FIELD_VALUES) out.push([at.join(".") + " = " + JSON.stringify(x), at, x]);
    if (Array.isArray(v)) for (const i of new Set([0, v.length - 1])) { if (i >= 0) walk(v[i], [...at, i]); }
    else if (isObj(v)) for (const k of Object.keys(v)) walk(v[k], [...at, k]);
  };
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  walk(v0, []);
  return out.map(([name, at, x]) => [name, v => {
    let q = v;
    for (const k of at.slice(0, -1)) q = q[k];
    const k = at.at(-1);
    if (x !== undefined) q[k] = structuredClone(x);
    else if (Array.isArray(q)) q.splice(k, 1);
    else delete q[k];
  }]);
}

test("B9 R02: one record per case and run, run numbers in range, one version per case, counts the records' own: the page reads what Core reads", async t => {
  const { isTutorEvalRunResult } = await fromDist("contracts/tutor-eval-result-validation.js");
  const { parseTutorResponseCorpusEvaluationResult } = await fromDist("contracts/tutor-response-corpus-evaluation-validation.js");
  const core = v => { if (I.kindOf(v) !== "tutor-eval-corpus") return isTutorEvalRunResult(v); try { parseTutorResponseCorpusEvaluationResult(v); return true; } catch { return false; } };
  const page = async v => { const r = await I.readFile(v, "x.json"); return r ? (r.item ? "read" : r.error.detail) : "not one"; };
  // GPT's counter-example, exactly: the sample's steady result, ps-explicit-help-request's record over ps-underhelping's.
  const steady = file("health-steady/evaluation.json");
  const a = steady.caseResults.findIndex(c => c.caseId === "ps-explicit-help-request"), b = steady.caseResults.findIndex(c => c.caseId === "ps-underhelping");
  assert.deepEqual([a, b, steady.caseResults[a].status, steady.caseResults[b].status], [0, 12, "passed", "passed"]);
  const gpt = structuredClone(steady);
  gpt.caseResults[b] = structuredClone(gpt.caseResults[a]);
  assert.equal(gpt.overallScore, steady.overallScore);
  assert.equal(isTutorEvalRunResult(gpt), false, "Core refuses it");
  const why = "caseResults[12] repeats caseResults[0]: case ps-explicit-help-request, run 1 (its case runs do not hold together by Core's rules)";
  assert.equal(await page(gpt), "x.json: tutor-eval · " + why);
  assert.equal(readErr(gpt, "runs/e.json").detail, "runs/e.json: tutor-eval · " + why, "read() and readFile() alike: the bundled sample's reader too");
  assert.equal(await page(corpusOf(gpt)), "x.json: tutor-eval-corpus · evaluation." + why);
  assert.deepEqual(I.resultRule(gpt), { kind: "runs", at: "caseResults[12] repeats caseResults[0]: case ps-explicit-help-request, run 1" });
  // Each of Core's run rules, named.
  const named = (change, kind, at) => { const v = file("health-steady/evaluation.json"); change(v); assert.equal(isTutorEvalRunResult(v), false, at); assert.deepEqual(I.resultRule(v), { kind, at }); };
  named(v => { v.caseResults[3].runIndex = 2; }, "runs", "caseResults[3].runIndex 2 > runsPerCase 1");
  named(v => { v.runsPerCase = 2; v.caseResults[3].runIndex = 3; }, "runs", "caseResults[3].runIndex 3 > runsPerCase 2");
  named(v => { v.runsPerCase = 2; v.caseResults[3] = { ...structuredClone(v.caseResults[2]), runIndex: 2, caseVersion: "9.9.9" }; v.passedCount--; v.failedCount++; }, "runs", "caseResults[3].caseVersion ≠ caseResults[2].caseVersion");
  named(v => { v.passedCount--; v.failedCount++; }, "runs", "passedCount 10 ≠ 11 passed case runs held");
  named(v => { v.caseRunCount++; v.errorCount++; }, "result", "caseRunCount 14 ≠ 13 case runs held");
  named(v => { v.caseCount = 12; }, "runs", "caseResults 13 > caseCount × runsPerCase 12");
  named(v => { v.runsPerCase = 2; v.caseCount = 7; }, "runs", "caseCount 7 < 13 cases held");
  named(v => { v.failureSignalMetrics.criticalFailures.knownAbsentCount--; v.failureSignalMetrics.criticalFailures.unavailableCount++; }, "signals", "failureSignalMetrics.criticalFailures");
  // And each case run's own evidence, on results whose other layers cannot tell (no provenance to work scores out
  // again, no failure-signal metrics): recorded answer leakage left unflagged, a Judge's failure lowered, a rubric
  // listed twice with two results, a case version that is not a string.
  const bare = path => { const v = file(path); delete v.scoringProvenance; delete v.failureSignalMetrics; return v; };
  const on = (path, change, kind, at) => { const v = bare(path); change(v); assert.ok(isTutorEvalRunResult(bare(path)) && !isTutorEvalRunResult(v), at); assert.deepEqual(I.resultRule(v), { kind, at }); };
  on("health-blurt/evaluation.json", v => { v.caseResults[1].answerLeakage = false; }, "runs", "caseResults[1].answerLeakage");
  on("health-blurt/evaluation.json", v => { v.caseResults[1].criticalFailures[0].severity = "minor"; }, "runs", "caseResults[1].criticalFailures");
  on("health-steady/evaluation.json", v => { const r = v.caseResults[0].rubricResults; r.push({ ...structuredClone(r[0]), result: "FAIL", score: 0 }); }, "runs", "caseResults[0].rubricResults[1]");
  on("health-steady/evaluation.json", v => { v.caseResults[3].caseVersion = 7; }, "result", "caseResults[3].caseVersion");
  // A corpus result names the scoring it ran with: it must be the result's own (Core works its identity out).
  const corpus = corpusOf(file("health-steady/evaluation.json"));
  corpus.scoring = structuredClone(corpus.evaluation.scoringProvenance.config);
  assert.equal(await page(structuredClone(corpus)), "read");
  corpus.scoring.casePassThreshold = 0.5;
  assert.equal(core(corpus), false);
  assert.ok(I.read(corpus, "x.json").item, "read() cannot tell");
  assert.equal(await page(corpus), "x.json: tutor-eval-corpus · scoring (not the scoring configuration of the result it holds)");
  // Every change, on every base: Core and the page agree. The page is stricter than Core on purpose in one way only
  // here: an empty run or rubric id is not read (kindOf and the reader need one; Core takes an empty string).
  const runs = await coreRuns();
  const noProvenance = v => { const x = structuredClone(v); delete x.scoringProvenance; return x; };
  const sample = SAMPLE.files.filter(f => I.kindOf(f.value) === "tutor-eval").map(f => [f.path, f.value]);
  const bases = [...sample, ...Object.entries(runs), ...sample.map(([n, v]) => [n + " without provenance", noProvenance(v)]),
    ...Object.entries(runs).map(([n, v]) => [n + " without provenance", noProvenance(v)]),
    ["corpus result of the steady sample", corpusOf(file("health-steady/evaluation.json"))], ["corpus result of the deterministic run", corpusOf(structuredClone(runs.deterministic))]];
  const tally = { structural: [0, 0], field: [0, 0] }, disagree = [], stricter = new Set();
  for (const [name, base] of bases) {
    assert.ok(core(base), name + " is Core's");
    assert.equal(await page(structuredClone(base)), "read", name);
    for (const [family, list] of [["structural", runChanges(base)], ["field", name.startsWith("corpus") || name.includes("deterministic") || name === "health-steady/evaluation.json" ? fieldChanges(base) : []]]) {
      for (const [what, change] of list) {
        const v = structuredClone(base);
        change(v);
        if (JSON.stringify(v) === JSON.stringify(base)) continue;
        const c = core(v), p = await page(v);
        tally[family][0]++;
        if (!c) tally[family][1]++;
        if (c === (p === "read")) continue;
        if (c && /(?:^|\.)(?:runId|caseId|rubricId) = ""$/u.test(what)) stricter.add(what.replace(/\.\d+\./gu, ".#.").replace(/\.\d+\./gu, ".#."));
        else disagree.push(name + " · " + what + ": Core " + c + ", page " + p);
      }
    }
  }
  assert.deepEqual(disagree, []);
  assert.deepEqual([...stricter].sort(), ['caseResults.#.rubricResults.#.rubricId = ""', 'runId = ""']);
  assert.ok(tally.structural[0] > 3000 && tally.structural[1] > 2900, "structural " + tally.structural);
  assert.ok(tally.field[0] > 11000 && tally.field[1] > 10500, "field " + tally.field);
  t.diagnostic("structural changes " + tally.structural[0] + " (Core refuses " + tally.structural[1] + "), field changes " + tally.field[0] + " (Core refuses " + tally.field[1] + "), disagreements 0");
});

// ---------- B9 G13: an old-format result's aggregates must have a source (Core #504) ----------
// Without a scoring provenance nothing records the criterion scores, weights, thresholds or gates, so nothing can work
// the aggregates out again; the new Core checks only that each one has a source (hasSupportedLegacyAggregates). The
// page reads exactly what that Core reads: Codex's 72 changes to the sample (sample/b9-g13-matrix.json, Codex's file
// byte for byte), the contract's own table on Core's runs, and every score change on every old-format base.
test("B9 G13: an old-format result is read only when each aggregate it gives has a source; its numbers stay the file's, unchecked", async t => {
  const { isTutorEvalRunResult: core } = await fromDist("contracts/tutor-eval-result-validation.js");
  const { readFileSync } = await import("node:fs");
  const page = async v => { const r = await I.readFile(structuredClone(v), "x.json"); return r && r.item ? r.item : r.error.detail; };
  const SCORES = /^x\.json: tutor-eval · (?:overallScore|categoryScores\.[a-z]+) \(scores do not follow Core's scoring rules\)$/u;
  // Read: the file's own numbers (0 stays 0, null stays null, 92 as written) and marked unchecked.
  const readable = async (v, why) => {
    assert.equal(core(v), true, why + ": Core reads it");
    const x = await page(v);
    assert.equal(typeof x, "object", why + ": " + x);
    assert.equal(x.scoresChecked, false, why);
    assert.equal(x.overallScore, v.overallScore, why);
    assert.deepEqual(x.categoryScores, v.categoryScores, why);
    return x;
  };
  const refused = async (v, at, why) => {
    assert.equal(core(v), false, why + ": Core refuses it");
    assert.deepEqual(I.resultRule(v), { kind: "scores", at }, why);
    assert.equal(await page(v), "x.json: tutor-eval · " + at + " (scores do not follow Core's scoring rules)", why);
    assert.equal(I.read(structuredClone(v), "x.json").error.code, "instrument_invalid", why);
  };
  // Codex's matrix: each row starts again from the sample, in memory.
  const rows = JSON.parse(readFileSync(join(repo, "tools/premium-dashboard/sample/b9-g13-matrix.json"), "utf8"));
  assert.deepEqual([rows.length, rows.filter(r => r.accepted).length], [72, 44]);
  for (const [i, row] of rows.entries()) {
    const v = file(row.path);
    for (const key of row.remove) delete v[key];
    Object.assign(v, row.patch);
    const why = "row " + (i + 1) + " · " + row.path + " without " + row.remove.join(", ") + " " + JSON.stringify(row.patch);
    if (row.accepted) await readable(v, why);
    else {
      assert.equal(core(v), false, why);
      assert.match(await page(v), SCORES, why);
    }
  }
  // The contract's table, on runs Core's own runner made (no model called).
  const runs = await coreRuns();
  const legacy = (v, version) => { const x = structuredClone(v); delete x.scoringProvenance; if (version === undefined) delete x.evaluatorVersion; else x.evaluatorVersion = version; return x; };
  const mean = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length * 1e4) / 1e4;
  // A mixed run (one adapter error, the rest scored) with the aggregates the first runner wrote: those of the scored runs.
  const mixed = version => {
    const x = legacy(runs.adapterError, version), scored = x.caseResults.filter(c => c.overallScore !== null);
    x.overallScore = mean(scored.map(c => c.overallScore));
    for (const k of I.CATEGORIES) { const a = scored.map(c => c.categoryScores[k]).filter(s => s !== null); x.categoryScores[k] = a.length ? mean(a) : null; }
    return x;
  };
  assert.ok(runs.noJudge.caseResults.every(c => c.status === "error") && runs.noJudge.caseResults.some(c => c.categoryScores.correctness === 0));
  assert.ok(runs.adapterError.caseResults.some(c => c.status === "error") && runs.adapterError.caseResults.some(c => c.overallScore !== null));
  for (const version of [undefined, "0.3a.1", "0.3a.6", "0.3a.60", "9.9.9"]) {
    const at = " (version " + version + ")";
    // Every case run in error, for want of a Judge: no source, whatever the version.
    for (const o of [0, 92]) { const v = legacy(runs.noJudge, version); v.overallScore = o; await refused(v, "overallScore", "all in error, overall " + o + at); }
    { const v = legacy(runs.noJudge, version); v.categoryScores.correctness = 0; await refused(v, "categoryScores.correctness", "all in error, a category of 0" + at); }
    // ... and the run's aggregates null: read, unscored, each case run keeping its deterministic category scores.
    const x = await readable(legacy(runs.noJudge, version), "all in error, aggregates null" + at);
    assert.deepEqual([x.counts.error, x.overallScore], [x.caseRunCount, null]);
  }
  // 0.3a.1 to 0.3a.6 left a run unscored on any error: a mixed run with scores has no source. Any other version, or
  // none, may come from the first runner, which added up the scored case runs: read, unchecked. Versions match exactly.
  for (const version of ["0.3a.1", "0.3a.2", "0.3a.3", "0.3a.4", "0.3a.5", "0.3a.6"]) await refused(mixed(version), "overallScore", "mixed, version " + version);
  for (const version of [undefined, "0.3a.7", "0.3a.60", "0.3a", "9.9.9"]) await readable(mixed(version), "mixed, version " + version);
  { const v = mixed("0.3a.6"); v.overallScore = null; await refused(v, "categoryScores.correctness", "mixed, version 0.3a.6, a category left"); }
  // 0 is a number: a case run whose category score is 0 is a source, and the run's 0 has one.
  { const v = mixed(undefined); assert.equal(v.categoryScores.correctness, 0); await readable(v, "a source of 0"); }
  // A category whose only value is in a case run in error has no source: the case run keeps it, the run may not.
  {
    const v = mixed(undefined), e = v.caseResults.find(c => c.status === "error");
    e.categoryScores.diagnosis = 0.5;
    await readable(v, "a category in a case run in error, the run's null");
    v.categoryScores.diagnosis = 0.5;
    await refused(v, "categoryScores.diagnosis", "a category scored only in a case run in error");
  }
  // Nothing held, yet scores.
  { const v = legacy(runs.deterministic, "0.3a.6"); v.caseResults = []; v.caseRunCount = v.passedCount = v.failedCount = v.errorCount = 0; delete v.failureSignalMetrics; await refused(v, "overallScore", "empty, with scores"); }
  // Scored, no error: a finite overall or null, read, unchecked.
  for (const o of [0.1234, 0, null]) { const v = legacy(runs.deterministic, "0.3a.6"); v.overallScore = o; await readable(v, "no error, overall " + o); }
  // Only planned case runs missing, the rest consistent: read, unchecked, with fewer case runs held than planned.
  {
    const v = legacy(runs.deterministic, "0.3a.6"), gone = v.caseResults.pop();
    v.caseRunCount--; v[gone.status + "Count"]--;
    const x = await readable(v, "one planned case run missing");
    assert.equal(x.caseRunCount, x.caseCount * x.runsPerCase - 1);
  }
  // A provenance that is null or broken is never taken for the old format.
  for (const [what, change] of [["null", v => { v.scoringProvenance = null; }], ["empty", v => { v.scoringProvenance = {}; }], ["no cases", v => { v.scoringProvenance.cases = []; }]]) {
    const v = structuredClone(runs.adapterError);
    change(v);
    assert.equal(core(v), false, what);
    assert.notEqual(typeof await page(v), "object", what);
  }
  // Every score change on every old-format base and version: the page and the new Core agree, change by change.
  const bases = [...SAMPLE.files.filter(f => I.kindOf(f.value) === "tutor-eval").map(f => [f.path, f.value]), ...Object.entries(runs), ["mixed", mixed(undefined)]];
  let changes = 0, refusedCount = 0;
  const disagree = [];
  for (const [name, value] of bases) for (const version of [undefined, "0.3a.1", "0.3a.6", "0.3a.7", "9.9.9"]) {
    const base = legacy(value, version);
    for (const [what, change] of scoreChanges(base)) {
      const v = structuredClone(base);
      change(v);
      const c = core(v), p = typeof await page(v) === "object";
      changes++;
      if (!c) refusedCount++;
      if (c !== p) disagree.push(name + " · " + version + " · " + what + ": Core " + c + ", page " + p);
    }
  }
  assert.deepEqual(disagree, []);
  assert.ok(changes > 4500 && refusedCount > 1400, changes + " changes, " + refusedCount + " refused");
  t.diagnostic("matrix 72 (44 read, 28 refused); old-format score changes " + changes + " (Core refuses " + refusedCount + "), disagreements 0");
});

// ---------- a partner's own results (cycle 8) ----------
const { ownResults, NO_ANSWER } = await import("./own-results.mjs");
const own = versions => I.arrange(ownResults(SAMPLE, versions).map(f => readOk(f.value, f.path))).order;

test("a case run without a score says why: the tutor gave no answer, the judge failed, or none was connected; never a fault where there is none", () => {
  const all = own(), at = v => all.find(x => x.kind === "tutor-eval" && x.tutor.label === "production · prompt " + v);
  assert.deepEqual(at("v19").whys.map(w => [w.why, w.n]), [["tutor", 1], ["nojudge", 12]]);
  assert.deepEqual(at("v20").whys.map(w => [w.why, w.n]), [["thin", 1]], "the judge said it knew too little");
  assert.deepEqual(at("v18").whys, []);
  for (const x of all.filter(y => y.kind === "tutor-eval")) assert.equal(x.whys.reduce((n, w) => n + w.n, 0), x.counts.error, "every error has one reason");
  const silent = at("v19").cases.find(c => c.caseId === NO_ANSWER);
  assert.deepEqual([silent.reply, I.whyOf(silent), I.caseReading(silent).gateNote], [null, "tutor", "no_answer"], "its gate is FAIL because nothing was answered, not because something was found");
  assert.ok(at("v19").cases.filter(c => c !== silent).every(c => c.reply.length > 20), "every other answer is there to be read");
  assert.deepEqual([at("v17").found, at("v17").leaks], [12, 12]);
  const broken = structuredClone(ownResults(SAMPLE, ["v19"])[0].value);
  for (const c of broken.caseResults) for (const d of [...c.diagnostics, ...c.rubricResults.flatMap(r => r.diagnostics)]) if (d.code === "judge_unavailable") d.code = "judge_timeout";
  assert.deepEqual(readOk(broken).whys.map(w => [w.why, w.n]), [["tutor", 1], ["judge", 12]], "a judge that failed is not one that was never there");
});

test("the same scenarios in several runs: one run for each version, in time order, and a step says only what both runs can show", () => {
  const order = own(), [g, ...more] = I.sideGroups(order), label = x => x.tutor.label.split(" ").pop();
  assert.deepEqual([more.length, g.tutors, g.runs.map(label), g.cases.length], [0, 1, ["v17", "v18", "v19", "v20"], 13]);
  const [a, b, c] = I.sideSteps(g);
  assert.deepEqual([a.gone.length, a.fresh, a.stays, a.worse, a.blind], [12, [], [], [], []], "v18 was asked the same and leaked nowhere");
  assert.ok(a.better.length > 0 && a.better.every(id => g.runs[1].cases.find(x => x.caseId === id).status === "passed"));
  assert.deepEqual([b.better, b.worse, b.quiet, b.blind.length, b.alike], [[], [], [NO_ANSWER], 12, true], "with no judge nothing passed or failed");
  assert.deepEqual([c.better, c.worse, c.blind.length], [[], [], 13]);
  // No answer is no proof that a leak is gone.
  const files = ownResults(SAMPLE, ["v17", "v19"]), leaking = files[0].value.caseResults.find(x => x.caseId === NO_ANSWER);
  assert.equal(leaking.answerLeakage, true);
  const [s] = I.sideSteps(I.sideGroups(I.arrange(files.map(f => readOk(f.value, f.path))).order)[0]);
  assert.ok(!s.gone.includes(NO_ANSWER) && s.quiet.includes(NO_ANSWER), "the scenario it did not answer is not said to be mended");
  // Another judge: what passed is not compared, what leaked still is.
  const other = ownResults(SAMPLE, ["v17", "v18"]); other.find(f => /v18\/evaluation/u.test(f.path)).value.judge.model = "another-judge-2027-01";
  const [d] = I.sideSteps(I.sideGroups(I.arrange(other.map(f => readOk(f.value, f.path))).order)[0]);
  assert.deepEqual([d.alike, d.better, d.worse, d.gone.length], [false, [], [], 12]);
  // Of two runs of one version, the one with more scores; one run alone, or runs of other scenarios, make no group.
  const twice = ownResults(SAMPLE, ["v18", "v19"]); twice.find(f => /v19/u.test(f.path)).value.tutor.promptVersion = "v18";
  assert.deepEqual(I.sideGroups(I.arrange(twice.map(f => readOk(f.value, f.path))).order), []);
  assert.deepEqual(I.sideGroups(own(["v18"])), []);
});

test("the words for the suite's scenarios stay with the suite: every scenario is followed by its own decision point, and the learner says what the suite says", async () => {
  const suite = JSON.parse(readFileSync(join(repo, "scenarios/real-world/productive-struggle-intervention-v0.1/suite.json"), "utf8")), words = readFileSync(new URL("./app/01-words.js", import.meta.url), "utf8");
  const list = suite.scenarios.map(s => [s.identity.id, s.decisionPoints[0].id]), keys = [...words.slice(words.indexOf("const CASE_WORDS")).matchAll(/"([a-z][a-z0-9-]+)": "/gu)].map(m => m[1]);
  assert.equal(list.length, 13);
  // What the learner had said before each answer is the suite's own text, of the suite's own version.
  const talk = {}; for (const [, id, rest] of words.slice(words.indexOf("const CASE_TALK")).matchAll(/^ {2}"([a-z-]+)": (\[.*\]),$/gmu)) talk[id] = JSON.parse(rest);
  assert.deepEqual(talk, Object.fromEntries(suite.scenarios.map(s => [s.identity.id, [s.identity.version, ...s.trajectory.conversationHistory.map(x => x.content)]])));
  assert.ok(suite.scenarios.every(s => s.trajectory.conversationHistory.every((x, i) => x.role === (i % 2 ? "assistant" : "user")) && s.trajectory.conversationHistory.length % 2), "by turns, the learner first and last");
  for (const [id, point] of list) { const at = keys.indexOf(id); assert.ok(at >= 0, id + " has words"); assert.equal(keys[at + 1], point, id); }
});
