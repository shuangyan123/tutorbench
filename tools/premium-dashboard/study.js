// Study records, student calibration dependencies and pre-run checks (OBS-002 B8-B; Phase A design §10, P-5, P-6 and
// P-8): the page's pure part behind app/22-study.js.
//
// Which study record a batch belongs to, which of its batches share a scoring protocol, which student calibration the
// evaluation depends on and how far that calibration reaches, and whether a plan passes its pre-run checks are Codex's
// B8-A contract alone (Core, through the local helper). The page shows what comes back. It never infers any of it from
// batch ids, folders, times, a calibration series, prior batches, purposes or fingerprints that happen to agree, and it
// infers no eligibility or authorization.
//
// Until B8-A is wired (WIRED false) the page asks nothing and every answer is "unwired". The views below are the page's
// own shapes, made by the reader the contract will bring; the renderers draw only these.
//
//   study view        { state, readAt, error, problems, records: [{ id, sha256, question, design: { type, holdFixed },
//                       metric, claims, spec: { state, source, config, note }, batches: [{ out, batchId, role,
//                       protocol: { key, label }, link, code }] }], calibration: { state, deps: [{ out, batchId,
//                       verdict, at, boundary, code, scope: [{ dim, calibrated, evaluated, covered }] }] } }
//   pre-run view      { state, overall, items: [{ code, status, detail }] }
(function (root) {
  "use strict";
  const WIRED = false;
  // unwired: B8-A not connected to this page. offline: no local helper (a file page, the website demo). idle, loading,
  // ok (Core answered and the answer holds), none (Core: no study record), failed (no answer, a refusal, a timeout),
  // invalid (an answer the contract does not allow).
  const STATES = ["unwired", "offline", "idle", "loading", "ok", "none", "failed", "invalid"];
  // One batch's link to a record, as Core states it. Only "verified" is a link.
  const LINK = ["verified", "mismatch", "missing", "unknown"];
  // The calibration dependency: verified (Core checked it), none (the record states there is none), mismatch, missing,
  // unverified, unknown. "self" (a calibration batch) and "unset" (no verified record) are the page's own two words.
  const CALIB = ["verified", "none", "mismatch", "missing", "unverified", "unknown"];
  const BOUNDARY = ["covered", "partial", "not_covered", "unknown"];
  const COVERED = ["yes", "no", "unknown"];
  // The calibration checker's own verdicts (src/premium/check-calibration.ts). Any other word is shown as unknown.
  const VERDICTS = ["PASS", "FAIL", "PENDING_REVIEW", "CANNOT_CHECK", "DIAGNOSTIC"];
  const PRE = ["pass", "warn", "block", "unknown"];
  const SPEC = ["verified", "mismatch", "missing", "unknown"];

  const pick = (list, s) => (list.includes(s) ? s : "unknown");
  const linkState = s => pick(LINK, s);
  const boundaryState = s => pick(BOUNDARY, s);
  const coveredState = s => pick(COVERED, s);
  const preState = s => pick(PRE, s);
  const specState = s => pick(SPEC, s);
  const verdictOf = v => (VERDICTS.includes(v) ? v : null);

  // A record's batches in groups by Core's scoring-protocol key, which is compared for equality and never parsed. A
  // batch whose key is missing or empty is a group of its own: never put with another batch, whatever else it shares.
  // Groups in the order of their first batch, batches in the record's order. Nothing is added up here or anywhere
  // after: each batch keeps its own denominator.
  function groupByProtocol(batches) {
    const groups = [], byKey = new Map();
    for (const b of batches || []) {
      const p = b && b.protocol, key = p && typeof p.key === "string" && p.key !== "" ? p.key : null;
      if (key === null) { groups.push({ key: null, label: null, batches: [b] }); continue; }
      let g = byKey.get(key);
      if (!g) {
        g = { key, label: typeof p.label === "string" && p.label !== "" ? p.label : key, batches: [] };
        byKey.set(key, g);
        groups.push(g);
      }
      g.batches.push(b);
    }
    return groups;
  }

  // What the page holds of the record answer, as one word for chapter V's calibration row: "self" for a calibration
  // batch (its own dossier), the dependency's state when Core answered, else "unset". Nothing else makes it calibrated.
  function calibrationState(view, self) {
    if (self) return "self";
    if (!view || view.state !== "ok" || !view.calibration) return "unset";
    return pick(CALIB, view.calibration.state);
  }

  // What holds a confirmation and a start back: Core's pre-run checks saying block, in an answer the page holds. Every
  // other state, unknown included, is shown as it is and never as a pass; whether unknown also holds a run is B8-A's.
  function preflightHold(view) {
    return !!view && view.state === "ok" && view.overall === "block" ? "preflight" : null;
  }

  root.ObservatoryStudy = { WIRED, STATES, LINK, CALIB, BOUNDARY, COVERED, VERDICTS, PRE, SPEC, linkState, boundaryState, coveredState, preState, specState,
    verdictOf, groupByProtocol, calibrationState, preflightHold };
})(globalThis);
