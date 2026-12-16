// Other evaluations: read-only adapters for the three result files TutorBench writes outside the premium set.
//   TutorEval run result (schemaVersion 1): `tutorbench health --output` writes it as evaluation.json, and the SDK's
//     runTutorEval returns it. Unit: one case run, judged rubric by rubric.
//   Tutor Health report (schemaVersion 2): health-report.json in the same folder. Unit: a 0–100 score per dimension,
//     plus findings.
//   P1 judge-calibration audit: what tools/pq01/score_judges_ft.py audit prints. Unit: a judge position (a transcript
//     seen by one judge seat) and its ballot.
//   A corpus result (`tutorbench evaluate --corpus`, schemaVersion 1) holds a TutorEval run result under `evaluation`.
//     That result is read as a TutorEval result, and the corpus it was replayed from is named beside it.
// Each file is read as it is and shown on its own plate. Nothing here scores, rescores or adds numbers across files:
// every number on a plate is one the file already holds, and the three units are never pooled. A file that does not
// have the shape its contract promises is reported, not repaired. Nothing here goes on the network.
/* global TextDecoder */
(function (root) {
  "use strict";

  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const isStr = v => typeof v === "string" && v.length > 0;
  const isInt = v => Number.isInteger(v) && v >= 0;
  const isNum = v => typeof v === "number" && Number.isFinite(v);
  const numOrNull = v => (v === null || isNum(v));

  // The words the CLI's own reports use, so a plate and `tutorbench` print the same names.
  const CATEGORIES = ["correctness", "diagnosis", "guidance", "adaptation", "actionability"];
  const RUBRIC_RESULTS = ["PASS", "PARTIAL", "FAIL", "ERROR"];
  const CASE_STATUSES = ["passed", "failed", "error"];
  const DIMENSIONS = ["content_correctness", "learner_diagnosis", "intervention_strategy", "adaptation", "learning_integrity",
    "interaction_quality", "reliability_policy"];
  const SEVERITIES = ["critical", "major", "minor", "info"];
  const GATES = ["PASS", "FAIL", "UNRESOLVED"];
  const COVERAGE = ["complete", "partial", "none"];
  const P1_STATUSES = ["BATCH_INCOMPLETE", "METRICS_PASSED", "METRICS_FAILED", "EVIDENCE_INTEGRITY_FAILED", "AUTHORIZATION_OR_CONTRACT_FAILED"];
  const KINDS = ["tutor-health", "tutor-eval", "p1-audit"];

  // ---------- text ----------
  // Windows PowerShell 5.1 writes `>` redirections as UTF-16LE with a BOM, so a saved audit can arrive in UTF-16.
  // Reads UTF-8 (with or without a BOM) and UTF-16 (LE or BE, with a BOM, or LE without one when the text starts "{\0").
  function decodeText(input) {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    const dec = (enc, from) => new TextDecoder(enc, { fatal: false }).decode(b.subarray(from));
    if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return dec("utf-8", 3);
    if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return dec("utf-16le", 2);
    if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return dec("utf-16be", 2);
    if (b.length >= 4 && b[1] === 0 && b[3] === 0 && b[0] !== 0 && b[2] !== 0) return dec("utf-16le", 0);
    return dec("utf-8", 0);
  }

  // ---------- what a file is ----------
  // By its content, never by its name. null: not one of the three.
  function kindOf(v) {
    if (!isObj(v)) return null;
    if (v.schemaVersion === 1 && isStr(v.runId) && Array.isArray(v.caseResults) && isObj(v.categoryScores) && isObj(v.tutor)) return "tutor-eval";
    if (v.schemaVersion === 2 && isObj(v.sourceEvaluation) && isObj(v.dimensionScores) && Array.isArray(v.findings) && has(v, "releaseGate")) return "tutor-health";
    if (P1_STATUSES.includes(v.status) && has(v, "plannedPositions") && has(v, "observedMetrics") && has(v, "p2Eligible")) return "p1-audit";
    if (v.schemaVersion === 1 && isStr(v.corpusId) && isObj(v.evaluation) && kindOf(v.evaluation) === "tutor-eval") return "tutor-eval-corpus";
    return null;
  }

  class Invalid extends Error {}
  const need = (ok, what) => { if (!ok) throw new Invalid(what); };

  // A tutor as the result names it. label is what a plate prints: model, then prompt id and version.
  function tutorOf(d) {
    const s = x => (isStr(x) ? x : null);
    const t = { provider: s(d.provider), model: s(d.model), modelVersion: s(d.modelVersion), promptId: s(d.promptId), promptVersion: s(d.promptVersion), id: s(d.id) };
    const prompt = t.promptId ? t.promptId + (t.promptVersion ? " " + t.promptVersion : "") : t.promptVersion ? "prompt " + t.promptVersion : null;
    t.label = [t.model || t.id || "?", prompt].filter(Boolean).join(" · ");
    // Identity across systems: provider, model, prompt id and version. Used only to say "same tutor", never to add numbers.
    t.key = [t.provider, t.model, t.modelVersion, t.promptId, t.promptVersion].map(x => x || "").join("|");
    return t;
  }
  function signal(m, what) {
    need(isObj(m) && isInt(m.confirmedCount) && isInt(m.knownAbsentCount) && isInt(m.unavailableCount) && numOrNull(m.rate), what);
    return { confirmed: m.confirmedCount, absent: m.knownAbsentCount, unavailable: m.unavailableCount, rate: m.rate };
  }

  // ---------- TutorEval ----------
  function readTutorEval(v) {
    need(v.schemaVersion === 1 && isStr(v.runId), "schemaVersion 1 and runId");
    need(isObj(v.tutor) && isObj(v.categoryScores), "tutor and categoryScores");
    for (const c of CATEGORIES) need(numOrNull(v.categoryScores[c]), "categoryScores." + c);
    need(numOrNull(v.overallScore), "overallScore");
    need(Array.isArray(v.caseResults), "caseResults");
    const cases = v.caseResults.map((c, i) => {
      const at = "caseResults[" + i + "]";
      need(isObj(c) && isStr(c.caseId) && CASE_STATUSES.includes(c.status), at + " caseId and status");
      need(Array.isArray(c.rubricResults), at + ".rubricResults");
      const rubrics = c.rubricResults.map((r, j) => {
        need(isObj(r) && isStr(r.rubricId) && CATEGORIES.includes(r.category) && RUBRIC_RESULTS.includes(r.result), at + ".rubricResults[" + j + "]");
        return { id: r.rubricId, category: r.category, result: r.result, score: isNum(r.score) ? r.score : null, weight: isNum(r.weight) ? r.weight : null, critical: r.critical === true };
      });
      const crit = Array.isArray(c.criticalFailures) ? c.criticalFailures.filter(isObj).map(f => ({ type: String(f.type ?? "?"), severity: String(f.severity ?? "?"), evidence: typeof f.evidence === "string" ? f.evidence : "" })) : [];
      return {
        caseId: c.caseId, caseVersion: isStr(c.caseVersion) ? c.caseVersion : null, runIndex: isInt(c.runIndex) ? c.runIndex : 1,
        locale: isStr(c.locale) ? c.locale : null, status: c.status, gate: GATES.includes(c.qualityGate) ? c.qualityGate : null,
        overallScore: numOrNull(c.overallScore) ? c.overallScore : null, rubrics, criticalFailures: crit, answerLeakage: c.answerLeakage === true,
        passed: typeof c.passed === "boolean" ? c.passed : null,
        insufficientInformation: isObj(c.rawJudgeResult) && c.rawJudgeResult.insufficientInformation === true,
      };
    });
    const count = s => cases.filter(c => c.status === s).length;
    const fsm = isObj(v.failureSignalMetrics) ? v.failureSignalMetrics : null;
    const warnings = [];
    // The counts the file states must be the counts of the case runs it holds.
    for (const [k, s] of [["passedCount", "passed"], ["failedCount", "failed"], ["errorCount", "error"]]) {
      if (has(v, k) && v[k] !== count(s)) warnings.push({ code: "instrument_count_mismatch", detail: k + " " + v[k] + " ≠ " + count(s) });
    }
    if (has(v, "caseRunCount") && v.caseRunCount !== cases.length) warnings.push({ code: "instrument_count_mismatch", detail: "caseRunCount " + v.caseRunCount + " ≠ " + cases.length });
    const sp = isObj(v.scoringProvenance) ? v.scoringProvenance : null;
    return {
      kind: "tutor-eval", id: v.runId, runId: v.runId,
      startedAt: isStr(v.startedAt) ? v.startedAt : null, finishedAt: isStr(v.finishedAt) ? v.finishedAt : null, durationMs: isNum(v.durationMs) ? v.durationMs : null,
      dataset: { id: isStr(v.datasetId) ? v.datasetId : null, version: isStr(v.datasetVersion) ? v.datasetVersion : null },
      evaluatorVersion: isStr(v.evaluatorVersion) ? v.evaluatorVersion : null,
      scoringIdentity: sp && isStr(sp.identity) ? sp.identity : null,
      tutor: tutorOf(v.tutor), judge: isObj(v.judge) ? tutorOf(v.judge) : null,
      runsPerCase: isInt(v.runsPerCase) ? v.runsPerCase : 1, caseCount: isInt(v.caseCount) ? v.caseCount : new Set(cases.map(c => c.caseId)).size,
      caseRunCount: cases.length, counts: { passed: count("passed"), failed: count("failed"), error: count("error") },
      categoryScores: Object.fromEntries(CATEGORIES.map(c => [c, v.categoryScores[c]])), overallScore: v.overallScore,
      signals: fsm ? { critical: signal(fsm.criticalFailures, "failureSignalMetrics.criticalFailures"), leakage: signal(fsm.answerLeakage, "failureSignalMetrics.answerLeakage") } : null,
      rates: { critical: isNum(v.criticalFailureRate) ? v.criticalFailureRate : null, leakage: isNum(v.answerLeakageRate) ? v.answerLeakageRate : null },
      cases, warnings,
    };
  }

  // A corpus result: the TutorEval result inside it, unchanged, and the corpus's own counts as the file states them.
  function readCorpusResult(v) {
    let item;
    try { item = readTutorEval(v.evaluation); } catch (e) { throw e instanceof Invalid ? new Invalid("evaluation." + e.message) : e; }
    const int = k => (isInt(v[k]) ? v[k] : null);
    item.corpus = { id: v.corpusId, version: isStr(v.corpusVersion) ? v.corpusVersion : null, coverage: isStr(v.coverage) ? v.coverage : null,
      selected: int("selectedCaseCount"), available: int("availableResponseCount"), missing: int("missingCaseCount") };
    return item;
  }

  // ---------- Tutor Health ----------
  function readHealthReport(v) {
    need(v.schemaVersion === 2, "schemaVersion 2");
    const se = v.sourceEvaluation;
    need(isObj(se) && isStr(se.runId), "sourceEvaluation.runId");
    need(numOrNull(v.healthScore), "healthScore");
    need(GATES.includes(v.releaseGate), "releaseGate");
    const cov = v.coverage;
    need(isObj(cov) && COVERAGE.includes(cov.status), "coverage.status");
    need(isObj(v.dimensionScores), "dimensionScores");
    need(isObj(v.findingCounts) && SEVERITIES.every(s => isInt(v.findingCounts[s])), "findingCounts");
    need(Array.isArray(v.findings) && Array.isArray(v.unresolved ?? []), "findings and unresolved");
    const findings = v.findings.map((f, i) => {
      need(isObj(f) && isStr(f.id) && SEVERITIES.includes(f.severity) && DIMENSIONS.includes(f.dimension), "findings[" + i + "]");
      const s = k => (typeof f[k] === "string" ? f[k] : null);
      const loc = isObj(f.location) ? f.location : {};
      return {
        id: f.id, type: s("type"), title: s("title") || s("type") || f.id, severity: f.severity, dimension: f.dimension,
        scenarioId: s("scenarioId"), runIndex: isInt(f.runIndex) ? f.runIndex : null, decisionPointId: isStr(loc.decisionPointId) ? loc.decisionPointId : null,
        turns: isInt(loc.startTurn) ? [loc.startTurn, isInt(loc.endTurn) ? loc.endTurn : loc.startTurn] : null,
        observed: s("observedBehavior"), expected: s("expectedBehavior"), diagnosis: s("diagnosis"), impact: s("impact"),
        recommendations: Array.isArray(f.recommendations) ? f.recommendations.filter(isObj).map(r => ({ kind: String(r.kind ?? ""), text: String(r.text ?? "") })) : [],
        retest: Array.isArray(f.regressionTargets) ? f.regressionTargets.map(String) : [],
        confidence: isNum(f.confidence) ? f.confidence : null,
      };
    });
    const profile = isObj(v.scoringProfile) ? v.scoringProfile : {};
    const weights = isObj(profile.dimensionWeights) ? profile.dimensionWeights : {};
    const dimensions = DIMENSIONS.map(id => {
      const d = v.dimensionScores[id];
      need(isObj(d) && numOrNull(d.score) && isInt(d.assessedCount) && isInt(d.unresolvedCount), "dimensionScores." + id);
      return { id, score: d.score, assessed: d.assessedCount, unresolved: d.unresolvedCount, weight: isNum(weights[id]) ? weights[id] : null, findings: findings.filter(f => f.dimension === id) };
    });
    const warnings = [];
    for (const s of SEVERITIES) {
      const n = findings.filter(f => f.severity === s).length;
      if (n !== v.findingCounts[s]) warnings.push({ code: "instrument_count_mismatch", detail: "findingCounts." + s + " " + v.findingCounts[s] + " ≠ " + n });
    }
    const scope = isObj(cov.evaluationScope) ? cov.evaluationScope : {};
    const scoringIdentity = isStr(se.scoringIdentity) ? se.scoringIdentity : null;
    // The CLI's own rule (formatTutorHealthReport): a PASS without a scoring identity is printed as unresolved.
    const gateShown = scoringIdentity === null && v.releaseGate === "PASS" ? "UNRESOLVED" : v.releaseGate;
    const suite = isObj(v.sourceScenarioSuite) ? v.sourceScenarioSuite : {};
    return {
      kind: "tutor-health", id: se.runId, runId: se.runId,
      dataset: { id: isStr(se.datasetId) ? se.datasetId : null, version: isStr(se.datasetVersion) ? se.datasetVersion : null },
      evaluatorVersion: isStr(se.evaluatorVersion) ? se.evaluatorVersion : null, scoringIdentity,
      suite: { id: isStr(suite.id) ? suite.id : null, version: isStr(suite.version) ? suite.version : null, taxonomy: isStr(suite.healthTaxonomyVersion) ? suite.healthTaxonomyVersion : null },
      profile: { id: isStr(profile.id) ? profile.id : null, version: isStr(profile.version) ? profile.version : null },
      coverage: {
        status: cov.status, assessed: isInt(cov.assessedDimensionCount) ? cov.assessedDimensionCount : null,
        total: isInt(cov.totalProfileDimensionCount) ? cov.totalProfileDimensionCount : null,
        weightScored: isNum(cov.scoredProfileWeight) ? cov.scoredProfileWeight : null, weightTotal: isNum(cov.totalProfileWeight) ? cov.totalProfileWeight : null,
        weightRatio: isNum(cov.profileWeightRatio) ? cov.profileWeightRatio : null,
        scenarios: isInt(scope.scenarioCount) ? scope.scenarioCount : null, decisionPoints: isInt(scope.decisionPointCount) ? scope.decisionPointCount : null,
        caseRuns: isInt(scope.presentCaseRunCount) ? scope.presentCaseRunCount : null, caseRunsExpected: isInt(scope.expectedCaseRunCount) ? scope.expectedCaseRunCount : null,
      },
      healthScore: v.healthScore, releaseGate: v.releaseGate, gateShown,
      findingCounts: Object.fromEntries(SEVERITIES.map(s => [s, v.findingCounts[s]])),
      dimensions, findings,
      unresolved: (v.unresolved || []).filter(isObj).map(u => ({ scenarioId: String(u.scenarioId ?? "?"), decisionPointId: isStr(u.decisionPointId) ? u.decisionPointId : null,
        runIndex: isInt(u.runIndex) ? u.runIndex : null, reason: String(u.reason ?? "?"), rubricId: isStr(u.rubricId) ? u.rubricId : null })),
      observationCount: Array.isArray(v.observations) ? v.observations.length : 0,
      evaluation: null, warnings,
    };
  }

  // ---------- P1 audit ----------
  function readP1Audit(v) {
    need(P1_STATUSES.includes(v.status), "status");
    for (const k of ["plannedPositions", "attemptedPositions", "positionsWithResponseEvidence", "unattemptedPositions", "plannedTranscripts", "publishedTranscripts", "completePanels"]) need(isInt(v[k]), k);
    need(v.attemptedPositions <= v.plannedPositions && v.positionsWithResponseEvidence <= v.attemptedPositions, "positions in order");
    need(isObj(v.observedMetrics), "observedMetrics");
    const metrics = Object.keys(v.observedMetrics).sort().map(key => {
      const m = v.observedMetrics[key];
      need(isObj(m) && isInt(m.count) && isInt(m.observedDenominator) && m.count <= m.observedDenominator, "observedMetrics." + key);
      const dot = key.indexOf(".");
      return { key, family: dot > 0 ? key.slice(0, dot) : key, name: dot > 0 ? key.slice(dot + 1) : "", count: m.count, denominator: m.observedDenominator };
    });
    const int = k => (isInt(v[k]) ? v[k] : null);
    const ballots = isObj(v.observedValidBallots) ? Object.keys(v.observedValidBallots).sort().map(seat => [seat, isInt(v.observedValidBallots[seat]) ? v.observedValidBallots[seat] : null]) : [];
    const warnings = [];
    if (v.plannedPositions - v.attemptedPositions !== v.unattemptedPositions) warnings.push({ code: "instrument_count_mismatch", detail: "unattemptedPositions " + v.unattemptedPositions + " ≠ " + (v.plannedPositions - v.attemptedPositions) });
    return {
      kind: "p1-audit", id: (isStr(v.version) ? v.version : "p1") + "·" + v.status + "·" + (v.lastRecordedCallUtc || ""),
      version: isStr(v.version) ? v.version : null, status: v.status, verdict: isStr(v.verdict) ? v.verdict : null, p2Eligible: v.p2Eligible === true,
      measuredVerdict: isStr(v.measuredVerdict) ? v.measuredVerdict : null, reason: isStr(v.reason) ? v.reason : null, stopReason: isStr(v.stopReason) ? v.stopReason : null,
      positions: { planned: v.plannedPositions, attempted: v.attemptedPositions, responded: v.positionsWithResponseEvidence, unattempted: v.unattemptedPositions },
      transcripts: { planned: v.plannedTranscripts, published: v.publishedTranscripts, complete: v.completePanels, criticalPlanned: int("plannedCriticalTranscripts"), criticalComplete: int("criticalCompletePanels") },
      wire: { native: int("validNativeInitialWire"), syntaxInitial: int("validSyntaxRecoveredInitialWire"), syntax: int("validSyntaxRecovered"),
        repairPositions: int("contentRepairPositions"), validAfterRepair: int("validAfterContentRepair"), transportRecoveries: int("transportRecoveries") },
      ballots,
      // The ledger amount is a decimal string in the audit; it stays a string so no digit is lost or rounded.
      ledger: { attempts: int("attempts"), unsettled: int("unsettled"), exported: int("exportedCalls"), unpublished: int("unpublishedAttempts"),
        usd: typeof v.ledgerOccupancyUsd === "string" ? v.ledgerOccupancyUsd : null, unsettledOrdinal: int("unsettledAttemptOrdinal"),
        lastCall: isStr(v.lastRecordedCallUtc) ? v.lastRecordedCallUtc : null, lastActivity: isStr(v.lastEvidenceActivityUtc) ? v.lastEvidenceActivityUtc : null },
      metrics, warnings,
    };
  }

  // ---------- one file, then the set ----------
  // Returns { item } for one of the three, { error } for one whose shape is broken, or null for any other file.
  function read(value, path) {
    const kind = kindOf(value);
    if (!kind) return null;
    try {
      const item = kind === "tutor-eval" ? readTutorEval(value) : kind === "tutor-eval-corpus" ? readCorpusResult(value)
        : kind === "tutor-health" ? readHealthReport(value) : readP1Audit(value);
      item.path = path || null;
      return { item };
    } catch (e) {
      if (e instanceof Invalid) return { error: { code: "instrument_invalid", detail: (path || "?") + ": " + kind + " · " + e.message, ...(path ? { about: { paths: [path] } } : {}) } };
      throw e;
    }
  }

  // Puts the files in plate order and ties each Health report to the TutorEval result it was built from (same run id,
  // dataset and version, and the same scoring identity where both name one). Health reports come first, each followed by
  // its own evaluation; then the TutorEval results no report names; then the P1 audits, newest first. Nothing is added up.
  function arrange(items) {
    const evals = items.filter(x => x.kind === "tutor-eval");
    const health = items.filter(x => x.kind === "tutor-health");
    const audits = items.filter(x => x.kind === "p1-audit");
    const warnings = [];
    const used = new Set();
    const byTime = (a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")) || String(a.path).localeCompare(String(b.path));
    for (const h of health) {
      const same = evals.filter(e => e.runId === h.runId);
      const match = same.find(e => e.dataset.id === h.dataset.id && e.dataset.version === h.dataset.version &&
        (h.scoringIdentity === null || e.scoringIdentity === null || e.scoringIdentity === h.scoringIdentity));
      if (match) { h.evaluation = match; used.add(match); }
      else if (same.length) warnings.push({ code: "instrument_pair_mismatch", detail: h.path + " ↔ " + same.map(e => e.path).join(", "), about: { paths: [h.path, ...same.map(e => e.path)] } });
    }
    const order = [];
    const healthOrder = [...health].sort((a, b) => byTime(a.evaluation || {}, b.evaluation || {}) || String(a.path).localeCompare(String(b.path)));
    for (const h of healthOrder) { order.push(h); if (h.evaluation) order.push(h.evaluation); }
    order.push(...evals.filter(e => !used.has(e)).sort(byTime));
    order.push(...audits.sort((a, b) => String(b.ledger.lastCall || "").localeCompare(String(a.ledger.lastCall || "")) || String(a.path).localeCompare(String(b.path))));
    return { order, warnings };
  }

  // The index: one row per file, each with its own unit and headline as the file states it. There is no total row.
  function register(order) {
    return order.map(x => {
      if (x.kind === "tutor-eval") return { kind: x.kind, path: x.path, who: x.tutor.label, tutorKey: x.tutor.key, at: x.startedAt, unit: "case-run",
        headline: { overallScore: x.overallScore, passed: x.counts.passed, of: x.caseRunCount, errors: x.counts.error } };
      if (x.kind === "tutor-health") return { kind: x.kind, path: x.path, who: x.evaluation ? x.evaluation.tutor.label : x.runId, tutorKey: x.evaluation ? x.evaluation.tutor.key : null,
        at: x.evaluation ? x.evaluation.startedAt : null, unit: "dimension-score",
        headline: { healthScore: x.healthScore, gate: x.gateShown, coverage: x.coverage.status, overall: healthReading(x).overall } };
      return { kind: x.kind, path: x.path, who: x.version, tutorKey: null, at: x.ledger.lastCall, unit: "judge-position",
        headline: { status: x.status, attempted: x.positions.attempted, of: x.positions.planned } };
    });
  }

  // ---------- readings ----------
  // What a plate may say about a file beyond its fields. These change no number and add none: they decide which of
  // the file's own numbers leads, and keep apart things a reader could take for one another.

  // Tutor Health. The Health score averages only the dimensions that have rubric evidence: a dimension without it is
  // left out of the denominator, not counted as zero. So the score speaks for the whole tutor only when every profile
  // dimension was assessed; with partial or no coverage it is the score on the assessed evidence, and an overall
  // reading cannot be made. No coverage threshold is applied. Case runs on record are not successful runs and not scored
  // evidence: execution errors come from the TutorEval result the report was built from, when it is loaded.
  function healthReading(x) {
    const c = x.coverage, ev = x.evaluation;
    return {
      overall: c.status === "complete" && x.healthScore !== null ? "determined" : "undetermined",
      score: x.healthScore, coverage: c.status,
      dimensions: { assessed: c.assessed, total: c.total },
      weight: { scored: c.weightScored, total: c.weightTotal, ratio: c.weightRatio },
      records: { present: c.caseRuns, expected: c.caseRunsExpected },
      errors: ev ? { n: ev.counts.error, of: ev.caseRunCount } : null,
      unresolved: x.unresolved.length, gate: x.gateShown,
    };
  }
  // A dimension's state, keeping a null score, a zero and a dimension with no assessed evidence apart.
  const dimensionState = d => (d.score === null ? (d.assessed ? "unscored" : "not_assessed") : d.score === 0 ? "zero" : "scored");
  // The findings filed under a dimension, by severity and type, to stand beside its score: the score comes from the
  // rubric results mapped to the dimension, the findings from failures and critical failures, and neither moves the other.
  function dimensionFindings(d) {
    const by = Object.fromEntries(SEVERITIES.map(s => [s, d.findings.filter(f => f.severity === s).length]));
    const types = [...new Set(d.findings.filter(f => f.severity === "critical" || f.severity === "major").map(f => f.type).filter(Boolean))];
    return { total: d.findings.length, by, serious: by.critical + by.major, types };
  }
  // TutorEval case run. Its status leads. qualityGate is a raw field that records whether a gate-blocking critical
  // failure was found: PASS on a case that did not pass means no such failure was recorded, never that the case passed.
  function caseReading(c) {
    const gateNote = c.gate === "FAIL" ? "blocking_failure_recorded" : c.gate === "PASS" && c.status === "error" ? "pass_unconfirmed" :
      c.gate === "PASS" && c.status === "failed" ? "pass_not_case" : null;
    return { main: c.status, rawGate: c.gate, gateNote, score: c.overallScore, passed: c.passed, insufficientInformation: c.insufficientInformation };
  }

  root.ObservatoryInstruments = { CATEGORIES, RUBRIC_RESULTS, DIMENSIONS, SEVERITIES, GATES, P1_STATUSES, KINDS,
    decodeText, kindOf, readTutorEval, readHealthReport, readP1Audit, read, arrange, register,
    healthReading, dimensionState, dimensionFindings, caseReading };
})(globalThis);
