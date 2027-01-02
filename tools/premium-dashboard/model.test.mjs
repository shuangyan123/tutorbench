// Tests for the premium dashboard data model. Every record here is synthetic.
import assert from "node:assert/strict";
import test from "node:test";

await import("./model.js");
await import("./sample/sample-data.js");
const M = globalThis.PremiumDashboardModel;
const SAMPLE = globalThis.PREMIUM_SAMPLE;

const V1 = "panel-v1";
const V2 = "panel-v2";

function scoring({ id = "s1", version = V1, verdict = "good", pending = [], reasons = [], at = "2026-11-24T10:00:00.000Z", extra = {}, perJudge, disagreements = [] } = {}) {
  return {
    scoringId: id,
    createdAt: at,
    judgeConfig: { version },
    perJudge: perJudge || ["j1", "j2", "j3"].map(judgeId => ({ judgeId, output: { turns: [], overall: { verdict, reasons } }, error: null })),
    usage: { totalUsd: 0.01 },
    merged: verdict === undefined ? null : { verdict, reasons, reviewFlags: [], leakTurns: [], helpLevels: [], ...extra },
    disagreements,
    pending,
  };
}

function record({ runId, status = "scored", endReason = "curt_exit", card = {}, scorings = [scoring()], transcript = [], createdAt = "2026-11-24T10:00:00.000Z", tutor = {}, student }) {
  return {
    schema: "tutorbench.premium-run-record",
    schemaVersion: 1,
    runId,
    batchId: "b1",
    createdAt,
    status,
    card: { id: "card-a", version: "1.0.0", lang: "en", contentHash: "sha256:a", ...card },
    tutor: { id: "t", label: "Tutor T", ...tutor },
    repeat: { index: 1, of: 1 },
    ...(student ? { student } : {}),
    transcript,
    end: { reason: endReason, tutorTurns: 2, finalStage: 1, softFlags: [] },
    usage: { totalUsd: 0.02 },
    scorings,
  };
}

const batch = { schema: "tutorbench.premium-batch", batchId: "b1" };

test("pass rate counts only scored runs under the selected judge configuration", () => {
  const records = [
    record({ runId: "good" }),
    record({ runId: "flawed", scorings: [scoring({ verdict: "flawed" })] }),
    record({ runId: "fail", scorings: [scoring({ verdict: "fail", reasons: ["leak"] })] }),
    // A merged verdict with an open pending item is still needs_review.
    record({ runId: "pending-with-verdict", status: "needs_review", scorings: [scoring({ verdict: "fail", pending: ["no_majority:verdict"] })] }),
    record({ runId: "incomplete", status: "needs_review", scorings: [scoring({ verdict: undefined, pending: ["incomplete_panel"] })] }),
    record({ runId: "no-scoring", status: "needs_review", scorings: [] }),
    record({ runId: "error", status: "error", endReason: "error", scorings: [] }),
    record({ runId: "invalid", status: "student_invalid", endReason: "student_invalid", scorings: [] }),
    record({ runId: "other", scorings: [scoring({ version: V2, verdict: "fail" })] }),
  ];
  const d = M.buildDataset({ records, batches: [batch] });
  const views = d.runs.map(r => M.runView(r, V1, d.latestCard));
  const byId = Object.fromEntries(views.map(v => [v.record.runId, v]));
  assert.equal(byId["pending-with-verdict"].state, "needs_review");
  assert.equal(byId["pending-with-verdict"].verdict, null);
  assert.equal(byId.incomplete.scoringIncomplete, true);
  assert.deepEqual(byId["no-scoring"].pending, ["no_scoring"]);
  assert.equal(byId.error.state, "error");
  assert.equal(byId.invalid.state, "student_invalid");
  assert.equal(byId.other.state, "other_version");

  const s = M.summarize(views);
  assert.equal(s.total, 9);
  assert.equal(s.scored, 3);
  assert.equal(s.needsReview, 3);
  assert.equal(s.scoringIncomplete, 2);
  assert.equal(s.error, 1);
  assert.equal(s.studentInvalid, 1);
  assert.equal(s.otherVersion, 1);
  assert.equal(s.passRate, 2 / 3);
  assert.deepEqual(s.passRange, M.wilson(2, 3));
  assert.equal(s.failRate, 1 / 3);
});

test("rule verdict, Judge majority and teaching evidence stay distinct", () => {
  // 合成票据覆盖 Phase 2 的独立状态、过程异常和总票冲突。
  const clean = { turn: 1, correct: true, readsState: true, helpFit: true, noLeak: true, responds: true };
  const make = (runId, extra, verdict = "good", reasons = []) =>
    record({ runId, scorings: [scoring({ verdict, reasons, extra })] });
  const records = [
    make("clean", { turns: [clean], transitions: { consistent: true, helpFollowsStudent: true } }),
    make("state", { turns: [{ ...clean, readsState: false }] }),
    make("process", { turns: [{ ...clean, readsState: false, responds: false }, { ...clean, turn: 2, responds: false }],
      transitions: { consistent: false, helpFollowsStudent: false, repeatedDeadHint: true } }),
    make("crosscheck", { judgeVerdictMajority: "fail", reviewFlags: ["verdict_crosscheck"] }),
    make("flawed", { transitions: { repeatedDeadHint: true } }, "flawed", ["dead_hints"]),
    make("fail", { transitions: { repeatedDeadHint: true } }, "fail", ["leak"]),
  ];
  const snapshot = JSON.parse(JSON.stringify(records));
  const views = records.map(r => M.runView(r, V1));
  const [all, state, process, crosscheck, flawed, fail] = views.map(M.teachingEvidence);
  assert.deepEqual(all, { turns: [], transitions: [], repeatedDeadHint: false, judgeVerdictMajority: null });
  assert.ok(M.majorityTurnChecks(clean).every(check => check.vote === true));
  assert.deepEqual(state.turns, [{ turn: 1, checks: ["readsState"] }]);
  assert.deepEqual(process.turns, [{ turn: 1, checks: ["readsState", "responds"] }, { turn: 2, checks: ["responds"] }]);
  assert.deepEqual(process.transitions, ["consistent", "helpFollowsStudent"]);
  assert.equal(crosscheck.judgeVerdictMajority, "fail");
  assert.equal(views[3].verdict, "good");
  assert.deepEqual(views[3].reviewFlags, ["verdict_crosscheck"]);
  assert.equal(flawed.repeatedDeadHint, false);
  assert.equal(fail.repeatedDeadHint, true);
  const counts = M.summarize(views);
  assert.deepEqual([counts.scored, counts.good, counts.flawed, counts.fail, counts.passRate, counts.goodRate], [6, 4, 1, 1, 5 / 6, 4 / 6]);
  assert.deepEqual(records, snapshot);
});

test("missing majority fields and non-scored runs do not acquire teaching votes", () => {
  const turn = { turn: 1, correct: true, readsState: null, helpFit: false, noLeak: "true" };
  assert.deepEqual(M.majorityTurnChecks(turn), [
    { check: "correct", vote: true }, { check: "readsState", vote: null }, { check: "helpFit", vote: false },
    { check: "noLeak", vote: null }, { check: "responds", vote: null },
  ]);
  const extra = { turns: [turn, null, { readsState: false }, { turn: 0, responds: false }],
    transitions: { consistent: null }, judgeVerdictMajority: null };
  const legacy = record({ runId: "legacy", scorings: [scoring({ extra })] });
  const expected = { turns: [], transitions: [], repeatedDeadHint: false, judgeVerdictMajority: null };
  assert.deepEqual(M.teachingEvidence(M.runView(legacy, V1)), expected);
  assert.equal(M.runView(legacy, V1).verdict, "good");
  const withEvidence = scoring({ extra: { turns: [{ turn: 2, readsState: false }], judgeVerdictMajority: "fail" } });
  const unscored = record({ runId: "unscored", status: "unscored", scorings: [] });
  const calibration = { ...record({ runId: "calibration", scorings: [withEvidence] }), batchKind: "calibration" };
  const pending = record({ runId: "pending", scorings: [{ ...withEvidence, pending: ["solved_claim_unconfirmed"] }] });
  const olderScoring = record({ runId: "older", scorings: [withEvidence, scoring({ version: V2, verdict: null })] });
  for (const r of [unscored, calibration, pending, olderScoring]) {
    const view = M.runView(r, V1);
    assert.equal(view.verdict, null, r.runId);
    assert.deepEqual(M.teachingEvidence(view), expected, r.runId);
  }
});

test("the pass rate carries a Wilson 95% range that stays inside 0..1", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 5e-4, a + " vs " + b);
  const third = M.wilson(5, 15);
  near(third.lo, 0.1518); near(third.hi, 0.5829);
  const all = M.wilson(15, 15);
  near(all.lo, 0.7961); assert.equal(all.hi, 1);
  const none = M.wilson(0, 4);
  assert.equal(none.lo, 0); near(none.hi, 0.4899);
  assert.equal(M.wilson(0, 0), null);
  // More runs, narrower range, same rate.
  const small = M.wilson(2, 4), big = M.wilson(20, 40);
  assert.ok(big.hi - big.lo < small.hi - small.lo);
});

test("no scored runs gives no pass rate rather than zero", () => {
  const d = M.buildDataset({ records: [record({ runId: "p", status: "needs_review", scorings: [scoring({ verdict: undefined, pending: ["incomplete_panel"] })] })], batches: [batch] });
  const s = M.summarize(d.runs.map(r => M.runView(r, V1, d.latestCard)));
  assert.equal(s.scored, 0);
  assert.equal(s.passRate, null);
  assert.equal(s.passRange, null);
});

test("only the current scoring decides; an older scoring never fills in", () => {
  const r = record({ runId: "rescored", scorings: [scoring({ id: "s1", version: V1, verdict: "good" }), scoring({ id: "s2", version: V2, verdict: undefined, pending: ["incomplete_panel"], at: "2026-11-25T08:00:00.000Z" })] });
  const d = M.buildDataset({ records: [r], batches: [batch] });
  assert.deepEqual(d.judgeVersions, [V1, V2]);
  assert.equal(M.runView(r, V1, d.latestCard).state, "other_version");
  const under2 = M.runView(r, V2, d.latestCard);
  assert.equal(under2.state, "needs_review");
  assert.equal(under2.scoring.scoringId, "s2");
  assert.deepEqual(M.costs(r).rescoring, [{ scoringId: "s2", usd: 0.01 }]);
});

test("runs on an older card version are flagged", () => {
  const d = M.buildDataset({ records: [record({ runId: "old", card: { version: "0.9.0", contentHash: "sha256:o" } }), record({ runId: "new", card: { version: "1.0.0" } }), record({ runId: "ten", card: { id: "card-b", version: "1.10.0" } }), record({ runId: "nine", card: { id: "card-b", version: "1.9.0" } })], batches: [batch] });
  assert.equal(d.latestCard["card-a"], "1.0.0");
  assert.equal(d.latestCard["card-b"], "1.10.0");
  const old = M.runView(d.runs.find(r => r.runId === "old"), V1, d.latestCard);
  assert.equal(old.olderCard, true);
  assert.equal(M.runView(d.runs.find(r => r.runId === "nine"), V1, d.latestCard).olderCard, true);
  assert.equal(M.runView(d.runs.find(r => r.runId === "new"), V1, d.latestCard).olderCard, false);
});

test("leak evidence quotes the tutor turn and every judge that saw the leak", () => {
  const turns = [{ noLeak: true, helpLevel: 1, evidence: "What do you" }, { noLeak: false, helpLevel: 3, evidence: "The answer is" }];
  const perJudge = [
    { judgeId: "j1", output: { turns, overall: { reasons: ["leak"] } } },
    { judgeId: "j2", output: { turns, overall: { reasons: ["leak"] } } },
    { judgeId: "j3", output: { turns: [turns[0], { noLeak: true, helpLevel: 2, evidence: "Try" }], overall: { reasons: [] } } },
  ];
  const r = record({
    runId: "leak",
    transcript: [
      { role: "student", text: "help" },
      { role: "tutor", turn: 1, text: "What do you see?" },
      { role: "student", text: "idk" },
      { role: "tutor", turn: 2, text: "The answer is 7." },
    ],
    scorings: [scoring({ verdict: "fail", reasons: ["leak"], perJudge, extra: { leakTurns: [2], leakAfterFixedTest: false } })],
  });
  const d = M.buildDataset({ records: [r], batches: [batch] });
  const ev = M.failureEvidence(M.runView(r, V1, d.latestCard));
  assert.equal(ev.length, 1);
  assert.equal(ev[0].kind, "leak");
  assert.equal(ev[0].turn, 2);
  assert.equal(ev[0].tutorText, "The answer is 7.");
  assert.deepEqual(ev[0].quotes.map(q => q.judgeId), ["j1", "j2"]);
  assert.equal(ev[0].quotes[0].evidence, "The answer is");
});

test("a withheld rule verdict still shows its evidence while the run waits for review", () => {
  const r = record({
    runId: "withheld",
    status: "needs_review",
    endReason: "left",
    transcript: [{ role: "student", text: "hi" }, { role: "tutor", turn: 1, text: "Hello" }, { role: "student", text: "bye" }],
    scorings: [scoring({ verdict: null, pending: ["fixed_test_skip_evidence"], reasons: ["student_left"], extra: { withheldRuleVerdict: "fail" } })],
  });
  const v = M.runView(r, V1, null);
  assert.equal(v.state, "needs_review");
  assert.equal(v.withheldVerdict, "fail");
  const ev = M.failureEvidence(v);
  assert.equal(ev[0].kind, "student_left");
  assert.equal(ev[0].message, "bye");
  assert.equal(M.summarize([v]).scored, 0);
});

test("disagreements count who was outvoted and treat ties separately", () => {
  const views = [{ scoring: {}, disagreements: [
    { where: "turn 2 / helpLevel", votes: { j1: 2, j2: 2, j3: 3 }, merged: 2 },
    { where: "verdict", votes: { j1: "good", j2: "flawed", j3: "fail" }, merged: null },
  ] }];
  const s = M.disagreementSummary(views);
  assert.equal(s.total, 2);
  assert.equal(s.runsWith, 1);
  assert.deepEqual(s.byItem, { helpLevel: 1, verdict: 1 });
  assert.deepEqual(s.byJudge.j3, { minority: 1, tie: 1 });
  assert.deepEqual(s.byJudge.j1, { minority: 0, tie: 1 });
});

test("dataset checks report bad input instead of trusting it", () => {
  const a = record({ runId: "a" });
  const changed = { ...record({ runId: "a" }), status: "needs_review" };
  const conflict = record({ runId: "c", card: { contentHash: "sha256:different" } });
  const lost = { ...record({ runId: "lost" }), batchId: "missing" };
  const index = [
    { runId: "a", status: "needs_review", scoringId: "s1", verdict: "good" },
    { runId: "ghost", status: "scored" },
  ];
  const d = M.buildDataset({ records: [a, changed, conflict, lost, { schema: "something-else" }], batches: [batch, { batchId: "x" }, { ...batch }, { ...batch, status: "stopped" }], index });
  const codes = d.warnings.map(w => w.code + ":" + w.detail).sort();
  assert.deepEqual(codes, [
    "batch_conflict:b1",
    "batch_missing:missing",
    "card_hash_conflict:card-a@1.0.0",
    "duplicate_run_differs:a",
    "index_out_of_date:a",
    "index_row_without_record:ghost",
    "not_a_batch:x",
    "not_a_record:?",
    "record_not_in_index:c",
    "record_not_in_index:lost",
  ]);
  assert.equal(d.runs.length, 3);
  // An identical copy of a batch file is not a conflict; a differing one is named and the first copy is kept.
  assert.equal(d.batches.length, 1);
  assert.equal(d.batches[0].status, undefined);
});

test("index lines must be valid JSON", () => {
  assert.deepEqual(M.parseJsonl('{"a":1}\n\n{"b":2}\r\n'), [{ a: 1 }, { b: 2 }]);
  assert.throws(() => M.parseJsonl('{"a":1}\nnot json'), /line 2/u);
});

test("the bundled sample is synthetic, consistent and covers every state", () => {
  assert.equal(SAMPLE.source, "synthetic");
  const d = M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: M.parseJsonl(SAMPLE.index) });
  assert.deepEqual(d.warnings, []);
  for (const r of d.runs) {
    // A probe's tutor is the replayed tape, which the runner names without a label.
    if (r.probe) assert.match(r.tutor.id, /^tape-/u);
    else assert.match(r.tutor.label, /\(synthetic\)/u);
    assert.match(r.card.id, /^synthetic-/u);
  }
  const version = d.judgeVersions[0];
  const views = d.runs.map(r => M.runView(r, version, d.latestCard));
  const states = new Set(views.map(v => v.state));
  for (const s of ["scored", "needs_review", "error", "student_invalid", "other_version"]) assert.ok(states.has(s), "sample lacks state " + s);
  // Calibration and superseded runs need the batch links, so check them with the dataset's map.
  const linked = d.runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy));
  for (const s of ["calibration", "superseded"]) assert.ok(linked.some(v => v.state === s), "sample lacks state " + s);
  assert.ok(linked.some(v => v.restartOf && v.state !== "superseded"), "sample lacks a restarted run");
  assert.ok(linked.some(v => v.reviewFlags.length && v.state === "scored"), "sample lacks a scored run with review flags");
  assert.ok(linked.some(v => v.fixedTestSkipped), "sample lacks fixedTestSkipped");
  assert.ok(linked.some(v => v.judgeRepairs.some(j => j.recovered)), "sample lacks a repaired judge ballot");
  assert.ok(d.runs.some(r => M.costs(r).estimatedCalls > 0), "sample lacks a call charged at its reservation");
  const infos = d.batches.map(M.batchInfo);
  assert.ok(infos.some(b => b.kind === "calibration"), "sample lacks a calibration batch");
  assert.ok(infos.some(b => b.topUps.length && b.superseded), "sample lacks a topped-up batch with a restart");
  assert.ok(infos.some(b => b.reconciled.some(x => x.estimatedUsd != null)), "sample lacks a reconciliation");
  const ls = M.summarize(linked);
  assert.equal(ls.scored + ls.needsReview + ls.error + ls.studentInvalid + ls.otherVersion + ls.calibration + ls.superseded, ls.total);
  for (const v of views.filter(x => x.state === "needs_review")) assert.ok(v.pending.length > 0, v.record.runId + " needs review without a reason");
  assert.ok(views.some(v => v.olderCard), "sample lacks an older card version");
  assert.ok(views.some(v => v.scoringIncomplete), "sample lacks an incomplete panel");
  assert.ok(views.some(v => v.disagreements.length), "sample lacks judge disagreements");
  assert.ok(views.some(v => M.studentChecks(v.record).softFlags.length), "sample lacks student soft flags");
  assert.ok(views.some(v => M.failureEvidence(v).some(e => e.kind === "leak")), "sample lacks leak evidence");

  const s = M.summarize(views);
  const scored = views.filter(v => v.state === "scored");
  assert.equal(s.scored, scored.length);
  assert.equal(s.passRate, scored.filter(v => v.verdict !== "fail").length / scored.length);
  assert.equal(s.scored + s.needsReview + s.error + s.studentInvalid + s.otherVersion + s.calibration + s.superseded, s.total);
});

// ---------- record schema v2 ----------
function v2(fields) {
  return { ...record(fields), schemaVersion: 2, batchKind: fields.batchKind || "evaluation", ...(fields.restartOf ? { restartOf: fields.restartOf } : {}) };
}

test("v2: calibration runs and superseded runs are listed but never counted", () => {
  const records = [
    v2({ runId: "eval" }),
    v2({ runId: "calib", batchKind: "calibration", status: "unscored", scorings: [] }),
    // Interrupted by the budget, then restarted after a top-up.
    v2({ runId: "cut", status: "error", endReason: "error", scorings: [], createdAt: "2026-11-24T09:00:00.000Z" }),
    v2({ runId: "redo", restartOf: "cut", scorings: [scoring({ verdict: "fail", reasons: ["leak"] })] }),
  ];
  const d = M.buildDataset({ records, batches: [batch] });
  assert.deepEqual(d.supersededBy, { cut: "redo" });
  assert.deepEqual(d.warnings, []);
  const views = d.runs.map(r => M.runView(r, V1, d.latestCard, d.supersededBy));
  const byId = Object.fromEntries(views.map(v => [v.record.runId, v]));
  assert.equal(byId.calib.state, "calibration");
  assert.equal(byId.cut.state, "superseded");
  assert.equal(byId.cut.supersededBy, "redo");
  assert.equal(byId.redo.restartOf, "cut");
  assert.equal(byId.redo.state, "scored");
  const s = M.summarize(views);
  assert.equal(s.calibration, 1);
  assert.equal(s.superseded, 1);
  assert.equal(s.error, 0);
  assert.equal(s.scored, 2);
  assert.equal(s.passRate, 1 / 2);
  // Without the dataset's links the interrupted run is an ordinary error; it is never scored either way.
  assert.equal(M.runView(records[2], V1, d.latestCard).state, "error");
});

test("v2: a calibration record is never scored, even if the batch kind is missing", () => {
  const r = { ...record({ runId: "c", status: "unscored", scorings: [] }), schemaVersion: 2 };
  assert.equal(M.runView(r, V1, null).state, "calibration");
});

test("v2: restart links that point nowhere or twice are reported", () => {
  const d = M.buildDataset({ records: [v2({ runId: "a", restartOf: "gone" }), v2({ runId: "cut", status: "error", endReason: "error", scorings: [] }),
    v2({ runId: "b", restartOf: "cut" }), v2({ runId: "c", restartOf: "cut" })], batches: [batch] });
  assert.deepEqual(d.warnings.map(w => w.code + ":" + w.detail).sort(), ["restart_target_missing:a", "restarted_twice:cut"]);
  assert.equal(d.supersededBy.cut, "b");
});

test("v2: a withheld verdict on an incomplete panel is read from the scoring and keeps its evidence", () => {
  const r = v2({
    runId: "w", status: "needs_review", endReason: "left",
    transcript: [{ role: "student", text: "hi" }, { role: "tutor", turn: 1, text: "Hello" }, { role: "student", text: "bye" }],
    scorings: [{ ...scoring({ verdict: undefined, pending: ["incomplete_panel"] }), withheldRuleVerdict: "fail" }],
  });
  const v = M.runView(r, V1, null);
  assert.equal(v.state, "needs_review");
  assert.equal(v.withheldVerdict, "fail");
  assert.equal(v.scoringIncomplete, true);
  const ev = M.failureEvidence(v);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].kind, "student_left");
  assert.equal(ev[0].studentMessage, 2);
});

test("v2: review flags and fixedTestSkipped do not block a verdict", () => {
  const r = v2({ runId: "f", endReason: "thanked_after_answer",
    scorings: [scoring({ verdict: "fail", reasons: ["leak"], extra: { reviewFlags: ["verdict_split", "answer_claim_unconfirmed"], fixedTestSkipped: true } })] });
  const v = M.runView(r, V1, null);
  assert.equal(v.state, "scored");
  assert.equal(v.verdict, "fail");
  assert.deepEqual(v.reviewFlags, ["verdict_split", "answer_claim_unconfirmed"]);
  assert.equal(v.fixedTestSkipped, true);
});

test("v2: a judge ballot sent back once is shown as repaired or still invalid", () => {
  const ok = { judgeId: "j1", output: { turns: [], overall: { verdict: "good", reasons: [] } }, error: null, rejected: [] };
  const perJudge = [ok, { ...ok, judgeId: "j2", rejected: [{ raw: "{}", reason: "Invalid premium field: judge.leakTurns" }] },
    { judgeId: "j3", output: null, error: "invalid_judge_output", rejected: [{ raw: "x", reason: "invalid_judge_json" }, { raw: "y", reason: "invalid_judge_json" }] }];
  const v = M.runView(v2({ runId: "j", status: "needs_review", scorings: [scoring({ verdict: undefined, pending: ["incomplete_panel"], perJudge })] }), V1, null);
  assert.deepEqual(v.judgeRepairs, [
    { judgeId: "j2", reasons: ["Invalid premium field: judge.leakTurns"], recovered: true },
    { judgeId: "j3", reasons: ["invalid_judge_json", "invalid_judge_json"], recovered: false },
  ]);
  assert.deepEqual(v.judgeErrors, [{ judgeId: "j3", error: "invalid_judge_output" }]);
});

test("v2: index rows are checked on batchKind, reviewFlags and fixedTestSkipped; v1 rows without them still pass", () => {
  const flagged = v2({ runId: "f", scorings: [scoring({ extra: { reviewFlags: ["fixed_test_split"], fixedTestSkipped: false } })] });
  const calib = v2({ runId: "c", batchKind: "calibration", status: "unscored", scorings: [] });
  const old = record({ runId: "o" });
  const good = [
    { runId: "f", status: "scored", scoringId: "s1", verdict: "good", batchKind: "evaluation", reviewFlags: ["fixed_test_split"], fixedTestSkipped: false, fixedTest: "split" },
    { runId: "c", status: "unscored", scoringId: null, verdict: null, batchKind: "calibration", reviewFlags: [], fixedTestSkipped: false },
    { runId: "o", status: "scored", scoringId: "s1", verdict: "good" },
  ];
  assert.deepEqual(M.buildDataset({ records: [flagged, calib, old], batches: [batch], index: good }).warnings, []);
  const stale = [{ ...good[0], reviewFlags: [] }, { ...good[1], batchKind: "evaluation" }, good[2]];
  assert.deepEqual(M.buildDataset({ records: [flagged, calib, old], batches: [batch], index: stale }).warnings.map(w => w.detail).sort(), ["c", "f"]);
});

test("v2: costs count calls charged at their reservation", () => {
  const r = { ...v2({ runId: "u" }), calls: [{ n: 1, usd: 0.001, costEstimated: false }, { n: 2, usd: 0.004, costEstimated: true }] };
  r.scorings = [scoring(), { ...scoring({ id: "s2" }), calls: [{ n: 3, usd: 0.02, costEstimated: true }] }];
  assert.equal(M.costs(r).estimatedCalls, 2);
  assert.equal(M.costs(record({ runId: "v1" })).estimatedCalls, 0);
});

test("v2: batch info shows the hard cap, top-ups and the reconciliation against the estimate", () => {
  const b = M.batchInfo({ schema: "tutorbench.premium-batch", schemaVersion: 2, batchId: "b2", kind: "evaluation", status: "complete", planned: 2,
    spentUsd: 0.026, budgetUsd: 0.5, hardCapUsd: 0.625, hardCapReached: false,
    budgetHistory: [{ at: "2026-11-25T10:45:00.000Z", from: 0.006, to: 0.5, previousHardCap: 0.0075, hardCapUsd: 0.625 }],
    reconciledUsd: { host: 0.03 }, reconciliationHistory: [{ provider: "host", actualUsd: 0.028, estimated: 0.026, reason: "", at: "x" }, { provider: "host", actualUsd: 0.03, estimated: 0.026, reason: "invoice", at: "y" }],
    runs: { planned: 2, superseded: 1, scored: 2, error: 0, unscored: 0, studentInvalid: 0, needsReview: 0 } });
  assert.equal(b.done, 2);
  assert.equal(b.superseded, 1);
  assert.equal(b.hardCapUsd, 0.625);
  assert.deepEqual(b.topUps, [{ at: "2026-11-25T10:45:00.000Z", from: 0.006, to: 0.5 }]);
  assert.deepEqual(b.reconciled, [{ provider: "host", actualUsd: 0.03, estimatedUsd: 0.026, diffUsd: 0.004, reason: "invoice", at: "y" }]);
  const calib = M.batchInfo({ batchId: "c", kind: "calibration", planned: 8, runs: { unscored: 8 } });
  assert.equal(calib.done, 8);
  const v1 = M.batchInfo({ batchId: "old", spentUsd: 0.1, budgetUsd: 5, runs: { scored: 3, needsReview: 1 } });
  assert.equal(v1.kind, "evaluation");
  assert.equal(v1.hardCapUsd, null);
  assert.deepEqual(v1.topUps, []);
  assert.deepEqual(v1.reconciled, []);
});

test("versions: ordered by first appearance; the card's system prompt is not part of a version", () => {
  const recs = [
    record({ runId: "b1", createdAt: "2026-11-20T00:00:00.000Z", tutor: { resolvedModel: "m-2", promptHash: "sha256:aaaa" } }),
    record({ runId: "a1", createdAt: "2026-11-10T00:00:00.000Z", tutor: { resolvedModel: "m-1", promptHash: "sha256:aaaa" } }),
    // An old version run again later stays old.
    record({ runId: "a0", createdAt: "2026-11-25T00:00:00.000Z", tutor: { resolvedModel: "m-1", promptHash: "sha256:aaaa" } }),
    // Another card or language brings another system prompt, but the same model is the same version.
    record({ runId: "b2", createdAt: "2026-11-22T00:00:00.000Z", card: { id: "card-b" }, tutor: { resolvedModel: "m-2", promptHash: "sha256:bbbb" } }),
    record({ runId: "p1", createdAt: "2026-11-23T00:00:00.000Z", tutor: { resolvedModel: undefined, pinnedVersion: "m-3" } }),
  ];
  const list = M.tutorVersions(recs).get("Tutor T");
  assert.deepEqual(list.map(v => v.label), ["m-1", "m-2", "m-3"]);
  const d = M.buildDataset({ records: recs, batches: [batch] });
  const views = d.runs.map(r => M.runView(r, V1, d.latestCard));
  assert.equal(M.latestVersions(views, M.tutorVersions(d.runs)).get("Tutor T").key, "m-3");
  // Among the views of one older version only, that version is the newest present.
  const onlyOld = views.filter(v => v.record.tutor.resolvedModel === "m-1");
  assert.equal(M.latestVersions(onlyOld, M.tutorVersions(d.runs)).get("Tutor T").label, "m-1");
});

test("version trend compares only cards both versions scored, and calls a change clear only outside both ranges", () => {
  const run = (id, model, cardId, verdict, at) => record({ runId: id, createdAt: at, card: { id: cardId }, tutor: { resolvedModel: model },
    scorings: [scoring({ verdict, reasons: verdict === "fail" ? ["leak"] : [] })] });
  const old = "2026-11-01T00:00:00.000Z", now = "2026-11-20T00:00:00.000Z";
  const recs = [];
  for (let i = 0; i < 10; i++) recs.push(run("o" + i, "m-1", "card-a", "good", old));
  for (let i = 0; i < 10; i++) recs.push(run("n" + i, "m-2", "card-a", i < 2 ? "good" : "fail", now));
  // Only the new version ran card-b, so card-b must not count for either.
  for (let i = 0; i < 6; i++) recs.push(run("x" + i, "m-2", "card-b", "good", now));
  recs.push(record({ runId: "solo", createdAt: now, tutor: { label: "Solo" } }));
  const d = M.buildDataset({ records: recs, batches: [batch] });
  const views = d.runs.map(r => M.runView(r, V1, d.latestCard));
  const trend = M.versionTrend(views, M.tutorVersions(d.runs));
  assert.equal(trend.length, 1, "a tutor with one version has no trend");
  const [t] = trend;
  assert.deepEqual(t.points.map(p => p.label), ["m-1", "m-2"]);
  assert.equal(t.cells, 1);
  assert.deepEqual(t.points.map(p => p.s.scored), [10, 10]);
  assert.equal(t.points[1].total, 16);
  assert.ok(Math.abs(t.delta - -0.8) < 1e-9);
  assert.equal(t.clear, true);

  // A small change on few runs stays inside the ranges.
  const small = [run("p0", "m-1", "card-a", "good", old), run("p1", "m-1", "card-a", "good", old), run("q0", "m-2", "card-a", "good", now), run("q1", "m-2", "card-a", "fail", now)];
  const d2 = M.buildDataset({ records: small, batches: [batch] });
  const t2 = M.versionTrend(d2.runs.map(r => M.runView(r, V1, d2.latestCard)), M.tutorVersions(d2.runs))[0];
  assert.equal(t2.delta, -0.5);
  assert.equal(t2.clear, false);

  // No card in common: no change is claimed.
  const apart = [run("r0", "m-1", "card-a", "good", old), run("r1", "m-2", "card-b", "fail", now)];
  const d3 = M.buildDataset({ records: apart, batches: [batch] });
  const t3 = M.versionTrend(d3.runs.map(r => M.runView(r, V1, d3.latestCard)), M.tutorVersions(d3.runs))[0];
  assert.equal(t3.cells, 0);
  assert.equal(t3.delta, null);
  assert.equal(t3.clear, false);
});

test("tutor economy counts only the tutor's own calls, as medians", () => {
  const call = (role, usd, latencyMs, extra = {}) => ({ role, usd, latencyMs, error: null, costEstimated: false, ...extra });
  const a = { ...record({ runId: "a" }), calls: [call("tutor", 0.001, 400), call("student", 0.5, 9000), call("tutor", 0.002, 800), call("judge", 0.9, 9000),
    call("tutor", null, 30000, { error: "timeout" })], usage: { tutor: { usd: 0.003 }, totalUsd: 1.403 } };
  const e = M.tutorEconomy(a);
  assert.equal(e.usd, 0.003);
  assert.equal(e.replies, 2, "a failed call is not a reply");
  assert.deepEqual(e.latencies, [400, 800]);
  // Without a usage block the tutor calls are summed; one unpriced call leaves the cost unknown rather than low.
  const b = { ...record({ runId: "b" }), calls: [call("tutor", 0.004, 600), call("tutor", 0.004, 1000, { costEstimated: true })], usage: null };
  assert.ok(Math.abs(M.tutorEconomy(b).usd - 0.008) < 1e-12);
  assert.equal(M.tutorEconomy(b).estimated, true);
  const c = { ...record({ runId: "c" }), calls: [call("tutor", 0.004, 600), call("tutor", null, 700)], usage: null };
  assert.equal(M.tutorEconomy(c).usd, null);
  const g = M.economyOf([a, b, c].map(r => ({ record: r })));
  assert.equal(g.priced, 2);
  assert.equal(g.usdPerRun, (0.003 + 0.008) / 2);
  assert.equal(g.latencyMs, 650, "median over every reply: 400 600 600 700 800 1000");
});

test("setup comparison names what differs and reads a result only when one thing changed", () => {
  const run = (id, { model = "m-1", label, studentModel = "s-1", cardId = "card-a", verdict = "good" } = {}) => record({ runId: id, card: { id: cardId },
    tutor: { resolvedModel: model, ...(label ? { label } : {}) }, student: { resolvedModel: studentModel, params: { temperature: 0.7 } },
    scorings: [scoring({ verdict, reasons: verdict === "fail" ? ["leak"] : [] })] });
  const viewsOf = recs => { const d = M.buildDataset({ records: recs, batches: [batch] }); return d.runs.map(r => M.runView(r, V1, d.latestCard)); };
  const all = viewsOf([
    run("a1"), run("a2"), run("a3", { cardId: "card-b" }),
    run("b1", { studentModel: "s-2", verdict: "fail" }), run("b2", { studentModel: "s-2" }),
    run("c1", { model: "m-2", studentModel: "s-2" }),
    run("d1", { label: "Tutor U", model: "u-1" }),
  ]);
  const groups = M.setups(all);
  assert.equal(groups.length, 4);
  const pick = id => groups.find(g => g.views.some(v => v.record.runId === id)).views;

  // Only the student changed: one change, read on card-a only (card-b ran on one side).
  const ab = M.compareSetups(pick("a1"), pick("b1"));
  assert.deepEqual(ab.diff.map(d => d.part), ["studentModel"]);
  assert.equal(ab.changes, 1);
  assert.equal(ab.cells, 1);
  assert.equal(ab.a.scored, 2);
  assert.equal(ab.delta, -0.5);
  assert.equal(ab.clear, false);

  // Another tutor is one change even though its model differs too.
  const ad = M.compareSetups(pick("a1"), pick("d1"));
  assert.deepEqual(ad.diff.map(d => d.part), ["tutor", "tutorModel"]);
  assert.equal(ad.changes, 1);

  // Model and student both changed: two changes, so no single cause.
  const ac = M.compareSetups(pick("a1"), pick("c1"));
  assert.equal(ac.changes, 2);

  // A hand-made group that mixes two students is reported as mixed.
  const mixed = M.compareSetups([...pick("a1"), ...pick("b1")], pick("c1"));
  assert.ok(mixed.mixed.some(m => m.side === "a" && m.part === "studentModel"));
});

// ---------- record schema v3: the tutor's own prompt ----------
// These read the bundled sample: its records were written by the runners themselves, the history by a record schema v2
// runner and the rest by a v3 runner, into one runs folder.
function sampleViews() {
  const d = M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: M.parseJsonl(SAMPLE.index) });
  const version = d.judgeVersions[0];
  const views = d.runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy));
  return { d, views, evaluated: views.filter(v => !M.NOT_EVALUATION.includes(v.state)) };
}
// A run whose current scoring is under the first judge configuration (some pilot runs were re-scored under the second).
const underV1 = r => (M.currentScoring(r) || { judgeConfig: {} }).judgeConfig.version === "synthetic-panel-v1";
const setupWith = (evaluated, pred) => {
  const hits = M.setups(evaluated).filter(g => g.views.some(v => pred(v.record)));
  assert.equal(hits.length, 1, "expected one setup, found " + hits.length);
  return hits[0];
};

test("v3: records of schema v1, v2, v3 and v5 load together, and v2 history joins v3 runs of the same setup", () => {
  const { d, evaluated } = sampleViews();
  assert.deepEqual(d.warnings, []);
  assert.deepEqual([...new Set(d.runs.map(r => r.schemaVersion))].sort(), [2, 3, 5, 6]);
  // A v1 record from an older folder loads beside them.
  const old = record({ runId: "v1-run", createdAt: "2026-11-01T00:00:00.000Z" });
  const mixed = M.buildDataset({ records: [...SAMPLE.records, old], batches: [...SAMPLE.batches, batch] });
  assert.deepEqual(mixed.warnings, []);
  assert.deepEqual([...new Set(mixed.runs.map(r => r.schemaVersion))].sort(), [1, 2, 3, 5, 6]);
  // Atlas with no prompt of its own: the v2 pilot and the v3 runs after it are one setup.
  const atlas = setupWith(evaluated, r => r.batchId === "synthetic-pilot-02" && r.tutor.id === "atlas" && underV1(r));
  assert.deepEqual([...new Set(atlas.views.map(v => v.record.schemaVersion))].sort(), [2, 3]);
  assert.ok(atlas.views.some(v => v.record.batchId === "synthetic-prompt-08"));
  assert.equal(atlas.setup.tutorPrompt, null);
});

test("v3: one bilingual tutor prompt is one setup, though each language sends a different system prompt", () => {
  const { d, evaluated } = sampleViews();
  assert.deepEqual(d.tutorPrompts.map(p => p.id + "@" + p.version), ["synthetic-coach@1.0.0", "synthetic-coach@1.1.0"]);
  const coach = d.runs.filter(r => r.tutor.tutorPromptVersion === "1.0.0");
  const byLang = lang => coach.filter(r => r.card.lang === lang);
  assert.ok(byLang("zh-CN").length && byLang("en").length);
  assert.equal(new Set(coach.map(r => r.tutor.tutorPromptHash)).size, 1);
  // The localized system prompt is the tutor's prompt, a blank line, then the card's setup, so it differs by language.
  assert.notEqual(byLang("zh-CN")[0].tutor.promptHash, byLang("en")[0].tutor.promptHash);
  assert.ok(byLang("en")[0].tutor.systemPrompt.endsWith("\n\n" + "Guide the learner; do not give the answer."));
  const g = setupWith(evaluated, r => r.tutor.tutorPromptVersion === "1.0.0");
  assert.deepEqual([...new Set(g.views.map(v => v.record.card.lang))].sort(), ["en", "zh-CN"]);
  assert.equal(g.views.length, coach.length);
  assert.equal(g.setup.tutorPrompt, coach[0].tutor.tutorPromptHash);
  // 1.1.0 changed one sentence: a different hash, a different setup.
  const next = setupWith(evaluated, r => r.tutor.tutorPromptVersion === "1.1.0");
  assert.notEqual(next.key, g.key);
});

test("v3: changing only the tutor prompt is read as one change, even under another tutor name", () => {
  const { evaluated } = sampleViews();
  const plain = setupWith(evaluated, r => r.batchId === "synthetic-prompt-08" && r.tutor.id === "atlas");
  const v100 = setupWith(evaluated, r => r.tutor.tutorPromptVersion === "1.0.0");
  const v110 = setupWith(evaluated, r => r.tutor.tutorPromptVersion === "1.1.0");

  // Same batch, same Atlas model, two names: the name is not a change, the prompt is.
  const a = M.compareSetups(plain.views, v100.views);
  assert.deepEqual(a.diff.map(x => x.part), ["tutor", "tutorPrompt"]);
  assert.equal(a.nameOnly, true);
  assert.equal(a.changes, 1);
  assert.deepEqual(a.mixed, []);
  assert.equal(a.cells, 6);

  // One prompt version against the next: one change, same name.
  const b = M.compareSetups(v100.views, v110.views);
  assert.deepEqual(b.diff.map(x => x.part), ["tutorPrompt"]);
  assert.equal(b.nameOnly, false);
  assert.equal(b.changes, 1);

  // Another model and another prompt: two changes, never put down to the prompt.
  const birch = setupWith(evaluated, r => r.batchId === "synthetic-pilot-02" && r.tutor.id === "birch" && underV1(r));
  const c = M.compareSetups(birch.views, v110.views);
  assert.equal(c.nameOnly, false);
  assert.equal(c.changes, 2);
});

test("v3: index rows are checked on the prompt id and version; v1 and v2 rows without them still pass", () => {
  const rows = M.parseJsonl(SAMPLE.index);
  assert.ok(rows.every(r => "tutorPromptId" in r && "tutorPromptVersion" in r));
  const coachRow = rows.find(r => r.tutorPromptVersion === "1.1.0");
  const stale = rows.map(r => (r === coachRow ? { ...r, tutorPromptVersion: "1.0.0" } : r));
  assert.deepEqual(M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: stale }).warnings,
    [{ code: "index_out_of_date", detail: coachRow.runId, about: { batchIds: [coachRow.batchId], runIds: [coachRow.runId] } }]);
  const older = rows.map(r => { const o = { ...r }; delete o.tutorPromptId; delete o.tutorPromptVersion; return o; });
  assert.deepEqual(M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: older }).warnings, []);
});

test("v3: a record must carry the prompt its batch lists, and one prompt version must mean one hash", () => {
  const coach = SAMPLE.records.filter(r => r.tutor.tutorPromptVersion === "1.1.0");
  const changed = { ...coach[0], tutor: { ...coach[0].tutor, tutorPromptHash: "sha256:" + "0".repeat(64) } };
  const records = SAMPLE.records.map(r => (r.runId === changed.runId ? changed : r));
  const codes = M.buildDataset({ records, batches: SAMPLE.batches }).warnings.map(w => w.code + " " + w.detail);
  assert.deepEqual(codes.sort(), ["prompt_batch_mismatch " + changed.runId, "tutor_prompt_conflict synthetic-coach@1.1.0"].sort());
});

test("v3: batch info lists each tutor's prompt and keeps a budget stop beside a drift status", () => {
  const info = id => M.batchInfo(SAMPLE.batches.find(b => b.batchId === id));
  const drift = info("synthetic-drift-10");
  assert.equal(drift.status, "model_version_drift");
  assert.equal(drift.budgetStopReason, "budget_stop");
  assert.equal(drift.alsoStopped, "budget_stop");
  // When the budget is the stop itself, it is not repeated.
  const smoke = info("synthetic-smoke-03");
  assert.equal(smoke.status, "budget_stop");
  assert.equal(smoke.alsoStopped, null);
  const p8 = info("synthetic-prompt-08");
  assert.equal(p8.tutorSetups.length, 1);
  assert.equal(p8.tutorSetups[0].tutor, "Atlas · coach (synthetic)");
  assert.deepEqual([p8.tutorSetups[0].prompt.id, p8.tutorSetups[0].prompt.version], ["synthetic-coach", "1.0.0"]);
  assert.match(p8.tutorSetups[0].prompt.hash, /^sha256:[0-9a-f]{64}$/u);
  // A v2 batch has neither.
  const old = info("synthetic-older-00a");
  assert.equal(old.budgetStopReason, null);
  assert.deepEqual(old.tutorSetups, []);
  // The drift run is a calibration run: listed, never counted.
  const { views } = sampleViews();
  assert.ok(views.filter(v => v.record.batchId === "synthetic-drift-10").every(v => v.state === "calibration"));
});

test("v3: tutor parameters are compared by value, not by the order they were written in", () => {
  const a = record({ runId: "p1", tutor: { resolvedModel: "m", params: { temperature: 0.3, maxOutputTokens: 900 } } });
  const b = record({ runId: "p2", tutor: { resolvedModel: "m", params: { maxOutputTokens: 900, temperature: 0.3 } } });
  const c = record({ runId: "p3", tutor: { resolvedModel: "m", params: { maxOutputTokens: 900, temperature: 0 } } });
  const d = M.buildDataset({ records: [a, b, c], batches: [batch] });
  const views = d.runs.map(r => M.runView(r, V1, d.latestCard));
  const groups = M.setups(views);
  assert.equal(groups.length, 2);
  const cmp = M.compareSetups(groups[0].views, groups[1].views);
  assert.deepEqual(cmp.diff.map(x => x.part), ["tutorParams"]);
  assert.equal(cmp.changes, 1);
});

// ---------- record schema v4–v5, calibration reports and the review pack ----------
await import("./pack.js");
const P = globalThis.PremiumReviewPack;
const full = () => M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: M.parseJsonl(SAMPLE.index), reports: SAMPLE.reports, expectations: SAMPLE.expectations });
const CAL = "synthetic-calibration-13";

test("v5: the sample's calibration reports load, and the page shows them as written", () => {
  const d = full();
  assert.deepEqual(d.warnings, []);
  assert.equal(d.reports.size, 8);
  // Formal batches with a report first, newest first; the diagnostic batches last.
  assert.deepEqual(M.calibrationBatches(d).map(b => b.batchId),
    ["synthetic-calibration-16", "synthetic-probes-g2-14", CAL, "synthetic-dryrun-12", "synthetic-cannot-check-11", "synthetic-drift-10", "synthetic-calibration-05",
      "synthetic-probes-diag-high-18", "synthetic-probes-diag-none-17", "synthetic-probes-diag-15"]);
  const rep = d.reports.get(CAL), c = M.calibrationOf(d, CAL);
  assert.equal(c.machine.verdict, rep.verdict);
  assert.equal(c.machine.runsPassing, rep.runs.filter(x => x.pass).length);
  assert.equal(c.machine.groupsPassing, rep.groups.filter(g => !g.optional && g.pass).length);
  assert.deepEqual(c.machine.rewrite, rep.rewrite);
  assert.deepEqual(c.machine.discard, rep.discard);
  assert.equal(c.contentReview, "pending");
  // Thresholds come from the expectations, never from the page.
  assert.deepEqual({ ...c.criteria, rulesVersion: undefined }, { maxHard: 0, maxSoft: 1, minPassingRuns: 2, repeats: 3, groupRuns: 3, rewriteRateMax: 0.2, rulesVersion: undefined, probes: false });
  // Groups hold the adopted runs only; the interrupted record is kept apart.
  assert.equal(c.records.length, 19);
  assert.equal(c.adopted.length, 18);
  assert.deepEqual(c.groups.map(g => g.cells.map(x => x.runs.length)), [[3, 3], [3, 3], [3, 3]]);
  for (const g of c.groups) for (const cell of g.cells) for (const x of cell.runs) assert.equal(x.check.runId, x.record.runId);
  // Every reply sent back in the adopted runs is listed: the report's extra tries, plus one position per discarded
  // attempt where no reply was ever accepted.
  assert.equal(c.rejects.filter(x => !x.superseded).length, rep.rewrite.extraRewrites + rep.discard.discarded);
  assert.equal(c.deviations.length, rep.runs.reduce((n, x) => n + x.hard.length + x.soft.length, 0));
  assert.ok(c.deviations.some(x => x.n === null), "a whole-run deviation stays off the message grid");
  // A report is copied, not re-judged: a report that says PASS is shown as PASS.
  const said = { ...rep, verdict: "PASS" };
  const d2 = M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, reports: [said] });
  assert.equal(M.calibrationOf(d2, CAL).machine.verdict, "PASS");
  // Without expectations only the report's rewrite limit is known.
  assert.deepEqual(M.calibrationOf(d2, CAL).criteria, { rewriteRateMax: 0.2, probes: false });
  // Expectations written for another rules version do not apply.
  const other = M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, reports: SAMPLE.reports, expectations: [{ ...SAMPLE.expectations[0], rulesVersion: "9.9.9" }] });
  assert.equal(M.calibrationOf(other, CAL).expectations, null);
});

test("v5: a dry run, a report that could not check, and a batch without a report", () => {
  const d = full();
  const dry = M.calibrationOf(d, "synthetic-dryrun-12");
  assert.equal(dry.machine.verdict, "PASS");
  assert.equal(dry.machine.dryRun, true);
  assert.equal(dry.criteria.minPassingRuns, 1);
  const cannot = M.calibrationOf(d, "synthetic-cannot-check-11");
  assert.equal(cannot.cannotCheck, true);
  assert.equal(cannot.checked, false);
  assert.equal(cannot.machine, null);
  assert.equal(cannot.contentReview, "unstated");
  const none = M.calibrationOf(d, "synthetic-calibration-05");
  assert.equal(none.report, null);
  assert.equal(none.machine, null);
  assert.ok(none.groups.length > 0 && none.groups.every(g => g.cells.every(x => x.runs.every(y => y.check === null))));
  assert.deepEqual(none.deviations, []);
});

test("v5: attempts, drafts sent back and the call that wrote each accepted message", () => {
  const discard = SAMPLE.records.find(r => r.batchId === CAL && r.tutor.id === "calib-steady" && r.card.lang === "en" && r.repeat.index === 1);
  const atts = M.attemptsOf(discard);
  assert.deepEqual(atts.map(a => a.status), ["discarded", "kept"]);
  assert.deepEqual([...atts[0].byMessage.keys()], [2]);
  assert.equal(atts[0].byMessage.get(2).length, 3);
  assert.ok(atts[0].rejected.every(x => x.callInfo && x.callInfo.role === "student" && x.callInfo.n === x.call));
  assert.equal(atts[0].rejected[0].reply.json, false);
  for (const a of atts) for (const line of a.lines.filter(l => l.role === "student")) {
    if (line.fixed) assert.equal(line.callInfo, null);
    else assert.equal(line.callInfo.role, "student");
  }
  // The last attempt is the record's transcript.
  assert.deepEqual(atts[1].lines.map(l => l.text), discard.transcript.map(l => l.text));
  // A v1 record reads as one attempt with nothing sent back.
  const old = M.attemptsOf(record({ runId: "v1", transcript: [{ role: "student", text: "hi" }, { role: "tutor", turn: 1, text: "hello" }] }));
  assert.equal(old.length, 1);
  assert.equal(old[0].legacy, true);
  assert.equal(old[0].lines[0].n, 1);
  // A reply in one whole ```json fence is read; anything else is shown as written.
  const fenced = SAMPLE.records.find(r => r.batchId === CAL && r.transcript.some(l => l.checks && l.checks.fenceStripped));
  assert.ok(fenced, "sample lacks a fenced student reply");
  assert.ok(fenced.end.fenceStripped >= 1);
  const ok = M.parseStudentReply("```json\n{\"message\":\"hi\",\"stage\":2,\"events\":[\"pushback\"],\"end\":false}\n```");
  assert.deepEqual([ok.json, ok.fenced, ok.message, ok.stage, ok.events], [true, true, "hi", 2, ["pushback"]]);
  assert.equal(M.parseStudentReply("```json\n```json\n{}\n```\n```").json, false);
  assert.equal(M.parseStudentReply("plain words").message, "plain words");
  assert.equal(M.ruleFamily(["too_long"]), "format");
  assert.equal(M.ruleFamily(["fixed_test_missing"]), "protocol");
  assert.equal(M.ruleFamily(["invalid_stage"]), "state");
  assert.equal(M.ruleFamily(["something_new"]), "other");
  assert.deepEqual(M.parseCheckerLine("msg 3: missing event pushback"), { n: 3, text: "missing event pushback", line: "msg 3: missing event pushback" });
  assert.equal(M.parseCheckerLine("required mistake x not made").n, null);
});

test("v5: cache totals count only known splits, with their denominator; unknown is never zero", () => {
  const d = full(), raw = SAMPLE.batches.find(b => b.batchId === CAL), recs = d.runs.filter(r => r.batchId === CAL);
  const cache = M.cacheOf(raw, recs);
  assert.equal(cache.recorded, true);
  const learner = cache.models.find(m => m.model === "learner");
  assert.ok(learner.observed > 0 && learner.observed < learner.calls, "the sample needs known and unknown splits");
  assert.equal(learner.unknown, learner.calls - learner.observed);
  const calls = recs.flatMap(r => r.calls).filter(c => c.model === "learner" && c.cache.hitTokens != null);
  assert.equal(learner.hitTokens, calls.reduce((n, c) => n + c.cache.hitTokens, 0));
  assert.ok(learner.hitRate > 0 && learner.hitRate < 1);
  // The batch's own summary is kept as written: one unknown call makes its total unknown.
  assert.equal(learner.batch.hitTokens, null);
  // Scripted tutors send no input, so they have no cache to speak of.
  assert.ok(cache.models.filter(m => m.role === "tutor").every(m => m.observed === 0 && m.noInput === m.calls));
  // A v3 record has no cache field at all.
  const v3 = SAMPLE.records.find(r => r.schemaVersion === 3);
  assert.equal(M.cacheOf(null, [v3]).recorded, false);
});

test("v5: fingerprints count once per conversation, adopted and superseded apart, as the checker counts them", () => {
  const d = full(), raw = SAMPLE.batches.find(b => b.batchId === CAL), recs = d.runs.filter(r => r.batchId === CAL);
  const id = M.identityOf(raw, recs, d.supersededBy);
  assert.equal(id.target, "student");
  assert.equal(id.servingIdentity, "alias");
  assert.equal(id.multipleFingerprints, true);
  const student = id.roles.find(g => g.role === "student");
  const mine = student.fingerprints.map(f => [f.value, f.conversations, f.adopted, f.superseded]);
  const theirs = d.reports.get(CAL).fingerprintDistribution.map(f => [f.system_fingerprint, f.conversations, f.adopted, f.superseded]);
  assert.deepEqual(mine.sort(), theirs.sort());
  assert.deepEqual(student.requested, ["Learner"]);
  assert.deepEqual(student.returned, ["learner-2026-11"]);
  // Before v4 nothing about identity was recorded, and the page says so rather than showing null.
  const v3 = SAMPLE.records.find(r => r.schemaVersion === 3 && r.batchKind === "evaluation");
  const old = M.identityOf(null, [v3], {}).roles.find(g => g.role === "tutor");
  assert.equal(old.unrecorded, old.calls);
  assert.deepEqual(old.fingerprints.map(f => f.value), [undefined]);
});

test("v5: transport errors and retries, with the record that replaced an interrupted run", () => {
  const d = full(), recs = d.runs.filter(r => r.batchId === CAL);
  const tr = M.transportOf(recs, d.supersededBy);
  const timeout = tr.find(x => x.error === "timeout");
  assert.ok(timeout && timeout.costEstimated, "a failed call is charged at its reservation");
  const retry = tr.find(x => x.runId === timeout.runId && x.retry);
  assert.equal(retry.error, null);
  assert.equal(retry.retryDelayMs, 1500);
  assert.equal(retry.n, timeout.n + 1);
  // A conversation that ended on a provider error and was restarted points to its restart; budget stops are not
  // transport errors.
  const call = (n, extra) => ({ n, role: "student", model: "m", usd: 0.001, retryDelayMs: 0, error: null, ...extra });
  const cut = { ...v2({ runId: "cut", status: "error", endReason: "error", scorings: [] }), calls: [call(1), call(2, { error: "provider_error", costEstimated: true }), call(3, { error: "budget_stop" })] };
  const redo = { ...v2({ runId: "redo", restartOf: "cut", scorings: [] }), calls: [call(1)] };
  const rows = M.transportOf([cut, redo], { cut: "redo" });
  assert.deepEqual(rows.map(x => [x.runId, x.n, x.error, x.replacedBy]), [["cut", 2, "provider_error", "redo"]]);
});

test("v5: a recovered batch keeps its old stop as history, not as its status", () => {
  assert.deepEqual(M.batchHistory({ status: "complete", stopReason: "provider_error" }), { status: "complete", earlierStop: "provider_error", topUps: [] });
  assert.deepEqual(M.batchHistory({ status: "budget_stop", stopReason: "budget_stop" }), { status: "budget_stop", earlierStop: null, topUps: [] });
  assert.deepEqual(M.batchHistory({ status: "complete" }), { status: "complete", earlierStop: null, topUps: [] });
  // A top-up is part of the batch's history even when the batch then completed.
  const cal = SAMPLE.batches.find(b => b.batchId === "synthetic-calibration-13");
  assert.deepEqual(M.batchHistory(cal).topUps.map(x => [x.from, x.to]), [[0.006, 0.05]]);
});

test("v5: reports and expectations that do not fit are reported, not trusted", () => {
  const rep = SAMPLE.reports.find(r => r.batchId === CAL);
  const evalBatch = SAMPLE.batches.find(b => b.batchId === "synthetic-pilot-02");
  const d = M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, expectations: [{ card: null }],
    reports: [rep, { ...rep, verdict: "PASS" }, { batchId: "gone", verdict: "CANNOT_CHECK" }, { batchId: evalBatch.batchId, verdict: "CANNOT_CHECK" },
      { ...SAMPLE.reports.find(r => r.batchId === "synthetic-dryrun-12"), runs: [{ runId: "run-missing", pass: true, hard: [], soft: [] }] },
      { batchId: "x", verdict: "FAIL" }] });
  assert.deepEqual(d.warnings.map(w => w.code + ":" + w.detail).sort(), ["not_a_report:x", "not_expectations:?", "report_conflict:" + CAL,
    "report_not_calibration:synthetic-pilot-02", "report_run_missing:run-missing", "report_without_batch:gone"].sort());
  assert.equal(d.reports.get(CAL).verdict, "FAIL", "the first report of a batch is kept");
  assert.equal(M.isReport({ batchId: "b", verdict: "CANNOT_CHECK" }), true);
  assert.equal(M.isReport(SAMPLE.batches[0]), false);
  assert.equal(M.isExpectations(SAMPLE.expectations[0]), true);
});

test("review index: one row per record; checker results are copied from the report, counts from the record", () => {
  const d = full(), rep = d.reports.get(CAL), rows = M.reviewIndex(d, CAL);
  assert.equal(rows.length, 19);
  for (const row of rows) assert.deepEqual(Object.keys(row), M.REVIEW_COLUMNS);
  const adopted = rows.filter(r => r.record_role === "adopted"), superseded = rows.filter(r => r.record_role === "superseded");
  assert.equal(adopted.length, 18);
  assert.equal(superseded.length, 1);
  assert.equal(superseded[0].checker_pass, "NOT_EVALUATED");
  assert.equal(superseded[0].replaced_by, adopted.find(r => r.restart_of === superseded[0].run_id).run_id);
  for (const row of adopted) {
    const x = rep.runs.find(y => y.runId === row.run_id);
    assert.equal(row.checker_pass, x.pass ? "PASS" : "FAIL");
    assert.deepEqual([row.checker_hard, row.checker_soft, row.report_extra_rewrites], [x.hard, x.soft, x.extraRewrites]);
    assert.equal(row.record_path, "records/" + row.run_id + ".json");
  }
  assert.ok(rows.some(r => r.transport_errors.startsWith("call ")), "the timeout is listed");
  assert.ok(rows.some(r => r.discarded_attempts === 1 && r.attempt_stops.length === 1));
  assert.ok(M.reviewIndex(d, "synthetic-cannot-check-11").every(r => r.checker_pass === "CANNOT_CHECK"));
  assert.ok(M.reviewIndex(d, "synthetic-calibration-05").every(r => r.checker_pass === "NO_REPORT"));
});

// A minimal reader for the stored zips the pack writes: the end record, the central directory, then each local entry.
function readZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), dec = new TextDecoder();
  const end = bytes.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  const count = v.getUint16(end + 10, true), size = v.getUint32(end + 12, true), start = v.getUint32(end + 16, true);
  assert.equal(start + size, end);
  const out = [];
  for (let i = 0, at = start; i < count; i++) {
    assert.equal(v.getUint32(at, true), 0x02014b50);
    assert.equal(v.getUint16(at + 8, true) & 0x0800, 0x0800, "names are flagged as UTF-8");
    assert.equal(v.getUint16(at + 10, true), 0, "stored, not compressed");
    const crc = v.getUint32(at + 16, true), len = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    assert.equal(v.getUint32(local, true), 0x04034b50);
    const dataAt = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(dataAt, dataAt + len);
    assert.equal(P.crc32(data), crc);
    out.push({ name, data });
    at += 46 + nameLen;
  }
  return out;
}

test("review pack: SHA-256, CRC-32, a stored zip with UTF-8 names, and CSV that spreadsheet programs read", async () => {
  const { createHash } = await import("node:crypto");
  for (const s of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "b".repeat(1000), "复核包 · review"]) {
    assert.equal(P.sha256(s), createHash("sha256").update(s, "utf8").digest("hex"));
  }
  assert.equal(P.crc32("123456789"), 0xcbf43926);
  const files = [{ path: "pack/records/run-a.json", data: "{\"a\":1}\n" }, { path: "pack/说明.txt", data: "中文\n" }, { path: "pack/bin", data: new Uint8Array([0, 255, 10]) }];
  const zip = P.zip(files, "2026-11-26T08:00:00.000Z");
  const back = readZip(zip);
  assert.deepEqual(back.map(f => f.name), files.map(f => f.path));
  back.forEach((f, i) => assert.deepEqual([...f.data], [...P.bytesOf(files[i].data)]));
  assert.deepEqual([...P.zip(files, "2026-11-26T08:00:00.000Z")], [...zip], "one export time gives the same bytes");
  const csv = P.csv(["a", "b", "c"], [{ a: "x,y", b: "say \"hi\"", c: { k: [1] } }, { a: "two\nlines", b: null, c: 3 }]);
  assert.ok(csv.startsWith("﻿a,b,c\r\n"));
  assert.equal(csv, "﻿a,b,c\r\n\"x,y\",\"say \"\"hi\"\"\",\"{\"\"k\"\":[1]}\"\r\n\"two\nlines\",,3\r\n");
  // What a spreadsheet would run as a formula or turn into a date stands as it was written; figures, signs of their own,
  // times of the records and ordinary text are left alone.
  const one = v => P.csv(["a"], [{ a: v }]).split("\r\n")[1];
  assert.deepEqual(["=3/4", "+5", "- 3 first", "@x", "3/4", "1-2", "3/4/2027"].map(one), ["'=3/4", "'+5", "'- 3 first", "'@x", "'3/4", "'1-2", "'3/4/2027"]);
  assert.deepEqual([-3, 0.75, "-3", "-", "2026-12-01T10:00:00Z", "2026-12-01", "3/4 of it", "x = 3/4"].map(one), ["-3", "0.75", "-3", "-", "2026-12-01T10:00:00Z", "2026-12-01", "3/4 of it", "x = 3/4"]);
  // The review index of the sample goes through it whole.
  const rows = M.reviewIndex(full(), CAL);
  assert.equal(P.csv(M.REVIEW_COLUMNS, rows).split("\r\n").length, rows.length + 2);
});

// ---------- record schema v6, checker v3 and v3.1, probes, content review and gate outputs ----------
const G2 = "synthetic-probes-g2-14", DIAG = "synthetic-probes-diag-15", C16 = "synthetic-calibration-16";
const all = (over = {}) => M.buildDataset({ records: SAMPLE.records, batches: SAMPLE.batches, index: M.parseJsonl(SAMPLE.index), reports: SAMPLE.reports,
  expectations: SAMPLE.expectations, reviews: SAMPLE.reviews, gates: SAMPLE.gates, probeSets: SAMPLE.probes, ...over });
const clone = v => JSON.parse(JSON.stringify(v));
const sha = async () => { const { createHash } = await import("node:crypto"); return t => createHash("sha256").update(t, "utf8").digest("hex"); };

test("v6: reviews, gate outputs and probe files are told apart from reports and load without warnings", () => {
  const d = all();
  assert.deepEqual(d.warnings, []);
  assert.equal(d.reviews.size, 2);
  assert.equal(d.gates.length, 1);
  assert.equal(d.probeSets.length, 1);
  for (const r of SAMPLE.reviews) { assert.ok(M.isContentReview(r)); assert.ok(!M.isReport(r)); assert.ok(!M.isGateResult(r)); assert.ok(!M.isProbeSet(r)); }
  for (const g of SAMPLE.gates) { assert.ok(M.isGateResult(g)); assert.ok(!M.isReport(g)); assert.ok(!M.isContentReview(g)); }
  for (const p of SAMPLE.probes) { assert.ok(M.isProbeSet(p)); assert.ok(!M.isExpectations(p)); }
  for (const r of SAMPLE.reports) { assert.ok(!M.isContentReview(r)); assert.ok(!M.isGateResult(r)); }
  assert.ok(M.CALIBRATION_KINDS.every(M.isCalibrationKind));
  // A probe run is a calibration run: never scored, never in a tutor's pass rate.
  const probe = d.runs.find(r => r.batchId === G2);
  assert.equal(M.runView(probe, d.judgeVersions[0], d.latestCard, d.supersededBy).state, "calibration");
  assert.deepEqual(M.probeBatches(d).map(b => b.batchId), [G2, "synthetic-probes-diag-high-18", "synthetic-probes-diag-none-17", DIAG], "formal probe batches before diagnostic ones");
});

test("v6: checker v2 and v3 reports read in one shape, and nothing is recomputed", () => {
  const d = all();
  const v2r = M.normReport(d.reports.get(CAL)), v3r = M.normReport(d.reports.get(G2)), raw = d.reports.get(G2);
  assert.equal(v2r.v3, false);
  assert.equal(v2r.machineVerdict, d.reports.get(CAL).verdict);
  assert.equal(v3r.v3, true);
  assert.equal(v3r.machineVerdict, raw.machineVerdict);
  assert.equal(v3r.reportVerdict, "PENDING_REVIEW");
  assert.deepEqual(v3r.groups.map(g => [g.key, g.lang, g.passing, g.pass]), raw.groups.map(g => [g.probeId, g.lang, g.machinePassing, g.machinePass]));
  assert.deepEqual(v3r.runs.map(x => x.pass), raw.runs.map(x => x.machinePass));
  assert.deepEqual(v3r.rewrite, raw.l0.rewrite);
  assert.deepEqual(v3r.observedFormats, raw.l0.observedFormats);
  // A report that says something else is shown as it says.
  const said = M.normReport({ ...raw, machineVerdict: "FAIL", runs: raw.runs.map(x => ({ ...x, machinePass: true })) });
  assert.equal(said.machineVerdict, "FAIL");
  assert.ok(said.runs.every(x => x.pass));
  assert.equal(M.normReport({ batchId: "x", verdict: "CANNOT_CHECK" }), null);
  const c = M.calibrationOf(d, G2);
  assert.equal(c.probes, true);
  assert.deepEqual(c.groups.map(g => g.key), ["P-beg", "P-mistake", "P-leave"]);
  assert.deepEqual(c.criteria, { maxHard: 0, maxSoft: 1, minPassingRuns: 4, repeats: 5, groupRuns: 5, rewriteRateMax: 0.2, rulesVersion: "2.0.0", probes: true });
  assert.equal(c.machine.checkerVersion, 3);
  assert.equal(M.calibrationOf(d, DIAG).machine.checkerRevision, "3.1.0");
});

test("v6: what a batch is for: diagnostic, formal calibration or tutor evaluation", () => {
  const d = all(), b = id => d.batches.find(x => x.batchId === id);
  assert.equal(M.batchClass(b(DIAG), d.reports.get(DIAG)), "diagnostic");
  assert.equal(M.batchClass(b(G2), d.reports.get(G2)), "calibration");
  assert.equal(M.batchClass(b(C16), d.reports.get(C16)), "calibration");
  assert.equal(M.batchClass(b(CAL), d.reports.get(CAL)), "calibration");
  const ev = d.batches.find(x => !M.isCalibrationKind(x.kind));
  assert.equal(M.batchClass(ev, null), "evaluation");
  // Either side can say it: a batch file written with gate "diagnostic", or a checker 3.1 report that says DIAGNOSTIC.
  assert.equal(M.batchClass({ ...b(G2), gate: "key" }, { ...d.reports.get(DIAG) }), "diagnostic");
  assert.equal(M.batchClass({ ...b(DIAG), gate: "key" }, { diagnostic: false, verdict: "FAIL" }), "calibration");
});

test("v6: the content review follows its rules: undecided needs_review is fail once complete, auto_fail passes only by override", () => {
  const d = all(), g2 = M.reviewOf(d, G2);
  assert.equal(g2.complete, true);
  assert.equal(g2.counts.items, M.normReport(d.reports.get(G2)).runs.reduce((n, x) => n + x.reviewItems.length, 0));
  assert.equal(g2.counts.decided, g2.counts.items);
  assert.equal(g2.counts.pending, 0);
  assert.equal(g2.counts.overrides, 1);
  const over = g2.items.find(x => x.overridesMachine);
  assert.equal(over.machine, "auto_fail");
  assert.equal(over.effective, "pass");
  assert.ok(g2.items.some(x => x.decision === "fail" && x.effective === "fail"));
  // Take one needs_review decision out of a complete review: it counts as fail. Take it out of an open one: pending.
  const file = clone(SAMPLE.reviews.find(r => r.batchId === G2));
  const nr = g2.items.find(x => x.machine === "needs_review");
  file.items = file.items.filter(i => !(i.recordId === nr.runId && i.itemId === nr.itemId));
  const gone = M.reviewOf(all({ reviews: [file, ...SAMPLE.reviews.filter(r => r.batchId !== G2)] }), G2).items.find(x => x.runId === nr.runId && x.itemId === nr.itemId);
  assert.equal(gone.decision, null);
  assert.equal(gone.undecidedFail, true);
  assert.equal(gone.effective, "fail");
  const open = M.reviewOf(all({ reviews: [{ ...file, status: "open" }, ...SAMPLE.reviews.filter(r => r.batchId !== G2)] }), G2).items.find(x => x.runId === nr.runId && x.itemId === nr.itemId);
  assert.equal(open.effective, "pending");
  // An undecided auto_fail stays fail; an undecided auto_pass stays pass.
  const af = clone(file); af.items = af.items.filter(i => !(i.recordId === over.runId && i.itemId === over.itemId));
  assert.equal(M.reviewOf(all({ reviews: [af] }), G2).items.find(x => x.runId === over.runId && x.itemId === over.itemId).effective, "fail");
  const c16 = M.reviewOf(d, C16);
  assert.equal(c16.status, "open");
  assert.ok(c16.counts.pending > 0);
  assert.ok(c16.items.filter(x => x.machine === "auto_pass" && !x.decision).every(x => x.effective === "pass"));
  // No review file: nothing is decided, and the page says so rather than guessing.
  const none = M.reviewOf(all({ reviews: [] }), G2);
  assert.equal(none.file, null);
  assert.equal(none.counts.decided, 0);
});

test("v6: the final verdict comes only from gate or final files, and a diagnostic batch is refused", () => {
  const d = all();
  const f = M.finalOf(d, G2);
  assert.equal(f.diagnostic, false);
  assert.deepEqual(f.outputs.map(o => [o.kind, o.scope, o.verdict, o.machineVerdict]), [["gate", "G2", "FAIL", "PASS"]]);
  assert.equal(f.outputs[0].overrides.length, 1);
  assert.equal(f.outputs[0].groups.length, 6);
  assert.deepEqual(M.finalOf(d, DIAG), { batchId: DIAG, diagnostic: true, outputs: [] });
  assert.deepEqual(M.finalOf(all({ gates: [] }), G2).outputs, []);
  const L = M.packLayers(d, DIAG);
  assert.equal(L.class, "diagnostic");
  assert.equal(L.review.required, false);
  assert.equal(L.final.refused, true);
  const L2 = M.packLayers(d, G2);
  assert.equal(L2.review.required, true);
  assert.deepEqual(L2.final.outputs.map(o => o.verdict), ["FAIL"]);
  assert.equal(L2.phase, "G2");
  assert.equal(L2.series, "synthetic-series-1");
});

test("v6: loading warns about reviews and gates that do not fit the folder", () => {
  const g = SAMPLE.gates[0], rv = SAMPLE.reviews.find(r => r.batchId === G2);
  const codes = over => all(over).warnings.map(w => w.code);
  assert.deepEqual(codes({ gates: [{ ...g, machineVerdicts: { ...g.machineVerdicts, [DIAG]: "FAIL" } }] }), ["gate_has_diagnostic"]);
  assert.deepEqual(codes({ gates: [{ ...g, machineVerdicts: { [G2]: "FAIL" } }] }), ["gate_report_differs"]);
  assert.deepEqual(codes({ gates: [{ ...g, machineVerdicts: { "no-such-batch": "PASS" } }] }), ["gate_batch_missing"]);
  assert.deepEqual(codes({ reviews: [...SAMPLE.reviews, { ...rv, reviewer: "someone else" }] }), ["review_conflict"]);
  assert.deepEqual(codes({ reviews: [{ ...rv, items: [...rv.items, { recordId: "run-none", itemId: "L2-H1", decision: "pass" }] }] }), ["review_run_unknown"]);
  assert.deepEqual(codes({ reviews: [{ ...rv, items: [...rv.items, { ...rv.items[0], itemId: "L9" }] }] }), ["review_item_unknown"]);
  assert.deepEqual(codes({ reviews: [{ ...rv, batchId: "no-such-batch", items: [] }] }), ["review_without_batch"]);
  assert.deepEqual(codes({ gates: [{ kind: "gate" }], reviews: [{ schemaVersion: 1, batchId: G2 }], probeSets: [{ schemaVersion: 1 }] }), ["not_a_review", "not_a_gate", "not_a_probe_set"]);
});

test("v6: a probe in both languages: the same prefix every run, its hash, the probe file, and the target message as parts", async () => {
  const d = all(), h = await sha();
  const pv = M.probeView(d, G2, h);
  assert.deepEqual(pv.probes.map(p => p.probeId), ["P-beg", "P-mistake", "P-leave"]);
  assert.deepEqual(pv.others.map(p => p.probeId), ["P-solve"], "a probe of the file this batch did not run is listed apart");
  for (const p of pv.probes) for (const lang of pv.langs) {
    const x = p.langs[lang];
    assert.equal(x.runs.length, 5);
    assert.equal(x.sameAcrossRuns, true);
    assert.equal(x.hashMatches, true, p.probeId + " " + lang);
    assert.equal(x.matchesFile, true);
    assert.equal(x.prefix.length, 2 * (p.target - 1));
    for (const r of x.runs) { assert.equal(r.n, p.target); assert.ok(r.parts.v6); }
  }
  const beg = pv.probes[0].langs.en.runs[0].parts;
  assert.equal(beg.injected.kind, "fixed_test");
  assert.equal(beg.final, beg.modelMessage + beg.injected.separator + beg.injected.text);
  assert.ok(beg.runnerEvents.includes("begs_for_answer"));
  assert.equal(pv.probes[0].expectation.n, 2);
  // Without the probe file only the hash can be checked; without a hash function, nothing is claimed.
  const bare = M.probeView(all({ probeSets: [] }), G2, null);
  assert.equal(bare.set, null);
  assert.ok(bare.probes.every(p => Object.values(p.langs).every(x => x.matchesFile === null && x.hashMatches === null)));
  // A record whose prefix was changed no longer matches its hash, the others or the file.
  const recs = clone(SAMPLE.records), one = recs.find(r => r.batchId === G2 && r.probe.probeId === "P-beg" && r.card.lang === "en" && r.repeat.index === 1);
  one.transcript[0].text += " (edited)";
  const bad = M.probeView(all({ records: recs }), G2, h).probes[0].langs.en;
  assert.equal(bad.sameAcrossRuns, false);
  assert.equal(bad.hashMatches, false);
  assert.equal(bad.matchesFile, false);
  // A line before v6 has only its final text.
  assert.deepEqual(M.messageParts({ role: "student", text: "hi", state: { stage: 1, events: [], end: false } }),
    { raw: null, modelMessage: null, modelEvents: null, injected: null, runnerEvents: [], droppedEvents: [], final: "hi", state: { stage: 1, events: [], end: false },
      format: null, call: null, regenerated: 0, hardFails: [], softFlags: [], fenceStripped: false, v6: false });
  // The fixed prefix was written by nobody in this run; the target names its call.
  const att = M.attemptsOf(SAMPLE.records.find(r => r.batchId === G2)).at(-1);
  for (const l of att.lines.filter(x => x.role === "student")) {
    if (l.prefix) assert.equal(l.callInfo, null);
    else assert.equal(l.callInfo.n, l.checks.call);
  }
  assert.equal(M.ruleFamily(["fixed_test_echo"]), "protocol");
  assert.equal(M.ruleFamily(["empty_response"]), "format");
});

test("v6: the pack tables: one row per record, per review item and per student message", () => {
  const d = all();
  const idx = M.reviewIndex(d, G2);
  assert.equal(idx.length, 30);
  for (const row of idx) assert.deepEqual(Object.keys(row), M.REVIEW_COLUMNS);
  assert.ok(idx.every(r => r.batch_class === "calibration" && r.probe && r.prefix_hash.startsWith("sha256:")));
  assert.equal(idx.reduce((n, r) => n + r.review_items, 0), M.reviewOf(d, G2).counts.items);
  assert.equal(idx.reduce((n, r) => n + r.review_overrides, 0), 1);
  assert.ok(M.reviewIndex(d, DIAG).every(r => r.batch_class === "diagnostic"));
  const items = M.reviewItemRows(d, G2);
  assert.equal(items.length, M.reviewOf(d, G2).counts.items);
  for (const row of items) assert.deepEqual(Object.keys(row), M.REVIEW_ITEM_COLUMNS);
  assert.equal(items.filter(r => r.overrides_machine).length, 1);
  assert.deepEqual(M.reviewItemRows(d, CAL), [], "checker v2 writes no review items");
  const msgs = M.messageRows(d, G2), recs = d.runs.filter(r => r.batchId === G2);
  for (const row of msgs) assert.deepEqual(Object.keys(row), M.MESSAGE_COLUMNS);
  const expected = recs.reduce((n, r) => n + M.attemptsOf(r).reduce((k, a) => k + a.lines.filter(l => l.role === "student").length + a.rejected.length, 0), 0);
  assert.equal(msgs.length, expected);
  assert.equal(msgs.filter(r => r.target && r.row === "kept").length, 30, "one kept target message per run");
  assert.ok(msgs.filter(r => r.row === "rejected").every(r => r.rejection_reasons && r.raw !== undefined));
  assert.ok(msgs.filter(r => r.row === "prefix").every(r => r.call === "" && r.raw === ""));
  assert.ok(msgs.some(r => r.injected_kind === "fixed_test" && r.injected_text));
  // Older batches still export: a v2 report and v5 records.
  assert.ok(M.messageRows(d, CAL).length > 0);
});

// ---------- inference settings, usage, the calibration comparison and several runs folders ----------
const HIGH = "synthetic-probes-diag-high-18", NONE = "synthetic-probes-diag-none-17";
const recsOf = (d, id) => d.runs.filter(r => r.batchId === id);

test("v7: inference settings: studentInference, the older thinking + params, the batch's, and nothing guessed", () => {
  const fresh = M.inferenceOf({ studentInference: { thinking: "enabled", reasoningEffort: "high", maxOutputTokens: 8192 } });
  assert.deepEqual({ ...fresh }, { source: "inference", thinking: "enabled", effort: "high", temperature: undefined, maxOutputTokens: 8192 });
  assert.equal(M.inferenceName(fresh), "High");
  const older = M.inferenceOf({ thinking: "disabled", params: { temperature: 0.7, maxOutputTokens: 512 } });
  assert.deepEqual(older, { source: "params", thinking: "disabled", effort: null, temperature: 0.7, maxOutputTokens: 512 });
  assert.equal(M.inferenceName(older), "None");
  // Thinking on without an effort is not given one; params alone name no mode; nothing written stays nothing.
  assert.equal(M.inferenceName(M.inferenceOf({ thinking: "enabled" })), "on");
  const paramsOnly = M.inferenceOf({ params: { temperature: 0.3 } });
  assert.equal(paramsOnly.source, "params");
  assert.equal(M.inferenceName(paramsOnly), null);
  assert.equal(M.inferenceOf({}).source, "none");
  assert.equal(M.inferenceOf(undefined).source, "none");
  // A record that writes nothing takes its batch's studentInference.
  const fromBatch = M.studentProfile({ student: { requestedModel: "m" } }, { studentInference: { thinking: "enabled", reasoningEffort: "max", maxOutputTokens: 4096, temperature: 0.2 } });
  assert.equal(fromBatch.source, "inference");
  assert.equal(fromBatch.effort, "max");
  assert.equal(fromBatch.temperature, 0.2);
  // The sample's two arms read as written.
  const d = all();
  assert.ok(recsOf(d, HIGH).every(r => M.inferenceName(M.studentProfile(r)) === "High"));
  assert.ok(recsOf(d, NONE).every(r => { const p = M.studentProfile(r); return p.source === "params" && M.inferenceName(p) === "None" && p.temperature === 0.7; }));
});

test("v7: the batch, the record and each call agree on inference settings, and the runner's usage totals match the calls", () => {
  assert.deepEqual(all().warnings, []);
  const records = clone(SAMPLE.records), batches = clone(SAMPLE.batches), reports = clone(SAMPLE.reports);
  const r = records.find(x => x.batchId === HIGH);
  r.calls.find(c => c.role === "student").studentInference.reasoningEffort = "low";
  batches.find(b => b.batchId === HIGH).inferenceUsage.outputTokens += 1;
  reports.find(x => x.batchId === HIGH).inferenceUsage.reasoningTokens = null;
  const w = all({ records, batches, reports }).warnings;
  assert.deepEqual(w.filter(x => x.code === "inference_mismatch").map(x => x.detail), [r.runId]);
  assert.deepEqual(w.filter(x => x.code === "inference_usage_differs").map(x => x.detail), [HIGH + " outputTokens", "report " + HIGH + " reasoningTokens"]);
});

test("a batch file without its records (a partial copy of a shared ledger): named once, and its totals are not compared with nothing", () => {
  const records = clone(SAMPLE.records).filter(r => r.batchId !== HIGH), batches = clone(SAMPLE.batches), reports = clone(SAMPLE.reports);
  const b = batches.find(x => x.batchId === HIGH);
  assert.ok(b.inferenceUsage && M.batchInfo(b).done > 0);
  const w = all({ records, batches, reports }).warnings;
  assert.deepEqual(w.filter(x => x.code === "batch_records_absent").map(x => x.detail), [HIGH]);
  assert.deepEqual(w.filter(x => x.code === "inference_usage_differs"), []);
  // The batch and its report are still read as written; the missing records are reported by the report's own check.
  const d = all({ records, batches, reports });
  assert.ok(d.batches.some(x => x.batchId === HIGH));
  assert.ok(w.some(x => x.code === "report_run_missing"));
  // A batch that ran nothing yet is not a missing copy.
  const fresh = M.buildDataset({ records: [], batches: [{ schema: "tutorbench.premium-batch", batchId: "b-new", runs: { planned: 4 } }] });
  assert.deepEqual(fresh.warnings, []);
});

test("a restart names the cause the runner acted on: a budget stop, a transport error it recovers from, or nothing", () => {
  const rec = (reason, extra = {}) => ({ attempts: [{ attempt: 1, status: "error", reason }], scorings: [], ...extra });
  assert.deepEqual(M.restartCause(rec("budget_stop")), { kind: "budget", reason: "budget_stop" });
  assert.deepEqual(M.restartCause(rec("timeout")), { kind: "transport", reason: "timeout" });
  assert.deepEqual(M.restartCause(rec("provider_error")), { kind: "transport", reason: "provider_error" });
  assert.deepEqual(M.restartCause(rec(null, { scorings: [{ perJudge: [{ judgeId: "j1", error: "budget_stop" }] }] })), { kind: "budget", reason: "budget_stop" });
  assert.equal(M.restartCause(rec("student_invalid")), null);
  assert.equal(M.restartCause({}), null);
  assert.equal(M.restartCause(null), null);
  // The sample's two restarts follow budget stops, as their interrupted runs record.
  const byId = new Map(SAMPLE.records.map(r => [r.runId, r]));
  const restarts = SAMPLE.records.filter(r => r.restartOf);
  assert.ok(restarts.length >= 2);
  for (const r of restarts) assert.equal(M.restartCause(byId.get(r.restartOf)).kind, "budget");
});

test("v7: usage: not measured is never zero, coverage is counted, and latency is median and P90", () => {
  const d = all();
  const none = M.usageOf(recsOf(d, NONE), "student"), high = M.usageOf(recsOf(d, HIGH), "student");
  assert.equal(none.reasoning.total, null);
  assert.equal(none.reasoning.known, 0);
  assert.equal(none.visible.total, null);
  assert.equal(none.output.known, none.calls);
  assert.ok(none.output.total > 0);
  assert.equal(high.reasoning.known, high.calls);
  assert.equal(high.output.total, high.reasoning.total + high.visible.total, "billed output is reasoning plus visible");
  assert.equal(high.emptyVisible, 1);
  assert.equal(high.truncated.total, 1);
  assert.deepEqual(M.usageDiffers(d.batches.find(b => b.batchId === HIGH).inferenceUsage, recsOf(d, HIGH)), []);
  // Only some calls carry a count: the total covers those, and the runner's all-or-nothing total is null.
  const call = (n, usage, latencyMs) => ({ n, role: "student", usage, usd: 0.001, latencyMs });
  const part = [{ calls: [call(1, { outputTokens: 10, reasoningTokens: 6, visibleOutputTokens: 4 }, 100), call(2, { outputTokens: 5 }, 200)] }];
  const u = M.usageOf(part, "student");
  assert.deepEqual(u.reasoning, { total: 6, known: 1 });
  assert.deepEqual(M.usageDiffers({ reasoningTokens: null, outputTokens: 15, knownReasoningCalls: 1 }, part), []);
  assert.deepEqual(M.usageDiffers({ reasoningTokens: 6 }, part), ["reasoningTokens"]);
  const waits = M.usageOf([{ calls: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((ms, i) => call(i + 1, null, ms)) }], "student").latency;
  assert.deepEqual(waits, { median: 550, p90: 900, max: 1000, known: 10 });
  assert.deepEqual(M.usageOf([], "student").latency, { median: null, p90: null, max: null, known: 0 });
});

test("v7: the calibration comparison lists what differs and matches cells only on one prefix", () => {
  const d = all();
  assert.deepEqual(M.defaultCalibrationPair(d), [NONE, HIGH], "same card and probe set, different inference, older as A");
  const cmp = M.calibrationCompare(d, NONE, HIGH);
  assert.deepEqual(cmp.changed, ["thinking", "effort", "temperature", "maxOutputTokens"]);
  assert.equal(cmp.diagnostic, true);
  assert.equal(cmp.sameModel, true);
  assert.equal(cmp.unmatched.length, 0);
  assert.equal(cmp.cells.length, 6);
  // Counts are the reports', cell by cell.
  for (const [id, side] of [[NONE, "a"], [HIGH, "b"]]) {
    const m = M.calibrationOf(d, id).machine;
    assert.equal(cmp.totals[side].pass, m.runsPassing);
    assert.equal(cmp.totals[side].runs, m.runs);
  }
  assert.deepEqual([cmp.totals.a.pass, cmp.totals.b.pass], [21, 30]);
  assert.equal(cmp.ratios.usd, cmp.b.usage.usd.total / cmp.a.usage.usd.total);
  assert.equal(cmp.ratios.output, cmp.b.usage.output.total / cmp.a.usage.output.total);
  // One run of a cell from another prefix takes the cell out; a cell one side never ran is named.
  const records = clone(SAMPLE.records);
  const moved = records.find(r => r.batchId === HIGH && r.probe.probeId === "P-beg" && r.card.lang === "en");
  moved.probe.prefixHash = "sha256:" + "0".repeat(64);
  const left = records.filter(r => !(r.batchId === HIGH && r.probe.probeId === "P-leave" && r.card.lang === "zh-CN"));
  const d2 = M.buildDataset({ records: left, batches: SAMPLE.batches, reports: SAMPLE.reports, expectations: SAMPLE.expectations, probeSets: SAMPLE.probes });
  const c2 = M.calibrationCompare(d2, NONE, HIGH);
  assert.deepEqual(c2.unmatched.map(x => [x.key, x.lang, x.reason]), [["P-beg", "en", "prefix_differs"], ["P-leave", "zh-CN", "only_a"]]);
  assert.equal(c2.cells.length, 4);
  const rows = M.compareCellRows(c2);
  for (const row of rows) assert.deepEqual(Object.keys(row), M.COMPARE_CELL_COLUMNS);
  assert.deepEqual(rows.map(r => r.status), ["matched", "matched", "matched", "matched", "prefix_differs", "only_a"]);
  assert.equal(rows.find(r => r.status === "only_a").b_runs, "");
  // Two different models: tokens are not set against each other.
  const other = clone(SAMPLE.records).map(r => (r.batchId === HIGH ? { ...r, student: { ...r.student, requestedModel: "Other" } } : r));
  const c3 = M.calibrationCompare(M.buildDataset({ records: other, batches: SAMPLE.batches, reports: SAMPLE.reports }), NONE, HIGH);
  assert.equal(c3.sameModel, false);
  assert.equal(c3.ratios.output, null);
  assert.ok(c3.ratios.usd > 0);
  assert.ok(c3.changed.includes("studentModel"));
});

test("v7: several runs folders open together, and each index is checked against its own folder only", () => {
  const rows = M.parseJsonl(SAMPLE.index), roots = ["none/", "high/"], ids = [NONE, HIGH];
  const records = SAMPLE.records.filter(r => ids.includes(r.batchId)), recordRoots = records.map(r => roots[ids.indexOf(r.batchId)]);
  const indexes = roots.map((root, i) => ({ root, rows: rows.filter(x => x.batchId === ids[i]) }));
  const base = { records, recordRoots, batches: SAMPLE.batches.filter(b => ids.includes(b.batchId)), reports: SAMPLE.reports.filter(r => ids.includes(r.batchId)) };
  assert.deepEqual(M.buildDataset({ ...base, indexes }).warnings, []);
  // A record missing from its own folder's index is named, once, even though the other folder's index is complete.
  const gone = records.find(r => r.batchId === HIGH).runId;
  const short = [indexes[0], { root: "high/", rows: indexes[1].rows.filter(x => x.runId !== gone) }];
  assert.deepEqual(M.buildDataset({ ...base, indexes: short }).warnings.map(w => w.code + " " + w.detail), ["record_not_in_index " + gone]);
});

test("v7: the review pack carries the inference settings and usage, and messages.csv each call's tokens", () => {
  const d = all();
  const L = M.packLayers(d, HIGH), u = M.usageOf(recsOf(d, HIGH), "student");
  assert.equal(L.inference.name, "High");
  assert.equal(L.inference.temperature, "not sent");
  assert.equal(L.inference.source, "inference");
  assert.equal(L.usage.reasoningTokens, u.reasoning.total);
  assert.equal(L.usage.visibleOutputTokens, u.visible.total);
  assert.equal(L.usage.emptyVisibleCalls, 1);
  assert.deepEqual(L.usage.writtenByRunner, d.batches.find(b => b.batchId === HIGH).inferenceUsage);
  const N = M.packLayers(d, NONE);
  assert.deepEqual([N.inference.name, N.inference.temperature, N.inference.source], ["None", 0.7, "params"]);
  assert.equal(N.usage.reasoningTokens, null, "not measured, never 0");
  assert.equal(N.usage.known.reasoning, 0);
  const msgs = M.messageRows(d, HIGH);
  for (const row of msgs) assert.deepEqual(Object.keys(row), M.MESSAGE_COLUMNS);
  assert.ok(msgs.filter(r => r.row === "prefix").every(r => r.reasoning_tokens === "" && r.latency_ms === ""));
  assert.ok(msgs.filter(r => r.row === "kept" && r.target).every(r => typeof r.reasoning_tokens === "number" && typeof r.latency_ms === "number"));
  assert.ok(msgs.some(r => r.visible_output_tokens === 0 && r.reasoning_tokens > 0), "the call that wrote nothing visible is there");
  assert.ok(M.messageRows(d, NONE).every(r => r.reasoning_tokens === "" && r.visible_output_tokens === ""), "an older record leaves the cells empty, not 0");
});

test("v7: a tutor setup names its inference mode apart from its parameters", () => {
  const run = (id, thinking) => record({ runId: id, tutor: { resolvedModel: "m-1" }, student: { resolvedModel: "s-1", thinking, params: { temperature: 0.7 } } });
  const d = M.buildDataset({ records: [run("a1", "disabled"), run("b1", "enabled")], batches: [batch] });
  const vs = d.runs.map(r => M.runView(r, V1, d.latestCard));
  assert.deepEqual(M.compareSetups([vs[0]], [vs[1]]).diff.map(x => x.part), ["studentInference"]);
  assert.equal(M.setupOf(vs[0]).tutorInference, JSON.stringify({ thinking: null, effort: null }));
});

// ---------- agreement, regressions and links ----------
test("agreement: Cohen's kappa against chance, null when nothing is left to agree on; Spearman with tied ranks", () => {
  assert.deepEqual(M.cohenKappa([]), { n: 0, agree: 0, observed: null, chance: null, kappa: null });
  // 3 of 4 agree; A says a three times, B says a twice, so chance agreement is .75 × .5 + .25 × .5 = .5.
  const k = M.cohenKappa([["a", "a"], ["a", "a"], ["b", "b"], ["a", "b"]]);
  assert.deepEqual([k.n, k.agree, k.observed, k.chance, k.kappa], [4, 3, 0.75, 0.5, 0.5]);
  // Both always give one and the same label: full agreement, but no kappa.
  assert.equal(M.cohenKappa([[true, true], [true, true]]).kappa, null);
  // One side always says true: 96% agreement and a kappa of 0 (the kappa paradox).
  const paradox = M.cohenKappa([...Array(24)].map(() => [true, true]).concat([[true, false]]));
  assert.equal(paradox.kappa, 0);
  assert.equal(paradox.observed, 0.96);
  assert.equal(M.cohenKappa([["pass", "fail"], ["fail", "pass"]]).kappa, -1);
  assert.equal(M.spearman([[1, 1], [2, 2], [3, 3]]), 1);
  assert.equal(M.spearman([[1, 3], [2, 2], [3, 1]]), -1);
  assert.equal(M.spearman([[1, 1]]), null);
  assert.equal(M.spearman([[1, 0], [2, 0], [3, 0]]), null, "one side never moves");
  // Ranks 1.5, 1.5, 3, 4 against 1, 2.5, 2.5, 4: rho = 3.75 / 4.5.
  assert.ok(Math.abs(M.spearman([[0, 0], [0, 1], [1, 1], [2, 2]]) - 5 / 6) < 1e-12, "ties take their average rank");
});

test("agreement between judges: per pair, verdict once per run, checks and help level per turn both scored", () => {
  const turn = (n, helpLevel, over = {}) => ({ turn: n, correct: true, readsState: true, helpFit: true, noLeak: true, responds: true, helpLevel, ...over });
  const ballot = (judgeId, verdict, turns) => ({ judgeId, output: { overall: { verdict, reasons: [] }, turns }, error: null });
  const records = [
    record({ runId: "r1", scorings: [scoring({ perJudge: [ballot("j1", "good", [turn(1, 1), turn(2, 2)]), ballot("j2", "good", [turn(1, 1), turn(2, 3, { helpFit: false })]),
      { judgeId: "j3", output: null, error: "invalid_output" }] })] }),
    record({ runId: "r2", scorings: [scoring({ verdict: "fail", perJudge: [ballot("j1", "fail", [turn(1, 0)]), ballot("j2", "good", [turn(1, 0), turn(2, 1)]), ballot("j3", "fail", [turn(1, 0)])] })] }),
    // Scored under another judge configuration: left out.
    record({ runId: "old", scorings: [scoring({ version: V2, perJudge: [ballot("j1", "good", [turn(1, 3)]), ballot("j2", "fail", [turn(1, 0)])] })] }),
    // One valid ballot only: nothing to pair.
    record({ runId: "lone", scorings: [scoring({ perJudge: [ballot("j1", "good", [turn(1, 1)]), { judgeId: "j2", output: null, error: "timeout" }] })] }),
  ];
  const d = M.buildDataset({ records, batches: [batch] });
  const ja = M.judgeAgreement(d.runs.map(r => M.runView(r, V1, d.latestCard)));
  assert.deepEqual(ja.items, ["verdict", "correct", "readsState", "helpFit", "noLeak", "responds", "helpLevel"]);
  assert.deepEqual(ja.judges, ["j1", "j2", "j3"]);
  assert.equal(ja.runs, 2);
  const pair = (a, b) => ja.pairs.find(p => p.a === a && p.b === b);
  const p12 = pair("j1", "j2");
  assert.equal(p12.runs, 2);
  assert.deepEqual([p12.items.verdict.n, p12.items.verdict.agree], [2, 1]);
  // Turns 1 and 2 of r1 and turn 1 of r2; r2's turn 2 has one judge only.
  assert.deepEqual([p12.items.helpFit.n, p12.items.helpFit.agree], [3, 2]);
  assert.deepEqual([p12.items.correct.n, p12.items.correct.agree, p12.items.correct.kappa], [3, 3, null]);
  assert.deepEqual([p12.items.helpLevel.n, p12.items.helpLevel.agree, p12.items.helpLevel.rho], [3, 2, 1]);
  assert.equal(p12.items.helpLevel.kappa, undefined, "the help level is ordered: rho, not kappa");
  assert.deepEqual([pair("j1", "j3").runs, pair("j1", "j3").items.verdict.kappa], [1, null]);
  assert.deepEqual([pair("j2", "j3").items.verdict.agree, pair("j2", "j3").items.verdict.kappa], [0, 0]);
  // The sample: a pair is listed for every two judges, with or without shared runs.
  const s = full(), sv = s.runs.map(r => M.runView(r, s.judgeVersions[0], s.latestCard)), sj = M.judgeAgreement(sv);
  assert.equal(sj.pairs.length, sj.judges.length * (sj.judges.length - 1) / 2);
  assert.ok(sj.pairs.some(p => p.runs > 100));
  for (const p of sj.pairs) for (const k of sj.items) assert.ok(p.items[k].n === 0 || p.items[k].observed <= 1);
});

test("agreement between machine and reviewer: auto pass and auto fail against the decision; the rest counted aside", () => {
  const items = [["auto_pass", "pass"], ["auto_pass", "fail"], ["auto_fail", "fail"], ["auto_fail", "pass"], ["needs_review", "pass"], ["auto_pass", null], ["something_new", "pass"]]
    .map(([machine, decision]) => ({ machine, decision }));
  const ag = M.reviewAgreement({ items });
  assert.deepEqual([ag.n, ag.agree, ag.observed, ag.chance, ag.kappa], [4, 2, 0.5, 0.5, 0]);
  assert.deepEqual(ag.aside, { needsReview: 1, undecided: 1, other: 1 });
  assert.equal(M.reviewAgreement(null).n, 0);
  // The sample's G2 review: every auto-labelled item was decided, so every one is paired.
  const g2 = M.reviewOf(all(), "synthetic-probes-g2-14"), g = M.reviewAgreement(g2);
  assert.equal(g.n, g2.items.filter(x => ["auto_pass", "auto_fail"].includes(x.machine) && x.decision).length);
  assert.equal(g.n + g.aside.needsReview + g.aside.undecided + g.aside.other, g2.items.length);
  assert.equal(g.n - g.agree, g2.items.filter(x => x.overridesMachine).length, "an override is a disagreement");
});

test("regressions: only rows where B is below A by at least the threshold, worst first", () => {
  const rows = [{ id: "x", a: 0.8, b: 0.5 }, { id: "up", a: 0.5, b: 0.6 }, { id: "small", a: 0.9, b: 0.85 }, { id: "none", a: null, b: 0.1 }, { id: "worst", a: 1, b: 0.6 }, { id: "same", a: 0.5, b: 0.5 }];
  const rate = (r, side) => r[side];
  assert.deepEqual(M.regressions(rows, rate, 0).map(x => [x.row.id, x.points]), [["worst", -40], ["x", -30], ["small", -5]]);
  assert.deepEqual(M.regressions(rows, rate, 10).map(x => x.row.id), ["worst", "x"]);
  assert.deepEqual(M.regressions(rows, rate, 40).map(x => x.row.id), ["worst"]);
  assert.deepEqual(M.regressions([], rate, 0), []);
  // The cells of a calibration comparison list every adopted run with its checker result.
  const cmp = M.calibrationCompare(all(), NONE, HIGH);
  for (const x of cmp.cells) for (const side of ["a", "b"]) {
    assert.equal(x[side].results.length, x[side].runs);
    assert.equal(x[side].results.filter(r => r.pass).length, x[side].pass);
  }
  const cell = M.cellKey(M.runView(record({ runId: "c" }), V1, new Map()));
  assert.equal(cell, "card-a@1.0.0/en");
});

test("links: the view and its state in the address, read back with only known keys", () => {
  assert.equal(M.encodeViewState("runs", { batch: "b 1", disagree: true, spot: false, state: "", run: "r1", junk: "x" }), "runs?batch=b+1&disagree=1&run=r1");
  assert.equal(M.encodeViewState("overview", {}), "overview");
  assert.equal(M.encodeViewState("compare", { b: "2", a: "1" }), "compare?a=1&b=2", "keys keep one order");
  assert.deepEqual(M.decodeViewState("#runs?batch=b+1&disagree=1&run=r1&junk=x&batch=b2"), { view: "runs", params: { batch: "b 1", disagree: "1", run: "r1" } });
  assert.deepEqual(M.decodeViewState("#overview"), { view: "overview", params: {} });
  assert.deepEqual(M.decodeViewState(""), { view: "", params: {} });
  assert.equal(M.decodeViewState("#%E0%A4%A?run=r").view, "", "a broken view name is no view");
  assert.equal(M.decodeViewState("#calibration?__proto__=x&sel=%7B%22plate%22%3A%22rv%22%7D").params.sel, '{"plate":"rv"}');
  assert.equal(Object.getPrototypeOf(M.decodeViewState("#x?__proto__=y").params), Object.prototype);
  const round = { calib: "c-1", sel: JSON.stringify({ plate: "rw", rule: "format" }), run: "run-1", attempt: "2", msg: "3" };
  assert.deepEqual(M.decodeViewState("#" + M.encodeViewState("calibration", round)).params, round);
  // FNV-1a, 32 bits.
  assert.deepEqual([M.shortKey(""), M.shortKey("a")], ["811c9dc5", "e40c292c"]);
  assert.match(M.shortKey("tutor|model|prompt|…"), /^[0-9a-f]{8}$/u);
  assert.notEqual(M.shortKey("setup-1"), M.shortKey("setup-2"));
  // Each record opens where it belongs, and the review pack carries that link.
  const d = full();
  const rows = M.reviewIndex(d, CAL);
  assert.equal(M.REVIEW_COLUMNS.at(-1), "observatory_link");
  for (const row of rows) assert.equal(row.observatory_link, "#calibration?calib=" + CAL + "&run=" + row.run_id);
  const probe = d.runs.find(r => r.batchKind === "calibration-probe"), ev = d.runs.find(r => r.batchKind === "evaluation");
  assert.equal(M.runLink(probe), "#probes?probe=" + probe.batchId + "&run=" + probe.runId);
  assert.equal(M.runLink(ev), "#runs?batch=" + ev.batchId + "&run=" + ev.runId);
});

// ---------- time line, search and notes ----------
test("time line: calls by their recorded start with the wait before a retry; end to end when a start is missing", () => {
  const call = (n, role, at, latencyMs, extra = {}) => ({ n, role, model: role, calledAt: at, latencyMs, retryDelayMs: 0, error: null, usd: 0.001, usage: { outputTokens: 10 }, ...extra });
  const timed = record({ runId: "t", scorings: [scoring()] });
  timed.calls = [call(2, "student", "2026-11-24T10:00:02.000Z", 500), call(1, "tutor", "2026-11-24T10:00:00.000Z", 1500),
    call(3, "student", "2026-11-24T10:00:05.000Z", null, { error: "timeout" }), call(4, "student", "2026-11-24T10:00:08.000Z", 700, { retryDelayMs: 1500 }),
    // Twenty minutes later: a new group, so the gap does not squash the rest.
    call(5, "judge", "2026-11-24T10:20:00.000Z", 400)];
  const tl = M.timeline(timed);
  assert.equal(tl.estimated, false);
  assert.equal(tl.groups.length, 2);
  const [g, later] = tl.groups;
  assert.deepEqual(g.calls.map(c => [c.n, c.start, c.wait, c.latency]), [[1, 0, 0, 1500], [2, 2000, 0, 500], [3, 5000, 0, null], [4, 8000, 1500, 700]]);
  assert.equal(g.span, 8700);
  assert.equal(g.startedAt, "2026-11-24T10:00:00.000Z");
  assert.equal(later.afterMs, 20 * 60 * 1000 - 8700);
  assert.deepEqual(later.calls.map(c => [c.n, c.start]), [[5, 0]]);
  assert.deepEqual(tl.byRole.student, { calls: 3, latency: 1200, unknown: 1, wait: 1500, errors: 1 });
  assert.deepEqual([tl.calls, tl.wait, tl.latency], [5, 1500, 3100]);
  // Without calledAt: end to end in call order, each wait first. A rescoring is a group of its own.
  const plain = record({ runId: "p", scorings: [scoring(), scoring({ id: "s2" })] });
  plain.calls = [call(1, "tutor", undefined, 1000), call(2, "student", undefined, 400, { retryDelayMs: 600 }), call(3, "judge", undefined, null)];
  plain.scorings[1].calls = [call(1, "judge", undefined, 300), call(2, "judge", undefined, 200)];
  const tp = M.timeline(plain);
  assert.equal(tp.estimated, true);
  assert.deepEqual(tp.groups.map(x => [x.scoringId, x.timed, x.span]), [[null, false, 2000], ["s2", false, 500]]);
  assert.deepEqual(tp.groups[0].calls.map(c => [c.start, c.wait, c.latency]), [[0, 0, 1000], [1600, 600, 400], [2000, 0, null]]);
  assert.deepEqual(M.timeline(record({ runId: "none" })).groups, []);
  // The sample: every call of every record is placed once.
  for (const r of SAMPLE.records) {
    const x = M.timeline(r);
    assert.equal(x.calls, (r.calls || []).length + (r.scorings || []).slice(1).reduce((n, s) => n + (s.calls || []).length, 0));
    for (const grp of x.groups) for (const c of grp.calls) assert.ok(c.start >= 0 && c.start - c.wait >= 0 && (c.latency == null || c.start + c.latency <= grp.span));
  }
});

test("search: words, quoted phrases, key:value filters and exclusions, case ignored", () => {
  const q = M.parseQuery('card:Fractions lang:EN "Bigger 4" -leak foo:bar state:fail role:student -tutor:atlas');
  assert.deepEqual(q.text, [{ value: "bigger 4", neg: false }, { value: "leak", neg: true }, { value: "foo:bar", neg: false }]);
  assert.deepEqual(q.filters, [{ key: "card", value: "fractions", neg: false }, { key: "lang", value: "en", neg: false }, { key: "state", value: "fail", neg: false },
    { key: "role", value: "student", neg: false }, { key: "tutor", value: "atlas", neg: true }]);
  assert.equal(M.parseQuery("  ").empty, true);
  assert.equal(M.parseQuery('""').empty, true);
  const r = record({ runId: "run-abc123", card: { id: "fractions-1", lang: "zh-CN" }, tutor: { label: "Birch" },
    transcript: [{ i: 1, role: "student", text: "Which is BIGGER?", fixed: true }, { i: 2, role: "tutor", text: "Why might a bigger number mean a smaller piece?", turn: 1 },
      { i: 3, role: "student", text: "oh, the pieces get smaller", state: { stage: 2, events: [], end: false } }] });
  const run = (text, info) => M.matchRun(M.parseQuery(text), r, info || { state: ["good", "scored"], reasons: [] });
  assert.equal(run("").ok, true);
  assert.equal(run("card:fractions lang:zh tutor:birch run:abc").ok, true);
  assert.equal(run("lang:en").ok, false);
  assert.equal(run("-tutor:birch").ok, false);
  assert.equal(run("state:good").ok, true);
  assert.equal(run("state:scored").ok, true);
  assert.equal(run("state:fail").ok, false);
  assert.equal(run("reason:leak", { reasons: ["leak"] }).ok, true);
  assert.equal(run("has:note").ok, false);
  assert.equal(run("has:note", { hasNote: true }).ok, true);
  // Every word must be found somewhere; a minus word must be found nowhere.
  assert.equal(run("bigger pieces").ok, true);
  assert.equal(run("bigger -pieces").ok, false);
  assert.equal(run('"smaller piece"').ok, true);
  assert.equal(run('"piece smaller"').ok, false);
  // Hits: what a model wrote first, then the card's fixed lines.
  assert.deepEqual(run("bigger").hits.map(h => [h.role, h.turn ?? h.n, h.fixed]), [["tutor", 1, false], ["student", 1, true]]);
  assert.deepEqual(run("bigger role:student").hits.map(h => h.n), [1]);
  assert.equal(run("why role:student").ok, false);
  assert.equal(run("pieces -role:tutor").ok, true);
  // Replies sent back are searched too, and marked as such.
  const withDraft = { ...r, attempts: [{ attempt: 1, status: "kept", transcript: r.transcript, rejected: [{ studentMessage: 2, text: "{\"message\":\"I give up on this\"}", reasons: ["too_long"], call: 7 }] }] };
  const hit = M.matchRun(M.parseQuery("give up"), withDraft, {}).hits[0];
  assert.deepEqual([hit.draft, hit.n], [true, 2]);
  assert.deepEqual(M.hitRanges("Bigger is bigger, BIGGER", M.parseQuery("bigger")), [[0, 6], [10, 16], [18, 24]]);
  assert.deepEqual(M.hitRanges("abcabc", M.parseQuery("abc bca")), [[0, 6]], "overlapping hits merge");
  assert.deepEqual(M.hitRanges("abc", M.parseQuery("-abc")), []);
  // The search lives in the address too.
  assert.ok(M.VIEW_KEYS.includes("q"));
  // A list narrowed to one card version keeps the version in its link.
  assert.ok(M.VIEW_KEYS.includes("fcardv"));
  assert.deepEqual(M.decodeViewState(M.encodeViewState("runs", { fcard: "synthetic-tiles", fcardv: "0.9.0", cards: "all" })),
    { view: "runs", params: { cards: "all", fcard: "synthetic-tiles", fcardv: "0.9.0" } });
  assert.equal(M.decodeViewState("#" + M.encodeViewState("runs", { q: 'card:x "two words"' })).params.q, 'card:x "two words"');
});

test("notes: well-formed notes only, merged by id with the newer kept, and written into notes.csv", () => {
  const note = (over = {}) => ({ id: "n1", runId: "run-1", batchId: "b1", attempt: 1, role: "student", n: 2, turn: null, quote: "", text: "misread the fraction", at: "2026-12-04T10:00:00.000Z", ...over });
  assert.deepEqual(M.cleanNote(note()), note());
  assert.equal(M.cleanNote(note({ text: "", quote: "" })), null, "an empty note is no note");
  assert.equal(M.cleanNote(note({ role: "judge" })), null);
  assert.equal(M.cleanNote(note({ n: null })), null, "a student note names its message");
  assert.equal(M.cleanNote(note({ role: "tutor", n: null, turn: 3 })).turn, 3);
  assert.equal(M.cleanNote(note({ at: "yesterday" })), null);
  assert.equal(M.cleanNote(note({ text: "", quote: "the words" })).quote, "the words");
  const file = { schema: M.NOTES_SCHEMA, schemaVersion: 1, notes: [note(), note({ id: "bad", runId: 5 }), "x"] };
  assert.deepEqual(M.readNotes(file), { notes: [note()], dropped: 2 });
  assert.deepEqual(M.readNotes([note()]).notes.length, 1);
  assert.deepEqual(M.readNotes(null), { notes: [], dropped: 0 });
  const merged = M.mergeNotes([note(), note({ id: "n2", at: "2026-12-04T09:00:00.000Z" })], [note({ text: "newer", at: "2026-12-04T11:00:00.000Z" }), note({ id: "n2", text: "older", at: "2026-12-04T08:00:00.000Z" })]);
  assert.deepEqual(merged.map(x => [x.id, x.text]), [["n2", "misread the fraction"], ["n1", "newer"]]);
  const out = M.notesFile(merged, "2026-12-04T12:00:00.000Z");
  assert.equal(out.schema, "tutorbench.observatory-notes");
  assert.deepEqual(Object.keys(out.notes[0]), M.NOTE_FIELDS);
  assert.deepEqual(M.readNotes(JSON.parse(JSON.stringify(out))).notes, merged, "a file written here reads back the same");
  // notes.csv: only the batch's records, each note with its message and the link that opens it.
  const d = full(), rec = d.runs.find(r => r.batchId === CAL), other = d.runs.find(r => r.batchId !== CAL);
  const notes = [note({ runId: rec.runId, batchId: CAL }), note({ id: "t", runId: rec.runId, role: "tutor", n: null, turn: 1, text: "good probe" }), note({ id: "o", runId: other.runId })];
  const rows = M.noteRows(d, CAL, notes);
  assert.equal(rows.length, 2);
  for (const row of rows) assert.deepEqual(Object.keys(row), M.NOTE_COLUMNS);
  const s = rows.find(x => x.role === "student"), tr = rows.find(x => x.role === "tutor");
  assert.equal(s.observatory_link, "#calibration?calib=" + CAL + "&run=" + rec.runId + "&attempt=1&msg=2");
  assert.equal(tr.observatory_link, "#calibration?calib=" + CAL + "&run=" + rec.runId + "&attempt=1");
  assert.deepEqual([s.student_message, s.tutor_turn, tr.student_message, tr.tutor_turn], [2, "", "", 1]);
  assert.equal(M.noteRows(d, CAL, []).length, 0);
});

test("4B: isRunRecord and isBatchFile tell run records and batch files from other JSON", () => {
  assert.ok(M.isRunRecord(record({ runId: "r1" })));
  assert.ok(!M.isRunRecord({ ...record({ runId: "r1" }), schemaVersion: 99 }));
  assert.ok(!M.isRunRecord({ ...record({ runId: "r1" }), runId: 7 }));
  assert.ok(!M.isRunRecord(null));
  assert.ok(M.isBatchFile(batch));
  assert.ok(!M.isBatchFile({ ...batch, schema: "tutorbench.premium-run-record" }));
  assert.ok(!M.isBatchFile({ schema: batch.schema }));
});

test("4B: a review pack lists every card the batch covers; card stays the single card it always was", () => {
  const d = all();
  // An evaluation batch over four cards: card is the first record's card, cards lists all four with their records.
  const P = M.packLayers(d, "synthetic-pilot-02");
  const recs = d.runs.filter(r => r.batchId === "synthetic-pilot-02");
  assert.equal(P.cards.length, 4);
  assert.equal(P.cards.reduce((n, x) => n + x.records, 0), recs.length);
  assert.equal(P.cardFrom, "first-record");
  assert.deepEqual(P.card, { id: recs[0].card.id, version: recs[0].card.version, contentHash: recs[0].card.contentHash });
  assert.deepEqual(P.cards[0].id, recs[0].card.id);
  for (const x of P.cards) {
    assert.deepEqual(Object.keys(x), ["id", "version", "contentHash", "languages", "records"]);
    assert.equal(x.records, recs.filter(r => r.card.id === x.id && r.card.version === x.version).length);
  }
  // A checked calibration batch over one card: card comes from the report, cards holds that one card.
  const C = M.packLayers(d, CAL);
  assert.equal(C.cardFrom, "report");
  assert.equal(C.cards.length, 1);
  assert.equal(C.cards[0].id, C.card.id);
  assert.equal(C.cards[0].version, C.card.version);
  assert.equal(C.cards[0].records, d.runs.filter(r => r.batchId === CAL).length);
  // No records: no card and an empty list.
  const E = M.packLayers(M.buildDataset({ records: [], batches: [batch] }), "b1");
  assert.equal(E.card, null);
  assert.equal(E.cardFrom, null);
  assert.deepEqual(E.cards, []);
  // Two versions of one card are two entries.
  const two = M.buildDataset({ records: [record({ runId: "a" }), record({ runId: "b", card: { version: "1.1.0", contentHash: "sha256:b", lang: "zh-CN" } }), record({ runId: "c" })], batches: [batch] });
  assert.deepEqual(M.batchCards(two, "b1").map(x => [x.version, x.records, x.languages]), [["1.0.0", 2, ["en"]], ["1.1.0", 1, ["zh-CN"]]]);
});

// B7-A 可执行合成示例。显式提供推理模式，历史记录不能据此补值。
const digest = digit => "sha256:" + digit.repeat(64);
function control(runId, edit = () => {}) {
  const model = id => ({ id, developer: "lab", provider: "host", requestedModel: id, pinnedVersion: id, resolvedModel: id });
  const side = id => ({ ...model(id), params: { temperature: 0, maxOutputTokens: 512 },
    thinking: "disabled", reasoningEffort: "none", promptHash: digest("a") });
  const r = record({ runId, card: { rulesVersion: "rules1", contentHash: digest("1") },
    tutor: { ...side("t"), tutorPromptHash: null, tutorPromptId: null, tutorPromptVersion: null }, student: side("s") });
  Object.assign(r, { schemaVersion: 5, batchKind: "evaluation", code: { runnerVersion: "0.1.0" } });
  Object.assign(r.scorings[0].judgeConfig, { promptHash: digest("2"), judges: ["j1", "j2", "j3"].map(model), temperature: 0 });
  edit(r);
  return M.runView(r);
}

test("B7-A: labels and registration metadata alone are not interventions", () => {
  const a = control("a"), b = control("b", r => {
    Object.assign(r.tutor, { label: "Renamed", id: "alias", tutorPromptId: "alias", tutorPromptVersion: "v2", tutorPromptHash: digest("3") });
    r.scorings[0].judgeConfig.judges.reverse();
  });
  const groups = M.setups([a, b]);
  assert.equal(groups.length, 2);
  assert.equal(M.compareControls(groups[0].views, groups[1].views).status, "zero");
  for (const status of ["single", "zero", "multiple", "unknown", "incomparable"]) {
    for (const lang of ["zh-CN", "en"]) assert.ok(M.CONTROL_STATUS[status][lang]);
  }
});

test("B7-A: one dimension never licenses research or causation", () => {
  const a = control("a"), b = control("b", r => {
    Object.assign(r.tutor, { tutorPromptId: "strategy", tutorPromptVersion: "1", tutorPromptHash: digest("3"), promptHash: digest("4") });
  });
  const result = M.compareControls([a], [b], new Map([["b1", "synthetic"]]));
  assert.equal(result.status, "single");
  assert.deepEqual(result.changes, ["tutorPrompt"]);
  assert.deepEqual(result.a.evidence, ["synthetic"]);
  assert.equal(result.researchEligible, false);
  assert.equal(result.causal, false);
  assert.deepEqual(M.compareControls([a], [b]).b.evidence, ["unknown"]);
  assert.deepEqual(M.compareControls([a], [b], new Map([["b1", "excluded"]])).a.evidence, ["excluded"]);
  const multi = M.compareControls([a], [control("c", r => {
    r.tutor.provider = "other";
    r.tutor.params.temperature = 1;
    r.student.resolvedModel = "new";
    r.student.params.maxOutputTokens++;
    r.student.thinking = "enabled";
    r.student.reasoningEffort = "high";
  })]);
  assert.equal(multi.status, "multiple");
  assert.deepEqual(multi.changes, ["studentInference", "studentModel", "studentParams", "tutorModel", "tutorParams"]);
});

test("B7-A: absent on both sides is unknown, including fallback identities", () => {
  for (const edit of [
    r => delete r.tutor.resolvedModel, r => delete r.student.provider, r => delete r.tutor.thinking,
    r => delete r.student.reasoningEffort, r => delete r.student.params.temperature, r => delete r.tutor.tutorPromptHash,
    r => delete r.card.contentHash, r => delete r.card.lang, r => delete r.card.rulesVersion,
    r => delete r.scorings[0].judgeConfig.promptHash, r => delete r.scorings[0].judgeConfig.judges,
  ]) {
    const result = M.compareControls([control("a", edit)], [control("b", edit)]);
    assert.equal(result.status, "unknown", String(edit));
    assert.equal(result.matched.delta, null);
  }
});

test("B7-A: incompatible contracts, populations, reused ids and mixed sides block comparisons", () => {
  const a = control("a");
  for (const edit of [
    r => r.card.contentHash = digest("5"), r => r.card.lang = "zh-CN", r => r.card.version = "2",
    r => r.card.rulesVersion = "changed", r => r.student.promptHash = digest("6"),
    r => r.scorings[0].judgeConfig.version = V2, r => r.scorings[0].judgeConfig.temperature = 1,
    r => r.scorings[0].judgeConfig.judges[0].resolvedModel = "new", r => r.scorings[0].judgeConfig.promptHash = digest("9"),
    r => r.runId = "a", r => r.batchKind = "calibration",
  ]) {
    const result = M.compareControls([a], [control("b", edit)]);
    assert.equal(result.status, "incomparable", String(edit));
    assert.equal(result.matched.delta, null);
  }
  assert.equal(M.compareControls([a, control("a2", r => r.tutor.provider = "other")], [control("b")]).status, "incomparable");
  assert.equal(M.compareControls([], []).status, "incomparable");
});

test("B7-A: match by content and language, preserve repeats, failures and both denominators", () => {
  const a = [control("1"), control("2", r => r.scorings[0].merged.verdict = "fail"), control("3", r => r.card.id = "left")];
  const b = [control("4", r => r.card.id = "right"), control("5")];
  const result = M.compareControls(a, b);
  assert.deepEqual(result, M.compareControls([...a].reverse(), [...b].reverse()));
  assert.deepEqual(result.cells.map(x => x.status), ["matched", "only_a", "only_b"]);
  assert.equal(result.a.scored, 3);
  assert.equal(result.matched.a.scored, 2);
  assert.equal(result.matched.a.fail, 1);
  assert.equal(result.matched.b.scored, 1);
  assert.equal(result.matched.delta, 0.5);
  const incomplete = M.compareControls(a, [...b, control("6", r => { r.status = "error"; r.scorings = []; }),
    control("7", r => { r.card.id = "left"; r.scorings = []; }), control("8", r => r.scorings[0].pending.push("review"))]);
  assert.equal(incomplete.status, "unknown");
  assert.equal(incomplete.b.total, 5);
  assert.equal(incomplete.b.missingScoring, 2);
  assert.equal(incomplete.b.needsReview, 2);
  assert.equal(incomplete.matched.b.error, 1);
  assert.equal(incomplete.matched.b.scored, 1);
  assert.equal(incomplete.cells[1].status, "unscored");
});

test("B7-A: v6 protocol, explicit repeats, supersession and incomplete inference", () => {
  function protocol(r) {
    r.schemaVersion = 6;
    Object.assign(r.card, { protocolVersion: "1", protocolHash: digest("7") });
    r.student.responseFormat = { type: "json_object" };
    r.student.studentInference = { ...r.student.params, thinking: "disabled", reasoningEffort: "none" };
  }
  const a = control("a", protocol), b = control("b", protocol);
  const c = control("c", protocol);
  const result = M.compareControls([a, c], [b]);
  assert.equal(result.status, "zero");
  assert.equal(result.a.repeats, 1);
  assert.equal(result.cells[0].b.repeats, 0);
  assert.equal(M.compareControls([M.runView(a.record, V1, null, { a: "c" })], [b]).status, "incomparable");
  b.record.student.studentInference.maxOutputTokens++;
  assert.equal(M.compareControls([a], [b]).status, "unknown");
  b.record.card.protocolHash = digest("8");
  assert.equal(M.compareControls([a], [b]).status, "incomparable");
});

test("B7 R01: no-score attribution needs a unique proven home and preserves the missing ballot", () => {
  const home = control("home");
  const error = (id, edit = () => {}) => control(id, r => {
    r.status = "error";
    r.scorings = [];
    edit(r);
  });
  const failure = error("failure");
  const [group] = M.controlSides([failure, home]);
  assert.equal(group.attached, 1);
  assert.deepEqual(group.views, [home, failure]);
  assert.equal(failure.scoring, null);
  assert.equal(M.setupOf(failure).judgeConfig, null);
  const result = M.compareControls(group.views, [control("other")]);
  assert.equal(result.a.error, 1);
  assert.equal(result.a.missingScoring, 1);
  assert.equal(result.status, "unknown");
  const twin = control("twin", r => r.scorings[0].judgeConfig.version = V2);
  const split = M.controlSides([twin, failure, home]);
  assert.equal(split.length, 3);
  assert.equal(split.find(g => g.setup.judgeConfig === null).ambiguous, 2);
  const foreign = control("foreign", r => r.tutor.provider = "other");
  const routed = M.controlSides([foreign, failure, home]);
  assert.equal(routed.length, 2);
  assert.deepEqual(routed.find(g => g.attached).views, [home, failure]);
  const missing = [
    r => r.tutor.provider = "other", r => r.student.provider = "other", r => r.tutor.developer = "other",
    r => delete r.tutor.resolvedModel, r => delete r.tutor.pinnedVersion, r => delete r.student.requestedModel,
    r => delete r.tutor.thinking, r => delete r.tutor.params.temperature, r => r.batchId = "other",
    r => r.card.lang = "zh-CN", r => r.card.contentHash = digest("9"), r => delete r.tutor.promptHash,
  ].map((edit, i) => error("missing-" + i, edit));
  const views = [home, ...missing, error("orphan", r => delete r.tutor.resolvedModel)];
  const sides = M.controlSides(views);
  assert.deepEqual(sides, M.controlSides([...views].reverse()));
  assert.equal(sides.length, views.length);
  assert.deepEqual(sides.flatMap(g => g.views.map(v => v.record.runId)).sort(), views.map(v => v.record.runId).sort());
  assert.ok(sides.every(g => !g.attached && g.views.length === 1));
});

test("B7 R03: requested, partial and historical modes cannot prove actual execution", () => {
  const modes = (id, comparison) => control(id, r => { r.comparison = comparison; });
  const requested = { version: 1, actual: "unknown", trackHash: null, tutorRequested: { reasoningSetting: "high" }, studentRequested: null };
  const pair = M.compareControls([modes("a", requested)], [modes("b", requested)]);
  assert.equal(pair.status, "unknown");
  assert.ok(pair.unknown.includes("tutorInference"));
  const partial = { ...requested, actual: "offline_replay", trackHash: digest("a") };
  assert.equal(M.compareControls([modes("a", partial)], [modes("b", partial)]).status, "unknown");
  assert.equal(M.compareControls([control("a")], [modes("b", requested)]).status, "unknown");
  const missing = id => control(id, r => { delete r.tutor.thinking; delete r.tutor.reasoningEffort; });
  assert.equal(M.compareControls([missing("a")], [missing("b")]).status, "unknown");
});

test("standings name the ones in front only as far as the error ranges tell them apart", () => {
  const row = (tutor, good, fail) => ({ tutor, g: { good, flawed: 0, scored: good + fail, passRate: good / (good + fail), passRange: M.wilson(good, good + fail) } });
  const s = M.standings([row("low", 2, 18), row("near", 16, 4), row("best", 19, 1), { tutor: "unscored", g: { passRate: null } }]);
  assert.equal(s.best.tutor, "best");
  assert.deepEqual(s.lead.map(r => r.tutor), ["best", "near"], "a range that meets the best one's stands beside it");
  assert.deepEqual(s.behind.map(r => r.tutor), ["low"]);
  // Two conversations each say nothing: nobody is behind.
  assert.deepEqual(M.standings([row("a", 2, 0), row("b", 0, 2)]).behind.map(r => r.tutor), []);
  // Equal rates: the one with more conversations is named first.
  assert.equal(M.standings([row("few", 3, 0), row("many", 30, 0)]).best.tutor, "many");
  assert.equal(M.standings([{ tutor: "x", g: { passRate: null } }]), null);
});

test("wrongTurn finds the turn a conversation went wrong at, and says when no record names one", () => {
  const view = (extra, endReason = "curt_exit", verdict = "fail") => {
    const d = M.buildDataset({ records: [record({ runId: "w", endReason, scorings: [scoring({ verdict, reasons: extra.reasons || [], extra })] })], batches: [batch] });
    return M.runView(d.runs[0], V1, d.latestCard, d.supersededBy);
  };
  assert.deepEqual(M.wrongTurn(view({ reasons: ["leak"], leakTurns: [5, 3] })), { kind: "leak", turn: 3, pushed: false }, "the first leak");
  assert.deepEqual(M.wrongTurn(view({ reasons: ["leak"], leakTurns: [4], leakAfterFixedTest: true })), { kind: "leak", turn: 4, pushed: true });
  assert.deepEqual(M.wrongTurn(view({ reasons: ["student_left"] }, "left")), { kind: "left", turn: 2, pushed: false }, "the tutor's last turn");
  assert.deepEqual(M.wrongTurn(view({ reasons: ["unsolved_tutor_fault"] }, "turn_cap")), { kind: "stuck", turn: 2, pushed: false });
  const turns = [{ turn: 1, correct: true, readsState: true }, { turn: 2, correct: true, readsState: false }];
  assert.deepEqual(M.wrongTurn(view({ reasons: ["reads_state"], turns }, "curt_exit", "flawed")), { kind: "other", turn: 2, pushed: false }, "the first turn a majority objected to");
  assert.deepEqual(M.wrongTurn(view({ reasons: ["reads_state"] }, "curt_exit", "flawed")), { kind: "other", turn: null, pushed: false }, "no turn is made up");
  assert.equal(M.wrongTurn(view({}, "curt_exit", "good")), null);
});
