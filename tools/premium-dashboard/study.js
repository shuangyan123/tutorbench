// Study records, calibration links and pre-run checks (OBS-002 B8-B on Codex's B8-A contract, B8-A.zh-CN.md; Phase A
// design §10, P-5, P-6 and P-8): the page's pure part behind app/22-study.js.
//
// A study record is a small JSON file the person writes (docs/research-record.v0.1.schema.json). The page sends its
// text exactly as read, with the ledger root the person names, to POST /api/research-record, and reads Core's answer
// strictly here: the record's fingerprint, its evaluationId, and every batch by id in the record's own order, each with
// its spec check, its ledger batch check and its calibration link check kept apart. "verified" says a link was checked;
// it never says a calibration passed or that anything is research evidence, and qualification is always unknown.
// What the contract does not give (a scoring-protocol key to group batches by, calibration coverage item by item, a
// calibration verdict) is said to be not given; nothing is made up or inferred from ids, folders, times or names.
//
// The pre-run checks are the preflight object Core adds to POST /api/plan's answer; read here into one word per check.
// They inform; they never permit: a run still needs Core's canRun, the person's confirmation and the one-time check
// at /api/run.
(function (root) {
  "use strict";
  const RECORD = { schema: "tutorbench.research-record", version: "0.1", maxBytes: 256 * 1024, file: "research-record.v0.1.json" };
  const ANSWER_KEYS = ["batches", "evaluationId", "qualification", "recordSha256", "schemaVersion"];
  const BATCH_KEYS = ["batch", "batchId", "calibration", "spec"];
  const SPEC = ["verified", "mismatch", "unknown"];
  const BATCH = ["verified", "mismatch", "unknown"];
  const CALIB = ["unlinked", "verified", "mismatch", "unknown"];
  const DESIGNS = ["single", "paired", "descriptive"];
  const ERRORS = ["research_request", "research_missing", "research_unavailable"];
  // The checks in the contract's order, and their four words.
  const PRE_KEYS = ["plan", "materials", "modelPins", "casePins", "budget", "authorization", "comparison", "qualification"];
  const PRE = ["pass", "warning", "blocked", "unknown"];

  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
  const sameKeys = (v, keys) => isObj(v) && Object.keys(v).sort().join("|") === keys.join("|");

  // The page's own reading of the record it sends: only what it needs to hold Core's answer to it (the evaluationId,
  // and each batch's id, spec fingerprint and calibration declaration, in order) and to show what the record says.
  // Never a verdict: Core alone says whether the record is valid. null when the text is not a record the page can read.
  function readRecord(text) {
    let v;
    try { v = JSON.parse(text); } catch { return null; }
    if (!isObj(v) || typeof v.evaluationId !== "string" || !Array.isArray(v.batches) || !v.batches.length) return null;
    const batches = [];
    for (const b of v.batches) {
      if (!isObj(b) || typeof b.batchId !== "string") return null;
      const c = b.calibration;
      batches.push({ batchId: b.batchId, sourceSha256: typeof b.sourceSha256 === "string" ? b.sourceSha256 : null,
        calibration: c === null ? null : isObj(c) ? { batchId: typeof c.batchId === "string" ? c.batchId : null, batchSha256: typeof c.batchSha256 === "string" ? c.batchSha256 : null } : undefined });
    }
    return { evaluationId: v.evaluationId, question: typeof v.question === "string" ? v.question : null, design: DESIGNS.includes(v.design) ? v.design : null, batches };
  }

  // Core's answer held to the record the page sent: { ok, problems: [rule…] }. Every rule is checked and named; one
  // broken rule makes the whole answer unreadable, and the page shows none of it.
  //   keys            exactly schemaVersion, evaluationId, recordSha256, batches, qualification
  //   schemaVersion   "0.1"
  //   record          the page could read the record it sent (else nothing can be held to it)
  //   recordSha256    the SHA-256 of the bytes the page sent
  //   evaluationId    the record's
  //   batches         one answer per batch of the record
  //   batchKeys       each exactly batchId, spec, batch, calibration
  //   batchOrder      each the record's batch at the same place (identity and order)
  //   spec, batch, calibration   a word of the contract
  //   calibrationLink "unlinked" exactly where the record declares no calibration
  //   batchWithoutSpec        a batch checked (verified or mismatch) only where its spec was verified
  //   calibrationWithoutBatch a calibration checked only where the spec was verified and the batch is not a mismatch
  //   qualification   "unknown": Core never grants research eligibility here
  // The last two coherence rules are how Core reaches each word (research-record.ts): a batch is checked against the
  // spec's compiled inputs, a calibration against the same inputs, and neither after a mismatch before it.
  function checkAnswer(ans, record, sha) {
    const problems = [], add = r => { if (!problems.includes(r)) problems.push(r); };
    if (!sameKeys(ans, ANSWER_KEYS)) { add("keys"); if (!isObj(ans)) return { ok: false, problems }; }
    if (ans.schemaVersion !== RECORD.version) add("schemaVersion");
    if (!record) add("record");
    if (ans.recordSha256 !== sha) add("recordSha256");
    if (record && ans.evaluationId !== record.evaluationId) add("evaluationId");
    if (ans.qualification !== "unknown") add("qualification");
    const bs = Array.isArray(ans.batches) ? ans.batches : null;
    if (!bs || (record && bs.length !== record.batches.length)) add("batches");
    for (const [i, b] of (bs || []).entries()) {
      if (!sameKeys(b, BATCH_KEYS)) { add("batchKeys"); if (!isObj(b)) continue; }
      const mine = record ? record.batches[i] : null;
      if (record && (!mine || b.batchId !== mine.batchId)) add("batchOrder");
      if (!SPEC.includes(b.spec)) add("spec");
      if (!BATCH.includes(b.batch)) add("batch");
      if (!CALIB.includes(b.calibration)) add("calibration");
      if (mine && (b.calibration === "unlinked") !== (mine.calibration === null)) add("calibrationLink");
      if (b.batch !== "unknown" && b.spec !== "verified") add("batchWithoutSpec");
      if ((b.calibration === "verified" || b.calibration === "mismatch") && (b.spec !== "verified" || b.batch === "mismatch")) add("calibrationWithoutBatch");
    }
    return { ok: !problems.length, problems };
  }

  // Core's preflight from a plan answer: { state, checks: { key: word }, missing: [key…] }. absent: none given (an old
  // Core, or a plan read from a file); invalid: not the contract's form, so every check is unknown. A check missing or
  // with another word is unknown. No word here starts, shares or qualifies anything.
  function readPreflight(v) {
    const unknown = () => Object.fromEntries(PRE_KEYS.map(k => [k, "unknown"]));
    if (v === undefined || v === null) return { state: "absent", checks: unknown(), missing: [...PRE_KEYS] };
    if (!sameKeys(v, ["checks", "schemaVersion"]) || v.schemaVersion !== "0.1" || !isObj(v.checks) || Object.keys(v.checks).some(k => !PRE_KEYS.includes(k))) {
      return { state: "invalid", checks: unknown(), missing: [...PRE_KEYS] };
    }
    const checks = {}, missing = [];
    for (const k of PRE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(v.checks, k)) missing.push(k);
      checks[k] = PRE.includes(v.checks[k]) ? v.checks[k] : "unknown";
    }
    return { state: "ok", checks, missing };
  }
  const preCounts = view => Object.fromEntries(PRE.map(s => [s, PRE_KEYS.filter(k => view.checks[k] === s).length]));

  // One batch of a held answer, by the dossier's batch id: { at, mine, core } or null when the record does not name it.
  function batchOf(record, answer, batchId) {
    if (!record || !answer) return null;
    const at = record.batches.findIndex(b => b.batchId === batchId);
    return at < 0 ? null : { at, mine: record.batches[at], core: answer.batches[at] };
  }
  // A batch's place in the record's design: A or B for a pair (the record's order), "single", or none (descriptive).
  const placeOf = (design, at) => (design === "paired" ? (at === 0 ? "A" : at === 1 ? "B" : null) : design === "single" ? "single" : design === "descriptive" ? "none" : null);

  root.ObservatoryStudy = { RECORD, ANSWER_KEYS, BATCH_KEYS, SPEC, BATCH, CALIB, DESIGNS, ERRORS, PRE_KEYS, PRE, readRecord, checkAnswer, readPreflight, preCounts, batchOf, placeOf };
})(globalThis);
