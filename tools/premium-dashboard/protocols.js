// The evaluation protocols the Observatory knows (OBS-002 B9-B, prepared alongside Codex's B9-A): what each counts, over
// what, which states a run of it can be in, how its research eligibility is decided, how it runs and on which contract.
// The page's pure part behind app/23-protocols.js and the protocol choice in the new evaluation (app/18).
//
// Each protocol keeps its own unit, denominators, run states and eligibility. Nothing here converts one protocol's
// numbers into another's, puts them on one axis or adds them: a protocol is a reading rule, never a score.
//
// The facts are those the repository's own contracts and readers already state (the sources are listed with each
// protocol); a contract this page does not have is said to be awaited, with its name. Premium runs on Core's formal
// contracts (B4 to B8). TutorEval has a result file the page reads (TutorEvalRunResult, schemaVersion 1) and nothing
// the page may run it with: until Codex's B9-A contract arrives, its new evaluation is an interaction prototype that
// reads nothing, asks nothing and starts nothing.
(function (root) {
  "use strict";

  // contract: "formal" (Core's contracts the page is wired to) or "awaited" (no contract yet: the page shows a labelled
  // prototype, never a state as checked and never a way to run). ways: the ways in the new evaluation offers; for an
  // awaited contract, the ways the prototype draws, each "prototype".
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
      id: "tutoreval", system: "tutor-eval", unit: "case-run", contract: "awaited", contractRef: ["B9-A"],
      ways: ["replay"],
      denominators: ["selected", "passed", "failed", "error"],
      scores: ["category", "overall"],
      runStates: [],
      itemStates: ["passed", "failed", "error"],
      gates: ["PASS", "FAIL", "UNRESOLVED"],
      eligibility: "none",
      sources: ["docs/tutor-eval-v0.2a.md", "src/contracts/result.ts", "src/cli/tutorbench-evaluate.ts", "tools/premium-dashboard/instruments.js"],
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
