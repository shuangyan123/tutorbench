// Tests for the comparison of two setups (compare.js, OBS-002 B7-B): the verdict form read strictly, how the page reads
// each state (one change's difference only for a single_variable verdict, none at all for incomparable, descriptive
// otherwise and without a verdict), one side as the Core would name it, what each side covers and what did not match,
// runs paired by repeat and two conversations lined up message by message. Records are the synthetic sample's.
/* global structuredClone */
import assert from "node:assert/strict";
import test from "node:test";

await import("./model.js");
await import("./compare.js");
await import("./sample/sample-data.js");
const M = globalThis.PremiumDashboardModel;
const C = globalThis.ObservatoryCompare;
const S = globalThis.PREMIUM_SAMPLE;
const d = M.buildDataset({ records: S.records, batches: S.batches, reports: S.reports || [] });
const views = d.runs.map(r => M.runView(r, null, d.latestCard, d.supersededBy)).filter(v => !v.calibration);
const setups = M.setups(views).filter(g => g.views.some(v => v.state === "scored"));
const setup = (batches, tutor) => setups.find(g => g.batches.join() === batches && g.setup.tutor === tutor);
const PROMPT_A = setup("synthetic-prompt-08", "Atlas · coach (synthetic)"), PROMPT_B = setup("synthetic-prompt-09", "Atlas · coach (synthetic)");
const BIRCH_A = setups.find(g => g.setup.tutorModel === "birch-2026-09"), BIRCH_B = setups.find(g => g.setup.tutorModel === "birch-2026-10");

const verdict = over => ({
  status: "single_variable", code: "verified",
  factors: [{ id: "tutorModel", state: "same", a: "atlas-2026-11", b: "atlas-2026-11" }, { id: "tutorPrompt", state: "differs", a: "synthetic-coach 1.0.0", b: "synthetic-coach 1.1.0" }],
  varied: ["tutorPrompt"], matching: { common: 6, onlyA: 0, onlyB: 0 }, ...over,
});

test("the sample holds the demonstration pair and a model change", () => {
  assert.ok(PROMPT_A && PROMPT_B && BIRCH_A && BIRCH_B);
  assert.deepEqual(M.compareSetups(PROMPT_A.views, PROMPT_B.views).diff.map(x => x.part), ["tutorPrompt"]);
});

test("a verdict is read strictly: four states, these keys only, varied exactly the factors that differ", () => {
  const ok = C.checkVerdict(verdict());
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value.varied, ["tutorPrompt"]);
  // A fresh copy: changing the input afterwards changes nothing held.
  const input = verdict(), held = C.checkVerdict(input).value;
  input.factors[1].b = "changed";
  assert.equal(held.factors[1].b, "synthetic-coach 1.1.0");
  for (const status of ["multi_variable", "unknown", "incomparable"]) assert.equal(C.checkVerdict(verdict({ status, code: "x", factors: [], varied: [], matching: null })).ok, status !== "multi_variable", status);
  const multi = verdict({ status: "multi_variable", factors: [...verdict().factors, { id: "judgeConfig", state: "differs", a: "v1", b: "v2" }], varied: ["tutorPrompt", "judgeConfig"] });
  assert.equal(C.checkVerdict(multi).ok, true);
  const bad = [
    [null, "shape"], [[], "shape"], [verdict({ extra: 1 }), "keys"], [(() => { const v = verdict(); delete v.matching; return v; })(), "keys"],
    [verdict({ status: "single" }), "status"], [verdict({ status: "SINGLE_VARIABLE" }), "status"],
    [verdict({ code: "Verified" }), "code"], [verdict({ code: "" }), "code"], [verdict({ code: 1 }), "code"],
    [verdict({ factors: {} }), "factors"],
    [verdict({ factors: [{ id: "tutorPrompt", state: "differs", a: "x" }], varied: ["tutorPrompt"] }), "factor"],
    [verdict({ factors: [{ id: "tutorPrompt", state: "differs", a: "x", b: "y", note: "z" }], varied: ["tutorPrompt"] }), "factor"],
    [verdict({ factors: [{ id: "1x", state: "differs", a: "x", b: "y" }], varied: ["1x"] }), "factor-id"],
    [verdict({ factors: [{ id: "p", state: "differs", a: "x", b: "y" }, { id: "p", state: "same", a: "x", b: "x" }], varied: ["p"] }), "factor-id"],
    [verdict({ factors: [{ id: "p", state: "changed", a: "x", b: "y" }], varied: [] }), "factor-value"],
    [verdict({ factors: [{ id: "p", state: "differs", a: "line\nbreak", b: "y" }], varied: ["p"] }), "factor-value"],
    [verdict({ factors: [{ id: "p", state: "differs", a: "", b: "y" }], varied: ["p"] }), "factor-value"],
    [verdict({ factors: [{ id: "p", state: "differs", a: 3, b: "y" }], varied: ["p"] }), "factor-value"],
    [verdict({ factors: [{ id: "p", state: "differs", a: "x".repeat(201), b: "y" }], varied: ["p"] }), "factor-value"],
    [verdict({ varied: [] }), "varied"], [verdict({ varied: ["tutorModel"] }), "varied"], [verdict({ varied: "tutorPrompt" }), "varied"],
    // single_variable needs exactly one difference and nothing left unknown; multi_variable two or more.
    [verdict({ factors: [{ id: "a", state: "same", a: "x", b: "x" }], varied: [] }), "single"],
    [verdict({ factors: [...verdict().factors, { id: "rules", state: "unknown", a: null, b: null }] }), "single"],
    [verdict({ status: "multi_variable" }), "multi"],
    [verdict({ matching: { common: 6, onlyA: 0 } }), "matching"], [verdict({ matching: { common: -1, onlyA: 0, onlyB: 0 } }), "matching"],
    [verdict({ matching: { common: 1.5, onlyA: 0, onlyB: 0 } }), "matching"], [verdict({ matching: { common: "6", onlyA: 0, onlyB: 0 } }), "matching"],
  ];
  for (const [v, rule] of bad) assert.deepEqual(C.checkVerdict(v), { ok: false, rule }, JSON.stringify(v));
});

test("only a held single_variable verdict reads as one change's difference; incomparable gives none", () => {
  assert.equal(C.reading(null), "descriptive");
  for (const why of C.NONE) assert.equal(C.reading({ kind: "none", why }), "descriptive", why);
  const held = status => ({ kind: "verdict", value: { ...verdict(), status } });
  assert.equal(C.reading(held("single_variable")), "effect");
  assert.equal(C.reading(held("multi_variable")), "descriptive");
  assert.equal(C.reading(held("unknown")), "descriptive");
  assert.equal(C.reading(held("incomparable")), "none");
  // A page's own count of differences is never a verdict.
  assert.equal(C.reading({ kind: "none", why: "no-contract", changes: 1 }), "descriptive");
  assert.equal(C.reading({ kind: "verdict", value: null }), "descriptive");
});

test("a side is one tutor in one batch, else it says why", () => {
  assert.deepEqual(C.sideArm(PROMPT_A.views), { ok: true, batchId: "synthetic-prompt-08", tutorId: PROMPT_A.views[0].record.tutor.id });
  const many = setups.find(g => g.batches.length > 1);
  assert.deepEqual(C.sideArm(many.views), { ok: false, why: "batches", n: many.batches.length });
  const twoTutors = [...PROMPT_A.views, ...views.filter(v => v.record.batchId === "synthetic-prompt-08" && v.record.tutor.id !== PROMPT_A.views[0].record.tutor.id)];
  assert.equal(C.sideArm(twoTutors).why, "tutors");
  const noId = PROMPT_A.views.map(v => ({ ...v, record: { ...v.record, tutor: { ...v.record.tutor, id: "" } } }));
  assert.equal(C.sideArm(noId).why, "tutors");
  assert.deepEqual(C.sideArm([]), { ok: false, why: "empty", n: 0 });
});

test("coverage: the base both sides scored, and each side's cells outside it", () => {
  const c = C.coverage(BIRCH_A.views, BIRCH_B.views);
  const cmp = M.compareSetups(BIRCH_A.views, BIRCH_B.views);
  assert.equal(c.common.length, cmp.cells);
  assert.deepEqual(c.baseA, cmp.a);
  assert.deepEqual(c.baseB, cmp.b);
  assert.deepEqual(c.allA, M.summarize(BIRCH_A.views));
  assert.equal(c.onlyA.length, 0);
  assert.ok(c.onlyB.length > 0);
  for (const x of c.onlyB) {
    assert.ok(!c.common.includes(x.cell));
    assert.equal(x.otherRan, false);
    assert.ok(x.views.every(v => M.cellKey(v) === x.cell));
  }
  // Every run of each side is either in the base or in its own unmatched list, never both, never lost.
  const inBase = v => c.common.includes(M.cellKey(v));
  assert.equal(BIRCH_B.views.filter(inBase).length + c.onlyB.reduce((n, x) => n + x.views.length, 0), BIRCH_B.views.length);
  // A cell the other side ran with nothing scored is not matched, and says the other side ran it.
  const unscored = BIRCH_A.views.map(v => (M.cellKey(v) === c.common[0] ? { ...v, state: "needs_review" } : v));
  const c2 = C.coverage(unscored, BIRCH_B.views);
  const hit = c2.onlyB.find(x => x.cell === c.common[0]);
  assert.ok(hit && hit.otherRan);
  assert.ok(c2.onlyA.some(x => x.cell === c.common[0] && x.otherRan));
});

test("runs pair by repeat; a restarted run stands aside for its successor", () => {
  const cell = M.cellKey(PROMPT_A.views[0]);
  const a = PROMPT_A.views.filter(v => M.cellKey(v) === cell), b = PROMPT_B.views.filter(v => M.cellKey(v) === cell);
  const rows = C.repeatPairs(a, b);
  assert.deepEqual(rows.map(r => r.index), [1, 2]);
  for (const r of rows) { assert.equal(r.a.record.repeat.index, r.index); assert.equal(r.b.record.repeat.index, r.index); }
  // One side without repeat 2: that place is null.
  assert.equal(C.repeatPairs(a, b.filter(v => v.record.repeat.index === 1))[1].b, null);
  // A superseded run and its successor with the same repeat: the successor pairs, in either order.
  const old = { ...a[0], state: "superseded", record: { ...a[0].record, runId: "old", createdAt: "2026-01-01T00:00:00Z" } };
  const now = { ...a[0], state: "scored", record: { ...a[0].record, runId: "new", createdAt: "2025-01-01T00:00:00Z" } };
  assert.equal(C.repeatPairs([old, now], [])[0].a.record.runId, "new");
  assert.equal(C.repeatPairs([now, old], [])[0].a.record.runId, "new");
  assert.equal(C.repeatPairs([old], [])[0].a.record.runId, "old");
  // A run without a repeat index is left out rather than guessed into a pair.
  assert.deepEqual(C.repeatPairs([{ ...a[0], record: { ...a[0].record, repeat: {} } }], []), []);
});

test("two conversations line up message by message; a fixed prefix is left out", () => {
  const s = (n, text) => ({ role: "student", n, text }), tt = (turn, text) => ({ role: "tutor", turn, text });
  const rows = C.laneRows([s(1, "a1"), tt(1, "A1"), s(2, "a2"), tt(2, "A2"), s(3, "a3")], [s(1, "b1"), tt(1, "B1"), s(2, "b2")]);
  assert.deepEqual(rows.map(r => r.key), ["s1", "t1", "s2", "t2", "s3"]);
  assert.deepEqual(rows.map(r => [r.a && r.a.text, r.b && r.b.text]), [["a1", "b1"], ["A1", "B1"], ["a2", "b2"], ["A2", null], ["a3", null]]);
  // The longer side may be B; the order is the conversation's, whichever side has the line.
  assert.deepEqual(C.laneRows([s(1, "a1")], [s(1, "b1"), tt(1, "B1")]).map(r => r.key), ["s1", "t1"]);
  // A probe's fixed prefix never takes a place; lines without a number are left out, never guessed.
  assert.deepEqual(C.laneRows([{ ...tt(1, "P"), prefix: true }, s(1, "a1")], [s(1, "b1"), { role: "tutor", text: "?" }, { role: "system", n: 1 }]).map(r => r.key), ["s1"]);
  // The sample's transcripts, as attemptsOf gives them.
  const lines = g => M.attemptsOf(g.views[0].record).at(-1).lines;
  const real = C.laneRows(lines(BIRCH_A), lines(BIRCH_B));
  assert.ok(real.length >= Math.max(lines(BIRCH_A).length, lines(BIRCH_B).length) - 1);
  assert.ok(real.every(r => r.a || r.b));
  assert.equal(structuredClone(real[0]).key, "s1");
});
