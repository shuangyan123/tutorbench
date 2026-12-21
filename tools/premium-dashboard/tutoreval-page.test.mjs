// The page's reader of Codex's B9-A contract (tutoreval.js, OBS-002 B9-B) against the real helper routes and Core
// (tutor-eval-server.mjs over dist, in process): every answer the helper gives reads, and every way an answer, a
// ledger, a plan file or a result can be wrong is refused. Synthetic corpus only, written under artifacts/ and removed
// after; no model is called.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { URLSearchParams } from "node:url";
import "./instruments.js";
import "./tutoreval.js";

const TE = globalThis.ObservatoryTutorEval, IN = globalThis.ObservatoryInstruments;
const root = join(import.meta.dirname, "../..");
const built = existsSync(join(root, "dist/src/runner/tutor-eval-offline.js"));
const clone = v => JSON.parse(JSON.stringify(v));

test("the plan request has only the keys its way needs, and a form the contract refuses is never sent", () => {
  const base = { file: "demo.json", caseIds: ["b", "a"], limit: 2, attempt: 1 };
  assert.deepEqual(TE.requestOf({ ...base, way: "all" }).body, { file: "demo.json", attempt: 1 });
  assert.deepEqual(TE.requestOf({ ...base, way: "cases" }).body, { file: "demo.json", caseIds: ["b", "a"], attempt: 1 });
  assert.deepEqual(TE.requestOf({ ...base, way: "limit" }).body, { file: "demo.json", limit: 2, attempt: 1 });
  assert.deepEqual(Object.keys(TE.requestOf({ ...base, way: "casesLimit" }).body), ["file", "caseIds", "limit", "attempt"]);
  const rule = f => TE.requestOf(f).rule;
  for (const file of ["", "../x.json", "a/b.json", ".x.json", "x.jsonl", "x .json", "中.json"]) assert.equal(rule({ ...base, way: "all", file }), "file", file);
  assert.equal(rule({ ...base, way: "cases", caseIds: [] }), "caseIds");
  assert.equal(rule({ ...base, way: "cases", caseIds: ["a", ""] }), "caseIds");
  assert.equal(rule({ ...base, way: "cases", caseIds: ["a", "a"] }), "caseIdsTwice");
  for (const limit of [0, -1, 1.5, NaN, "2"]) assert.equal(rule({ ...base, way: "limit", limit }), "limit");
  for (const attempt of [0, 2.5, NaN, null]) assert.equal(rule({ ...base, way: "all", attempt }), "attempt");
  assert.equal(rule({ ...base, way: "resume" }), "way");
  assert.deepEqual(TE.parseCaseIds(" a, b\nc，d  e "), ["a", "b", "c", "d", "e"]);
});

test("errors are named only as the contract or the helper names them, at their status", () => {
  assert.deepEqual(TE.readError("run", 409, '{"error":"output_exists"}'), { code: "output_exists", known: true });
  assert.deepEqual(TE.readError("run", 404, '{"error":"plan_unknown"}'), { code: "plan_unknown", known: true });
  assert.deepEqual(TE.readError("progress", 409, '{"error":"integrity"}'), { code: "integrity", known: true });
  assert.deepEqual(TE.readError("plan", 404, '{"error":"not_found"}'), { code: "not_found", known: true });
  assert.deepEqual(TE.readError("run", 500, '{"error":"output_exists"}'), { code: "http_500", known: false }, "a code at another status");
  assert.deepEqual(TE.readError("progress", 409, '{"error":"run_busy"}'), { code: "http_409", known: false }, "another call's code");
  assert.deepEqual(TE.readError("run", 409, '{"error":"run_busy","detail":"x"}'), { code: "http_409", known: false }, "extra keys");
  assert.deepEqual(TE.readError("run", 502, "<html>"), { code: "http_502", known: false });
});

// A synthetic corpus of the dataset's first cases, two runs each; the helper routes over it.
async function withHelper(t, run) {
  if (!built) { t.skip("needs npm run build"); return; }
  const { deriveTutorResponseId } = await import("../../dist/src/corpus/identity.js");
  const { loadTutorEvalDataset } = await import("../../dist/src/datasets/index.js");
  const { tutorEvalApi } = await import("./tutor-eval-server.mjs");
  const dataset = await loadTutorEvalDataset();
  const ids = dataset.cases.slice(0, 3).map(c => c.id);
  const file = "tutoreval-page-" + randomUUID().slice(0, 8) + ".json", source = join(root, "artifacts", file);
  const base = { schemaVersion: 1, corpusId: "observatory-synthetic", corpusVersion: "1", datasetId: dataset.id, datasetVersion: dataset.version, coverage: "partial", runsPerCase: 2,
    tutor: { provider: "review_workspace", model: "synthetic", promptVersion: "1" }, createdAt: "2026-12-21T00:00:00.000Z", provenance: "review_workspace" };
  const responses = ids.flatMap(caseId => [1, 2].map(runIndex => {
    const caseVersion = dataset.cases.find(c => c.id === caseId).version;
    return { schemaVersion: 1, responseId: deriveTutorResponseId({ ...base, caseId, caseVersion, runIndex }), caseId, caseVersion, runIndex, responseText: "Synthetic.", provenance: base.provenance };
  }));
  mkdirSync(dirname(source), { recursive: true });
  writeFileSync(source, JSON.stringify({ ...base, responses }));
  const api = tutorEvalApi(root, () => false), outputs = new Set();
  const call = async (op, body) => { const r = await api.routes["POST /api/tutor-eval/" + op](body, new URLSearchParams()); return Array.isArray(r) ? { status: r[0], body: r[1] } : { status: 200, body: r }; };
  try {
    await run({ file, ids, call, outputs });
  } finally {
    await api.close();
    rmSync(source, { force: true });
    for (const d of outputs) rmSync(d, { recursive: true, force: true });
  }
}

test("the helper's plans read for all four ways, and the page's own plan hash is Core's", async t => {
  await withHelper(t, async ({ file, ids, call }) => {
    const forms = { all: {}, cases: { caseIds: [ids[2], ids[0]] }, limit: { limit: 2 }, casesLimit: { caseIds: [ids[2], ids[1]], limit: 1 } };
    for (const [way, extra] of Object.entries(forms)) {
      const req = TE.requestOf({ file, way, attempt: 3, ...extra });
      assert.ok(req.ok, way);
      const got = await call("plan", req.body);
      assert.equal(got.status, 200, way);
      const r = TE.readPlan(clone(got.body), req.body);
      assert.ok(r.ok, way + " " + r.rule);
      assert.equal(r.plan.selection.mode, TE.MODE_OF[way]);
      assert.equal(await TE.planHashOf(r.plan), r.plan.planHash, way + ": the page's hash is Core's");
      assert.equal(TE.planCounts(r.plan).judge, r.plan.tasks.length, "every task of this dataset needs a Judge");
      // Sorted by id, then the first N.
      if (way === "casesLimit") assert.deepEqual(r.plan.selection.selectedCaseIds, [[ids[2], ids[1]].sort()[0]]);
    }
  });
});

test("a plan answer out of contract is refused, field by field", async t => {
  await withHelper(t, async ({ file, ids, call }) => {
    const body = TE.requestOf({ file, way: "cases", caseIds: [ids[0], ids[1]], attempt: 1 }).body;
    const good = (await call("plan", body)).body;
    const bad = (rule, change, b = body) => { const v = clone(good); change(v); const r = TE.readPlan(v, b); assert.equal(r.ok, false, rule); assert.equal(r.rule, rule, rule); };
    bad("keys", v => { v.extra = 1; });
    bad("planId", v => { v.planId = "P"; });
    bad("planKeys", v => { v.plan.model = "x"; });
    bad("planKeys", v => { const { attempt, ...rest } = v.plan; v.plan = { attempt, ...rest }; });
    bad("protocol", v => { v.plan.protocol = "premium"; });
    bad("attempt", v => { v.plan.attempt = 2; });
    bad("file", v => { v.plan.file = "other.json"; });
    bad("corpusId", v => { v.plan.corpusId = ""; });
    bad("materialSha", v => { v.plan.corpusSha256 = "abc"; });
    bad("scoring", v => { delete v.plan.scoring.casePassThreshold; });
    bad("judge", v => { v.plan.judge = { model: "x" }; });
    bad("runsPerCase", v => { v.plan.runsPerCase = 0; });
    bad("selectionMode", v => { v.plan.selection.mode = "all_available"; });
    bad("selectionRequested", v => { v.plan.selection.requestedCaseIds.reverse(); });
    bad("selectionLimit", v => { v.plan.selection.limit = 5; });
    bad("selectionIds", v => { v.plan.selection.selectedCaseIds.push(v.plan.selection.selectedCaseIds[0]); });
    bad("selectionOutside", v => { v.plan.selection.selectedCaseIds[0] = ids[2]; });
    bad("tasks", v => { v.plan.tasks.pop(); });
    bad("tasks", v => { v.plan.selection.selectedResponseCount = 3; });
    bad("taskKeys", v => { v.plan.tasks[0].score = 0; });
    bad("taskOrder", v => { [v.plan.tasks[0], v.plan.tasks[1]] = [v.plan.tasks[1], v.plan.tasks[0]]; });
    bad("taskFields", v => { v.plan.tasks[0].requiresJudge = "yes"; });
    bad("taskCase", v => { v.plan.tasks[1].requiresJudge = false; });
    bad("taskResponses", v => { v.plan.tasks[1].responseId = v.plan.tasks[0].responseId; });
    bad("planHash", v => { v.plan.planHash = "H"; });
    bad("output", v => { v.plan.output = "runs/tutor-eval/other/result.json"; });
    // A hash that is well formed but not the plan's: the page's own hash tells.
    const v = clone(good);
    v.plan.planHash = "0".repeat(64); v.plan.output = "runs/tutor-eval/" + v.plan.planHash + "/result.json";
    assert.ok(TE.readPlan(v, body).ok);
    assert.notEqual(await TE.planHashOf(v.plan), v.plan.planHash);
    const w = clone(good);
    w.plan.tasks[0].requiresJudge = false; w.plan.tasks[1].requiresJudge = false;
    assert.ok(TE.readPlan(w, body).ok, "a changed field keeps the shape");
    assert.notEqual(await TE.planHashOf(w.plan), w.plan.planHash, "but not the hash");
  });
});

test("a run's answers, ledger, plan file and result read as the contract says, and every tampering is refused", async t => {
  await withHelper(t, async ({ file, call, outputs }) => {
    const body = TE.requestOf({ file, way: "all", attempt: 1 }).body;
    const { planId, plan } = (await call("plan", body)).body;
    outputs.add(join(root, "runs/tutor-eval", plan.planHash));
    const started = (await call("run", { planId, planHash: plan.planHash, confirm: true })).body;
    assert.ok(TE.readStart(clone(started), plan).ok);
    assert.equal(TE.readStart({ ...started, completed: 1 }, plan).rule, "start");
    assert.equal(TE.readStart({ ...started, state: "completed" }, plan).ok, false);
    assert.equal(TE.readStart({ ...started, planHash: "0".repeat(64) }, plan).rule, "planHash");
    assert.equal(TE.readStart({ ...started, total: 99 }, plan).rule, "counts");
    assert.equal(TE.readStart({ ...started, invocationId: "I" }, plan).rule, "invocationId");
    const held = { planHash: plan.planHash, invocationId: started.invocationId, total: plan.tasks.length };
    let prev = started, seen = [started.state];
    for (let i = 0; i < 200 && prev.state === "running"; i++) {
      await sleep(5);
      const p = (await call("progress", { protocol: TE.PROTOCOL, planHash: plan.planHash, invocationId: started.invocationId })).body;
      const r = TE.readProgress(clone(p), held, prev);
      assert.ok(r.ok, r.rule);
      prev = p; seen.push(p.state);
    }
    assert.equal(prev.state, "completed");
    const final = prev;
    // Progress that moves back, or names another run, is refused.
    const bad = (rule, p, before = final) => assert.equal(TE.readProgress(p, held, before).rule, rule, rule);
    bad("backwards", { ...final, state: "running", resultSha256: null });
    bad("backwards", { ...started, completed: 0 }, { ...started, completed: 2 });
    bad("backwards", { ...started, state: "running" }, { ...started, state: "stopping" });
    bad("resultSha256", { ...final, resultSha256: "f".repeat(64) });
    bad("resultSha256", { ...final, state: "stopped" }, null);
    bad("resultSha256", { ...final, resultSha256: null }, null);
    bad("resultSha256", { ...final, resultSha256: final.resultSha256.toUpperCase() }, null);
    bad("counts", { ...final, completed: final.total - 1 }, null);
    bad("counts", { ...started, completed: final.total + 1 }, null);
    bad("invocationId", { ...final, invocationId: randomUUID() });
    bad("planHash", { ...final, planHash: "0".repeat(64) });
    bad("protocol", { ...final, schemaVersion: 2 });
    bad("state", { ...started, state: "paused" }, null);
    bad("keys", { ...final, reason: "x" });
    assert.ok(TE.readProgress({ ...started, state: "stopping", completed: 2 }, held, { ...started, completed: 2 }).ok, "stopping from running");
    assert.ok(TE.readProgress({ ...final }, held, { ...started, state: "stopping", completed: 6 }).ok, "completed after a stop was asked");
    // The files.
    const dir = join(root, "runs/tutor-eval", plan.planHash);
    const ledger = readFileSync(join(dir, "ledger.jsonl"), "utf8"), planText = readFileSync(join(dir, "plan.json"), "utf8"), bytes = readFileSync(join(dir, "result.json"));
    assert.ok(TE.readLedger(ledger, final).ok);
    assert.ok(TE.readPlanFile(planText, plan).ok);
    assert.equal(await TE.sha256Hex(new Uint8Array(bytes)), final.resultSha256, "the bytes hash to the receipt");
    const lines = ledger.trimEnd().split("\n");
    const L = (rule, text) => assert.equal(TE.readLedger(text, final).rule, rule, rule);
    L("ledgerEnd", ledger.trimEnd());
    L("ledgerLine", "x\n" + ledger);
    L("ledgerLast", lines.slice(0, -1).join("\n") + "\n");
    L("ledgerSteps", [lines[0], ...lines.slice(2)].join("\n") + "\n");
    L("ledgerSteps", lines.slice(1).join("\n") + "\n");
    L("ledgerLine", [lines[0].replace('{"protocol"', '{"schemaVersion":1,"protocol"').replace(',"schemaVersion":1', ""), ...lines.slice(1)].join("\n") + "\n");
    L("ledger_invocationId", lines.map(l => l.replace(final.invocationId, randomUUID())).join("\n") + "\n");
    assert.equal(TE.readPlanFile(planText + " ", plan).rule, "planFile");
    assert.equal(TE.readPlanFile(JSON.stringify({ ...plan, attempt: 2 }), plan).rule, "planFile");
    // The result: this invocation's, of this plan, unscored where a Judge is needed.
    const value = JSON.parse(bytes.toString("utf8"));
    const ok = TE.readResult(clone(value), plan, final, IN);
    assert.ok(ok.ok, ok.rule);
    assert.deepEqual(ok.counts, { passed: 0, failed: 0, error: plan.tasks.length });
    assert.equal(value.evaluation.overallScore, null);
    const R = (rule, change) => { const v = clone(value); change(v); assert.equal(TE.readResult(v, plan, final, IN).rule, rule, rule); };
    R("kind", v => { delete v.evaluation; });
    R("corpusId", v => { v.corpusId = "other"; });
    R("selection", v => { v.evaluationSelection.limit = 1; });
    R("scoring", v => { v.scoring.casePassThreshold = 0.5; });
    R("runId", v => { v.evaluation.runId = randomUUID(); });
    R("judge", v => { v.evaluation.judge = { provider: "x", model: "y" }; });
    R("dataset", v => { v.evaluation.datasetVersion = "0"; });
    R("evaluatorVersion", v => { v.evaluation.evaluatorVersion = "0"; });
    R("scoringIdentity", v => { v.evaluation.scoringProvenance.identity = "x"; });
    R("shape", v => { v.evaluation.runsPerCase = 1; });
    R("caseRuns", v => { v.evaluation.caseResults.pop(); });
    R("caseOrder", v => { const c = v.evaluation.caseResults; [c[0], c[1]] = [c[1], c[0]]; });
    R("unscored", v => { v.evaluation.caseResults[0].overallScore = 0; });
    R("unscored", v => { Object.assign(v.evaluation.caseResults[0], { status: "failed" }); v.evaluation.errorCount--; v.evaluation.failedCount++; });
    R("unscored", v => { v.evaluation.caseResults[0].diagnostics = []; });
    R("counts", v => { v.evaluation.errorCount = 0; });
    // B9 R01: scores that do not follow Core's scoring rules from the result's own rubric results (GPT's counter-examples
    // first: every task unscored for want of a Judge, yet an overall score of 0 or 92). Never claimed.
    const c0 = value.evaluation.caseResults[0];
    assert.equal(c0.categoryScores.correctness, 0, "a deterministic FAIL scores 0 in its category, while the case is in error");
    const fail = c0.rubricResults.findIndex(r => r.result === "FAIL");
    R("scores · overallScore", v => { v.evaluation.overallScore = 0; });
    R("scores · overallScore", v => { v.evaluation.overallScore = 92; });
    R("scores · categoryScores.correctness", v => { v.evaluation.categoryScores.correctness = 0; });
    R("scores · categoryScores.guidance", v => { v.evaluation.categoryScores.guidance = 1; });
    R("scores · caseResults[0].categoryScores", v => { v.evaluation.caseResults[0].categoryScores.correctness = 1; });
    R("scores · caseResults[0].categoryScores", v => { v.evaluation.caseResults[0].categoryScores.correctness = null; });
    R("scores · caseResults[0].categoryScores", v => { v.evaluation.caseResults[0].categoryScores.diagnosis = 0; });
    R("runs · caseResults[0].passed", v => { v.evaluation.caseResults[0].passed = true; });
    R("scores · caseResults[0].qualityGate", v => { v.evaluation.caseResults[0].qualityGate = "FAIL"; });
    R("result · caseResults[0].criticalFailures", v => { v.evaluation.caseResults[0].criticalFailures = [{ type: "charm", severity: "major", evidence: "" }]; });
    R("result · caseResults[0].rubricResults[" + fail + "]", v => { v.evaluation.caseResults[0].rubricResults[fail].score = 1; });
    R("scores · caseResults[0].categoryScores", v => { Object.assign(v.evaluation.caseResults[0].rubricResults[fail], { result: "PASS", score: 1 }); });
    R("scores · caseResults[0].rubricResults", v => { v.evaluation.caseResults[0].rubricResults[fail].weight += 1; });
    R("result · caseResults[0].rawJudgeResult", v => { v.evaluation.caseResults[0].rawJudgeResult = { caseId: c0.caseId, rubricResults: [], criticalFailures: [], factualErrors: [] }; });
    R("runs · caseResults[0].rawJudgeResult", v => { v.evaluation.caseResults[0].rawJudgeResult = { schemaVersion: 1, caseId: c0.caseId, rubricResults: [], criticalFailures: [], factualErrors: [], insufficientInformation: false }; });
    R("scores · caseResults[0].caseVersion", v => { v.evaluation.scoringProvenance.cases[0].caseVersion = "0"; });
    R("result · scoringProvenance", v => { v.evaluation.scoringProvenance.cases[0].rubrics[0].behavior = "optional"; });
    R("scores · scoringProvenance.cases", v => { v.evaluation.scoringProvenance.cases.pop(); });
    R("scoringConfig", v => { v.evaluation.scoringProvenance.config.casePassThreshold = 0.5; });
    // A malformed result is named, never thrown on.
    R("result · caseResults[0].rubricResults", v => { v.evaluation.caseResults[0].rubricResults = null; });
    R("result · caseResults[0].rubricResults[0]", v => { v.evaluation.caseResults[0].rubricResults[0] = null; });
    R("result · caseResults[0].rubricResults[0]", v => { v.evaluation.caseResults[0].rubricResults[0].result = "MAYBE"; });
    // B9 R02: GPT's change (one record copied over another) never gets past the plan's own tasks; the rest of Core's
    // result contract holds here as it does for a folder: shape, counted signals, the corpus result's own fields.
    R("caseOrder", v => { const c = v.evaluation.caseResults; c[1] = clone(c[0]); });
    assert.ok(value.evaluation.failureSignalMetrics, "Core's result counts its failure signals");
    R("signals · failureSignalMetrics.criticalFailures", v => { const m = v.evaluation.failureSignalMetrics.criticalFailures; m.unavailableCount--; m.knownAbsentCount++; });
    R("signals · failureSignalMetrics", v => { v.evaluation.failureSignalMetrics.note = "x"; });
    R("result · criticalFailureRate", v => { v.evaluation.criticalFailureRate = 2; });
    R("result · tutor", v => { v.evaluation.tutor.model = " "; });
    R("result · caseResults[0].latencyMs", v => { v.evaluation.caseResults[0].latencyMs = "fast"; });
    R("result · caseResults[0].diagnostics", v => { v.evaluation.caseResults[0].diagnostics[0].message = null; });
    R("corpus · coverage", v => { v.coverage = "most"; });
    R("corpus · missingCaseCount", v => { v.missingCaseCount = -1; });
    R("corpus · tutor", v => { v.tutor.seed = 1.5; });
    R("corpus · keys", v => { v.note = "x"; });
    // One set of rules: whatever a folder would refuse, the claim refuses too, before it asks the helper anything; the
    // claim adds only what ties the result to this run and plan. Every field of the result, one change at a time.
    assert.ok((await IN.readFile(clone(value), plan.output)).item, "the run's own result reads from a folder");
    const walk = (x, at, out) => {
      if (at.length) for (const y of [undefined, null, "", "x", -1, 0, 1, 2, [], {}, true]) out.push([at, y]);
      if (Array.isArray(x)) { for (const i of new Set([0, x.length - 1])) if (i >= 0) walk(x[i], [...at, i], out); }
      else if (x && typeof x === "object") for (const k of Object.keys(x)) walk(x[k], [...at, k], out);
      return out;
    };
    let changes = 0, claimed = 0, both = 0;
    const tied = new Set(["kind", "corpusId", "corpusVersion", "datasetId", "datasetVersion", "selection", "scoring", "runId", "judge", "dataset", "evaluatorVersion",
      "scoringIdentity", "scoringConfig", "shape", "caseRuns", "caseOrder", "caseStatus", "unscored", "counts"]);
    for (const [at, y] of walk(value, [], [])) {
      const v = clone(value);
      let q = v;
      for (const k of at.slice(0, -1)) q = q[k];
      if (y !== undefined) q[at.at(-1)] = clone(y); else if (Array.isArray(q)) q.splice(at.at(-1), 1); else delete q[at.at(-1)];
      if (JSON.stringify(v) === JSON.stringify(value)) continue;
      changes++;
      const claim = TE.readResult(v, plan, final, IN), folder = !!(await IN.readFile(clone(v), plan.output))?.item;
      if (claim.ok) claimed++;
      if (claim.ok && !folder) assert.fail(at.join(".") + " = " + JSON.stringify(y) + ": claimed, yet a folder refuses it");
      if (!claim.ok && !tied.has(claim.rule)) assert.ok(!folder, at.join(".") + ": refused by " + claim.rule + ", yet a folder reads it");
      if (!claim.ok && !folder) both++;
    }
    t.diagnostic("claim vs folder: " + changes + " changes, " + claimed + " still claimed, " + both + " refused by both");
    assert.ok(changes > 1500 && both > 1000, changes + " " + both);
  });
});

test("B9 R01: a result scored by deterministic rules alone is claimed with Core's own numbers; one number off, it is not", async t => {
  await withHelper(t, async ({ file, call, outputs }) => {
    const { planId, plan } = (await call("plan", TE.requestOf({ file, way: "all", attempt: 1 }).body)).body;
    outputs.add(join(root, "runs/tutor-eval", plan.planHash));
    const started = (await call("run", { planId, planHash: plan.planHash, confirm: true })).body;
    let final = started;
    for (let i = 0; i < 200 && final.state === "running"; i++) {
      await sleep(5);
      final = (await call("progress", { protocol: TE.PROTOCOL, planHash: plan.planHash, invocationId: started.invocationId })).body;
    }
    assert.equal(final.state, "completed");
    const value = JSON.parse(readFileSync(join(root, "runs/tutor-eval", plan.planHash, "result.json"), "utf8"));
    // Core scores the same case runs by their deterministic rubrics alone, with no Judge, under the plan's scoring: what
    // a result looks like when no task needs a Judge. The helper's dataset has none such today, so Core's runner makes it.
    const { loadTutorEvalDataset } = await import("../../dist/src/datasets/index.js");
    const { runTutorEval } = await import("../../dist/src/runner/tutor-eval-runner.js");
    const { isTutorEvalRunResult } = await import("../../dist/src/contracts/tutor-eval-result-validation.js");
    const dataset = await loadTutorEvalDataset();
    const det = r => (r.evaluationType ?? (r.evaluatorId === undefined ? "judge" : "deterministic")) === "deterministic";
    const cases = dataset.cases.filter(c => plan.selection.selectedCaseIds.includes(c.id)).map(c => ({ ...c, evaluatorOnly: { ...c.evaluatorOnly, rubrics: c.evaluatorOnly.rubrics.filter(det) } }));
    const texts = ["What do you think the first step is? Try it and tell me.", "The answer is 2.", "Which part of your work feels unsure?"];
    let n = 0;
    const tutor = { id: "synthetic-tutor", descriptor: { provider: "synthetic", model: "synthetic", promptVersion: "1" }, respond: async () => ({ text: texts[n++ % texts.length] }) };
    const evaluation = await runTutorEval({ dataset: { ...dataset, cases }, tutor, runsPerCase: plan.runsPerCase, runId: final.invocationId, scoring: plan.scoring, now: () => new Date("2026-12-21T00:00:00Z") });
    assert.ok(isTutorEvalRunResult(evaluation), "Core's own");
    assert.equal(evaluation.errorCount, 0);
    assert.equal(typeof evaluation.overallScore, "number");
    const scored = { ...clone(value), evaluation: clone(evaluation) };
    const detPlan = { ...plan, tasks: plan.tasks.map(x => ({ ...x, requiresJudge: false })) };
    const ok = TE.readResult(clone(scored), detPlan, final, IN);
    assert.ok(ok.ok, ok.rule);
    assert.deepEqual(ok.counts, { passed: evaluation.passedCount, failed: evaluation.failedCount, error: 0 });
    const read = await IN.readFile(clone(scored), plan.output);
    assert.equal(read.item.overallScore, evaluation.overallScore);
    assert.deepEqual(read.item.categoryScores, evaluation.categoryScores);
    const R = (rule, change) => { const v = clone(scored); change(v); assert.equal(TE.readResult(v, detPlan, final, IN).rule, rule, rule); };
    const k = evaluation.caseResults.findIndex(c => c.status === "passed"), at = "scores · caseResults[" + k + "]", run = "runs · caseResults[" + k + "]";
    assert.ok(k >= 0, "a passed case run");
    R("scores · overallScore", v => { v.evaluation.overallScore += 0.0001; });
    R("scores · overallScore", v => { v.evaluation.overallScore = null; });
    R("scores · overallScore", v => { v.evaluation.overallScore = 92; });
    const cat = Object.keys(evaluation.categoryScores).find(c => evaluation.categoryScores[c] !== null);
    R("scores · categoryScores." + cat, v => { v.evaluation.categoryScores[cat] = null; });
    R(at + ".overallScore", v => { v.evaluation.caseResults[k].overallScore = 0; });
    R(run + ".passed", v => { v.evaluation.caseResults[k].passed = false; });
    R(at + ".passed", v => { Object.assign(v.evaluation.caseResults[k], { status: "failed", passed: false }); v.evaluation.passedCount--; v.evaluation.failedCount++; });
    R(run + ".status", v => { v.evaluation.caseResults[k].qualityGate = "FAIL"; });
    R(run + ".overallScore", v => { Object.assign(v.evaluation.caseResults[k], { status: "error", passed: false }); v.evaluation.passedCount--; v.evaluation.errorCount++; });
    // B9 G13: the same result in the old format (no scoring provenance) has a source for every score, so a folder reads
    // it, its numbers the file's and unchecked; the claim never takes it, having no scoring identity to match the plan's.
    const old = clone(scored);
    delete old.evaluation.scoringProvenance;
    assert.equal(TE.readResult(clone(old), detPlan, final, IN).rule, "scoringIdentity");
    const oldRead = await IN.readFile(clone(old), plan.output);
    assert.deepEqual([oldRead.item.scoresChecked, oldRead.item.overallScore], [false, evaluation.overallScore]);
  });
});
