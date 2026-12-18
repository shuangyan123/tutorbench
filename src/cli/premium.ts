import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pilotInputs, calibrateJudges, verifyP1, privatePath, allowDispatch, budgetPreflight, mockBallots } from "../premium/pilot.js";
import { readP1RecoveryPermit } from "../premium/p1-ledger.js";
import { pilotProvider } from "../premium/pilot-http.js";
import { parsePremium, readInputs, selectCards } from "../premium/inputs.js";
import { childEnvironment } from "../premium/child-environment.js";
import { checkCalibration, checkCalibrationV3, finalCalibration, validateCalibration } from "../premium/check-calibration.js";
import { parseCard } from "../premium/cards.js";
import { hybridProvider, liveStudent } from "../premium/calibration.js";
import { reconcile, rejudge, runBatch, runWorkbench, type Execution } from "../premium/batch.js";
import { confirmedReplay, planCommand } from "../premium/planning.js";
import { configSchema } from "../premium/provider.js";
import { replayProvider } from "../premium/replay.js";
import { publish, safeJson, Store } from "../premium/store.js";
import { choices, id, invalid } from "../premium/schema.js";
import { specCommand } from "../premium/evaluation-spec.js";

function main() {
  const [command, ...raw] = process.argv.slice(2);
  if (command === "check-spec" || command === "compile-spec") return specCommand(raw, command === "compile-spec");
  if (command === "plan") return planCommand(raw);
  // 仅助手追加此参数。旧版 CLI 遇到未知参数会拒绝，不能静默退回普通运行。
  const bound = raw[0] === "--workbench-confirmation";
  const expected = bound ? raw[1] : undefined;
  const args = bound ? raw.slice(2) : raw;
  if (bound && (!expected || !["run", "calibrate"].includes(command!) || args.at(-1) !== "--workbench"))
    invalid("workbench.arguments");
  const confirmed = expected ? confirmedReplay(command!, args.slice(0, -1), expected) : undefined;
  const { values } = parsePremium(args);
  if (values.workbench && (values.live || (command !== "run" && command !== "calibrate")))
    invalid("workbench.command");
  const preflight = command === "pilot-preflight";
  const pilot = preflight || command === "judge-calibrate" || values.live;
  if (pilot && (!preflight && command !== "run" && command !== "judge-calibrate" || values["live-student"] || values.tape || values.phase && !preflight ||
      values["student-tape"] || values["dry-run"] || values["mock-ballots"] && (command !== "judge-calibrate" || values.live))) invalid("pilot.arguments");
  if (values["p1-authorization"] !== undefined && (command !== "judge-calibrate" || !values.live))
    invalid("pilot.p1_authorization_arguments");
  if (values["p1-recovery"] !== undefined &&
      (command !== "judge-calibrate" || !values.live || !values.resume || values["top-up"])) invalid("pilot.p1_recovery_arguments");
  if (values["p1-r1"] && (command !== "judge-calibrate" || !values.live || !values.resume ||
      values["top-up"] || values["p1-recovery"] || !values["p1-authorization"])) invalid("pilot.p1_r1_arguments");
  if (values["p1-ft"] && (command !== "judge-calibrate" || !values.live || !values.resume ||
      values["top-up"] || values["p1-r1"] || values["p1-recovery"] || !values["p1-authorization"])) invalid("pilot.p1_ft_arguments");
  if (values.resume && command !== "judge-calibrate") invalid("pilot.resume_command");
  if (!pilot && (values.gold || values.preregistration || values.freeze || values["p1-evidence"] || values["mock-ballots"])) invalid("pilot.command");
  const loadConfig = (file: string) => configSchema(JSON.parse(readFileSync(file, "utf8")), "config");
  if (command === "validate-calibration" || command === "final-calibration") {
    if (!values.checker || !values.expectations) invalid("checker.arguments");
    const result = command === "validate-calibration" ? (() => {
      if (!values.cards || !values.calibration) invalid("checker.validate_arguments");
      return validateCalibration(resolve(values.checker), resolve(values.expectations), resolve(values.cards), resolve(values.calibration));
    })() : finalCalibration(resolve(values.checker), resolve(values.expectations),
      choices("G2", "G3", "G4")(values.phase, "checker.phase"), (values.report ?? []).map(p => resolve(p)), (values.review ?? []).map(p => resolve(p)),
      values.config ? loadConfig(values.config) : undefined);
    if (values.output) publish(resolve(values.output), safeJson(result.report) + "\n");
    process.exitCode = result.status;
    return result.report;
  }
  if (command === "check-calibration") {
    if (!values.checker || !values.expectations || !values["batch-id"]) invalid("checker.arguments");
    if (JSON.parse(readFileSync(values.expectations, "utf8")).schemaVersion === 3) {
      if (!values.cards || !values.calibration || values["dry-run"]) invalid("checker.v3_arguments");
      const audit = values.config ? loadConfig(values.config) : undefined;
      if (audit && (audit.batchId !== values["batch-id"] || !audit.studentInference)) invalid("checker.studentInference_config");
      const result = checkCalibrationV3(resolve(values.out!), resolve(values.checker), resolve(values.expectations),
        values["batch-id"], resolve(values.cards), resolve(values.calibration), audit);
      process.exitCode = result.status;
      return result.report;
    }
    process.exitCode = checkCalibration(resolve(values.out!), resolve(values.checker), resolve(values.expectations),
      values["batch-id"], !!values["dry-run"]);
    return;
  }
  if (command === "reconcile") {
    if (!values.usd?.trim()) invalid("reconciliation.usd");
    const store = new Store(resolve(values.out!));
    try { reconcile(store, id(values["batch-id"], "batch"), id(values.provider, "provider"), Number(values.usd), values.reason ?? ""); }
    finally { store.close(); }
    return { reconciled: true };
  }
  if (command === "check-cards" && values.card) {
    const card = parseCard(JSON.parse(readFileSync(values.card, "utf8")));
    return { id: card.id, version: card.version, check: "structure_only" };
  }
  if (command === "index") {
    const store = new Store(resolve(values.out!));
    try { return { records: store.export() }; } finally { store.close(); }
  }
  if (!values.cards) throw new Error("--cards is required");
  const assets = confirmed?.execution.assets ?? selectCards(values);
  if (command === "check-cards") return assets.map(a => ({ id: a.card.id, version: a.card.version, contentHash: a.contentHash }));
  if (pilot) {
    const rubric = values["judge-prompts"], evidence = values["p1-evidence"];
    if (!values.config || !values.gold || !rubric || !values.preregistration || !values.freeze || !values.out || assets.length !== 1)
      invalid("pilot.inputs");
    const config = loadConfig(values.config), asset = assets[0]!;
    const inputs = pilotInputs(config,asset,values.gold,rubric,values.preregistration,values.freeze);
    if (preflight) return budgetPreflight(choices("P1","P2")(values.phase,"pilot.phase"),config,{inputs,asset});
    privatePath(values.out);
    if (command === "judge-calibrate") {
      const mocks = values["mock-ballots"];
      if (!mocks && !values.live || evidence || values.recover) invalid("pilot.judge_arguments");
      const permit = values["p1-recovery"];
      const recovery = permit === undefined ? undefined : readP1RecoveryPermit(
        JSON.parse(readFileSync(privatePath(permit), "utf8")), "pilot.p1_recovery");
      if (recovery && process.env.PROVIDER_TASK_ID !== recovery.taskId) invalid("pilot.p1_recovery_authorization");
      return calibrateJudges(inputs,config,asset,values.out,mocks ? gid=>mockBallots(mocks,gid) : undefined,
        { resume: values.resume ?? false, topUp: values["top-up"] ?? false, ...(recovery ? { recovery } : {}),
          configPath: values.config, ...(values["p1-r1"] ? { r1: true } : {}),
          ...(values["p1-ft"] ? { ft: true } : {}),
          ...(values["p1-authorization"] ? { authorization: values["p1-authorization"] } : {}) });
    }
    if (!evidence) invalid("pilot.p1_required");
    const receipt = verifyP1(inputs,evidence);
    allowDispatch("P2",config);
    const store = new Store(values.out);
    try {
      const batch = runBatch(store,{config,assets,mode:"live_evaluation",provider:()=>pilotProvider(),judgePrompts:inputs.rubric,
        gitCommit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8",env:childEnvironment("local")}).trim(),
        tapeHash:receipt,topUp:values["top-up"] ?? false});
      if (batch.status !== "complete") process.exitCode = 1;
      return {batchId:batch.batchId,status:batch.status,spentUsd:batch.spentUsd};
    } finally { store.close(); }
  }
  if (!values.config || !values.tape || !["run", "calibrate", "rejudge"].includes(command ?? "")) throw new Error("Expected run/rejudge with --config and --tape");
  const { execution: inputs, tape, studentTape } = confirmed ?? readInputs(command!, values, loadConfig(values.config), assets);
  const live = values["live-student"];
  const execution: Execution = { ...inputs,
    provider: job => live ? hybridProvider(tape, job, liveStudent) : studentTape ? hybridProvider(tape, job, replayProvider(studentTape, job)) : replayProvider(tape, job),
  };
  const store = new Store(resolve(values.out!));
  try {
    if (command === "rejudge") return { scoringId: rejudge(store, execution, id(values["run-id"], "run-id")) };
    if (values.workbench) {
      const { batch, operatorStopped } = runWorkbench(store, execution, confirmed?.checkLedger, invocationId => {
        // 仅对已确认的 Helper 子进程回执。通道中断不改变执行和提交结果。
        if (confirmed && process.connected) process.send?.({ invocationId, batchId: inputs.config.batchId }, () => {});
      });
      if (live && !operatorStopped && batch.status !== "complete") process.exitCode = 1;
      return { batchId: batch.batchId, status: batch.status ?? "running", runs: batch.runs, spentUsd: batch.spentUsd,
        stopReason: operatorStopped ? "operator_stop" : batch.status === "complete" ? null : batch.status };
    }
    const b = runBatch(store, execution);
    if (live && b.status !== "complete") process.exitCode = 1;
    return { batchId: b.batchId, status: b.status, runs: b.runs, spentUsd: b.spentUsd };
  } finally { store.close(); }
}
try {
  const result = main();
  if (result !== undefined) console.log(JSON.stringify(result, null, 2));
}
catch (e) {
  // JSON 解析异常可能包含私有输入片段。只输出已知的安全错误类型。
  const message = e instanceof Error && /^(Invalid premium field:|Premium configuration\/version drift:|--cards|Expected run|Existing record|Sensitive premium|unknown_cost|budget_stop|actual_over_budget)/u.test(e.message)
    ? e.message : "Premium input or storage unavailable; verify paths, UTF-8 JSON and required rules/lock.";
  console.error(message);
  process.exitCode = ["check-calibration", "validate-calibration", "final-calibration"].includes(process.argv[2] ?? "") ? 2 : 1;
}
