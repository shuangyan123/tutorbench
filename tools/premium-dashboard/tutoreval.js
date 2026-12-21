// TutorEval offline replay through the local helper: the page's pure part (OBS-002 B9-B on Codex's B9-A contract v1,
// tools/premium-dashboard/B9-A.zh-CN.md). app/23-protocols.js draws it; Core and the helper decide everything.
//
// Four calls, all POST /api/tutor-eval/<op> with the helper's token: plan (a corpus file under artifacts/, an optional
// selection, a required attempt) returns a one-time planId and the whole plan; run takes { planId, planHash, confirm }
// once and returns the first progress; progress and stop take { protocol, planHash, invocationId } and return a
// progress. Nothing here sends anything: it builds the plan request, reads every answer by the contract's rules, works
// out the plan hash the contract defines, and reads the three files a run leaves (plan.json, ledger.jsonl and
// result.json) against what the helper said.
//
// Rules this file keeps (B9-A, and the founder's integration rules of 2026-12-21):
// - An answer is read whole or not at all: exact keys, exact values the request fixed, the same plan hash and
//   invocation id throughout, states that only move forward. Anything else is a rule broken, never a guess.
// - The plan hash is SHA-256 of the plan's ordered JSON without planHash and output; the page works it out itself and
//   holds a plan to nothing else.
// - A result is claimed only by its bytes: their SHA-256 must be the resultSha256 of the completed progress, the
//   ledger must end in that same progress, plan.json must be the confirmed plan, and the result must be this
//   invocation's (runId), of this plan's corpus, dataset, scoring, selection and tasks. A file name is never evidence.
// - A task that needs a Judge is unscored while no Judge is configured (judge null): its status is error and its score
//   null, never 0, and nothing derives an overall score. Completion is not a pass.
// - It must be a result Core's own validator reads (ObservatoryInstruments.resultRule and corpusRule, B9 R01 and R02):
//   one record per task, counts that are the records' own, failure signals Core works out from them, and scores that
//   follow from its own rubric results by Core's scoring rules and the plan's scoring configuration (each case's
//   category scores, overall score, gate and pass, and the run's, which stay null while any case is in error). A
//   result opened from a folder is read by the same rules (readFile), so nothing claimed here would be refused there.
//   A result that disagrees anywhere is refused, never corrected.
// - Facts the contract does not give (the tutor's model, money, coverage, a reason for a failure) are not made up.
(function (root) {
  "use strict";

  const PROTOCOL = "tutor-eval.offline";
  const STATES = ["running", "stopping", "stopped", "completed", "failed"];
  const TERMINAL = ["stopped", "completed", "failed"];
  // The states a progress may move to from each state. stop takes effect between tasks and a run may still complete
  // after it was asked to stop; a terminal state never changes.
  const NEXT = { running: STATES, stopping: ["stopping", "stopped", "completed", "failed"], stopped: ["stopped"], completed: ["completed"], failed: ["failed"] };
  // The four ways to choose cases (TutorResponseCorpusEvaluationSelection.mode, src/contracts/tutor-response-corpus.ts).
  const WAYS = ["all", "cases", "limit", "casesLimit"];
  const MODE_OF = { all: "all_available", cases: "explicit_cases", limit: "available_limit", casesLimit: "explicit_cases_limit" };
  const withCases = way => way === "cases" || way === "casesLimit";
  const withLimit = way => way === "limit" || way === "casesLimit";
  // A corpus file: a plain name under artifacts/ (B9-A). The helper checks it again, and the size.
  const FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/u;
  const HEX = /^[0-9a-f]{64}$/u;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
  const PLAN_KEYS = ["schemaVersion", "protocol", "attempt", "file", "corpusId", "corpusVersion", "corpusSha256", "datasetId", "datasetVersion", "datasetSha256",
    "evaluatorVersion", "scoring", "scoringIdentity", "judge", "selection", "runsPerCase", "tasks", "planHash", "output"];
  const TASK_KEYS = ["caseId", "caseVersion", "runIndex", "responseId", "requiresJudge"];
  const SELECTION_KEYS = ["mode", "requestedCaseIds", "selectedCaseIds", "limit", "selectedResponseCount"];
  const PROGRESS_KEYS = ["protocol", "schemaVersion", "planHash", "invocationId", "state", "completed", "total", "resultSha256"];
  const CATEGORIES = ["correctness", "diagnosis", "guidance", "adaptation", "actionability"];
  // The error codes each call names (B9-A), and the helper's own HTTP errors every call inherits. Any other answer
  // that is not a success is unexpected: its status is all the page says.
  const ERRORS = {
    plan: [[400, "request"], [409, "material_invalid"], [409, "core_missing"]],
    run: [[400, "request"], [404, "plan_unknown"], [409, "run_busy"], [409, "material_invalid"], [409, "core_missing"], [409, "plan_changed"], [409, "output_exists"], [500, "storage"]],
    progress: [[400, "request"], [404, "invocation_unknown"], [409, "integrity"]],
    stop: [[400, "request"], [404, "invocation_unknown"], [409, "integrity"]],
  };
  const HELPER_ERRORS = [[421, "host"], [403, "origin"], [403, "token"], [404, "not_found"], [415, "json_only"], [413, "too_large"], [400, "json"], [500, "internal"]];
  const ERROR_CODES = [...new Set([...Object.values(ERRORS).flat(), ...HELPER_ERRORS].map(([, c]) => c))];

  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const isStr = v => typeof v === "string" && v.length > 0;
  const isNum = v => typeof v === "number" && Number.isFinite(v);
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const keysAre = (v, keys) => isObj(v) && Object.keys(v).length === keys.length && Object.keys(v).every((k, i) => k === keys[i]);
  const keySet = (v, keys) => isObj(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const no = rule => ({ ok: false, rule });

  // ---------- the plan request ----------
  // Case ids as a person types them: one per line, or separated by commas or spaces. Order kept, nothing removed but blanks.
  const parseCaseIds = text => String(text || "").split(/[\s,，、;；]+/u).filter(Boolean);
  // form: { file, way, caseIds, limit, attempt }. The body has only the keys the way needs, in the contract's order.
  function requestOf(form) {
    const f = isObj(form) ? form : {};
    if (typeof f.file !== "string" || !FILE_RE.test(f.file)) return no("file");
    if (!WAYS.includes(f.way)) return no("way");
    const body = { file: f.file };
    if (withCases(f.way)) {
      const ids = Array.isArray(f.caseIds) ? f.caseIds : [];
      if (!ids.length || ids.some(x => !isStr(x))) return no("caseIds");
      if (new Set(ids).size !== ids.length) return no("caseIdsTwice");
      body.caseIds = [...ids];
    }
    if (withLimit(f.way)) {
      if (!positive(f.limit)) return no("limit");
      body.limit = f.limit;
    }
    if (!positive(f.attempt)) return no("attempt");
    body.attempt = f.attempt;
    return { ok: true, body };
  }

  // ---------- the plan ----------
  // What the plan hash is taken over: the plan's ordered JSON without planHash and output (B9-A).
  function hashText(plan) {
    return JSON.stringify(Object.fromEntries(Object.entries(plan).filter(([k]) => k !== "planHash" && k !== "output")));
  }
  function readScoring(s) {
    if (!keysAre(s, ["criterionScores", "categoryWeights", "casePassThreshold", "qualityGate"])) return false;
    if (!keySet(s.criterionScores, ["PASS", "PARTIAL", "FAIL"]) || !Object.values(s.criterionScores).every(isNum)) return false;
    if (!keySet(s.categoryWeights, CATEGORIES) || !Object.values(s.categoryWeights).every(isNum)) return false;
    if (!isNum(s.casePassThreshold)) return false;
    const g = s.qualityGate;
    return keySet(g, ["failureTypes", "minimumSeverity"]) && Array.isArray(g.failureTypes) && g.failureTypes.every(isStr) && isStr(g.minimumSeverity);
  }
  // The answer to a plan request, read against the request that asked for it. { ok, planId, plan } or { ok: false, rule }.
  function readPlan(value, body) {
    if (!keySet(value, ["planId", "plan"])) return no("keys");
    if (typeof value.planId !== "string" || !UUID.test(value.planId)) return no("planId");
    const p = value.plan;
    if (!keysAre(p, PLAN_KEYS)) return no("planKeys");
    if (p.schemaVersion !== 1 || p.protocol !== PROTOCOL) return no("protocol");
    if (p.attempt !== body.attempt) return no("attempt");
    if (p.file !== body.file) return no("file");
    for (const k of ["corpusId", "corpusVersion", "datasetId", "datasetVersion", "evaluatorVersion", "scoringIdentity"]) if (!isStr(p[k])) return no(k);
    if (!HEX.test(p.corpusSha256) || !HEX.test(p.datasetSha256)) return no("materialSha");
    if (!readScoring(p.scoring)) return no("scoring");
    if (p.judge !== null) return no("judge");
    if (!positive(p.runsPerCase)) return no("runsPerCase");
    // The selection is the one asked for: its mode by the way, the ids asked for as sent, the limit as sent.
    const s = p.selection, way = Object.keys(MODE_OF).find(w => withCases(w) === Object.hasOwn(body, "caseIds") && withLimit(w) === Object.hasOwn(body, "limit"));
    if (!keysAre(s, SELECTION_KEYS)) return no("selectionKeys");
    if (s.mode !== MODE_OF[way]) return no("selectionMode");
    if (!same(s.requestedCaseIds, body.caseIds || [])) return no("selectionRequested");
    if (s.limit !== (Object.hasOwn(body, "limit") ? body.limit : null)) return no("selectionLimit");
    const ids = s.selectedCaseIds;
    if (!Array.isArray(ids) || !ids.length || ids.some(x => !isStr(x)) || new Set(ids).size !== ids.length) return no("selectionIds");
    if (withCases(way) && ids.some(x => !body.caseIds.includes(x))) return no("selectionOutside");
    if (way === "cases" && ids.length !== body.caseIds.length) return no("selectionIds");
    if (way === "casesLimit" && ids.length !== Math.min(body.limit, body.caseIds.length)) return no("selectionIds");
    if (way === "limit" && ids.length > body.limit) return no("selectionIds");
    // The tasks: every selected case, in the selection's order, runs 1 to runsPerCase, one version and one Judge need per case.
    if (!Array.isArray(p.tasks) || p.tasks.length !== ids.length * p.runsPerCase || s.selectedResponseCount !== p.tasks.length) return no("tasks");
    for (let i = 0; i < p.tasks.length; i++) {
      const task = p.tasks[i], first = p.tasks[i - (i % p.runsPerCase)];
      if (!keysAre(task, TASK_KEYS)) return no("taskKeys");
      if (task.caseId !== ids[Math.floor(i / p.runsPerCase)] || task.runIndex !== (i % p.runsPerCase) + 1) return no("taskOrder");
      if (!isStr(task.caseVersion) || !isStr(task.responseId) || typeof task.requiresJudge !== "boolean") return no("taskFields");
      if (task.caseVersion !== first.caseVersion || task.requiresJudge !== first.requiresJudge) return no("taskCase");
    }
    if (new Set(p.tasks.map(x => x.responseId)).size !== p.tasks.length) return no("taskResponses");
    if (!HEX.test(p.planHash)) return no("planHash");
    if (p.output !== "runs/tutor-eval/" + p.planHash + "/result.json") return no("output");
    return { ok: true, planId: value.planId, plan: p };
  }

  // ---------- progress ----------
  // A progress as the contract gives it, for the plan and invocation held. prev: the last progress read for them, or
  // null; a progress may not move back (fewer completed, an earlier state, another result).
  function readProgress(value, held, prev) {
    if (!keySet(value, PROGRESS_KEYS)) return no("keys");
    if (value.protocol !== PROTOCOL || value.schemaVersion !== 1) return no("protocol");
    if (value.planHash !== held.planHash) return no("planHash");
    if (value.invocationId !== held.invocationId) return no("invocationId");
    if (!STATES.includes(value.state)) return no("state");
    if (value.total !== held.total || !count(value.completed) || value.completed > value.total) return no("counts");
    if (value.state === "completed") {
      if (typeof value.resultSha256 !== "string" || !HEX.test(value.resultSha256)) return no("resultSha256");
      if (value.completed !== value.total) return no("counts");
    } else if (value.resultSha256 !== null) return no("resultSha256");
    if (prev) {
      if (!NEXT[prev.state].includes(value.state)) return no("backwards");
      if (value.completed < prev.completed) return no("backwards");
      if (prev.state === "completed" && value.resultSha256 !== prev.resultSha256) return no("resultSha256");
    }
    return { ok: true, progress: value };
  }
  // The answer to run: the first progress of a new invocation of this plan, running, nothing done yet.
  function readStart(value, plan) {
    if (!isObj(value) || typeof value.invocationId !== "string" || !UUID.test(value.invocationId)) return no("invocationId");
    const r = readProgress(value, { planHash: plan.planHash, invocationId: value.invocationId, total: plan.tasks.length }, null);
    if (!r.ok) return r;
    if (value.state !== "running" || value.completed !== 0) return no("start");
    return r;
  }
  const terminal = state => TERMINAL.includes(state);

  // ---------- errors ----------
  // { code, known }: known when the body is exactly { error } with a code this call (or the helper) names at that status.
  function readError(op, status, text) {
    let v = null;
    try { v = JSON.parse(text); } catch { /* not JSON: the status speaks */ }
    const list = [...(ERRORS[op] || []), ...HELPER_ERRORS];
    if (keySet(v, ["error"]) && list.some(([s, c]) => s === status && c === v.error)) return { code: v.error, known: true };
    return { code: "http_" + status, known: false };
  }

  // ---------- the files a run leaves ----------
  // ledger.jsonl: one progress per line, each written whole, from running with nothing done to the completed progress
  // the helper gave; one task at a time.
  function readLedger(text, final) {
    if (typeof text !== "string" || !text.endsWith("\n")) return no("ledgerEnd");
    const lines = text.slice(0, -1).split("\n"), held = { planHash: final.planHash, invocationId: final.invocationId, total: final.total };
    let prev = null;
    for (let i = 0; i < lines.length; i++) {
      let v;
      try { v = JSON.parse(lines[i]); } catch { return no("ledgerLine"); }
      if (!keysAre(v, PROGRESS_KEYS)) return no("ledgerLine");
      const r = readProgress(v, held, prev);
      if (!r.ok) return no("ledger_" + r.rule);
      if (i === 0 ? v.state !== "running" || v.completed !== 0 : v.completed - prev.completed > 1) return no("ledgerSteps");
      prev = v;
    }
    if (!same(prev, final)) return no("ledgerLast");
    return { ok: true, lines: lines.length };
  }
  // plan.json: the confirmed plan, byte for byte as the helper wrote it.
  const readPlanFile = (text, plan) => (text === JSON.stringify(plan) ? { ok: true } : no("planFile"));
  // result.json, already parsed, against the plan and the completed progress. IN: ObservatoryInstruments (kindOf, and
  // resultRule and corpusRule, Core's validators mirrored: the result's shape, its case runs and counts, its failure
  // signals, and its scores, which must follow from the rubric results by the plan's scoring; a run with a case in error
  // has no overall or category score, never 0).
  function readResult(value, plan, final, IN) {
    if (IN.kindOf(value) !== "tutor-eval-corpus" || value.schemaVersion !== 1) return no("kind");
    for (const k of ["corpusId", "corpusVersion", "datasetId", "datasetVersion"]) if (value[k] !== plan[k]) return no(k);
    if (!same(value.evaluationSelection, plan.selection)) return no("selection");
    if (!same(value.scoring, plan.scoring)) return no("scoring");
    const e = value.evaluation;
    if (e.runId !== final.invocationId) return no("runId");
    if (e.judge !== null) return no("judge");
    if (e.datasetId !== plan.datasetId || e.datasetVersion !== plan.datasetVersion) return no("dataset");
    if (e.evaluatorVersion !== plan.evaluatorVersion) return no("evaluatorVersion");
    if (!isObj(e.scoringProvenance) || e.scoringProvenance.identity !== plan.scoringIdentity) return no("scoringIdentity");
    if (!same(e.scoringProvenance.config, plan.scoring)) return no("scoringConfig");
    if (e.runsPerCase !== plan.runsPerCase || e.caseCount !== plan.selection.selectedCaseIds.length) return no("shape");
    const cases = e.caseResults;
    if (!Array.isArray(cases) || cases.length !== plan.tasks.length || e.caseRunCount !== cases.length) return no("caseRuns");
    const by = { passed: 0, failed: 0, error: 0 };
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], task = plan.tasks[i];
      if (!isObj(c) || c.caseId !== task.caseId || c.caseVersion !== task.caseVersion || c.runIndex !== task.runIndex) return no("caseOrder");
      if (!Object.hasOwn(by, c.status)) return no("caseStatus");
      by[c.status]++;
      // No Judge: a task that needs one is unscored, by Core's own marks (B9-A); never a score, never 0.
      if (task.requiresJudge && !(c.status === "error" && c.overallScore === null && Array.isArray(c.diagnostics) && isObj(c.diagnostics[0]) &&
        c.diagnostics[0].code === "judge_unavailable")) return no("unscored");
    }
    if (e.passedCount !== by.passed || e.failedCount !== by.failed || e.errorCount !== by.error) return no("counts");
    // The result as Core's validator reads it, case runs, counts, signals and scores (B9 R01, R02), and the corpus
    // result's own fields: the same rules a folder is read by. A contradiction is never claimed.
    const rule = IN.resultRule(e);
    if (rule !== null) return no(rule.kind + " · " + rule.at);
    const corpus = IN.corpusRule(value);
    if (corpus !== null) return no("corpus · " + corpus);
    return { ok: true, counts: by };
  }

  // ---------- hashes ----------
  // SHA-256 as lowercase hex, of a string's UTF-8 bytes or of bytes, with the platform's Web Crypto (browser or Node).
  async function sha256Hex(data) {
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    const d = await root.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  const planHashOf = plan => sha256Hex(hashText(plan));

  // What a plan says before it runs: tasks, how many need a Judge (so stay unscored without one), how many are scored
  // by deterministic rules alone. Nothing here is a score.
  function planCounts(plan) {
    const judge = plan.tasks.filter(x => x.requiresJudge).length;
    return { tasks: plan.tasks.length, cases: plan.selection.selectedCaseIds.length, runsPerCase: plan.runsPerCase, judge, deterministic: plan.tasks.length - judge };
  }

  root.ObservatoryTutorEval = {
    PROTOCOL, STATES, TERMINAL, WAYS, MODE_OF, FILE_RE, PLAN_KEYS, PROGRESS_KEYS, ERRORS, HELPER_ERRORS, ERROR_CODES,
    withCases, withLimit, parseCaseIds, requestOf, hashText, readPlan, readProgress, readStart, terminal, readError,
    readLedger, readPlanFile, readResult, sha256Hex, planHashOf, planCounts,
  };
})(globalThis);
