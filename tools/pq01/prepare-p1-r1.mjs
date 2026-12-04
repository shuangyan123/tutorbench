// This command creates a private offline continuation copy. It never signs a task or dispatches.
import assert from "node:assert/strict";
import { cpSync, copyFileSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";
import { loadCards } from "../../dist/src/premium/cards.js";
import { configSchema } from "../../dist/src/premium/provider.js";
import { p1R1Binding, pilotInputs, privatePath } from "../../dist/src/premium/pilot.js";
import { p1FileDigest, p1R1CodeDigest, p1R1Config, p1R1Contract, p1R1History, p1R1OriginalStatus,
  p1R1Scorer, p1R1Snapshot, p1R1Version, readP1R1 } from "../../dist/src/premium/p1-r1.js";

export const read = path => JSON.parse(readFileSync(path, "utf8"));
export function originalInputs(formalRoot) {
  const binding = read(join(formalRoot, "launch.json"));
  const configPath = join(formalRoot, "p1.config.json");
  const config = configSchema(read(configPath), "config");
  const asset = loadCards(binding.cards).find(a => a.card.id === "pq-01-quadratic-roots");
  assert.ok(asset);
  const input = pilotInputs(config, asset, binding.gold, binding.rubric, binding.preregistration, binding.freeze);
  return { binding, configPath, config, asset, input };
}

export function prepareR1(formalRoot, targetPath, statusPath, destination) {
  for (const path of [formalRoot, targetPath, statusPath, destination]) privatePath(path);
  const { binding, configPath, config, input } = originalInputs(formalRoot);
  const base = p1R1Binding(input, configPath);
  const target = read(targetPath);
  const source = join(formalRoot, "run");
  const sourceDb = join(source, ".p1.sqlite");
  const targetSlot = input.matrix.find(row => row.goldId === target.sample && row.judge === "mistral");
  const status = read(statusPath);
  assert.equal(target.status, "PREPARED_OFFLINE");
  assert.equal(target.effectiveAt, null);
  assert.equal(target.originalCall, 32);
  assert.equal(target.seat, "mistral");
  assert.equal(target.phase, "transport_recovery_of_content_repair");
  assert.equal(target.aggregateCapUsd, "22.000000000");
  assert.equal(config.budgetUsd, 22);
  assert.equal(config.hardCapUsd, 22);
  assert.equal(target.main, binding.head);
  assert.equal(status.head, binding.head);
  assert.equal(target.ledgerSha256, p1FileDigest(sourceDb));
  assert.equal(target.planSha256, base.planSha256);
  assert.equal(target.matrixSha256, base.matrixSha256);
  assert.equal(target.configSha256, base.configSha256);
  assert.equal(target.priceAndModelLockSha256, base.modelLockSha256);
  assert.equal(p1FileDigest(join(source, "plan.json")), base.planSha256);
  assert.equal(p1FileDigest(join(source, "request-matrix.json")), base.matrixSha256);
  assert.ok(targetSlot);
  assert.equal(targetSlot.repair.wireSha256, target.wireSha256);
  assert.equal(targetSlot.repair.usd, Number(target.reservedUsd));
  assert.equal(target.historicalHeldUsd, target.reservedUsd);
  assert.equal(existsSync(join(source, ".inflight-p1")), false);
  assert.equal(existsSync(join(source, "raw/batch.json")), false);
  assert.equal(existsSync(destination), false);
  cpSync(source, destination, { recursive: true, force: false, errorOnExist: true });
  mkdirSync(join(destination, "r1"));
  copyFileSync(sourceDb, join(destination, p1R1Snapshot), constants.COPYFILE_EXCL);
  copyFileSync(configPath, join(destination, p1R1Config), constants.COPYFILE_EXCL);
  copyFileSync(statusPath, join(destination, p1R1OriginalStatus), constants.COPYFILE_EXCL);
  const contract = { version: p1R1Version, ...base, runnerSha256: p1R1CodeDigest(), scorerSha256: p1FileDigest(p1R1Scorer),
    ledgerSha256: target.ledgerSha256, history: p1R1History(destination), sample: target.sample,
    requestHash: target.requestSha256, wireSha256: target.wireSha256, occupiedUsd: Number(target.aggregateOccupiedUsd),
    reservedUsd: Number(target.reservedUsd) };
  writeFileSync(join(destination, p1R1Contract), JSON.stringify(contract, null, 2) + "\n", { flag: "wx", flush: true });
  const checked = readP1R1(destination, base, true);
  assert.equal(p1FileDigest(sourceDb), checked.ledgerSha256);
  return checked;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [root, target, status, destination] = process.argv.slice(2).map(path => resolve(path));
  assert.ok(root && target && status && destination, "Expected formal root, reviewed target, original status and new destination");
  const contract = prepareR1(root, target, status, destination);
  process.stdout.write(JSON.stringify({ mode: "offline", contractSha256: contract.sha256, ledgerSha256: contract.ledgerSha256,
    runnerSha256: contract.runnerSha256, scorerSha256: contract.scorerSha256, planSha256: contract.planSha256 }) + "\n");
}
