import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { judgeContract, judgeContractSha256 } from "../src/premium/pq01-judge-contract.js";
import { executionConfigVersion } from "../src/premium/pq01-execution.js";
import { calibrateJudges, verifyP1 } from "../src/premium/pilot.js";
import { Session, TransportError, type Provider, type Request } from "../src/premium/provider.js";
import { P1Ledger } from "../src/premium/p1-ledger.js";
import { verifyP1Authorization } from "../src/premium/p1-authorization.js";
import { parseBallot } from "../src/premium/judge.js";
import { evaluateP1Ballot, missingRootBrace, syntaxRecoveryVersion } from "../src/premium/p1-syntax.js";
import { storeOriginalBallot, storeRejectedBallot, storeSyntaxCandidate } from "../src/premium/p1-rejected.js";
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
  config.hardCapUsd = 22;
  const samples = ["sample-1", "sample-2"].map(id => ({ id, sha: "synthetic", critical: false, lang: "en" as const, conversation: { transcript: replayed.transcript, end: replayed.end, attempts: [] } }));
  const inputs: Parameters<typeof calibrateJudges>[0] = {
    samples, matrix: [], rubric: { en: "Fixture rubric", "zh-CN": "Fixture rubric" }, gold: out,
    plan: { requestMatrixSha256: "", p1Runtime: { version: "pq01-p1-v5", syntaxRecovery: "pq01-deterministic-root-brace-v1", transport: {} }, mode: "runner", executionConfigVersion, judgeRoutes: {}, judgeContractVersion: judgeContract.version, judgeContractSha256,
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

test("P1 persists a private rejected ballot by reference and replays the same rejected bytes", t => {
  const s = synthetic(t);
  mkdirSync(s.out);
  const model = s.config.judges[0]!;
  const req: Request = { role: "judge", model, system: "fixture", messages: [], params: { maxOutputTokens: 8192 } };
  const candidate = '{"overall":{"transfer":["solved"]}}';
  const cause = "Invalid premium field: judge.overall.transfer";
  const response = { ...reply({}, model.pinnedVersion), text: candidate };
  let ledger = new P1Ledger(s.out, "fixture", 1, false, false);
  try {
    ledger.select("fixture", (text, n) => storeRejectedBallot(s.out, n, text, cause));
    const session = new Session(Object.assign(() => response, { pilot: true }), s.config.prices, 1, 0, 1, undefined, ledger);
    assert.equal(session.call(req).text, candidate);
  } finally { ledger.close(); }
  const db = new DatabaseSync(join(s.out, ".p1.sqlite"), { readOnly: true });
  try {
    const stored = JSON.parse(String(db.prepare("SELECT result FROM calls").get()!.result));
    assert.equal(stored.reply.text, null);
    assert.equal(stored.isolatedResponse.file, "rejected-ballots/1.json");
  } finally { db.close(); }
  assert.deepEqual(json(join(s.out, "rejected-ballots", "1.json")).validation.actualValue, ["solved"]);
  ledger = new P1Ledger(s.out, "fixture", 1, true, false);
  try {
    ledger.select("fixture");
    assert.equal(ledger.read(1, req)?.reply?.text, candidate);
  } finally { ledger.close(); }
});

test("P1 authorization binds configuration, mode, grant, consumption and matrix", t => {
  const s = synthetic(t);
  const parent = dirname(s.out);
  const tasks = join(parent, "launcher", "Tasks");
  mkdirSync(tasks, { recursive: true });
  const task = "pq01-p1-v5-new-test";
  const configPath = join(parent, "config.json");
  const grantPath = join(tasks, task + ".json");
  const permitPath = join(parent, task + ".authorization.json");
  const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const old = process.env.PROVIDER_TASK_ID;
  process.env.PROVIDER_TASK_ID = task;
  t.after(() => { if (old === undefined) delete process.env.PROVIDER_TASK_ID; else process.env.PROVIDER_TASK_ID = old; });
  writeFileSync(configPath, "{}");
  const permit = { taskId: task, configSha256: "sha256:" + digest(configPath), output: s.out,
    planSha256: "plan", matrixSha256: "matrix", maxUsd: 22, mode: "new", ledgerSha256: null };
  writeFileSync(permitPath, JSON.stringify(permit));
  const grant = { id: task, maxUsd: 22, provider: ["qianwencn","mistral","minimaxcn"], expires: Math.floor(Date.now()/1000)+60,
    bound: [configPath,permitPath].map(path => ({path,hash:digest(path)})) };
  writeFileSync(grantPath, JSON.stringify(grant));
  const verify = (matrix: string, resume: boolean) =>
    verifyP1Authorization(permitPath, configPath, s.out, "plan", matrix, 22, resume);
  assert.throws(() => verify("matrix",false), /ENOENT/u);
  writeFileSync(grantPath+".used",new Date().toISOString());
  assert.equal(verify("matrix",false).taskId,task);
  assert.throws(() => verify("other",false), /p1_authorization_scope/u);
  assert.throws(() => verify("matrix",true), /p1_authorization_scope/u);
});

test("P1 v5 keeps native ballots identical and only adds one missing outer brace", t => {
  const s = synthetic(t);
  const { conversation } = s.inputs.samples[0]!;
  const fixed = fixture().job.asset.card.fixedTest.studentMessage;
  const original = JSON.stringify(s.ballots[0]!.output);
  const native = parseBallot(original, conversation, fixed);
  assert.deepEqual(evaluateP1Ballot(original, conversation, fixed), { kind: "native", ballot: native });
  const missing = original.slice(0, -1);
  const recovered = evaluateP1Ballot(missing, conversation, fixed);
  assert.equal(recovered.kind, "recovered");
  if (recovered.kind !== "recovered") assert.fail("recovery expected");
  assert.deepEqual(recovered.ballot, native);
  assert.equal(recovered.candidate.raw, original);
  const fenced = "   \x60\x60\x60json\r\n" + missing + "  \r\n\x60\x60\x60  ";
  const candidate = missingRootBrace(fenced)!;
  assert.equal(candidate.raw, fenced.replace("  \r\n\x60", "}  \r\n\x60"));
  assert.deepEqual(parseBallot(candidate.raw, conversation, fixed), native);

  mkdirSync(s.out);
  const saved = storeOriginalBallot(s.out, 1, missing);
  const witness = storeSyntaxCandidate(s.out, 1, missing, recovered.candidate, { status: "accepted" });
  assert.equal(json(join(s.out, saved.file)).rawVisibleText, missing);
  assert.equal(json(join(s.out, witness.file)).recoveredText, original);
  assert.equal(json(join(s.out, witness.file)).version, syntaxRecoveryVersion);
  assert.throws(() => storeOriginalBallot(s.out, 1, original), /ballot_evidence_conflict/u);
});

test("P1 v5 still rejects wrong values and incomplete inner content", t => {
  const s = synthetic(t);
  const { conversation } = s.inputs.samples[0]!;
  const fixed = fixture().job.asset.card.fixedTest.studentMessage;
  const ballot = s.ballots[0]!.output!;
  for (const overall of [
    {...ballot.overall, transfer: "cannot_tell"},
    {...ballot.overall, verdict: ["good"]},
    Object.fromEntries(Object.entries(ballot.overall).filter(([key]) => key !== "verdict")),
  ]) {
    const wrong = JSON.stringify({...ballot, overall});
    const parsed = evaluateP1Ballot(wrong, conversation, fixed);
    assert.equal(parsed.kind, "rejected");
    assert.ok(!Object.hasOwn(parsed, "candidate"));
    assert.equal(evaluateP1Ballot(wrong.slice(0,-1), conversation, fixed).kind, "rejected");
  }
  for (const text of ['{"a":"unterminated', '{"a":{"b":1', '{"a":[1', '{"a":1,', '{"a":', 'prefix {"a":1', '{"a":1} {"b":2', '[{"a":1}']) {
    assert.equal(missingRootBrace(text), undefined, text);
  }
});
