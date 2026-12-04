// Node 24, after build. All mock responses and the copied history stay in private storage.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { hash } from "../../dist/src/premium/cards.js";
import { judgeInput, p1JudgePrompt } from "../../dist/src/premium/judge.js";
import { P1Ledger } from "../../dist/src/premium/p1-ledger.js";
import { p1Reservation } from "../../dist/src/premium/p1-matrix.js";
import { claimP1R1, p1FileDigest, p1R1Config, p1R1Contract, readP1R1 } from "../../dist/src/premium/p1-r1.js";
import { verifyP1Authorization } from "../../dist/src/premium/p1-authorization.js";
import { calibrateJudges, p1R1Binding, privatePath, verifyP1 } from "../../dist/src/premium/pilot.js";
import { Session, TransportError } from "../../dist/src/premium/provider.js";
import { p1JudgeRequest } from "../../dist/src/premium/scoring.js";
import { safeJson } from "../../dist/src/premium/store.js";
import { originalInputs, prepareR1, read } from "./prepare-p1-r1.mjs";

const [root, target, status, work, mode] = process.argv.slice(2);
assert.ok(root && target && status && work);
privatePath(work);
const { binding, config, asset, input, configPath } = originalInputs(root);
const candidates = input.samples;
const lock = read(target);
const originalDb = join(root, "run/.p1.sqlite");
const readRows = path => {
  const db = new DatabaseSync(path, { readOnly: true });
  try { return db.prepare("SELECT * FROM calls ORDER BY n").all(); } finally { db.close(); }
};
const historical = readRows(originalDb);
assert.equal(historical.length, 32);
const originalDigest = p1FileDigest(originalDb);
const scorer = resolve("tools/pq01/score_judges.py");
const r1Scorer = resolve("tools/pq01/score_judges_r1.py");
const pythonEnv = Object.fromEntries(["SystemRoot", "WINDIR", "TEMP", "TMP", "LOCALAPPDATA", "USERPROFILE"]
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
const python = args => spawnSync(binding.python, ["-X", "utf8", "-I", ...args], {
  env: pythonEnv, encoding: "utf8", maxBuffer: 8_000_000,
});
const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
let dispatched = [];
const run = (out, behavior) => calibrateJudges(input, config, asset, out, sample => request => {
  dispatched.push([sample, request.model.id, hash(JSON.stringify(request))]);
  return behavior(sample, request);
}, { resume: true, r1: true, mockFormalEvidence: true, configPath });
const prepare = out => prepareR1(root, target, status, out);
if (mode === "interrupt") {
  run(work, () => process.exit(86));
  assert.fail("R1 mock interruption was not reached");
}
assert.equal(mode, undefined);
mkdirSync(work);
const testPath = name => join(work, name);
const loaded = python(["-c", [
  "import json, runpy, sys",
  "mod = runpy.run_path(sys.argv[1])",
  "gold, _, errors = mod['check_gold'](sys.argv[2])",
  "assert not errors",
  "print(json.dumps({k: mod['perfect_ballot'](v) for k, v in gold.items()}))",
].join("\n"), scorer, binding.gold]);
assert.equal(loaded.status, 0);
const ballots = JSON.parse(loaded.stdout);
const synthetic = (sample, request) => ({
  text: JSON.stringify(ballots[sample]),
  returnedModel: request.model.pinnedVersion, resolvedModel: request.model.pinnedVersion,
  finishReason: "stop", providerFinishReason: "stop", latencyMs: 1,
  usage: { inputTokens: 100, outputTokens: 4096, reasoningTokens: 0 },
});
const out = testPath("complete");
const contract = prepare(out);
const contractPath = join(out, p1R1Contract);

// Mock authorization cryptography and the ordinary launcher verifier, without starting a provider child.
const authRoot = testPath("mock-auth");
mkdirSync(join(authRoot, "launcher/Tasks"), { recursive: true });
const taskId = "pq01-p1-v5-r1-" + "a".repeat(32);
const permitPath = join(authRoot, taskId + ".authorization.json");
const grant = join(authRoot, "launcher/Tasks", taskId + ".json");
const claimAt = new Date(Date.now() - 1000).toISOString();
write(permitPath, { taskId, output: out, mode: "resume", configSha256: contract.configSha256, planSha256: contract.planSha256,
  matrixSha256: contract.matrixSha256, maxUsd: 22, ledgerSha256: contract.ledgerSha256, r1Sha256: contract.sha256 });
const bound = filename => ({ path: filename, hash: p1FileDigest(filename).slice(7) });
const grantBody = { id: taskId, provider: ["qianwencn", "mistral", "minimaxcn"], maxUsd: 22,
  expires: Math.floor(Date.now() / 1000) + 3600, bound: [bound(configPath), bound(permitPath)] };
writeFileSync(grant + ".used", claimAt);
const auth = () => verifyP1Authorization(permitPath, configPath, out, contract.planSha256,
  contract.matrixSha256, 22, true, contract.sha256);
const savedTask = process.env.PROVIDER_TASK_ID;
try {
  process.env.PROVIDER_TASK_ID = taskId;
  write(grant, grantBody);
  assert.throws(auth, /p1_r1_authorization_grant/u);
  grantBody.bound.push(bound(contractPath));
  write(grant, grantBody);
  const receipt = auth();
  assert.equal(receipt.r1Sha256, contract.sha256);
  assert.equal(receipt.effectiveAt, claimAt);
  const claims = testPath("mock-global-claims");
  claimP1R1(contract, receipt, claims);
  assert.throws(() => claimP1R1(contract, { ...receipt, taskId: taskId.replace(/a$/u, "b") }, claims), /p1_r1_claimed/u);
} finally {
  if (savedTask === undefined) delete process.env.PROVIDER_TASK_ID;
  else process.env.PROVIDER_TASK_ID = savedTask;
}
assert.throws(() => calibrateJudges(input, config, asset, out, () => synthetic, { resume: true }), /p1_r1_required/u);
const batch = run(out, synthetic);
assert.equal(batch.provenance, "synthetic");
assert.equal(batch.r1.grantReceipt, null);
assert.deepEqual(dispatched[0], [lock.sample, "mistral", lock.requestSha256]);
const samplesBefore = new Set(candidates.slice(0, 9).map(sample => sample.id));
assert.equal(dispatched.filter(([sample]) => samplesBefore.has(sample)).length, 0);
assert.deepEqual(dispatched.slice(0, 2).map(([sample, judge]) => [sample, judge]), [[lock.sample, "mistral"], [lock.sample, "minimax"]]);
assert.equal(dispatched.length, 110);
assert.equal(new Set(dispatched.map(item => JSON.stringify(item))).size, 110);
const after = readRows(join(out, ".p1.sqlite"));
assert.deepEqual(after.slice(0, 32), historical);
assert.equal(after[32].recoveryOf, 32);
assert.equal(JSON.parse(after[32].reserved).reservedUsd, Number(lock.reservedUsd));
assert.equal(JSON.parse(after[32].reserved).wireSha256, lock.wireSha256);
assert.equal(read(join(out, "raw", lock.sample + ".json")).perJudge.filter(vote => vote.output).length, 3);
assert.equal(p1FileDigest(join(out, "stop.json")), contract.history["stop.json"]);
const score = () => python([r1Scorer, "score", binding.gold, join(out, "raw"), "--plan", join(out, "plan.json")]);
const scored = score();
const result = JSON.parse(scored.stdout);
assert.ok([0, 1].includes(scored.status), "Independent scorer rejected the R1 evidence envelope");
assert.equal(result.provenance, "synthetic");
assert.equal(result.originalVerdict, "CANNOT_CHECK");
assert.equal(result.denominators.completePanels, "46/46");
assert.equal(result.denominators.criticalComplete, "26/26");
assert.equal(result.gates.J6.pass, true);
assert.throws(() => verifyP1(input, out), /p1_provenance/u);
assert.throws(() => run(out, synthetic), /p1_r1_binding/u);
assert.equal(dispatched.length, 110);
const batchPath = join(out, "raw/batch.json");
const canonical = readFileSync(batchPath);
try {
  write(batchPath, { ...batch, provenance: "live" });
  assert.equal(JSON.parse(score().stdout).verdict, "CANNOT_CHECK");
  assert.throws(() => verifyP1(input, out), /p1_custody/u);
  write(batchPath, { ...batch, r1: { ...batch.r1, ledgerSha256: contract.ledgerSha256 } });
  assert.equal(JSON.parse(score().stdout).verdict, "CANNOT_CHECK");
} finally { writeFileSync(batchPath, canonical); }

const failure = testPath("second-520");
const failureContract = prepare(failure);
dispatched = [];
assert.throws(() => run(failure, () => { throw new TransportError("http_520"); }), /http_520/u);
assert.deepEqual(dispatched, [[lock.sample, "mistral", lock.requestSha256]]);
const failed = readRows(join(failure, ".p1.sqlite"));
assert.deepEqual(failed.slice(0, 32), historical);
assert.equal(failed.length, 33);
assert.equal(JSON.parse(failed[32].result).call.usd, failureContract.reservedUsd);
assert.equal(read(join(failure, "r1/stop.json")).reason, "http_520");
assert.equal(p1FileDigest(join(failure, "stop.json")), failureContract.history["stop.json"]);
assert.throws(() => run(failure, synthetic), /p1_r1_binding/u);
assert.equal(dispatched.length, 1);

const budget = testPath("budget-and-request");
const budgetContract = prepare(budget);
const { budgetUsd, ...fixedConfig } = config;
const ledger = new P1Ledger(budget, hash(safeJson([input.plan, fixedConfig, "live"])), budgetUsd, true, false, undefined, budgetContract);
const model = config.judges.find(model => model.id === "mistral");
const pausedSample = candidates.find(g => g.id === lock.sample);
const system = p1JudgePrompt(pausedSample.lang, input.rubric[pausedSample.lang]);
const content = judgeInput(asset, pausedSample.lang, pausedSample.conversation);
const repair = p1JudgeRequest(model, pausedSample.lang, system, content, true);
let extra = 0;
const noNetwork = Object.assign(() => { extra++; assert.fail("Unexpected dispatch"); }, { pilot: true, p1Reservation });
try {
  ledger.select(lock.sample);
  const exhausted = new Session(noNetwork, config.prices, 0, config.reserveUsd, 1, undefined, ledger);
  exhausted.calls.push(...historical.slice(0, 31).map(row => JSON.parse(row.result).call));
  assert.throws(() => exhausted.call(p1JudgeRequest(model, pausedSample.lang, system, content)), /p1_ledger_request/u);
  assert.throws(() => exhausted.call(repair), /budget_stop/u);
} finally { ledger.close(); }
assert.equal(extra, 0);
assert.deepEqual(readRows(join(budget, ".p1.sqlite")), historical);
assert.equal(p1FileDigest(join(budget, ".p1.sqlite")), originalDigest);

const interruption = testPath("interruption");
prepare(interruption);
const child = spawnSync(process.execPath, [resolve("tools/pq01/test-p1-r1.mjs"), root, target, status, interruption, "interrupt"],
  { env: pythonEnv, encoding: "utf8" });
assert.equal(child.status, 86);
const interrupted = readRows(join(interruption, ".p1.sqlite"));
assert.deepEqual(interrupted.slice(0, 32), historical);
assert.equal(interrupted.length, 33);
assert.equal(interrupted[32].recoveryOf, 32);
assert.equal(interrupted[32].result, null);
assert.equal(existsSync(join(interruption, ".inflight-p1")), true);
assert.throws(() => run(interruption, synthetic), /p1_r1_binding/u);
assert.equal(p1FileDigest(originalDb), originalDigest);
assert.equal(p1FileDigest(join(out, p1R1Config)), p1R1Binding(input, configPath).configSha256);
assert.equal(readP1R1(out, p1R1Binding(input, configPath), false).sha256, contract.sha256);
process.stdout.write(JSON.stringify({ historicalRows: 32, historicalPanels: 9, tenthPanelComplete: true,
  newMockDispatches: 110, completePanels: "46/46", criticalPanels: "26/26", syntheticVerdict: result.verdict,
  syntheticJ6: true, syntheticAndForgedLiveRejectedForP2: true, duplicateClaimRejected: true,
  budgetAndRequestDriftRejected: true, second520Stopped: true, interruptedReservationPreserved: true,
  originalLedgerSha256: originalDigest, realProviderCalls: 0 }) + "\n");
