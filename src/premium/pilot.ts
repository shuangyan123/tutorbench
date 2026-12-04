import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, realpathSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { hash, type Asset } from "./cards.js";
import type { Conversation } from "./dialogue.js";
import { p1JudgePrompt } from "./judge.js";
import { studentPrompt } from "./student.js";
import { studentRequestParametersHash } from "./student-http.js";
import { dollars, panel, Session, sumUsd, TransportError, type Config, type Provider } from "./provider.js";
import { childEnvironment } from "./child-environment.js";
import { invalid, language, id } from "./schema.js";
import { ballotRejectionReason, scoring, type P1BallotReader } from "./scoring.js";
import { publish, safeJson } from "./store.js";
import { p1JudgeProvider } from "./pilot-http.js";
import { judgeContract, judgeContractSha256 } from "./pq01-judge-contract.js";
import { executionConfigVersion, lockedModel, pilotPriceTable, validatePilotPrices } from "./pq01-execution.js";
import { P1Ledger, type P1RecoveryPermit } from "./p1-ledger.js";
import { claimP1R1, p1R1Config, p1R1Contract, p1R1Scorer, p1R1Version, readP1R1, verifyP1R1Claim } from "./p1-r1.js";
import { p1FTContract, p1FTScorer, p1FTVersion, readP1FT, recordFTClaim, verifyFTClaim } from "./p1-ft.js";
import { EvaluationTransport, evaluationTransportV1 } from "./evaluation-transport.js";
import { verifyP1Authorization } from "./p1-authorization.js";
import { pilotTransportPolicy } from "./pilot-transport.js";
import { evaluateP1Ballot, syntaxRecoveryVersion } from "./p1-syntax.js";
import { storeOriginalBallot, storeRejectedBallot, storeSyntaxCandidate } from "./p1-rejected.js";
import { j6Reachability, p1Matrix, p1Reservation, summarizeP1Matrix, type P1Matrix } from "./p1-matrix.js";
import lock from "./pq01-p1-v4.lock.json" with { type: "json" };

const scorer = fileURLToPath(new URL("../../../tools/pq01/score_judges.py", import.meta.url));
const digest = (bytes: Buffer | string) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const fileHash = (path: string) => digest(readFileSync(path));
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const identity = ({ id, developer, provider, requestedModel, pinnedVersion }: Omit<Config["student"], "label">) => ({
  id,
  developer,
  provider,
  requestedModel,
  pinnedVersion,
});
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function privatePath(path: string) {
  let dir = resolve(path);
  while (!existsSync(dir)) dir = dirname(dir);
  for (let p = realpathSync(dir); ; p = dirname(p)) {
    if (existsSync(join(p, ".git"))) invalid("pilot.private_path");
    if (dirname(p) === p) break;
  }
  return resolve(path);
}
export function pilotInputs(
  config: Config,
  asset: Asset,
  gold: string,
  rubricPath: string,
  prereg: string,
  freezePath: string,
) {
  for (const path of [gold, rubricPath, prereg, freezePath]) privatePath(path);
  if (
    fileHash(rubricPath) !== lock.judgePromptsSha256 ||
    fileHash(prereg) !== lock.preregistrationSha256 ||
    fileHash(freezePath) !== lock.freezeSha256 ||
    fileHash(join(gold, "gold-manifest.json")) !== lock.goldManifestSha256
  )
    invalid("pilot.artifact_pin");
  const f = json(freezePath);
  if (
    asset.contentHash !== f.card.contentHash ||
    asset.card.id !== f.card.id ||
    asset.card.version !== f.card.version ||
    asset.protocol?.hash !== f.protocol.hash ||
    asset.rulesVersion !== f.rulesVersion ||
    !["zh-CN", "en"].every((l) => f.studentPrompts.includes(hash(studentPrompt(asset, l as "zh-CN" | "en"))))
  )
    invalid("pilot.student_materials");
  if (
    !config.studentInference ||
    !equal(identity(config.student), f.student) ||
    !equal(config.studentInference, f.studentInference) ||
    studentRequestParametersHash({
      model: config.student,
      params: {},
      studentInference: config.studentInference,
      responseFormat: { type: "json_object" },
    }) !== lock.requestParametersHash
  )
    invalid("pilot.student_freeze");
  const prompts = [
    ...readFileSync(rubricPath, "utf8")
      .replace(/\r\n/gu, "\n")
      .matchAll(/^\x60{3}text\n([\s\S]+?)\n\x60{3}$/gmu),
  ];
  if (prompts.length !== 2) invalid("pilot.rubric");
  const rubric = { "zh-CN": prompts[0]![1]!, en: prompts[1]![1]! };
  const models = [...config.tutors, config.student, ...config.judges];
  if (config.judgeConfigVersion !== judgeContract.version) invalid("pilot.judge_contract_version");
  if (
    config.kind !== "evaluation" ||
    config.alternates.length ||
    config.syntheticJudgeRubric ||
    !equal(
      config.tutors.map((t) => t.id),
      lock.models.filter((m) => m.role === "tutor").map((m) => m.id),
    ) ||
    config.judges.length !== 3 ||
    !equal(
      config.judges.map((j) => j.id),
      lock.models.filter((m) => m.role === "judge").map((m) => m.id),
    ) ||
    new Set(models.map((m) => m.developer.toLowerCase())).size !== 8 ||
    config.repeats !== 3 ||
    config.languages.length !== 2
  )
    invalid("pilot.panel_or_design");
  for (const m of models) {
    if (!lockedModel(m)) invalid("pilot.model_identity");
  }
  validatePilotPrices(config.prices);
  for (const t of config.tutors) {
    panel(config, t);
    if (t.prompt || t.params?.temperature != null || t.params?.maxOutputTokens !== 8192) invalid("pilot.tutor_setup");
  }
  const basePlan = {
    mode: "runner",
    executionConfigVersion,
    p1Runtime: {
      version: "pq01-p1-v5",
      syntaxRecovery: syntaxRecoveryVersion,
      transport: Object.fromEntries(config.judges.map(j => [j.id, pilotTransportPolicy(j.provider, true)])),
    },
    judgeRoutes: Object.fromEntries(config.judges.map(j => [j.id, lockedModel(j)!.route!])),
    judgeContractVersion: judgeContract.version,
    judgeContractSha256,
    judgeParameters: judgeContract.byJudge,
    judges: config.judges.map((j) => j.id),
    identities: Object.fromEntries(config.judges.map((j) => [j.id, identity(j)])),
    pinnedVersions: Object.fromEntries(config.judges.map((j) => [j.id, j.pinnedVersion])),
    promptHashes: { "zh-CN": hash(p1JudgePrompt("zh-CN", rubric["zh-CN"])), en: hash(p1JudgePrompt("en", rubric.en)) },
    judgePromptsSha256: lock.judgePromptsSha256,
    goldManifestSha256: lock.goldManifestSha256,
    preregistrationSha256: lock.preregistrationSha256,
    scorerSha256: fileHash(scorer),
    modelLockSha256: hash(JSON.stringify(lock)),
  };
  const manifest = json(join(gold, "gold-manifest.json"));
  const samples = Object.entries(manifest.files).map(([name, sha]) => {
    if (!/^(?:g4|hard)\/[a-zA-Z0-9-]+\.json$/u.test(name)) invalid("pilot.gold_path");
    const path = join(gold, name),
      bytes = readFileSync(path);
    if (digest(bytes) !== sha) invalid("pilot.gold_digest");
    const g = JSON.parse(bytes.toString("utf8"));
    if (g.goldId !== basename(name, ".json")) invalid("pilot.gold_id");
    const conversation: Conversation = { transcript: g.conversation.transcript, end: g.conversation.end, attempts: [] };
    return {
      id: id(g.goldId, "goldId"),
      sha: String(sha),
      lang: language(g.lang, "gold.lang"),
      critical: (manifest.critical as string[]).includes(g.goldId),
      conversation,
    };
  });
  if (samples.length !== 46 || new Set(samples.map(g => g.id)).size !== 46) invalid("pilot.gold_count");
  if (samples.filter(g => g.critical).length !== 26) invalid("pilot.gold_critical_count");
  const matrix = p1Matrix(samples, config, asset, rubric);
  const plan = { ...basePlan, requestMatrixSha256: hash(JSON.stringify(matrix)) };
  return { rubric, plan, samples, gold, matrix };
}
type Inputs = ReturnType<typeof pilotInputs>;
export function budgetPreflight(phase: "P1" | "P2", config: Config, p1?: { inputs: Inputs; asset: Asset }) {
  const max = lock.caps[phase];
  if (config.budgetUsd <= 0 || dollars(config.budgetUsd) !== config.budgetUsd ||
      config.hardCapUsd !== max || config.budgetUsd > max) invalid("pilot.hard_cap");
  const perModelCalls = phase === "P1"
    ? { judge: 46, tutor: 0, student: 0 }
    : { judge: 24, tutor: 6 * 15, student: 24 * 14 };
  const configuredOutput = (m: typeof lock.models[number]) =>
    m.role === "judge" ? judgeContract.byJudge[m.id as keyof typeof judgeContract.byJudge].request.maxOutputTokens : lock.maxOutputTokens;
  const repairCalls = { ...perModelCalls, judge: 2 * perModelCalls.judge };
  // 每张选票至多修复一次。压力情景包含可安全重试的传输与整段重做。
  const attempts = phase === "P1"
    ? { judge: 46 * 2 * (4 + 1), tutor: 0, student: 0 }
    : { judge: 24 * 2 * 4, tutor: 6 * 15 * 3 * 4, student: 24 * 14 * 3 * 3 * 4 };
  const allowance = (calls: typeof perModelCalls) => lock.models.reduce(
    (cost, m) => cost + calls[m.role as keyof typeof calls] * configuredOutput(m) * m.output / 1e6, 0);
  // P2 对话还未生成。以两个明示的 token 情景展示用量敏感性，执行仍按逐笔预留。
  const scenario = (inputTokens: number, outputTokens: number) => dollars(lock.models.reduce(
    (cost, m) => cost + perModelCalls[m.role as keyof typeof perModelCalls] *
      (inputTokens * Math.max(m.input, m.cacheWriteUsdPerMillion ?? 0) + outputTokens * m.output) / 1e6, 0));
  const envelopeUsd = dollars(lock.models.reduce((cost, m) => {
    const input = Math.max(m.input, m.cacheWriteUsdPerMillion ?? 0, m.stressTariffUsd?.input ?? 0);
    const output = Math.max(m.output, m.stressTariffUsd?.output ?? 0);
    return cost + attempts[m.role as keyof typeof attempts] * (input + configuredOutput(m) * output / 1e6);
  }, 0))!;
  return {
    phase,
    executionConfigVersion,
    hardCapUsd: max,
    tariffs: pilotPriceTable().models,
    ...(phase === "P1" && p1 ? {
      planSha256: hash(planBytes(p1.inputs)),
      scorePlan: p1.inputs.plan,
      requestMatrix: p1.inputs.matrix,
      serializedInitialBallots: summarizeP1Matrix(p1.inputs.matrix, config.budgetUsd),
    } : {}),
    outputAllowanceUsd: dollars(allowance(perModelCalls)),
    allJudgeRepairsOutputAllowanceUsd: dollars(allowance(repairCalls)),
    ...(phase === "P2" ? { singlePassScenarios: [
      { inputTokensPerCall: 3000, outputTokensPerCall: 1000, usd: scenario(3000, 1000) },
      { inputTokensPerCall: 8000, outputTokensPerCall: 4096, usd: scenario(8000, 4096) },
    ] } : {}),
    envelopeInputTokensPerAttempt: 1_000_000,
    envelopeUsd,
    withinCap: envelopeUsd <= max,
    callsPerModel: perModelCalls,
    envelopeAttemptsPerModel: attempts,
    blockers: lock.blockers,
  };
}
export function allowDispatch(phase: "P1" | "P2", config: Config) {
  const preflight = budgetPreflight(phase, config);
  if (preflight.blockers.length) invalid("pilot.model_or_budget_lock_blocked");
  if (config.judgeConfigVersion !== judgeContract.version) invalid("pilot.judge_contract_version");
  validatePilotPrices(config.prices);
  if (phase === "P1" && config.budgetUsd !== lock.caps.P1) invalid("pilot.p1_fixed_budget");
}
const planBytes = (inputs: Inputs) => JSON.stringify(inputs.plan, null, 2) + "\n";
export function p1R1Binding(inputs: Inputs, configPath: string) {
  const { requestMatrixSha256, modelLockSha256, judgeContractSha256, scorerSha256 } = inputs.plan;
  return { planSha256: hash(planBytes(inputs)), matrixSha256: requestMatrixSha256, configSha256: fileHash(configPath),
    modelLockSha256, judgeContractSha256, baseScorerSha256: scorerSha256 };
}
const custody = (r1 = false, ft = false) =>
  join(homedir(), ".tutorbench", ft ? "pq01-p1-ft-receipts" : r1 ? "pq01-p1-r1-receipts" : "pq01-p1-receipts");
function evidenceHash(dir: string) {
  const files = readdirSync(dir).sort().map(name => [name, fileHash(join(dir, name))]);
  for (const directory of ["rejected-ballots", "ballot-originals", "syntax-recovery"]) {
    const evidence = join(dirname(dir), directory);
    if (existsSync(evidence)) files.push(...readdirSync(evidence).sort().map(name => [directory + "/" + name, fileHash(join(evidence, name))]));
  }
  return hash(JSON.stringify(files));
}
export function calibrateJudges(
  inputs: Inputs,
  config: Config,
  asset: Asset,
  out: string,
  mock?: (sample: string) => Provider,
  options: { resume?: boolean; topUp?: boolean; recovery?: P1RecoveryPermit; authorization?: string; configPath?: string;
    mockFormalEvidence?: boolean; mockWait?: (ms: number) => void; r1?: boolean; ft?: boolean } = {},
) {
  budgetPreflight("P1", config);
  if (!mock && options.mockWait) invalid("pilot.p1_mock_wait");
  privatePath(out);
  const configSnapshot = join(out, p1R1Config);
  if (!options.ft && existsSync(join(out, p1FTContract))) invalid("pilot.p1_ft_required");
  if (options.ft && (options.r1 || !options.resume || options.topUp || options.recovery || !options.configPath ||
      (mock && !options.mockFormalEvidence) ||
      fileHash(privatePath(options.configPath)) !== fileHash(configSnapshot))) invalid("pilot.p1_ft_arguments");
  const ft = options.ft ? readP1FT(out, p1R1Binding(inputs, configSnapshot), true) : undefined;
  if (!ft && options.r1 !== true && existsSync(join(out, p1R1Contract))) invalid("pilot.p1_r1_required");
  if (options.r1 && (!options.resume || options.topUp || options.recovery || !options.configPath ||
      (mock && !options.mockFormalEvidence) ||
      fileHash(privatePath(options.configPath)) !== fileHash(configSnapshot))) invalid("pilot.p1_r1_arguments");
  const r1 = options.r1 ? readP1R1(out, p1R1Binding(inputs, configSnapshot), true) : undefined;
  if (!r1 && !ft && options.resume && existsSync(join(out, "stop.json")) && json(join(out, "stop.json")).reason === "http_520")
    invalid("pilot.p1_r1_required");
  if (r1) {
    const target = inputs.matrix.find(row => row.goldId === r1.sample && row.judge === "mistral");
    if (!target || target.repair.wireSha256 !== r1.wireSha256 || target.repair.usd !== r1.reservedUsd)
      invalid("pilot.p1_r1_request");
  }
  // 离线回归可使用正式证据链，但仍保留 synthetic 来源且不会生成托管回执。
  const formalEvidence = !mock || options.mockFormalEvidence === true;
  let authorization: ReturnType<typeof verifyP1Authorization> | undefined;
  if (!mock) {
    allowDispatch("P1", config);
    if (options.topUp || options.recovery) invalid("pilot.p1_fixed_budget_or_legacy_recovery");
    if (!options.configPath) invalid("pilot.p1_authorization_scope");
    authorization = verifyP1Authorization(options.authorization && privatePath(options.authorization),
      privatePath(options.configPath), privatePath(out), hash(planBytes(inputs)), inputs.plan.requestMatrixSha256,
      config.budgetUsd, !!options.resume, r1?.sha256, ft?.sha256);
  }
  const raw = join(out, "raw"), planPath = join(out, "plan.json"), batchPath = join(raw, "batch.json");
  if (options.resume) {
    if (!existsSync(planPath) || readFileSync(planPath, "utf8") !== planBytes(inputs) || existsSync(batchPath))
      invalid("pilot.p1_resume_evidence");
  } else {
    if (options.topUp || options.recovery) invalid("pilot.p1_resume");
    mkdirSync(out, { mode: 0o700 });
    mkdirSync(raw, { mode: 0o700 });
    publish(planPath, planBytes(inputs));
    if (formalEvidence) publish(join(out, "request-matrix.json"), safeJson(inputs.matrix));
  }
  if (formalEvidence && (!existsSync(join(out, "request-matrix.json")) ||
      fileHash(join(out, "request-matrix.json")) !== inputs.plan.requestMatrixSha256))
    invalid("pilot.p1_wire_drift");
  const provenance = mock ? "synthetic" : "live";
  const { budgetUsd, ...fixedConfig } = config;
  // R1 的模拟测试读取真实历史快照，但其新增证据保持 synthetic，且无法写入托管回执。
  const batchIdentity = hash(safeJson([inputs.plan, fixedConfig, r1 || ft ? "live" : provenance]));
  const ledger = new P1Ledger(out, batchIdentity, budgetUsd, !!options.resume, !!options.topUp, options.recovery, r1, ft);
  const stopPath = join(out, ft ? "ft/stop.json" : r1 ? "r1/stop.json" : "stop.json");
  try {
    if (r1 && authorization) {
      const { r1Sha256, effectiveAt } = authorization;
      if (r1Sha256 !== r1.sha256 || !effectiveAt) invalid("pilot.p1_r1_authorization_scope");
      if (dollars(budgetUsd - ledger.spentUsd)! < r1.reservedUsd) invalid("pilot.budget_stop");
      claimP1R1(r1, { ...authorization, r1Sha256, effectiveAt });
    }
    if (ft && authorization) recordFTClaim(ft, authorization);
    if (authorization) ledger.authorize(authorization);
    let provider: Provider = p1JudgeProvider();
    const route: Provider = (req) => provider(req);
    route.pilot = true;
    let current: P1Matrix = [];
    if (formalEvidence) route.p1Reservation = req => {
      const actual = p1Reservation(req);
      const slot = current.find(row => row.judge === req.model.id);
      if (!slot || (actual.wireSha256 !== slot.initial.wireSha256 && actual.wireSha256 !== slot.repair.wireSha256))
        invalid("pilot.p1_wire_drift");
      return actual;
    };
    route.requestBytes = (req) => provider.requestBytes?.(req) ?? 2 * Buffer.byteLength(JSON.stringify(req));
    const available = Math.max(0, dollars(budgetUsd - ledger.spentUsd)!);
    const session = new Session(route, config.prices, available, config.reserveUsd, 1, options.mockWait, ledger,
      ft ? new EvaluationTransport(34) : undefined);
    const emitted: [string, string][] = [];
    const closed: { critical: boolean; validJudges: ReadonlySet<string> }[] = [];
    for (const g of inputs.samples) {
      const isolate = formalEvidence ? (text: string, reason: string, n: number) => storeRejectedBallot(out, n, text, reason) : undefined;
      if (isolate) route.p1Rejected = isolate;
      const checked = new Map<number, ReturnType<P1BallotReader>>();
      const inspectBallot: P1BallotReader | undefined = formalEvidence ? (text, n) => {
        const saved = checked.get(n);
        if (saved) return saved;
        storeOriginalBallot(out, n, text);
        const outcome = evaluateP1Ballot(text, g.conversation, asset.card.fixedTest.studentMessage);
        const candidate = outcome.kind === "native" ? undefined : outcome.candidate;
        const syntaxRecovery = candidate ? storeSyntaxCandidate(out, n, text, candidate, outcome.kind === "rejected"
          ? { status: "rejected", reason: ballotRejectionReason(outcome.error) } : { status: "accepted" }) : undefined;
        const result = { outcome, ...(syntaxRecovery ? { syntaxRecovery } : {}) };
        checked.set(n, result);
        return result;
      } : undefined;
      ledger.select(g.id, isolate && inspectBallot ? (text, n) => {
        const { outcome } = inspectBallot(text, n);
        return outcome.kind === "rejected" ? isolate(text, ballotRejectionReason(outcome.error), n) : undefined;
      } : undefined);
      current = inputs.matrix.filter(row => row.goldId === g.id);
      if (mock) provider = mock(g.id);
      const possible = new Set(inputs.plan.judges);
      let early: ReturnType<typeof j6Reachability> | undefined;
      const inspectClosed = ft ? (judgeId: string, valid: boolean) => {
        if (valid || session.stopReason) return;
        possible.delete(judgeId);
        const remaining = j6Reachability(inputs.samples, inputs.plan.judges,
          [...closed, { critical: g.critical, validJudges: possible }]);
        if (!remaining.reachable) { early = remaining; session.stopReason = "j6_unreachable"; }
      } : undefined;
      const result = scoring(config, config.tutors[0]!, asset, g.lang, g.conversation, session, g.id, ledger.startedAt,
        inputs.rubric[g.lang], isolate, inspectBallot, inspectClosed);
      const evidence = { ...result, goldId: g.id, goldSha256: g.sha };
      const spentUsd = sumUsd(session.calls.map(c => c.usd));
      const stop = spentUsd === null ? "unknown_cost" :
        spentUsd > budgetUsd && (!session.stopReason || session.stopReason === "budget_stop") ? "actual_over_budget" :
        session.stopReason;
      if (stop) {
        const summary = { reason: stop, goldId: g.id, spentUsd, ...(early && { verdict: "CANNOT_CHECK", reachability: early }) };
        const n = ledger.stop(summary);
        publish(join(out, "partial-" + n + ".json"), safeJson(evidence));
        publish(stopPath, safeJson(summary));
        invalid("pilot." + stop);
      }
      const file = join(raw, g.id + ".json");
      const bytes = safeJson(evidence);
      if (existsSync(file) && readFileSync(file, "utf8") !== bytes) invalid("pilot.p1_ledger_evidence");
      publish(file, bytes);
      emitted.push([g.id + ".json", digest(bytes)]);
      closed.push({ critical: g.critical, validJudges: new Set(result.perJudge.filter(j => j.output).map(j => j.judgeId)) });
      const reachability = j6Reachability(inputs.samples, inputs.plan.judges, closed);
      if (formalEvidence && !reachability.reachable) {
        const summary = { reason: "j6_unreachable", verdict: "CANNOT_CHECK", goldId: g.id, spentUsd, reachability };
        ledger.stop(summary);
        publish(stopPath, safeJson(summary));
        invalid("pilot.j6_unreachable");
      }
    }
    if (session.calls.length < ledger.priorCallCount) invalid("pilot.p1_ledger_incomplete");
    const batch = {
      kind: "judge-calibration",
      provenance,
      ...inputs.plan,
      planSha256: hash(planBytes(inputs)),
      spentUsd: sumUsd(session.calls.map(c => c.usd)),
      costEstimated: session.calls.some(c => c.costEstimated),
      costReconciliation: session.calls.some(c => c.costEstimated) ? "pending" : "none",
      hardCapUsd: config.hardCapUsd,
      ...(r1 && {
        r1: { version: r1.version, contractSha256: r1.sha256, ledgerSha256: fileHash(join(out, ".p1.sqlite")),
          grantReceipt: authorization ?? null },
      }),
      ...(ft && { ft: { version: p1FTVersion, policy: evaluationTransportV1.version, contractSha256: ft.sha256,
        ledgerSha256: fileHash(join(out, ".p1.sqlite")), grantReceipt: authorization ?? null } }),
    };
    const batchBytes = safeJson(batch);
    emitted.push(["batch.json", digest(batchBytes)]);
    if (readdirSync(raw).length !== inputs.samples.length) invalid("pilot.p1_ledger_evidence");
    publish(batchPath, batchBytes);
    if (!emitted.every(([name, checksum]) => fileHash(join(raw, name)) === checksum)) invalid("pilot.evidence_modified");
    const signature = evidenceHash(raw);
    if (!mock) {
      const receipts = custody(Boolean(r1), Boolean(ft));
      mkdirSync(receipts, { recursive: true, mode: 0o700 });
      writeFileSync(join(receipts, signature.slice(7)), hash(planBytes(inputs)), { flag: "wx", mode: 0o600, flush: true });
    }
    return batch;
  } finally {
    ledger.close();
  }
}
export function verifyP1(inputs: Inputs, root: string) {
  privatePath(root);
  const raw = join(root, "raw"),
    plan = join(root, "plan.json"),
    batch = json(join(raw, "batch.json"));
  if (batch.provenance !== "live") invalid("pilot.p1_provenance");
  if (!equal(batch.p1Runtime, inputs.plan.p1Runtime) || batch.executionConfigVersion !== executionConfigVersion || !equal(batch.judgeRoutes, inputs.plan.judgeRoutes) ||
      batch.modelLockSha256 !== inputs.plan.modelLockSha256 || batch.judgeContractVersion !== judgeContract.version || batch.judgeContractSha256 !== judgeContractSha256 ||
      !equal(batch.judgeParameters, judgeContract.byJudge)) invalid("pilot.p1_contract");
  if (readFileSync(plan, "utf8") !== planBytes(inputs) || batch.planSha256 !== hash(planBytes(inputs)))
    invalid("pilot.p1_provenance");
  if (Boolean(batch.ft) !== existsSync(join(root, p1FTContract)) || batch.ft && batch.r1) invalid("pilot.p1_ft_evidence");
  if (!batch.ft && Boolean(batch.r1) !== existsSync(join(root, p1R1Contract))) invalid("pilot.p1_r1_evidence");
  const ft = batch.ft ? readP1FT(root, p1R1Binding(inputs, join(root, p1R1Config)), false) : undefined;
  if (ft && (batch.ft.version !== p1FTVersion || batch.ft.contractSha256 !== ft.sha256 ||
      batch.ft.ledgerSha256 !== fileHash(join(root, ".p1.sqlite")))) invalid("pilot.p1_ft_evidence");
  const r1 = batch.r1 ? readP1R1(root, p1R1Binding(inputs, join(root, p1R1Config)), false) : undefined;
  if (r1 && (batch.r1.version !== p1R1Version || batch.r1.contractSha256 !== r1.sha256 ||
      batch.r1.ledgerSha256 !== fileHash(join(root, ".p1.sqlite")))) invalid("pilot.p1_r1_evidence");
  const signature = evidenceHash(raw);
  const receipt = join(custody(Boolean(r1), Boolean(ft)), signature.slice(7));
  if (!existsSync(receipt) || readFileSync(receipt, "utf8") !== batch.planSha256) invalid("pilot.p1_custody");
  if (r1) verifyP1R1Claim(r1, batch.r1.grantReceipt);
  if (ft) verifyFTClaim(ft, batch.ft.grantReceipt);
  const checked = spawnSync(
    process.platform === "win32" ? "python" : "python3",
    ["-X", "utf8", "-I", ft ? fileURLToPath(p1FTScorer) : r1 ? fileURLToPath(p1R1Scorer) : scorer,
      "score", inputs.gold, raw, "--plan", plan],
    { env: childEnvironment("local"), encoding: "utf8", timeout: 60_000, maxBuffer: 4_000_000, windowsHide: true },
  );
  if (checked.status !== 0 || checked.error || evidenceHash(raw) !== signature) invalid("pilot.p1_rescore");
  const r = JSON.parse(checked.stdout);
  if (
    r.verdict !== "PASS" ||
    r.provenance !== "live" ||
    r.scorerSha256 !== inputs.plan.scorerSha256 ||
    r.plan?.executionConfigVersion !== executionConfigVersion || r.plan?.judgeContractVersion !== judgeContract.version || r.plan?.judgeContractSha256 !== judgeContractSha256 ||
    r.preregistrationSha256 !== lock.preregistrationSha256 ||
    r.planSha256 !== batch.planSha256 ||
    (ft && (r.originalVerdict !== "CANNOT_CHECK" || r.r1Verdict !== "CANNOT_CHECK" || r.ftScorerSha256 !== ft.scorerSha256 ||
      !equal(r.ft, batch.ft))) ||
    (r1 && (r.originalVerdict !== "CANNOT_CHECK" || r.r1ScorerSha256 !== r1.scorerSha256 ||
      !equal(r.r1, batch.r1)))
  )
    invalid("pilot.p1_result");
  return signature;
}
export function mockBallots(dir: string, sample: string): Provider {
  const doc = json(join(privatePath(dir), sample + ".json"));
  return (req) => {
    const entry = doc.perJudge.find((e: { judgeId: string }) => e.judgeId === req.model.id);
    if (!entry) throw new TransportError("not_dispatched");
    return {
      text: JSON.stringify(entry.output),
      returnedModel: req.model.pinnedVersion,
      resolvedModel: req.model.pinnedVersion,
      finishReason: "stop",
      latencyMs: 0,
      usage: { inputTokens: 1, outputTokens: 1 },
    };
  };
}
