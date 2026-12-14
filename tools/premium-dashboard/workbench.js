// Workbench: read-only readers for the two files Core writes for a premium run, and the commands that go with them.
//   Plan (tutorbench.premium-plan v1): what `premium plan` writes. Which positions a run would visit, their state in
//     the ledger, upper bounds on calls, a cost envelope, the budget and the blockers. Core: src/premium/planning.ts,
//     contract src/premium/plan-contract.ts, docs/premium-plan.md.
//   Progress (tutorbench.premium-progress v1): what `premium run|calibrate --workbench` appends to
//     <out>/progress/<batchId>.jsonl, one event per line. Core: src/premium/progress.ts, docs/premium-progress.md.
// Nothing here plans, schedules, prices or scores. Every number shown comes from one of these files as written. The
// shape checks follow Core's readers field by field, so a file Core would refuse is refused here too; Core's own
// isPremiumPlan stays the final word, and the local helper (workbench-server.mjs) runs it. Nothing here goes on the network.
(function (root) {
  "use strict";

  const PLAN_SCHEMA = "tutorbench.premium-plan";
  const PROGRESS_SCHEMA = "tutorbench.premium-progress";
  const PLAN_STATUSES = ["ready", "partial", "blocked"];
  const JOB_STATES = ["new", "complete", "restart", "unknown"];
  const ROLES = ["tutor", "student", "judge"];
  const EVENTS = ["batch_start", "job_start", "job_end", "batch_stop", "batch_end"];
  const JOB_STATUSES = ["scored", "unscored", "error", "student_invalid", "needs_review"];
  const STOP_REASONS = ["operator_stop", "budget_stop", "actual_over_budget", "unknown_cost", "model_version_drift", "provider_error", "output_limit_exceeded"];
  const LANGUAGES = ["zh-CN", "en"];
  // The options `premium plan` passes through to the run it plans (planning.ts `allowed`), in the order a form shows them.
  const PLAN_OPTIONS = ["config", "cards", "card-id", "judge-prompts", "tape", "student-tape", "expectations", "phase", "probes",
    "probe-id", "diagnostic-budget-id", "checker", "calibration", "report", "review", "live-student", "out"];
  const CLI = ["node", "dist/src/cli/premium.js"];

  // ---------- a small reader, the same rules as src/premium/schema.ts ----------
  class Invalid extends Error { constructor(field) { super(field); this.field = field; } }
  const invalid = f => { throw new Invalid(f); };
  const str = (v, f) => (typeof v === "string" && v.trim() ? v : invalid(f));
  const bool = (v, f) => (typeof v === "boolean" ? v : invalid(f));
  const amount = (v, f) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : invalid(f));
  const integer = (v, f) => (Number.isSafeInteger(v) && amount(v, f) === v ? v : invalid(f));
  const positive = (v, f) => (integer(v, f) > 0 ? v : invalid(f));
  const id = (v, f) => {
    const s = str(v, f);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/u.test(s) || /\.$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/iu.test(s)) invalid(f);
    return s;
  };
  const choices = (...options) => (v, f) => (options.includes(v) ? v : invalid(f));
  const list = read => (v, f) => (Array.isArray(v) ? v.map((x, i) => read(x, f + "[" + i + "]")) : invalid(f));
  const nullable = read => (v, f) => (v === null ? null : read(v, f));
  const optional = read => (v, f) => (v === undefined ? undefined : read(v, f));
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const shape = fields => (v, f) => {
    if (!isObj(v)) invalid(f);
    for (const k of Object.keys(v)) if (!Object.prototype.hasOwnProperty.call(fields, k)) invalid(f + "." + k + " (unexpected)");
    const out = {};
    for (const [k, read] of Object.entries(fields)) { const x = read(v[k], f + "." + k); if (x !== undefined) out[k] = x; }
    return out;
  };
  const run = (v, f) => (/^run-[a-f0-9]{64}$/u.test(str(v, f)) ? v : invalid(f));
  const digest = (v, f) => (/^sha256:[a-f0-9]{64}$/u.test(str(v, f)) ? v : invalid(f));
  const stamp = (v, f) => { const s = str(v, f); let ok; try { ok = new Date(s).toISOString() === s; } catch { ok = false; } return ok ? s : invalid(f); };
  const uuid = (v, f) => (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u.test(str(v, f)) ? v : invalid(f));
  const one = (v, f) => (v === 1 ? 1 : invalid(f));
  const need = (ok, f) => { if (!ok) invalid(f); };

  // ---------- plan ----------
  const model = shape({ id, provider: id, developer: id, requestedModel: id, pinnedVersion: id });
  const issue = shape({ code: str, stage: str });
  const usd = nullable(amount);
  const planShape = shape({
    schema: choices(PLAN_SCHEMA), schemaVersion: one,
    generatedBy: shape({ command: choices("premium plan"), gitCommit: nullable(str) }),
    target: choices("run", "calibrate"), mode: choices("offline_replay", "hybrid_calibration"),
    batchId: nullable(id), kind: nullable(choices("evaluation", "calibration", "calibration-probe")), configSha256: nullable(digest),
    cards: list(shape({ id, version: id, contentHash: digest })), languages: list(choices(...LANGUAGES)), repeats: nullable(positive),
    tutors: list(model), student: nullable(model), judges: list(model), alternates: list(model),
    panels: list(shape({ tutorId: id, judgeIds: list(id) })),
    jobs: list(shape({ runId: run, effectiveRunId: nullable(run), restartOf: nullable(run), cardId: id, lang: choices(...LANGUAGES),
      repeatIndex: positive, tutorId: nullable(id), probeId: nullable(id), state: choices(...JOB_STATES) })),
    counts: shape({ jobs: integer, new: integer, complete: integer, restart: integer, unknown: integer }),
    ledger: shape({ status: choices("absent", "read_only", "unavailable"), snapshotIdentity: nullable(digest), batchStatus: nullable(str), spentUsd: usd, sharedSpentUsd: usd }),
    callUpperBound: list(shape({ role: choices(...ROLES), model: id, unit: choices("logical_generation", "transport_attempt"), simulated: bool,
      scope: choices("remaining"), calls: nullable(integer), basis: str, reservationUsdPerAttempt: usd, assumedMessages: integer, outputTokens: positive })),
    costEnvelopeUsd: shape({ status: choices("bounded", "estimated", "unknown"), total: usd, byRole: shape({ tutor: usd, student: usd, judge: usd }), basis: str }),
    budget: shape({ budgetUsd: usd, reserveUsd: usd, hardCapUsd: usd, spentUsd: usd, sharedSpentUsd: usd, withinBudget: nullable(bool) }),
    blockers: list(issue), warnings: list(issue), unchecked: list(issue), status: choices(...PLAN_STATUSES),
    command: shape({ argv: list(str), powershell: nullable(str), executionRequiresAuthorization: bool }),
  });

  // The plan as Core wrote it, or why it cannot be read. Only cross-field rules a reader relies on are checked here
  // (counts, status against blockers, the command's shape, unknown money staying null); Core's isPremiumPlan also
  // recomputes run ids and the cost envelope, and the helper runs that check before a plan reaches the page.
  function checkPlan(v) {
    const p = planShape(v, "plan");
    const blocked = p.status === "blocked";
    need(blocked === p.blockers.length > 0, "plan.status (blockers)");
    need(p.status !== "ready" || (!p.counts.unknown && !p.unchecked.length), "plan.status (ready with unchecked)");
    need(p.counts.jobs === p.jobs.length, "plan.counts.jobs");
    for (const s of JOB_STATES) need(p.counts[s] === p.jobs.filter(j => j.state === s).length, "plan.counts." + s);
    need(p.generatedBy.gitCommit === null || /^[0-9a-f]{40,64}$/u.test(p.generatedBy.gitCommit), "plan.generatedBy.gitCommit");
    const c = p.command;
    need(c.argv[0] === CLI[0] && c.argv[1] === CLI[1] && c.argv[2] === p.target, "plan.command.argv");
    need(c.executionRequiresAuthorization === (p.mode === "hybrid_calibration"), "plan.command.executionRequiresAuthorization");
    need(!((blocked || c.executionRequiresAuthorization) && c.powershell !== null), "plan.command.powershell");
    need(p.callUpperBound.length % 2 === 0, "plan.callUpperBound (pairs)");
    for (let i = 0; i < p.callUpperBound.length; i += 2) {
      const a = p.callUpperBound[i], b = p.callUpperBound[i + 1];
      need(a.unit === "logical_generation" && b.unit === "transport_attempt" && a.role === b.role && a.model === b.model, "plan.callUpperBound[" + i + "]");
    }
    const cost = p.costEnvelopeUsd;
    need((cost.status === "unknown") === (cost.total === null), "plan.costEnvelopeUsd.total");
    need(p.budget.spentUsd === p.ledger.spentUsd && p.budget.sharedSpentUsd === p.ledger.sharedSpentUsd, "plan.budget.spentUsd");
    need(p.budget.withinBudget !== true || (!blocked && cost.status === "bounded"), "plan.budget.withinBudget");
    for (const j of p.jobs) {
      need(!!j.probeId !== !!j.tutorId, "plan.jobs (one tutor or probe)");
      need((j.state === "restart") === !!j.restartOf, "plan.jobs (restartOf)");
      need(!(["unknown", "complete"].includes(j.state) && j.effectiveRunId !== null), "plan.jobs (effectiveRunId)");
    }
    return p;
  }
  const isPlan = v => isObj(v) && v.schema === PLAN_SCHEMA;
  // null when v is not a plan at all; { plan } or { error: { code, detail } } when it claims to be one.
  function readPlan(v, path) {
    if (!isPlan(v)) return null;
    try { return { plan: checkPlan(v) }; } catch (e) {
      return { error: { code: "workbench_plan_invalid", detail: (path ? path + ": " : "") + (e instanceof Invalid ? e.field : "unreadable") } };
    }
  }

  // Positions laid out the way a plan enumerates them: one row per seat (a tutor, or a probe in a probe batch), one
  // column per card and language, each cell the repeats in order. Counts are the plan's own.
  function planMatrix(p) {
    const seatOf = j => j.probeId || j.tutorId;
    const seats = [], cols = [], cells = new Map();
    for (const j of p.jobs) {
      const seat = seatOf(j), col = j.cardId + "\u0000" + j.lang;
      if (!seats.includes(seat)) seats.push(seat);
      if (!cols.some(c => c.key === col)) cols.push({ key: col, cardId: j.cardId, lang: j.lang });
      const k = seat + "\u0001" + col;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(j);
    }
    for (const arr of cells.values()) arr.sort((a, b) => a.repeatIndex - b.repeatIndex);
    return { seats, cols, cell: (seat, col) => cells.get(seat + "\u0001" + col.key) || [], probe: p.kind === "calibration-probe" };
  }
  // The call bounds, one row per role and model: logical generations beside transport attempts, never added together.
  function callRows(p) {
    const rows = [];
    for (let i = 0; i < p.callUpperBound.length; i += 2) {
      const a = p.callUpperBound[i], b = p.callUpperBound[i + 1];
      rows.push({ role: a.role, model: a.model, simulated: a.simulated, logical: a.calls, transport: b.calls,
        perAttemptUsd: b.reservationUsdPerAttempt, outputTokens: b.outputTokens, assumedMessages: b.assumedMessages,
        basisLogical: a.basis, basisTransport: b.basis });
    }
    return rows;
  }
  // What the budget line shows. With a shared budget (a calibration series, a diagnostic budget) Core compares the
  // shared spend, which already includes this batch, so that one is the spend on the line and the two are never added.
  // An offline replay pays nobody: Core marks every call of that mode simulated, but a replan after the batch finished
  // has no calls left to mark, so the mode itself also says the amounts are the price table's, not money spent.
  function budgetLine(p) {
    const b = p.budget;
    const shared = b.sharedSpentUsd !== null;
    return { spent: shared ? b.sharedSpentUsd : b.spentUsd, batchSpent: b.spentUsd, shared, budget: b.budgetUsd, reserve: b.reserveUsd,
      hardCap: b.hardCapUsd, envelope: p.costEnvelopeUsd.total, envelopeStatus: p.costEnvelopeUsd.status, within: b.withinBudget,
      simulated: p.mode === "offline_replay" || (p.callUpperBound.length > 0 && p.callUpperBound.every(r => r.simulated)) };
  }

  // ---------- progress ----------
  const common = { schema: choices(PROGRESS_SCHEMA), schemaVersion: one, at: stamp, batchId: id, invocationId: uuid, seq: positive,
    jobsDone: integer, jobsTotal: positive, spentUsd: nullable(amount), sharedSpentUsd: optional(nullable(amount)) };
  const jobFields = { logicalRunId: run, runId: run, restartOf: optional(run) };
  const eventShape = {
    batch_start: shape({ ...common, event: choices("batch_start") }),
    job_start: shape({ ...common, ...jobFields, event: choices("job_start") }),
    job_end: shape({ ...common, ...jobFields, event: choices("job_end"), status: choices(...JOB_STATUSES) }),
    batch_stop: shape({ ...common, event: choices("batch_stop"), reason: choices(...STOP_REASONS) }),
    batch_end: shape({ ...common, event: choices("batch_end"), status: choices("complete") }),
  };
  // The same rules as isPremiumProgressEvent.
  function readEvent(v) {
    try {
      if (!isObj(v) || typeof v.event !== "string" || !Object.prototype.hasOwnProperty.call(eventShape, v.event)) return null;
      const e = eventShape[v.event](v, "progress");
      if (e.jobsDone > e.jobsTotal || (e.seq === 1) !== (e.event === "batch_start")) return null;
      if ("runId" in e && ((e.logicalRunId !== e.runId) !== !!e.restartOf || e.runId === e.restartOf)) return null;
      if (e.event === "batch_end") return e.jobsDone === e.jobsTotal ? e : null;
      if ((e.event === "job_start" || (e.event === "batch_stop" && e.reason === "operator_stop")) && e.jobsDone >= e.jobsTotal) return null;
      return e;
    } catch { return null; }
  }

  // An append-only stream read in pieces: frame on LF, accept CRLF, keep an unterminated tail until its LF arrives and
  // never treat it as an event. A line that is not a valid event, or names another batch, is counted as a gap.
  function progressReader(batchId) {
    const s = { batchId, tail: "", lines: 0, events: [], malformed: [], otherBatch: 0 };
    return {
      feed(text) {
        const all = s.tail + String(text);
        const parts = all.split("\n");
        s.tail = parts.pop();
        for (const raw of parts) {
          s.lines++;
          const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
          if (!line.trim()) continue;
          let v;
          try { v = JSON.parse(line); } catch { s.malformed.push(s.lines); continue; }
          const e = readEvent(v);
          if (!e) { s.malformed.push(s.lines); continue; }
          if (batchId && e.batchId !== batchId) { s.otherBatch++; continue; }
          s.events.push(e);
        }
        return this;
      },
      state: () => analyzeProgress(s),
    };
  }
  const readProgress = (text, batchId) => progressReader(batchId).feed(text).state();

  // Group by invocation in file order and check each the way docs/premium-progress.md asks: one batch_start with seq 1,
  // consecutive seq, a constant jobsTotal, job_start and job_end in pairs, nothing after a terminal event. Problems are
  // listed, never repaired. The newest event carries the counts; spend is Core's committed estimate, not a bill.
  function analyzeProgress(s) {
    const invocations = [], byId = new Map();
    const issues = [];
    for (const e of s.events) {
      let inv = byId.get(e.invocationId);
      if (inv && invocations[invocations.length - 1] !== inv && !inv.interleaved) { inv.interleaved = true; inv.issues.push("progress_interleaved"); }
      if (!inv) {
        inv = { id: e.invocationId, events: [], start: null, terminal: null, open: null, issues: [], jobsTotal: e.jobsTotal, jobs: [], lastSeq: 0, interleaved: false };
        byId.set(e.invocationId, inv); invocations.push(inv);
        if (e.event !== "batch_start") inv.issues.push("progress_no_start");
      }
      if (inv.terminal) inv.issues.push("progress_after_end");
      if (e.seq === inv.lastSeq) inv.issues.push("progress_seq_repeat");
      else if (e.seq < inv.lastSeq) inv.issues.push("progress_seq_order");
      else if (e.seq !== inv.lastSeq + 1) inv.issues.push("progress_seq_gap");
      inv.lastSeq = Math.max(inv.lastSeq, e.seq);
      if (e.jobsTotal !== inv.jobsTotal) inv.issues.push("progress_total_changed");
      if (e.event === "batch_start") { if (inv.start) inv.issues.push("progress_seq_repeat"); inv.start = e; }
      if (e.event === "job_start") {
        if (inv.open) inv.issues.push("progress_unmatched_start");
        inv.open = { logicalRunId: e.logicalRunId, runId: e.runId, restartOf: e.restartOf || null, startedAt: e.at, endedAt: null, status: null };
        inv.jobs.push(inv.open);
      }
      if (e.event === "job_end") {
        if (inv.open && inv.open.runId === e.runId) { inv.open.endedAt = e.at; inv.open.status = e.status; inv.open = null; }
        else {
          inv.issues.push("progress_unmatched_end");
          inv.jobs.push({ logicalRunId: e.logicalRunId, runId: e.runId, restartOf: e.restartOf || null, startedAt: null, endedAt: e.at, status: e.status });
        }
      }
      if (e.event === "batch_stop" || e.event === "batch_end") {
        if (inv.open) { inv.issues.push("progress_unmatched_start"); inv.open = null; }
        inv.terminal = e;
      }
      inv.events.push(e);
    }
    for (const inv of invocations) { inv.issues = [...new Set(inv.issues)]; inv.first = inv.events[0]; inv.last = inv.events[inv.events.length - 1]; }
    if (s.malformed.length) issues.push({ code: "progress_gap", lines: s.malformed.slice(0, 20), n: s.malformed.length });
    if (s.otherBatch) issues.push({ code: "progress_other_batch", n: s.otherBatch });
    if (s.tail.trim()) issues.push({ code: "progress_partial_line" });
    const latest = s.events.length ? s.events[s.events.length - 1] : null;
    const lastInv = invocations[invocations.length - 1] || null;
    // What the file alone says about the newest invocation. "open" is a run still going, or one that ended without a
    // terminal event (a crash, a lost line); only the process that ran it can tell which.
    const phase = !lastInv ? "none" : lastInv.terminal ? (lastInv.terminal.event === "batch_end" ? "complete" : "stopped") : "open";
    // Each position's newest job_end across invocations, keyed by its logical run id.
    const positions = new Map();
    for (const inv of invocations) for (const j of inv.jobs) {
      const prev = positions.get(j.logicalRunId);
      positions.set(j.logicalRunId, { status: j.status, runId: j.runId, running: j.status === null && inv === lastInv && !lastInv.terminal, attempts: (prev ? prev.attempts : 0) + 1 });
    }
    return { batchId: s.batchId, events: s.events, invocations, latest, phase, stopReason: phase === "stopped" ? lastInv.terminal.reason : null,
      positions, issues, lines: s.lines, partialLine: !!s.tail.trim() };
  }

  // How long each invocation ran, from its first event to its terminal event, and the total. An invocation without a
  // terminal event is timed to its last event and marked open: its time is a lower bound. The waits between a stop and
  // the next resume lie between invocations, so they are never counted. Only the events' own timestamps are used.
  function activeTime(state) {
    const at = e => (e && typeof e.at === "string" ? Date.parse(e.at) : NaN);
    const runs = ((state && state.invocations) || []).map(inv => {
      const from = at(inv.first), to = at(inv.terminal || inv.last);
      return { id: inv.id, ms: Number.isFinite(from) && Number.isFinite(to) && to >= from ? to - from : null, open: !inv.terminal };
    });
    const known = runs.filter(r => r.ms != null);
    return { runs, totalMs: known.length ? known.reduce((n, r) => n + r.ms, 0) : null, open: runs.filter(r => r.open).length, unknown: runs.length - known.length };
  }

  // ---------- commands ----------
  // Windows PowerShell 5.1 text for native argument passing, by the same rule as Core's powershell() in planning.ts:
  // refused (null) for an empty argument, a double or curly quote, a line break or --%; otherwise every argument in
  // single quotes, and trailing backslashes doubled where the argument holds whitespace.
  function psLine(argv) {
    if (!Array.isArray(argv) || !argv.length || argv.some(a => typeof a !== "string" || !a || /["\r\n‘-„]/u.test(a) || a === "--%")) return null;
    return "& " + argv.map(a => "'" + (/\s/u.test(a) ? a.replace(/\\+$/u, "$&$&") : a).replace(/'/gu, "''") + "'").join(" ");
  }
  const psPath = p => (typeof p === "string" && p && !/["\r\n‘-„]/u.test(p) ? "'" + p.replace(/'/gu, "''") + "'" : null);
  // The run a plan describes, observed: the plan's argv as Core wrote it, plus --workbench (docs/premium-progress.md).
  function runCommand(p) {
    const argv = [...p.command.argv, "--workbench"];
    return { argv, powershell: p.command.powershell === null ? null : p.command.powershell + " '--workbench'",
      runnable: p.status !== "blocked" && !p.command.executionRequiresAuthorization && p.mode === "offline_replay" };
  }
  // The operator's stop marker <out>/stop/<batchId>: create it (parent first) and remove it, as PowerShell lines.
  function stopCommands(out, batchId) {
    const dir = psPath(String(out).replace(/[\\/]+$/u, "") + "/stop"), file = psPath(String(out).replace(/[\\/]+$/u, "") + "/stop/" + batchId);
    if (!dir || !file || !batchId) return null;
    return { create: "New-Item -ItemType Directory -Force -Path " + dir + " | Out-Null; New-Item -ItemType File -Path " + file,
      remove: "Remove-Item -LiteralPath " + file, path: String(out).replace(/[\\/]+$/u, "") + "/stop/" + batchId };
  }
  // `premium plan` for a set of run options: [[option, value], ...] in PLAN_OPTIONS, value true for a flag.
  function planArgv(target, options, output) {
    if (!["run", "calibrate"].includes(target)) return null;
    const argv = [...CLI, "plan", "--target", target];
    for (const [k, v] of options) {
      if (!PLAN_OPTIONS.includes(k) || v === undefined || v === null || v === "" || v === false) continue;
      argv.push("--" + k);
      if (v !== true) argv.push(String(v));
    }
    argv.push("--output", output);
    return argv;
  }

  // ---------- config ----------
  // A premium config, recognised by the fields every one has. Read for the form only; Core validates it when it plans.
  function readConfig(v) {
    if (!isObj(v) || typeof v.batchId !== "string" || !Array.isArray(v.languages) || !Array.isArray(v.tutors) || !isObj(v.student) ||
        !Array.isArray(v.judges) || !isObj(v.prices) || typeof v.budgetUsd !== "number") return null;
    const who = m => (isObj(m) ? { id: String(m.id ?? "?"), label: typeof m.label === "string" ? m.label : null, provider: String(m.provider ?? "?"),
      model: String(m.requestedModel ?? "?"), version: String(m.pinnedVersion ?? "?") } : null);
    return { batchId: v.batchId, kind: typeof v.kind === "string" ? v.kind : "evaluation", purpose: typeof v.purpose === "string" ? v.purpose : null,
      languages: v.languages.filter(l => typeof l === "string"), repeats: v.repeats, budgetUsd: v.budgetUsd,
      reserveUsd: typeof v.reserveUsd === "number" ? v.reserveUsd : null, hardCapUsd: typeof v.hardCapUsd === "number" ? v.hardCapUsd : null,
      prices: typeof v.prices.version === "string" ? v.prices.version : null, judgeConfigVersion: typeof v.judgeConfigVersion === "string" ? v.judgeConfigVersion : null,
      tutors: v.tutors.map(who), student: who(v.student), judges: v.judges.map(who), alternates: (Array.isArray(v.alternates) ? v.alternates : []).map(who) };
  }
  // A copy of the config with the form's changes and nothing else: batch id, languages, repeats, the three budget
  // numbers and which tutors take part. Whether the result is a valid run is Core's question, asked by planning it.
  function editConfig(base, edits) {
    const c = JSON.parse(JSON.stringify(base));
    const changed = [];
    const set = (k, v) => { if (v === undefined || JSON.stringify(c[k]) === JSON.stringify(v)) return; if (v === null) delete c[k]; else c[k] = v; changed.push(k); };
    if (edits.batchId !== undefined) set("batchId", String(edits.batchId).trim());
    if (Array.isArray(edits.languages)) set("languages", c.languages.filter(l => edits.languages.includes(l)).concat(edits.languages.filter(l => !c.languages.includes(l))));
    for (const k of ["repeats", "budgetUsd", "reserveUsd", "hardCapUsd"]) if (edits[k] !== undefined) set(k, edits[k]);
    if (Array.isArray(edits.tutors)) set("tutors", c.tutors.filter(t => edits.tutors.includes(t.id)));
    return { config: c, changed };
  }

  root.ObservatoryWorkbench = { PLAN_SCHEMA, PROGRESS_SCHEMA, PLAN_STATUSES, JOB_STATES, ROLES, EVENTS, JOB_STATUSES, STOP_REASONS, PLAN_OPTIONS, CLI,
    isPlan, readPlan, planMatrix, callRows, budgetLine, readEvent, progressReader, readProgress, activeTime, psLine, runCommand, stopCommands, planArgv,
    readConfig, editConfig };
})(globalThis);
