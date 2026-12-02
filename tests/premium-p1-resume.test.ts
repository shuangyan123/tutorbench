import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { judgeContract, judgeContractSha256 } from "../src/premium/pq01-judge-contract.js";
import { executionConfigVersion } from "../src/premium/pq01-execution.js";
import { calibrateJudges, verifyP1 } from "../src/premium/pilot.js";
import { TransportError, type Provider } from "../src/premium/provider.js";
import { drive, fixture, reply } from "./premium-fixture.js";

function synthetic(t: TestContext, mistralSeat = false) {
  // 某些 Windows 主机把用户主目录设为 Git 根，测试输出须避开该目录。
  const parent = process.platform === "win32" && existsSync(join(homedir(), ".git"))
    ? join(dirname(homedir()), "Public", "Documents") : tmpdir();
  const root = mkdtempSync(join(parent, "tutorbench-p1-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const out = join(root, "calibration"), { e, job } = fixture();
  const { config } = e, { asset } = job;
  const replayed = drive(), ballots = replayed.scorings[0]!.perJudge;
  assert.equal(ballots.filter(b => b.output).length, 3);
  if (mistralSeat) {
    config.judges[1]!.id = "mistral";
    ballots[1]!.judgeId = "mistral";
  }
  config.hardCapUsd = 5;
  const samples = ["sample-1", "sample-2"].map(id => ({ id, sha: "synthetic", lang: "en" as const, conversation: { transcript: replayed.transcript, end: replayed.end, attempts: [] } }));
  const inputs: Parameters<typeof calibrateJudges>[0] = {
    samples, rubric: { en: "Fixture rubric", "zh-CN": "Fixture rubric" }, gold: out,
    plan: { mode: "runner", executionConfigVersion, judgeRoutes: {}, judgeContractVersion: judgeContract.version, judgeContractSha256,
      judgeParameters: judgeContract.byJudge, judges: ballots.map(b => b.judgeId),
      identities: {}, pinnedVersions: {}, promptHashes: { en: "", "zh-CN": "" },
      judgePromptsSha256: "", goldManifestSha256: "", preregistrationSha256: "", scorerSha256: "", modelLockSha256: "" },
  };
  const calls: string[] = [];
  let fail: string | undefined, malformed: string | undefined, truncated: string | undefined;
  const mock = (sample: string): Provider => Object.assign((req: Parameters<Provider>[0]) => {
    const slot = sample + "/" + req.model.id;
    calls.push(slot);
    if (slot === fail) throw new TransportError("timeout");
    const ballot = slot === malformed ? "bad ballot" : ballots.find(b => b.judgeId === req.model.id)!.output!;
    if (slot === malformed) malformed = undefined;
    return {
      ...reply(ballot, req.model.pinnedVersion),
      ...(slot === truncated ? { finishReason: "length", providerFinishReason: "length" } : {}),
      usage: { inputTokens: 10, outputTokens: 4000 },
    };
  }, { requestBytes: () => 200 });
  return { out, config, inputs, calls, ballots, failOn: (slot?: string) => { fail = slot; },
    malformedOnce: (slot: string) => { malformed = slot; },
    truncate: (slot: string) => { truncated = slot; },
    run: (options?: Parameters<typeof calibrateJudges>[5]) => calibrateJudges(inputs, config, asset, out, mock, options) };
}
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));

test("P1 budget resume retains completed ballot and needs an explicit increase under the same cap", t => {
  const s = synthetic(t);
  s.config.budgetUsd = 0.02;
  assert.throws(() => s.run(), /budget_stop/u);
  assert.equal(s.calls.length, 1);
  const partial = readFileSync(join(s.out, "partial-1.json"), "utf8");
  assert.equal(JSON.parse(partial).perJudge.filter((b: { output: unknown }) => b.output).length, 1);
  assert.equal(existsSync(join(s.out, "raw", "batch.json")), false);
  assert.throws(() => s.run({ resume: true }), /budget_stop/u);
  s.config.budgetUsd = 0.2;
  assert.throws(() => s.run({ resume: true }), /top_up/u);
  assert.equal(s.calls.length, 1);
  assert.throws(() => s.run({ topUp: true }), /p1_resume/u);
  const completed = s.run({ resume: true, topUp: true });
  assert.equal(completed.provenance, "synthetic");
  assert.equal(completed.spentUsd, 0.04806);
  assert.equal(s.calls.length, 6);
  assert.equal(new Set(s.calls).size, 6);
  assert.equal(readFileSync(join(s.out, "partial-1.json"), "utf8"), partial);
  assert.throws(() => verifyP1(s.inputs, s.out), /p1_provenance/u);
});

test("P1 transport recovery keeps reservations, replays earlier repairs and resumes only failed slots", t => {
  const s = synthetic(t);
  const first = "sample-1/" + s.ballots[1]!.judgeId, second = "sample-2/" + s.ballots[0]!.judgeId;
  const repaired = "sample-1/" + s.ballots[0]!.judgeId;
  s.config.budgetUsd = 0.2;
  s.malformedOnce(repaired);
  s.failOn(first);
  assert.throws(() => s.run(), /timeout/u);
  assert.deepEqual(s.calls, [repaired, repaired, first]);
  const interrupted = json(join(s.out, "partial-1.json"));
  assert.equal(interrupted.perJudge[0].rejected[0].raw, "bad ballot");
  const failedCall = interrupted.calls[2];
  assert.equal(failedCall.error, "timeout");
  assert.equal(failedCall.usd, failedCall.reservedUsd);
  assert.equal(failedCall.costEstimated, true);
  s.failOn(second);
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  const checkpoint = readFileSync(join(s.out, "raw", "sample-1.json"), "utf8");
  s.failOn();
  const batch = s.run({ resume: true });
  assert.equal(s.calls.filter(x => x === first).length, 2);
  assert.equal(s.calls.filter(x => x === second).length, 2);
  assert.equal(s.calls.filter(x => x === repaired).length, 2);
  assert.equal(s.calls.length, 9);
  assert.equal(readFileSync(join(s.out, "raw", "sample-1.json"), "utf8"), checkpoint);
  assert.equal(batch.spentUsd, 0.089038);
  assert.equal(batch.costReconciliation, "pending");
  assert.equal(JSON.parse(checkpoint).calls[2].error, "timeout");
});

test("P1 rejects changed configuration and unresolved or repeatedly failing dispatches", t => {
  const s = synthetic(t);
  s.failOn("sample-1/" + s.ballots[0]!.judgeId);
  assert.throws(() => s.run(), /timeout/u);
  const purpose = s.config.purpose;
  s.config.purpose = "changed";
  assert.throws(() => s.run({ resume: true }), /resume_identity/u);
  s.config.purpose = purpose;
  const lockDigest = s.inputs.plan.judgeContractSha256;
  s.inputs.plan.judgeContractSha256 = "changed";
  assert.throws(() => s.run({ resume: true }), /resume_evidence/u);
  s.inputs.plan.judgeContractSha256 = lockDigest;
  s.config.budgetUsd -= 0.01;
  assert.throws(() => s.run({ resume: true }), /p1_top_up/u);
  s.config.budgetUsd += 0.01;
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  assert.equal(s.calls.length, 2);
  writeFileSync(join(s.out, ".inflight-p1"), "p1");
  assert.throws(() => s.run({ resume: true }), /unreconciled_inflight/u);
  assert.equal(s.calls.length, 2);
  const db = new DatabaseSync(join(s.out, ".p1.sqlite"));
  try {
    const persisted = db.prepare("SELECT recoveryOf, reserved, result FROM calls WHERE n=2").get()!;
    assert.equal(persisted.recoveryOf, 1);
    assert.equal(JSON.parse(String(persisted.reserved)).usd, 0.016484);
    assert.equal(JSON.parse(String(persisted.result)).call.error, "timeout");
  } finally { db.close(); }
  assert.equal(existsSync(join(s.out, "raw", "batch.json")), false);
});

test("P1 will not dispatch around an unresolved reservation even if its process marker is absent", t => {
  const s = synthetic(t);
  s.failOn("sample-1/" + s.ballots[0]!.judgeId);
  assert.throws(() => s.run(), /timeout/u);
  const db = new DatabaseSync(join(s.out, ".p1.sqlite"));
  try { db.exec("UPDATE calls SET result=NULL WHERE n=1"); } finally { db.close(); }
  assert.throws(() => s.run({ resume: true }), /unreconciled_inflight/u);
  assert.equal(s.calls.length, 1);
  assert.equal(existsSync(join(s.out, "raw", "batch.json")), false);
});

test("P1 retains a charged cutoff and rejects even a schema-valid truncated ballot", t => {
  const s = synthetic(t);
  s.truncate("sample-1/" + s.ballots[0]!.judgeId);
  assert.equal(s.run().provenance, "synthetic");
  const first = json(join(s.out, "raw", "sample-1.json"));
  assert.equal(first.perJudge[0].error, "output_truncated");
  assert.equal(first.perJudge[0].output, null);
  assert.equal(first.calls[0].providerFinishReason, "length");
  assert.equal(first.calls[0].usage.outputTokens, 4000);
  assert.equal(first.calls[0].usd, 0.00801);
  assert.equal(s.calls.length, 6);
});

test("P1 only appends one expressly authorized Mistral recovery, preserving v3 history", t => {
  const s = synthetic(t, true);
  s.config.budgetUsd = 5;
  const first = "sample-1/" + s.ballots[0]!.judgeId;
  const mistral = "sample-1/mistral";
  s.failOn(first);
  assert.throws(() => s.run(), /timeout/u);
  s.failOn(mistral);
  s.malformedOnce(first);
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  assert.deepEqual(s.calls, [first, first, first, mistral, mistral]);
  const failed = json(join(s.out, "partial-3.json")).calls.at(-1);
  const dbPath = join(s.out, ".p1.sqlite");
  const rows = () => {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try { return db.prepare("SELECT * FROM calls ORDER BY n").all(); }
    finally { db.close(); }
  };
  const before = rows();
  const plan = readFileSync(join(s.out, "plan.json"));
  const permit = {
    terminalCall: 5, requestHash: failed.requestHash,
    ledgerSha256: "sha256:" + createHash("sha256").update(readFileSync(dbPath)).digest("hex"),
    taskId: "pq01-p1-recover-" + "a".repeat(32),
  };
  assert.throws(() => s.run({ resume: true, recovery: { ...permit, ledgerSha256: "different" } }), /recovery_snapshot/u);
  assert.throws(() => s.run({ resume: true, recovery: { ...permit, terminalCall: 4 } }), /recovery_target/u);
  assert.throws(() => s.run({ resume: true, recovery: { ...permit, requestHash: "different" } }), /recovery_target/u);
  assert.deepEqual(rows(), before);
  assert.equal(s.calls.length, 5);

  // 第六条是新授权的追加派发。模拟下一席中断，验证未来能回放这条恢复记录。
  const lastSeat = "sample-1/" + s.ballots[2]!.judgeId;
  s.failOn(lastSeat);
  assert.throws(() => s.run({ resume: true, recovery: permit }), /timeout/u);
  assert.deepEqual(s.calls.slice(5), [mistral, lastSeat]);
  const after = rows();
  assert.deepEqual(after.slice(0, before.length), before);
  assert.equal(after[5]!.recoveryOf, 5);
  assert.deepEqual(JSON.parse(String(after[5]!.reserved)).operatorRecovery, permit);
  assert.deepEqual(JSON.parse(String(after[5]!.result)).call.operatorRecovery, permit);
  assert.deepEqual(readFileSync(join(s.out, "plan.json")), plan);
  assert.throws(() => s.run({ resume: true, recovery: permit }), /recovery_snapshot/u);
  s.failOn();
  assert.equal(s.run({ resume: true }).provenance, "synthetic");
  assert.equal(s.calls.filter(c => c === mistral).length, 3);
  assert.equal(s.calls.filter(c => c === first).length, 3);
});

test("P1 a failed authorized Mistral recovery cannot open a fourth attempt", t => {
  const s = synthetic(t, true);
  s.config.budgetUsd = 5;
  const mistral = "sample-1/mistral";
  s.failOn(mistral);
  assert.throws(() => s.run(), /timeout/u);
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  const failed = json(join(s.out, "partial-2.json")).calls.at(-1);
  const permit = {
    terminalCall: failed.n, requestHash: failed.requestHash,
    ledgerSha256: "sha256:" + createHash("sha256").update(readFileSync(join(s.out, ".p1.sqlite"))).digest("hex"),
    taskId: "pq01-p1-recover-" + "b".repeat(32),
  };
  assert.throws(() => s.run({ resume: true, recovery: permit }), /timeout/u);
  s.failOn();
  assert.throws(() => s.run({ resume: true }), /timeout/u);
  const next = { ...permit, terminalCall: permit.terminalCall + 1, taskId: "pq01-p1-recover-" + "c".repeat(32),
    ledgerSha256: "sha256:" + createHash("sha256").update(readFileSync(join(s.out, ".p1.sqlite"))).digest("hex") };
  assert.throws(() => s.run({ resume: true, recovery: next }), /recovery_target/u);
  assert.equal(s.calls.filter(c => c === mistral).length, 3);
});
