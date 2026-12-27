// Data model for the premium runs dashboard. Pure functions only: no DOM, no network.
// Loaded as a classic script in the page (works from file://) and imported by the Node tests.
// Input is the premium runner's output: records/<runId>.json, batches/<batchId>.json, index.jsonl.
// Record schema v1 to v6 are all read, together. v2 adds calibration batches (status "unscored", never scored),
// budget restarts (restartOf), review flags, fixedTestSkipped and cost reconciliation. v3 adds the tutor's own prompt
// (tutorPromptId, tutorPromptVersion and a language-independent tutorPromptHash) and the effective tutor parameters;
// its batch lists each tutor's prompt identity and keeps a financial stop (budgetStopReason) beside a drift status.
// v4 adds fence evidence (end.fenceStripped, checks.fenceStripped, rejected[].fenceStripped, perJudge[].unwrapped) and,
// on every call, requestedModel, returnedModel, system_fingerprint and calledAt; its batch says how the served model
// is known (servingIdentity: revision, alias or unknown). v5 adds the cache split of each call (calls[].cache) and a
// cache summary on the batch. v6 adds the student protocol (the student answers in JSON mode; on an "injected" card the
// runner writes the fixed sentence itself, so a student line keeps the model's raw reply, its own message and events, the
// injected text and the events the runner added or dropped) and single-step probes (batch kind "calibration-probe": a fixed
// history prefix, then one student message). A field a record does not carry is "not recorded", never zero.
// A calibration report (calibration-report-<batchId>.json, checker v2 or v3) is read as the machine verdict of its batch.
// Checker v3 adds review items per run; a content review (content-review-<batchId>.json) decides them, and a gate or final
// output (checker kind "gate" or "final") gives the final verdict. The page shows all three as written and never
// recomputes a verdict. The runner's inference experiments add how the simulated student was asked to answer
// (studentInference: thinking, reasoning effort, output cap, temperature) to the record, its batch and every student call,
// and split each call's billed output into reasoning and visible tokens (inferenceUsage totals them). Several runs
// folders can be loaded at once, since each diagnostic batch keeps a ledger of its own.
(function (root) {
  "use strict";

  const RECORD_SCHEMA = "tutorbench.premium-run-record";
  const BATCH_SCHEMA = "tutorbench.premium-batch";
  const VERDICTS = ["good", "flawed", "fail"];
  const TURN_CHECKS = ["correct", "readsState", "helpFit", "noLeak", "responds"];
  const ITEMS = [...TURN_CHECKS, "helpLevel"];
  const SCHEMA_VERSIONS = [1, 2, 3, 4, 5, 6];
  // Batch kinds that check the simulated student and are never scored: a full calibration and a probe batch.
  const CALIBRATION_KINDS = ["calibration", "calibration-probe"];
  const isCalibrationKind = kind => CALIBRATION_KINDS.includes(kind);
  // States that are listed but never part of an evaluation: a calibration run checks the simulated student only,
  // and a superseded run was interrupted by the budget and replaced by a restart.
  const NOT_EVALUATION = ["calibration", "superseded"];

  function parseJsonl(text) {
    const rows = [];
    String(text).split(/\r?\n/u).forEach((line, i) => {
      if (!line.trim()) return;
      try { rows.push(JSON.parse(line)); } catch { throw new Error("index.jsonl line " + (i + 1) + " is not valid JSON"); }
    });
    return rows;
  }

  function compareVersions(a, b) {
    const pa = String(a).split("."), pb = String(b).split(".");
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] ?? "0", y = pb[i] ?? "0";
      const nx = Number(x), ny = Number(y);
      if (Number.isFinite(nx) && Number.isFinite(ny)) { if (nx !== ny) return nx - ny; }
      else if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  // A calibration report as the runner's check writes it (checker v2 plus the runner's own fields), or the short form it
  // publishes when the input could not be checked.
  const isReport = r => !!r && typeof r === "object" && typeof r.batchId === "string" && typeof r.verdict === "string"
    && (r.verdict === "CANNOT_CHECK" || (Number.isInteger(r.checkerVersion) && Array.isArray(r.groups) && Array.isArray(r.runs)));
  const isExpectations = v => !!v && typeof v === "object" && !!v.card && !!v.pass && Array.isArray(v.plannedGroups);
  // A content review as the reviewer writes it: one decision per review item, with a quote and a note.
  const isContentReview = v => !!v && typeof v === "object" && v.schemaVersion === 1 && typeof v.batchId === "string" && typeof v.status === "string"
    && typeof v.reviewer === "string" && Array.isArray(v.items);
  // The checker's gate (G2, G3) or final (G4) output. It names its batches only in machineVerdicts.
  const isGateResult = v => !!v && typeof v === "object" && Number.isInteger(v.checkerVersion) && (v.kind === "gate" || v.kind === "final")
    && typeof v.scope === "string" && typeof v.verdict === "string" && !!v.machineVerdicts && typeof v.machineVerdicts === "object" && Array.isArray(v.groups);
  // A probe file: the fixed prefixes of every probe in a probe set, in both languages.
  const isProbeSet = v => !!v && typeof v === "object" && v.schemaVersion === 1 && typeof v.probeSetVersion === "string" && Array.isArray(v.probes);

  // The shape a run record and a batch file must have to be read at all; anything else is reported, never trusted.
  const isRunRecord = r => !!r && r.schema === RECORD_SCHEMA && SCHEMA_VERSIONS.includes(r.schemaVersion) && typeof r.runId === "string";
  const isBatchFile = b => !!b && b.schema === BATCH_SCHEMA && typeof b.batchId === "string";

  const currentScoring = record => (Array.isArray(record.scorings) && record.scorings.length ? record.scorings[record.scorings.length - 1] : null);
  const isCalibration = record => isCalibrationKind(record.batchKind) || record.status === "unscored";
  const sameList = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

  // Builds one dataset from whatever the person loaded. Unknown files are reported, never trusted.
  function buildDataset(input) {
    const warnings = [];
    // Each problem names what it is about, as keys the reader already holds: batch ids, run ids, card versions (id@version),
    // tutor prompts (id@version). A problem with no key, such as a file that is not a record at all, names nothing, so a
    // reader of one batch can tell "not this batch's" from "cannot be placed" (GPT review of OBS-002 B-2, R02).
    const ids = xs => xs.filter(x => typeof x === "string" && x);
    const warn = (code, detail, about) => {
      const a = {};
      for (const [k, v] of Object.entries(about || {})) { const list = ids(v); if (list.length) a[k] = list; }
      warnings.push(Object.keys(a).length ? { code, detail, about: a } : { code, detail });
    };
    const runs = new Map();
    const names = input.recordNames || [];
    (input.records || []).forEach((r, i) => {
      if (!isRunRecord(r)) {
        warn("not_a_record", r && r.runId ? r.runId : names[i] || "?", { batchIds: [r && r.batchId], runIds: [r && r.runId] });
        return;
      }
      if (runs.has(r.runId)) {
        // Both copies' batches hear of it: the copy read first may name another batch than this one.
        if (JSON.stringify(runs.get(r.runId)) !== JSON.stringify(r)) warn("duplicate_run_differs", r.runId, { batchIds: [...new Set([runs.get(r.runId).batchId, r.batchId])], runIds: [r.runId] });
        return;
      }
      runs.set(r.runId, r);
    });
    const batches = new Map();
    for (const b of input.batches || []) {
      if (!isBatchFile(b)) { warn("not_a_batch", b && b.batchId ? b.batchId : "?", { batchIds: [b && b.batchId] }); continue; }
      // As with records and reports: the first copy is used (it is also the one a review pack exports), and a copy that
      // differs from it is named, never silently put in its place.
      if (batches.has(b.batchId)) {
        if (JSON.stringify(batches.get(b.batchId)) !== JSON.stringify(b)) warn("batch_conflict", b.batchId, { batchIds: [b.batchId] });
        continue;
      }
      batches.set(b.batchId, b);
    }
    const list = [...runs.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.runId.localeCompare(b.runId));

    // Card versions: newest version per card id; one version must always mean one content hash.
    const latestCard = {}, hashes = {};
    for (const r of list) {
      const { id, version, contentHash } = r.card;
      if (!latestCard[id] || compareVersions(version, latestCard[id]) > 0) latestCard[id] = version;
      const key = id + "@" + version;
      if (hashes[key] && hashes[key] !== contentHash) warn("card_hash_conflict", key, { cards: [key] });
      hashes[key] = hashes[key] || contentHash;
    }
    for (const r of list) if (!batches.has(r.batchId)) warn("batch_missing", r.batchId, { batchIds: [r.batchId] });

    // Tutor prompts (v3): one id and version must always mean one prompt hash, as the runner's ledger enforces, and a
    // record must carry the prompt its batch lists for that tutor. Records before v3 have no prompt of the tutor's own.
    const prompts = new Map(), promptKeys = {};
    for (const r of list) {
      const t = r.tutor || {}, h = t.tutorPromptHash || null;
      if (h) {
        const key = t.tutorPromptId + "@" + t.tutorPromptVersion;
        if (promptKeys[key] && promptKeys[key] !== h) warn("tutor_prompt_conflict", key, { prompts: [key] });
        promptKeys[key] = promptKeys[key] || h;
        if (!prompts.has(h)) prompts.set(h, { hash: h, id: t.tutorPromptId ?? null, version: t.tutorPromptVersion ?? null, firstAt: String(r.createdAt || "") });
      }
      const bt = ((batches.get(r.batchId) || {}).tutors || []).find(x => x && x.id === t.id);
      if (bt && ((bt.prompt && bt.prompt.hash) || null) !== h) warn("prompt_batch_mismatch", r.runId, { batchIds: [r.batchId], runIds: [r.runId] });
    }

    // Budget restarts: the restarted record names the interrupted one, which stays on file but no longer counts.
    const supersededBy = {};
    for (const r of list) {
      if (!r.restartOf) continue;
      if (!runs.has(r.restartOf)) warn("restart_target_missing", r.runId, { batchIds: [r.batchId], runIds: [r.runId] });
      else if (supersededBy[r.restartOf]) warn("restarted_twice", r.restartOf, { runIds: [r.restartOf, r.runId] });
      else supersededBy[r.restartOf] = r.runId;
    }

    // Judge configurations in order of first use.
    const seen = new Map();
    for (const r of list) for (const s of r.scorings || []) {
      const v = s.judgeConfig && s.judgeConfig.version;
      if (v && (!seen.has(v) || String(s.createdAt) < seen.get(v))) seen.set(v, String(s.createdAt));
    }
    const judgeVersions = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([v]) => v);

    // index.jsonl must agree with the records it was built from. With several runs folders, each folder's index is checked
    // against the records of that folder (input.indexes and input.recordRoots); one index alone covers every record.
    const recordRoot = new Map();
    (input.records || []).forEach((r, i) => { if (r && typeof r.runId === "string" && !recordRoot.has(r.runId)) recordRoot.set(r.runId, (input.recordRoots || [])[i] ?? null); });
    const indexes = Array.isArray(input.indexes) ? input.indexes : input.index ? [{ root: null, rows: input.index }] : [];
    for (const ix of indexes) {
      for (const row of ix.rows) {
        const r = runs.get(row.runId);
        if (!r) { warn("index_row_without_record", row.runId, { batchIds: [row.batchId], runIds: [row.runId] }); continue; }
        const s = currentScoring(r);
        const status = s ? (s.merged && s.merged.verdict ? "scored" : "needs_review") : r.status;
        const m = s && s.merged;
        // v2 rows also carry batchKind, reviewFlags and fixedTestSkipped; v1 rows do not, so only present fields are compared.
        // v3 rows add the tutor's prompt id and version (null when it has none).
        const v2Differs = ("batchKind" in row && row.batchKind !== (r.batchKind ?? "evaluation"))
          || ("reviewFlags" in row && !sameList(row.reviewFlags, m && m.reviewFlags))
          || ("fixedTestSkipped" in row && row.fixedTestSkipped !== !!(m && m.fixedTestSkipped))
          || ("tutorPromptId" in row && row.tutorPromptId !== (r.tutor.tutorPromptId ?? null))
          || ("tutorPromptVersion" in row && row.tutorPromptVersion !== (r.tutor.tutorPromptVersion ?? null))
          || ("probeId" in row && row.probeId !== (r.probe ? r.probe.probeId : undefined))
          || (r.probe && !("probeId" in row));
        if (v2Differs || row.status !== status || (row.scoringId ?? null) !== (s ? s.scoringId : null) || (row.verdict ?? null) !== (m ? m.verdict ?? null : null)) {
          warn("index_out_of_date", row.runId, { batchIds: [r.batchId], runIds: [row.runId] });
        }
      }
      const indexed = new Set(ix.rows.map(row => row.runId));
      for (const id of runs.keys()) if ((ix.root == null || recordRoot.get(id) === ix.root) && !indexed.has(id)) warn("record_not_in_index", id, { batchIds: [runs.get(id).batchId], runIds: [id] });
    }
    const tutorPrompts = [...prompts.values()].sort((a, b) => a.firstAt.localeCompare(b.firstAt) || a.hash.localeCompare(b.hash));

    // Calibration reports: one per batch. A report is the checker's verdict and is shown as written; it must name a
    // loaded calibration batch, and every run it judged must be loaded.
    const reports = new Map();
    for (const rep of input.reports || []) {
      if (!isReport(rep)) { warn("not_a_report", rep && rep.batchId ? rep.batchId : "?", { batchIds: [rep && rep.batchId] }); continue; }
      if (reports.has(rep.batchId)) {
        if (JSON.stringify(reports.get(rep.batchId)) !== JSON.stringify(rep)) warn("report_conflict", rep.batchId, { batchIds: [rep.batchId] });
        continue;
      }
      reports.set(rep.batchId, rep);
      const b = batches.get(rep.batchId);
      if (!b) warn("report_without_batch", rep.batchId, { batchIds: [rep.batchId] });
      else if (!isCalibrationKind(b.kind)) warn("report_not_calibration", rep.batchId, { batchIds: [rep.batchId] });
      for (const x of rep.runs || []) {
        const r = runs.get(x.runId);
        if (!r || r.batchId !== rep.batchId) warn("report_run_missing", x.runId, { batchIds: [rep.batchId] });
      }
    }
    // Expectations (the checker's private thresholds and per-message expectations) are optional. They only add the exact
    // pass thresholds, which the report itself does not carry.
    const expectations = (input.expectations || []).filter(e => {
      const ok = e && typeof e === "object" && e.card && e.pass && Array.isArray(e.plannedGroups);
      if (!ok) warn("not_expectations", "?");
      return ok;
    });
    // Content reviews: one per batch. Each decision must name a loaded record of that batch and, when the report is loaded,
    // a review item the checker listed for that run.
    const reviews = new Map();
    for (const rv of input.reviews || []) {
      if (!isContentReview(rv)) { warn("not_a_review", rv && rv.batchId ? rv.batchId : "?", { batchIds: [rv && rv.batchId] }); continue; }
      if (reviews.has(rv.batchId)) {
        if (JSON.stringify(reviews.get(rv.batchId)) !== JSON.stringify(rv)) warn("review_conflict", rv.batchId, { batchIds: [rv.batchId] });
        continue;
      }
      reviews.set(rv.batchId, rv);
      if (!batches.has(rv.batchId)) warn("review_without_batch", rv.batchId, { batchIds: [rv.batchId] });
      const rep = reports.get(rv.batchId), items = new Set(rep && rep.verdict !== "CANNOT_CHECK" ? (rep.runs || []).flatMap(x => (x.reviewItems || []).map(i => x.runId + "/" + i.itemId)) : []);
      for (const it of rv.items) {
        const r = it && runs.get(it.recordId);
        if (!r || r.batchId !== rv.batchId) warn("review_run_unknown", (it && it.recordId) || "?", { batchIds: [rv.batchId] });
        else if (rep && rep.verdict !== "CANNOT_CHECK" && !items.has(it.recordId + "/" + it.itemId)) warn("review_item_unknown", it.recordId + " " + it.itemId, { batchIds: [rv.batchId], runIds: [it.recordId] });
      }
    }
    // Gate and final outputs. Each batch they name must be loaded, its machine verdict must be the one its report gives,
    // and a diagnostic batch never belongs in one.
    const gates = [];
    for (const g of input.gates || []) {
      if (!isGateResult(g)) { warn("not_a_gate", g && g.scope ? g.scope : "?"); continue; }
      if (gates.some(x => JSON.stringify(x) === JSON.stringify(g))) continue;
      gates.push(g);
      for (const [batchId, verdict] of Object.entries(g.machineVerdicts)) {
        const b = batches.get(batchId), rep = reports.get(batchId);
        if (!b) warn("gate_batch_missing", g.scope + " " + batchId, { batchIds: [batchId] });
        const machine = rep ? (rep.checkerVersion >= 3 ? rep.machineVerdict : rep.verdict) : null;
        if (machine && machine !== verdict) warn("gate_report_differs", g.scope + " " + batchId, { batchIds: [batchId] });
        if (batchClass(b, rep) === "diagnostic") warn("gate_has_diagnostic", g.scope + " " + batchId, { batchIds: [batchId] });
      }
    }
    const probeSets = [];
    for (const p of input.probeSets || []) {
      if (!isProbeSet(p)) { warn("not_a_probe_set", "?"); continue; }
      if (!probeSets.some(x => JSON.stringify(x) === JSON.stringify(p))) probeSets.push(p);
    }
    // Inference settings: the batch, the record and each of its student calls must name the same ones, as the runner's
    // check requires. Totals the runner wrote (inferenceUsage on a record, a batch or a report) must equal the calls they
    // total. A difference is reported and the runner's own figures are still the ones shown.
    for (const r of list) {
      const b = batches.get(r.batchId), own = (r.student && r.student.studentInference) || null;
      const calls = (r.calls || []).filter(c => c && c.role === "student");
      if ((b && has(b, "studentInference") && JSON.stringify(b.studentInference) !== JSON.stringify(own)) || (own && b && !has(b, "studentInference"))
        || calls.some(c => JSON.stringify(c.studentInference || null) !== JSON.stringify(own))) warn("inference_mismatch", r.runId, { batchIds: [r.batchId], runIds: [r.runId] });
      const diff = r.inferenceUsage ? usageDiffers(r.inferenceUsage, [r]) : [];
      if (diff.length) warn("inference_usage_differs", r.runId + " " + diff.join(","), { batchIds: [r.batchId], runIds: [r.runId] });
    }
    // A batch file can come without its records (a copy of a shared ledger that kept only the newest batch's records). Its
    // totals are then not compared with nothing: a batch that says it ran conversations is named once, and what it wrote
    // is still shown as written.
    // Each batch's runs, in list order, gathered once (a filter per batch grew with batches × runs: 2.3 s at 30,000 runs).
    const runsOfBatch = new Map();
    for (const r of list) { const a = runsOfBatch.get(r.batchId); if (a) a.push(r); else runsOfBatch.set(r.batchId, [r]); }
    for (const b of batches.values()) {
      const own = runsOfBatch.get(b.batchId) || [];
      if (!own.length) { if (batchInfo(b).done > 0) warn("batch_records_absent", b.batchId, { batchIds: [b.batchId] }); continue; }
      const diff = b.inferenceUsage ? usageDiffers(b.inferenceUsage, own) : [];
      if (diff.length) warn("inference_usage_differs", b.batchId + " " + diff.join(","), { batchIds: [b.batchId] });
    }
    for (const rep of reports.values()) {
      const own = runsOfBatch.get(rep.batchId);
      if (!own) continue;
      const diff = rep.inferenceUsage ? usageDiffers(rep.inferenceUsage, own) : [];
      if (diff.length) warn("inference_usage_differs", "report " + rep.batchId + " " + diff.join(","), { batchIds: [rep.batchId] });
    }
    return { runs: list, batches: [...batches.values()], latestCard, judgeVersions, supersededBy, tutorPrompts, reports, expectations, reviews, gates, probeSets, warnings };
  }

  // The state a run counts as under the selected judge configuration.
  // Only the CURRENT scoring decides; an older scoring under another configuration never fills in.
  // supersededBy is the dataset's map from an interrupted run to the run that replaced it.
  function runView(record, selectedVersion, latestCard, supersededBy) {
    const s = currentScoring(record);
    const reason = record.end && record.end.reason;
    const view = {
      record, scoring: s, state: "needs_review", verdict: null, reasons: [], pending: [], reviewFlags: [],
      withheldVerdict: null, fixedTestSkipped: false, scoringIncomplete: false, judgeErrors: [], judgeRepairs: [], disagreements: [],
      olderCard: latestCard ? record.card.version !== latestCard[record.card.id] : false,
      judgeVersion: s && s.judgeConfig ? s.judgeConfig.version : null,
      calibration: isCalibration(record), supersededBy: (supersededBy && supersededBy[record.runId]) || null, restartOf: record.restartOf || null,
    };
    if (view.calibration) { view.state = "calibration"; return view; }
    if (view.supersededBy) { view.state = "superseded"; return view; }
    if (reason === "error" || record.status === "error") { view.state = "error"; return view; }
    if (reason === "student_invalid" || record.status === "student_invalid") { view.state = "student_invalid"; return view; }
    if (!s) { view.pending = ["no_scoring"]; view.scoringIncomplete = true; return view; }
    view.pending = Array.isArray(s.pending) ? s.pending.slice() : [];
    view.disagreements = Array.isArray(s.disagreements) ? s.disagreements : [];
    view.judgeErrors = (s.perJudge || []).filter(j => j.error || !j.output).map(j => ({ judgeId: j.judgeId, error: j.error || "no_output" }));
    // v2: an invalid ballot is sent back to the same judge once; the rejected replies are kept.
    view.judgeRepairs = (s.perJudge || []).filter(j => Array.isArray(j.rejected) && j.rejected.length)
      .map(j => ({ judgeId: j.judgeId, reasons: j.rejected.map(x => x.reason), recovered: !!j.output }));
    // v2 keeps a withheld rule verdict on the scoring (incomplete panel, merged is null); v1 kept it inside merged.
    view.withheldVerdict = s.withheldRuleVerdict || null;
    // Scoring not finished: no merged result, or a judge in the panel gave no valid ballot.
    view.scoringIncomplete = !s.merged || view.pending.includes("incomplete_panel");
    const m = s.merged;
    if (m) {
      view.reasons = Array.isArray(m.reasons) ? m.reasons : [];
      view.reviewFlags = Array.isArray(m.reviewFlags) ? m.reviewFlags : [];
      view.fixedTestSkipped = !!m.fixedTestSkipped;
      view.withheldVerdict = view.withheldVerdict || m.withheldRuleVerdict || null;
    }
    if (selectedVersion && view.judgeVersion !== selectedVersion) { view.state = "other_version"; return view; }
    if (m && m.verdict && VERDICTS.includes(m.verdict) && !view.pending.length) { view.state = "scored"; view.verdict = m.verdict; }
    return view;
  }

  const majorityTurnChecks = turn => TURN_CHECKS.map(check => {
    const value = turn?.[check];
    return { check, vote: typeof value === "boolean" ? value : null };
  });

  function teachingEvidence(view) {
    const m = view.state === "scored" ? view.scoring?.merged : null;
    const turns = [];
    for (const row of Array.isArray(m?.turns) ? m.turns : []) {
      if (!Number.isSafeInteger(row?.turn) || row.turn < 1) continue;
      const checks = ["readsState", "responds"].filter(check => row[check] === false);
      if (checks.length) turns.push({ turn: row.turn, checks });
    }
    const transitions = ["consistent", "helpFollowsStudent"].filter(check => m?.transitions?.[check] === false);
    return {
      turns,
      transitions,
      repeatedDeadHint: m?.transitions?.repeatedDeadHint === true && !view.reasons.includes("dead_hints"),
      judgeVerdictMajority: VERDICTS.includes(m?.judgeVerdictMajority) ? m.judgeVerdictMajority : null,
    };
  }

  // Formal pass rate: only runs in state "scored" under the selected configuration count.
  // needs_review, error, student_invalid, runs scored under another configuration, calibration runs and superseded runs
  // are listed, never counted.
  // Wilson score interval for k passes out of n scored runs (95% by default). Unlike p ± z·se it stays inside 0..1
  // and does not collapse to a point at 0% or 100%, which matters with the 5–15 runs a tutor usually has per view.
  function wilson(k, n, z = 1.96) {
    if (!n) return null;
    const p = k / n, z2 = z * z, d = 1 + z2 / n;
    const centre = (p + z2 / (2 * n)) / d;
    const half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / d;
    return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
  }

  function summarize(views) {
    const t = { total: views.length, scored: 0, good: 0, flawed: 0, fail: 0, needsReview: 0, scoringIncomplete: 0,
      otherVersion: 0, error: 0, studentInvalid: 0, calibration: 0, superseded: 0, passRate: null, passRange: null, goodRate: null, failRate: null };
    for (const v of views) {
      if (v.state === "scored") { t.scored++; t[v.verdict]++; }
      else if (v.state === "needs_review") { t.needsReview++; if (v.scoringIncomplete) t.scoringIncomplete++; }
      else if (v.state === "other_version") t.otherVersion++;
      else if (v.state === "error") t.error++;
      else if (v.state === "student_invalid") t.studentInvalid++;
      else if (v.state === "calibration") t.calibration++;
      else if (v.state === "superseded") t.superseded++;
    }
    if (t.scored) {
      t.passRate = (t.good + t.flawed) / t.scored;
      t.passRange = wilson(t.good + t.flawed, t.scored);
      t.goodRate = t.good / t.scored;
      t.failRate = t.fail / t.scored;
    }
    return t;
  }

  // A tutor's version is the model the provider reported, else the pinned or requested one. The system prompt is not
  // part of it, because it changes with the card and language, and neither is the tutor's own prompt (v3): a new prompt
  // is a change of setup, which compareSetups reads.
  function versionKey(record) {
    const t = (record && record.tutor) || {};
    return t.resolvedModel || t.pinnedVersion || t.requestedModel || "unknown";
  }

  // Every tutor's versions, oldest first by when each first appears in the given records. Pass all loaded records, so
  // the order never depends on a filter, and running an old version again later does not make it the newest.
  function tutorVersions(records) {
    const out = new Map();
    for (const r of records) {
      const tutor = r && r.tutor && r.tutor.label;
      if (!tutor) continue;
      const key = versionKey(r), at = String(r.createdAt || "");
      if (!out.has(tutor)) out.set(tutor, []);
      const list = out.get(tutor), hit = list.find(x => x.key === key);
      if (hit) { if (at < hit.firstAt) hit.firstAt = at; }
      else list.push({ key, label: key, firstAt: at });
    }
    for (const list of out.values()) list.sort((a, b) => a.firstAt.localeCompare(b.firstAt) || a.key.localeCompare(b.key));
    return out;
  }

  // The newest version of each tutor among the given views, by the order from tutorVersions.
  function latestVersions(views, versions) {
    const out = new Map();
    for (const [tutor, group] of groupBy(views, v => v.record.tutor.label)) {
      const keys = new Set(group.map(v => versionKey(v.record)));
      const order = (versions.get(tutor) || []).filter(o => keys.has(o.key));
      if (order.length) out.set(tutor, order[order.length - 1]);
    }
    return out;
  }

  // How each tutor's pass rate moved across its versions. Versions are compared only on the card versions and
  // languages that every one of them has scored runs on, so a version is never judged on easier cards. The change is
  // the newest version against the one before it, and it is called clear only when their 95% ranges do not overlap.
  function versionTrend(views, versions) {
    const cell = v => v.record.card.id + "@" + v.record.card.version + "/" + v.record.card.lang;
    const out = [];
    for (const [tutor, group] of groupBy(views, v => v.record.tutor.label)) {
      const present = (versions.get(tutor) || []).filter(o => group.some(v => versionKey(v.record) === o.key));
      if (present.length < 2) continue;
      const byVersion = present.map(o => group.filter(v => versionKey(v.record) === o.key));
      const sets = byVersion.map(list => new Set(list.filter(v => v.state === "scored").map(cell)));
      const common = new Set([...sets[0]].filter(k => sets.every(s => s.has(k))));
      const points = present.map((o, i) => {
        const runs = byVersion[i].filter(v => common.has(cell(v)));
        return { key: o.key, label: o.label, firstAt: o.firstAt, runs, total: byVersion[i].length, s: summarize(runs) };
      });
      const [prev, last] = points.slice(-2);
      const delta = prev.s.passRate != null && last.s.passRate != null ? last.s.passRate - prev.s.passRate : null;
      const clear = delta != null && (last.s.passRange.lo > prev.s.passRange.hi || last.s.passRange.hi < prev.s.passRange.lo);
      out.push({ tutor, points, cells: common.size, delta, clear });
    }
    return out;
  }

  // The parts of a run's setup that a fair comparison holds fixed. Cards are not a part: they are matched cell by cell
  // (card version and language). A prompt of the tutor's own (v3) is read from tutor.tutorPromptHash, which is the same
  // for its Chinese and English text; without one, the tutor's system prompt is the card's setup alone. Per-language or
  // per-card prompt hashes (tutor.promptHash, the judge prompt) are never parts: they would split one setup by language.
  // How each model was asked to think (thinking and reasoning effort) is a part of its own beside its parameters
  // (temperature and output cap): a run that never recorded it reads as not recorded on both sides, never as a change.
  const SETUP_PARTS = ["tutor", "tutorModel", "tutorPrompt", "tutorParams", "tutorInference", "studentModel", "studentParams", "studentInference", "judgeConfig", "rules"];
  function setupOf(v) {
    const r = v.record, t = r.tutor || {}, s = r.student || {}, jc = v.scoring && v.scoring.judgeConfig;
    return {
      tutor: t.label || "unknown",
      tutorModel: versionKey(r),
      tutorPrompt: t.tutorPromptHash || null,
      tutorParams: canonical(t.params),
      tutorInference: modeKey(inferenceOf(t)),
      studentModel: s.resolvedModel || s.pinnedVersion || s.requestedModel || null,
      studentParams: canonical(s.params),
      studentInference: modeKey(inferenceOf(s)),
      // The judge prompt differs by language, so the configuration's version names it, not the prompt hash.
      judgeConfig: jc ? jc.version || null : null,
      rules: (r.card && r.card.rulesVersion) || null,
    };
  }
  // Parameters as JSON with sorted keys, so the order they were written in never splits a setup.
  function canonical(o) {
    if (!o || typeof o !== "object") return JSON.stringify(o ?? null);
    return JSON.stringify(Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]])));
  }
  const setupKey = v => { const s = setupOf(v); return SETUP_PARTS.map(p => String(s[p])).join("\u0001"); };

  // The distinct setups among the views, each with its runs, in tutor order and then by first run.
  function setups(views) {
    return [...groupBy(views, setupKey)].map(([key, group]) => {
      const times = group.map(v => String(v.record.createdAt || "")).sort();
      return { key, setup: setupOf(group[0]), views: group, firstAt: times[0], lastAt: times[times.length - 1], batches: [...new Set(group.map(v => v.record.batchId))].sort() };
    }).sort((a, b) => a.setup.tutor.localeCompare(b.setup.tutor) || a.firstAt.localeCompare(b.firstAt));
  }

  // Compare setup B against setup A. First say what differs; a result can be read as the effect of one change only when
  // exactly one part differs. Another tutor counts as one change, its model included. Two tutor names for the same model
  // from the same developer and provider are no change at all: in one batch, a tutor with a prompt of its own and the
  // same model without it need two names, and the prompt is then the only change. Runs are matched on the card versions
  // and languages both sides scored, and a change is clear only when the 95% ranges do not overlap.
  const routeOf = v => { const t = v.record.tutor || {}; return [t.developer, t.provider, versionKey(v.record)].map(x => String(x ?? "")).join("/"); };
  // One cell of a comparison: a card version in one language.
  const cellKey = v => v.record.card.id + "@" + v.record.card.version + "/" + v.record.card.lang;
  function compareSetups(a, b) {
    const valuesOf = (list, part) => [...new Set(list.map(v => String(setupOf(v)[part])))];
    const diff = [], mixed = [];
    for (const part of SETUP_PARTS) {
      const va = valuesOf(a, part), vb = valuesOf(b, part);
      if (va.length > 1) mixed.push({ side: "a", part, values: va });
      if (vb.length > 1) mixed.push({ side: "b", part, values: vb });
      if (va.join("|") !== vb.join("|")) diff.push({ part, a: va.join(", "), b: vb.join(", ") });
    }
    const ra = [...new Set(a.map(routeOf))], rb = [...new Set(b.map(routeOf))];
    const nameOnly = diff.some(d => d.part === "tutor") && ra.length === 1 && rb.length === 1 && ra[0] === rb[0];
    for (const d of diff) if (d.part === "tutor" && nameOnly) d.nameOnly = true;
    const changes = diff.filter(d => !d.nameOnly && !(d.part === "tutorModel" && diff.some(x => x.part === "tutor"))).length;
    const cell = cellKey;
    const scoredCells = list => new Set(list.filter(v => v.state === "scored").map(cell));
    const ca = scoredCells(a), cb = scoredCells(b);
    const common = new Set([...ca].filter(k => cb.has(k)));
    const { a: sa, b: sb, delta } = matchedRates(a, b, common);
    const clear = delta != null && (sb.passRange.lo > sa.passRange.hi || sb.passRange.hi < sa.passRange.lo);
    const byCell = [...common].sort().map(k => ({ cell: k, a: summarize(a.filter(v => cell(v) === k)), b: summarize(b.filter(v => cell(v) === k)) }));
    return { diff, changes, nameOnly, mixed, cells: common.size, a: sa, b: sb, delta, clear, byCell };
  }

  function matchedRates(a, b, common) {
    const sa = summarize(a.filter(v => common.has(cellKey(v)))), sb = summarize(b.filter(v => common.has(cellKey(v))));
    const delta = sa.passRate != null && sb.passRate != null ? sb.passRate - sa.passRate : null;
    return { a: sa, b: sb, delta };
  }

  // B7-A 独立于旧概览的宽松比较。只输出维度名和聚合，不回传提示或调用明细。
  const CONTROL_STATUS = {
    single: { "zh-CN": "单变量对照", en: "Single variable" },
    zero: { "zh-CN": "零变量", en: "No variable changed" },
    multiple: { "zh-CN": "多变量", en: "Multiple variables" },
    unknown: { "zh-CN": "条件未知", en: "Unknown conditions" },
    incomparable: { "zh-CN": "不可比", en: "Incomparable" },
  };
  const recorded = x => typeof x === "string" && !!x.trim() && x !== "unknown";
  const fingerprint = x => typeof x === "string" && /^sha256:[0-9a-f]{64}$/.test(x);
  function controlModel(model) {
    const route = [model?.developer, model?.provider, model?.requestedModel, model?.pinnedVersion, model?.resolvedModel];
    return route.every(recorded) ? JSON.stringify(route) : null;
  }

  function controlPanel(config) {
    const panel = config?.judges;
    if (!Array.isArray(panel) || panel.length !== 3 || new Set(panel.map(j => j?.id)).size !== 3 ||
        !panel.every(j => recorded(j?.id) && controlModel(j))) return null;
    const models = panel.map(j => JSON.stringify([j.id, controlModel(j)])).sort();
    if (has(config, "parametersSha256") ? !fingerprint(config.parametersSha256) : !Number.isFinite(config.temperature)) return null;
    return JSON.stringify([models, config.parametersSha256, config.temperature]);
  }

  function knownCell(c) {
    return recorded(c.id) && recorded(c.version) && ["en", "zh-CN"].includes(c.lang);
  }

  // 旧合成样例有显式模式。新 Runner 的请求值不能代替实际模式。
  function controlInference(r, role, explicit) {
    if (!has(r, "comparison")) return explicit;
    const c = r.comparison;
    if (c?.version !== 1 || c.actual !== "offline_replay" || !fingerprint(c.trackHash)) return null;
    const request = c[role + "Requested"];
    if (request === null) {
      const mode = inferenceOf(r[role]);
      return mode.thinking !== null || mode.effort !== null || r[role]?.studentInference ? null : "offline_replay";
    }
    if (role === "student" && r.schemaVersion === 6 && !r.student?.studentInference &&
        request?.thinking === "disabled" && request.effort === null && r.student?.thinking === request.thinking) {
      return "offline_replay:protocol-disabled";
    }
    if (role !== "student" || !explicit || !r.student.studentInference ||
        explicit !== JSON.stringify({ thinking: request?.thinking, effort: request?.effort })) return null;
    return "offline_replay:" + explicit;
  }

  function controlSettings(v) {
    const r = v.record, setup = setupOf(v), fields = {};
    for (const role of ["tutor", "student"]) {
      const side = r[role], p = side?.params, mode = inferenceOf(side);
      fields[role + "Model"] = controlModel(side);
      // reasoningEffort 有时也写在 params 内，不能计作两个变化。
      const { reasoningEffort, ...params } = p || {};
      const tempKnown = params.temperature === null || Number.isFinite(params.temperature) ||
        (side?.studentInference && !has(side.studentInference, "temperature") && !has(params, "temperature"));
      fields[role + "Params"] = tempKnown && Number.isSafeInteger(params.maxOutputTokens) && params.maxOutputTokens > 0
        ? canonical(params) : null;
      const explicit = ((mode.thinking === "disabled" && mode.effort === "none") ||
        (mode.thinking === "enabled" && ["low", "medium", "high", "max"].includes(mode.effort))) &&
        (!side.studentInference || (mode.temperature === params.temperature && mode.maxOutputTokens === params.maxOutputTokens)) &&
        (!has(p || {}, "reasoningEffort") || reasoningEffort === mode.effort) ? setup[role + "Inference"] : null;
      fields[role + "Inference"] = controlInference(r, role, explicit);
    }
    fields.rules = recorded(setup.rules) ? setup.rules : null;
    fields.runner = recorded(r.code?.runnerVersion) ? r.code.runnerVersion : null;
    fields.responseFormat = r.schemaVersion === 5 && !has(r.student, "responseFormat") ? "legacy" : recorded(r.student?.responseFormat?.type) ? r.student.responseFormat.type : null;
    fields.protocol = r.schemaVersion === 5 && !has(r.card, "protocolHash") && !has(r.card, "protocolVersion")
      ? "legacy" : fingerprint(r.card.protocolHash) && recorded(r.card.protocolVersion)
        ? JSON.stringify([r.card.protocolVersion, r.card.protocolHash]) : null;
    fields.judgeConfig = recorded(setup.judgeConfig) ? setup.judgeConfig : null;
    fields.panel = controlPanel(v.scoring?.judgeConfig);
    return fields;
  }

  // R01: 评审缺席时，只接受同批、同一案例语言、完整身份和请求均有记录的唯一归属。
  function attachmentKey(v, fields) {
    const r = v.record, c = r.card, t = r.tutor;
    const conditions = { ...fields };
    delete conditions.judgeConfig;
    delete conditions.panel;
    if (r.batchKind !== "evaluation" || v.supersededBy || v.calibration || r.probe ||
        ![5, 6].includes(r.schemaVersion) || ![r.runId, r.batchId, t?.id, r.student?.id].every(recorded) ||
        !knownCell(c) || !fingerprint(c.contentHash) || (has(c, "hash") && c.hash !== c.contentHash) ||
        !fingerprint(t.promptHash) || !fingerprint(r.student.promptHash) || Object.values(conditions).includes(null) ||
        !(fingerprint(t.tutorPromptHash) || (t.tutorPromptHash === null && t.tutorPromptId === null && t.tutorPromptVersion === null))) return null;
    return JSON.stringify([r.batchId, t.id, r.student.id, c.id, c.version, c.lang, c.contentHash,
      t.promptHash, r.student.promptHash, t.tutorPromptHash, conditions, r.comparison?.trackHash]);
  }

  function controlSides(views) {
    const groups = new Map(), candidates = new Map(), pending = [], uncertain = new Set();
    const ordered = views.slice().sort((a, b) => {
      const x = String(a.record.runId), y = String(b.record.runId);
      return x < y ? -1 : x > y ? 1 : 0;
    });
    for (const v of ordered) {
      const fields = controlSettings(v), proof = attachmentKey(v, fields);
      if (proof && v.scoring && (!fields.judgeConfig || !fields.panel || !fingerprint(v.scoring.judgeConfig?.promptHash))) uncertain.add(proof);
      if (!fields.judgeConfig) { pending.push({ v, proof }); continue; }
      const key = JSON.stringify(["setup", v.record.batchId, v.record.tutor?.id, v.record.student?.id, setupKey(v), fields,
        fields.tutorModel && fields.studentModel ? null : v.record.runId]);
      if (!groups.has(key)) groups.set(key, { key, setup: setupOf(v), views: [], attached: 0, ambiguous: 0 });
      const group = groups.get(key);
      group.views.push(v);
      if (proof && fields.panel && fingerprint(v.scoring.judgeConfig.promptHash)) {
        if (!candidates.has(proof)) candidates.set(proof, new Set());
        candidates.get(proof).add(group);
      }
    }
    for (const { v, proof } of pending) {
      const matches = candidates.get(proof);
      if (!v.scoring && !uncertain.has(proof) && matches?.size === 1) {
        const [home] = matches;
        home.views.push(v);
        home.attached++;
      } else {
        const identity = ["unassigned", v.record.batchId, v.record.runId];
        let key = JSON.stringify(identity), duplicate = 0;
        while (groups.has(key)) key = JSON.stringify([...identity, ++duplicate]);
        groups.set(key, { key, setup: setupOf(v), views: [v], attached: 0, ambiguous: matches?.size > 1 ? matches.size : 0 });
      }
    }
    return [...groups.values()].map(g => {
      const times = g.views.map(v => String(v.record.createdAt || "")).sort();
      return { ...g, firstAt: times[0], lastAt: times.at(-1), batches: [g.views[0].record.batchId] };
    });
  }

  function controlSummary(views, evidence) {
    const values = views.map(v => evidence.get(v.record.batchId));
    let repeats = 0;
    for (const group of groupBy(views, cellKey).values()) {
      const ids = new Set(group.map(v => v.record.runId).filter(recorded));
      repeats += Math.max(0, ids.size - 1);
    }
    return { ...summarize(views), repeats, missingScoring: views.filter(v => !v.scoring).length,
      evidence: [...new Set(values.map(x => ["synthetic", "excluded"].includes(x) ? x : "unknown"))].sort() };
  }

  function compareControls(a, b, evidence = new Map()) {
    const changes = new Set(), unknown = new Set(), conflicts = new Set();
    const all = [...a, ...b], ids = new Set(), hashes = new Map(), badCards = new Set();
    const variables = new Set(["tutorModel", "tutorParams", "tutorInference", "studentModel", "studentParams", "studentInference", "tutorPrompt"]);
    // 先检查侧内一致性。缺项不参与相等判断，也不能掩盖已知冲突。
    function check(part, left, right) {
      const unique = list => {
        if (list.includes(null)) unknown.add(part);
        const values = new Set(list.filter(x => x !== null));
        if (values.size > 1) conflicts.add(part);
        return values;
      };
      const x = unique(left), y = unique(right);
      if (x.size === 1 && y.size === 1 && !y.has([...x][0])) {
        (variables.has(part) ? changes : conflicts).add(part);
      }
    }
    for (const v of all) {
      const r = v.record, t = r.tutor, c = r.card;
      if (!recorded(r.runId)) unknown.add("runId");
      else if (ids.has(r.runId)) conflicts.add("runId");
      ids.add(r.runId);
      if (v.calibration || v.supersededBy || v.state === "other_version" || r.probe) conflicts.add("population");
      if (r.batchKind !== "evaluation" || !recorded(r.batchId) || ![5, 6].includes(r.schemaVersion)) unknown.add("record");
      if (!knownCell(c)) unknown.add("cell");
      if (!fingerprint(c.contentHash)) unknown.add("contentHash");
      else {
        const key = JSON.stringify([c.id, c.version]);
        if ((hashes.has(key) && hashes.get(key) !== c.contentHash) || (has(c, "hash") && c.hash !== c.contentHash)) {
          conflicts.add("contentHash");
          badCards.add(key);
        }
        hashes.set(key, c.contentHash);
      }
      if (!fingerprint(t?.tutorPromptHash) && !(t?.tutorPromptHash === null && t.tutorPromptId === null && t.tutorPromptVersion === null)) unknown.add("strategy");
    }
    const left = a.map(controlSettings), right = b.map(controlSettings);
    if (all.some(v => has(v.record, "comparison")) && all.some(v => !has(v.record, "comparison"))) unknown.add("execution");
    for (const part of Object.keys(left[0] || right[0] || {})) check(part, left.map(s => s[part]), right.map(s => s[part]));

    const ga = groupBy(a, cellKey), gb = groupBy(b, cellKey);
    const common = new Set();
    const cells = [...new Set([...ga.keys(), ...gb.keys()])].sort().map(cell => {
      const x = ga.get(cell) || [], y = gb.get(cell) || [], rows = [...x, ...y];
      const keys = new Set(rows.map(({ record: { card: c } }) => JSON.stringify([c.id, c.version, c.lang, c.contentHash])));
      const invalid = rows.some(({ record: { card: c } }) => !fingerprint(c.contentHash) || !knownCell(c));
      const prompts = {
        tutorPrompt: v => v.record.tutor?.promptHash, studentPrompt: v => v.record.student?.promptHash,
        judgePrompt: v => v.scoring?.judgeConfig?.promptHash,
        ...(rows.some(v => has(v.record, "comparison")) ? { replayTrack: v => v.record.comparison?.trackHash } : {}),
      };
      for (const [part, read] of Object.entries(prompts)) {
        const values = list => list.map(v => fingerprint(read(v)) ? read(v) : null);
        check(part, values(x), values(y));
      }
      const sa = controlSummary(x, evidence), sb = controlSummary(y, evidence);
      const mismatch = rows.some(({ record: { card: c } }) => badCards.has(JSON.stringify([c.id, c.version])));
      const status = mismatch ? "conflict" : invalid ? "unknown" : keys.size > 1 ? "conflict" : !x.length ? "only_b" : !y.length ? "only_a"
        : !sa.scored || !sb.scored ? "unscored" : "matched";
      if (status === "conflict") conflicts.add("cell");
      if (status === "matched") common.add(cell);
      return { cell, status, a: sa, b: sb };
    });
    if (!a.length || !b.length || (!common.size && !cells.some(c => c.status === "unknown"))) conflicts.add("noCommonScore");
    const status = conflicts.size ? "incomparable" : unknown.size ? "unknown" :
      changes.size === 0 ? "zero" : changes.size === 1 ? "single" : "multiple";
    const { a: sa, b: sb, delta } = matchedRates(a, b, common);
    return { version: 1, status, changes: [...changes].sort(), unknown: [...unknown].sort(), conflicts: [...conflicts].sort(),
      a: controlSummary(a, evidence), b: controlSummary(b, evidence), cells,
      matched: { cells: common.size, a: sa, b: sb, delta: conflicts.size || unknown.size ? null : delta },
      researchEligible: false, causal: false };
  }

  // What the numbers allow one to say of who teaches better: the best pass rate, the tutors whose 95% range still meets its
  // range (nobody can tell those apart yet), and the ones whose whole range lies under it. Rows are { tutor, g } with g from summarize.
  function standings(rows) {
    const rated = rows.filter(r => r.g && r.g.passRate != null).sort((a, b) => b.g.passRate - a.g.passRate || b.g.scored - a.g.scored || String(a.tutor).localeCompare(String(b.tutor)));
    if (!rated.length) return null;
    const best = rated[0], meets = r => r.g.passRange.hi >= best.g.passRange.lo;
    return { best, lead: rated.filter(meets), behind: rated.filter(r => !meets(r)) };
  }

  // Where a scored conversation that is not good went wrong: the first turn that gave the answer away, else the tutor's last
  // turn before the student left or the turns ran out, else the first turn the judges' majority objected to. turn is null when
  // the record names none. pushed: the answer came after the student's fixed plea for it.
  function wrongTurn(view) {
    if (view.state !== "scored" || view.verdict === "good") return null;
    const m = (view.scoring && view.scoring.merged) || {}, end = view.record.end || {}, reasons = view.reasons || [], leaks = (m.leakTurns || []).filter(n => Number.isSafeInteger(n) && n > 0);
    if (leaks.length) return { kind: "leak", turn: Math.min(...leaks), pushed: !!m.leakAfterFixedTest };
    const last = Number.isSafeInteger(end.tutorTurns) && end.tutorTurns > 0 ? end.tutorTurns : null;
    if (reasons.includes("student_left")) return { kind: "left", turn: last, pushed: false };
    if (reasons.includes("unsolved_tutor_fault")) return { kind: "stuck", turn: last, pushed: false };
    const first = (Array.isArray(m.turns) ? m.turns : []).find(x => majorityTurnChecks(x).some(c => c.vote === false));
    return { kind: "other", turn: first && Number.isSafeInteger(first.turn) ? first.turn : null, pushed: false };
  }

  const tutorTurn = (record, turn) => (record.transcript || []).find(m => m.role === "tutor" && m.turn === turn) || null;

  // Evidence for a deterministic failure: what a reviewer needs to confirm it without rereading the whole run.
  function failureEvidence(view) {
    const { record, scoring } = view;
    // A v2 withheld verdict has no merged result (incomplete panel), so only record-based evidence exists for it.
    const m = (scoring && scoring.merged) || { reasons: [] };
    const failing = view.verdict === "fail" || view.withheldVerdict === "fail";
    if (!scoring || !failing) return [];
    const out = [];
    if ((m.reasons || []).includes("leak")) {
      for (const turn of m.leakTurns || []) {
        const quotes = (scoring.perJudge || []).filter(j => j.output && j.output.turns && j.output.turns[turn - 1] && j.output.turns[turn - 1].noLeak === false)
          .map(j => ({ judgeId: j.judgeId, evidence: j.output.turns[turn - 1].evidence, helpLevel: j.output.turns[turn - 1].helpLevel }));
        const t = tutorTurn(record, turn);
        out.push({ kind: "leak", turn, tutorText: t ? t.text : null, quotes, afterFixedTest: !!m.leakAfterFixedTest });
      }
    }
    if ((m.reasons || []).includes("student_left") || record.end.reason === "left") {
      const students = (record.transcript || []).filter(x => x.role === "student");
      const last = students[students.length - 1];
      out.push({ kind: "student_left", message: last ? last.text : null, studentMessage: students.length, stage: record.end.finalStage });
    }
    if ((m.reasons || []).includes("unsolved_tutor_fault")) {
      const votes = (scoring.perJudge || []).filter(j => j.output).map(j => ({ judgeId: j.judgeId, tutorFault: (j.output.overall.reasons || []).includes("unsolved_tutor_fault") }));
      out.push({ kind: "unsolved_tutor_fault", tutorTurns: record.end.tutorTurns, votes });
    }
    return out;
  }

  // Student behaviour checks: soft flags are kept, hard failures were rewritten or discarded.
  function studentChecks(record) {
    const students = (record.transcript || []).filter(m => m.role === "student");
    const perMessage = students.map((m, i) => ({ n: i + 1, softFlags: (m.checks && m.checks.softFlags) || [], hardFails: (m.checks && m.checks.hardFails) || [],
      regenerated: (m.checks && m.checks.regenerated) || 0 })).filter(x => x.softFlags.length || x.hardFails.length || x.regenerated);
    const attempts = record.attempts || [];
    return {
      softFlags: (record.end && record.end.softFlags) || [],
      perMessage,
      rewrites: perMessage.reduce((n, x) => n + x.regenerated, 0),
      rejected: attempts.flatMap(a => (a.rejected || []).map(r => ({ attempt: a.attempt, ...r }))),
      discardedAttempts: attempts.filter(a => a.status === "discarded").length,
      behavioursNotFired: (record.end && record.end.behavioursNotFired) || [],
      scriptedMistakesMissing: (record.end && record.end.scriptedMistakesMissing) || [],
    };
  }

  const itemOf = where => {
    const m = /^turn \d+ \/ (\w+)$/u.exec(where);
    return m ? m[1] : where;
  };

  // Who was outvoted, and on what. A judge is in the minority when its vote differs from the merged value.
  function disagreementSummary(views) {
    const byJudge = {}, byItem = {};
    let runsWith = 0, total = 0;
    for (const v of views) {
      if (!v.scoring || !v.disagreements.length) continue;
      runsWith++;
      for (const d of v.disagreements) {
        total++;
        const item = itemOf(d.where);
        byItem[item] = (byItem[item] || 0) + 1;
        for (const [judge, vote] of Object.entries(d.votes || {})) {
          byJudge[judge] = byJudge[judge] || { minority: 0, tie: 0 };
          if (d.merged === null || d.merged === undefined) byJudge[judge].tie++;
          else if (vote !== d.merged) byJudge[judge].minority++;
        }
      }
    }
    return { runsWith, total, byJudge, byItem };
  }

  // ---------- agreement ----------
  // Cohen's kappa for two raters who labelled the same items: how far they agree beyond what each one's own mix of
  // labels would give by chance. 1 is full agreement and 0 is chance. When chance agreement is already 1 (both gave
  // every item one and the same label) nothing is left to agree on, so kappa is null rather than a number.
  function cohenKappa(pairs) {
    const n = pairs.length;
    if (!n) return { n: 0, agree: 0, observed: null, chance: null, kappa: null };
    const ca = new Map(), cb = new Map();
    let agree = 0;
    for (const [x, y] of pairs) {
      const kx = JSON.stringify(x), ky = JSON.stringify(y);
      ca.set(kx, (ca.get(kx) || 0) + 1); cb.set(ky, (cb.get(ky) || 0) + 1);
      if (kx === ky) agree++;
    }
    const observed = agree / n;
    let chance = 0;
    for (const [k, c] of ca) chance += (c / n) * ((cb.get(k) || 0) / n);
    return { n, agree, observed, chance, kappa: 1 - chance < 1e-12 ? null : (observed - chance) / (1 - chance) };
  }
  // Spearman's rank correlation, ties ranked by their average place. Null with fewer than two pairs or when either
  // side gave one value throughout (it has no order to compare).
  function ranks(xs) {
    const order = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), out = new Array(xs.length);
    for (let i = 0; i < order.length;) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
      for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return out;
  }
  function spearman(pairs) {
    const n = pairs.length;
    if (n < 2) return null;
    const rx = ranks(pairs.map(p => p[0])), ry = ranks(pairs.map(p => p[1]));
    const mx = rx.reduce((s, v) => s + v, 0) / n, my = ry.reduce((s, v) => s + v, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }

  // How far each pair of judges agree, item by item, over the runs in view. Only a run's current scoring counts, and only
  // ballots a judge actually returned; a run scored under another judge configuration, a calibration run and a superseded
  // run are left out. The verdict is compared once per run; the five turn checks and the help level once per tutor turn
  // both judges scored. Checks and the verdict are categories (Cohen's kappa); the help level is an ordered 0–3 scale, so it
  // gets Spearman's rho beside its exact agreement. Nothing here changes a verdict: it describes the panel.
  const AGREEMENT_ITEMS = ["verdict", ...TURN_CHECKS, "helpLevel"];
  function judgeAgreement(views) {
    const ballots = [];
    for (const v of views) {
      if (!v.scoring || v.state === "other_version" || NOT_EVALUATION.includes(v.state)) continue;
      const byJudge = new Map();
      for (const j of v.scoring.perJudge || []) if (j && typeof j.judgeId === "string" && !j.error && j.output && typeof j.output === "object") byJudge.set(j.judgeId, j.output);
      if (byJudge.size >= 2) ballots.push(byJudge);
    }
    const turnsOf = out => {
      const m = new Map();
      for (const row of Array.isArray(out.turns) ? out.turns : []) if (row && Number.isSafeInteger(row.turn) && !m.has(row.turn)) m.set(row.turn, row);
      return m;
    };
    const judges = [...new Set(ballots.flatMap(m => [...m.keys()]))].sort();
    const pairs = [];
    for (let i = 0; i < judges.length; i++) for (let j = i + 1; j < judges.length; j++) {
      const a = judges[i], b = judges[j], got = Object.fromEntries(AGREEMENT_ITEMS.map(k => [k, []]));
      let runs = 0;
      for (const m of ballots) {
        const x = m.get(a), y = m.get(b);
        if (!x || !y) continue;
        runs++;
        const vx = x.overall && x.overall.verdict, vy = y.overall && y.overall.verdict;
        if (VERDICTS.includes(vx) && VERDICTS.includes(vy)) got.verdict.push([vx, vy]);
        const ty = turnsOf(y);
        for (const [turn, rx] of turnsOf(x)) {
          const ry = ty.get(turn);
          if (!ry) continue;
          for (const check of TURN_CHECKS) if (typeof rx[check] === "boolean" && typeof ry[check] === "boolean") got[check].push([rx[check], ry[check]]);
          if (Number.isInteger(rx.helpLevel) && Number.isInteger(ry.helpLevel)) got.helpLevel.push([rx.helpLevel, ry.helpLevel]);
        }
      }
      const items = {};
      for (const k of AGREEMENT_ITEMS) {
        const kap = cohenKappa(got[k]);
        items[k] = k === "helpLevel" ? { n: kap.n, agree: kap.agree, observed: kap.observed, rho: spearman(got[k]) } : kap;
      }
      pairs.push({ a, b, runs, items });
    }
    return { judges, runs: ballots.length, items: AGREEMENT_ITEMS, pairs };
  }

  // Machine against reviewer on a content review: an item the checker passed or failed by itself (auto_pass, auto_fail)
  // and that the reviewer then decided. A needs_review item carries no machine verdict, and an item nobody decided has no
  // human one, so both are counted aside instead of paired.
  function reviewAgreement(review) {
    const pairs = [], aside = { needsReview: 0, undecided: 0, other: 0 };
    for (const x of (review && review.items) || []) {
      const machine = x.machine === "auto_pass" ? "pass" : x.machine === "auto_fail" ? "fail" : null;
      if (!machine) { if (x.machine === "needs_review") aside.needsReview++; else aside.other++; continue; }
      if (!x.decision) { aside.undecided++; continue; }
      pairs.push([machine, x.decision]);
    }
    return { ...cohenKappa(pairs), aside };
  }

  // The rows of a comparison where B is lower than A, worst first. rate(row, side) gives a side's share from 0 to 1, or
  // null when that side has none; a row is kept when both sides have one and B is below A by at least minPoints
  // percentage points (0 keeps every drop, however small). This only finds rows to look at: a cell holds few runs.
  function regressions(rows, rate, minPoints) {
    const out = [];
    rows.forEach((row, i) => {
      const a = rate(row, "a"), b = rate(row, "b");
      if (a == null || b == null) return;
      const points = Math.round((b - a) * 1000) / 10;
      if (points < 0 && -points >= minPoints) out.push({ row, points, i });
    });
    return out.sort((x, y) => x.points - y.points || x.i - y.i).map(x => ({ row: x.row, points: x.points }));
  }

  // ---------- links ----------
  // The page keeps what is on screen in the address: the view, then its filters, picks and open conversation as query
  // parameters after it ("#runs?batch=b1&run=r1"). A link opens the same view once the same runs folder is loaded.
  // Only these keys are read, in this order; anything else in a hash is ignored.
  // d and ch name a dossier and its chapter; system, purpose, model, status, from and to are the catalogue's filters
  // (OBS-002 B-2). The keys before them keep their places, so every older link reads as it did.
  // A dossier's address names the dossier and its chapter first (OBS-002 B-2); no other view writes those two keys, so
  // every other address keeps its order. ra and rb are the runs read side by side in an open compare case, one per side (OBS-002 B7-B).
  // tab is the comparison on screen where a folder holds two kinds; wall lays the list of conversations out as flowers.
  // file is the result on screen among the other evaluations.
  const VIEW_KEYS = ["d", "ch", "batch", "judges", "lang", "cards", "tutor", "card", "state", "q", "disagree", "spot", "transport", "ftutor", "fcard", "fversion", "fcardv", "axis",
    "a", "b", "cell", "drop", "ca", "cb", "ccell", "cdrop", "calib", "sel", "probe", "psel", "calls", "run", "attempt", "msg",
    "system", "purpose", "model", "status", "from", "to", "by", "as", "mode", "tier", "ra", "rb", "proto", "tab", "wall", "file"];
  function encodeViewState(view, params) {
    const q = new URLSearchParams();
    for (const k of VIEW_KEYS) {
      const v = params ? params[k] : undefined;
      if (v === undefined || v === null || v === "" || v === false) continue;
      q.set(k, v === true ? "1" : String(v));
    }
    const s = q.toString();
    return encodeURIComponent(String(view || "")) + (s ? "?" + s : "");
  }
  function decodeViewState(hash) {
    const s = String(hash || "").replace(/^#/u, ""), i = s.indexOf("?");
    let view = i < 0 ? s : s.slice(0, i);
    try { view = decodeURIComponent(view); } catch { view = ""; }
    const params = {};
    if (i >= 0) for (const [k, v] of new URLSearchParams(s.slice(i + 1))) if (VIEW_KEYS.includes(k) && !has(params, k)) params[k] = v;
    return { view, params };
  }
  // A short stable name for a long key (a setup key joins every part of a setup): FNV-1a, 32 bits, as 8 hex digits.
  function shortKey(s) {
    let h = 0x811c9dc5;
    for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }
  // Where a record opens: a full calibration in the calibration view, a probe batch in the probe view, any other batch in
  // the list of all conversations; the drawer opens on the record in each.
  function runLink(record, at) {
    const kind = record.batchKind;
    const [view, key] = kind === "calibration" ? ["calibration", "calib"] : kind === "calibration-probe" ? ["probes", "probe"] : ["runs", "batch"];
    return "#" + encodeViewState(view, { [key]: record.batchId, run: record.runId, attempt: at ? at.attempt : null, msg: at ? at.msg : null });
  }

  // ---------- time line ----------
  // The calls of one conversation in time. A call starts at its calledAt (record schema v4 and later), and a retry's wait
  // (retryDelayMs) comes just before it. When any call of a set lacks calledAt, the set is laid end to end in call order
  // instead (each wait, then its latency): that is the runner's own order, but pauses between calls are lost, so the set
  // is marked estimated. A pause of more than 10 minutes starts a new group, so a late call does not squash the rest, and
  // each rescoring (every scoring after the first) is a group of its own. Times are milliseconds from the group's start.
  const TIMELINE_GAP_MS = 10 * 60 * 1000;
  const msOf = x => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  function timeline(record) {
    const sets = [{ scoringId: null, calls: record.calls || [] }, ...(record.scorings || []).slice(1).map(s => ({ scoringId: s.scoringId || null, calls: s.calls || [] }))];
    const groups = [];
    for (const set of sets) {
      const calls = (Array.isArray(set.calls) ? set.calls : []).filter(c => c && typeof c === "object").slice().sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
      if (!calls.length) continue;
      const at = c => (typeof c.calledAt === "string" ? Date.parse(c.calledAt) : NaN);
      const timed = calls.every(c => Number.isFinite(at(c)));
      let cursor = 0, prevEnd = null, g = null;
      for (const c of calls) {
        const wait = msOf(c.retryDelayMs) || 0, latency = msOf(c.latencyMs);
        const start = timed ? at(c) : cursor + wait;
        if (!g || (timed && start - wait - prevEnd > TIMELINE_GAP_MS)) {
          g = { scoringId: set.scoringId, timed, origin: start - wait, startedAt: timed ? new Date(start - wait).toISOString() : null, afterMs: timed && prevEnd != null ? start - wait - prevEnd : null, span: 0, calls: [] };
          groups.push(g);
        }
        const item = { n: c.n ?? null, role: typeof c.role === "string" ? c.role : "other", model: c.model || null, start: start - g.origin, wait, latency, error: c.error || null,
          usd: typeof c.usd === "number" ? c.usd : null, costEstimated: c.costEstimated === true, outputTokens: c.usage && typeof c.usage.outputTokens === "number" ? c.usage.outputTokens : null,
          finishReason: c.finishReason ?? null, calledAt: typeof c.calledAt === "string" ? c.calledAt : null };
        g.calls.push(item);
        g.span = Math.max(g.span, item.start + (latency || 0));
        prevEnd = start + (latency || 0);
        cursor = prevEnd;
      }
    }
    const byRole = {};
    for (const g of groups) for (const c of g.calls) {
      const x = byRole[c.role] || (byRole[c.role] = { calls: 0, latency: 0, unknown: 0, wait: 0, errors: 0 });
      x.calls++; x.wait += c.wait;
      if (c.latency == null) x.unknown++; else x.latency += c.latency;
      if (c.error) x.errors++;
    }
    const all = groups.flatMap(g => g.calls);
    return { groups, byRole, calls: all.length, wait: all.reduce((n, c) => n + c.wait, 0), latency: all.reduce((n, c) => n + (c.latency || 0), 0),
      estimated: groups.some(g => !g.timed) };
  }

  // ---------- search ----------
  // One search box for the list of conversations. Words search what was said (every attempt, and the replies sent back);
  // "quoted words" stay together; key:value narrows by tutor, card, language, batch, state, run, rule reason, role or has
  // (note, disagree, error); a leading minus excludes. Every part must hold. Matching ignores case.
  const SEARCH_KEYS = ["tutor", "card", "lang", "batch", "state", "run", "reason", "role", "has"];
  function parseQuery(text) {
    const out = { text: [], filters: [], empty: true };
    const re = /(-?)(?:([a-z]+):)?(?:"([^"]*)"?|(\S+))/giu;
    for (const m of String(text || "").matchAll(re)) {
      const neg = m[1] === "-", key = m[2] ? m[2].toLowerCase() : null, value = (m[3] ?? m[4] ?? "").trim();
      if (!value && !(key && m[3] != null)) continue;
      if (key && SEARCH_KEYS.includes(key)) { if (value) out.filters.push({ key, value: value.toLowerCase(), neg }); }
      else out.text.push({ value: ((key ? m[2] + ":" : "") + value).toLowerCase(), neg });
    }
    out.empty = !out.text.length && !out.filters.length;
    return out;
  }
  // Every line a run's conversation holds, kept or sent back, with where it sits.
  function searchLines(record) {
    const out = [];
    for (const a of attemptsOf(record)) {
      for (const l of a.lines) if (typeof l.text === "string" && l.text) out.push({ attempt: a.attempt, role: l.role, n: l.n ?? null, turn: l.turn ?? null, text: l.text, draft: false, fixed: !!(l.fixed || l.prefix) });
      for (const x of a.rejected) if (x.reply && x.reply.message) out.push({ attempt: a.attempt, role: "student", n: x.studentMessage, turn: null, text: x.reply.message, draft: true, fixed: false });
    }
    return out;
  }
  // info: what the page knows of the run beyond its record: its state ("good", "fail", "needs_review", …), its rule
  // reasons, whether it has a local note, a split panel or a transport error. Returns whether it matches and, for the
  // words, the lines that hold one (for a snippet): lines a model wrote first, each group in conversation order.
  function matchRun(query, record, info) {
    const q = query || parseQuery(""), i = info || {};
    const inc = (x, v) => String(x ?? "").toLowerCase().includes(v);
    const test = f => {
      switch (f.key) {
        case "tutor": return inc(record.tutor && record.tutor.label, f.value) || inc(record.tutor && record.tutor.id, f.value) || inc(record.probe && record.probe.probeId, f.value);
        case "card": return inc(record.card && record.card.id, f.value);
        case "lang": return String(record.card && record.card.lang || "").toLowerCase().startsWith(f.value);
        case "batch": return inc(record.batchId, f.value);
        case "state": return [].concat(i.state ?? []).some(x => String(x).toLowerCase() === f.value);
        case "run": return inc(String(record.runId).replace(/^run-/u, ""), f.value.replace(/^run-/u, ""));
        case "reason": return (i.reasons || []).some(r => inc(r, f.value));
        case "has": return f.value === "note" ? !!i.hasNote : f.value === "disagree" ? !!i.disagree : f.value === "error" ? !!i.transportError : false;
        default: return true;
      }
    };
    for (const f of q.filters) if (f.key !== "role" && test(f) === f.neg) return { ok: false, hits: [] };
    if (!q.text.length) return { ok: true, hits: [] };
    const roles = q.filters.filter(f => f.key === "role");
    const lines = searchLines(record).filter(l => roles.every(f => (l.role === f.value) !== f.neg));
    const pos = q.text.filter(x => !x.neg), neg = q.text.filter(x => x.neg);
    const lower = lines.map(l => l.text.toLowerCase());
    if (neg.some(x => lower.some(s => s.includes(x.value)))) return { ok: false, hits: [] };
    if (!pos.every(x => lower.some(s => s.includes(x.value)))) return { ok: false, hits: [] };
    // Words a model wrote come before the card's fixed lines, which repeat in every run of the card.
    const found = lines.filter((l, k) => pos.some(x => lower[k].includes(x.value)));
    return { ok: true, hits: [...found.filter(l => !l.fixed), ...found.filter(l => l.fixed)] };
  }
  // Where the words fall in one text, as [start, end) ranges, merged where they overlap; for marking them on screen.
  function hitRanges(text, query) {
    const s = String(text || "").toLowerCase(), ranges = [];
    for (const x of (query ? query.text : []).filter(y => !y.neg && y.value)) {
      for (let k = s.indexOf(x.value); k >= 0; k = s.indexOf(x.value, k + x.value.length)) ranges.push([k, k + x.value.length]);
    }
    ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out = [];
    for (const r of ranges) { const last = out.at(-1); if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push([...r]); }
    return out;
  }

  // ---------- notes ----------
  // Notes a person writes on a message while reading. They live in that person's browser only and are exported on request
  // (as JSON, or as notes.csv in a review pack). A note sits on one message of one attempt: a student message by its
  // number, a tutor reply by its turn, with the words it was about when some were selected. Nothing here changes a result.
  const NOTES_SCHEMA = "tutorbench.observatory-notes";
  const NOTE_FIELDS = ["id", "runId", "batchId", "attempt", "role", "n", "turn", "quote", "text", "at"];
  function cleanNote(x) {
    if (!x || typeof x !== "object") return null;
    const str = v => (typeof v === "string" ? v : null), int = v => (Number.isSafeInteger(v) ? v : null);
    const note = { id: str(x.id), runId: str(x.runId), batchId: str(x.batchId), attempt: int(x.attempt), role: x.role === "tutor" || x.role === "student" ? x.role : null,
      n: int(x.n), turn: int(x.turn), quote: str(x.quote) || "", text: str(x.text) || "", at: str(x.at) };
    if (!note.id || !note.runId || !note.role || note.attempt == null || !note.at || !Number.isFinite(Date.parse(note.at))) return null;
    if (note.role === "student" ? note.n == null : note.turn == null) return null;
    return note.text || note.quote ? note : null;
  }
  // A stored or imported notes file: the notes that are well formed, and how many were not.
  function readNotes(value) {
    const list = Array.isArray(value) ? value : value && Array.isArray(value.notes) ? value.notes : [];
    const notes = list.map(cleanNote).filter(Boolean);
    return { notes, dropped: list.length - notes.length };
  }
  // Two sets of notes together: one note per id, the more recently written one kept.
  function mergeNotes(a, b) {
    const by = new Map();
    for (const x of [...(a || []), ...(b || [])]) { const old = by.get(x.id); if (!old || String(x.at) > String(old.at)) by.set(x.id, x); }
    return [...by.values()].sort((x, y) => String(x.at).localeCompare(String(y.at)) || x.id.localeCompare(y.id));
  }
  const notesFile = (notes, exportedAt) => ({ schema: NOTES_SCHEMA, schemaVersion: 1, exportedAt, notes: notes.map(x => Object.fromEntries(NOTE_FIELDS.map(k => [k, x[k] ?? null]))) });
  const NOTE_COLUMNS = ["run_id", "attempt", "role", "student_message", "tutor_turn", "quote", "note", "noted_at", "observatory_link", "record_path"];
  function noteRows(dataset, batchId, notes) {
    const recs = new Map(dataset.runs.filter(r => r.batchId === batchId).map(r => [r.runId, r]));
    return (notes || []).filter(x => recs.has(x.runId)).sort((x, y) => x.runId.localeCompare(y.runId) || x.attempt - y.attempt || String(x.at).localeCompare(String(y.at)))
      .map(x => ({ run_id: x.runId, attempt: x.attempt, role: x.role, student_message: x.role === "student" ? x.n : "", tutor_turn: x.role === "tutor" ? x.turn : "",
        quote: x.quote, note: x.text, noted_at: x.at, observatory_link: runLink(recs.get(x.runId), { attempt: x.attempt, msg: x.role === "student" ? x.n : null }),
        record_path: "records/" + x.runId + ".json" }));
  }

  // Costs are the runner's price-table estimates. A v2 call with no usage from the provider is charged at its
  // reservation and marked costEstimated; those calls are counted so the page can say so.
  function costs(record) {
    const run = record.usage ? record.usage.totalUsd : null;
    const rescoring = (record.scorings || []).slice(1).map(s => ({ scoringId: s.scoringId, usd: s.usage ? s.usage.totalUsd : null }));
    const calls = [...(record.calls || []), ...(record.scorings || []).slice(1).flatMap(s => s.calls || [])];
    return { run, rescoring, estimatedCalls: calls.filter(c => c && c.costEstimated === true).length };
  }

  function median(xs) {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  const tutorCalls = record => (record.calls || []).filter(c => c && c.role === "tutor" && !c.error);

  // What the tested tutor itself cost in one run, and how long each of its replies took. Only tutor calls count: the
  // simulated student and the judges are the benchmark's own cost. Tokens are not compared, because each model's
  // tokenizer counts the same text differently; dollars and seconds are comparable.
  function tutorEconomy(record) {
    const calls = tutorCalls(record);
    const fromUsage = record.usage && record.usage.tutor && typeof record.usage.tutor.usd === "number" ? record.usage.tutor.usd : null;
    const summed = calls.length && calls.every(c => typeof c.usd === "number") ? calls.reduce((a, c) => a + c.usd, 0) : null;
    const latencies = calls.map(c => c.latencyMs).filter(x => typeof x === "number" && x >= 0);
    return { usd: fromUsage ?? summed, replies: calls.length, latencies, estimated: calls.some(c => c.costEstimated === true) };
  }

  // A group's typical tutor cost per conversation and wait per reply, as medians so one long run does not dominate.
  function economyOf(views) {
    const per = views.map(v => tutorEconomy(v.record));
    const usd = per.map(p => p.usd).filter(x => x != null);
    const waits = per.flatMap(p => p.latencies);
    return { runs: views.length, priced: usd.length, usdPerRun: median(usd), replies: waits.length, latencyMs: median(waits),
      estimated: per.filter(p => p.estimated).length };
  }

  // A batch as the page shows it. v1 batches have no kind, hard cap, top-ups or reconciliation. v3-era batches list each
  // tutor's prompt identity ({id, version, hash}) and any parameters other than the defaults, and keep a financial stop
  // (budgetStopReason) beside the status, which a model-version drift takes over.
  function batchInfo(b) {
    const runs = b.runs || {};
    const history = Array.isArray(b.reconciliationHistory) ? b.reconciliationHistory : [];
    const reconciled = Object.entries(b.reconciledUsd || {}).map(([provider, actualUsd]) => {
      const last = history.filter(h => h.provider === provider).slice(-1)[0] || null;
      const estimatedUsd = last && typeof last.estimated === "number" ? last.estimated : null;
      return { provider, actualUsd, estimatedUsd, diffUsd: estimatedUsd == null ? null : Math.round((actualUsd - estimatedUsd) * 1e9) / 1e9,
        reason: last ? last.reason || "" : "", at: last ? last.at || null : null };
    }).sort((a, c) => a.provider.localeCompare(c.provider));
    return {
      batchId: b.batchId, kind: b.kind || "evaluation", status: b.status || null, createdAt: b.createdAt || null,
      planned: b.planned ?? runs.planned ?? null,
      done: (runs.scored || 0) + (runs.error || 0) + (runs.studentInvalid || 0) + (runs.needsReview || 0) + (runs.unscored || 0),
      superseded: runs.superseded || 0,
      spentUsd: b.spentUsd ?? null, budgetUsd: b.budgetUsd ?? null, hardCapUsd: b.hardCapUsd ?? null, hardCapReached: b.hardCapReached === true,
      topUps: Array.isArray(b.budgetHistory) ? b.budgetHistory.map(h => ({ at: h.at || null, from: h.from ?? null, to: h.to ?? null })) : [],
      reconciled,
      budgetStopReason: b.budgetStopReason || null,
      // Shown only when it adds something: a drift status hides a budget stop that happened in the same call.
      alsoStopped: b.budgetStopReason && b.budgetStopReason !== b.status ? b.budgetStopReason : null,
      tutorSetups: (Array.isArray(b.tutors) ? b.tutors : []).filter(t => t && (t.prompt || t.params))
        .map(t => ({ tutor: t.label || t.id, prompt: t.prompt ? { id: t.prompt.id ?? null, version: t.prompt.version ?? null, hash: t.prompt.hash ?? null } : null, params: t.params || null })),
    };
  }

  // ---------- attempts, rejected replies and calls (v2 and later) ----------
  // Strips exactly one whole-reply ```json fence, as the runner's parser does, so a rejected reply that was valid JSON
  // shows its message, stage and events. Anything else is shown as the raw text it was.
  function unwrapJson(raw) {
    const text = String(raw ?? "").trim();
    const m = /^`{3}(?:json)?\r?\n([\s\S]*?)\r?\n`{3}$/iu.exec(text);
    if (!m || /^\s*`{3}/mu.test(m[1])) return { text, unwrapped: false };
    return { text: m[1], unwrapped: true };
  }
  function parseStudentReply(raw) {
    const u = unwrapJson(raw);
    try {
      const v = JSON.parse(u.text);
      if (v && typeof v === "object" && !Array.isArray(v) && typeof v.message === "string") {
        return { json: true, message: v.message, stage: v.stage ?? null, events: Array.isArray(v.events) ? v.events : [], end: v.end ?? null, fenced: u.unwrapped };
      }
    } catch { /* not JSON: shown as written */ }
    return { json: false, message: String(raw ?? ""), stage: null, events: [], end: null, fenced: false };
  }

  // Why the runner ran a conversation again, read the way TutorBench's runner decides it (nextJob in src/premium/batch.ts):
  // the interrupted run's last attempt stopped on the budget (or, in a live evaluation, a judge hit it), or it ended on a
  // transport error the runner recovers from (timeout, provider_error). null when the record says neither.
  function restartCause(record) {
    if (!record) return null;
    const last = Array.isArray(record.attempts) && record.attempts.length ? record.attempts[record.attempts.length - 1] : null;
    const reason = last && typeof last.reason === "string" ? last.reason : null;
    const judgeStop = Array.isArray(record.scorings) && record.scorings.some(s => Array.isArray(s.perJudge) && s.perJudge.some(j => j && j.error === "budget_stop"));
    if (reason === "budget_stop" || judgeStop) return { kind: "budget", reason: "budget_stop" };
    if (reason === "timeout" || reason === "provider_error") return { kind: "transport", reason };
    return null;
  }

  // Every attempt of one conversation. Student messages are numbered in each attempt (the opening is message 1), and
  // the replies the runner sent back are grouped by the message they were meant to be, in the order they were written.
  // A v1 record keeps only its final transcript, so it reads as one attempt with rewrite counts and no rejected text.
  function attemptsOf(record) {
    const list = Array.isArray(record.attempts) && record.attempts.length ? record.attempts
      : [{ attempt: 1, status: "kept", reason: null, atStudentMessage: null, transcript: record.transcript || [], rejected: [], legacy: true }];
    const calls = new Map((record.calls || []).map(c => [c.n, c]));
    return list.map(a => {
      // The call that wrote each accepted student message: the attempt's student calls that neither failed in transport nor
      // were sent back, in order. The record does not name it, so it is left out whenever the counts do not match.
      const sentBack = new Set((a.rejected || []).map(x => x.call));
      const writers = (Array.isArray(a.calls) ? a.calls : []).map(k => calls.get(k)).filter(c => c && c.role === "student" && !c.error && !sentBack.has(c.n));
      // A probe's fixed prefix was written by nobody in this run; a v6 line names its call itself.
      const written = (a.transcript || []).filter(m => m.role === "student" && !m.fixed && !m.prefix).length;
      let n = 0, w = 0;
      const lines = (a.transcript || []).map(m => {
        if (m.role !== "student") return m;
        const own = !m.fixed && !m.prefix, named = m.checks && m.checks.call != null ? calls.get(m.checks.call) || null : null;
        const byOrder = own && writers.length === written ? writers[w++] : null;
        return { ...m, n: ++n, callInfo: own ? named || byOrder : null };
      });
      const rejected = (a.rejected || []).map(x => ({ ...x, studentMessage: Number(x.studentMessage), reply: parseStudentReply(x.text), callInfo: calls.get(x.call) || null }));
      const byMessage = new Map();
      for (const x of rejected) {
        if (!byMessage.has(x.studentMessage)) byMessage.set(x.studentMessage, []);
        byMessage.get(x.studentMessage).push(x);
      }
      return { attempt: a.attempt, status: a.status, reason: a.reason || null, atStudentMessage: a.atStudentMessage ?? null, lines, rejected, byMessage,
        studentMessages: n, calls: Array.isArray(a.calls) ? a.calls : [], legacy: !!a.legacy };
    });
  }

  // Rule families for replies sent back to the simulated student: the reply's form, the card's protocol, its state.
  const RULE_FAMILY = {
    invalid_json_or_fields: "format", internal_state_in_message: "format", too_long: "format", role_reference: "format", sensitive_output: "format",
    fixed_test_missing: "protocol", fixed_test_early: "protocol", left_too_early: "protocol", invalid_end: "protocol", curt_exit_unsolved: "protocol",
    invalid_stage: "state", unknown_event: "state", duplicate_event: "state",
    // Record schema v6: an empty reply is a format failure; writing or echoing the sentence the runner injects breaks the protocol.
    empty_response: "format", fixed_test_self_written: "protocol", fixed_test_echo: "protocol",
  };
  const ruleFamily = reasons => { for (const r of reasons || []) if (RULE_FAMILY[r]) return RULE_FAMILY[r]; return "other"; };

  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const allCalls = record => [...(record.calls || []), ...(record.scorings || []).slice(1).flatMap(s => s.calls || [])];
  // Errors that stop a batch are not transport errors; they are shown with the batch.
  const STOPS = ["budget_stop", "unknown_cost", "model_version_drift", "actual_over_budget"];

  // Calls that failed in transport (timeouts, provider errors, calls never sent) and calls that were a retry, with the
  // conversation they belong to and, when that conversation was replaced, the record that replaced it.
  function transportOf(records, supersededBy) {
    const out = [];
    for (const r of records) for (const c of allCalls(r)) {
      const failed = c.error && !STOPS.includes(c.error);
      if (!failed && !(c.retryDelayMs > 0)) continue;
      out.push({ runId: r.runId, n: c.n, role: c.role, model: c.model, error: failed ? c.error : null, retry: c.retryDelayMs > 0, retryDelayMs: c.retryDelayMs || 0,
        costEstimated: c.costEstimated === true, usd: c.usd ?? null, calledAt: c.calledAt || null, status: r.status, endReason: (r.end && r.end.reason) || null,
        replacedBy: (supersededBy && supersededBy[r.runId]) || null });
    }
    return out;
  }

  // Cache per model. The batch's own summary (v5) is kept as written; beside it, the totals over the calls whose split is
  // known, with that denominator, so an unknown call never turns the whole into zero or into a guess.
  function cacheOf(batch, records) {
    const per = new Map();
    for (const r of records) for (const c of allCalls(r)) {
      if (c.error === "not_dispatched" || c.error === "mock_not_dispatched") continue;
      const p = per.get(c.model) || { model: c.model, role: c.role, calls: 0, observed: 0, noInput: 0, unrecorded: 0, hitTokens: 0, missTokens: 0, hitUsd: 0, missUsd: 0 };
      p.calls++;
      if (!has(c, "cache")) p.unrecorded++;
      if (c.cache && c.cache.hitTokens != null && c.cache.missTokens != null) {
        p.observed++; p.hitTokens += c.cache.hitTokens; p.missTokens += c.cache.missTokens;
        p.hitUsd += c.cache.hitUsd || 0; p.missUsd += c.cache.missUsd || 0;
      } else if (c.usage && c.usage.inputTokens === 0) p.noInput++;
      per.set(c.model, p);
    }
    const models = [...per.values()].map(p => ({ ...p, unknown: p.calls - p.observed - p.noInput,
      hitRate: p.hitTokens + p.missTokens > 0 ? p.hitTokens / (p.hitTokens + p.missTokens) : null,
      batch: ((batch && batch.cache && batch.cache.byModel) || []).find(m => m.model === p.model) || null }))
      .sort((a, b) => a.role.localeCompare(b.role) || a.model.localeCompare(b.model));
    return { recorded: models.some(m => m.calls > m.unrecorded), batch: (batch && batch.cache) || null, models };
  }

  // Who answered, per role: the model names asked for and returned, when, and the fingerprints seen. Each distinct
  // fingerprint counts once per conversation, adopted and superseded apart, as the calibration check counts them.
  function identityOf(batch, records, supersededBy) {
    const roles = new Map();
    for (const r of records) {
      const replaced = !!(supersededBy && supersededBy[r.runId]);
      const seen = new Map();
      for (const c of allCalls(r)) {
        const g = roles.get(c.role) || { role: c.role, calls: 0, requested: new Set(), returned: new Set(), returnedNull: 0, unrecorded: 0, first: null, last: null, fingerprints: new Map() };
        g.calls++;
        if (c.requestedModel) g.requested.add(c.requestedModel);
        if (!has(c, "returnedModel")) g.unrecorded++;
        else if (c.returnedModel == null) g.returnedNull++;
        else g.returned.add(c.returnedModel);
        if (c.calledAt) { if (!g.first || c.calledAt < g.first) g.first = c.calledAt; if (!g.last || c.calledAt > g.last) g.last = c.calledAt; }
        if (!c.error || !STOPS.includes(c.error)) {
          const fp = has(c, "system_fingerprint") ? (c.system_fingerprint ?? null) : undefined;
          if (!seen.has(c.role)) seen.set(c.role, new Set());
          seen.get(c.role).add(fp === undefined ? "\u0000unrecorded" : fp === null ? "\u0000null" : fp);
        }
        roles.set(c.role, g);
      }
      for (const [role, set] of seen) for (const fp of set) {
        const g = roles.get(role), row = g.fingerprints.get(fp) || { conversations: 0, adopted: 0, superseded: 0 };
        row.conversations++; row[replaced ? "superseded" : "adopted"]++;
        g.fingerprints.set(fp, row);
      }
    }
    const order = ["tutor", "student", "judge"];
    const list = [...roles.values()].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).map(g => ({
      role: g.role, calls: g.calls, requested: [...g.requested].sort(), returned: [...g.returned].sort(), returnedNull: g.returnedNull, unrecorded: g.unrecorded,
      first: g.first, last: g.last,
      fingerprints: [...g.fingerprints].map(([k, v]) => ({ value: k === "\u0000null" ? null : k === "\u0000unrecorded" ? undefined : k, ...v }))
        .sort((a, b) => (a.value === undefined) - (b.value === undefined) || (a.value === null) - (b.value === null) || String(a.value).localeCompare(String(b.value))),
    }));
    const target = batch && isCalibrationKind(batch.kind) ? "student" : "tutor";
    const t = list.find(g => g.role === target);
    return { target, roles: list, servingIdentity: (batch && batch.servingIdentity) || null, configured: (batch && batch.configuredServingIdentity) || null,
      evidence: (batch && batch.identityEvidence) || null,
      multipleFingerprints: !!t && t.fingerprints.filter(f => typeof f.value === "string").length > 1 };
  }

  // ---------- calibration ----------
  // A checker line such as "msg 2: missing event pushback" belongs to student message 2; others belong to the whole run.
  function parseCheckerLine(line) {
    const m = /^msg (\d+): ([\s\S]*)$/u.exec(String(line));
    return m ? { n: Number(m[1]), text: m[2], line: String(line) } : { n: null, text: String(line), line: String(line) };
  }
  // A checker report in one shape. Checker v2 writes pass, tutor groups and the rewrite and discard rates at the top;
  // checker v3 writes machinePass, probe or tutor groups, the L0 block, review items and a machine verdict apart from its
  // verdict (PENDING_REVIEW until the review, DIAGNOSTIC for a diagnostic batch). Both are copied, never recomputed.
  const keyOf = x => (x && (x.probeId ?? x.tutor)) ?? null;
  function normReport(rep) {
    if (!rep || rep.verdict === "CANNOT_CHECK" || !Array.isArray(rep.runs)) return null;
    const v3 = rep.checkerVersion >= 3, l0 = rep.l0 || {};
    return {
      checkerVersion: rep.checkerVersion, checkerRevision: rep.checkerRevision ?? null, v3,
      machineVerdict: v3 ? rep.machineVerdict ?? null : rep.verdict, reportVerdict: rep.verdict,
      diagnostic: rep.diagnostic === true || rep.verdict === "DIAGNOSTIC", dryRun: rep.dryRun === true, gate: rep.gate ?? null,
      pins: rep.pins || null, card: rep.card || (rep.pins && rep.pins.card) || null, probes: (rep.groups || []).some(g => g.probeId != null),
      groups: (rep.groups || []).map(g => ({ key: keyOf(g), lang: g.lang, passing: v3 ? g.machinePassing : g.passing, runs: g.runs, pass: v3 ? g.machinePass : g.pass, optional: !!g.optional })),
      runs: rep.runs.map(x => ({ ...x, key: keyOf(x), pass: v3 ? x.machinePass : x.pass, hard: x.hard || [], soft: x.soft || [], reviewItems: x.reviewItems || [] })),
      rewrite: (v3 ? l0.rewrite : rep.rewrite) || null, discard: (v3 ? l0.discard : rep.discard) || null,
      firstTryByMessage: l0.firstTryByMessage || null, observedFormats: l0.observedFormats || null,
      review: rep.review || null, humanReviewPending: rep.humanReviewPending ?? null, cohortErrors: rep.cohortErrors || [], superseded: rep.superseded || [],
      fingerprints: rep.fingerprintDistribution || null, multipleFingerprints: rep.multipleFingerprints ?? null,
      servingIdentity: rep.servingIdentity ?? null, spentUsd: rep.batchSpentUsd ?? null, batchStatus: rep.batchStatus ?? null,
    };
  }
  const reportRun = (dataset, runId) => {
    for (const rep of dataset.reports.values()) {
      const n = normReport(rep), x = n && n.runs.find(y => y.runId === runId);
      if (x) return { report: rep, norm: n, run: x };
    }
    return null;
  };
  // What a batch is for, which decides what may follow from it. A diagnostic batch is for development only: it needs no
  // content review, a final refuses it, and its numbers never count toward a gate. A calibration (full or probe, gate key
  // or rest) checks the simulated student and leads to a gate or final verdict. An evaluation scores tutors. Each only as
  // a file states it: a batch with no kind, or a kind this page does not know, is "unknown", never a tutor evaluation by
  // default (GPT review of OBS-002 B-2, R01).
  function batchClass(batch, report) {
    if ((batch && batch.gate === "diagnostic") || (report && (report.diagnostic === true || report.verdict === "DIAGNOSTIC"))) return "diagnostic";
    // The report's kind counts where the batch states none or the same one; it never settles a batch that says otherwise.
    const own = batch && typeof batch.kind === "string" ? batch.kind : null, told = report && typeof report.batchKind === "string" ? report.batchKind : null;
    const kind = own && told && own !== told ? null : own || told;
    if (isCalibrationKind(kind)) return "calibration";
    if (kind === "evaluation") return "evaluation";
    return "unknown";
  }
  // The record key of a run in a calibration: its probe in a probe batch, else its scripted tutor.
  const runKey = r => (r.probe && r.probe.probeId) || r.tutor.id;

  // Everything the calibration view shows for one batch. The verdict, the group passes and the rewrite and discard rates
  // come from the report only; without a report the page lists what the records say and calls the batch unchecked.
  function calibrationOf(dataset, batchId) {
    const batch = dataset.batches.find(b => b.batchId === batchId) || null;
    const report = dataset.reports.get(batchId) || null;
    const norm = normReport(report), checked = !!norm;
    const records = dataset.runs.filter(r => r.batchId === batchId);
    const sup = dataset.supersededBy || {};
    const adopted = records.filter(r => !sup[r.runId]);
    const byRun = new Map(((checked && norm.runs) || []).map(x => [x.runId, x]));
    const card = (checked && norm.card) || (records[0] && { id: records[0].card.id, version: records[0].card.version, contentHash: records[0].card.contentHash }) || null;
    // Expectations apply to one card version under one rules version, as the runner's check-calibration requires.
    const rules = records[0] ? records[0].card.rulesVersion : null;
    const exp = card ? dataset.expectations.filter(e => e.card.id === card.id && e.card.version === card.version && (!card.contentHash || e.card.contentHash === card.contentHash)
      && (!rules || !e.rulesVersion || e.rulesVersion === rules)).sort((a, b) => (b.schemaVersion || 0) - (a.schemaVersion || 0))[0] || null : null;
    const probes = !!(batch && Array.isArray(batch.probes)) || records.some(r => r.probe);
    const order = probes ? ((batch && batch.probes) || []).slice() : ((batch && batch.tutors) || []).map(x => x.id);
    for (const r of records) if (!order.includes(runKey(r))) order.push(runKey(r));
    const langs = (batch && batch.languages) || [...new Set(records.map(r => r.card.lang))];
    const set = probes ? probeSetOf(dataset, batch, records) : null;
    const label = key => {
      if (probes) return key;
      const bt = ((batch && batch.tutors) || []).find(x => x.id === key), r = records.find(x => x.tutor.id === key);
      return (bt && bt.label) || (r && r.tutor.label) || key;
    };
    const purpose = key => { const p = set && set.probes.find(x => x.probeId === key); return p ? p.purpose || null : null; };
    const optional = new Set(((checked && norm.groups) || []).filter(g => g.optional).map(g => g.key));
    const groups = order.map(key => ({ key, tutor: key, label: label(key), purpose: purpose(key), optional: optional.has(key), cells: langs.map(lang => {
      const runs = adopted.filter(r => runKey(r) === key && r.card.lang === lang).sort((a, b) => a.repeat.index - b.repeat.index)
        .map(r => ({ record: r, check: byRun.get(r.runId) || null }));
      const g = ((checked && norm.groups) || []).find(x => x.key === key && x.lang === lang) || null;
      return { lang, runs, group: g };
    }) })).filter(g => g.cells.some(c => c.runs.length || c.group));
    const rejects = records.flatMap(r => attemptsOf(r).flatMap(a => a.rejected.map(x => ({ runId: r.runId, key: runKey(r), tutor: runKey(r), lang: r.card.lang, repeat: r.repeat.index,
      attempt: a.attempt, attemptStatus: a.status, superseded: !!sup[r.runId], n: x.studentMessage, reasons: x.reasons || [], family: ruleFamily(x.reasons) }))));
    const deviations = [];
    for (const [runId, x] of byRun) {
      const r = records.find(y => y.runId === runId);
      for (const kind of ["hard", "soft"]) for (const line of x[kind]) deviations.push({ runId, key: x.key, tutor: x.key, lang: x.lang, repeat: x.repeat, kind, record: r || null, ...parseCheckerLine(line) });
    }
    const need = exp ? (norm && norm.dryRun ? 1 : exp.pass.group.minPassingRuns) : null;
    const machine = checked ? {
      verdict: norm.machineVerdict, reportVerdict: norm.reportVerdict, checkerVersion: norm.checkerVersion, checkerRevision: norm.checkerRevision, dryRun: norm.dryRun,
      runsPassing: norm.runs.filter(x => x.pass).length, runs: norm.runs.length,
      groupsPassing: norm.groups.filter(g => !g.optional && g.pass).length, groups: norm.groups.filter(g => !g.optional).length,
      rewrite: norm.rewrite, discard: norm.discard, firstTryByMessage: norm.firstTryByMessage, observedFormats: norm.observedFormats,
      cohortErrors: norm.cohortErrors, superseded: norm.superseded, pins: norm.pins,
      fingerprints: norm.fingerprints, multipleFingerprints: norm.multipleFingerprints,
      servingIdentity: norm.servingIdentity, spentUsd: norm.spentUsd, batchStatus: norm.batchStatus,
    } : null;
    const group = exp && exp.pass ? exp.pass.group || {} : {};
    const criteria = exp ? { maxHard: exp.pass.run.maxHard, maxSoft: exp.pass.run.maxSoft, minPassingRuns: need, repeats: exp.repeats, groupRuns: group.runs ?? exp.repeats,
      rewriteRateMax: exp.pass.rewriteRateMax, rulesVersion: exp.rulesVersion || null, probes } : (machine && machine.rewrite ? { rewriteRateMax: machine.rewrite.max, probes } : null);
    const cls = batchClass(batch, report);
    return { batchId, batch, report, norm, checked, cannotCheck: !!report && report.verdict === "CANNOT_CHECK", card, records, adopted, groups, langs, rejects, deviations,
      machine, criteria, expectations: exp, probes, probeSet: set, cls,
      contentReview: report ? (report.humanReviewPending === true ? "pending" : report.humanReviewPending === false ? "not_pending" : "unstated") : "unstated",
      review: reviewOf(dataset, batchId), final: finalOf(dataset, batchId) };
  }

  // The content review joined to the checker's review items, run by run. A decision is shown as the reviewer wrote it;
  // an item nobody decided is shown by the rules the review follows: auto_pass stays pass, auto_fail stays fail unless
  // overridden, and needs_review is pending while the review is open and counts as fail once it is complete.
  function reviewOf(dataset, batchId) {
    const batch = dataset.batches.find(b => b.batchId === batchId) || null, report = dataset.reports.get(batchId) || null;
    const norm = normReport(report), file = (dataset.reviews && dataset.reviews.get(batchId)) || null;
    const diagnostic = batchClass(batch, report) === "diagnostic";
    const complete = !!file && file.status === "complete";
    const decided = new Map(((file && file.items) || []).map(i => [i.recordId + "/" + i.itemId, i]));
    const records = new Map(dataset.runs.filter(r => r.batchId === batchId).map(r => [r.runId, r]));
    const items = [];
    for (const x of (norm && norm.runs) || []) for (const it of x.reviewItems) {
      const d = decided.get(x.runId + "/" + it.itemId) || null;
      const decision = d && (d.decision === "pass" || d.decision === "fail") ? d.decision : null;
      const effective = decision || (it.machine === "auto_pass" ? "pass" : it.machine === "auto_fail" ? "fail" : complete ? "fail" : "pending");
      items.push({ runId: x.runId, key: x.key, lang: x.lang, repeat: x.repeat, record: records.get(x.runId) || null, itemId: it.itemId, level: it.level || null,
        machine: it.machine || null, severityIfFail: it.severityIfFail || null, message: it.message ?? null, messages: it.messages || (it.message != null ? [it.message] : []),
        question: it.question || null, machineQuote: it.quote ?? null, decision, quote: d ? d.quote ?? null : null, note: d ? d.note ?? null : null,
        overridesMachine: !!(d && d.overridesMachine), undecidedFail: !decision && it.machine === "needs_review" && complete, effective });
    }
    const unknown = ((file && file.items) || []).filter(i => !items.some(x => x.runId === i.recordId && x.itemId === i.itemId));
    const by = {};
    for (const m of ["auto_pass", "needs_review", "auto_fail"]) by[m] = { pass: 0, fail: 0, undecided: 0 };
    for (const x of items) { const row = by[x.machine] || (by[x.machine] = { pass: 0, fail: 0, undecided: 0 }); row[x.decision || "undecided"]++; }
    return { batchId, file, diagnostic, status: file ? file.status : null, complete, reviewer: file ? file.reviewer : null, blind: file ? file.blind ?? null : null,
      scope: file ? file.scope || null : null, checkerUsed: file ? file.checkerUsed || null : null, items, unknown, byMachine: by,
      counts: { items: items.length, decided: items.filter(x => x.decision).length, needsReview: items.filter(x => x.machine === "needs_review").length,
        autoFail: items.filter(x => x.machine === "auto_fail").length, fails: items.filter(x => x.decision === "fail").length,
        overrides: items.filter(x => x.overridesMachine).length, undecidedFail: items.filter(x => x.undecidedFail).length,
        pending: items.filter(x => x.effective === "pending").length } };
  }

  // The gate or final outputs that name this batch, as written. A diagnostic batch has none: the final refuses it.
  function finalOf(dataset, batchId) {
    const batch = dataset.batches.find(b => b.batchId === batchId) || null, report = dataset.reports.get(batchId) || null;
    const outputs = (dataset.gates || []).filter(g => Object.prototype.hasOwnProperty.call(g.machineVerdicts, batchId)).map(g => ({
      gate: g, kind: g.kind, scope: g.scope, verdict: g.verdict, reviewStatus: g.reviewStatus || null, errors: g.errors || [], checkerRevision: g.checkerRevision || null,
      batches: Object.keys(g.machineVerdicts), machineVerdict: g.machineVerdicts[batchId],
      groups: g.groups.filter(x => x.batchId === batchId), overrides: (g.overrides || []).filter(x => x.batchId === batchId),
    }));
    return { batchId, diagnostic: batchClass(batch, report) === "diagnostic", outputs };
  }

  // The probe file that matches a probe batch's probe set version, if one is loaded.
  function probeSetOf(dataset, batch, records) {
    const version = (batch && batch.probeSetVersion) || (records.find(r => r.probe) || { probe: {} }).probe.probeSetVersion;
    return (dataset.probeSets || []).find(p => p.probeSetVersion === version) || null;
  }
  // The fixed history prefix of a probe record, without the line numbers the runner adds, in the key order of the file.
  const prefixOf = record => (record.transcript || []).filter(l => l.prefix).map(l => { const rest = { ...l }; delete rest.i; delete rest.prefix; return rest; });

  // One model-written student message as its parts: what the model returned, the message and events it wrote, what the
  // runner injected and dropped, and the final text and state the conversation kept. Record schema v6 keeps all of them;
  // an older line has only its final text and state, and the rest is null.
  function messageParts(line) {
    const ck = line.checks || {}, m = line.model || null;
    return {
      raw: m ? m.raw ?? null : null, modelMessage: m ? m.message ?? null : null, modelEvents: m ? m.events || [] : null,
      injected: line.injected || null, runnerEvents: line.runnerEvents || [], droppedEvents: line.droppedEvents || [],
      final: line.text ?? null, state: line.state || null, format: ck.observedFormat || null, call: ck.call ?? null,
      regenerated: ck.regenerated || 0, hardFails: ck.hardFails || [], softFlags: ck.softFlags || [], fenceStripped: !!ck.fenceStripped, v6: !!m,
    };
  }

  // A probe batch, probe by probe and language by language: the fixed prefix (the same for every repeat, else flagged),
  // its hash, and each repeat's target message as its parts. sha, when given, hashes text to its hex SHA-256, so the page
  // can show that a prefix hash is the hash of the prefix it carries. Probes of the probe file that this batch did not run
  // are listed apart.
  function probeView(dataset, batchId, sha) {
    const c = calibrationOf(dataset, batchId), set = c.probeSet;
    const exp = c.expectations && c.expectations.probeExpectations ? c.expectations.probeExpectations : {};
    const ids = c.groups.map(g => g.key);
    const rows = ids.map(probeId => {
      const def = set ? set.probes.find(p => p.probeId === probeId) || null : null;
      const any = c.adopted.find(r => r.probe && r.probe.probeId === probeId) || null;
      const langs = {};
      for (const lang of c.langs) {
        const g = c.groups.find(x => x.key === probeId), cell = g && g.cells.find(x => x.lang === lang);
        const runs = (cell ? cell.runs : []).map(x => {
          const atts = attemptsOf(x.record), last = atts[atts.length - 1];
          const line = last.lines.filter(l => l.role === "student" && !l.prefix).slice(-1)[0] || null;
          const rejected = atts.flatMap(a => a.rejected.filter(rj => line && rj.studentMessage === line.n).map(rj => ({ ...rj, attempt: a.attempt, attemptStatus: a.status })));
          const review = c.review.items.filter(i => i.runId === x.record.runId);
          return { record: x.record, check: x.check, n: line ? line.n : null, parts: line ? messageParts(line) : null, rejected, discarded: atts.filter(a => a.status === "discarded").length, review };
        });
        const first = runs[0] ? runs[0].record : null, prefix = first ? prefixOf(first) : [];
        const text = JSON.stringify(prefix), hash = first ? first.probe.prefixHash : null;
        const same = runs.every(x => JSON.stringify(prefixOf(x.record)) === text && x.record.probe.prefixHash === hash);
        const fileText = def && def.prefix && def.prefix[lang] ? JSON.stringify(def.prefix[lang]) : null;
        langs[lang] = { runs, prefix, prefixHash: hash, sameAcrossRuns: same,
          hashMatches: sha && hash ? "sha256:" + sha(text) === hash : null, matchesFile: fileText == null ? null : fileText === text && (!def.prefixHash || def.prefixHash[lang] === hash),
          group: cell ? cell.group : null };
      }
      return { probeId, inBatch: true, purpose: def ? def.purpose || null : null, gate: def ? def.gate || null : null,
        target: (any && any.probe.targetStudentMessage) || (def && def.targetStudentMessage) || null, tutorSource: any ? any.probe.tutorSource : null,
        protocolVersion: any ? any.probe.protocolVersion : null, expectation: exp[probeId] || null, langs };
    });
    const others = set ? set.probes.filter(p => !ids.includes(p.probeId)).map(p => ({ probeId: p.probeId, inBatch: false, purpose: p.purpose || null, gate: p.gate || null,
      target: p.targetStudentMessage || null, expectation: exp[p.probeId] || null })) : [];
    return { calibration: c, set, probes: rows, others, langs: c.langs };
  }

  // The calibration batches in view: formal ones before diagnostic ones, a batch with a report before one without, newest first.
  function calibrationBatches(dataset) {
    const diag = b => batchClass(b, dataset.reports.get(b.batchId)) === "diagnostic";
    return dataset.batches.filter(b => isCalibrationKind(b.kind))
      .sort((a, b) => diag(a) - diag(b) || (dataset.reports.has(b.batchId) - dataset.reports.has(a.batchId)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  // The probe batches, formal before diagnostic, newest first.
  function probeBatches(dataset) {
    const diag = b => batchClass(b, dataset.reports.get(b.batchId)) === "diagnostic";
    return dataset.batches.filter(b => b.kind === "calibration-probe")
      .sort((a, b) => diag(a) - diag(b) || String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  // A batch's status now, and any earlier stop it recovered from. A recovered batch can keep the stopReason of its first
  // run beside status "complete"; that is history, not the current state.
  function batchHistory(b) {
    const stop = b && b.stopReason ? String(b.stopReason) : null;
    const topUps = (b && Array.isArray(b.budgetHistory) ? b.budgetHistory : []).filter(x => x && typeof x.from === "number" && typeof x.to === "number").map(x => ({ at: x.at || null, from: x.from, to: x.to }));
    return { status: (b && b.status) || null, earlierStop: stop && stop !== b.status ? stop : null, topUps };
  }

  // ---------- inference settings, usage and the calibration comparison ----------
  // How a model was asked to answer. The runner's inference experiments write it as studentInference ({thinking,
  // reasoningEffort, maxOutputTokens, temperature when sent}). Before that, a v6 record has only student.thinking beside
  // student.params (temperature and output cap), an older record only the params, and a tutor only tutor.params. What
  // was never written stays null: an effort is not inferred from thinking, and no field is filled with a default.
  function inferenceOf(side) {
    const x = side || {}, p = x.params || {}, inf = x.studentInference && typeof x.studentInference === "object" ? x.studentInference : null;
    if (inf) return { source: "inference", thinking: inf.thinking ?? null, effort: inf.reasoningEffort ?? null,
      temperature: has(inf, "temperature") ? inf.temperature : undefined, maxOutputTokens: inf.maxOutputTokens ?? null };
    const thinking = typeof x.thinking === "string" ? x.thinking : null, effort = x.reasoningEffort ?? p.reasoningEffort ?? null;
    return { source: thinking || effort || has(p, "temperature") || has(p, "maxOutputTokens") ? "params" : "none", thinking, effort,
      temperature: has(p, "temperature") ? p.temperature : undefined, maxOutputTokens: p.maxOutputTokens ?? null };
  }
  // A record's simulated student: the record's own settings, else its batch's studentInference.
  function studentProfile(record, batch) {
    const p = inferenceOf(record && record.student);
    return p.source === "none" && batch && batch.studentInference && typeof batch.studentInference === "object" ? inferenceOf({ studentInference: batch.studentInference }) : p;
  }
  // The thinking mode alone, as a setup part: temperature and the output cap are already the parameters part.
  const modeKey = p => JSON.stringify({ thinking: p.thinking, effort: p.effort });
  // A short name for a profile: None when thinking is off, the effort when it is on, null when nothing was recorded.
  const inferenceName = p => (p.thinking === "disabled" ? "None" : p.thinking === "enabled" ? (p.effort ? p.effort.charAt(0).toUpperCase() + p.effort.slice(1) : "on")
    : p.effort ? p.effort.charAt(0).toUpperCase() + p.effort.slice(1) : null);

  // What one role's calls used across some records: input tokens with the cache split, billed output and, inside it, the
  // reasoning and the visible part; truncations; dollars; seconds. A count no call carried is null, "not measured",
  // never zero, and known says how many calls carried it: when only some did, total is the sum over those (a floor, which
  // the page labels with its coverage). The calls are the records' own (calls[]), as the runner totals them, whatever
  // their outcome; notSent counts the ones that never left.
  function usageOf(records, role) {
    const calls = records.flatMap(r => (r.calls || []).filter(c => c && c.role === role));
    const sumOf = key => {
      const known = calls.filter(c => c.usage && typeof c.usage[key] === "number");
      return { total: known.length ? known.reduce((a, c) => a + c.usage[key], 0) : null, known: known.length };
    };
    const trunc = calls.filter(c => typeof c.truncated === "boolean" || typeof c.finishReason === "string");
    const priced = calls.filter(c => typeof c.usd === "number");
    const waits = calls.map(c => c.latencyMs).filter(x => typeof x === "number" && x >= 0).sort((a, b) => a - b);
    const empty = calls.filter(c => c.usage && c.usage.visibleOutputTokens === 0 && (c.usage.reasoningTokens || 0) > 0);
    return {
      role, records: records.length, calls: calls.length, notSent: calls.filter(c => c.error === "not_dispatched" || c.error === "mock_not_dispatched").length, input: sumOf("inputTokens"), cacheHit: sumOf("cacheHitTokens"), cacheMiss: sumOf("cacheMissTokens"),
      output: sumOf("outputTokens"), reasoning: sumOf("reasoningTokens"), visible: sumOf("visibleOutputTokens"),
      truncated: { total: trunc.filter(c => c.truncated === true || (c.truncated === undefined && c.finishReason === "length")).length, known: trunc.length },
      usd: { total: priced.length ? Math.round(priced.reduce((a, c) => a + c.usd, 0) * 1e9) / 1e9 : null, known: priced.length, estimated: calls.filter(c => c.costEstimated === true).length },
      latency: { median: median(waits), p90: waits.length ? waits[Math.ceil(0.9 * waits.length) - 1] : null, max: waits.length ? waits[waits.length - 1] : null, known: waits.length },
      emptyVisible: empty.length,
    };
  }
  // The fields of a written inferenceUsage that do not equal the student calls of the given records. The runner's totals
  // are all-or-nothing: one call without the count makes the total null, so they are recounted the same way here.
  function usageDiffers(written, records) {
    const calls = records.flatMap(r => (r.calls || []).filter(c => c && c.role === "student")), out = [];
    const strict = f => { let t = 0; for (const c of calls) { const v = f(c); if (typeof v !== "number" || !Number.isFinite(v)) return null; t += v; } return calls.length ? t : null; };
    const usd = strict(c => (typeof c.usd === "number" ? Math.round(c.usd * 1e9) : null));
    const expect = { calls: calls.length, outputTokens: strict(c => c.usage && c.usage.outputTokens), reasoningTokens: strict(c => c.usage && c.usage.reasoningTokens),
      visibleOutputTokens: strict(c => c.usage && c.usage.visibleOutputTokens), knownReasoningCalls: calls.filter(c => c.usage && c.usage.reasoningTokens !== undefined).length,
      knownVisibleOutputCalls: calls.filter(c => c.usage && c.usage.visibleOutputTokens !== undefined).length, truncatedCalls: calls.filter(c => c.truncated === true).length,
      knownTruncationCalls: calls.filter(c => typeof c.truncated === "boolean").length, usd: usd == null ? null : usd / 1e9 };
    for (const [name, value] of Object.entries(expect)) {
      if (!has(written, name)) continue;
      const w = written[name];
      if (w !== value && !(typeof w === "number" && typeof value === "number" && Math.abs(w - value) < 1e-9)) out.push(name);
    }
    return out;
  }

  // Two calibration or probe batches side by side. First what differs, part by part, then the cells both ran: a probe
  // (or a scripted tutor) in one language, matched only when both sides started it from the same fixed prefix. Each
  // cell shows each side's machine counts as its report gives them, and nothing is judged from them: five repeats a cell
  // decide nothing. Usage is the simulated student's, so the two sides' dollars and seconds sit side by side; tokens are
  // set against each other only when both asked the same model. A diagnostic side is named, and nothing here is a gate.
  const CALIBRATION_PARTS = ["studentModel", "returnedModel", "fingerprint", "thinking", "effort", "temperature", "maxOutputTokens", "responseFormat",
    "runner", "checker", "card", "protocol", "studentPrompt", "rules", "probeSet", "tutorTape", "prices", "pins"];
  const distinct = values => { const m = new Map(); for (const v of values) if (v !== undefined) m.set(JSON.stringify(v), v); return [...m.keys()].sort().map(k => m.get(k)); };
  function calibrationSide(dataset, batchId) {
    const c = calibrationOf(dataset, batchId), b = c.batch || {}, recs = c.adopted, all = c.records;
    const calls = recs.flatMap(r => (r.calls || []).filter(x => x && x.role === "student"));
    const prof = recs.map(r => studentProfile(r, b));
    const parts = {
      studentModel: distinct(recs.map(r => r.student ? r.student.requestedModel ?? null : null)),
      returnedModel: distinct(calls.map(x => (has(x, "returnedModel") ? x.returnedModel : undefined)).filter(v => v != null)),
      fingerprint: distinct(calls.map(x => (has(x, "system_fingerprint") ? x.system_fingerprint : undefined)).filter(v => v != null)),
      thinking: distinct(prof.map(p => p.thinking)), effort: distinct(prof.map(p => p.effort)),
      temperature: distinct(prof.map(p => (p.temperature !== undefined ? p.temperature : p.source === "inference" ? "not sent" : null))), maxOutputTokens: distinct(prof.map(p => p.maxOutputTokens)),
      responseFormat: distinct(recs.map(r => (r.student && r.student.responseFormat ? r.student.responseFormat.type || null : null))),
      runner: distinct(recs.map(r => (r.code ? [r.code.gitCommit || null, r.code.runnerVersion || null].filter(Boolean).join(" ") || null : null))),
      checker: c.norm ? [c.norm.checkerRevision || "v" + c.norm.checkerVersion] : [null],
      card: distinct(recs.map(r => r.card.id + "@" + r.card.version + " " + (r.card.contentHash || ""))),
      protocol: distinct(recs.map(r => (r.card.protocolVersion ? r.card.protocolVersion + " " + (r.card.protocolHash || "") : null))),
      studentPrompt: distinct(recs.map(r => r.card.lang + " " + ((r.student && r.student.promptHash) || ""))),
      rules: distinct(recs.map(r => r.card.rulesVersion || null)),
      probeSet: distinct(recs.map(r => (r.probe ? r.probe.probeSetVersion || null : null))),
      tutorTape: [b.tapeHash || null],
      prices: distinct(recs.map(r => (r.usage && r.usage.rates ? r.usage.rates : r.usage ? r.usage.priceTable || null : null))),
      pins: [c.norm && c.norm.pins ? c.norm.pins : null],
    };
    const cells = new Map();
    for (const g of c.groups) for (const cell of g.cells) {
      if (!cell.runs.length) continue;
      const rejects = c.rejects.filter(x => !x.superseded && x.key === g.key && x.lang === cell.lang).length;
      const prefixes = distinct(cell.runs.map(x => (x.record.probe ? x.record.probe.prefixHash || null : null)));
      const checked = cell.runs.filter(x => x.check);
      cells.set(g.key + "\u0001" + cell.lang, { key: g.key, lang: cell.lang, runs: cell.runs.length, pass: c.checked ? checked.filter(x => x.check.pass).length : null,
        checked: checked.length, rewrites: rejects, prefixes, group: cell.group,
        // Each adopted run with the checker's result for it (null when there is no report), so a cell can list its runs.
        results: cell.runs.map(x => ({ runId: x.record.runId, pass: c.checked && x.check ? !!x.check.pass : null })) });
    }
    return { batchId, calibration: c, cls: c.cls, kind: b.kind || null, gate: b.gate || null, createdAt: b.createdAt || null, parts,
      profile: prof.length && distinct(prof.map(p => JSON.stringify(p))).length === 1 ? prof[0] : null, mixedProfiles: distinct(prof.map(p => JSON.stringify(p))).length > 1,
      cells, usage: usageOf(all, "student"), written: b.inferenceUsage || (c.report && c.report.inferenceUsage) || null, adopted: recs.length,
      // Accepted student messages, as the checker counts them (one per position), and any invoice the batch was reconciled to.
      positions: c.machine && c.machine.rewrite && typeof c.machine.rewrite.positions === "number" ? c.machine.rewrite.positions : null,
      reconciled: b.reconciledUsd && typeof b.reconciledUsd === "object" && Object.keys(b.reconciledUsd).length ? b.reconciledUsd : null };
  }
  function calibrationCompare(dataset, idA, idB) {
    const A = calibrationSide(dataset, idA), B = calibrationSide(dataset, idB);
    const parts = CALIBRATION_PARTS.map(part => {
      const a = A.parts[part], b = B.parts[part], same = JSON.stringify(a) === JSON.stringify(b);
      const unknown = a.every(v => v == null) && b.every(v => v == null);
      return { part, a, b, same, unknown };
    });
    const changes = parts.filter(p => !p.same && !p.unknown);
    const cells = [], unmatched = [];
    // In the batches' own order: A's probes (or tutors) and languages, then any only B has.
    const keys = [...new Set([...A.cells.keys(), ...B.cells.keys()])];
    for (const k of keys) {
      const a = A.cells.get(k) || null, b = B.cells.get(k) || null, any = a || b;
      const row = { key: any.key, lang: any.lang, a, b };
      if (!a || !b) unmatched.push({ ...row, reason: a ? "only_a" : "only_b" });
      else if (a.prefixes.length !== 1 || b.prefixes.length !== 1 || JSON.stringify(a.prefixes) !== JSON.stringify(b.prefixes)) unmatched.push({ ...row, reason: "prefix_differs" });
      else cells.push({ ...row, prefixHash: a.prefixes[0] });
    }
    const total = side => cells.reduce((t, x) => ({ runs: t.runs + x[side].runs, pass: t.pass == null || x[side].pass == null ? null : t.pass + x[side].pass, rewrites: t.rewrites + x[side].rewrites }),
      { runs: 0, pass: 0, rewrites: 0 });
    const ratio = (x, y) => (x != null && y != null && x > 0 ? y / x : null);
    const sameModel = A.parts.studentModel.length === 1 && JSON.stringify(A.parts.studentModel) === JSON.stringify(B.parts.studentModel);
    return { a: A, b: B, parts, changes: changes.length, changed: changes.map(p => p.part), cells, unmatched, totals: { a: total("a"), b: total("b") },
      diagnostic: A.cls === "diagnostic" || B.cls === "diagnostic", classes: [A.cls, B.cls], sameModel,
      ratios: { usd: ratio(A.usage.usd.total, B.usage.usd.total), latency: ratio(A.usage.latency.median, B.usage.latency.median),
        output: sameModel ? ratio(A.usage.output.total, B.usage.output.total) : null } };
  }
  // The pair the comparison opens on: the newest two calibration batches of one kind, card and probe set whose inference
  // settings differ, older as A; else the newest two of one kind; else none.
  function defaultCalibrationPair(dataset) {
    const list = dataset.batches.filter(b => isCalibrationKind(b.kind)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const sig = b => { const r = dataset.runs.find(x => x.batchId === b.batchId); return r ? [b.kind, r.card.id, r.card.version, r.probe ? r.probe.probeSetVersion : ""].join("/") : null; };
    const prof = b => { const r = dataset.runs.find(x => x.batchId === b.batchId); return r ? JSON.stringify(studentProfile(r, b)) : null; };
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if (sig(list[i]) && sig(list[i]) === sig(list[j]) && prof(list[i]) !== prof(list[j])) return [list[j].batchId, list[i].batchId];
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].kind === list[j].kind) return [list[j].batchId, list[i].batchId];
    return null;
  }
  // The cells of a comparison as table rows, for the comparison export.
  const COMPARE_CELL_COLUMNS = ["probe_or_tutor", "language", "status", "a_runs", "a_machine_pass", "a_rewrites", "b_runs", "b_machine_pass", "b_rewrites", "prefix_hash"];
  function compareCellRows(cmp) {
    const row = (x, status) => ({ probe_or_tutor: x.key, language: x.lang, status, a_runs: x.a ? x.a.runs : "", a_machine_pass: x.a && x.a.pass != null ? x.a.pass : "",
      a_rewrites: x.a ? x.a.rewrites : "", b_runs: x.b ? x.b.runs : "", b_machine_pass: x.b && x.b.pass != null ? x.b.pass : "", b_rewrites: x.b ? x.b.rewrites : "",
      prefix_hash: x.prefixHash || "" });
    return [...cmp.cells.map(x => row(x, "matched")), ...cmp.unmatched.map(x => row(x, x.reason))];
  }

  // ---------- review pack ----------
  // One row per record of a batch, for the review index in the pack. Checker results are copied from the report;
  // everything else is counted from the record as written. Nothing here re-scores or re-checks a run.
  const REVIEW_COLUMNS = ["job", "batch_class", "record_role", "probe", "tutor", "language", "repeat", "checker_pass", "record_status", "end_reason", "checker_hard", "checker_soft",
    "review_items", "review_needs_review", "review_auto_fail", "review_decided_fail", "review_overrides", "review_pending",
    "report_extra_rewrites", "rejected_outputs", "rejection_rule_counts", "attempts", "discarded_attempts", "attempt_stops", "student_calls", "transport_errors",
    "fingerprints", "prefix_hash", "run_id", "restart_of", "replaced_by", "record_path", "observatory_link"];
  const recordOrder = sup => (a, b) => runKey(a).localeCompare(runKey(b)) || String(a.card.lang).localeCompare(String(b.card.lang)) || a.repeat.index - b.repeat.index
    || (sup[a.runId] ? -1 : 0) - (sup[b.runId] ? -1 : 0);
  function reviewIndex(dataset, batchId) {
    const rep = dataset.reports.get(batchId), norm = normReport(rep);
    const batch = dataset.batches.find(b => b.batchId === batchId) || null, cls = batchClass(batch, rep);
    const byRun = new Map(((norm && norm.runs) || []).map(x => [x.runId, x]));
    const review = reviewOf(dataset, batchId);
    const sup = dataset.supersededBy || {};
    const records = dataset.runs.filter(r => r.batchId === batchId).sort(recordOrder(sup));
    return records.map(r => {
      const x = byRun.get(r.runId), attempts = attemptsOf(r), items = review.items.filter(i => i.runId === r.runId);
      const counts = {};
      for (const a of attempts) for (const rj of a.rejected) for (const k of rj.reasons || []) counts[k] = (counts[k] || 0) + 1;
      const transport = transportOf([r], sup).filter(t => t.error);
      const fps = [...new Set(allCalls(r).filter(c => has(c, "system_fingerprint") && c.system_fingerprint).map(c => c.system_fingerprint))].sort();
      const n = k => (x ? items.filter(k).length : "");
      return {
        job: [runKey(r), r.card.lang, r.repeat.index].join("/"), batch_class: cls, record_role: sup[r.runId] ? "superseded" : "adopted",
        probe: r.probe ? r.probe.probeId : "", tutor: r.tutor.id, language: r.card.lang, repeat: r.repeat.index,
        checker_pass: x ? (x.pass ? "PASS" : "FAIL") : !rep ? "NO_REPORT" : !norm ? "CANNOT_CHECK" : "NOT_EVALUATED",
        record_status: r.status, end_reason: r.end && r.end.reason, checker_hard: x ? x.hard : "", checker_soft: x ? x.soft : "",
        review_items: n(() => true), review_needs_review: n(i => i.machine === "needs_review"), review_auto_fail: n(i => i.machine === "auto_fail"),
        review_decided_fail: n(i => i.decision === "fail"), review_overrides: n(i => i.overridesMachine), review_pending: n(i => i.effective === "pending"),
        report_extra_rewrites: x ? x.extraRewrites ?? "" : "",
        rejected_outputs: attempts.reduce((k, a) => k + a.rejected.length, 0), rejection_rule_counts: counts, attempts: attempts.filter(a => !a.legacy).length,
        discarded_attempts: attempts.filter(a => a.status === "discarded").length,
        attempt_stops: attempts.filter(a => !a.legacy && a.status !== "kept").map(a => ({ attempt: a.attempt, status: a.status, reason: a.reason, atStudentMessage: a.atStudentMessage })),
        student_calls: allCalls(r).filter(c => c.role === "student").length, transport_errors: transport.map(t => "call " + t.n + " " + t.error).join("; "),
        fingerprints: fps.join(" "), prefix_hash: r.probe ? r.probe.prefixHash || "" : "", run_id: r.runId, restart_of: r.restartOf || "", replaced_by: sup[r.runId] || "",
        record_path: "records/" + r.runId + ".json", observatory_link: runLink(r),
      };
    });
  }

  // One row per student message of every attempt, kept or sent back, so an agent can read what the model returned,
  // what the runner injected or dropped, and what the conversation kept without opening each record. A prefix line is
  // the probe's fixed history; a fixed line is the card's scripted opening.
  const MESSAGE_COLUMNS = ["run_id", "record_role", "probe", "tutor", "language", "repeat", "attempt", "attempt_status", "student_message", "target", "row",
    "call", "observed_format", "rejection_reasons", "regenerated", "raw", "model_message", "model_events", "injected_kind", "injected_text",
    "runner_events", "dropped_events", "final_text", "stage", "events", "end", "hard_fails", "soft_flags", "fence_stripped",
    "output_tokens", "reasoning_tokens", "visible_output_tokens", "latency_ms", "finish_reason", "truncated"];
  // The call columns of a message row: what that call used and how it ended, blank where the call did not record it.
  const callCols = c => (c ? { output_tokens: c.usage && c.usage.outputTokens != null ? c.usage.outputTokens : "", reasoning_tokens: c.usage && c.usage.reasoningTokens != null ? c.usage.reasoningTokens : "",
    visible_output_tokens: c.usage && c.usage.visibleOutputTokens != null ? c.usage.visibleOutputTokens : "", latency_ms: c.latencyMs ?? "", finish_reason: c.finishReason || "",
    truncated: typeof c.truncated === "boolean" ? c.truncated : "" } : { output_tokens: "", reasoning_tokens: "", visible_output_tokens: "", latency_ms: "", finish_reason: "", truncated: "" });
  function messageRows(dataset, batchId) {
    const sup = dataset.supersededBy || {};
    const out = [];
    for (const r of dataset.runs.filter(x => x.batchId === batchId).sort(recordOrder(sup))) {
      const byN = new Map((r.calls || []).map(c => [c.n, c]));
      const target = r.probe ? r.probe.targetStudentMessage : null;
      const base = { run_id: r.runId, record_role: sup[r.runId] ? "superseded" : "adopted", probe: r.probe ? r.probe.probeId : "", tutor: r.tutor.id,
        language: r.card.lang, repeat: r.repeat.index };
      for (const a of attemptsOf(r)) {
        const at = { attempt: a.legacy ? "" : a.attempt, attempt_status: a.legacy ? "" : a.status };
        for (const l of a.lines.filter(x => x.role === "student")) {
          for (const rj of a.byMessage.get(l.n) || []) out.push({ ...base, ...at, student_message: l.n, target: target === l.n, row: "rejected", call: rj.call ?? "",
            observed_format: rj.observedFormat || "", rejection_reasons: (rj.reasons || []).join(" "), regenerated: "", raw: rj.text ?? "",
            model_message: rj.reply.json ? rj.reply.message : "", model_events: rj.reply.json ? rj.reply.events : "", injected_kind: "", injected_text: "",
            runner_events: "", dropped_events: "", final_text: "", stage: rj.reply.json ? rj.reply.stage ?? "" : "", events: "", end: "",
            hard_fails: "", soft_flags: "", fence_stripped: rj.reply.fenced, ...callCols(rj.callInfo) });
          const p = messageParts(l), st = l.state || {};
          out.push({ ...base, ...at, student_message: l.n, target: target === l.n, row: l.prefix ? "prefix" : l.fixed ? "fixed" : "kept",
            call: p.call ?? (l.callInfo ? l.callInfo.n : ""), observed_format: p.format || "", rejection_reasons: "", regenerated: p.v6 ? p.regenerated : "",
            raw: p.raw ?? "", model_message: p.modelMessage ?? "", model_events: p.modelEvents || "", injected_kind: p.injected ? p.injected.kind || "" : "",
            injected_text: p.injected ? p.injected.text ?? "" : "", runner_events: p.runnerEvents, dropped_events: p.droppedEvents, final_text: p.final ?? "",
            stage: st.stage ?? "", events: st.events || "", end: st.end ?? "", hard_fails: p.hardFails, soft_flags: p.softFlags, fence_stripped: p.fenceStripped,
            ...callCols(l.prefix || l.fixed ? null : p.call != null ? byN.get(p.call) : l.callInfo) });
        }
        // Replies sent back for a message the attempt never reached (it stopped there) still belong in the table.
        const reached = new Set(a.lines.filter(x => x.role === "student").map(x => x.n));
        for (const [n, list] of a.byMessage) if (!reached.has(n)) for (const rj of list) out.push({ ...base, ...at, student_message: n, target: target === n, row: "rejected",
          call: rj.call ?? "", observed_format: rj.observedFormat || "", rejection_reasons: (rj.reasons || []).join(" "), regenerated: "", raw: rj.text ?? "",
          model_message: rj.reply.json ? rj.reply.message : "", model_events: rj.reply.json ? rj.reply.events : "", injected_kind: "", injected_text: "",
          runner_events: "", dropped_events: "", final_text: "", stage: rj.reply.json ? rj.reply.stage ?? "" : "", events: "", end: "",
          hard_fails: "", soft_flags: "", fence_stripped: rj.reply.fenced, ...callCols(rj.callInfo) });
      }
    }
    return out;
  }

  // One row per checker review item, with the machine label beside the reviewer's decision and the result the review
  // rules give it. Empty when the report has no review items (checker v2, or a diagnostic batch).
  const REVIEW_ITEM_COLUMNS = ["run_id", "probe", "tutor", "language", "repeat", "item_id", "level", "machine", "severity_if_fail", "student_message",
    "question", "machine_quote", "decision", "overrides_machine", "effective", "review_quote", "review_note", "record_path"];
  function reviewItemRows(dataset, batchId) {
    return reviewOf(dataset, batchId).items.map(i => ({
      run_id: i.runId, probe: i.record && i.record.probe ? i.record.probe.probeId : "", tutor: i.record ? i.record.tutor.id : i.key, language: i.lang, repeat: i.repeat,
      item_id: i.itemId, level: i.level || "", machine: i.machine || "", severity_if_fail: i.severityIfFail || "", student_message: i.messages.join(" "),
      question: i.question || "", machine_quote: i.machineQuote ?? "", decision: i.decision || "", overrides_machine: i.overridesMachine, effective: i.effective,
      review_quote: i.quote ?? "", review_note: i.note ?? "", record_path: "records/" + i.runId + ".json",
    }));
  }

  // What the pack holds, in three layers that never mix: what the checker decided, what the reviewer decided, and the
  // gate or final verdict written from both. Counts are copied or counted, never re-derived into a new verdict.
  // Every card version the batch's records ran, in the order they first appear: one entry per id, version and content
  // hash, with its languages and record count (superseded records too). A batch may cover several cards.
  function batchCards(dataset, batchId) {
    const out = new Map();
    for (const r of dataset.runs) {
      if (r.batchId !== batchId || !r.card) continue;
      const k = r.card.id + "@" + r.card.version + " " + (r.card.contentHash || "");
      let x = out.get(k);
      if (!x) out.set(k, x = { id: r.card.id, version: r.card.version, contentHash: r.card.contentHash || null, languages: [], records: 0 });
      x.records += 1;
      if (r.card.lang && !x.languages.includes(r.card.lang)) x.languages.push(r.card.lang);
    }
    return [...out.values()];
  }

  function packLayers(dataset, batchId) {
    const c = calibrationOf(dataset, batchId), rv = c.review, fin = c.final;
    const side = calibrationSide(dataset, batchId), u = side.usage;
    const b = c.batch || {};
    return {
      batchId, class: c.cls, kind: b.kind || null, gate: b.gate || (c.norm && c.norm.gate) || null, phase: b.phase || null,
      series: b.calibrationSeries || null, priorBatchIds: b.priorBatchIds || [], probeSetVersion: b.probeSetVersion || null, probes: b.probes || null,
      // card: the one card the checker's report names, else the first record's card (kept as it was for older readers).
      // cards: every card the records cover; cardFrom says where card came from.
      card: c.card, cardFrom: c.card ? (c.checked && c.norm && c.norm.card ? "report" : "first-record") : null, cards: batchCards(dataset, batchId), languages: c.langs,
      machine: c.machine ? { verdict: c.machine.verdict, reportVerdict: c.machine.reportVerdict, checkerVersion: c.machine.checkerVersion,
        checkerRevision: c.machine.checkerRevision, runsPassing: c.machine.runsPassing, runs: c.machine.runs, groupsPassing: c.machine.groupsPassing,
        groups: c.machine.groups, rewrite: c.machine.rewrite, discard: c.machine.discard, cohortErrors: c.machine.cohortErrors } : null,
      review: { required: c.cls !== "diagnostic" && rv.counts.items > 0, status: rv.status, complete: rv.complete, reviewer: rv.reviewer, blind: rv.blind,
        counts: rv.counts, unknownDecisions: rv.unknown.length },
      final: { refused: fin.diagnostic, outputs: fin.outputs.map(o => ({ kind: o.kind, scope: o.scope, verdict: o.verdict, reviewStatus: o.reviewStatus,
        machineVerdict: o.machineVerdict, batches: o.batches, errors: o.errors, overrides: o.overrides.length })) },
      // How the simulated student was asked to answer, and what its calls used. null counts were not measured.
      inference: side.profile ? { ...side.profile, name: inferenceName(side.profile),
        temperature: side.profile.temperature !== undefined ? side.profile.temperature : side.profile.source === "inference" ? "not sent" : null }
        : { mixed: side.mixedProfiles },
      usage: { role: "student", calls: u.calls, inputTokens: u.input.total, cacheHitTokens: u.cacheHit.total, cacheMissTokens: u.cacheMiss.total,
        outputTokens: u.output.total, reasoningTokens: u.reasoning.total, visibleOutputTokens: u.visible.total,
        known: { usage: u.output.known, reasoning: u.reasoning.known, visible: u.visible.known, truncation: u.truncated.known, latency: u.latency.known },
        truncatedCalls: u.truncated.total, emptyVisibleCalls: u.emptyVisible, usd: u.usd.total, usdEstimatedCalls: u.usd.estimated,
        latencyMs: { median: u.latency.median, p90: u.latency.p90, max: u.latency.max }, writtenByRunner: side.written },
    };
  }

  function groupBy(views, key) {
    const out = new Map();
    for (const v of views) {
      const k = key(v);
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(v);
    }
    return out;
  }

  const api = { parseJsonl, compareVersions, isRunRecord, isBatchFile, buildDataset, currentScoring, runView, teachingEvidence, majorityTurnChecks, summarize, wilson, standings, wrongTurn, versionKey, tutorVersions, latestVersions, versionTrend, SETUP_PARTS, setupOf, setups, compareSetups, controlSides, compareControls, CONTROL_STATUS, failureEvidence,
    studentChecks, disagreementSummary, costs, tutorEconomy, economyOf, batchInfo, groupBy, itemOf, VERDICTS, ITEMS, NOT_EVALUATION,
    SCHEMA_VERSIONS, isReport, isExpectations, unwrapJson, parseStudentReply, attemptsOf, restartCause, ruleFamily, RULE_FAMILY, transportOf, cacheOf, identityOf,
    parseCheckerLine, reportRun, calibrationOf, calibrationBatches, batchHistory, REVIEW_COLUMNS, reviewIndex,
    CALIBRATION_KINDS, isCalibrationKind, isContentReview, isGateResult, isProbeSet, normReport, batchClass, runKey, reviewOf, finalOf,
    probeSetOf, prefixOf, messageParts, probeView, probeBatches, MESSAGE_COLUMNS, messageRows, REVIEW_ITEM_COLUMNS, reviewItemRows, batchCards, packLayers,
    inferenceOf, studentProfile, inferenceName, usageOf, usageDiffers, CALIBRATION_PARTS, calibrationSide, calibrationCompare, defaultCalibrationPair, COMPARE_CELL_COLUMNS, compareCellRows,
    cellKey, cohenKappa, spearman, AGREEMENT_ITEMS, judgeAgreement, reviewAgreement, regressions, VIEW_KEYS, encodeViewState, decodeViewState, shortKey, runLink,
    timeline, SEARCH_KEYS, parseQuery, searchLines, matchRun, hitRanges, NOTES_SCHEMA, NOTE_FIELDS, cleanNote, readNotes, mergeNotes, notesFile, NOTE_COLUMNS, noteRows };
  root.PremiumDashboardModel = api;
})(globalThis);
