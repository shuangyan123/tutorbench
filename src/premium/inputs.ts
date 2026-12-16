import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { BatchInputs } from "./batch.js";
import { hash, loadCards, type Asset } from "./cards.js";
import { finalCalibration, validateCalibration } from "./check-calibration.js";
import { childEnvironment } from "./child-environment.js";
import { loadProbes, readExpectations } from "./plan.js";
import type { Config } from "./provider.js";
import { choices, id, invalid } from "./schema.js";

export function parsePremium(args: string[], planning = false) {
  return parseArgs({ args, tokens: true, options: {
    ...(planning ? { target: { type: "string" as const } } : {}),
    workbench: { type: "boolean" }, live: { type: "boolean" }, resume: { type: "boolean" }, gold: { type: "string" }, preregistration: { type: "string" }, freeze: { type: "string" },
    "p1-evidence": { type: "string" }, "p1-authorization": { type: "string" }, "p1-recovery": { type: "string" },
    "p1-r1": { type: "boolean" }, "p1-ft": { type: "boolean" }, "mock-ballots": { type: "string" },
    "student-tape": { type: "string" }, calibration: { type: "string" }, phase: { type: "string" }, "probe-id": { type: "string", multiple: true }, probes: { type: "string" }, recover: { type: "string" },
    "diagnostic-budget-id": { type: "string" },
    report: { type: "string", multiple: true }, review: { type: "string", multiple: true }, output: { type: "string" },
    checker: { type: "string" }, expectations: { type: "string" }, "batch-id": { type: "string" },
    "dry-run": { type: "boolean" }, "live-student": { type: "boolean" }, "card-id": { type: "string" },
    "judge-prompts": { type: "string" }, "top-up": { type: "boolean" },
    provider: { type: "string" }, usd: { type: "string" }, reason: { type: "string" },
    cards: { type: "string" }, card: { type: "string" }, config: { type: "string" }, tape: { type: "string" },
    out: { type: "string", default: "runs/premium" }, "run-id": { type: "string" },
  } });
}

export type Options = ReturnType<typeof parsePremium>["values"];
export function selectCards(values: Options) {
  if (!values.cards) invalid("cards");
  const all = loadCards(values.cards);
  const assets = values["card-id"] ? all.filter(a => a.card.id === values["card-id"]) : all;
  if (!assets.length) invalid("card-id");
  return assets;
}

export function currentCommit() {
  return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", env: childEnvironment("local") }).trim();
}

export function readInputs(command: string, values: Options, config: Config, assets: Asset[], gitCommit = currentCommit, planning = false) {
  if (!values.cards || !values.tape) invalid("arguments");
  if (command === "calibrate") {
    if (config.kind === "evaluation") invalid("calibration.kind");
    const probe = values.phase === "G2" || values.phase === "G3" || values.phase === "DIAGNOSTIC";
    if (!!values.probes !== probe || (config.kind === "calibration-probe" && !probe)) invalid("calibration.probe_arguments");
    config.kind = probe ? "calibration-probe" : "calibration";
  }
  if (config.kind !== "calibration" && config.kind !== "calibration-probe" && !values["judge-prompts"] && config.syntheticJudgeRubric !== "fixture") invalid("judge-prompts.required");
  const live = values["live-student"];
  if (live && (command !== "calibrate" || !config.prices.models || config.student.provider !== "deepseek" ||
      config.student.developer.toLowerCase() !== "deepseek" || (!planning && !process.env.DEEPSEEK_API_KEY) ||
      assets.some(a => !a.card.leaveNotBefore) || config.tutors.some(t => t.provider !== "scripted"))) invalid("calibration.live_configuration");
  const bytes = readFileSync(values.tape, "utf8");
  const tape: unknown = JSON.parse(bytes);
  if (values["student-tape"] && (live || command !== "calibrate")) invalid("calibration.mock_student_arguments");
  const studentBytes = values["student-tape"] ? readFileSync(values["student-tape"], "utf8").replace(/\r\n/g, "\n") : undefined;
  const studentTape: unknown = studentBytes ? JSON.parse(studentBytes) : undefined;
  const tapeHash = hash(bytes.replace(/\r\n/g, "\n"));
  const phase = values.phase ? choices("G2", "G3", "G4", "DIAGNOSTIC", "DIAGNOSTIC-RUNS")(values.phase, "calibration.phase") : undefined;
  const diagnostic = phase === "DIAGNOSTIC" || phase === "DIAGNOSTIC-RUNS";
  const diagnosticBudgetId = values["diagnostic-budget-id"];
  if ((phase === "DIAGNOSTIC") !== !!values["probe-id"]?.length || (!diagnostic && diagnosticBudgetId !== undefined) ||
      (diagnostic && (values.report?.length || values.review?.length))) invalid("calibration.diagnostic_arguments");
  const exp = values.expectations ? readExpectations(values.expectations) : undefined;
  if (phase && (command !== "calibrate" || !exp)) invalid("calibration.phase_arguments");
  const asset = assets[0]!;
  if (exp && (assets.length !== 1 || asset.card.id !== exp.card.id || asset.card.version !== exp.card.version ||
      asset.contentHash !== exp.card.contentHash || asset.rulesVersion !== exp.rulesVersion || asset.protocol?.hash !== exp.protocol.hash ||
      asset.protocol.version !== exp.protocol.version || config.repeats !== exp.repeats ||
      [...config.languages].sort().join() !== [...exp.languages].sort().join())) invalid("calibration.expectations");
  let probePlan: BatchInputs["probePlan"];
  if ((phase === "G2" || phase === "G3" || phase === "DIAGNOSTIC") && exp && values.probes) {
    const gate = phase === "DIAGNOSTIC" ? "diagnostic" : phase === "G2" ? "key" : "rest";
    if (basename(values.probes) !== exp.probes.file) invalid("calibration.probe_filename");
    probePlan = { gate, probes: loadProbes(values.probes, exp, asset, gate, values["probe-id"]) };
  }
  if (exp && (exp.tape.hash !== tapeHash || exp.tape.file !== basename(values.tape))) invalid("calibration.tape_pin");
  if (exp && !probePlan && (!exp.required.every(t => config.tutors.some(m => m.id === t)) ||
      config.tutors.some(m => ![...exp.required, ...exp.optional].includes(m.id)))) invalid("calibration.tape_or_tutors");
  if (exp && (config.judges.length || config.alternates.length)) invalid("calibration.no_judges");
  let series: BatchInputs["series"];
  if (exp && phase && (live || (config.studentInference && !diagnostic))) {
    if (!values.checker) invalid("calibration.checker_required");
    let priorBatchIds: string[] = [];
    if (!planning) {
      const validated = validateCalibration(resolve(values.checker), resolve(values.expectations!), resolve(values.cards),
        resolve(values.calibration ?? dirname(values.expectations!)));
      if (validated.status !== 0) invalid("calibration.validate_assets");
      const prior = phase === "G2" || diagnostic ? undefined : finalCalibration(resolve(values.checker), resolve(values.expectations!),
        phase === "G3" ? "G2" : "G3", (values.report ?? []).map(p => resolve(p)), (values.review ?? []).map(p => resolve(p)), config);
      if (prior && prior.status !== 0) invalid("calibration.prior_gate_not_passed");
      priorBatchIds = prior?.batchIds ?? [];
    }
    if (phase !== "DIAGNOSTIC" && phase !== "DIAGNOSTIC-RUNS") series = { phase, id: hash(JSON.stringify(exp.pins)), priorBatchIds };
  }
  const execution: BatchInputs = { ...(studentBytes ? { mockTapeHash: hash(studentBytes) } : {}), ...(series ? { series } : {}), ...(probePlan ? { probePlan } : {}),
    ...(phase === "DIAGNOSTIC-RUNS" ? { diagnosticRuns: true } : {}),
    ...(diagnosticBudgetId !== undefined ? { diagnosticBudgetId: id(diagnosticBudgetId, "diagnosticBudgetId") } : {}),
    ...(values.recover ? { recoverTransportRunId: id(values.recover, "recover") } : {}), config, assets, topUp: values["top-up"] ?? false,
    ...(live ? { mode: "hybrid_calibration" as const } : {}),
    tapeHash, gitCommit: gitCommit() };
  let judgeHash: string | undefined;
  if (values["judge-prompts"]) {
    const text = readFileSync(values["judge-prompts"], "utf8").replace(/\r\n/g, "\n");
    judgeHash = hash(text);
    const blocks = [...text.matchAll(/^\x60{3}text\n([\s\S]+?)\n\x60{3}$/gmu)];
    if (blocks.length !== 2) invalid("judge-prompts");
    execution.judgePrompts = { "zh-CN": blocks[0]![1]!, en: blocks[1]![1]! };
  }
  return { execution, tape, studentTape, judgeHash, expectations: exp };
}
