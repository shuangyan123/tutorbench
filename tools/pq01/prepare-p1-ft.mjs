// Prepare a separate, unsigned continuation from the reviewed stopped R1 snapshot.
import assert from "node:assert/strict";
import { constants, cpSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { evaluationTransportV1 } from "../../dist/src/premium/evaluation-transport.js";
import { p1FTCodeDigest, p1FTContract, p1FTHistory, p1FTScorer, p1FTVersion, readP1FT } from "../../dist/src/premium/p1-ft.js";
import { p1FileDigest } from "../../dist/src/premium/p1-r1.js";
import { p1R1Binding, privatePath } from "../../dist/src/premium/pilot.js";
import { originalInputs, read } from "./prepare-p1-r1.mjs";

export function prepareFT(root, statusPath, expectedLedgerSha256, out) {
  for (const path of [root, statusPath, out]) privatePath(path);
  const { binding, configPath, config, input } = originalInputs(root);
  const base = p1R1Binding(input, configPath);
  const source = join(root, "run");
  const ledger = join(source, ".p1.sqlite");
  assert.equal(p1FileDigest(ledger), expectedLedgerSha256);
  assert.equal(config.hardCapUsd, 22);
  assert.equal(config.budgetUsd, 22);
  assert.equal(p1FileDigest(join(source, "plan.json")), base.planSha256);
  assert.equal(p1FileDigest(join(source, "request-matrix.json")), base.matrixSha256);
  assert.equal(p1FileDigest(join(source, "r1/config.json")), base.configSha256);
  const r1 = read(join(source, "r1/contract.json"));
  const status = read(statusPath);
  assert.equal(status.head, binding.head);
  assert.equal(status.originalVerdict, "CANNOT_CHECK");
  assert.equal(status.verdict, "CANNOT_CHECK");
  assert.deepEqual(status.stop, read(join(source, "r1/stop.json")));
  assert.equal(r1.planSha256, base.planSha256);
  assert.equal(r1.matrixSha256, base.matrixSha256);
  for (const [name, digest] of Object.entries(r1.history)) assert.equal(p1FileDigest(join(source, name)), digest);
  assert.equal(existsSync(join(source, ".inflight-p1")), false);
  assert.equal(existsSync(join(source, "raw/batch.json")), false);
  assert.equal(existsSync(out), false);
  const db = new DatabaseSync(ledger, { readOnly: true });
  try {
    assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    const entries = db.prepare("SELECT n,sample,reserved,result,recoveryOf FROM calls ORDER BY n").all();
    assert.equal(entries.length, 34);
    assert.ok(entries.every((row, index) => row.n === index + 1 && row.result));
    const [previous, recovered, terminal] = entries.slice(-3);
    const failure = JSON.parse(terminal.result).call;
    const repair = JSON.parse(recovered.result).call;
    assert.equal(previous.sample, terminal.sample);
    assert.equal(recovered.recoveryOf, 32);
    assert.equal(repair.requestHash, JSON.parse(previous.result).call.requestHash);
    assert.equal(failure.model, "minimax");
    assert.equal(failure.error, "provider_error");
    assert.equal(failure.transportDiagnostic, "tls_handshake");
    assert.equal(failure.transportCause, "ECONNRESET");
    assert.equal(failure.usage, null);
    const frozen = input.matrix.find(row => row.goldId === terminal.sample && row.judge === failure.model);
    assert.equal(failure.wireSha256, frozen?.initial.wireSha256);
    assert.equal(failure.reservedUsd, frozen?.initial.usd);
  } finally { db.close(); }
  cpSync(source, out, { recursive: true, force: false, errorOnExist: true });
  mkdirSync(join(out, "ft"));
  copyFileSync(ledger, join(out, "ft/original.sqlite"), constants.COPYFILE_EXCL);
  copyFileSync(statusPath, join(out, "ft/original-r1-status.json"), constants.COPYFILE_EXCL);
  const contract = { version: p1FTVersion, policy: evaluationTransportV1, ...base, ledgerSha256: expectedLedgerSha256,
    inheritedR1Sha256: p1FileDigest(join(out, "r1/contract.json")), runnerSha256: p1FTCodeDigest(),
    scorerSha256: p1FileDigest(p1FTScorer), history: p1FTHistory(out) };
  writeFileSync(join(out, p1FTContract), JSON.stringify(contract, null, 2) + "\n", { flag: "wx", flush: true });
  return readP1FT(out, base, true);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [root, status, ledgerSha, out] = process.argv.slice(2);
  assert.ok(root && status && ledgerSha && out, "Expected R1 root, archived status, reviewed ledger hash and new private destination");
  const ft = prepareFT(root, status, ledgerSha, out);
  process.stdout.write(JSON.stringify({ mode: "offline", version: ft.version, contractSha256: ft.sha256,
    priorLedgerSha256: ft.ledgerSha256, historicalFiles: Object.keys(ft.history).length, realCalls: 0 }) + "\n");
}
