import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { workbench } from "./progress.js";
import { hash, type Asset } from "./cards.js";
import { batchCache } from "./cache-summary.js";
import type { Phase, Probe, ProbeGate } from "./plan.js";
import type { Lang } from "./schema.js";
import { judgeContract, judgeContractSha256 } from "./pq01-judge-contract.js";
import { judgePrompt } from "./judge.js";
import { dollars, inferenceUsage, panel, pilotFatal, readStudentInference, Session, sumUsd, type Config, type Provider } from "./provider.js";
import { indexRow, runJob, type Job, type RunRecord } from "./runner.js";
import { id, invalid, unique } from "./schema.js";
import { scoring } from "./scoring.js";
import { safeJson, Store } from "./store.js";
import { tutorManifest } from "./tutor.js";
import { studentPrompt } from "./student.js";

export interface BatchInputs {
  config: Config; assets: Asset[]; gitCommit: string; tapeHash: string;
  topUp?: boolean; recoverTransportRunId?: string; mockTapeHash?: string;
  probePlan?: { gate: ProbeGate; probes: ReadonlyArray<Record<Lang, Probe>> };
  series?: { phase: Phase; id: string; priorBatchIds: string[] };
  diagnosticRuns?: boolean; diagnosticBudgetId?: string;
  judgePrompts?: Record<"en" | "zh-CN", string>; mode?: "hybrid_calibration" | "live_evaluation";
}
export interface Execution extends BatchInputs {
  provider: (job: Job) => Provider; now?: () => string;
}
type Bind = Store["bind"];
function bindVersions(bind: Bind, e: BatchInputs, tutors: ReturnType<typeof tutorManifest>[]) {
  const c = e.config;
  safeJson(c);
  if (c.servingIdentity === "revision" && !c.identityEvidence) invalid("servingIdentity.revision_evidence");
  if (e.mode === "hybrid_calibration" && c.student.provider === "deepseek" &&
      c.servingIdentity !== undefined && c.servingIdentity !== "alias") invalid("calibration.servingIdentity");
  if ([c.budgetUsd, c.reserveUsd].some(n => dollars(n) !== n)) invalid("budget.precision");
  if ((c.maxOfflineAttempts ?? 1) > 4) invalid("maxOfflineAttempts");
  if (c.hardCapUsd !== undefined && (c.hardCapUsd < c.budgetUsd || dollars(c.hardCapUsd) !== c.hardCapUsd)) invalid("hardCapUsd");
  for (const rate of c.prices.models ?? [c.prices]) {
    if (rate.cacheHitInputUsdPerMillion != null && (rate.inputUsdPerMillion == null || rate.cacheHitInputUsdPerMillion > rate.inputUsdPerMillion))
      invalid("prices.cacheHitInputUsdPerMillion");
  }
  if (c.prices.models) {
    unique(c.prices.models.map(p => p.model), "prices.models");
    const required = [...c.tutors, c.student, ...(unscored(c.kind) ? [] : c.tutors.flatMap(t => panel(c, t)))];
    if (required.some(m => !c.prices.models!.some(p => p.model === m.id))) invalid("prices.missing_model");
  }
  if ((!c.tutors.length && !e.probePlan) || !e.assets.length) invalid("tutors/cards");
  unique([...c.tutors, c.student, ...c.judges, ...c.alternates].map(m => m.id), "model.ids");
  for (const m of [...c.tutors, c.student, ...c.judges, ...c.alternates]) {
    if (/^(auto|latest|default|recommended)$/iu.test(m.pinnedVersion)) invalid("pinnedVersion");
    bind("developer/" + m.requestedModel.toLowerCase() + "/" + m.pinnedVersion.toLowerCase(), m.developer.toLowerCase());
  }
  for (const { prompt } of tutors) {
    if (prompt) bind("tutor-prompt/" + prompt.id + "/" + prompt.version, prompt.hash);
  }
  if (!unscored(c.kind)) for (const t of c.tutors) panel(c, t);
  for (const a of e.assets) {
    bind("card/" + a.card.id + "/" + a.card.version, a.contentHash);
    if (a.protocol) bind("protocol/" + a.protocol.id + "/" + a.protocol.version, a.protocol.hash);
    bind("rules/" + a.rulesVersion, hash(JSON.stringify([a.rules["zh-CN"], a.rules.en])));
  }
  bind("prices/" + c.prices.version, hash(safeJson(c.prices)));
  if (!unscored(c.kind)) bind("judges/" + c.judgeConfigVersion, hash(safeJson([
    c.judges, c.alternates, judgePrompt("en", e.judgePrompts?.en), judgePrompt("zh-CN", e.judgePrompts?.["zh-CN"]),
    ...(c.judgeConfigVersion === judgeContract.version ? [judgeContractSha256] : []),
  ])));
}
const unscored = (kind: unknown) => kind === "calibration" || kind === "calibration-probe";
function manifest(e: BatchInputs) {
  const { config: c, assets } = e;
  const diagnosticKind = e.diagnosticRuns ? "runs" : e.diagnosticBudgetId ? "probes" : undefined;
  const cards = assets.map(a => ({ id: a.card.id, version: a.card.version, contentHash: a.contentHash, rulesVersion: a.rulesVersion,
    ...(a.protocol ? { protocolVersion: a.protocol.version, protocolHash: a.protocol.hash } : {}),
    studentPrompts: c.languages.map(l => hash(studentPrompt(a, l))) }));
  return { schema: "tutorbench.premium-batch", schemaVersion: 2, mode: e.mode ?? "offline_replay", ...c, tutors: c.tutors.map(tutorManifest), kind: c.kind ?? "evaluation", hardCapUsd: c.hardCapUsd ?? c.budgetUsd * 1.25, cards,
    configuredServingIdentity: c.servingIdentity ?? (e.mode === "hybrid_calibration" && c.student.provider === "deepseek" ? "alias" : "unknown"),
    ...(assets[0]?.protocol ? { responseFormat: assets[0].protocol.studentRequest.responseFormat } : {}),
    ...(e.probePlan ? { gate: e.probePlan.gate, probes: e.probePlan.probes.map(p => p.en.probeId), probeSetVersion: e.probePlan.probes[0]?.en.probeSetVersion } : {}),
    ...(e.diagnosticRuns ? { gate: "diagnostic" } : {}),
    ...(diagnosticKind ? { diagnosticKind } : {}),
    ...(e.diagnosticBudgetId ? { diagnosticBudgetId: e.diagnosticBudgetId } : {}),
    ...(e.series ? { calibrationSeries: e.series.id, phase: e.series.phase, priorBatchIds: e.series.priorBatchIds } : {}),
    ...(e.mockTapeHash ? { mockTapeHash: e.mockTapeHash } : {}),
    gitCommit: e.gitCommit, tapeHash: e.tapeHash, planned: cards.length * c.languages.length * (e.probePlan?.probes.length ?? c.tutors.length) * c.repeats };
}
export function totals(records: RunRecord[]) {
  const rows = records.map(indexRow);
  const superseded = new Set(records.flatMap(r => r.restartOf ? [r.restartOf] : []));
  const count = (s: string) => rows.filter(r => !superseded.has(r.runId) && r.status === s).length;
  return { spentUsd: sumUsd(rows.map(r => r.usd)), superseded: superseded.size, scored: count("scored"), error: count("error"),
    unscored: count("unscored"), studentInvalid: count("student_invalid"), needsReview: count("needs_review") };
}
export function budgetStop(c: Config, spent: number | null) {
  if (spent === null || (!c.prices.models && (c.prices.inputUsdPerMillion == null || c.prices.outputUsdPerMillion == null))) return "unknown_cost";
  if (spent > c.budgetUsd) return "actual_over_budget";
  return spent >= c.budgetUsd ? "budget_stop" : null;
}
export function sharedSpend(store: Pick<Store, "batches">, batch: Record<string, unknown>, current: number | null) {
  const key = batch.diagnosticBudgetId ? "diagnosticBudgetId" : "calibrationSeries";
  const group = batch[key];
  return typeof group === "string" ? sumUsd([current, ...store.batches().filter(b => b[key] === group && b.batchId !== batch.batchId)
    .map(b => typeof b.spentUsd === "number" ? b.spentUsd : null)]) : current;
}
function refresh(store: Store, batchId: string, explicitStop: string | null = null) {
  const b = store.getBatch(batchId)!;
  const records = store.records(batchId);
  const { spentUsd, ...counts } = totals(records);
  const totalSpentUsd = sharedSpend(store, b, spentUsd);
  const budgetStopReason = budgetStop(b as Config, totalSpentUsd) ?? (explicitStop === "budget_stop" ? explicitStop : null);
  // 已保存的版本漂移是永久停止条件，即使同一次扣费也耗尽了预算。
  const drift = b.mode === "hybrid_calibration" && records.some(r => r.attempts.some(a => a.reason === "model_version_drift"));
  const transportFailure = b.mode === "hybrid_calibration" && records.some(r => r.status === "error" &&
    !records.some(s => s.restartOf === r.runId));
  const pilotFailures = b.mode === "live_evaluation" ? records.flatMap(r => r.calls.flatMap(c => c.error && pilotFatal(c.error) ? [c.error] : [])) : [];
  const pilotStop = pilotFailures.includes("model_version_drift") ? "model_version_drift" : pilotFailures[0];
  const stop = (drift ? "model_version_drift" : pilotStop) ?? budgetStopReason ?? explicitStop ?? (transportFailure ? "provider_error" : null);
  const status = stop ?? (new Set(records.map(r => JSON.stringify([r.card.id, r.card.lang, r.probe?.probeId ?? r.tutor.id, r.repeat.index]))).size === b.planned ? "complete" : "running");
  const role = unscored(b.kind) ? "student" : "tutor";
  const measured = records.flatMap(r => r.calls.filter(c => c.role === role).map(c => ({ call: c, pin: r[role].pinnedVersion })));
  let servingIdentity = b.configuredServingIdentity ?? "unknown";
  if (!measured.some(({ call }) => call.returnedModel) ||
      (servingIdentity === "revision" && measured.some(({ call, pin }) => call.returnedModel !== pin)))
    servingIdentity = "unknown";
  store.batch(batchId, { ...b, cache: batchCache(records), servingIdentity, spentUsd,
    ...(b.studentInference ? { inferenceUsage: inferenceUsage(measured.map(a => a.call)) } : {}), ...(b.calibrationSeries ? { seriesSpentUsd: totalSpentUsd } : {}),
    ...(b.mode === "live_evaluation" ? { studentFingerprints: [...new Set(records.flatMap(r =>
      r.calls.filter(c => c.role === "student").map(c => c.system_fingerprint)))],
      studentFingerprintChanged: records.some(r => r.calls.some(c => c.role === "student" &&
        c.system_fingerprint !== null && c.system_fingerprint !== "d400d062347a13495558bb956f2a0a0c")) } : {}),
    ...(b.diagnosticBudgetId ? { diagnosticSpentUsd: totalSpentUsd } : {}), budgetStopReason,
    hardCapReached: totalSpentUsd !== null && totalSpentUsd >= Number(b.hardCapUsd), status, runs: { planned: b.planned, ...counts } });
  return status;
}
export function budgetChanged(previous: Record<string, unknown>, e: BatchInputs) {
  const { budgetUsd } = e.config;
  const hardCapUsd = e.config.hardCapUsd ?? budgetUsd * 1.25;
  const oldHardCap = previous.hardCapUsd ?? Number(previous.budgetUsd) * 1.25;
  if (previous.budgetUsd === budgetUsd && oldHardCap === hardCapUsd) return false;
  if (!e.topUp || previous.status === "model_version_drift" || budgetUsd <= Number(previous.budgetUsd) || hardCapUsd < Number(oldHardCap)) invalid("budget.top_up");
  return true;
}
function updateBudget(store: Store, previous: Record<string, unknown>, e: Execution) {
  if (!budgetChanged(previous, e)) return;
  const { batchId, budgetUsd } = e.config;
  const hardCapUsd = e.config.hardCapUsd ?? budgetUsd * 1.25;
  const oldHardCap = previous.hardCapUsd ?? Number(previous.budgetUsd) * 1.25;
  store.batch(batchId, { ...previous, budgetUsd, hardCapUsd, status: "running",
    budgetHistory: [...((previous.budgetHistory ?? []) as object[]), { at: e.now?.() ?? new Date().toISOString(),
      from: previous.budgetUsd, to: budgetUsd, previousHardCap: oldHardCap, hardCapUsd }] });
}
function checkSeries(batches: Record<string, unknown>[], bind: Bind, e: BatchInputs, pendingPrior: boolean) {
  if (!e.series) return;
  const { id, phase, priorBatchIds } = e.series, c = e.config;
  if (c.budgetUsd !== 2 || c.hardCapUsd !== 2 || e.topUp) invalid("calibration.series_budget");
  if ((phase === "G4" ? e.probePlan !== undefined || c.kind !== "calibration" :
      e.probePlan?.gate !== (phase === "G2" ? "key" : "rest"))) invalid("calibration.series_phase");
  // 保留旧账本绑定；新系列将推理配置写入同一共享预算的身份。
  bind("calibration-series/" + id, hash(safeJson([c.student, c.prices, e.gitCommit, e.mode,
    ...(c.studentInference ? [c.studentInference] : [])])));
  if (pendingPrior) return;
  const others = batches.filter(b => b.batchId !== c.batchId);
  const priorPhases = phase === "G4" ? ["G2", "G3"] : phase === "G3" ? ["G2"] : [];
  if (others.length !== priorPhases.length || priorBatchIds.length !== priorPhases.length || priorPhases.some((p, i) =>
    !others.some(b => b.phase === p && b.batchId === priorBatchIds[i] && b.status === "complete" && b.calibrationSeries === id &&
      isDeepStrictEqual(b.studentInference, c.studentInference))))
    invalid("calibration.series_order");
}
function recoverable(store: Store, batchId: string, r: RunRecord | null) {
  return r?.batchId === batchId && r.status === "error" &&
    ["timeout", "provider_error"].includes(r.attempts.at(-1)?.reason ?? "") &&
    !store.records(batchId).some(s => s.restartOf === r.runId);
}
function* positions(e: BatchInputs) {
  const c = e.config;
  if (e.mode === "live_evaluation") {
    for (const asset of e.assets) for (let repeatIndex = 1; repeatIndex <= c.repeats; repeatIndex++) {
      for (let offset = 0; offset < c.languages.length; offset++) for (const [i,tutor] of c.tutors.entries()) {
        const lang = c.languages[(i + offset + repeatIndex - 1) % c.languages.length]!;
        yield {asset, lang, entry:{tutor}, repeatIndex};
      }
    }
    return;
  }
  for (const asset of e.assets) for (const lang of c.languages) {
    const entries = e.probePlan?.probes.map(p => ({ probe: p[lang] })) ?? c.tutors.map(tutor => ({ tutor }));
    for (const entry of entries) for (let repeatIndex = 1; repeatIndex <= c.repeats; repeatIndex++)
      yield {asset, lang, entry, repeatIndex};
  }
}
export function batchSpec(e: BatchInputs) {
  const c = e.config, spec = manifest(e);
  if (!!e.probePlan !== (c.kind === "calibration-probe") || (e.probePlan && (e.assets.length !== 1 || !e.assets[0]?.protocol ||
      c.tutors.length || !e.probePlan.probes.length))) invalid("calibration.probe_plan");
  const diagnostic = e.diagnosticRuns || e.probePlan?.gate === "diagnostic";
  if ((e.diagnosticRuns || e.diagnosticBudgetId !== undefined) && !c.studentInference)
    invalid("calibration.diagnostic_inference_required");
  if (e.diagnosticRuns && (c.kind !== "calibration" || e.assets.length !== 1 || !e.assets[0]?.protocol ||
      c.tutors.some(t => t.provider !== "scripted"))) invalid("calibration.diagnostic_runs");
  if (e.diagnosticBudgetId !== undefined) {
    if (!diagnostic) invalid("calibration.diagnostic_budget_scope");
    id(e.diagnosticBudgetId, "diagnosticBudgetId");
  }
  if (c.studentInference) {
    if (e.mode !== "live_evaluation" && !diagnostic && (!e.series || e.assets.some(a => !a.protocol))) invalid("calibration.studentInference_scope");
    readStudentInference(c.studentInference, "calibration.studentInference");
  }
  if (diagnostic && (e.series || e.topUp || c.budgetUsd <= 0 || c.hardCapUsd !== c.budgetUsd))
    invalid("calibration.diagnostic_budget_or_series");
  if (e.mode === "hybrid_calibration" && e.assets.some(a => a.protocol) && !e.series && !diagnostic) invalid("calibration.series_required");
  return { spec, diagnostic };
}

export function checkBindings(e: BatchInputs, { spec, diagnostic }: ReturnType<typeof batchSpec>,
  batches: Record<string, unknown>[], bind: Bind, beforeIdentity?: () => void, pendingPrior = false) {
  const c = e.config;
  if (batches.some(b => diagnostic ? b.gate !== "diagnostic" || b.diagnosticBudgetId !== e.diagnosticBudgetId ||
      (!e.diagnosticBudgetId && b.batchId !== c.batchId) : b.gate === "diagnostic"))
    invalid("calibration.diagnostic_output");
  if (e.diagnosticBudgetId) {
    const others = batches.filter(b => b.batchId !== c.batchId);
    if (others.some(b => b.status !== "complete" || b.diagnosticKind === spec.diagnosticKind)) invalid("calibration.diagnostic_budget_order");
    // 两批共用价格、材料、推理配置和一次授权上限。
    bind("diagnostic-budget/" + e.diagnosticBudgetId, hash(safeJson([
      c.budgetUsd, c.hardCapUsd, c.student, c.studentInference, c.prices, spec.cards, e.tapeHash, e.gitCommit, e.mode,
    ])));
  }
  if (batches.some(b => !!b.calibrationSeries !== !!e.series)) invalid("calibration.series_output");
  checkSeries(batches, bind, e, pendingPrior);
  bindVersions(bind, e, spec.tutors);
  beforeIdentity?.();
  if (pendingPrior) return;
  const identity = { ...spec, budgetUsd: undefined, hardCapUsd: undefined };
  bind("batch/" + c.batchId, hash(safeJson(identity)));
}

export function logicalRunId(batch: string, card: string, lang: Lang, subject: string, repeat: number) {
  return "run-" + hash(JSON.stringify([batch, card, lang, subject, repeat])).slice(7);
}

export function* jobs(e: BatchInputs): Generator<Job> {
  const c = e.config;
  for (const {asset, lang, entry, repeatIndex} of positions(e)) {
    const probe = "probe" in entry ? entry.probe : undefined;
    const tutor = "tutor" in entry ? entry.tutor : { ...c.student, id: probe!.tutorSource, provider: "replay" } as Job["tutor"];
    const runId = logicalRunId(c.batchId, asset.card.id, lang, probe?.probeId ?? tutor.id, repeatIndex);
    yield { asset, lang, tutor, repeatIndex, runId, ...(probe ? { probe } : {}) };
  }
}

// null 只表示已有终态，和评分是否通过无关。授权恢复仅由执行器传入。
export function nextJob(logical: Job, get: (id: string) => RunRecord | null,
  mode: BatchInputs["mode"], recoverableRun?: (record: RunRecord) => boolean): Job | null {
  let currentId = logical.runId, restartOf: string | undefined;
  let previous = get(currentId);
  while (previous) {
    const recover = recoverableRun?.(previous);
    const judgeBudgetStop = mode === "live_evaluation" && previous.scorings.some(s => s.perJudge.some(j => j.error === "budget_stop"));
    if (!recover && !judgeBudgetStop && previous.attempts.at(-1)?.reason !== "budget_stop") return null;
    restartOf = currentId;
    currentId = "run-" + hash(currentId + (recover ? "/transport-restart" : "/budget-restart")).slice(7);
    previous = get(currentId);
  }
  return { ...logical, runId: currentId, ...(restartOf ? { restartOf } : {}) };
}

// 计数由已提交的逻辑位置重建，旧的预算中断记录只贡献费用。
function progressSnapshot(store: Store, e: Execution) {
  const batch = store.getBatch(e.config.batchId)!;
  const records = store.records(e.config.batchId);
  const byId = new Map(records.map(r => [r.runId, r]));
  let jobsDone = 0;
  for (const logical of jobs(e)) {
    const next = nextJob(logical, key => byId.get(key) ?? null, e.mode,
      r => r.runId === e.recoverTransportRunId && recoverable(store, e.config.batchId, r));
    if (!next) jobsDone++;
  }
  const { spentUsd } = totals(records);
  return { jobsDone, spentUsd, ...(batch.diagnosticBudgetId || batch.calibrationSeries ?
    { sharedSpentUsd: sharedSpend(store, batch, spentUsd) } : {}) };
}

export function runBatch(store: Store, e: Execution) {
  return executeBatch(store, e, false).batch;
}

export function runWorkbench(store: Store, e: Execution, checkLedger?: () => void, onStart?: (id: string) => void) {
  if (e.mode === "live_evaluation") invalid("workbench.command");
  id(e.config.batchId, "batch");
  return executeBatch(store, e, true, checkLedger, onStart);
}

function executeBatch(store: Store, e: Execution, observe: boolean, checkLedger?: () => void, onStart?: (id: string) => void) {
  const invocationId = randomUUID();
  const c = e.config, prepared = batchSpec(e), { spec } = prepared;
  const recoveryId = e.recoverTransportRunId;
  const now = e.now ?? (() => new Date().toISOString());
  store.transaction(() => {
    checkLedger?.();
    checkBindings(e, prepared, store.batches(), (key, value) => store.bind(key, value), () => { if (e.mode) store.liveGuard(c.batchId); });
    const previous = store.getBatch(c.batchId);
    if (recoveryId && (!e.mode || previous?.status !== "provider_error" || !recoverable(store, c.batchId, store.get(recoveryId))))
      invalid("calibration.transport_recovery");
    if (!previous) store.batch(c.batchId, { ...spec, servingIdentity: "unknown", createdAt: now(), budgetHistory: [], reconciledUsd: {}, spentUsd: 0 });
    else {
      // v2 账本可能只在原记录中保留漂移，恢复前先重建被费用遮蔽的状态。
      if (previous.mode === "hybrid_calibration" && ["actual_over_budget", "budget_stop", "unknown_cost"].includes(String(previous.status)))
        refresh(store, c.batchId, String(previous.status));
      if (previous.mode === "live_evaluation" && store.records(c.batchId).some(r => r.calls.some(call => call.error && pilotFatal(call.error))))
        refresh(store, c.batchId);
      updateBudget(store, store.getBatch(c.batchId)!, e);
    }
    if (e.mode !== "live_evaluation") store.beginInvocation(invocationId, c.batchId);
  });
  onStart?.(invocationId);
  const progress = observe ? workbench(store.root, c.batchId, spec.planned, () => progressSnapshot(store, e), invocationId) : undefined;
  progress?.emit({ event: "batch_start" });
  let operatorStopped = false;
  for (const logical of jobs(e)) {
    const result = store.transaction(() => {
      const batch = store.getBatch(c.batchId)!;
      if (["budget_stop", "actual_over_budget", "unknown_cost", "model_version_drift", "output_limit_exceeded"].includes(String(batch.status))) return true;
      if (batch.status === "provider_error" && !recoveryId) return true;
      const job = nextJob(logical, id => store.get(id), e.mode,
        r => r.runId === recoveryId && recoverable(store, c.batchId, r));
      if (!job) return false;
      if (batch.status === "provider_error" && (!recoveryId || job.restartOf !== recoveryId)) return true;
      const spent = sharedSpend(store, batch, totals(store.records(c.batchId)).spentUsd);
      const stop = budgetStop(c, spent);
      if (stop) { refresh(store, c.batchId, stop); return true; }
      // 获取事务并处理已有停止条件后，再检查本次派发。进入 job 后不再轮询。
      if (progress?.stopRequested()) {
        operatorStopped = batch.status !== "provider_error";
        return true;
      }
      const session = new Session(e.provider(job), c.prices, dollars(c.budgetUsd - spent!)!, c.reserveUsd, c.maxOfflineAttempts);
      if (e.mode) store.liveGuard(c.batchId, job.runId);
      const ids = { logicalRunId: logical.runId, runId: job.runId, ...(job.restartOf ? { restartOf: job.restartOf } : {}) };
      progress?.emit({ event: "job_start", ...ids });
      const r = runJob(c, job, session, e.gitCommit, now(), e.judgePrompts?.[job.lang]);
      store.insert(r, e.mode === "live_evaluation" ? undefined : { invocationId, logicalRunId: logical.runId });
      const stopped = r.attempts.at(-1)?.reason === "budget_stop" || r.scorings.some(s => s.perJudge.some(j => j.error === "budget_stop"));
      const status = refresh(store, c.batchId, stopped ? "budget_stop" : null);
      const halt = stopped || ["model_version_drift", "output_limit_exceeded", "provider_error", "actual_over_budget", "unknown_cost"].includes(status);
      return { halt, ids, status: r.status };
    });
    // transaction 返回后 COMMIT 已成功，回滚和抛错路径均没有 job_end。
    if (typeof result === "object") {
      progress?.emit({ event: "job_end", ...result.ids, status: result.status });
      if (result.halt) break;
    } else if (result) break;
  }
  if (e.mode) store.transaction(() => store.liveGuard(c.batchId));
  store.export();
  const batch = store.getBatch(c.batchId)!;
  if (progress) {
    if (!operatorStopped && batch.status === "complete") progress.emit({ event: "batch_end", status: "complete" });
    else progress.emit({ event: "batch_stop", reason: operatorStopped ? "operator_stop" : batch.status });
  }
  return { batch, operatorStopped };
}
export function reconcile(store: Store, batchId: string, provider: string, actualUsd: number, reason: string) {
  store.transaction(() => {
    const batch = store.getBatch(batchId);
    if (!batch || actualUsd < 0 || dollars(actualUsd) !== actualUsd) invalid("reconciliation");
    const charges: (number | null)[] = [];
    for (const r of store.records(batchId)) {
      const groups = [{ models: [r.tutor, r.student, ...(r.scorings[0]?.judgeConfig.judges ?? [])], calls: r.calls },
        ...r.scorings.slice(1).map(s => ({ models: s.judgeConfig.judges, calls: s.calls }))];
      for (const group of groups) for (const call of group.calls)
        if (group.models.find(m => m.id === call.model)?.provider === provider) charges.push(call.usd);
    }
    if (!charges.length) invalid("reconciliation.provider");
    const estimated = sumUsd(charges);
    const difference = estimated === null ? Infinity : Math.abs(Math.round(actualUsd * 1e9) - Math.round(estimated * 1e9));
    if ((estimated === null || difference >= 1e9 || (difference > 0 && difference * 10 >= Math.round(estimated * 1e9))) && !reason.trim()) invalid("reconciliation.reason");
    store.batch(batchId, { ...batch, reconciledUsd: { ...batch.reconciledUsd as object, [provider]: actualUsd },
      reconciliationHistory: [...((batch.reconciliationHistory ?? []) as object[]), { provider, actualUsd, estimated, reason, at: new Date().toISOString() }] });
  });
  store.export();
}
export function rejudge(store: Store, e: Execution, runId: string) {
  const c = e.config;
  const result = store.transaction(() => {
    const tutors = c.tutors.map(tutorManifest);
    bindVersions((key, value) => store.bind(key, value), e, tutors);
    const r = store.get(runId);
    if (!r || unscored(c.kind) || unscored(r.batchKind) || r.batchId !== c.batchId || ["error", "student_invalid"].includes(r.end.reason)) invalid("rejudge.run");
    const asset = e.assets.find(a => a.card.id === r.card.id && a.contentHash === r.card.contentHash &&
      a.card.version === r.card.version && a.rulesVersion === r.card.rulesVersion);
    if (!asset) invalid("rejudge.card");
    updateBudget(store, store.getBatch(c.batchId)!, e);
    const batch = store.getBatch(c.batchId)!;
    const tutor = c.tutors.find(t => t.id === r.tutor.id);
    if (!tutor || safeJson(tutors) !== safeJson(batch.tutors) || tutor.developer !== r.tutor.developer || safeJson(c.student) !== safeJson(batch.student) ||
        c.budgetUsd !== batch.budgetUsd || (c.hardCapUsd ?? c.budgetUsd * 1.25) !== (batch.hardCapUsd ?? Number(batch.budgetUsd) * 1.25) || c.reserveUsd !== batch.reserveUsd || safeJson(c.prices) !== safeJson(batch.prices)) invalid("rejudge.identity/budget");
    const spent = totals(store.records(c.batchId)).spentUsd;
    const stop = budgetStop(c, spent);
    if (stop || batch.status === "budget_stop") throw new Error(stop ?? "budget_stop");
    const n = r.scorings.length + 1;
    const session = new Session(e.provider({ asset, lang: r.card.lang, tutor, repeatIndex: r.repeat.index, runId }),
      c.prices, dollars(c.budgetUsd - spent!)!, c.reserveUsd, c.maxOfflineAttempts);
    const s = scoring(c, tutor, asset, r.card.lang, r, session, "s" + n, e.now?.() ?? new Date().toISOString(), e.judgePrompts?.[r.card.lang]);
    store.append(runId, n, { ...s, gitCommit: e.gitCommit, tapeHash: e.tapeHash });
    refresh(store, c.batchId, s.perJudge.some(j => j.error === "budget_stop") ? "budget_stop" : null);
    return s.scoringId;
  });
  store.export();
  return result;
}
