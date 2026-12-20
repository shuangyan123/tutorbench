import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { batchSpec, budgetStop, checkBindings, jobs } from "./batch.js";
import { hash, loadCards } from "./cards.js";
import { readInputs, type Options } from "./inputs.js";
import { configHash, validateConfig } from "./materials.js";
import { configSchema } from "./provider.js";
import { replayTracks } from "./replay.js";
import { id, invalid } from "./schema.js";
import { readSpec, SpecError } from "./spec-reader.js";

const output = "runs/workbench/specs/";
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

// 预先登记的目录由本机维护者管理。逐段拒绝链接，包括指向不存在目标的链接。
function local(root: string, path: string, create = false) {
  let p = realpathSync(root);
  for (const part of path.split("/")) {
    p = join(p, id(part, "spec.path"));
    if (create && !lstatSync(p, { throwIfNoEntry: false })) mkdirSync(p);
    const stat = lstatSync(p);
    if (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1)))
      invalid("spec.path");
  }
  return p;
}
function text(root: string, path: string, limit = Infinity) {
  const file = local(root, path);
  if (lstatSync(file).size > limit) invalid("spec.size");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
}

export { text as readRegisteredText };

function prepare(root: string, source: string, sourceSha256: string) {
  const s = readSpec(source);
  const m = s.materials;
  const dir = m.profile === "synthetic-tiles" ? "examples/premium" : "runs/workbench/profiles/" + m.profile;
  const cards = dir + "/cards", tape = dir + "/tape.json", prompts = dir + "/judge-prompts.md";
  const pinned = (path: string, key: "configSha256" | "tapeSha256" | "lockSha256" | "judgePrompts") => {
    const value = text(root, path);
    if (configHash(value) !== m[key]) throw new SpecError("drift", "/materials/" + key);
    return value;
  };
  const raw: unknown = JSON.parse(pinned(dir + "/config.json", "configSha256"));
  validateConfig(raw);
  const base = configSchema(raw, "config");
  if (base.kind && base.kind !== "evaluation") throw new SpecError("unsupported", "/materials/profile");
  if (base.judgeConfigVersion !== s.scoring.judgeConfig) throw new SpecError("scoring", "/scoring/judgeConfig");
  if ((m.judgePrompts === "fixture") !== (base.syntheticJudgeRubric === "fixture"))
    throw new SpecError("scoring", "/materials/judgePrompts");
  if (m.judgePrompts !== "fixture") pinned(prompts, "judgePrompts");
  pinned(tape, "tapeSha256");
  pinned(cards + "/cards.lock.json", "lockSha256");
  let all;
  try { all = loadCards(local(root, cards)); }
  catch { throw new SpecError("drift", "/cases"); }
  if (s.cases.length !== 1 && s.cases.length !== all.length) throw new SpecError("case", "/cases");
  const assets = s.cases.map((c, i) => {
    const a = s.cases.length === 1 ? all.find(x => x.card.id === c.id) : all[i];
    if (!a || a.card.id !== c.id) throw new SpecError("case", "/cases/" + i + "/id");
    if (a.card.version !== c.version) throw new SpecError("case", "/cases/" + i + "/version");
    if (a.contentHash !== c.contentHash) throw new SpecError("drift", "/cases/" + i + "/contentHash");
    if (a.rulesVersion !== s.scoring.rulesVersion) throw new SpecError("scoring", "/scoring/rulesVersion");
    return a;
  });
  const seen = new Set<string>();
  const tutors = s.subjects.map((subject, i) => {
    const matches = base.tutors.filter(t => t.id === subject.id);
    if (seen.has(subject.id) || matches.length !== 1) throw new SpecError("model", "/subjects/" + i + "/id");
    seen.add(subject.id);
    if (matches[0]!.pinnedVersion !== subject.version) throw new SpecError("model", "/subjects/" + i + "/version");
    return matches[0]!;
  });
  const value = { ...base, batchId: s.batchId, purpose: s.question, languages: s.languages,
    repeats: s.repeats, tutors, budgetUsd: s.budget.usd, reserveUsd: s.budget.reserveUsd, hardCapUsd: s.budget.hardCapUsd };
  const configText = json(value);
  const config = configSchema(JSON.parse(configText), "config");
  validateConfig(config);
  const folder = output + sourceSha256.slice(7);
  const configPath = folder + "/config.json", sourcePath = folder + "/source.json", provenancePath = folder + "/provenance.json";
  const options = [["config", configPath], ["cards", cards]];
  if (assets.length === 1) options.push(["card-id", assets[0]!.card.id]);
  options.push(["tape", tape]);
  if (m.judgePrompts !== "fixture") options.push(["judge-prompts", prompts]);
  let execution;
  try {
    const values: Options = { out: "runs/premium", cards: join(root, cards), tape: join(root, tape),
      ...(m.judgePrompts === "fixture" ? {} : { "judge-prompts": join(root, prompts) }) };
    // 本步不读 Git、账本或时钟。实际提交身份由后续 plan 获取。
    const inputs = readInputs("run", values, config, assets, () => "0".repeat(40), true);
    execution = inputs.execution;
    if (inputs.execution.tapeHash !== m.tapeSha256 || (inputs.judgeHash ?? "fixture") !== m.judgePrompts)
      throw new SpecError("drift", "/materials");
    const bindings = new Map<string, string>();
    checkBindings(inputs.execution, batchSpec(inputs.execution), [], (key, value) => {
      if (bindings.has(key) && bindings.get(key) !== value) throw new SpecError("drift", "/materials");
      bindings.set(key, value);
    });
    if (budgetStop(config, 0)) throw new SpecError("replay", "/materials/configSha256");
    for (const job of jobs(inputs.execution)) replayTracks(inputs.tape, job);
  } catch (e) {
    if (e instanceof SpecError) throw e;
    throw new SpecError("replay", "/materials");
  }
  const configSha256 = configHash(configText);
  const provenance = json({ schemaVersion: 1, sourceSha256, configSha256, materials: m, options });
  return { execution, folder, configText, provenance, artifact: { configPath, sourcePath, provenancePath, configSha256, target: "run", options } };
}

function store(root: string, source: string, prepared: ReturnType<typeof prepare>, write: boolean) {
  const { folder, configText, provenance, artifact } = prepared;
  local(root, folder, write);
  for (const [path, content] of [[artifact.sourcePath, source], [artifact.provenancePath, provenance],
    [artifact.configPath, configText]] as const) {
    if (write && !lstatSync(join(root, path), { throwIfNoEntry: false }))
      writeFileSync(join(root, path), content, { flag: "wx", mode: 0o600 });
    if (text(root, path, Buffer.byteLength(content)) !== content) invalid("spec.storage");
  }
}

export function compiledInputs(root: string, pin: string) {
  if (!/^sha256:[a-f0-9]{64}$/u.test(pin)) invalid("spec.pin");
  const source = text(root, output + pin.slice(7) + "/source.json", 256 * 1024);
  if (hash(source) !== pin) invalid("spec.pin");
  const prepared = prepare(root, source, pin);
  store(root, source, prepared, false);
  return prepared.execution;
}

export function evaluationSpec(root: string, source: string, compile: boolean) {
  const sourceSha256 = hash(source);
  const result = { schemaVersion: 1, sourceSha256 };
  let prepared;
  try { prepared = prepare(root, source, sourceSha256); }
  catch (e) {
    const error = e instanceof SpecError ? e : new SpecError("reference", "/materials/profile");
    return { ...result, valid: false, checks: [error.check()], artifact: null };
  }
  if (compile) store(root, source, prepared, true);
  return { ...result, valid: true, checks: [
    { status: "ok", code: "validated", path: "", suggestion: "Review the selected materials." },
    { status: "warn", code: "plan_required", path: "", suggestion: "Plan and confirm locally. Costs, conditional frames, ledger and scientific validity are not guaranteed." },
  ], artifact: compile ? prepared.artifact : null };
}

// plan 与启动时都重建来源绑定。严格配置之外的元数据不能扩大选择范围。
export function verifyCompiled(config: string, argv: string[]) {
  const path = relative(process.cwd(), resolve(config)).split(sep).join("/");
  const physical = relative(realpathSync("."), realpathSync(config)).split(sep).join("/");
  if (!path.toLowerCase().startsWith(output) && !physical.toLowerCase().startsWith(output)) return;
  if (physical !== path) invalid("spec.path");
  if (!/^runs\/workbench\/specs\/[0-9a-f]{64}\/config\.json$/u.test(path)) invalid("spec.path");
  const source = text(".", path.replace(/config\.json$/u, "source.json"), 256 * 1024);
  const prepared = prepare(".", source, hash(source));
  const { configPath, options } = prepared.artifact;
  const expected = ["run", ...options.flatMap(([key, value]) => ["--" + key, value]), "--out"];
  if (configPath !== path || argv.length !== expected.length + 3 || expected.some((v, i) => argv[i + 2] !== v))
    invalid("spec.options");
  store(".", source, prepared, false);
}

export function specCommand(args: string[], compile: boolean) {
  if (args.length !== 1 || !args[0]!.endsWith(".json")) invalid("spec.arguments");
  const result = evaluationSpec(".", text(".", args[0]!, 256 * 1024), compile);
  if (!result.valid) process.exitCode = 1;
  return result;
}
