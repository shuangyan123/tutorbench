// The evaluation protocols the Observatory knows (OBS-002 B9-B, on Codex's B9-A for TutorEval): what each counts, over
// what, which states a run of it can be in, how its research eligibility is decided, how it runs and on which contract.
// The page's pure part behind app/23-protocols.js and the protocol choice in the new evaluation (app/18).
//
// Each protocol keeps its own unit, denominators, run states and eligibility. Nothing here converts one protocol's
// numbers into another's, puts them on one axis or adds them: a protocol is a reading rule, never a score.
//
// The facts are those the repository's own contracts and readers already state (the sources are listed with each
// protocol). Premium runs on Core's formal contracts (B4 to B8). TutorEval runs on Codex's B9-A contract v1: an offline
// replay of a frozen response corpus in the local helper (plan, one confirmed start, progress, stop), read by
// tutoreval.js; its result file is the TutorEval run result the page already reads (instruments.js).
(function (root) {
  "use strict";

  // contract: "formal" (a contract the page is wired to; the only kind the page plans or starts anything on).
  // runStates: the states a run of the protocol can be in, as its contract names them.
  const PROTOCOLS = [
    {
      id: "premium", system: "premium", unit: "conversation", contract: "formal", contractRef: ["B4-CORE", "B5-A", "N9-A", "B6-A", "B6-R05", "B7-A", "B8-A"],
      ways: ["quick", "full", "import"],
      denominators: ["planned", "records", "scored", "notScored"],
      scores: ["scoredShare"],
      runStates: ["planned", "running", "stopped", "complete"],
      itemStates: ["scored", "error", "studentInvalid", "superseded"],
      eligibility: "batch",
      sources: ["tools/premium-dashboard/B4-CORE.zh-CN.md", "tools/premium-dashboard/N9-A.zh-CN.md", "tools/premium-dashboard/B8-A.zh-CN.md", "tools/premium-dashboard/dossier.js"],
    },
    {
      id: "tutoreval", system: "tutor-eval", unit: "case-run", contract: "formal", contractRef: ["B9-A"],
      ways: ["replay"],
      denominators: ["selected", "passed", "failed", "error"],
      scores: ["category", "overall"],
      runStates: ["running", "stopping", "stopped", "completed", "failed"],
      itemStates: ["passed", "failed", "error"],
      gates: ["PASS", "FAIL", "UNRESOLVED"],
      eligibility: "none",
      sources: ["tools/premium-dashboard/B9-A.zh-CN.md", "tools/premium-dashboard/tutoreval.js", "src/contracts/result.ts", "tools/premium-dashboard/instruments.js"],
    },
  ];
  const IDS = PROTOCOLS.map(p => p.id);
  const byId = id => PROTOCOLS.find(p => p.id === id) || null;
  // The protocol of a catalogue entry's system, or null: Tutor Health and the P1 audits are read, never started here.
  const ofSystem = system => PROTOCOLS.find(p => p.system === system) || null;
  // Whether the page may plan or start anything of this protocol: only on a formal contract.
  const runnable = id => { const p = byId(id); return !!p && p.contract === "formal"; };

  root.ObservatoryProtocols = { PROTOCOLS, IDS, byId, ofSystem, runnable };
})(globalThis);
