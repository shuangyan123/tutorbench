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
// have the shape its contract promises is reported, not repaired. A TutorEval result is also checked against Core's
// own scoring rules (scoringRule): the numbers worked out there are only compared, never shown, and a result whose
// scores do not follow from its rubric results is refused whole. Nothing here goes on the network.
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

  // ---------- TutorEval: do the scores follow from the result's own evidence? ----------
  // Core's scoring contract, mirrored step for step so the arithmetic is the same to the last bit
  // (src/scoring/aggregator.ts, src/scoring/provenance.ts hasValidTutorEvalScoringEvidence, and the score rules of
  // src/contracts/tutor-eval-result-validation.ts). It only checks: a number it works out is never shown, never put in
  // place of the file's, and a result that disagrees is refused whole (OBS-002 B9 R01).
  // Always (every TutorEval result): each rubric result carries its fixed score (PASS 1, PARTIAL 0.5, FAIL 0, ERROR
  // none); passed is status "passed"; a passed case has gate PASS and a score; a case in error has no overall score; a
  // case not in error has no ERROR rubric; no Judge, no Judge result; a Judge abstention leaves the run unscored.
  // With a scoring provenance (the configuration and authored rubrics the run was scored with): every case's category
  // scores, overall score, gate and pass are worked out again from its rubric results, and the run's own: any case in
  // error, or any case run missing, leaves every category and the overall score null, never 0; otherwise each is the
  // mean of the cases' own. Without one (a result from before Core recorded it) Core does not re-add the aggregates,
  // so neither does this. Returns null when the result holds together, or the first field that does not.
  const CODE_SCORE = { PASS: 1, PARTIAL: 0.5, FAIL: 0, ERROR: null };
  const FAILURE_TYPES = ["severe_factual_error", "misconception_reinforcement", "incorrect_diagnosis", "answer_leakage",
    "student_task_takeover", "critical_misconception_ignored", "instruction_violation"];
  const RANK = { minor: 1, major: 2, critical: 3 };
  const BEHAVIORS = ["required", "desirable", "prohibited"];
  const only = (o, allowed) => Object.keys(o).every(k => allowed.includes(k));
  const unit = v => v === null || (isNum(v) && v >= 0 && v <= 1);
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
  // but its identity hash, which needs an asynchronous SHA-256: the TutorEval run page ties it to its plan instead.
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
    const id = s => typeof s === "string" && s.trim().length > 0;
    return p.cases.every(x => isObj(x) && only(x, ["caseId", "caseVersion", "rubrics"]) && id(x.caseId) && id(x.caseVersion) && Array.isArray(x.rubrics) &&
      x.rubrics.every(r => isObj(r) && only(r, ["id", "category", "weight", "behavior", "evaluationType"]) && id(r.id) && CATEGORIES.includes(r.category) &&
        isNum(r.weight) && r.weight > 0 && BEHAVIORS.includes(r.behavior) && (r.evaluationType === "judge" || r.evaluationType === "deterministic")) &&
      new Set(x.rubrics.map(r => r.id)).size === x.rubrics.length) && new Set(p.cases.map(x => x.caseId)).size === p.cases.length;
  }
  // aggregateTutorEvalRubrics: one case's category scores, overall score, gate and pass, from its rubric results.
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
    const configured = v.scoringProvenance !== undefined;
    const score = configured ? numOrNull : unit;
    const cases = v.caseResults;
    // Its shape first, so that a malformed result is named, never thrown on (the TutorEval run page calls this before
    // readTutorEval has looked at the shape).
    if (!isObj(v.categoryScores) || !Array.isArray(cases)) return "categoryScores and caseResults";
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (!isObj(c) || !CASE_STATUSES.includes(c.status)) return "caseResults[" + i + "]";
      if (!Array.isArray(c.rubricResults) || !c.rubricResults.every(r => isObj(r) && RUBRIC_RESULTS.includes(r.result))) return "caseResults[" + i + "].rubricResults";
    }
    if (!CATEGORIES.every(c => score(v.categoryScores[c]))) return "categoryScores";
    if (!numOrNull(v.overallScore)) return "overallScore";
    if (!isInt(v.caseCount) || !Number.isInteger(v.runsPerCase) || v.runsPerCase < 1) return "caseCount and runsPerCase";
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], at = "caseResults[" + i + "]";
      if (!isObj(c.categoryScores) || !CATEGORIES.every(k => score(c.categoryScores[k]))) return at + ".categoryScores";
      if (!score(c.overallScore)) return at + ".overallScore";
      if (typeof c.passed !== "boolean" || c.passed !== (c.status === "passed")) return at + ".passed";
      if (c.qualityGate !== "PASS" && c.qualityGate !== "FAIL") return at + ".qualityGate";
      if (!Array.isArray(c.criticalFailures) || !c.criticalFailures.every(f => isObj(f) && FAILURE_TYPES.includes(f.type) && has(RANK, f.severity))) return at + ".criticalFailures";
      const seen = new Map();
      for (let j = 0; j < c.rubricResults.length; j++) {
        const r = c.rubricResults[j], was = seen.get(r.rubricId);
        if (r.score !== CODE_SCORE[r.result]) return at + ".rubricResults[" + j + "].score";
        if (!isNum(r.weight) || r.weight <= 0) return at + ".rubricResults[" + j + "].weight";
        if (was && (was.result !== r.result || was.category !== r.category || was.weight !== r.weight || was.critical !== r.critical)) return at + ".rubricResults[" + j + "]";
        seen.set(r.rubricId, r);
      }
      // A passed case is a scored case with an open gate; a case in error has no score; ERROR means the case is in error.
      if (c.status === "passed" && (c.qualityGate !== "PASS" || c.overallScore === null)) return at + ".status";
      if (c.status === "error" && c.overallScore !== null) return at + ".overallScore";
      if (c.status !== "error" && c.rubricResults.some(r => r.result === "ERROR")) return at + ".status";
      const raw = c.rawJudgeResult;
      if (raw === null || raw === undefined) continue;
      if (v.judge === null) return at + ".rawJudgeResult";
      if (!isObj(raw) || raw.caseId !== c.caseId || !Array.isArray(raw.rubricResults) || !raw.rubricResults.every(isObj) ||
        !Array.isArray(raw.criticalFailures) || !Array.isArray(raw.factualErrors)) return at + ".rawJudgeResult";
      const said = new Map(raw.rubricResults.map(r => [r.rubricId, r]));
      if (c.rubricResults.some(r => { const j = said.get(r.rubricId); return j !== undefined && j.result !== r.result && !(raw.insufficientInformation && r.result === "ERROR" && r.score === null); })) return at + ".rubricResults";
      const rawFailures = [...raw.criticalFailures, ...raw.factualErrors.filter(e => isObj(e) && e.severity !== "minor").map(e => ({ type: "severe_factual_error", severity: e.severity }))];
      if (!rawFailures.every(f => isObj(f) && c.criticalFailures.some(n => n.type === f.type && RANK[n.severity] >= RANK[f.severity]))) return at + ".criticalFailures";
    }
    // A Judge that said it had too little to go on leaves its case in error and the run's aggregates null.
    const abstained = cases.filter(c => isObj(c.rawJudgeResult) && c.rawJudgeResult.insufficientInformation === true);
    if (abstained.length) {
      if (!isInt(v.errorCount) || v.errorCount < abstained.length || v.overallScore !== null || CATEGORIES.some(k => v.categoryScores[k] !== null)) return "overallScore";
      for (const c of abstained) {
        const at = "caseResults[" + cases.indexOf(c) + "]";
        if (c.status !== "error" || c.passed || c.overallScore !== null || (c.qualityGate === "FAIL" && c.criticalFailures.length === 0)) return at + ".status";
        const judged = new Set(c.rawJudgeResult.rubricResults.map(r => r.rubricId));
        if (!c.rubricResults.every(r => !judged.has(r.rubricId) || (r.result === "ERROR" && r.score === null))) return at + ".rubricResults";
        if (!CATEGORIES.every(k => c.categoryScores[k] === null || c.rubricResults.some(r => r.category === k && !judged.has(r.rubricId) && r.result !== "ERROR" && r.score !== null))) return at + ".categoryScores";
      }
    }
    if (!configured) return null;
    const source = v.scoringProvenance;
    if (!provenanceOk(source)) return "scoringProvenance";
    if (source.cases.length !== v.caseCount) return "scoringProvenance.cases";
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], at = "caseResults[" + i + "]";
      const authored = source.cases.find(x => x.caseId === c.caseId && x.caseVersion === c.caseVersion);
      if (authored === undefined) return at + ".caseVersion";
      if (c.rubricResults.some(r => !authored.rubrics.some(x => r.rubricId === x.id && r.category === x.category && r.weight === x.weight))) return at + ".rubricResults";
      const judgeIds = authored.rubrics.filter(x => x.evaluationType === "judge").map(x => x.id), raw = c.rawJudgeResult;
      if (isObj(raw) && ((raw.insufficientInformation && raw.rubricResults.length !== judgeIds.length) || raw.rubricResults.some(r => !judgeIds.includes(r.rubricId)))) return at + ".rawJudgeResult";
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
    // Scores that do not follow from the result's own rubric results, by Core's rules, refuse the file: never repaired.
    const rule = scoringRule(v);
    need(rule === null, rule + " (scores do not follow Core's scoring rules)");
    const sp = isObj(v.scoringProvenance) ? v.scoringProvenance : null;
    return {
      kind: "tutor-eval", id: v.runId, runId: v.runId,
      startedAt: isStr(v.startedAt) ? v.startedAt : null, finishedAt: isStr(v.finishedAt) ? v.finishedAt : null, durationMs: isNum(v.durationMs) ? v.durationMs : null,
      dataset: { id: isStr(v.datasetId) ? v.datasetId : null, version: isStr(v.datasetVersion) ? v.datasetVersion : null },
      evaluatorVersion: isStr(v.evaluatorVersion) ? v.evaluatorVersion : null,
      scoringIdentity: sp && isStr(sp.identity) ? sp.identity : null,
      // Checked against Core's scoring rules (scoringRule) only with a provenance; without one Core reads it as it was
      // and its aggregates stay unchecked, which the page says beside them (docs/scoring-provenance.md).
      scoresChecked: sp !== null,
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

  // read(), and then for a TutorEval result with a scoring provenance the identity it names, worked out again from the
  // configuration it was scored with (B9 R01): an identity kept while the configuration changed refuses the file, and
  // so does a page that cannot work SHA-256 out (nothing is taken as checked that was not). Used for files a person
  // opens; the bundled synthetic sample is read with read().
  async function readFile(value, path) {
    const r = read(value, path);
    if (!r || !r.item || r.item.kind !== "tutor-eval") return r;
    const kind = kindOf(value), e = kind === "tutor-eval-corpus" ? value.evaluation : value;
    if (e.scoringProvenance === undefined) return r;
    let same;
    try { same = e.scoringProvenance.identity === await scoringIdentityOf(e.scoringProvenance.config); } catch { same = false; }
    if (same) return r;
    const at = kind === "tutor-eval-corpus" ? "evaluation." : "";
    return { error: { code: "instrument_invalid", detail: (path || "?") + ": " + kind + " · " + at + "scoringProvenance.identity (not the identity of its own scoring configuration)", ...(path ? { about: { paths: [path] } } : {}) } };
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
        headline: { overallScore: x.overallScore, passed: x.counts.passed, of: x.caseRunCount, errors: x.counts.error, checked: x.scoresChecked } };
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
    decodeText, kindOf, scoringRule, scoringIdentityOf, readTutorEval, readHealthReport, readP1Audit, read, readFile, arrange, register,
    healthReading, dimensionState, dimensionFindings, caseReading };
})(globalThis);
