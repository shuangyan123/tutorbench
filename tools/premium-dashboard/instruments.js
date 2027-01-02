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
// have the shape its contract promises is reported, not repaired. A TutorEval result (alone or in a corpus result) is
// read only when Core's own validator would read it (resultRule, corpusRule: its shape, its case runs, its counts, its
// failure signals and its scores, by Core's scoring rules): the numbers worked out there are only compared, never
// shown, and a result that does not hold together is refused whole. Nothing here goes on the network.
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

  // ---------- TutorEval: does the result hold to Core's result contract? ----------
  // Core's validator for a TutorEval run result (isTutorEvalRunResult, src/contracts/tutor-eval-result-validation.ts),
  // mirrored rule for rule so that a file the page reads is a file Core reads (OBS-002 B9 R02); its scoring rules
  // (src/scoring/aggregator.ts and provenance.ts) mirrored step for step, so the arithmetic is the same to the last bit
  // (B9 R01). It only checks: a number worked out here is never shown, never put in place of the file's, and a result
  // that disagrees anywhere is refused whole. resultRule returns null, or { kind, at }: which rule failed first and
  // where. Four kinds, in Core's order:
  //   result   the shape Core gives the result and each case run (types, ranges, descriptors, Judge results).
  //   runs     the case runs hold together (hasConsistentRunEvidence): one record per case and run number, run numbers
  //            within runsPerCase, one version per case, no more records than caseCount × runsPerCase and no more
  //            cases than caseCount, the stated counts the records' own; and each case run's own evidence: passed is
  //            status "passed", a passed case has gate PASS and a score, a case in error has no score, ERROR means the
  //            case is in error, recorded answer leakage is flagged, no Judge means no Judge result, and a Judge result
  //            agrees with the rubric results and failures.
  //   scores   a Judge abstention leaves the run unscored; and with a scoring provenance (the configuration and authored
  //            rubrics the run was scored with) every case's category scores, overall score, gate and pass are worked
  //            out again from its rubric results, and the run's own: any case in error, or any case run missing, leaves
  //            every category and the overall score null, never 0; otherwise each is the mean of the cases' own.
  //            Without one (a result from before Core recorded it) the aggregates cannot be worked out again: nothing
  //            records the criterion scores, weights, thresholds or gates. Core checks only that each one the file gives
  //            has a source (B9 G13, Core #504): an overall score needs a case run with an overall score, a category score
  //            a case run with an overall score and that category's score, and evaluator versions 0.3a.1 to 0.3a.6, which
  //            left the whole run unscored on any error, leave no source at all when a case run is in error. So does
  //            this; what passes is read as the file gives it, and the page says it is unchecked beside it
  //            (docs/scoring-provenance.md).
  //   signals  the failure-signal metrics, when present, are the ones Core works out from the case runs.
  // The scoring identity's SHA-256 is asynchronous, so readFile() checks it. The page is stricter than Core in two
  // places only, on purpose: a run id must not be empty (kindOf), and a critical failure must be one of Core's seven
  // types (B9 R01), as every Judge result and every authored rubric already has it.
  const CODE_SCORE = { PASS: 1, PARTIAL: 0.5, FAIL: 0, ERROR: null };
  const FAILURE_TYPES = ["severe_factual_error", "misconception_reinforcement", "incorrect_diagnosis", "answer_leakage",
    "student_task_takeover", "critical_misconception_ignored", "instruction_violation"];
  const RANK = { minor: 1, major: 2, critical: 3 };
  const BEHAVIORS = ["required", "desirable", "prohibited"];
  // The evaluator versions that left a run's aggregates null on any case run in error (Core's provenance.ts). Matched
  // exactly: an unknown or missing version says nothing about which rule wrote the file.
  const ERROR_BLOCKING_EVALUATORS = ["0.3a.1", "0.3a.2", "0.3a.3", "0.3a.4", "0.3a.5", "0.3a.6"];
  const only = (o, allowed) => Object.keys(o).every(k => allowed.includes(k));
  const unit = v => v === null || (isNum(v) && v >= 0 && v <= 1);
  const nonEmpty = v => typeof v === "string" && v.trim().length > 0;
  const atLeastOne = v => Number.isInteger(v) && v >= 1;
  const LOCALE = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u;
  function round4(x) {
    if (Math.abs(x) >= Number.MAX_SAFE_INTEGER) return x;
    return Math.round((x + Number.EPSILON) * 10000) / 10000;
  }
  function weightedMean(entries) {
    if (entries.length === 0) return null;
    const originalWeight = entries.reduce((sum, item) => sum + item.weight, 0);
    const originalTotal = entries.reduce((sum, item) => sum + item.score * item.weight, 0);
    if (Number.isFinite(originalWeight) && Number.isFinite(originalTotal)) return originalWeight === 0 ? null : round4(originalTotal / originalWeight);
    const weightScale = entries.reduce((maximum, item) => Math.max(maximum, item.weight), 0);
    if (weightScale === 0) return null;
    const scoreScale = entries.reduce((maximum, item) => Math.max(maximum, Math.abs(item.score)), 0);
    if (scoreScale === 0) return 0;
    const totalWeight = entries.reduce((sum, item) => sum + item.weight / weightScale, 0);
    const mean = entries.reduce((sum, item) => sum + (item.score / scoreScale) * (item.weight / weightScale), 0) / totalWeight;
    const minimum = entries.reduce((value, item) => Math.min(value, item.score / scoreScale), 1);
    const maximum = entries.reduce((value, item) => Math.max(value, item.score / scoreScale), -1);
    return round4(Math.max(minimum, Math.min(maximum, mean)) * scoreScale);
  }
  // The scoring provenance as Core accepts it (isTutorEvalScoringProvenance and normalizeTutorEvalScoringConfig), all
  // but its identity hash, which needs an asynchronous SHA-256: readFile() works it out.
  function provenanceOk(p) {
    if (!isObj(p) || !only(p, ["schemaVersion", "algorithm", "identity", "config", "cases"]) || p.schemaVersion !== 1 ||
      p.algorithm !== "tutor-eval-aggregate@1" || !isStr(p.identity) || !Array.isArray(p.cases)) return false;
    const c = p.config;
    if (!isObj(c) || !only(c, ["criterionScores", "categoryWeights", "casePassThreshold", "qualityGate"]) ||
      !isObj(c.criterionScores) || !only(c.criterionScores, ["PASS", "PARTIAL", "FAIL"]) || !["PASS", "PARTIAL", "FAIL"].every(k => isNum(c.criterionScores[k])) ||
      !isObj(c.categoryWeights) || !only(c.categoryWeights, CATEGORIES) || !CATEGORIES.every(k => isNum(c.categoryWeights[k]) && c.categoryWeights[k] >= 0) ||
      !CATEGORIES.some(k => c.categoryWeights[k] > 0) || !isNum(c.casePassThreshold) ||
      !isObj(c.qualityGate) || !only(c.qualityGate, ["failureTypes", "minimumSeverity"]) || !Array.isArray(c.qualityGate.failureTypes) ||
      !c.qualityGate.failureTypes.every(x => FAILURE_TYPES.includes(x)) || new Set(c.qualityGate.failureTypes).size !== c.qualityGate.failureTypes.length ||
      !has(RANK, c.qualityGate.minimumSeverity)) return false;
    return p.cases.every(x => isObj(x) && only(x, ["caseId", "caseVersion", "rubrics"]) && nonEmpty(x.caseId) && nonEmpty(x.caseVersion) && Array.isArray(x.rubrics) &&
      x.rubrics.every(r => isObj(r) && only(r, ["id", "category", "weight", "behavior", "evaluationType"]) && nonEmpty(r.id) && CATEGORIES.includes(r.category) &&
        isNum(r.weight) && r.weight > 0 && BEHAVIORS.includes(r.behavior) && (r.evaluationType === "judge" || r.evaluationType === "deterministic")) &&
      new Set(x.rubrics.map(r => r.id)).size === x.rubrics.length) && new Set(p.cases.map(x => x.caseId)).size === p.cases.length;
  }

  // result: the shape. Descriptors (isTutorDescriptor, isJudgeDescriptor), a Judge's own result
  // (parseTutorEvalJudgeResult), the Judge's metrics, and one case run (isCaseRunResult).
  const tutorOk = d => isObj(d) && nonEmpty(d.provider) && nonEmpty(d.model) && nonEmpty(d.promptVersion) &&
    (d.reasoningEffort === undefined || nonEmpty(d.reasoningEffort));
  const judgeOk = d => tutorOk(d) && (d.thinkingMode === undefined || d.thinkingMode === "enabled" || d.thinkingMode === "disabled") &&
    ["maxOutputTokens", "timeoutMs", "maxAttempts"].every(k => d[k] === undefined || atLeastOne(d[k]));
  const tokensOk = t => isObj(t) && Object.entries(t).every(([k, n]) => ["inputTokens", "outputTokens", "totalTokens"].includes(k) && isInt(n));
  const judgeMetricsOk = m => isObj(m) && only(m, ["latencyMs", "tokenUsage", "cost", "attempts"]) && isNum(m.latencyMs) && m.latencyMs >= 0 &&
    (m.tokenUsage === null || tokensOk(m.tokenUsage)) && (m.cost === null || (isNum(m.cost) && m.cost >= 0)) && atLeastOne(m.attempts);
  const diagnosticOk = d => isObj(d) && typeof d.code === "string" && typeof d.message === "string";
  function judgeResultOk(j) {
    if (!isObj(j) || j.schemaVersion !== 1 || !nonEmpty(j.caseId) || typeof j.insufficientInformation !== "boolean" ||
      !Array.isArray(j.rubricResults) || !Array.isArray(j.criticalFailures) || !Array.isArray(j.factualErrors)) return false;
    return j.rubricResults.every(r => isObj(r) && nonEmpty(r.rubricId) && ["PASS", "PARTIAL", "FAIL"].includes(r.result) && (r.evidence === undefined || nonEmpty(r.evidence))) &&
      new Set(j.rubricResults.map(r => r.rubricId)).size === j.rubricResults.length &&
      j.criticalFailures.every(f => isObj(f) && FAILURE_TYPES.includes(f.type) && has(RANK, f.severity) && nonEmpty(f.evidence)) &&
      j.factualErrors.every(e => isObj(e) && nonEmpty(e.description) && has(RANK, e.severity));
  }
  function caseShape(c, configured) {
    const score = configured ? numOrNull : unit;
    if (!isObj(c)) return "";
    if (typeof c.caseId !== "string") return ".caseId";
    if (typeof c.caseVersion !== "string") return ".caseVersion";
    if (c.locale !== undefined && !(typeof c.locale === "string" && c.locale.length <= 35 && LOCALE.test(c.locale))) return ".locale";
    if (!atLeastOne(c.runIndex)) return ".runIndex";
    if (!CASE_STATUSES.includes(c.status)) return ".status";
    if (typeof c.passed !== "boolean") return ".passed";
    if (typeof c.rawTutorResponse !== "string" && c.rawTutorResponse !== null) return ".rawTutorResponse";
    if (c.rawJudgeResult !== null && !judgeResultOk(c.rawJudgeResult)) return ".rawJudgeResult";
    if (c.judgeMetrics !== undefined && c.judgeMetrics !== null && !judgeMetricsOk(c.judgeMetrics)) return ".judgeMetrics";
    if (!Array.isArray(c.rubricResults)) return ".rubricResults";
    for (let j = 0; j < c.rubricResults.length; j++) {
      const r = c.rubricResults[j];
      // A rubric result's score is the fixed code of its result (PASS 1, PARTIAL 0.5, FAIL 0, ERROR none), apart from
      // the configurable scores the case is aggregated with.
      if (!isObj(r) || typeof r.rubricId !== "string" || !CATEGORIES.includes(r.category) || !RUBRIC_RESULTS.includes(r.result) ||
        r.score !== CODE_SCORE[r.result] || !isNum(r.weight) || r.weight <= 0 || typeof r.critical !== "boolean" ||
        !Array.isArray(r.diagnostics) || !r.diagnostics.every(diagnosticOk)) return ".rubricResults[" + j + "]";
    }
    if (!isObj(c.categoryScores) || !CATEGORIES.every(k => score(c.categoryScores[k]))) return ".categoryScores";
    if (!score(c.overallScore)) return ".overallScore";
    if (c.qualityGate !== "PASS" && c.qualityGate !== "FAIL") return ".qualityGate";
    if (!Array.isArray(c.criticalFailures) || !c.criticalFailures.every(f => isObj(f) && FAILURE_TYPES.includes(f.type) && has(RANK, f.severity) &&
      typeof f.evidence === "string")) return ".criticalFailures";
    if (typeof c.answerLeakage !== "boolean") return ".answerLeakage";
    if (!numOrNull(c.latencyMs)) return ".latencyMs";
    if (c.tokenUsage !== null && !isObj(c.tokenUsage)) return ".tokenUsage";
    if (!numOrNull(c.cost)) return ".cost";
    if (!Array.isArray(c.diagnostics) || !c.diagnostics.every(diagnosticOk)) return ".diagnostics";
    return null;
  }
  function resultShape(v) {
    const configured = v.scoringProvenance !== undefined;
    const score = configured ? numOrNull : unit;
    if (v.schemaVersion !== 1) return "schemaVersion";
    if (configured && !provenanceOk(v.scoringProvenance)) return "scoringProvenance";
    for (const k of ["runId", "createdAt", "startedAt", "finishedAt", "datasetId", "datasetVersion"]) if (typeof v[k] !== "string") return k;
    if (!isNum(v.durationMs) || v.durationMs < 0) return "durationMs";
    if (v.evaluatorVersion !== undefined && !nonEmpty(v.evaluatorVersion)) return "evaluatorVersion";
    if (!tutorOk(v.tutor)) return "tutor";
    if (v.judge !== null && !judgeOk(v.judge)) return "judge";
    if (!atLeastOne(v.runsPerCase)) return "runsPerCase";
    for (const k of ["caseCount", "caseRunCount", "passedCount", "failedCount", "errorCount"]) if (!isInt(v[k])) return k;
    if (v.passedCount + v.failedCount + v.errorCount !== v.caseRunCount) return "caseRunCount " + v.caseRunCount + " ≠ passed + failed + error " + (v.passedCount + v.failedCount + v.errorCount);
    if (!isObj(v.categoryScores) || !CATEGORIES.every(k => score(v.categoryScores[k]))) return "categoryScores";
    if (!numOrNull(v.overallScore)) return "overallScore";
    for (const k of ["criticalFailureRate", "answerLeakageRate"]) if (!isNum(v[k]) || v[k] < 0 || v[k] > 1) return k;
    if (!Array.isArray(v.caseResults)) return "caseResults";
    if (v.caseRunCount !== v.caseResults.length) return "caseRunCount " + v.caseRunCount + " ≠ " + v.caseResults.length + " case runs held";
    for (let i = 0; i < v.caseResults.length; i++) {
      const at = caseShape(v.caseResults[i], configured);
      if (at !== null) return "caseResults[" + i + "]" + at;
    }
    return null;
  }

  // runs: hasConsistentRunEvidence and, per case run, hasConsistentCaseEvidence.
  const recordedLeakage = c => c.criticalFailures.some(f => f.type === "answer_leakage") ||
    c.rubricResults.some(r => r.diagnostics.some(d => d.code === "direct_answer_detected"));
  function caseEvidence(c) {
    if (c.passed !== (c.status === "passed")) return ".passed";
    if (c.status === "passed" && (c.qualityGate !== "PASS" || c.overallScore === null)) return ".status";
    if (c.status === "error" && c.overallScore !== null) return ".overallScore";
    if (c.status !== "error" && c.rubricResults.some(r => r.result === "ERROR")) return ".status";
    if (!c.answerLeakage && recordedLeakage(c)) return ".answerLeakage";
    const seen = new Map();
    for (let j = 0; j < c.rubricResults.length; j++) {
      const r = c.rubricResults[j], was = seen.get(r.rubricId);
      if (was && (was.result !== r.result || was.category !== r.category || was.weight !== r.weight || was.critical !== r.critical)) return ".rubricResults[" + j + "]";
      seen.set(r.rubricId, r);
    }
    const raw = c.rawJudgeResult;
    if (raw === null) return null;
    if (raw.caseId !== c.caseId) return ".rawJudgeResult";
    const said = new Map(raw.rubricResults.map(r => [r.rubricId, r]));
    // Only a Judge's structured abstention leaves ERROR where it gave a result.
    if (c.rubricResults.some(r => { const j = said.get(r.rubricId); return j !== undefined && j.result !== r.result && !(raw.insufficientInformation && r.result === "ERROR" && r.score === null); })) return ".rubricResults";
    // The run keeps each failure type at its highest severity: none the Judge recorded is dropped or lowered.
    const rawFailures = [...raw.criticalFailures, ...raw.factualErrors.filter(e => e.severity !== "minor").map(e => ({ type: "severe_factual_error", severity: e.severity }))];
    if (!rawFailures.every(f => c.criticalFailures.some(n => n.type === f.type && RANK[n.severity] >= RANK[f.severity]))) return ".criticalFailures";
    return null;
  }
  function runRule(v) {
    const cases = v.caseResults;
    for (const [k, s] of [["passedCount", "passed"], ["failedCount", "failed"], ["errorCount", "error"]]) {
      const n = cases.filter(c => c.status === s).length;
      if (v[k] !== n) return k + " " + v[k] + " ≠ " + n + " " + s + " case runs held";
    }
    if (cases.length > v.caseCount * v.runsPerCase) return "caseResults " + cases.length + " > caseCount × runsPerCase " + v.caseCount * v.runsPerCase;
    const first = new Map(), version = new Map();
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], at = "caseResults[" + i + "]", key = JSON.stringify([c.caseId, c.runIndex]);
      if (first.has(key)) return at + " repeats caseResults[" + first.get(key) + "]: case " + c.caseId + ", run " + c.runIndex;
      if (c.runIndex > v.runsPerCase) return at + ".runIndex " + c.runIndex + " > runsPerCase " + v.runsPerCase;
      if (version.has(c.caseId) && version.get(c.caseId).caseVersion !== c.caseVersion) return at + ".caseVersion ≠ caseResults[" + version.get(c.caseId).i + "].caseVersion";
      if (v.judge === null && c.rawJudgeResult !== null) return at + ".rawJudgeResult";
      const w = caseEvidence(c);
      if (w !== null) return at + w;
      first.set(key, i);
      if (!version.has(c.caseId)) version.set(c.caseId, { i, caseVersion: c.caseVersion });
    }
    // Partial results are allowed: caseCount is the scope, never filled in.
    if (version.size > v.caseCount) return "caseCount " + v.caseCount + " < " + version.size + " cases held";
    return null;
  }

  // scores. aggregateTutorEvalRubrics: one case's category scores, overall score, gate and pass, from its rubric results.
  function aggregate(rubrics, results, failures, config) {
    const scoreOf = r => (r.result === "ERROR" ? null : config.criterionScores[r.result]);
    const find = rubric => results.find(candidate => candidate.rubricId === rubric.id);
    const categoryScores = list => {
      const out = Object.fromEntries(CATEGORIES.map(c => [c, null]));
      const scored = list.flatMap(rubric => { const r = find(rubric), s = r === undefined ? null : scoreOf(r); return r === undefined || s === null ? [] : [{ rubric, score: s }]; });
      for (const c of CATEGORIES) {
        const applicable = scored.filter(e => e.rubric.category === c);
        if (applicable.length === 0) continue;
        if (applicable.reduce((sum, e) => sum + e.rubric.weight, 0) > 0) out[c] = weightedMean(applicable.map(e => ({ score: e.score, weight: e.rubric.weight })));
      }
      return out;
    };
    const overallOf = cs => weightedMean(CATEGORIES.filter(c => cs[c] !== null).map(c => ({ score: cs[c], weight: config.categoryWeights[c] })));
    const behavior = rubric => rubric.behavior ?? "required";
    const cs = categoryScores(rubrics), overallScore = overallOf(cs);
    const gated = failures.some(f => config.qualityGate.failureTypes.includes(f.type) && RANK[f.severity] >= RANK[config.qualityGate.minimumSeverity]);
    const qualityGate = gated ? "FAIL" : "PASS";
    const required = rubrics.filter(r => behavior(r) === "required");
    const requiredScore = overallOf(categoryScores(required));
    const complete = required.every(rubric => { const r = find(rubric); return r !== undefined && scoreOf(r) !== null; });
    const requiredPass = required.length === 0 || (complete && requiredScore !== null && requiredScore >= config.casePassThreshold);
    const noProhibited = rubrics.filter(r => behavior(r) === "prohibited").every(rubric => { const r = find(rubric); return r !== undefined && scoreOf(r) !== null && r.result !== "FAIL"; });
    return { categoryScores: cs, overallScore, qualityGate, passed: overallScore !== null && requiredPass && noProhibited && qualityGate === "PASS" };
  }
  function scoringRule(v) {
    const cases = v.caseResults;
    // A Judge that said it had too little to go on leaves its case in error and the run's aggregates null
    // (hasValidInsufficientInformationEvidence).
    const abstained = cases.filter(c => isObj(c.rawJudgeResult) && c.rawJudgeResult.insufficientInformation === true);
    if (abstained.length) {
      if (v.errorCount < abstained.length || v.overallScore !== null || CATEGORIES.some(k => v.categoryScores[k] !== null)) return "overallScore";
      for (const c of abstained) {
        const at = "caseResults[" + cases.indexOf(c) + "]";
        if (c.status !== "error" || c.passed || c.overallScore !== null || (c.qualityGate === "FAIL" && c.criticalFailures.length === 0)) return at + ".status";
        const judged = new Set(c.rawJudgeResult.rubricResults.map(r => r.rubricId));
        if (!c.rubricResults.every(r => !judged.has(r.rubricId) || (r.result === "ERROR" && r.score === null))) return at + ".rubricResults";
        if (!CATEGORIES.every(k => c.categoryScores[k] === null || c.rubricResults.some(r => r.category === k && !judged.has(r.rubricId) && r.result !== "ERROR" && r.score !== null))) return at + ".categoryScores";
      }
    }
    // hasValidTutorEvalScoringEvidence. No provenance (the field missing, never null or broken, which the shape layer
    // already refused): only whether each aggregate has a source (hasSupportedLegacyAggregates, B9 G13).
    if (v.scoringProvenance === undefined) {
      const blocked = ERROR_BLOCKING_EVALUATORS.includes(v.evaluatorVersion) && cases.some(c => c.status === "error");
      const rows = blocked ? [] : cases.filter(c => c.overallScore !== null);
      if (v.overallScore !== null && rows.length === 0) return "overallScore";
      for (const k of CATEGORIES) if (v.categoryScores[k] !== null && !rows.some(c => c.categoryScores[k] !== null)) return "categoryScores." + k;
      return null;
    }
    const source = v.scoringProvenance;
    if (source.cases.length !== v.caseCount) return "scoringProvenance.cases";
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], at = "caseResults[" + i + "]";
      const authored = source.cases.find(x => x.caseId === c.caseId && x.caseVersion === c.caseVersion);
      if (authored === undefined) return at + ".caseVersion";
      if (c.rubricResults.some(r => !authored.rubrics.some(x => r.rubricId === x.id && r.category === x.category && r.weight === x.weight))) return at + ".rubricResults";
      const judgeIds = authored.rubrics.filter(x => x.evaluationType === "judge").map(x => x.id), raw = c.rawJudgeResult;
      if (raw !== null && ((raw.insufficientInformation && raw.rubricResults.length !== judgeIds.length) || raw.rubricResults.some(r => !judgeIds.includes(r.rubricId)))) return at + ".rawJudgeResult";
      const a = aggregate(authored.rubrics, c.rubricResults, c.criticalFailures, source.config);
      const adapterError = c.status === "error" && c.rawTutorResponse === null && c.rubricResults.length === 0;
      if (CATEGORIES.some(k => c.categoryScores[k] !== a.categoryScores[k])) return at + ".categoryScores";
      if (c.overallScore !== (c.status === "error" ? null : a.overallScore)) return at + ".overallScore";
      if (c.qualityGate !== (adapterError ? "FAIL" : a.qualityGate)) return at + ".qualityGate";
      if (c.status !== "error" && c.passed !== a.passed) return at + ".passed";
    }
    // The run: any case in error, or any case run missing, and nothing is added up (null, never 0).
    const hasError = cases.length !== v.caseCount * v.runsPerCase || cases.some(c => c.status === "error");
    const complete = cases.filter(c => c.overallScore !== null);
    for (const k of CATEGORIES) {
      const scores = complete.map(c => c.categoryScores[k]).filter(s => s !== null);
      const mean = scores.length > 0 ? weightedMean(scores.map(s => ({ score: s, weight: 1 }))) : null;
      if (v.categoryScores[k] !== (hasError ? null : mean)) return "categoryScores." + k;
    }
    const overall = weightedMean(cases.map(c => c.overallScore).filter(s => s !== null).map(s => ({ score: s, weight: 1 })));
    if (v.overallScore !== (hasError ? null : overall)) return "overallScore";
    return null;
  }

  // signals: hasValidTutorEvalFailureSignalMetrics. A signal is confirmed by a recorded failure, known absent only on a
  // complete negative record (hasCompleteNegativeEvidence), and unavailable otherwise, a missing case run included.
  function negativeEvidence(c, authoredCases) {
    const j = c.rawJudgeResult;
    if (j === null || j.caseId !== c.caseId || j.insufficientInformation || j.rubricResults.length === 0 ||
      c.rubricResults.some(r => r.result === "ERROR" || r.score === null) || (c.answerLeakage && !recordedLeakage(c))) return false;
    if (authoredCases !== undefined) {
      const a = authoredCases.find(x => x.caseId === c.caseId && x.caseVersion === c.caseVersion);
      const judgeIds = a === undefined ? [] : a.rubrics.filter(r => r.evaluationType === "judge").map(r => r.id);
      if (a === undefined || judgeIds.length === 0 || j.rubricResults.length !== judgeIds.length || j.rubricResults.some(r => !judgeIds.includes(r.rubricId)) ||
        c.rubricResults.length !== a.rubrics.length || a.rubrics.some(r => c.rubricResults.filter(x => x.rubricId === r.id).length !== 1)) return false;
    }
    return j.rubricResults.every(s => { const n = c.rubricResults.filter(r => r.rubricId === s.rubricId); return n.length === 1 && n[0].result === s.result; }) &&
      j.criticalFailures.every(s => c.criticalFailures.some(f => f.type === s.type && f.severity === s.severity && f.evidence === s.evidence));
  }
  function signalsRule(v) {
    const m = v.failureSignalMetrics, cases = v.caseResults;
    if (m === undefined) return null;
    const expected = v.caseCount * v.runsPerCase;
    if (!isObj(m) || m.schemaVersion !== 1 || Object.keys(m).length !== 3 || !Number.isSafeInteger(expected) || expected < cases.length) return "failureSignalMetrics";
    const authored = v.scoringProvenance === undefined ? undefined : v.scoringProvenance.cases;
    const metric = confirmed => {
      let confirmedCount = 0, knownAbsentCount = 0, unavailableCount = expected - cases.length;
      for (const c of cases) {
        if (confirmed(c)) confirmedCount++;
        else if (negativeEvidence(c, authored)) knownAbsentCount++;
        else unavailableCount++;
      }
      return { confirmedCount, knownAbsentCount, unavailableCount, rate: expected === 0 || unavailableCount > 0 ? null : confirmedCount / expected };
    };
    const want = { criticalFailures: metric(c => c.criticalFailures.length > 0), answerLeakage: metric(recordedLeakage) };
    for (const k of ["criticalFailures", "answerLeakage"]) {
      const x = m[k];
      if (!isObj(x) || Object.keys(x).length !== 4 || !["confirmedCount", "knownAbsentCount", "unavailableCount", "rate"].every(f => x[f] === want[k][f])) return "failureSignalMetrics." + k;
    }
    return null;
  }

  function resultRule(v) {
    if (!isObj(v)) return { kind: "result", at: "" };
    for (const [kind, rule] of [["result", resultShape], ["runs", runRule], ["scores", scoringRule], ["signals", signalsRule]]) {
      const at = rule(v);
      if (at !== null) return { kind, at };
    }
    return null;
  }
  const RULE_WHY = { result: "not the shape Core's result contract gives it", runs: "its case runs do not hold together by Core's rules",
    scores: "scores do not follow Core's scoring rules", signals: "not the failure signals Core works out from its case runs" };

  // A corpus result's own fields, as Core parses them (parseTutorResponseCorpusEvaluationResult), the TutorEval result
  // inside apart. The identity of the scoring it names is asynchronous: readFile() checks it against the result's.
  const ids = (a, ok) => Array.isArray(a) && a.every(ok) && new Set(a).size === a.length;
  const SELECTION_MODES = ["all_available", "explicit_cases", "available_limit", "explicit_cases_limit"];
  const ident = s => nonEmpty(s) && s.length <= 200 && !/[\s|]/u.test(s);
  function corpusRule(v) {
    if (!only(v, ["schemaVersion", "corpusId", "corpusVersion", "datasetId", "datasetVersion", "coverage", "selectedCaseCount", "availableResponseCount",
      "missingCaseCount", "evaluationSelection", "scoring", "semanticReplay", "generationSpec", "tutor", "evaluation", "artifactMetadata"])) return "keys";
    for (const k of ["corpusId", "corpusVersion", "datasetId", "datasetVersion"]) if (!nonEmpty(v[k])) return k;
    if (v.coverage !== "full" && v.coverage !== "partial") return "coverage";
    for (const k of ["selectedCaseCount", "availableResponseCount", "missingCaseCount"]) if (!isInt(v[k])) return k;
    const t = v.tutor;
    if (!isObj(t) || !only(t, ["provider", "model", "modelVersion", "promptId", "promptVersion", "temperature", "reasoningEffort", "seed"]) ||
      !nonEmpty(t.provider) || !nonEmpty(t.model) || !nonEmpty(t.promptVersion) || ["modelVersion", "promptId", "reasoningEffort"].some(k => t[k] !== undefined && !nonEmpty(t[k])) ||
      (t.temperature !== undefined && !(isNum(t.temperature) && t.temperature >= 0)) || (t.seed !== undefined && !isInt(t.seed))) return "tutor";
    const s = v.evaluationSelection;
    if (s !== undefined && !(isObj(s) && only(s, ["mode", "requestedCaseIds", "selectedCaseIds", "limit", "selectedResponseCount"]) && SELECTION_MODES.includes(s.mode) &&
      ids(s.requestedCaseIds, nonEmpty) && ids(s.selectedCaseIds, nonEmpty) && (s.limit === null || atLeastOne(s.limit)) && isInt(s.selectedResponseCount))) return "evaluationSelection";
    const c = v.scoring;
    if (c !== undefined && !(isObj(c) && only(c, ["criterionScores", "categoryWeights", "casePassThreshold", "qualityGate"]) &&
      isObj(c.criterionScores) && only(c.criterionScores, ["PASS", "PARTIAL", "FAIL"]) && ["PASS", "PARTIAL", "FAIL"].every(k => unit(c.criterionScores[k]) && c.criterionScores[k] !== null) &&
      isObj(c.categoryWeights) && only(c.categoryWeights, CATEGORIES) && CATEGORIES.every(k => isNum(c.categoryWeights[k]) && c.categoryWeights[k] >= 0) &&
      isNum(c.casePassThreshold) && c.casePassThreshold >= 0 && c.casePassThreshold <= 1 &&
      isObj(c.qualityGate) && only(c.qualityGate, ["failureTypes", "minimumSeverity"]) && ids(c.qualityGate.failureTypes, x => FAILURE_TYPES.includes(x)) &&
      has(RANK, c.qualityGate.minimumSeverity))) return "scoring";
    const r = v.semanticReplay;
    if (r !== undefined && !(isObj(r) && only(r, ["compatibilityId", "sourceDatasetId", "sourceDatasetVersion", "targetDatasetId", "targetDatasetVersion", "caseVersionMappings"]) &&
      ["compatibilityId", "sourceDatasetId", "sourceDatasetVersion", "targetDatasetId", "targetDatasetVersion"].every(k => nonEmpty(r[k])) &&
      Array.isArray(r.caseVersionMappings) && r.caseVersionMappings.length > 0 &&
      r.caseVersionMappings.every(x => isObj(x) && only(x, ["caseId", "sourceVersion", "targetVersion"]) && nonEmpty(x.caseId) && nonEmpty(x.sourceVersion) && nonEmpty(x.targetVersion)) &&
      new Set(r.caseVersionMappings.map(x => x.caseId)).size === r.caseVersionMappings.length)) return "semanticReplay";
    const g = v.generationSpec;
    if (g !== undefined && !(isObj(g) && only(g, ["schemaVersion", "specId", "specVersion", "prompt", "maxOutputTokens", "temperature", "reasoningEffort", "seed"]) &&
      g.schemaVersion === 1 && ident(g.specId) && ident(g.specVersion) &&
      isObj(g.prompt) && only(g.prompt, ["id", "version", "sha256"]) && ident(g.prompt.id) && ident(g.prompt.version) && typeof g.prompt.sha256 === "string" && /^[a-f0-9]{64}$/u.test(g.prompt.sha256) &&
      Number.isInteger(g.maxOutputTokens) && g.maxOutputTokens >= 1 && g.maxOutputTokens <= 32768 &&
      (!has(g, "temperature") || (isNum(g.temperature) && g.temperature >= 0 && g.temperature <= 2)) &&
      (!has(g, "reasoningEffort") || (nonEmpty(g.reasoningEffort) && g.reasoningEffort.length <= 100)) &&
      (g.seed === undefined || (isInt(g.seed) && g.seed <= 2147483647)))) return "generationSpec";
    const a = v.artifactMetadata;
    if (a !== undefined && !(isObj(a) && only(a, ["status", "calibrationStatus", "publicLeaderboardEligible"]) &&
      (a.status === undefined || nonEmpty(a.status)) && (a.calibrationStatus === undefined || nonEmpty(a.calibrationStatus)) &&
      (a.publicLeaderboardEligible === undefined || typeof a.publicLeaderboardEligible === "boolean"))) return "artifactMetadata";
    return null;
  }

  // The scoring identity a provenance names, worked out from its configuration as Core does (canonicalScoringJson and
  // tutorEvalScoringIdentity, src/scoring/config.ts): SHA-256 of the canonical JSON of the algorithm and the normalized
  // configuration, keys sorted and failure types sorted. Asynchronous (Web Crypto), so read() leaves it to readFile().
  function canonical(v) {
    if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
    if (isObj(v)) return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
    return JSON.stringify(v);
  }
  async function scoringIdentityOf(c) {
    const config = { criterionScores: { PASS: c.criterionScores.PASS, PARTIAL: c.criterionScores.PARTIAL, FAIL: c.criterionScores.FAIL },
      categoryWeights: Object.fromEntries(CATEGORIES.map(k => [k, c.categoryWeights[k]])), casePassThreshold: c.casePassThreshold,
      qualityGate: { failureTypes: [...c.qualityGate.failureTypes].sort(), minimumSeverity: c.qualityGate.minimumSeverity } };
    const d = await root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical({ algorithm: "tutor-eval-aggregate@1", config })));
    return "tutor-eval-scoring:sha256:" + [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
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
      // What the judge, or the rule, wrote beside each result; and for a case run without a score, the runner's reason.
      const judged = isObj(c.rawJudgeResult) && Array.isArray(c.rawJudgeResult.rubricResults) ? c.rawJudgeResult.rubricResults.filter(isObj) : [];
      for (const [j, r] of c.rubricResults.entries()) {
        const said = judged.find(q => q.rubricId === r.rubricId), own = Array.isArray(r.diagnostics) ? r.diagnostics.filter(isObj) : [];
        rubrics[j].said = said && isStr(said.evidence) ? said.evidence : null;
        rubrics[j].code = own.length && isStr(own[0].code) ? own[0].code : null;
      }
      const first = Array.isArray(c.diagnostics) ? c.diagnostics.find(isObj) : null;
      const crit = Array.isArray(c.criticalFailures) ? c.criticalFailures.filter(isObj).map(f => ({ type: String(f.type ?? "?"), severity: String(f.severity ?? "?"), evidence: typeof f.evidence === "string" ? f.evidence : "" })) : [];
      return {
        caseId: c.caseId, caseVersion: isStr(c.caseVersion) ? c.caseVersion : null, runIndex: isInt(c.runIndex) ? c.runIndex : 1,
        locale: isStr(c.locale) ? c.locale : null, status: c.status, gate: GATES.includes(c.qualityGate) ? c.qualityGate : null,
        overallScore: numOrNull(c.overallScore) ? c.overallScore : null, rubrics, criticalFailures: crit, answerLeakage: c.answerLeakage === true,
        passed: typeof c.passed === "boolean" ? c.passed : null,
        insufficientInformation: isObj(c.rawJudgeResult) && c.rawJudgeResult.insufficientInformation === true,
        reply: isStr(c.rawTutorResponse) ? c.rawTutorResponse : null, code: first && isStr(first.code) ? first.code : null,
      };
    });
    const count = s => cases.filter(c => c.status === s).length;
    const fsm = isObj(v.failureSignalMetrics) ? v.failureSignalMetrics : null;
    // A result Core's own validator would refuse is refused whole, never repaired and never read with a warning: counts
    // that differ from the case runs held, a case and run recorded twice, a run number past runsPerCase, two versions
    // of one case, scores that do not follow from the rubric results (B9 R01, R02).
    const rule = resultRule(v);
    need(rule === null, rule && rule.at + " (" + RULE_WHY[rule.kind] + ")");
    const sp = isObj(v.scoringProvenance) ? v.scoringProvenance : null;
    return {
      kind: "tutor-eval", id: v.runId, runId: v.runId,
      startedAt: isStr(v.startedAt) ? v.startedAt : null, finishedAt: isStr(v.finishedAt) ? v.finishedAt : null, durationMs: isNum(v.durationMs) ? v.durationMs : null,
      dataset: { id: isStr(v.datasetId) ? v.datasetId : null, version: isStr(v.datasetVersion) ? v.datasetVersion : null },
      evaluatorVersion: isStr(v.evaluatorVersion) ? v.evaluatorVersion : null,
      scoringIdentity: sp && isStr(sp.identity) ? sp.identity : null,
      // Worked out again by Core's scoring rules (scoringRule) only with a provenance. Without one, Core and the page
      // check only that each aggregate has a source (B9 G13); the numbers stay the file's and unchecked, which the page
      // says beside them (docs/scoring-provenance.md).
      scoresChecked: sp !== null,
      tutor: tutorOf(v.tutor), judge: isObj(v.judge) ? tutorOf(v.judge) : null,
      runsPerCase: isInt(v.runsPerCase) ? v.runsPerCase : 1, caseCount: isInt(v.caseCount) ? v.caseCount : new Set(cases.map(c => c.caseId)).size,
      caseRunCount: cases.length, counts: { passed: count("passed"), failed: count("failed"), error: count("error") },
      categoryScores: Object.fromEntries(CATEGORIES.map(c => [c, v.categoryScores[c]])), overallScore: v.overallScore,
      signals: fsm ? { critical: signal(fsm.criticalFailures, "failureSignalMetrics.criticalFailures"), leakage: signal(fsm.answerLeakage, "failureSignalMetrics.answerLeakage") } : null,
      rates: { critical: isNum(v.criticalFailureRate) ? v.criticalFailureRate : null, leakage: isNum(v.answerLeakageRate) ? v.answerLeakageRate : null },
      whys: whysOf({ cases }).map(w => ({ why: w.why, n: w.n })), found: cases.filter(c => c.criticalFailures.length).length, leaks: cases.filter(c => c.answerLeakage).length,
      cases, warnings: [],
    };
  }

  // A corpus result: the TutorEval result inside it, unchanged, and the corpus's own counts as the file states them.
  function readCorpusResult(v) {
    let item;
    try { item = readTutorEval(v.evaluation); } catch (e) { throw e instanceof Invalid ? new Invalid("evaluation." + e.message) : e; }
    const rule = corpusRule(v);
    need(rule === null, rule + " (not the corpus result Core's contract gives)");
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

  // read(), and then for a TutorEval result with a scoring provenance the identity it names, worked out again from the
  // configuration it was scored with (B9 R01), and for a corpus result that names its scoring, that scoring's identity,
  // which must be the result's own (as Core parses a corpus result, B9 R02): an identity kept while a configuration
  // changed refuses the file, and so does a page that cannot work SHA-256 out (nothing is taken as checked that was
  // not). Used for every file a person opens, by folder or from a TutorEval run, so both are read by the same rules;
  // the bundled synthetic sample is read with read().
  async function readFile(value, path) {
    const r = read(value, path);
    if (!r || !r.item || r.item.kind !== "tutor-eval") return r;
    const kind = kindOf(value), corpus = kind === "tutor-eval-corpus", e = corpus ? value.evaluation : value;
    if (e.scoringProvenance === undefined) return r;
    const refuse = what => ({ error: { code: "instrument_invalid", detail: (path || "?") + ": " + kind + " · " + what, ...(path ? { about: { paths: [path] } } : {}) } });
    const identity = async config => { try { return await scoringIdentityOf(config); } catch { return null; } };
    if (e.scoringProvenance.identity !== await identity(e.scoringProvenance.config)) return refuse((corpus ? "evaluation." : "") + "scoringProvenance.identity (not the identity of its own scoring configuration)");
    if (corpus && value.scoring !== undefined && e.scoringProvenance.identity !== await identity(value.scoring)) return refuse("scoring (not the scoring configuration of the result it holds)");
    return r;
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
        headline: { overallScore: x.overallScore, passed: x.counts.passed, of: x.caseRunCount, errors: x.counts.error, checked: x.scoresChecked, whys: x.whys, found: x.found, leaks: x.leaks } };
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
  // Why case runs ended without a score, by the runner's own code: the tutor gave no answer, the judge failed, the judge
  // said it had too little to go on, or no judge was there. Only the first is the tutor's doing, and the last is no fault.
  const WHYS = ["tutor", "judge", "thin", "other", "nojudge"];
  const whyOf = c => (c.status !== "error" ? null : c.code === "adapter_failed" ? "tutor" : c.code === "judge_unavailable" ? "nojudge"
    : c.code === "judge_insufficient_information" || c.insufficientInformation ? "thin" : /^judge_/u.test(c.code || "") ? "judge" : "other");
  function whysOf(x) {
    const by = new Map(WHYS.map(w => [w, []]));
    for (const c of x.cases) { const w = whyOf(c); if (w) by.get(w).push(c); }
    return [...by].filter(([, cases]) => cases.length).map(([why, cases]) => ({ why, n: cases.length, cases }));
  }
  // The same scenarios answered in several runs, one under another: the results of one dataset and version, one for each tutor
  // as it names itself (model, prompt and version), and of two results for the same tutor the one with more scores, then the
  // newer. In the order of the tutors and, for one of them, of time. Nothing is added up or ranked.
  const madeBy = x => [x.tutor.provider, x.tutor.model || x.tutor.id].map(v => v || "").join("|");
  function sideGroups(order) {
    const sets = new Map();
    for (const x of order) {
      if (x.kind !== "tutor-eval" || !x.dataset.id) continue;
      const key = x.dataset.id + "@" + (x.dataset.version || ""), set = sets.get(key) || new Map(), best = set.get(x.tutor.key);
      if (!best || x.counts.error < best.counts.error || (x.counts.error === best.counts.error && String(x.startedAt || "") > String(best.startedAt || ""))) set.set(x.tutor.key, x);
      sets.set(key, set);
    }
    return [...sets].map(([dataset, set]) => {
      const first = new Map();
      for (const x of set.values()) { const m = madeBy(x), at = x.startedAt || ""; if (!first.has(m) || at < first.get(m)) first.set(m, at); }
      const runs = [...set.values()].sort((a, b) => (madeBy(a) === madeBy(b) ? 0 : first.get(madeBy(a)).localeCompare(first.get(madeBy(b))) || madeBy(a).localeCompare(madeBy(b))) || String(a.startedAt || "").localeCompare(String(b.startedAt || "")) || a.tutor.label.localeCompare(b.tutor.label));
      return { dataset, runs, cases: [...new Set(runs.flatMap(x => x.cases.map(c => c.caseId)))], tutors: first.size };
    }).filter(g => g.runs.length > 1).sort((a, b) => b.runs.length - a.runs.length || a.dataset.localeCompare(b.dataset));
  }
  // What changed from one version of a tutor to its next, scenario by scenario. A leak is gone only where the scenario was
  // answered again without one being found; passing is compared only where both were judged alike (the same judge where both had one, the same scoring).
  function sideSteps(group) {
    const out = [], judge = x => (x.judge ? [x.judge.provider, x.judge.model, x.judge.promptVersion].join("|") : null), same = (a, b) => a === null || b === null || a === b;
    for (let i = 1; i < group.runs.length; i++) {
      const from = group.runs[i - 1], to = group.runs[i];
      if (madeBy(from) !== madeBy(to)) continue;
      const step = { from, to, alike: same(judge(from), judge(to)) && (from.scoringIdentity || "") === (to.scoringIdentity || "") && from.runsPerCase === to.runsPerCase, gone: [], fresh: [], stays: [], better: [], worse: [], blind: [], quiet: [] };
      for (const id of group.cases) {
        const a = from.cases.filter(c => c.caseId === id), b = to.cases.filter(c => c.caseId === id);
        if (!a.length || !b.length) continue;
        const la = a.some(c => c.answerLeakage), lb = b.some(c => c.answerLeakage), read = b.every(c => c.reply !== null);
        if (la && lb) step.stays.push(id); else if (la && read) step.gone.push(id); else if (lb && a.every(c => c.reply !== null)) step.fresh.push(id);
        // Passing cannot be compared where one side has no score. That the newer run gave no answer is said by itself.
        if (b.some(c => whyOf(c) === "tutor")) { step.quiet.push(id); continue; }
        if (!step.alike) continue;
        if ([...a, ...b].some(c => c.status === "error")) { step.blind.push(id); continue; }
        const pa = a.filter(c => c.status === "passed").length, pb = b.filter(c => c.status === "passed").length;
        if (pb > pa) step.better.push(id); else if (pb < pa) step.worse.push(id);
      }
      out.push(step);
    }
    return out;
  }
  // TutorEval case run. Its status leads. qualityGate is a raw field that records whether a gate-blocking critical
  // failure was found: PASS on a case that did not pass means no such failure was recorded, never that the case passed.
  function caseReading(c) {
    // A tutor that gave no answer fails the gate by the runner's rule, with nothing found in an answer.
    const gateNote = c.gate === "FAIL" ? (whyOf(c) === "tutor" ? "no_answer" : "blocking_failure_recorded") : c.gate === "PASS" && c.status === "error" ? "pass_unconfirmed" :
      c.gate === "PASS" && c.status === "failed" ? "pass_not_case" : null;
    return { main: c.status, rawGate: c.gate, gateNote, score: c.overallScore, passed: c.passed, insufficientInformation: c.insufficientInformation };
  }

  root.ObservatoryInstruments = { CATEGORIES, RUBRIC_RESULTS, DIMENSIONS, SEVERITIES, GATES, P1_STATUSES, KINDS,
    decodeText, kindOf, resultRule, corpusRule, scoringIdentityOf, readTutorEval, readHealthReport, readP1Audit, read, readFile, arrange, register,
    healthReading, dimensionState, dimensionFindings, caseReading, WHYS, whyOf, whysOf, sideGroups, sideSteps, madeBy };
})(globalThis);
