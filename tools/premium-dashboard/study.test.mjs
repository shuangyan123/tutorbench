// Tests for the page's side of study records, calibration dependencies and pre-run checks (study.js, OBS-002 B8-B).
// Before Codex's B8-A contract is wired these cover the page's own rules only: batches grouped by Core's scoring-protocol
// key and never put together otherwise, a calibration row that moves from "not established" only on Core's answer, and
// pre-run checks that hold a confirmation only on Core's block. No relation is ever inferred here.
import assert from "node:assert/strict";
import test from "node:test";

await import("./study.js");
const SY = globalThis.ObservatoryStudy;

test("B8 frame: the contract is not wired yet, so the page asks nothing", () => {
  assert.equal(SY.WIRED, false);
  assert.ok(SY.STATES.includes("unwired") && SY.STATES.includes("offline"));
});

test("a record's batches by Core's scoring-protocol key: the same key together, any other key or none apart", () => {
  const b = (batchId, key, label) => ({ batchId, protocol: key === undefined ? undefined : { key, label } });
  const groups = SY.groupByProtocol([
    b("a1", "p2", "panel-v2"), b("x1", "p1", "panel-v1"), b("a2", "p2", "panel-v2"), b("n1"), b("n2", ""), b("n3", null),
    b("q1", "p2|rules-1"), b("q2", "{\"k\":\"p2\"}"), b("n4", 7), b("a3", "p2", "another label"),
  ]);
  assert.deepEqual(groups.map(g => [g.key, g.batches.map(x => x.batchId)]), [
    ["p2", ["a1", "a2", "a3"]], ["p1", ["x1"]], [null, ["n1"]], [null, ["n2"]], [null, ["n3"]],
    ["p2|rules-1", ["q1"]], ["{\"k\":\"p2\"}", ["q2"]], [null, ["n4"]],
  ], "a key is compared whole, never split or parsed; a batch with no usable key is never put with another");
  assert.equal(groups[0].label, "panel-v2", "the first batch's label names the group");
  assert.equal(groups[5].label, "p2|rules-1", "no label: the key itself");
  for (const g of groups) assert.deepEqual(Object.keys(g).sort(), ["batches", "key", "label"], "a group holds no total, sum or average");
  assert.deepEqual(SY.groupByProtocol([]), []);
  assert.deepEqual(SY.groupByProtocol(undefined), []);
});

test("the calibration row moves from not established only on Core's answer", () => {
  assert.equal(SY.calibrationState({ state: "ok", calibration: { state: "verified" } }, true), "self", "a calibration batch is itself");
  for (const state of ["unwired", "offline", "idle", "loading", "none", "failed", "invalid"]) {
    assert.equal(SY.calibrationState({ state, calibration: { state: "verified" } }, false), "unset", state + " is not an answer the page holds");
  }
  assert.equal(SY.calibrationState(null, false), "unset");
  assert.equal(SY.calibrationState({ state: "ok" }, false), "unset", "an answer without a calibration part");
  for (const c of SY.CALIB) assert.equal(SY.calibrationState({ state: "ok", calibration: { state: c } }, false), c);
  for (const odd of ["calibrated", "PASS", "", null, 1]) assert.equal(SY.calibrationState({ state: "ok", calibration: { state: odd } }, false), "unknown", String(odd));
});

test("pre-run checks hold a confirmation only on Core's block, and every word outside the list is unknown", () => {
  assert.equal(SY.preflightHold({ state: "ok", overall: "block" }), "preflight");
  for (const overall of ["pass", "warn", "unknown", "BLOCK", "blocked", undefined]) assert.equal(SY.preflightHold({ state: "ok", overall }), null, String(overall));
  for (const state of ["unwired", "absent", "invalid", "failed"]) assert.equal(SY.preflightHold({ state, overall: "block" }), null, state + ": not an answer the page holds");
  assert.equal(SY.preflightHold(null), null);
  assert.deepEqual(["pass", "warn", "block", "unknown", "ok", "PASS", null].map(SY.preState), ["pass", "warn", "block", "unknown", "unknown", "unknown", "unknown"]);
  assert.deepEqual(["verified", "mismatch", "missing", "linked", undefined].map(SY.linkState), ["verified", "mismatch", "missing", "unknown", "unknown"]);
  assert.deepEqual(["covered", "partial", "not_covered", "yes"].map(SY.boundaryState), ["covered", "partial", "not_covered", "unknown"]);
  assert.deepEqual(["yes", "no", "unknown", true].map(SY.coveredState), ["yes", "no", "unknown", "unknown"]);
  assert.deepEqual(["PASS", "FAIL", "PENDING_REVIEW", "CANNOT_CHECK", "DIAGNOSTIC", "pass", "OK"].map(SY.verdictOf), ["PASS", "FAIL", "PENDING_REVIEW", "CANNOT_CHECK", "DIAGNOSTIC", null, null]);
});
