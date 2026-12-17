import { lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { batchSpec, budgetChanged, budgetStop, checkBindings, jobs, nextJob } from "./batch.js";
import { hash } from "./cards.js";
import { verifyCompiled } from "./evaluation-spec.js";
import { currentCommit, parsePremium, readInputs, selectCards, type Options } from "./inputs.js";
import { configHash } from "./materials.js";
import { isPremiumPlan, type PremiumPlan } from "./plan-contract.js";
import { estimate } from "./plan-cost.js";
import { exists, inspectLedger } from "./plan-ledger.js";
import { configSchema, panel, sensitive, type Model } from "./provider.js";
import { replayTracks } from "./replay.js";
import { choices, invalid, InvalidField } from "./schema.js";
import { publish, safeJson } from "./store.js";

export { isPremiumPlan, type PremiumPlan };

const allowed = new Set(["config","cards","card-id","judge-prompts","tape","out","expectations","phase","probes",
  "probe-id","diagnostic-budget-id","checker","calibration","student-tape","live-student","report","review"]);
const identity = ({ id, provider, developer, requestedModel, pinnedVersion }: Model) =>
  ({ id, provider, developer, requestedModel, pinnedVersion });

export function powershell(argv: string[]) {
  if (argv.some(arg => !arg || /["\r\n\u2018-\u201e]/u.test(arg) || arg === "--%")) return null;
  // Windows PowerShell 5.1 为含空白的参数补双引号，尾部反斜杠必须成对。
  return "& " + argv.map(arg => {
    const native = /\s/u.test(arg) ? arg.replace(/\\+$/u, "$&$&") : arg;
    return "'" + native.replaceAll("'", "''") + "'";
  }).join(" ");
}

function parsePlan(args: string[], confirming = false) {
  const { values, tokens } = parsePremium(args, true);
  const target = choices("run","calibrate")(values.target, "plan.target");
  if ((!confirming && !values.output) || !values.out) invalid("plan.paths");
  const argv = ["node", "dist/src/cli/premium.js", target];
  const seen = new Set<string>();
  let unsupported = false;
  for (const token of tokens) {
    if (token.kind !== "option" || (seen.has(token.name) && !["report","review","probe-id"].includes(token.name)))
      invalid("plan.arguments");
    seen.add(token.name);
    if (["target","output"].includes(token.name)) continue;
    if (!allowed.has(token.name)) { unsupported = true; continue; }
    argv.push(args[token.index]!);
    if (token.value !== undefined && !token.value.trim()) invalid("plan.empty_argument");
    if (token.value !== undefined && !token.inlineValue) argv.push(token.value);
  }
  if (unsupported) argv.length = 3;
  else if (!seen.has("out")) argv.push("--out", values.out);
  safeJson(argv);
  return { values, target, argv, unsupported };
}

function createPlan({ target, argv, values, unsupported }: ReturnType<typeof parsePlan>) {
  let inputs: ReturnType<typeof readInputs> | undefined;
  let inflight: string | null = null;
  const live = !!values["live-student"];
  const p: PremiumPlan = {
    schema: "tutorbench.premium-plan", schemaVersion: 1, generatedBy: { command: "premium plan", gitCommit: null },
    target, mode: live ? "hybrid_calibration" : "offline_replay", batchId: null, kind: null, configSha256: null,
    cards: [], languages: [], repeats: null, tutors: [], student: null, judges: [], alternates: [], panels: [],
    jobs: [], counts: { jobs: 0, complete: 0, new: 0, restart: 0, unknown: 0 },
    ledger: { status: "unavailable", snapshotIdentity: null, batchStatus: null, spentUsd: null, sharedSpentUsd: null },
    callUpperBound: [], costEnvelopeUsd: { status: "unknown", total: null, byRole: { tutor: null, student: null, judge: null }, basis: "Inputs unavailable" },
    budget: { budgetUsd: null, reserveUsd: null, hardCapUsd: null, spentUsd: null, sharedSpentUsd: null, withinBudget: null },
    blockers: [], warnings: [], unchecked: [], status: "blocked",
    command: { argv, powershell: null, executionRequiresAuthorization: live },
  };
  let stage = "arguments";
  const block = (code: string) => p.blockers.push({ code, stage });
  const unchecked = (code: string) => p.unchecked.push({ code, stage });
  try {
    if (unsupported) invalid("plan.unsupported_operation");
    if (!values.config || !values.tape || !values.cards) invalid("plan.inputs");
    stage = "config";
    p.generatedBy.gitCommit = currentCommit();
    verifyCompiled(values.config, argv);
    const text = readFileSync(values.config, "utf8");
    p.configSha256 = configHash(text);
    const c = configSchema(JSON.parse(text), "config");
    safeJson(c);
    stage = "materials";
    const assets = selectCards(values);
    if (live) unchecked("live_credentials_and_dispatch");
    inputs = readInputs(target, values, c, assets, () => p.generatedBy.gitCommit!, true);
    const { execution: e, tape, studentTape } = inputs;
    if (target === "run" && values.probes !== undefined) invalid("plan.unused_probes");
    const prior = e.series?.phase === "G3" || e.series?.phase === "G4";
    if ((values.checker || values.calibration) && !e.series && !(live && values.phase)) invalid("plan.unused_checker");
    if (!prior && (values.report || values.review)) invalid("plan.unused_prior");
    if (values.checker) unchecked("external_checker");
    if (prior) unchecked("prior_gate_series_order_and_batch_identity");
    stage = "batch";
    const prepared = batchSpec(e), { spec } = prepared;
    if (!Number.isSafeInteger(spec.planned) || spec.planned > 100000) invalid("plan.size");
    p.batchId = c.batchId;
    p.kind = c.kind ?? "evaluation";
    p.cards = spec.cards.map(({ id, version, contentHash }) => ({ id, version, contentHash }));
    p.languages = c.languages;
    p.repeats = c.repeats;
    p.tutors = c.tutors.map(identity);
    p.student = identity(c.student);
    p.judges = c.judges.map(identity);
    p.alternates = c.alternates.map(identity);
    p.budget = { ...p.budget, budgetUsd: c.budgetUsd, reserveUsd: c.reserveUsd, hardCapUsd: spec.hardCapUsd };
    stage = "ledger";
    const root = resolve(values.out!);
    let snapshot: ReturnType<typeof inspectLedger> | undefined;
    try {
      snapshot = inspectLedger(root, e);
      inflight = snapshot.inflight;
      p.ledger = snapshot.ledger;
      p.budget.spentUsd = p.ledger.spentUsd;
      p.budget.sharedSpentUsd = p.ledger.sharedSpentUsd;
    } catch {
      unchecked("ledger_snapshot_and_bindings");
      p.warnings.push({ code: "ledger_unavailable", stage });
    }
    const seen = new Map(snapshot?.bindings);
    checkBindings(e, prepared, snapshot?.batches ?? [], (key, value) => {
      if (seen.has(key) && seen.get(key) !== value) block("version_drift");
      seen.set(key, value);
    }, undefined, prior);
    if (snapshot?.batch) budgetChanged(snapshot.batch, e);
    if (snapshot && !snapshot.batch && exists(join(root, "batches", c.batchId + ".json"))) block("batch_outside_ledger");
    if (snapshot && snapshot.inflight !== null) {
      if (!snapshot.records.has(snapshot.inflight)) block("calibration.unreconciled_inflight_job");
      else p.warnings.push({ code: "committed_inflight_marker", stage });
    }
    if (p.kind === "evaluation") p.panels = c.tutors.map(t => ({ tutorId: t.id, judgeIds: panel(c,t).map(j => j.id) }));
    const logical = [...jobs(e)];
    const remaining = [];
    const unknown = !snapshot || p.blockers.length > 0;
    for (const j of logical) {
      const next = unknown ? undefined : nextJob(j, key => snapshot!.records.get(key) ?? null, e.mode);
      const state = next === undefined ? "unknown" : next === null ? "complete" : next.restartOf ? "restart" : "new";
      p.jobs.push({ runId: j.runId, cardId: j.asset.card.id, lang: j.lang, repeatIndex: j.repeatIndex,
        tutorId: j.probe ? null : j.tutor.id, probeId: j.probe?.probeId ?? null, state,
        restartOf: next?.restartOf ?? null, effectiveRunId: next?.runId ?? null });
      p.counts[state]++;
      p.counts.jobs++;
      if (next && exists(join(root, "records", next.runId + ".json"))) block("record_outside_ledger");
      if (next !== null) remaining.push(j);
    }
    if (p.counts.jobs !== spec.planned) invalid("plan.manifest");
    stage = "budget";
    Object.assign(p, estimate(e, remaining, unknown));
    const { spentUsd, sharedSpentUsd, batchStatus } = p.ledger;
    const spent = e.series || e.diagnosticBudgetId ? sharedSpentUsd : spentUsd;
    const stop = snapshot ? budgetStop(c, spent) : null;
    const stopped = batchStatus && !["running","complete"].includes(batchStatus);
    if (stopped) block("batch." + batchStatus);
    if (stop && (remaining.length || spent === null || spent > c.budgetUsd)) block(stop);
    const insufficient = stop === "actual_over_budget" || (stop === "budget_stop" && remaining.length > 0) ||
      batchStatus === "budget_stop" || batchStatus === "actual_over_budget";
    p.budget = { ...p.budget, spentUsd, sharedSpentUsd, withinBudget: insufficient ? false :
      !remaining.length && !p.blockers.length && spent !== null ? true : null };
    if (remaining.length) unchecked("actual_usage_and_future_request_bytes");
    stage = "tape";
    for (const j of remaining) {
      if (studentTape) replayTracks(studentTape, j);
      if (!j.probe || !(live || studentTape)) replayTracks(tape, j);
    }
    if (remaining.length) unchecked("conditional_frames_and_provider_responses");
    if (!p.blockers.length) {
      p.status = p.unchecked.length ? "partial" : "ready";
      if (!live && !unknown) {
        p.command.powershell = powershell(argv);
        if (!p.command.powershell) p.warnings.push({ code: "argv_only", stage: "command" });
      }
    }
  } catch (error) {
    block(error instanceof InvalidField ? error.field :
      error instanceof SyntaxError ? "invalid_json" : "input_or_storage_unavailable");
    if (p.ledger.status === "unavailable") unchecked("ledger_not_checked");
  }
  if (p.blockers.length) {
    for (const j of p.jobs) j.effectiveRunId = null;
    if (p.budget.withinBudget === true) p.budget.withinBudget = null;
  }
  return { plan: p, inputs, inflight };
}

// 助手私有摘要覆盖 v1 未公开的材料。外部 checker 和前序评审无法在这里确认。
function confirmation({ plan, inputs, inflight }: ReturnType<typeof createPlan>) {
  if (!inputs || plan.status === "blocked" || plan.mode !== "offline_replay" || plan.ledger.status === "unavailable" ||
      plan.command.executionRequiresAuthorization || plan.unchecked.some(row => row.code === "external_checker")) return null;
  const { execution, judgeHash, expectations } = inputs;
  return hash(JSON.stringify([plan, execution, judgeHash, expectations, inflight]));
}

export function confirmedReplay(target: string, args: string[], expected: string) {
  const parsed = parsePlan(["--target", target, ...args], true);
  const prepared = createPlan(parsed);
  const { plan, inputs, inflight } = prepared;
  if (!inputs || !isPremiumPlan(plan) || confirmation(prepared) !== expected) invalid("workbench.plan_changed");
  const root = resolve(parsed.values.out!);
  // BEGIN IMMEDIATE 后再次读取，覆盖重算计划到取得写锁之间的并发提交。
  const checkLedger = () => {
    const current = inspectLedger(root, inputs.execution);
    const same = plan.ledger.status === "absent"
      ? !current.bindings.size && !current.batches.length && !current.records.size
      : current.ledger.snapshotIdentity === plan.ledger.snapshotIdentity;
    if (!same || current.inflight !== inflight) invalid("workbench.plan_changed");
  };
  return { ...inputs, checkLedger };
}

function outputPath(v: Options) {
  const file = resolve(v.output!);
  const parent = realpathSync(dirname(file));
  const path = join(parent, basename(file));
  const inside = (root: string) => {
    const rel = relative(root, path);
    return !rel || (!rel.startsWith(".." + sep) && rel !== ".." && resolve(root, rel) === path && !/^(?:[A-Za-z]:|[/\\])/u.test(rel));
  };
  // 带 checker 的阶段校验在未指定 --calibration 时使用 expectations 的父目录。
  const calibration = v.calibration ?? (v.checker && v.phase && v.expectations ? dirname(v.expectations) : undefined);
  for (const root of [v.out, v.cards, calibration]) {
    if (root && inside(exists(root) ? realpathSync(root) : resolve(root))) invalid("plan.output");
  }
  if (/^(\.premium\.sqlite|\.p1\.sqlite|\.inflight-|index\.jsonl)/iu.test(basename(path)) ||
      (process.platform === "win32" && /[:. ]$/u.test(path) || basename(path).includes(":"))) invalid("plan.output");
  for (const input of [v.config,v.tape,v["student-tape"],v["judge-prompts"],v.probes,v.expectations,v.checker,...v.report ?? [],...v.review ?? []]) {
    if (input && !relative(exists(input) ? realpathSync(input) : resolve(input), path)) invalid("plan.output");
  }
  return path;
}

export function planCommand(args: string[]) {
  const parsed = parsePlan(args);
  const path = outputPath(parsed.values);
  const prepared = createPlan(parsed);
  const { plan } = prepared;
  if (!isPremiumPlan(plan)) invalid("plan.contract");
  const bytes = JSON.stringify(plan, null, 2) + "\n";
  // 固定字段名含 Authorization。仅检查动态值，避免放宽现有记录的敏感信息保护。
  if (sensitive(bytes.replace('"executionRequiresAuthorization"', '""'))) invalid("plan.sensitive");
  if (!exists(path)) writeFileSync(path, bytes, { flag: "wx", mode: 0o600 });
  else {
    if (!lstatSync(path).isFile() || statSync(path).nlink !== 1 || !isPremiumPlan(JSON.parse(readFileSync(path, "utf8")))) invalid("plan.output");
    publish(path, bytes);
  }
  if (plan.blockers.length) process.exitCode = 1;
  return { status: plan.status, counts: plan.counts, blockers: plan.blockers,
    ...(process.env.TUTORBENCH_WORKBENCH_PLAN === "1" ? { confirmation: confirmation(prepared) } : {}) };
}
