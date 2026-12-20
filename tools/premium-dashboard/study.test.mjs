// Tests for the page's side of study records, calibration links and pre-run checks (study.js, OBS-002 B8-B on Codex's
// B8-A contract, B8-A.zh-CN.md): the contract's words, the record as the page reads it, Core's answer held strictly to
// the record the page sent (every rule with its counter-examples), answers the real Core module writes, and Core's
// preflight read into one word per check. No relation is ever inferred here; the browser tests (study-browser) run
// the page against the real helper and Core.
/* global structuredClone */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { URL } from "node:url";

await import("./study.js");
const SY = globalThis.ObservatoryStudy;
const root = new URL("../../", import.meta.url);
const read = p => readFileSync(new URL(p, root), "utf8");
const EXAMPLE = read("examples/premium/research-record.v0.1.json");
const SCHEMA = JSON.parse(read("docs/research-record.v0.1.schema.json"));
const sha = text => "sha256:" + createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
const H = c => "sha256:" + c.repeat(64);

test("the contract's words: record schema, answer keys, Core's words per batch and the eight pre-run checks", () => {
  assert.equal(SY.RECORD.schema, SCHEMA.properties.schema.const);
  assert.equal(SY.RECORD.version, SCHEMA.properties.schemaVersion.const);
  assert.equal(SY.RECORD.maxBytes, 256 * 1024);
  assert.deepEqual(SY.DESIGNS, SCHEMA.properties.design.enum);
  assert.deepEqual(SY.ANSWER_KEYS, ["batches", "evaluationId", "qualification", "recordSha256", "schemaVersion"]);
  assert.deepEqual(SY.BATCH_KEYS, ["batch", "batchId", "calibration", "spec"]);
  assert.deepEqual(SY.SPEC, ["verified", "mismatch", "unknown"]);
  assert.deepEqual(SY.BATCH, ["verified", "mismatch", "unknown"]);
  assert.deepEqual(SY.CALIB, ["unlinked", "verified", "mismatch", "unknown"]);
  assert.deepEqual(SY.ERRORS, ["research_request", "research_missing", "research_unavailable"]);
  assert.deepEqual(SY.PRE_KEYS, ["plan", "materials", "modelPins", "casePins", "budget", "authorization", "comparison", "qualification"]);
  assert.deepEqual(SY.PRE, ["pass", "warning", "blocked", "unknown"]);
  const contract = read("tools/premium-dashboard/B8-A.zh-CN.md");
  for (const k of SY.PRE_KEYS) assert.ok(contract.includes("\"" + k + "\""), "the contract names the check " + k);
  for (const e of SY.ERRORS) assert.ok(contract.includes(e), "the contract names the error " + e);
});

test("the record as the page reads it: the example, in order, never a verdict", () => {
  const r = SY.readRecord(EXAMPLE);
  assert.deepEqual(r, { evaluationId: "eval-18326ccd9770406491ec3937f7ee169c", question: "How does the synthetic tutor respond on the tiles card?", design: "single",
    batches: [{ batchId: "spec-tiles", sourceSha256: "sha256:ad482276b47757d6f4ac9898bed249bff76a6ff7f9abb9898144bc654afdefb0", calibration: null }] });
  const two = JSON.stringify({ schema: "tutorbench.research-record", schemaVersion: "0.1", evaluationId: "eval-" + "a".repeat(32), question: "Q", design: "paired",
    batches: [{ batchId: "b-2", sourceSha256: H("2"), calibration: { batchId: "cal-1", batchSha256: H("c") } }, { batchId: "b-1", sourceSha256: H("1"), calibration: null }] });
  assert.deepEqual(SY.readRecord(two).batches.map(b => [b.batchId, b.calibration && b.calibration.batchId]), [["b-2", "cal-1"], ["b-1", null]], "the record's own order, never sorted");
  // What the page cannot read: nothing to hold an answer to. Core still says whether the record is valid.
  for (const bad of ["", "{", "[]", "null", "{\"evaluationId\":\"e\"}", "{\"evaluationId\":\"e\",\"batches\":[]}", "{\"evaluationId\":7,\"batches\":[{\"batchId\":\"a\"}]}",
    "{\"evaluationId\":\"e\",\"batches\":[{\"id\":\"a\"}]}", "{\"evaluationId\":\"e\",\"batches\":[null]}", "{\"evaluationId\":\"e\",\"batches\":{\"0\":{\"batchId\":\"a\"}}}"]) {
    assert.equal(SY.readRecord(bad), null, bad);
  }
  // A design or question the page does not know is shown as missing, not guessed.
  const odd = SY.readRecord(JSON.stringify({ evaluationId: "e", design: "pairs", question: 5, batches: [{ batchId: "a", calibration: "cal" }] }));
  assert.equal(odd.design, null);
  assert.equal(odd.question, null);
  assert.equal(odd.batches[0].calibration, undefined, "a calibration that is neither null nor an object is not read as unlinked");
});

// One answer Core could write to the example, and to a two-batch record with a calibration declared on the first.
const answerFor = (text, batches) => ({ schemaVersion: "0.1", evaluationId: SY.readRecord(text).evaluationId, recordSha256: sha(text), batches, qualification: "unknown" });
const PAIR = JSON.stringify({ schema: "tutorbench.research-record", schemaVersion: "0.1", evaluationId: "eval-" + "b".repeat(32), question: "Does prompt 09 change loops?", design: "paired",
  batches: [{ batchId: "arm-a", sourceSha256: H("a"), calibration: { batchId: "cal-a", batchSha256: H("c") } }, { batchId: "arm-b", sourceSha256: H("b"), calibration: null }] });
const PAIR_OK = [{ batchId: "arm-a", spec: "verified", batch: "verified", calibration: "verified" }, { batchId: "arm-b", spec: "verified", batch: "unknown", calibration: "unlinked" }];
const check = (text, ans, s = sha(text)) => SY.checkAnswer(ans, SY.readRecord(text), s);

test("an answer that holds to the record the page sent reads; the combinations Core can reach all read", () => {
  assert.deepEqual(check(EXAMPLE, answerFor(EXAMPLE, [{ batchId: "spec-tiles", spec: "verified", batch: "unknown", calibration: "unlinked" }])), { ok: true, problems: [] });
  assert.deepEqual(check(PAIR, answerFor(PAIR, PAIR_OK)), { ok: true, problems: [] });
  // research-record.ts: a spec mismatch stops there; a batch mismatch stops the calibration; unknown lets it go on.
  const reach = [
    ["unknown", "unknown", "unknown"], ["mismatch", "unknown", "unknown"], ["verified", "unknown", "unknown"], ["verified", "unknown", "verified"],
    ["verified", "unknown", "mismatch"], ["verified", "verified", "verified"], ["verified", "verified", "mismatch"], ["verified", "mismatch", "unknown"],
  ];
  for (const [spec, batch, calibration] of reach) {
    const a = answerFor(PAIR, [{ batchId: "arm-a", spec, batch, calibration }, PAIR_OK[1]]);
    assert.ok(check(PAIR, a).ok, JSON.stringify([spec, batch, calibration]));
  }
});

test("counter-examples: every broken rule voids the whole answer and is named", () => {
  const good = () => answerFor(PAIR, structuredClone(PAIR_OK));
  const cases = [
    ["keys", a => { a.extra = 1; }],
    ["keys", a => { delete a.qualification; }],
    ["keys", a => { a.calibrationVerdict = "PASS"; }],
    ["schemaVersion", a => { a.schemaVersion = "0.2"; }],
    ["schemaVersion", a => { a.schemaVersion = 0.1; }],
    ["recordSha256", a => { a.recordSha256 = sha(PAIR + " "); }],
    ["recordSha256", a => { a.recordSha256 = a.recordSha256.slice(7); }],
    ["recordSha256", a => { a.recordSha256 = a.recordSha256.toUpperCase(); }],
    ["evaluationId", a => { a.evaluationId = "eval-" + "c".repeat(32); }],
    ["qualification", a => { a.qualification = "verified"; }],
    ["qualification", a => { a.qualification = "pass"; }],
    ["qualification", a => { a.qualification = null; }],
    ["batches", a => { a.batches = a.batches.slice(0, 1); }],
    ["batches", a => { a.batches.push({ ...PAIR_OK[1], batchId: "arm-c" }); }],
    ["batches", a => { a.batches = { 0: a.batches[0] }; }],
    ["batchKeys", a => { a.batches[0].protocol = "panel-v2"; }],
    ["batchKeys", a => { delete a.batches[1].calibration; }],
    ["batchKeys", a => { a.batches[0] = null; }],
    ["batchOrder", a => { a.batches.reverse(); }],
    ["batchOrder", a => { a.batches[1].batchId = "arm-B"; }],
    ["spec", a => { a.batches[0].spec = "ok"; }],
    ["spec", a => { a.batches[0].spec = "VERIFIED"; }],
    ["batch", a => { a.batches[0].batch = "passed"; }],
    ["batch", a => { a.batches[0].batch = null; }],
    ["calibration", a => { a.batches[0].calibration = "linked"; }],
    ["calibration", a => { a.batches[0].calibration = "PASS"; }],
    ["calibrationLink", a => { a.batches[0].calibration = "unlinked"; }],
    ["calibrationLink", a => { a.batches[1].calibration = "verified"; }],
    ["calibrationLink", a => { a.batches[1].calibration = "unknown"; }],
    ["batchWithoutSpec", a => { a.batches[1].spec = "mismatch"; a.batches[1].batch = "verified"; }],
    ["batchWithoutSpec", a => { a.batches[1].spec = "unknown"; a.batches[1].batch = "mismatch"; }],
    ["calibrationWithoutBatch", a => { a.batches[0].spec = "unknown"; a.batches[0].batch = "unknown"; }],
    ["calibrationWithoutBatch", a => { a.batches[0].spec = "mismatch"; a.batches[0].batch = "unknown"; a.batches[0].calibration = "mismatch"; }],
    ["calibrationWithoutBatch", a => { a.batches[0].batch = "mismatch"; }],
  ];
  for (const [rule, change] of cases) {
    const a = good();
    change(a);
    const c = check(PAIR, a);
    assert.equal(c.ok, false, rule + ": " + JSON.stringify(a));
    assert.ok(c.problems.includes(rule), rule + " named, got " + c.problems.join(","));
  }
  // Not an object at all.
  for (const v of [null, undefined, [], "ok", 1, true]) assert.deepEqual(SY.checkAnswer(v, SY.readRecord(PAIR), sha(PAIR)), { ok: false, problems: ["keys"] });
  // A record the page could not read holds no answer, however right it looks.
  const r = SY.checkAnswer(good(), null, sha(PAIR));
  assert.equal(r.ok, false);
  assert.ok(r.problems.includes("record"));
  // An answer to another text of the same record (one space more) is not this text's answer.
  assert.ok(check(PAIR + "\n", good()).problems.includes("recordSha256"));
  // No fingerprint on the page side: nothing holds.
  assert.ok(check(PAIR, good(), null).problems.includes("recordSha256"));
});

test("answers the real Core module writes read, and its refusals are refusals (dist/src/premium/research-record.js)", async () => {
  const core = await import(new URL("dist/src/premium/research-record.js", root));
  const dir = mkdtempSync(join(tmpdir(), "b8-record-"));
  try {
    // A checkout without the compiled spec and an empty ledger: nothing can be checked, everything unknown.
    const a = core.researchRecord(dir, join(dir, "runs/premium"), EXAMPLE);
    assert.deepEqual(a.batches, [{ batchId: "spec-tiles", spec: "unknown", batch: "unknown", calibration: "unlinked" }]);
    assert.deepEqual(check(EXAMPLE, a), { ok: true, problems: [] });
    const b = core.researchRecord(dir, join(dir, "runs/premium"), PAIR);
    assert.deepEqual(b.batches.map(x => [x.batchId, x.spec, x.batch, x.calibration]), [["arm-a", "unknown", "unknown", "unknown"], ["arm-b", "unknown", "unknown", "unlinked"]]);
    assert.deepEqual(check(PAIR, b), { ok: true, problems: [] });
    // The fingerprint is of the text as sent: the same record with other spacing is another record.
    const spaced = JSON.stringify(JSON.parse(EXAMPLE));
    assert.equal(core.researchRecord(dir, dir, spaced).recordSha256, sha(spaced));
    assert.notEqual(sha(spaced), sha(EXAMPLE));
    // Core's refusals (null → the helper's 400 research_request): the page never reads them as answers.
    const bad = v => JSON.stringify({ ...JSON.parse(EXAMPLE), ...v });
    for (const text of [bad({ design: "paired" }), bad({ evaluationId: "eval-1" }), bad({ question: "x".repeat(501) }),
      bad({ batches: [{ batchId: "spec-tiles", sourceSha256: H("a"), calibration: { batchId: "spec-tiles", batchSha256: H("b") } }] }),
      EXAMPLE.replace("\"design\": \"single\",", "\"design\": \"single\", \"design\": \"single\",")]) {
      assert.equal(core.researchRecord(dir, dir, text), null, text.slice(0, 80));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Core's preflight read into one word per check; anything else is unknown, never a pass", async () => {
  const pc = await import(new URL("dist/src/premium/plan-contract.js", root));
  const real = pc.preflight(null, false);
  const v = SY.readPreflight(real);
  assert.equal(v.state, "ok");
  assert.deepEqual(v.missing, []);
  assert.deepEqual(v.checks, real.checks, "Core's own words, as they are");
  assert.deepEqual(SY.preCounts(v), { pass: 0, warning: 0, blocked: 1, unknown: 7 });
  const all = Object.fromEntries(SY.PRE_KEYS.map(k => [k, "pass"]));
  assert.deepEqual(SY.preCounts(SY.readPreflight({ schemaVersion: "0.1", checks: all })), { pass: 8, warning: 0, blocked: 0, unknown: 0 });
  // A check missing, or with another word: unknown, and named as missing when missing.
  const part = SY.readPreflight({ schemaVersion: "0.1", checks: { ...all, budget: "ok", qualification: undefined } });
  assert.equal(part.state, "ok");
  assert.equal(part.checks.budget, "unknown");
  assert.equal(part.checks.qualification, "unknown");
  const gone = { ...all };
  delete gone.comparison;
  assert.deepEqual(SY.readPreflight({ schemaVersion: "0.1", checks: gone }).missing, ["comparison"]);
  // Not the contract's form at all: invalid, every check unknown.
  for (const bad of [{ schemaVersion: "0.2", checks: all }, { checks: all }, { schemaVersion: "0.1", checks: all, overall: "pass" }, { schemaVersion: "0.1", checks: [] },
    { schemaVersion: "0.1", checks: { ...all, eligibility: "pass" } }, "pass", 1, []]) {
    const r = SY.readPreflight(bad);
    assert.equal(r.state, "invalid", JSON.stringify(bad));
    assert.ok(SY.PRE_KEYS.every(k => r.checks[k] === "unknown"));
  }
  // None given (an older Core, a plan read from a file): absent, every check unknown.
  for (const none of [undefined, null]) {
    const r = SY.readPreflight(none);
    assert.equal(r.state, "absent");
    assert.deepEqual(SY.preCounts(r), { pass: 0, warning: 0, blocked: 0, unknown: 8 });
  }
});

test("a batch of a held answer by the dossier's batch id, and its place in the design", () => {
  const rec = SY.readRecord(PAIR), ans = answerFor(PAIR, PAIR_OK);
  assert.deepEqual(SY.batchOf(rec, ans, "arm-b"), { at: 1, mine: rec.batches[1], core: ans.batches[1] });
  assert.equal(SY.batchOf(rec, ans, "cal-a"), null, "a declared calibration batch is not a batch of the record");
  assert.equal(SY.batchOf(rec, ans, "ARM-A"), null, "ids are compared exactly");
  assert.equal(SY.batchOf(null, ans, "arm-a"), null);
  assert.equal(SY.batchOf(rec, null, "arm-a"), null);
  assert.deepEqual([0, 1, 2].map(i => SY.placeOf("paired", i)), ["A", "B", null]);
  assert.equal(SY.placeOf("single", 0), "single");
  assert.deepEqual([0, 3].map(i => SY.placeOf("descriptive", i)), ["none", "none"], "a descriptive record has no direction");
  assert.equal(SY.placeOf(null, 0), null);
});
