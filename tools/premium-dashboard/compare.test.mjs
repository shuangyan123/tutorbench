// Tests for the page's side of the comparison of two setups (compare.js, OBS-002 B7-B) on Codex's B7-A contract
// (M.compareControls): the contract's words in the page's language, its answer read strictly, how the page reads each
// status, the sides (the contract's M.controlSides: each run once, a run with no scoring joined only to its one proven
// home), the runner's own synthetic records (native-controls.mjs), the evidence eligibility handed to the contract,
// runs a restart took over, one side's runs in a case (never paired with the other side's), two conversations lined up
// by message number, and the synthetic single-variable demonstration. Records are the synthetic sample's and the
// demonstration's.
/* global structuredClone, URL */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEMO_BATCHES, DEMO_FILE, buildDemo, demoText } from "./sample/generate-compare-demo.mjs";
import { NATIVE_BATCH, NATIVE_EXPECT, nativeControls } from "./native-controls.mjs";

await import("./model.js");
await import("./compare.js");
await import("./sample/sample-data.js");
await import("./sample/compare-demo.js");
const M = globalThis.PremiumDashboardModel;
const C = globalThis.ObservatoryCompare;
const S = globalThis.PREMIUM_SAMPLE, DEMO = globalThis.PREMIUM_COMPARE_DEMO;
const viewsOf = data => {
  const d = M.buildDataset({ records: data.records, batches: data.batches });
  const version = d.judgeVersions[0];
  return d.runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy));
};
const pool = vs => vs.filter(v => !M.NOT_EVALUATION.includes(v.state));
const sampleViews = viewsOf(S), demoViews = viewsOf(DEMO);
const sampleSides = C.sides(pool(sampleViews)), demoSides = C.sides(pool(demoViews));
const side = (list, batch, tutor) => list.find(g => g.batches.join() === batch && (!tutor || g.setup.tutor === tutor));
const COACH = "Atlas · coach (synthetic)";
const SYNTH = ids => new Map(ids.map(id => [id, "synthetic"]));
const demoResult = () => M.compareControls(side(demoSides, DEMO_BATCHES.a).views, side(demoSides, DEMO_BATCHES.b).views, SYNTH(Object.values(DEMO_BATCHES)));

test("the contract's words: five statuses from the model, six case statuses as B7-A writes them, zh read as zh-CN", () => {
  const doc = readFileSync(new URL("./B7-A.zh-CN.md", import.meta.url), "utf8");
  // Two tables: the statuses, then (after its own header) the case statuses.
  const at = doc.indexOf("| cell.status |");
  assert.ok(at > 0);
  const table = text => Object.fromEntries([...text.matchAll(/^\| (\w+) \| ([^|]+) \| ([^|]+) \|$/gmu)].filter(m => m[1] !== "status")
    .map(m => [m[1], { "zh-CN": m[2].trim(), en: m[3].trim() }]));
  assert.deepEqual(table(doc.slice(at)), C.CELL_LABELS);
  assert.deepEqual(table(doc.slice(0, at)), M.CONTROL_STATUS);
  assert.deepEqual(Object.keys(M.CONTROL_STATUS).sort(), [...C.STATUSES].sort());
  assert.equal(C.apiLang("zh"), "zh-CN");
  assert.equal(C.apiLang("en"), "en");
  assert.equal(C.statusLabel("single", "zh"), "单变量对照");
  assert.equal(C.statusLabel("single", "en"), "Single variable");
  assert.equal(C.statusLabel("incomparable", "zh"), M.CONTROL_STATUS.incomparable["zh-CN"]);
  assert.equal(C.cellLabel("only_b", "zh"), "仅 B 侧有记录");
  assert.equal(C.cellLabel("unscored", "en"), "Missing score on either side");
  assert.equal(C.statusLabel("single_variable", "zh"), null);
  assert.equal(C.cellLabel("paired", "en"), null);
});

test("the synthetic sample's pair is unknown: the tutor's reasoning mode was never recorded, and nothing fills it in", () => {
  const A = side(sampleSides, "synthetic-prompt-08", COACH), B = side(sampleSides, "synthetic-prompt-09", COACH);
  assert.ok(A && B);
  const r = M.compareControls(A.views, B.views, SYNTH(["synthetic-prompt-08", "synthetic-prompt-09"]));
  assert.deepEqual(C.checkResult(r), { ok: true });
  assert.equal(r.status, "unknown");
  assert.ok(r.unknown.includes("tutorInference"));
  assert.deepEqual(r.changes, ["tutorPrompt"]);
  assert.equal(r.matched.delta, null);
  assert.equal(C.reading(r, C.checkResult(r)), "descriptive");
  // The older compareSetups finds one difference here; the contract still says unknown, and the page goes by the contract.
  assert.equal(M.compareSetups(A.views, B.views).changes, 1);
  // The records themselves still hold no tutor reasoning mode.
  for (const v of [...A.views, ...B.views]) assert.ok(!("thinking" in v.record.tutor) && !("reasoningEffort" in v.record.tutor));
});

test("the demonstration: single-variable by the contract, synthetic end to end, generated from the sample without rescoring", () => {
  const r = demoResult();
  assert.deepEqual(C.checkResult(r), { ok: true });
  assert.equal(r.status, "single");
  assert.deepEqual([r.changes, r.unknown, r.conflicts], [["tutorPrompt"], [], []]);
  assert.equal(r.researchEligible, false);
  assert.equal(r.causal, false);
  assert.deepEqual([r.a.evidence, r.b.evidence], [["synthetic"], ["synthetic"]]);
  assert.equal(C.reading(r, C.checkResult(r)), "single");
  // One case only B ran: it stays out of the common denominator and is listed on its own.
  assert.deepEqual(r.cells.filter(c => c.status !== "matched").map(c => [c.cell, c.status]), [["synthetic-loops@1.0.0/zh-CN", "only_b"]]);
  assert.equal(r.matched.cells, 5);
  assert.equal(r.a.total, 10);
  assert.equal(r.b.total, 12);
  assert.equal(r.matched.b.total, 10);
  assert.ok(Math.abs(r.matched.delta - (r.matched.b.passRate - r.matched.a.passRate)) < 1e-12);
  // The committed file is the generator's output, and the generator leaves the sample as it was.
  const before = structuredClone(S.records.slice(0, 50));
  assert.equal(readFileSync(DEMO_FILE, "utf8"), demoText(buildDemo()));
  assert.deepEqual(S.records.slice(0, 50), before);
  // New identities; the sample's conversations and verdicts unchanged; every batch says it is synthetic.
  const sampleIds = new Set(S.records.map(x => x.runId)), sampleBatches = new Set(S.batches.map(b => b.batchId));
  assert.ok(DEMO.records.every(x => !sampleIds.has(x.runId) && !sampleBatches.has(x.batchId)));
  assert.equal(DEMO.source, "synthetic");
  assert.ok(DEMO.batches.every(b => /Synthetic/u.test(b.purpose)));
  // Each demonstration record is one sample record under a new id, with the same conversation and the same scores.
  const coach = S.records.filter(x => ["synthetic-prompt-08", "synthetic-prompt-09"].includes(x.batchId) && x.tutor.id === "atlas-coach");
  const idOf = (sideKey, src) => "run-" + createHash("sha256").update("compare-demo/" + sideKey + "/" + src.runId).digest("hex");
  const from = new Map(coach.map(x => [idOf(x.batchId === "synthetic-prompt-08" ? "a" : "b", x), x]));
  for (const x of DEMO.records) {
    const src = from.get(x.runId);
    assert.ok(src, x.runId);
    assert.deepEqual([x.transcript, x.scorings.map(s => s.merged), x.scorings.map(s => s.perJudge)], [src.transcript, src.scorings.map(s => s.merged), src.scorings.map(s => s.perJudge)]);
    assert.deepEqual([x.card.id, x.card.version, x.card.lang, x.card.contentHash, x.repeat], [src.card.id, src.card.version, src.card.lang, src.card.contentHash, src.repeat]);
  }
  assert.equal(DEMO.records.length, coach.length - 2);
});

// Recompute a summary's rates and 95% range from its counts, as the contract does: an edit to the counts then stays
// self-consistent, so only the rule it is aimed at can catch it.
const recount = x => {
  const k = x.good + x.flawed;
  Object.assign(x, x.scored ? { passRate: k / x.scored, passRange: M.wilson(k, x.scored), goodRate: x.good / x.scored, failRate: x.fail / x.scored }
    : { passRate: null, passRange: null, goodRate: null, failRate: null });
  return x;
};
const SUMMARY_KEYS = ["total", "scored", "good", "flawed", "fail", "needsReview", "scoringIncomplete", "otherVersion", "error", "studentInvalid", "calibration", "superseded", "passRate", "passRange", "goodRate", "failRate"];
const only = (o, keys) => Object.fromEntries(keys.map(k => [k, structuredClone(o[k])]));

test("an answer is read strictly before the page shows any of it", () => {
  const good = demoResult();
  const cellOf = (r, status) => r.cells.find(c => c.status === status);
  const bad = [
    [r => { r.version = 2; }, "version"], [r => { r.status = "single_variable"; }, "status"],
    [r => { r.changes = "tutorPrompt"; }, "lists"], [r => { r.unknown = ["x", "x"]; }, "lists"], [r => { r.conflicts = [""]; }, "lists"],
    // The status must be the one its lists give: conflicts first, then unknowns, then the number of changes.
    [r => { r.changes = ["tutorPrompt", "tutorModel"]; }, "status-lists"], [r => { r.unknown = ["tutorInference"]; }, "status-lists"],
    [r => { r.conflicts = ["cell"]; r.status = "unknown"; }, "status-lists"], [r => { r.status = "zero"; }, "status-lists"],
    [r => { r.researchEligible = true; }, "eligibility"], [r => { r.causal = true; }, "eligibility"], [r => { delete r.causal; }, "eligibility"],
    [r => { r.extra = 1; }, "fields"], [r => { delete r.cells; }, "fields"],
    // A side's whole: its fields, whole counts that add up, eligibility as allowed.
    [r => { r.a.total = -1; }, "a/counts"], [r => { r.b.good += 1; }, "b/counts"], [r => { r.b.total += 1; }, "b/counts"],
    [r => { r.a.scoringIncomplete = 1; }, "a/counts"], [r => { r.a.evidence = ["eligible"]; }, "a/evidence"], [r => { r.a.evidence = []; }, "a/evidence"],
    [r => { delete r.b.repeats; }, "b/fields"], [r => { r.a.reviewed = 0; }, "a/fields"], [r => { r.b.missingScoring = 1; }, "b/repeats"],
    // Pass rates out of range, off their counts, or where nothing was scored.
    [r => { r.a.passRate = 1.5; }, "a/rates"], [r => { r.a.passRate = 0.95; }, "a/rates"], [r => { r.a.passRate = "0.9"; }, "a/rates"],
    [r => { r.b.goodRate = -0.1; }, "b/rates"], [r => { r.b.failRate = null; }, "b/rates"], [r => { r.cells[0].b.passRate = null; }, "cells.b/rates"],
    [r => { cellOf(r, "only_b").a.passRate = 0; }, "cells.a/rates"], [r => { r.matched.b.passRate = 1.5; }, "matched.b/rates"],
    // 95% ranges that are not the Wilson range of the counts, or do not hold the rate.
    [r => { r.a.passRange = { lo: 0, hi: 1 }; }, "a/range"], [r => { r.a.passRange.lo = r.a.passRange.hi + 0.01; }, "a/range"],
    [r => { r.b.passRange = null; }, "b/range"], [r => { r.b.passRange.mid = 0.5; }, "b/range"], [r => { r.matched.a.passRange = { lo: 0.95, hi: 0.99 }; }, "matched.a/range"],
    [r => { cellOf(r, "only_b").a.passRange = { lo: 0, hi: 0 }; }, "cells.a/range"],
    // The cases: well formed, in order, each status the one its two sides give.
    [r => { r.cells = {}; }, "cells"], [r => { r.cells[1].status = "paired"; }, "cell"], [r => { r.cells[1].cell = r.cells[0].cell; }, "cell"],
    [r => { [r.cells[0], r.cells[1]] = [r.cells[1], r.cells[0]]; }, "cell"], [r => { r.cells[0].note = ""; }, "cell"],
    [r => { r.cells[0].a.scored = 99; }, "cells.a/counts"], [r => { delete r.cells[0].b.evidence; }, "cells.b/fields"],
    [r => { cellOf(r, "only_b").status = "only_a"; }, "cell-status"], [r => { cellOf(r, "only_b").status = "matched"; }, "cell-status"],
    [r => { cellOf(r, "matched").status = "unscored"; }, "cell-status"],
    // Every whole count is the sum of its cases' (an edit that keeps each summary sound on its own).
    [r => { recount(Object.assign(r.a, { total: r.a.total + 1, scored: r.a.scored + 1, good: r.a.good + 1 })); }, "cells-sum"],
    [r => { r.a.total += 1; r.a.needsReview += 1; }, "cells-sum"],
    [r => { const c = r.cells[0].b; recount(Object.assign(c, { total: c.total + 1, scored: c.scored + 1, fail: c.fail + 1 })); }, "cells-sum"],
    [r => { r.cells[0].a.evidence = ["excluded"]; }, "cells-sum"], [r => { r.b.repeats -= 1; }, "cells-sum"],
    // The case statuses agree with the lists.
    [r => { cellOf(r, "matched").status = "conflict"; }, "cell-lists"],
    // The common scored cases: present, counted, each count the sum of the matched cases'.
    [r => { r.matched.cells = 6; }, "matched"], [r => { delete r.matched.delta; }, "matched"], [r => { r.matched.a = null; }, "matched.a/fields"],
    [r => { delete r.matched.a.needsReview; }, "matched.a/fields"], [r => { delete r.matched.b.passRange; }, "matched.b/fields"],
    [r => { r.matched.a.repeats = 0; }, "matched.a/fields"],
    [r => { r.matched.b = only(r.b, SUMMARY_KEYS); }, "matched-sum"],
    [r => { r.matched.a.total += 1; r.matched.a.error += 1; }, "matched-sum"],
    [r => { recount(Object.assign(r.matched.b, { scored: r.matched.b.scored - 1, good: r.matched.b.good - 1, needsReview: r.matched.b.needsReview + 1 })); }, "matched-sum"],
    // The difference: a number in -1..1, and exactly B's common pass rate less A's.
    [r => { r.matched.delta = 2; }, "delta"], [r => { r.matched.delta = Number.NaN; }, "delta"], [r => { r.matched.delta = "0.1"; }, "delta"],
    [r => { r.matched.delta = 0.3; }, "delta-value"], [r => { r.matched.delta = -r.matched.delta; }, "delta-value"], [r => { r.matched.delta = null; }, "delta-value"],
    [r => { r.matched.delta = 0; }, "delta-value"],
    // A difference never stands once anything is unknown or conflicting.
    [r => { r.status = "unknown"; r.unknown = ["tutorInference"]; }, "delta-state"],
    [r => { r.status = "incomparable"; r.conflicts = ["population"]; }, "delta-state"],
  ];
  for (const [edit, rule] of bad) {
    const r = structuredClone(good);
    edit(r);
    assert.deepEqual(C.checkResult(r), { ok: false, rule }, String(edit));
    assert.equal(C.reading(r, C.checkResult(r)), "none", String(edit));
  }
  assert.deepEqual(C.checkResult(null), { ok: false, rule: "version" });
  // The case statuses and the lists, on answers that have no common case or unknown cases.
  const A = side(sampleSides, "synthetic-prompt-08", COACH).views, B = side(sampleSides, "synthetic-prompt-09", COACH).views;
  const batch = id => sampleViews.filter(v => v.record.batchId === id);
  const apart = M.compareControls(batch("synthetic-restart-06"), batch("synthetic-pilot-01"), new Map()), hashless = M.compareControls(A, B.map(v => ({ ...v, record: { ...v.record, card: { ...v.record.card, contentHash: "x" } } })), new Map());
  assert.ok(apart.conflicts.includes("noCommonScore") && apart.conflicts.length > 1 && C.checkResult(apart).ok);
  assert.ok(hashless.cells.some(c => c.status === "unknown") && hashless.unknown.includes("contentHash") && C.checkResult(hashless).ok);
  const lists = [
    [apart, r => { r.conflicts = r.conflicts.filter(x => x !== "noCommonScore"); }],
    [good, r => { Object.assign(r, { status: "incomparable", conflicts: ["noCommonScore"] }); r.matched.delta = null; }],
    [hashless, r => { r.unknown = r.unknown.filter(x => x !== "contentHash" && x !== "cell"); }],
  ];
  for (const [base, edit] of lists) {
    const r = structuredClone(base);
    edit(r);
    assert.deepEqual(C.checkResult(r), { ok: false, rule: "cell-lists" }, String(edit));
  }
  // The recount helper leaves a sound answer sound.
  const same = structuredClone(good);
  for (const x of [same.a, same.b, same.matched.a, same.matched.b, ...same.cells.flatMap(c => [c.a, c.b])]) recount(x);
  assert.deepEqual(C.checkResult(same), { ok: true });
  // With the difference withheld, unknown and incomparable answers read.
  const unknown = structuredClone(good);
  Object.assign(unknown, { status: "unknown", unknown: ["tutorInference"] });
  unknown.matched.delta = null;
  assert.deepEqual(C.checkResult(unknown), { ok: true });
});

// The strict reading turns away nothing the contract itself gives: every pair of sides in the sample under each judge
// configuration, the demonstration both ways, and answers with an empty side, superseded or calibration runs, unknown
// and conflicting case identities and a run on both sides.
test("every answer the contract gives for these data reads: no sound answer is turned away", () => {
  const d = M.buildDataset({ records: S.records, batches: S.batches, index: M.parseJsonl(S.index) });
  let n = 0;
  const reads = (a, b, label) => {
    const r = M.compareControls(a, b, SYNTH(["synthetic-prompt-08"]));
    assert.deepEqual(C.checkResult(r), { ok: true }, label + " " + r.status);
    n++;
  };
  for (const version of d.judgeVersions) {
    const all = d.runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy)), ev = pool(all);
    const list = C.sides(ev), batch = id => all.filter(v => v.record.batchId === id);
    for (const x of list) for (const y of list) if (x !== y) reads(x.views, y.views, version);
    reads(ev.slice(0, 5), [], "empty B");
    reads([], ev.slice(0, 5), "empty A");
    reads(ev, ev.slice(), "every run on both sides");
    reads(batch("synthetic-restart-06"), batch("synthetic-pilot-01"), "superseded");
    reads(all.filter(v => v.state === "calibration").slice(0, 6), batch("synthetic-pilot-01"), "calibration");
    const card = (v, c) => ({ ...v, record: { ...v.record, card: { ...v.record.card, ...c } } });
    reads(batch("synthetic-prompt-08"), batch("synthetic-prompt-09").map(v => card(v, { contentHash: "x" })), "unknown cases");
    reads(batch("synthetic-prompt-08"), batch("synthetic-prompt-09").map((v, i) => (i ? v : card(v, { contentHash: "sha256:" + "a".repeat(64) }))), "conflicting case");
  }
  const A = side(demoSides, DEMO_BATCHES.a).views, B = side(demoSides, DEMO_BATCHES.b).views;
  reads(A, B, "demo");
  reads(B, A, "demo swapped");
  assert.ok(n >= 230, String(n));
});

test("how the page reads each status: one confirmed change, nothing changed, descriptive, or no difference at all", () => {
  const base = demoResult(), ok = { ok: true };
  const as = (status, lists) => ({ ...structuredClone(base), status, ...lists });
  assert.equal(C.reading(as("single", {}), ok), "single");
  assert.equal(C.reading(as("zero", { changes: [] }), ok), "zero");
  assert.equal(C.reading(as("multiple", { changes: ["a", "b"] }), ok), "descriptive");
  assert.equal(C.reading(as("unknown", { unknown: ["x"] }), ok), "descriptive");
  assert.equal(C.reading(as("incomparable", { conflicts: ["x"] }), ok), "none");
  assert.equal(C.reading(base, { ok: false, rule: "x" }), "none");
  assert.equal(C.reading(null, ok), "none");
});

// The sides are the contract's (M.controlSides, B7-A R01): one batch each, a run with no scoring joined to a setup
// only where the contract proves its one home. The sample's records are older (schema 3) and prove no home, so their
// errors and invalid students each stand alone, kept and counted, never dropped and never joined across batches.
test("sides keep every run: the contract's own grouping, each run once, the sample's errors on their own", () => {
  const all = pool(sampleViews);
  // Every evaluation run is in exactly one side: the same set of run ids, and as many.
  const ids = sampleSides.flatMap(g => g.views.map(v => v.record.runId));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, all.length);
  assert.deepEqual([...ids].sort(), all.map(v => v.record.runId).sort());
  assert.deepEqual(sampleSides, M.controlSides(all), "the page's sides are the contract's, untouched");
  // One batch to a side.
  for (const g of sampleSides) {
    assert.equal(g.batches.length, 1);
    assert.ok(g.views.every(v => v.record.batchId === g.batches[0]));
  }
  // The runs with no judge configuration (Dune's errors and its invalid student) each stand alone.
  const noJudge = all.filter(v => M.setupOf(v).judgeConfig === null);
  assert.equal(noJudge.length, 3);
  const alone = sampleSides.filter(g => C.grouping(g) === "unassigned");
  assert.equal(alone.length, 3);
  assert.deepEqual(alone.map(g => g.views[0].record.runId).sort(), noJudge.map(v => v.record.runId).sort());
  assert.ok(alone.every(g => g.views.length === 1 && g.attached === 0 && g.setup.tutor === "Dune (synthetic)"));
  assert.deepEqual(alone.map(g => g.views[0].state).sort(), ["error", "error", "student_invalid"]);
  assert.deepEqual(alone.map(g => g.batches[0]).sort(), ["synthetic-pilot-02", "synthetic-smoke-04", "synthetic-smoke-04"]);
  assert.ok(!sampleSides.some(g => ["assigned", "ambiguous"].includes(C.grouping(g))));
  assert.ok(sampleSides.filter(g => !alone.includes(g)).every(g => C.grouping(g) === "setup"));
  // The contract then counts a run that stands alone as it is: in the whole denominator, never in the common one.
  const error = alone.find(g => g.views[0].state === "error"), student7 = side(sampleSides, "synthetic-student-07", "Dune (synthetic)");
  const r = M.compareControls(error.views, student7.views, new Map());
  assert.deepEqual(C.checkResult(r), { ok: true });
  assert.equal(r.a.total, 1);
  assert.equal(r.a.error, 1);
  assert.equal(r.a.missingScoring, 1);
  assert.equal(r.matched.cells, 0);
  assert.equal(r.matched.delta, null);
  // Where the records came from: the sample predates record.comparison.
  assert.ok(sampleSides.every(g => C.execution(g.views).actual.join() === "unrecorded"));
  assert.equal(C.grouping(null), null);
});

// Joint check with the runner's own records (B7-A R01/R03): five control batches made offline by the runner from the
// repository's synthetic example (native-controls.mjs), each pair against control-a picked by its batch id.
test("the runner's own synthetic records: zero, single, multiple and unknown against control-a, by batch id", async () => {
  const data = await nativeControls();
  assert.equal(data.batches.length, 5);
  assert.equal(data.records.length, 10);
  assert.ok(data.batches.every(b => b.mode === "offline_replay"));
  const views = pool(viewsOf(data)), sides = C.sides(views);
  assert.deepEqual([...sides.map(g => g.batches[0])].sort(), ["a", "b", "c", "d", "e"].map(NATIVE_BATCH));
  assert.ok(sides.every(g => g.views.length === 2 && C.grouping(g) === "setup"));
  const of = (list, id) => list.find(g => g.batches[0] === NATIVE_BATCH(id));
  const ev = SYNTH(data.batches.map(b => b.batchId));
  for (const [id, want] of Object.entries(NATIVE_EXPECT)) {
    const r = M.compareControls(of(sides, "a").views, of(sides, id).views, ev);
    assert.equal(r.status, want.status, id);
    assert.deepEqual(r.changes, want.changes, id);
    assert.deepEqual(C.checkResult(r), { ok: true }, id);
    assert.equal(r.matched.cells, 2, id);
    assert.equal(r.researchEligible, false);
    assert.equal(r.causal, false);
    assert.equal(C.reading(r, C.checkResult(r)), { zero: "zero", single: "single" }[want.status] || "descriptive", id);
    if (id === "e") {
      // What ran cannot be said: the replay track and both roles' reasoning stay unknown, no difference is given.
      assert.deepEqual(r.unknown, ["replayTrack", "studentInference", "tutorInference"]);
      assert.equal(r.matched.delta, null);
    } else {
      assert.deepEqual(r.unknown, []);
      assert.equal(typeof r.matched.delta, "number");
    }
    // Swapped, the same answer from the other side.
    const back = M.compareControls(of(sides, id).views, of(sides, "a").views, ev);
    assert.equal(back.status, want.status);
    assert.deepEqual(C.checkResult(back), { ok: true });
  }
  // Where the runs came from, as each record says, apart from what was requested (nothing, here).
  for (const id of "abcd") assert.deepEqual(C.execution(of(sides, id).views), { actual: ["offline_replay"], tutorRequested: [null], studentRequested: [null] });
  assert.deepEqual(C.execution(of(sides, "e").views), { actual: ["unknown"], tutorRequested: [null], studentRequested: [null] });
  // The views' order changes nothing: the sides are found by batch, never by position.
  const again = C.sides([...views].reverse());
  for (const id of "abcde") assert.deepEqual(of(again, id).views.map(v => v.record.runId).sort(), of(sides, id).views.map(v => v.record.runId).sort());
  // Old records beside new ones: the contract marks the execution source unknown, and gives no difference.
  const mixed = M.compareControls(of(sides, "a").views, side(sampleSides, "synthetic-prompt-08", COACH).views, ev);
  assert.ok(mixed.unknown.includes("execution"));
  assert.deepEqual(C.checkResult(mixed), { ok: true });
  assert.equal(mixed.matched.delta, null);
});

// The contract's grouping on runner-made records: a run with no scoring joins the one setup proven its home (assigned),
// stands alone when nothing proves a home (unassigned), and stands alone when two setups could be (ambiguous). Every run
// is kept once, whatever the order.
test("the runner's own records: assigned, unassigned and ambiguous runs, every run kept once", async () => {
  const data = await nativeControls();
  const base = data.records.filter(r => r.batchId === NATIVE_BATCH("a"));
  const clone = (r, runId, edit) => { const x = structuredClone(r); x.runId = runId; edit(x); return x; };
  const unscored = x => { x.status = "error"; x.scorings = []; };
  const sidesOf = records => {
    const d = M.buildDataset({ records, batches: data.batches });
    const views = pool(d.runs.map(r => M.runView(r, null, d.latestCard, d.supersededBy)));
    const list = C.sides(views);
    const ids = list.flatMap(g => g.views.map(v => v.record.runId));
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual([...ids].sort(), views.map(v => v.record.runId).sort());
    assert.deepEqual(list.map(g => g.key).sort(), C.sides([...views].reverse()).map(g => g.key).sort());
    return list;
  };
  const failure = clone(base[0], "run-native-failure", unscored);
  const assigned = sidesOf([...base, failure]);
  assert.equal(assigned.length, 1);
  assert.equal(C.grouping(assigned[0]), "assigned");
  assert.equal(assigned[0].attached, 1);
  assert.equal(M.compareControls(assigned[0].views, base.map(r => M.runView(r, null, null, {}))).a.missingScoring, 1);
  const orphan = clone(base[0], "run-native-orphan", x => { unscored(x); x.tutor.provider = "other-host"; });
  const unassigned = sidesOf([...base, orphan]);
  assert.equal(unassigned.length, 2);
  const lone = unassigned.find(g => C.grouping(g) === "unassigned");
  assert.deepEqual(lone.views.map(v => v.record.runId), ["run-native-orphan"]);
  assert.equal(C.grouping(unassigned.find(g => g !== lone)), "setup");
  const twin = clone(base[0], "run-native-twin", x => { x.scorings.at(-1).judgeConfig.version = "synthetic-panel-v9"; });
  const ambiguous = sidesOf([...base, twin, failure]);
  const apart = ambiguous.find(g => C.grouping(g) === "ambiguous");
  assert.ok(apart);
  assert.equal(apart.ambiguous, 2);
  assert.deepEqual(apart.views.map(v => v.record.runId), ["run-native-failure"]);
});

test("the evidence eligibility handed to the contract is the dossiers' own, Premium batches only", () => {
  const map = C.evidenceOf([
    { system: "premium", batchId: "b1", eligibility: { value: "synthetic" } },
    { system: "premium", batchId: "b2", eligibility: { value: "excluded" } },
    { system: "premium", batchId: "b3", eligibility: { value: "unknown" } },
    { system: "tutor-eval", batchId: "b4", eligibility: { value: "synthetic" } },
    { system: "premium", batchId: null, eligibility: { value: "synthetic" } }, null,
  ]);
  assert.deepEqual([...map], [["b1", "synthetic"], ["b2", "excluded"], ["b3", "unknown"]]);
  assert.deepEqual(C.evidenceOf(undefined).size, 0);
});

test("runs a restart took over are counted by their newest successor on the side", () => {
  const superseded = sampleViews.filter(v => v.state === "superseded");
  assert.ok(superseded.length >= 1);
  const home = sampleSides.find(g => g.views.some(v => superseded.some(x => x.supersededBy === v.record.runId)));
  assert.ok(home);
  assert.equal(C.replacedOn(home.views, superseded), superseded.length);
  assert.equal(C.replacedOn([], superseded), 0);
  // A chain: a → b → c, with only c on the side.
  const v = (runId, supersededBy) => ({ record: { runId }, supersededBy, state: supersededBy ? "superseded" : "scored" });
  assert.equal(C.replacedOn([v("c")], [v("a", "b"), v("b", "c")]), 2);
  assert.equal(C.replacedOn([v("b")], [v("a", "b"), v("b", "c")]), 0);
});

test("one side's runs in a case: every run, in the order made, never paired with the other side's", () => {
  const dune = sampleSides.filter(g => g.batches[0] === "synthetic-pilot-02" && g.setup.tutor === "Dune (synthetic)").sort((x, y) => y.views.length - x.views.length)[0];
  assert.equal(dune.views.length, 12);
  for (const cell of new Set(dune.views.map(M.cellKey))) {
    const runs = C.runsIn(dune.views, cell);
    assert.equal(runs.length, dune.views.filter(v => M.cellKey(v) === cell).length);
    for (let i = 1; i < runs.length; i++) assert.ok(String(runs[i - 1].record.createdAt) <= String(runs[i].record.createdAt));
  }
  // A run that stands alone is its side's only run in its case.
  const alone = sampleSides.find(g => C.grouping(g) === "unassigned" && g.views[0].state === "error"), errored = alone.views[0];
  assert.deepEqual(C.runsIn(alone.views, M.cellKey(errored)), [errored]);
  // The order is the runs' own, whatever order the views come in.
  const cell = M.cellKey(dune.views[0]);
  assert.deepEqual(C.runsIn([...dune.views].reverse(), cell), C.runsIn(dune.views, cell));
});

test("two conversations line up message by message; a fixed prefix is left out", () => {
  const s = (n, text) => ({ role: "student", n, text }), tt = (turn, text) => ({ role: "tutor", turn, text });
  const rows = C.laneRows([s(1, "a1"), tt(1, "A1"), s(2, "a2"), tt(2, "A2"), s(3, "a3")], [s(1, "b1"), tt(1, "B1"), s(2, "b2")]);
  assert.deepEqual(rows.map(r => r.key), ["s1", "t1", "s2", "t2", "s3"]);
  assert.deepEqual(rows.map(r => [r.a && r.a.text, r.b && r.b.text]), [["a1", "b1"], ["A1", "B1"], ["a2", "b2"], ["A2", null], ["a3", null]]);
  assert.deepEqual(C.laneRows([s(1, "a1")], [s(1, "b1"), tt(1, "B1")]).map(r => r.key), ["s1", "t1"]);
  // A probe's fixed prefix never takes a place; lines without a number are left out, never guessed.
  assert.deepEqual(C.laneRows([{ ...tt(1, "P"), prefix: true }, s(1, "a1")], [s(1, "b1"), { role: "tutor", text: "?" }, { role: "system", n: 1 }]).map(r => r.key), ["s1"]);
  const lines = v => M.attemptsOf(v.record).at(-1).lines;
  const [a, b] = [side(demoSides, DEMO_BATCHES.a).views[0], side(demoSides, DEMO_BATCHES.b).views[0]];
  const real = C.laneRows(lines(a), lines(b));
  assert.ok(real.every(r => r.a || r.b));
});

test("an open case's two runs travel in the address, one per side", () => {
  assert.ok(M.VIEW_KEYS.includes("ra") && M.VIEW_KEYS.includes("rb") && !M.VIEW_KEYS.includes("rep"));
  const hash = M.encodeViewState("compare", { a: "k1", b: "k2", cell: "c@1/en", ra: "run-a", rb: "run-b" });
  const back = M.decodeViewState(hash);
  assert.equal(back.view, "compare");
  assert.deepEqual([back.params.ra, back.params.rb, back.params.cell], ["run-a", "run-b", "c@1/en"]);
});
