import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { MockNotDispatched } from "../src/premium/provider.js";
import { readAttribution } from "../src/premium/plan-ledger.js";
import { DatabaseSync } from "node:sqlite";
import { runBatch, runWorkbench, type Execution } from "../src/premium/batch.js";
import { childEnvironment } from "../src/premium/child-environment.js";
import { isPremiumProgressEvent, type PremiumProgressEvent } from "../src/premium/progress.js";
import { dir, fixture, storage, temp } from "./premium-fixture.js";

const text = (path: string) => readFileSync(path,"utf8");
function events(path: string) {
  const lines = text(path).split(/\r?\n/u);
  lines.pop(); // 读者只消费有 LF 的完整行。
  return lines.map(line => {
    const row: unknown = JSON.parse(line);
    assert.ok(isPremiumProgressEvent(row));
    return row;
  });
}
function setup(t: TestContext) {
  const { root, store } = storage(t), { e } = fixture();
  const marker = join(root,"stop",e.config.batchId);
  const path = join(root,"progress",e.config.batchId + ".jsonl");
  const stop = () => {
    mkdirSync(join(root,"stop"), { recursive:true });
    writeFileSync(marker,"persistent");
  };
  return { root, store, e, marker, path, stop, rows: () => events(path) };
}
const withoutClock = (value: unknown) => JSON.parse(JSON.stringify(value,(k,v) =>
  ["createdAt","calledAt"].includes(k) ? undefined : v));
function reason(row: PremiumProgressEvent | undefined) {
  assert.equal(row?.event,"batch_stop");
  return row.reason;
}

test("a bounded offline retry does not create a second owner or record", t => {
  const f = setup(t);
  f.e.config.maxOfflineAttempts = 2;
  let retry = true;
  runWorkbench(f.store,{ ...f.e, provider: job => {
    const replay = f.e.provider(job);
    return req => {
      if (retry) { retry = false; throw new MockNotDispatched(); }
      return replay(req);
    };
  } });
  const records = f.store.records(f.e.config.batchId);
  assert.ok(records.some(r => r.calls.some(c => c.retryDelayMs > 0)));
  const owners = readAttribution(f.root,f.e.config.batchId,f.rows()[0]!.invocationId);
  assert.deepEqual(owners.records.map(r => r.runId),records.map(r => r.runId));
});

test("post-COMMIT crash before job_end, independent same-name ledger, resume and missing history", t => {
  const a = setup(t), b = setup(t), batch = a.e.config.batchId;
  const tx = a.store.transaction.bind(a.store);
  let n = 0;
  a.store.transaction = work => {
    const value = tx(work);
    if (++n === 2) throw new Error("post-commit");
    return value;
  };
  assert.throws(() => runWorkbench(a.store,a.e),/post-commit/u);
  const start = a.rows().at(-1)!;
  assert.equal(start.event,"job_start");
  const read = () => readAttribution(a.root,batch,start.invocationId);
  const committed = {status:"verified",records:[{logicalRunId:start.logicalRunId,runId:start.runId}]};
  assert.deepEqual(read(),committed);
  assert.equal(existsSync(join(a.root,"records",start.runId + ".json")),false);
  runWorkbench(b.store,b.e);
  assert.equal(readAttribution(b.root,batch,start.invocationId).status,"unknown");
  assert.equal(readAttribution(a.root,"other",start.invocationId).status,"unknown");
  runWorkbench(a.store,a.e);
  const second = readAttribution(a.root,batch,a.rows().at(-1)!.invocationId);
  assert.equal(second.records.length,1);
  assert.notEqual(second.records[0]!.runId,start.runId);
  assert.deepEqual(read(),committed);
  const db = new DatabaseSync(join(a.root,".premium.sqlite"));
  try {
    db.exec("DELETE FROM run_owners");
    assert.equal(read().status,"unknown");
    db.exec("DROP TABLE run_owners; DROP TABLE invocations");
    assert.equal(read().status,"unknown");
    runWorkbench(a.store,a.e);
    assert.equal(read().status,"unknown");
    assert.deepEqual(readAttribution(a.root,batch,a.rows().at(-1)!.invocationId),{status:"verified",records:[]});
    assert.equal(a.store.records(batch).length,2);
  } finally { db.close(); }
});

test("stop during job two commits that job, resumes once and matches uninterrupted replay", t => {
  const { e, store, path, stop, marker, rows } = setup(t), direct = storage(t);
  e.config.repeats = 2;
  const started: string[] = [];
  const exec: Execution = { ...e, provider: job => {
    started.push(job.runId);
    const replay = e.provider(job);
    return req => {
      assert.equal(rows().at(-1)?.event,"job_start");
      if (started.length === 2) stop();
      return replay(req);
    };
  } };
  const first = runWorkbench(store,exec);
  assert.equal(first.operatorStopped,true);
  assert.equal(first.batch.status,"running");
  assert.equal(text(marker),"persistent");
  assert.equal(started.length,2);
  assert.equal(store.records(e.config.batchId).length,2);
  const head = rows();
  assert.deepEqual(head.map(r=>r.event),["batch_start","job_start","job_end","job_start","job_end","batch_stop"]);
  assert.deepEqual(head.map(r=>r.jobsDone),[0,0,1,1,2,2]);
  assert.deepEqual(head.map(r=>r.spentUsd),[0,0,.00014,.00014,.00028,.00028]);
  assert.equal(reason(head.at(-1)),"operator_stop");
  assert.equal(runWorkbench(store,exec).operatorStopped,true);
  assert.equal(started.length,2);
  assert.equal(reason(rows().at(-1)),"operator_stop");
  unlinkSync(marker);
  const result = runWorkbench(store,exec);
  assert.equal(result.operatorStopped,false);
  assert.equal(result.batch.status,"complete");
  assert.equal(started.length,4);
  assert.equal(new Set(started).size,4);
  const all = rows();
  assert.ok(all.every(r=>r.jobsTotal===4));
  assert.deepEqual(all.slice(6).map(r=>r.jobsDone),[2,2,2,2,3,3,4,4]);
  assert.deepEqual(all.map(r=>r.seq),[1,2,3,4,5,6,1,2,1,2,3,4,5,6]);
  assert.equal(new Set(all.map(r=>r.invocationId)).size,3);
  assert.equal(all.at(-1)?.event,"batch_end");
  assert.doesNotMatch(text(path),/What repeats|prompt|transcript|secret|private|raw|token/iu);
  assert.deepEqual(withoutClock(result.batch),withoutClock(runBatch(direct.store,e)));
  assert.deepEqual(withoutClock(store.records(e.config.batchId)),withoutClock(direct.store.records(e.config.batchId)));
  assert.equal(existsSync(join(direct.root,"progress")),false);
});

test("stop checked inside the acquired transaction, after skipping terminal rows and before dispatch", t => {
  const f = setup(t);
  const tx = f.store.transaction.bind(f.store);
  let transactions = 0, starts = 0;
  f.store.transaction = work => tx(() => {
    if (++transactions === 2) f.stop();
    return work();
  });
  const e: Execution = { ...f.e,provider: job => { starts++; return f.e.provider(job); } };
  assert.equal(runWorkbench(f.store,e).operatorStopped,true);
  assert.equal(starts,0);
  assert.deepEqual(f.rows().map(r=>r.event),["batch_start","batch_stop"]);
  unlinkSync(f.marker);
  const last = runWorkbench(f.store,{...e,provider:job=>{
    const base = e.provider(job);
    return req => { if (starts===2) f.stop(); return base(req); };
  }});
  assert.equal(last.batch.status,"complete");
  assert.equal(last.operatorStopped,false);
  assert.equal(f.rows().at(-1)?.event,"batch_end");
  runWorkbench(f.store,e);
  assert.equal(starts,2);
  assert.deepEqual(f.rows().slice(-2).map(r=>r.event),["batch_start","batch_end"]);
  assert.ok(existsSync(f.marker));
});

test("rollback never emits job_end, a committed row survives progress I/O failure, broken tail is isolated", t => {
  const f = setup(t), tx = f.store.transaction.bind(f.store);
  let n = 0;
  f.store.transaction = work => tx(() => {
    const result = work();
    if (++n === 2) {
      assert.equal(f.rows().at(-1)?.event,"job_start");
      assert.equal(f.store.records(f.e.config.batchId).length,1);
      throw new Error("rollback");
    }
    return result;
  });
  assert.throws(()=>runWorkbench(f.store,f.e),/rollback/u);
  assert.equal(f.store.records(f.e.config.batchId).length,0);
  assert.deepEqual(f.rows().map(r=>r.event),["batch_start","job_start"]);
  assert.deepEqual(readAttribution(f.root,f.e.config.batchId,f.rows()[0]!.invocationId),{status:"verified",records:[]});
  appendFileSync(f.path,'{"partial"');
  assert.equal(f.rows().length,2);
  runWorkbench(f.store,f.e);
  const lines = text(f.path).trimEnd().split("\n");
  assert.equal(lines[2],'{"partial"');
  assert.equal(JSON.parse(lines[3]!).seq,1);
  assert.equal(JSON.parse(lines.at(-1)!).event,"batch_end");

  const g = setup(t);
  writeFileSync(join(g.root,"progress"),"unwritable");
  const errors = t.mock.method(console,"error",()=>{});
  let started = 0;
  const exec: Execution = { ...g.e,provider:job=>{started++; return g.e.provider(job);} };
  let receipt = "";
  assert.equal(runWorkbench(g.store,exec,undefined,id => { receipt = id; }).batch.status,"complete");
  assert.equal(readAttribution(g.root,g.e.config.batchId,receipt).records.length,2);
  assert.equal(g.store.records(g.e.config.batchId).length,2);
  assert.equal(errors.mock.callCount(),6);
  assert.equal(new Set(errors.mock.calls.map(c=>c.arguments[0])).size,1);
  assert.doesNotMatch(String(errors.mock.calls[0]?.arguments[0]),/unwritable|offline-tiles|sqlite/u);
  unlinkSync(join(g.root,"progress"));
  runWorkbench(g.store,exec);
  assert.equal(started,2);
  assert.deepEqual(g.rows().map(r=>r.jobsDone),[2,2]);
});

test("existing stops precede operator stop and budget restarts count the logical position exactly once", t => {
  const f = setup(t);
  f.e.config.budgetUsd = .005;
  f.e.config.hardCapUsd = 1;
  // 让第一条导师回执耗尽下一次学生调用所需的预留，覆盖可重启的对话中断。
  const initial = runWorkbench(f.store,{...f.e,provider:job=>{
    const replay = f.e.provider(job);
    return req=>({ ...replay(req),usage:{inputTokens:4900,outputTokens:5} });
  }});
  assert.equal(initial.batch.status,"budget_stop");
  const first = f.rows()[2]!;
  assert.equal(first.event,"job_end");
  assert.equal(first.jobsDone,0);
  assert.ok(first.spentUsd! > 0);
  f.stop();
  assert.equal(runWorkbench(f.store,f.e).operatorStopped,false);
  assert.equal(reason(f.rows().at(-1)),"budget_stop");
  unlinkSync(f.marker);
  f.e.config.budgetUsd = 1;
  const resumed = runWorkbench(f.store,{...f.e,topUp:true});
  assert.equal(resumed.batch.status,"complete");
  const restart = f.rows().filter(r=>r.event==="job_start")[1]!;
  assert.equal(restart.logicalRunId,first.runId);
  assert.equal(restart.restartOf,first.runId);
  assert.notEqual(restart.runId,first.runId);
  assert.deepEqual(readAttribution(f.root,f.e.config.batchId,first.invocationId).records,
    [{logicalRunId:first.runId,runId:first.runId}]);
  assert.ok(readAttribution(f.root,f.e.config.batchId,restart.invocationId).records.some(
    r => r.logicalRunId === first.runId && r.restartOf === first.runId && r.runId === restart.runId));
  assert.equal(restart.jobsDone,0);
  assert.equal(f.rows().at(-1)?.jobsDone,2);
  assert.equal(f.rows().at(-1)?.spentUsd,resumed.batch.spentUsd);
  assert.equal(f.store.records(f.e.config.batchId).length,3);

  // 离线评审的预算停止在现有 runner 中属于终态，不能将其误计成对话重启。
  const judge = setup(t);
  judge.e.config.budgetUsd = .005;
  runWorkbench(judge.store,judge.e);
  const review = judge.rows()[2]!;
  assert.equal(review.event,"job_end");
  assert.equal(review.status,"needs_review");
  assert.equal(review.jobsDone,1);
  assert.equal(reason(judge.rows().at(-1)),"budget_stop");

  const g = setup(t);
  g.e.config.prices.inputUsdPerMillion = null;
  g.stop();
  runWorkbench(g.store,g.e);
  assert.equal(reason(g.rows().at(-1)),"unknown_cost");
  assert.equal(g.rows().length,2);
  const h = setup(t);
  const uncertain = runWorkbench(h.store,{...h.e,provider:job=>{
    const provider = h.e.provider(job);
    return req=>({ ...provider(req), usage:{inputTokens:Number.MAX_SAFE_INTEGER,outputTokens:1} });
  }});
  assert.equal(uncertain.batch.status,"unknown_cost");
  assert.equal(h.rows().at(-1)?.spentUsd,null);
  assert.equal(h.rows().at(-1)?.jobsDone,1);
});

test("hybrid mock honors inflight and provider failures without a fabricated success event", t => {
  const f = setup(t);
  f.e.config.kind = "calibration";
  const path = join(f.root,".inflight-" + f.e.config.batchId);
  writeFileSync(path,"unresolved");
  f.stop();
  const exec: Execution = {...f.e, mode:"hybrid_calibration", provider:()=>()=>{ f.stop(); throw new Error("synthetic"); }};
  assert.throws(()=>runWorkbench(f.store,exec),/unreconciled_inflight_job/u);
  assert.equal(text(path),"unresolved");
  assert.equal(existsSync(f.path),false);
  unlinkSync(path);
  unlinkSync(f.marker);
  assert.equal(runWorkbench(f.store,exec).batch.status,"provider_error");
  assert.equal(reason(f.rows().at(-1)),"provider_error");
  assert.equal(f.rows().at(-1)?.jobsDone,1);
  assert.equal(existsSync(path),false);
  assert.throws(()=>runWorkbench(f.store,{...exec,mode:"live_evaluation"}),/workbench.command/u);
  const g = setup(t);
  g.e.config.kind = "calibration";
  const drift: Execution = { ...g.e,mode:"hybrid_calibration",provider:job=>{
    const replay = g.e.provider(job);
    return req=>{
      g.stop();
      const response = replay(req);
      return req.role === "student" ? {...response,returnedModel:"drift"} : response;
    };
  }};
  runWorkbench(g.store,drift);
  assert.equal(reason(g.rows().at(-1)),"model_version_drift");
  runWorkbench(g.store,drift);
  assert.equal(reason(g.rows().at(-1)),"model_version_drift");
  assert.equal(g.rows().filter(r=>r.event==="job_start").length,1);
});

test("CLI is opt-in, rejects locked paths, persists stop, outputs UTF-8 progress and validates the example", t => {
  const fixtureRows = events(join(dir,"premium-progress.v1.example.jsonl"));
  assert.equal(fixtureRows.length,8);
  for (const change of [{seq:0},{jobsDone:3},{at:"yesterday"},{prompt:"forbidden"},{spentUsd:-1}])
    assert.equal(isPremiumProgressEvent({...fixtureRows[0],...change}),false);
  const out = temp(t);
  const cli = (command: string, ...opts: string[]) => spawnSync(process.execPath,["--import","./scripts/test-network-guard.mjs",
    "dist/src/cli/premium.js",command,"--config",join(dir,"config.json"),"--cards",join(dir,"cards"),
    "--tape",join(dir,"tape.json"),"--out",out,...opts],{encoding:"utf8",env:childEnvironment("local")});
  for (const cmd of ["pilot-preflight","judge-calibrate","rejudge","run"]) {
    const r = cli(cmd,"--workbench",...(cmd==="run" ? ["--live"] : []));
    assert.equal(r.status,1);
    assert.match(r.stderr,/workbench.command/u);
  }
  mkdirSync(join(out,"stop"));
  const marker = join(out,"stop","offline-tiles");
  writeFileSync(marker,"");
  const r = cli("calibrate","--workbench");
  assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(r.stdout).stopReason,"operator_stop");
  const path = join(out,"progress","offline-tiles.jsonl");
  assert.equal(events(path).length,2);
  assert.ok(existsSync(marker));
  assert.equal(cli("calibrate","--workbench").status,0);
  assert.equal(events(path).length,4);
  unlinkSync(marker);
  const resumed = cli("calibrate","--workbench");
  assert.equal(resumed.status,0,resumed.stderr);
  assert.equal(JSON.parse(resumed.stdout).status,"complete");
  assert.equal(JSON.parse(resumed.stdout).stopReason,null);
  assert.equal(events(path).length,10);
  const original = text(path);
  assert.ok(original.endsWith("\n"));
  const legacy = cli("calibrate");
  assert.equal(legacy.status,0,legacy.stderr);
  assert.ok(!("stopReason" in JSON.parse(legacy.stdout)));
  assert.equal(text(path),original);
  assert.ok(!("stopReason" in JSON.parse(text(join(out,"batches","offline-tiles.json")))));
});
