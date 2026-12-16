import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { hash } from "../src/premium/cards.js";
import { childEnvironment } from "../src/premium/child-environment.js";
import { runWorkbench } from "../src/premium/batch.js";
import { Store } from "../src/premium/store.js";
import { confirmedReplay, isPremiumPlan, powershell } from "../src/premium/planning.js";
import { dir, temp } from "./premium-fixture.js";

const cli = "dist/src/cli/premium.js";
const read = (path: string) => readFileSync(path, "utf8");
const json = (path: string) => JSON.parse(read(path));
const save = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2));
function files(root: string) {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).sort().map(name => {
    const path = join(root, name), s = statSync(path);
    return s.isFile() ? [name, s.mtimeMs, readFileSync(path)] : [name];
  });
}
function setup(t: TestContext) {
  const home = temp(t), root = join(home, "out"), output = join(home, "plan.json");
  const config = join(home, "config.json"), tape = join(home, "tape.json"), cards = join(home, "cards");
  cpSync(dir, home, { recursive: true });
  const args = ["--config", config, "--cards", cards, "--out", root, "--tape", tape];
  function invoke(params: string[], code: number) {
    const r = spawnSync(process.execPath, ["--import", "./scripts/test-network-guard.mjs", cli, ...params],
      { encoding: "utf8", env: childEnvironment("local") });
    assert.equal(r.status, code, r.stderr + r.stdout);
    return r;
  }
  function plan(target = "run", extra: string[] = [], code = 0) {
    const r = invoke(["plan", "--target", target, ...args, ...extra, "--output", output], code);
    assert.ok(r.stdout, r.stderr);
    const p: unknown = json(output);
    assert.ok(isPremiumPlan(p));
    assert.deepEqual(JSON.parse(r.stdout).blockers, p.blockers);
    return p;
  }
  const ids = () => {
    const db = new DatabaseSync(join(root, ".premium.sqlite"), { readOnly: true });
    try { return db.prepare("SELECT id FROM originals ORDER BY rowid").all().map(row => row.id); }
    finally { db.close(); }
  };
  return { root, output, config, tape, cards, args, invoke, plan, ids, home };
}

test("run and calibrate share ordered IDs, alternates, normalized config, immutable snapshots and terminal skips", t => {
  for (const target of ["run","calibrate"]) {
    const f = setup(t), c = json(f.config), tracks = json(f.tape);
    const lock = json(join(f.cards,"cards.lock.json"));
    const original = lock.cards[0].id, second = "second";
    cpSync(join(f.cards,original), join(f.cards,second), { recursive: true });
    const raw = join(f.cards,second,"card.json");
    save(raw, { ...json(raw), id: second });
    const contents = [read(raw), ...["zh-CN","en"].map(l => read(join(f.cards,second,"student." + l + ".md"))),
      ...["zh-CN","en"].map(l => read(join(f.cards,"rules." + l + ".md")))];
    lock.cards.push({ ...lock.cards[0], id: second, contentHash: hash(JSON.stringify(contents)) });
    save(join(f.cards,"cards.lock.json"), lock);
    c.tutors.push({ ...c.tutors[0], id: "other", requestedModel: "other", developer: c.judges[0].developer });
    c.repeats = 2;
    c.tutors[0].prompt = { id: "custom", version: "1", text: { en: "private fixture", "zh-CN": "private fixture" } };
    for (const card of [original, second]) for (const lang of c.languages) {
      const base = tracks[[original,lang,"tiles"].join("/")];
      tracks[[card,lang,"tiles"].join("/")] = base;
      tracks[[card,lang,"other"].join("/")] = { ...base, other: base.tiles, alternate1: base.j1 };
    }
    save(f.config, c); save(f.tape, tracks);
    const p = f.plan(target), bytes = read(f.output);
    assert.equal(p.counts.new, 16);
    assert.equal(p.panels[1]?.judgeIds.at(-1), target === "run" ? "alternate1" : undefined);
    assert.doesNotMatch(bytes, /private fixture|What repeats|Mark each pair/u);
    writeFileSync(f.config, read(f.config).replace(/\n/g,"\r\n"));
    f.plan(target);
    assert.equal(read(f.output), bytes);
    assert.equal(existsSync(f.root), false);
    f.invoke(p.command.argv.slice(2), 0);
    assert.deepEqual(f.ids(), p.jobs.map(j => j.runId));
    const before = files(f.root);
    const resumed = f.plan(target), after = read(f.output);
    assert.equal(resumed.counts.complete, 16);
    assert.equal(resumed.budget.withinBudget, true);
    assert.equal(resumed.costEnvelopeUsd.total, 0);
    f.plan(target);
    assert.equal(read(f.output), after);
    assert.deepEqual(files(f.root), before);
    c.tutors[0].prompt.text.en = "changed";
    save(f.config,c);
    assert.equal(f.plan(target,[],1).blockers[0]?.code, "version_drift");
    assert.match(f.invoke([target,...f.args],1).stderr,/version drift/u);
  }
});

test("A-01: validate totals and per-role costs against transport attempts, including unknown money", t => {
  const f = setup(t), c = json(f.config);
  c.maxOfflineAttempts = 3;
  save(f.config,c);
  const p = f.plan(), cost = p.costEnvelopeUsd;
  assert.equal(cost.total,37.269504);
  const withCost = (changes: Partial<typeof cost>) =>
    isPremiumPlan({ ...p, costEnvelopeUsd: { ...cost, ...changes } });
  assert.equal(withCost({ total: 0 }),false);
  assert.equal(withCost({ total: 0, byRole: { tutor: 0, student: 0, judge: 0 } }),false);
  const { tutor, student, judge } = cost.byRole;
  assert.equal(withCost({ byRole: { tutor: student, student: tutor, judge } }),false);
  assert.equal(withCost({ byRole: { tutor: null, student, judge }, total: null, status: "unknown" }),false);

  const missing = structuredClone(p);
  for (const row of missing.callUpperBound) if (row.role === "student") row.reservationUsdPerAttempt = null;
  assert.equal(isPremiumPlan(missing),false);
  missing.costEnvelopeUsd = { ...cost, status: "unknown", total: null, byRole: { tutor, student: null, judge } };
  assert.ok(isPremiumPlan(missing));
  missing.costEnvelopeUsd.byRole.student = 0;
  assert.equal(isPremiumPlan(missing),false);
});

test("plan treats uncertain locks, inflight and malformed inputs conservatively and never overwrites materials", t => {
  const f = setup(t);
  assert.ok(isPremiumPlan(json(join(dir,"premium-plan.v1.example.json"))));
  const p = f.plan();
  assert.equal(isPremiumPlan({ ...p, jobs: [p.jobs[0],p.jobs[0]] }),false);
  assert.equal(isPremiumPlan({ ...p, counts: { ...p.counts, complete: 1 } }),false);
  assert.equal(isPremiumPlan({ ...p, budget: { ...p.budget, withinBudget: true } }),false);
  assert.equal(p.costEnvelopeUsd.status,"estimated");
  assert.equal(p.budget.withinBudget,null);
  for (const extra of [["--live"],["--top-up"],["--recover","run-id"],["--p1-ft"]])
    assert.equal(f.plan("run",extra,1).blockers[0]?.code,"plan.unsupported_operation");
  const original = read(f.config);
  f.invoke(["plan","--target","run",...f.args,"--output",f.config],1);
  assert.equal(read(f.config),original);
  f.invoke(["plan","--target","run",...f.args,"--output",join(f.root,".premium.sqlite")],1);
  assert.equal(existsSync(f.root),false);
  f.invoke(["run",...f.args],0);
  const db = new DatabaseSync(join(f.root,".premium.sqlite"));
  try {
    db.exec("BEGIN EXCLUSIVE");
    const locked = f.plan();
    assert.equal(locked.ledger.spentUsd,null);
    assert.equal(locked.counts.unknown,2);
    assert.ok(locked.callUpperBound.every(r => r.calls === null));
    assert.equal(locked.costEnvelopeUsd.total,null);
    db.exec("ROLLBACK");
  } finally { db.close(); }
  const marker = join(f.root,".inflight-" + p.batchId);
  writeFileSync(marker,"unconfirmed");
  const before = files(f.root);
  const guarded = f.plan("run",[],1);
  assert.equal(guarded.counts.unknown,2);
  assert.equal(guarded.blockers[0]?.code,"calibration.unreconciled_inflight_job");
  assert.deepEqual(files(f.root),before);
  writeFileSync(marker,p.jobs[0]!.runId);
  assert.equal(f.plan().counts.complete,2);
  assert.ok(existsSync(marker));
  writeFileSync(f.config,'{"private text');
  const failed = f.plan("run",[],1);
  assert.equal(failed.batchId,null);
  assert.equal(failed.command.powershell,null);
  assert.equal(failed.blockers[0]?.code,"invalid_json");
  assert.doesNotMatch(read(f.output),/private text/u);
});

test("prices, worst rewrite path, blocked budget restart chain and terminal errors", t => {
  const f = setup(t), c = json(f.config);
  c.maxOfflineAttempts = 4;
  c.languages = ["en"];
  c.budgetUsd = 100;
  const tracks = json(f.tape), frames = tracks["synthetic-tiles/en/tiles"];
  const retries = (frame: unknown) => ["mock_not_dispatched","mock_not_dispatched","mock_not_dispatched",frame];
  frames.learner = Array.from({length:9}, () => retries({ ...frames.learner[0],text:"bad" })).flat();
  frames.tiles = Array.from({length:3}, () => retries(frames.tiles[0])).flat();
  save(f.tape,tracks); save(f.config,c);
  const p = f.plan();
  assert.deepEqual(p.callUpperBound.map(row => row.calls),[45,180,126,504,2,8,2,8,2,8]);
  assert.equal(p.costEnvelopeUsd.total,24.846336);
  assert.equal(p.budget.withinBudget,null);
  f.invoke(["run",...f.args],0);
  const r = json(join(f.root,"records",p.jobs[0]!.runId + ".json"));
  assert.equal(r.calls.length,48);
  assert.equal(r.status,"student_invalid");
  assert.equal(f.plan().counts.complete,1);
  const g = setup(t);
  const cfg = json(g.config);
  cfg.budgetUsd = 0.000001;
  save(g.config,cfg);
  g.invoke(["run",...g.args],0);
  const stopped = g.plan("run",[],1);
  assert.equal(stopped.counts.restart,1);
  assert.equal(stopped.jobs[0]?.effectiveRunId,null);
  assert.equal(stopped.budget.withinBudget,false);
  const db = new DatabaseSync(join(g.root,".premium.sqlite"));
  try {
    const first = stopped.jobs[0]!.runId;
    const second = "run-" + hash(first + "/budget-restart").slice(7);
    const row = json(join(g.root,"records",first + ".json"));
    db.prepare("INSERT INTO originals VALUES(?,?,?)").run(second,cfg.batchId,JSON.stringify({ ...row,runId:second,restartOf:first }));
    db.exec("UPDATE batches SET body=json_set(body,'$.status','running')");
    const next = g.plan().jobs[0]!;
    assert.equal(next.restartOf,second);
    g.invoke(["run",...g.args],0);
    assert.equal(g.ids()[2],next.effectiveRunId);
  } finally { db.close(); }
  const h = setup(t);
  const bad = json(h.config);
  bad.prices.inputUsdPerMillion = null;
  save(h.config,bad);
  const unknown = h.plan("run",[],1);
  assert.equal(unknown.costEnvelopeUsd.total,null);
  assert.equal(unknown.budget.withinBudget,null);
  bad.prices.models = [];
  save(h.config,bad);
  assert.equal(h.plan("run",[],1).blockers[0]?.code,"prices.missing_model");
  assert.match(h.invoke(["run",...h.args],1).stderr,/prices.missing_model/u);
  const i = setup(t);
  save(i.tape,{"synthetic-tiles/en/tiles":{},"synthetic-tiles/zh-CN/tiles":{}});
  i.invoke(["run",...i.args],0);
  assert.equal(i.plan().counts.complete,2);
});

test("PowerShell 5.1 native argv keeps quotes, Chinese, spaces and trailing separators", t => {
  assert.equal(powershell(["node",'a"b']),null);
  if (process.platform !== "win32") return;
  const file = join(temp(t),"result.json");
  const args = ["C:\\中文 path\\", "O'Brien", "tail\\","a $b; &"];
  const cmd = powershell(["node","-e","require('fs').writeFileSync(process.argv[1],JSON.stringify(process.argv.slice(2)))",file,...args]);
  const ps = spawnSync("powershell.exe",["-NoProfile","-EncodedCommand",Buffer.from(
    "$PSVersionTable.PSVersion.ToString()\n" + cmd,"utf16le").toString("base64")],{ encoding:"utf8" });
  assert.equal(ps.status,0,ps.stderr);
  assert.match(ps.stdout,/^5\.1\./u);
  t.diagnostic(ps.stdout.trim());
  assert.deepEqual(json(file),args);
});

test("pinned diagnostic probe IDs, shared spend and hybrid static checks without dispatch", t => {
  const f = setup(t), c = json(f.config), local = <T>(value: T) => ({ en: value, "zh-CN": value });
  const lockFile = join(f.cards,"cards.lock.json"), lock = json(lockFile);
  const card = lock.cards[0], file = join(f.cards,card.id,"card.json");
  save(file,{ ...json(file),leaveNotBefore:2 });
  card.contentHash = hash(JSON.stringify([read(file), ...["zh-CN","en"].map(l => read(join(f.cards,card.id,"student." + l + ".md"))),
    ...["zh-CN","en"].map(l => read(join(f.cards,"rules." + l + ".md")))]));
  const protocol = { schemaVersion:1, id:"fixture",version:"1",rulesVersion:lock.rulesVersion,
    studentRequest:{ responseFormat:{type:"json_object"},thinking:{type:"disabled"},temperature:0.7,maxOutputTokens:512 },
    instruction:local("Only JSON {events}"),instructionEvents:"events",
    turnNote:{separator:"\n",default:local("{k}"),fixedTestInjected:local("{k}")}, rewrite:{joiner:"\n",codes:{}},
    injection:{appliesWhen:"conditional",separator:"\n",position:"append",runnerEvent:"card",dropModelReportedRunnerEvent:true,lengthCheck:"final"},
    history:{assistantContent:"canonical",userContent:"note",opening:"fixed"} };
  save(join(f.cards,"protocol.json"),protocol);
  lock.schemaVersion = 2;
  lock.protocol = { id:protocol.id,version:"1",file:"protocol.json",hash:hash(read(join(f.cards,"protocol.json"))) };
  save(lockFile,lock);
  const prefix = [{ role:"student",text:"Opening.",fixed:true,state:{stage:1,events:[],end:false} },
    { role:"tutor",turn:1,text:"Tiles?",source:"tiles#1" }];
  const probes = join(f.home,"probes.json"), expectations = join(f.home,"expectations.json");
  save(probes,{schemaVersion:1,probeSetVersion:"1",protocolVersion:"1",rulesVersion:lock.rulesVersion,
    probes:["key","rest"].map(gate => ({ probeId:gate,gate,purpose:"fixture",targetStudentMessage:2,
      prefix:local(prefix),prefixHash:local(hash(JSON.stringify(prefix))) }))});
  const tracks = json(f.tape);
  for (const lang of c.languages) tracks[[card.id,lang,"key"].join("/")] = { learner:[{
    text:JSON.stringify({message:"Thanks.",stage:1,events:["thanked_after_answer"],end:true}),
    finishReason:"stop",latencyMs:0,usage:{inputTokens:10,outputTokens:5} }] };
  save(f.tape,tracks);
  save(expectations,{schemaVersion:3,card:{...card,leaveNotBefore:2},rulesVersion:lock.rulesVersion,
    protocol:{file:"protocol.json",version:"1",hash:lock.protocol.hash},tape:{file:"tape.json",hash:hash(read(f.tape))},
    probes:{file:"probes.json",hash:hash(read(probes)),probeSetVersion:"1",gates:{key:["key"],rest:["rest"]}},
    languages:c.languages,repeats:5,plannedGroups:["tiles"],optionalGroups:[]});
  const tutor = {...c.tutors[0],provider:"scripted"};
  Object.assign(c,{repeats:5,tutors:[],judges:[],alternates:[],hardCapUsd:1,
    studentInference:{thinking:"disabled",reasoningEffort:"none",maxOutputTokens:512}});
  save(f.config,c);
  const base = ["--expectations",expectations,"--diagnostic-budget-id","group"];
  const extra = [...base,"--phase","DIAGNOSTIC","--probes",probes,"--probe-id","key"];
  const p = f.plan("calibrate",extra);
  assert.deepEqual(p.callUpperBound.map(b=>[b.role,b.calls]),[["student",90],["student",90]]);
  f.invoke(p.command.argv.slice(2),0);
  assert.deepEqual(f.ids(),p.jobs.map(j=>j.runId));
  const done = f.plan("calibrate",extra);
  assert.equal(done.counts.complete,10);
  assert.ok(done.ledger.spentUsd! > 0);
  save(f.config,{...c,batchId:"next",tutors:[tutor]});
  const next = f.plan("calibrate",[...base,"--phase","DIAGNOSTIC-RUNS"]);
  assert.equal(next.budget.sharedSpentUsd,done.ledger.spentUsd);
  assert.equal(next.budget.spentUsd,0);
  c.student.provider = "deepseek";
  c.prices.models = [{model:c.student.id,inputUsdPerMillion:1,cacheWriteUsdPerMillion:3,outputUsdPerMillion:2,
    date:"2026-01-01",source:"https://example.com"}];
  save(f.config,c);
  f.args[f.args.indexOf(f.root)] = join(f.home,"hybrid");
  const checker = join(f.home,"checker.py");
  writeFileSync(checker,"raise Exception('must not run')");
  const guard = join(f.home,"guard.mjs");
  writeFileSync(guard, [
    "import { registerHooks } from 'node:module';",
    "process.env = new Proxy(process.env, { get(o,k) { if (String(k).endsWith('_API_KEY')) process.exit(99); return o[k]; } });",
    "registerHooks({ load(url,ctx,next) { const r=next(url,ctx);",
    "if (!/premium\\/(calibration|replay|check-calibration)\\.js$/.test(url)) return r;",
    "return {...r,source:String(r.source).replace(/export function (hybridProvider|replayProvider|validateCalibration|finalCalibration)\\([^)]*\\) \\{/g,'$&process.exit(98);')}; } });",
  ].join("\n"));
  // A-02：校验器默认使用 expectations 所在目录，不能在其中新建或替换计划。
  const nested = join(f.home,"nested"), outside = join(temp(t),"plan.json");
  mkdirSync(nested);
  const hybridArgs = ["plan","--target","calibrate",...f.args,...extra,"--live-student","--checker",checker];
  const before = files(f.home);
  for (const path of [f.output,join(nested,"new.json")]) {
    const rejected = f.invoke([...hybridArgs,"--output",path],1);
    assert.match(rejected.stderr,/plan.output/u);
  }
  assert.deepEqual(files(f.home),before);
  const explicit = [...hybridArgs,"--calibration",nested];
  assert.match(f.invoke([...explicit,"--output",join(nested,"new.json")],1).stderr,/plan.output/u);
  f.invoke([...explicit,"--output",f.output],0);
  const guarded = spawnSync(process.execPath,["--import","./scripts/test-network-guard.mjs","--import",pathToFileURL(guard).href,cli,
    ...hybridArgs,"--output",outside],
    {env:{ ...childEnvironment("local"), TUTORBENCH_WORKBENCH_PLAN:"1" },encoding:"utf8"});
  assert.equal(guarded.status,0,guarded.stderr + guarded.stdout);
  assert.equal(JSON.parse(guarded.stdout).confirmation, null);
  const hybrid = json(outside);
  assert.ok(isPremiumPlan(hybrid));
  assert.equal(hybrid.command.powershell,null);
  assert.equal(hybrid.command.executionRequiresAuthorization,true);
  assert.ok(hybrid.unchecked.some(i=>i.code==="external_checker"));
  assert.equal(hybrid.callUpperBound[1]?.calls,360);
  assert.equal(hybrid.callUpperBound[1]?.reservationUsdPerAttempt,0.198304);
  assert.equal(existsSync(join(f.home,"hybrid")),false);
});

test("helper rejects a commit between re-planning and the first write transaction", t => {
  const f = setup(t);
  const r = spawnSync(process.execPath, ["--import", "./scripts/test-network-guard.mjs", cli,
    "plan", "--target", "run", ...f.args, "--output", f.output],
    { encoding: "utf8", env: { ...childEnvironment("local"), TUTORBENCH_WORKBENCH_PLAN: "1" } });
  assert.equal(r.status, 0, r.stderr);
  const { confirmation } = JSON.parse(r.stdout);
  assert.match(confirmation, /^sha256:[a-f0-9]{64}$/u);
  assert.ok(!read(f.output).includes(confirmation));
  const prepared = confirmedReplay("run", f.args, confirmation);
  const store = new Store(f.root);
  try {
    store.transaction(() => store.bind("other", "concurrent"));
    assert.throws(() => runWorkbench(store, { ...prepared.execution, provider: () => assert.fail("dispatch") },
      prepared.checkLedger), /workbench.plan_changed/u);
    assert.deepEqual(store.batches(), []);
    assert.equal(existsSync(join(f.root, "progress")), false);
  } finally { store.close(); }
});
