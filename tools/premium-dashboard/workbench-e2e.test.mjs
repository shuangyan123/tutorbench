// End to end with this checkout's own Core (dist/, from `npm run build`): the helper writes an edited config, Core
// plans it, an offline replay runs under the network guard, the operator's stop marker stops it between jobs, the
// marker is withdrawn and the same command resumes it to the end. On Windows the stop, the withdrawal and the resume
// are the page's own PowerShell lines, run in Windows PowerShell 5.1, so the quoting a person copies is the quoting
// tested. Materials are synthetic (examples/premium) and sit in a folder whose name has a space and CJK characters.
/* global URL, setTimeout */
import "./tutor-eval.test.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { Agent, request } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

await import("./workbench.js");
const W = globalThis.ObservatoryWorkbench;
const { createWorkbench, childEnv, serve } = await import("./workbench-server.mjs");
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const isWindows = process.platform === "win32";
const sleep = ms => new Promise(done => setTimeout(done, ms));

// Windows PowerShell 5.1 with one line, as a person pastes it; the exit code of the last native command comes back.
function powershell(line, env) {
  const exe = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const r = spawnSync(exe, ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", line + "; exit $LASTEXITCODE"],
    { cwd: repo, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(r.status, 0, line + "\n" + r.stdout + "\n" + r.stderr);
  return r;
}

test("plan, run, stop between jobs, withdraw, resume and plan again, through the helper and Core" + (isWindows ? " (PowerShell 5.1 lines)" : ""), async t => {
  assert.ok(existsSync(join(repo, "dist/src/premium/progress.js")), "run npm run build first");
  const rel = "runs/workbench-e2e " + process.pid + " 工作台";
  const dir = join(repo, rel);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const batchId = "workbench-e2e-" + process.pid;
  const config = JSON.parse(readFileSync(join(repo, "examples/premium/config.json"), "utf8"));
  Object.assign(config, { batchId: batchId + "-base", purpose: "Observatory workbench end-to-end test (synthetic)", repeats: 2, budgetUsd: 2, reserveUsd: 0.05 });
  config.tutors.push({ ...config.tutors[0], id: "tiles-b", requestedModel: "tiles-b", pinnedVersion: "tiles-b-v1", label: "Synthetic tutor B" });
  const tape = JSON.parse(readFileSync(join(repo, "examples/premium/tape.json"), "utf8"));
  for (const lang of ["en", "zh-CN"]) {
    const { tiles, ...rest } = tape["synthetic-tiles/" + lang + "/tiles"];
    tape["synthetic-tiles/" + lang + "/tiles-b"] = { "tiles-b": tiles, ...rest };
  }
  writeFileSync(join(dir, "config.json"), JSON.stringify(config, null, 2) + "\n");
  writeFileSync(join(dir, "tape.json"), JSON.stringify(tape, null, 2) + "\n");

  const wb = createWorkbench({ root: repo, versionFetch: async () => { throw new Error("offline"); } });
  const url = await wb.listen();
  t.after(() => wb.close());
  const port = Number(new URL(url).port);
  // A fresh connection per call (agent: false). On Windows the PowerShell steps run through spawnSync, which holds this
  // process (and the helper inside it) for longer than the server's 5 s keep-alive; a pooled socket reused right after
  // that was reset (ECONNRESET), seen on a real Windows PC though not on the CI runner.
  const { call, ok } = helperRequests(wb, port);

  // The page's own steps: read the config, change two variables, write it, plan it.
  const hello = await ok("GET", "/api/hello");
  assert.deepEqual([hello.cli, hello.plan, hello.progress], [true, true, true]);
  // This checkout's version as the page shows it: package.json, and the commit git would print for HEAD.
  assert.equal(hello.version, JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version);
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" });
  if (head.status === 0) assert.equal(hello.commit, head.stdout.trim());
  const base = await ok("POST", "/api/read-config", { path: rel + "/config.json" });
  assert.ok(base.config, "Core's example reads as a premium config");
  const edited = W.editConfig(base.value, { batchId, repeats: 40 });
  assert.deepEqual(edited.changed.sort(), ["batchId", "repeats"]);
  const saved = await ok("POST", "/api/write-config", { config: edited.config });
  t.after(() => rmSync(join(repo, saved.path), { force: true }));
  const out = rel + "/out";
  const options = [["config", saved.path], ["cards", "examples/premium/cards"], ["tape", rel + "/tape.json"], ["out", out]];
  const invalid = rel + "/bad-config.json";
  writeFileSync(join(repo, invalid), JSON.stringify({ ...config, apiKey: "synthetic-sensitive" }));
  const inventory = await ok("POST", "/api/materials", { configs: [saved.path, invalid], cards: ["examples/premium/cards", rel] });
  assert.equal(inventory.qualification, "unassessed");
  assert.equal(inventory.compatibility, "plan_required");
  assert.deepEqual(inventory.configs[0].config.tutors, W.readConfig(edited.config).tutors);
  assert.deepEqual(inventory.configs[1], { path: invalid, valid: false });
  assert.deepEqual(inventory.cards[1], { path: rel, valid: false });
  assert.equal(JSON.stringify(inventory).includes("synthetic-sensitive"), false);
  assert.equal((await call("POST", "/api/read-config", { path: invalid })).status, 400);
  assert.equal((await call("POST", "/api/materials", { cards: ["../cards"] })).status, 400);
  const busy = join(dir, "busy");
  mkdirSync(busy);
  writeFileSync(join(busy, ".premium.sqlite-journal"), "");
  const unavailable = await ok("POST", "/api/plan", { target: "run", options: [...options.slice(0, -1), ["out", rel + "/busy"]] });
  assert.equal(unavailable.plan.ledger.status, "unavailable");
  assert.equal(unavailable.coreVerified, true);
  assert.equal(unavailable.canRun, false);
  assert.equal((await call("POST", "/api/run", { planId: unavailable.planId })).status, 409);
  const planned = await ok("POST", "/api/plan", { target: "run", options });
  assert.equal(planned.canRun, true);
  assert.equal(inventory.configs[0].configSha256, planned.plan.configSha256);
  assert.deepEqual(inventory.cards[0].cards, planned.plan.cards.map(c => ({ ...c, rulesVersion: "1.0.0" })));
  assert.equal(planned.coreVerified, true, planned.stderr);
  const plan = W.readPlan(planned.plan).plan;
  assert.ok(plan, JSON.stringify(planned.readError));
  assert.equal(plan.jobs.length, 160);
  assert.equal(plan.counts.new, 160);
  const cmd = W.runCommand(plan);
  assert.equal(cmd.runnable, true);
  assert.ok(cmd.powershell.includes("'" + out + "'"), "the run line names the output folder as written");

  // Start, and stop once a few jobs are done: by the helper elsewhere, by the PowerShell line on Windows.
  const reader = W.progressReader(batchId);
  let next = 0;
  const q = "out=" + encodeURIComponent(out) + "&batch=" + encodeURIComponent(batchId);
  const pull = async () => { const pr = await ok("GET", "/api/progress?" + q + "&from=" + next); if (pr.text) { reader.feed(pr.text); next = pr.next; } return reader.state(); };
  const started = await ok("POST", "/api/run", { planId: planned.planId });
  assert.equal(started.state, "running");
  assert.equal(started.invocationId, null);
  assert.deepEqual(started.attribution, { status: "unknown", records: [] });
  assert.ok(started.argv.includes("--workbench"));
  const during = await ok("GET", "/api/version");
  assert.equal(during.runCommit, plan.generatedBy.gitCommit);
  assert.equal(during.currentCommit, plan.generatedBy.gitCommit);
  assert.equal(during.latestCommit, null);
  const t0 = Date.now();
  while (!((await pull()).latest?.jobsDone >= 5) && Date.now() - t0 < 60000) await sleep(20);
  const marks = W.stopCommands(out, batchId);
  if (isWindows) powershell(marks.create, process.env);
  else await ok("POST", "/api/stop", { out, batch: batchId });
  assert.equal((await ok("GET", "/api/stop?" + q)).exists, true);
  let run = await ok("GET", "/api/run");
  while (run.state === "running" && Date.now() - t0 < 120000) { await sleep(50); run = await ok("GET", "/api/run"); }
  assert.equal(run.exitCode, 0, run.stderr);
  assert.equal((await ok("GET", "/api/version")).runCommit, null);
  let s = await pull();
  assert.equal(s.phase, "stopped");
  assert.equal(s.stopReason, "operator_stop");
  const stoppedAt = s.latest.jobsDone;
  assert.equal(run.invocationId, s.latest.invocationId);
  assert.equal(run.attribution.status, "verified");
  assert.deepEqual(run.attribution.records.map(r => r.runId),
    s.invocations[0].events.filter(e => e.event === "job_end").map(e => e.runId).sort());
  assert.ok(stoppedAt >= 5 && stoppedAt < 160, "stopped between jobs, part way: " + stoppedAt);

  // Resume the same command with fresh confirmation of the changed ledger.
  assert.equal((await call("POST", "/api/run", { planId: planned.planId })).status, 404);
  if (isWindows) powershell(marks.remove, process.env);
  else await ok("POST", "/api/unstop", { out, batch: batchId });
  assert.equal((await ok("GET", "/api/stop?" + q)).exists, false);
  if (isWindows) {
    // The run line exactly as the page shows it, in PowerShell 5.1, with the same allow-listed environment and guard.
    powershell(cmd.powershell, { ...childEnv(), NODE_OPTIONS: "--import=" + pathToFileURL(join(repo, "scripts/test-network-guard.mjs")).href });
  } else {
    const resume = await ok("POST", "/api/plan", { target: "run", options });
    assert.equal(resume.plan.counts.complete, stoppedAt);
    assert.equal((await ok("POST", "/api/run", { planId: resume.planId })).state, "running");
    run = await ok("GET", "/api/run");
    while (run.state === "running" && Date.now() - t0 < 180000) { await sleep(50); run = await ok("GET", "/api/run"); }
    assert.equal(run.exitCode, 0, run.stderr);
  }
  s = await pull();
  assert.equal(s.phase, "complete");
  assert.equal(s.invocations.length, 2);
  const current = await ok("GET", "/api/run");
  assert.equal(current.invocationId, s.invocations[isWindows ? 0 : 1].id);
  assert.equal(current.attribution.records.length, isWindows ? stoppedAt : 160 - stoppedAt);
  assert.deepEqual(current.attribution, run.attribution);
  t.diagnostic(JSON.stringify({ stoppedAt, helper: current.invocationId, latest: s.latest.invocationId,
    attributed: current.attribution.records.length, total: s.latest.jobsDone }));
  assert.deepEqual(s.issues, []);
  assert.ok(s.invocations.every(i => i.issues.length === 0));
  assert.equal(s.latest.jobsDone, 160);
  assert.equal(s.invocations[1].start.jobsDone, stoppedAt, "the resume starts where the stop left off");

  // The file read whole agrees with what was read in pieces; a fresh plan finds every position complete.
  const whole = await ok("GET", "/api/progress?" + q + "&from=0");
  assert.equal(W.readProgress(whole.text, batchId).latest.seq, s.latest.seq);
  const again = await ok("POST", "/api/plan", { target: "run", options });
  assert.equal(again.coreVerified, true);
  assert.equal(again.plan.status, "ready");
  assert.equal(again.plan.counts.complete, 160);
  assert.equal(again.plan.budget.withinBudget, true);
  assert.equal(again.preflight.checks.budget, "pass");
  // Nothing is left to call, and the amounts are still the price table's for a replay: the page keeps its replay note.
  assert.equal(again.plan.callUpperBound.length, 0);
  assert.equal(W.budgetLine(again.plan).simulated, true);
});

// Ctrl+C. What `npm run observatory` starts must leave nothing behind: no scratch folder, no open port, exit code 0,
// even with a browser's keep-alive connection still open and an idle socket that never sent a request.
const helperCli = join(repo, "tools/premium-dashboard/workbench-server.mjs");
const readyUrl = text => (/Observatory workbench: (http:\/\/127\.0\.0\.1:\d+\/)/u.exec(text) || [])[1];
const scratchIn = dir => readdirSync(dir).filter(n => n.startsWith("tutorbench-observatory-"));
const portClosed = port => new Promise(done => { const c = connect(port, "127.0.0.1"); c.on("connect", () => { c.destroy(); done(false); }); c.on("error", () => done(true)); });
// A page load the way a browser makes it: the page over a kept-alive connection, then one API call with the page's
// token, the socket left open afterwards; plus a socket that connects and says nothing.
async function holdConnections(url) {
  const agent = new Agent({ keepAlive: true });
  const get = (path, headers = {}) => new Promise((done, fail) => {
    request(new URL(path, url), { agent, headers }, res => { let b = ""; res.setEncoding("utf8"); res.on("data", d => { b += d; }); res.on("end", () => done({ status: res.statusCode, b })); })
      .on("error", fail).end();
  });
  const page = await get("/");
  const token = (/name="observatory-workbench" content="([0-9a-f]+)"/u.exec(page.b) || [])[1];
  assert.ok(token, "the helper puts its token in the page");
  assert.equal((await get("/api/hello", { "x-observatory-token": token })).status, 200);
  const idle = connect(Number(new URL(url).port), "127.0.0.1");
  await new Promise(done => idle.on("connect", done));
  idle.on("error", () => {});
  return () => { agent.destroy(); idle.destroy(); };
}

test("Ctrl+C on the helper (SIGINT): it stops, removes its scratch folder, frees the port and exits 0", { skip: isWindows && "Windows cannot send a console Ctrl+C to a child process; pressed by hand, and the same stop runs in the next test" }, async t => {
  const tmp = mkdtempSync(join(tmpdir(), "obs-sigint-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const p = spawn(process.execPath, [helperCli, "--root", repo], { env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  p.stdout.setEncoding("utf8").on("data", d => { out += d; });
  p.stderr.setEncoding("utf8").on("data", d => { out += d; });
  const exited = new Promise(done => p.on("exit", (code, signal) => done({ code, signal })));
  const t0 = Date.now();
  while (!readyUrl(out) && Date.now() - t0 < 15000) await sleep(25);
  const url = readyUrl(out);
  assert.ok(url, "the helper printed its address\n" + out);
  assert.equal(scratchIn(tmp).length, 1, "one scratch folder while it runs");
  const release = await holdConnections(url);
  t.after(release);
  p.kill("SIGINT");
  const r = await Promise.race([exited, sleep(8000).then(() => null)]);
  if (!r) p.kill("SIGKILL");
  assert.ok(r, "the helper exited within 8 s of Ctrl+C\n" + out);
  assert.deepEqual(r, { code: 0, signal: null }, out);
  assert.match(out, /Observatory workbench stopped\./u);
  assert.deepEqual(scratchIn(tmp), [], "the scratch folder is gone");
  assert.equal(await portClosed(Number(new URL(url).port)), true, "the port is free");
});

test("the helper's stop (what Ctrl+C calls): scratch folder removed, open connections closed, port freed, twice is once", async t => {
  const lines = [];
  const { url, wb, stop } = await serve(["--root", repo], l => lines.push(l));
  assert.ok(existsSync(wb.scratch));
  const release = await holdConnections(url);
  t.after(release);
  const [a, b] = await Promise.all([stop(), stop()]);
  assert.deepEqual(a, { interrupted: null, scratchRemoved: true });
  assert.deepEqual(b, a);
  assert.equal(existsSync(wb.scratch), false);
  assert.equal(await portClosed(Number(new URL(url).port)), true);
  assert.ok(lines.includes("Observatory workbench stopped."), lines.join("\n"));
});

function helperRequests(wb, port) {
  const call = (method, path, body) => new Promise((done, fail) => {
    const headers = { "x-observatory-token": wb.token, host: "127.0.0.1:" + port, origin: "http://127.0.0.1:" + port, "content-type": "application/json" };
    const r = request({ host: "127.0.0.1", port, path, method, headers, agent: false }, res => {
      let text = ""; res.setEncoding("utf8"); res.on("data", d => { text += d; });
      res.on("end", () => { try { done({ status: res.statusCode, v: JSON.parse(text) }); } catch (e) { fail(e); } });
    });
    r.on("error", fail);
    if (body !== undefined) r.write(JSON.stringify(body));
    r.end();
  });
  const ok = async (method, path, body) => { const r = await call(method, path, body); assert.equal(r.status, 200, path + " " + JSON.stringify(r.v)); return r.v; };

  return { call, ok };
}

test("confirmation binds offline materials, ledger and current form", async t => {
  const wb = createWorkbench({ root: repo });
  const { call, ok } = helperRequests(wb, Number(new URL(await wb.listen()).port));
  t.after(() => wb.close());
  mkdirSync(join(repo, "runs"), { recursive: true });
  for (const change of ["config", "tape", "judge", "version", "content", "ledger", "form", "save"]) {
    await t.test(change, async sub => {
      const dir = mkdtempSync(join(repo, "runs", "b4-"));
      sub.after(() => rmSync(dir, { recursive: true, force: true }));
      const rel = "runs/" + dir.split(/[\\/]/u).pop();
      cpSync(join(repo, "examples/premium"), dir, { recursive: true });
      const write = (file, text) => writeFileSync(join(dir, file), text);
      const read = file => readFileSync(join(dir, file), "utf8");
      const config = JSON.parse(read("config.json"));
      const prompts = text => ["```text", text, "```", "```text", "en", "```"].join("\n");
      write("judge.md", prompts("zh"));
      const form = { target: "run", options: [["config", rel + "/config.json"], ["cards", rel + "/cards"],
        ["judge-prompts", rel + "/judge.md"], ["tape", rel + "/tape.json"], ["out", rel + "/out"]] };
      const { planId, plan } = await ok("POST", "/api/plan", form);
      assert.ok(planId && plan.status === "partial", JSON.stringify(plan?.blockers));
      const launch = { planId, ...form };
      if (change === "form") {
        launch.options = [...form.options, ["card-id", "synthetic-tiles"]];
        assert.equal((await call("POST", "/api/run", launch)).status, 409);
        return;
      }
      if (change === "save") {
        const saved = await ok("POST", "/api/write-config", { config: { ...config, batchId: "edited-" + process.pid } });
        sub.after(() => rmSync(join(repo, saved.path), { force: true }));
        assert.equal((await call("POST", "/api/run", launch)).status, 404);
        return;
      }
      if (change === "config") write("config.json", JSON.stringify({ ...config, repeats: 2 }));
      if (change === "tape") write("tape.json", read("tape.json") + " ");
      if (change === "judge") write("judge.md", prompts("changed"));
      if (change === "version" || change === "content") {
        const path = "cards/synthetic-tiles/card.json";
        const card = JSON.parse(read(path));
        if (change === "version") card.version = "2.0.0";
        else card.firstMessage.en += " changed";
        write(path, JSON.stringify(card));
        const lock = JSON.parse(read("cards/cards.lock.json"));
        const { hash, loadCards } = await import("../../dist/src/premium/cards.js");
        const bytes = [path, ...["zh-CN", "en"].map(l => "cards/synthetic-tiles/" + card.studentCard[l]),
          "cards/rules.zh-CN.md", "cards/rules.en.md"].map(f => read(f).replace(/\r\n/gu, "\n"));
        Object.assign(lock.cards[0], { version: card.version, contentHash: hash(JSON.stringify(bytes)) });
        write("cards/cards.lock.json", JSON.stringify(lock));
        assert.equal(loadCards(join(dir, "cards"))[0].card.version, card.version);
      }
      if (change === "ledger") {
        const { Store } = await import("../../dist/src/premium/store.js");
        const store = new Store(join(dir, "out"));
        try { store.bind("other", "new"); } finally { store.close(); }
      }
      let state = await ok("POST", "/api/run", launch);
      for (let n = 0; state.state === "running" && n < 200; n++) { await sleep(50); state = await ok("GET", "/api/run"); }
      assert.equal(state.exitCode, 1, JSON.stringify(state.result));
      assert.match(state.stderr, /workbench.plan_changed/u);
      assert.equal(existsSync(join(dir, "out/progress")), false);
      assert.equal(existsSync(join(dir, "out/batches", config.batchId + ".json")), false);
      assert.equal((await call("POST", "/api/run", launch)).status, 404);
    });
  }
});

test("spec import through Helper, bound plan, single use and offline progress", async t => {
  const wb = createWorkbench({ root: repo });
  const { call, ok } = helperRequests(wb, Number(new URL(await wb.listen()).port));
  t.after(() => wb.close());
  const base = join(repo, "runs/workbench/profiles");
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, "spec-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(repo, "examples/premium"), dir, { recursive: true });
  const spec = JSON.parse(readFileSync(join(dir, "evaluation-spec.v0.1.json"), "utf8"));
  spec.batchId = spec.materials.profile = dir.split(/[\\/]/u).pop();
  spec.question = "合成离线测试";
  const body = { source: JSON.stringify(spec) };
  const compile = () => ok("POST", "/api/compile-spec", body);
  assert.equal((await call("POST", "/api/compile-spec", { ...body, authorize: true })).status, 400);
  const checked = await ok("POST", "/api/check-spec", body);
  assert.equal(checked.valid, true);
  assert.equal(checked.planId, undefined);
  const compiled = await compile();
  assert.equal(compiled.planId, undefined);
  const a = compiled.artifact;
  assert.match(a.configPath, /^runs\/workbench\/specs\/[0-9a-f]{64}\/config\.json$/u);
  t.after(() => rmSync(dirname(join(repo, a.configPath)), { recursive: true, force: true }));
  const out = "runs/" + spec.batchId;
  t.after(() => rmSync(join(repo, out), { recursive: true, force: true }));
  const form = { target: a.target, options: [...a.options, ["out", out]] };
  const plan = () => ok("POST", "/api/plan", form);
  const first = await plan();
  assert.equal(first.canRun, true, JSON.stringify(first));
  assert.equal(first.plan.configSha256, a.configSha256);
  assert.deepEqual(first.preflight, { schemaVersion: "0.1", checks: {
    plan: "warning", materials: "pass", modelPins: "pass", casePins: "pass", budget: "unknown",
    authorization: "pass", comparison: "unknown", qualification: "unknown",
  } });
  const research = JSON.parse(readFileSync(join(dir, "research-record.v0.1.json"), "utf8"));
  research.question = spec.question;
  const link = research.batches[0];
  Object.assign(link, { batchId: spec.batchId, sourceSha256: compiled.sourceSha256 });
  const endpoint = "/api/research-record";
  const inspect = () => ok("POST", endpoint, { source: JSON.stringify(research), out });
  assert.deepEqual((await inspect()).batches, [
    { batchId: spec.batchId, spec: "verified", batch: "unknown", calibration: "unlinked" },
  ]);
  for (const bad of [{ source: JSON.stringify(research), out, planId: first.planId },
    { source: JSON.stringify(research), out: "../outside" }, { source: "{}", out }])
    assert.deepEqual(await call("POST", endpoint, bad), { status: 400, v: { error: "research_request" } });
  assert.deepEqual(await compile(), compiled);
  assert.equal((await call("POST", "/api/run", { planId: first.planId, ...form })).status, 404);
  const wider = { ...form, options: form.options.filter(([k]) => k !== "card-id") };
  assert.equal((await ok("POST", "/api/plan", wider)).canRun, false);
  for (const path of [join(repo, a.sourcePath), join(repo, a.provenancePath), join(dir, "tape.json")]) {
    const bytes = readFileSync(path, "utf8");
    writeFileSync(path, bytes + " ");
    const changed = await plan();
    assert.equal(changed.canRun, false, path);
    assert.equal(changed.preflight.checks.authorization, "blocked");
    assert.equal((await inspect()).batches[0].spec, "unknown");
    writeFileSync(path, bytes);
  }
  const beforeDrift = await plan();
  const provenance = join(repo, a.provenancePath);
  const original = readFileSync(provenance, "utf8");
  writeFileSync(provenance, original + " ");
  let refused = await ok("POST", "/api/run", { ...form, planId: beforeDrift.planId });
  for (let n = 0; refused.state === "running" && n < 200; n++) { await sleep(50); refused = await ok("GET", "/api/run"); }
  assert.equal(refused.exitCode, 1);
  assert.equal(refused.invocationId, null);
  assert.deepEqual(refused.attribution, { status: "unknown", records: [] });
  assert.match(refused.stderr, /workbench.plan_changed/u);
  assert.equal(existsSync(join(repo, out, "progress")), false);
  writeFileSync(provenance, original);
  const confirmed = await plan();
  assert.equal(confirmed.canRun, true);
  assert.deepEqual(await ok("POST", "/api/check-spec", body), checked);
  const context = await ok("GET", "/api/research-context");
  assert.deepEqual(context, JSON.parse(readFileSync(join(repo, "examples/premium/research-context.v0.1.json"), "utf8")));
  assert.deepEqual(await call("GET", "/api/research-context?profile=private"), { status: 400, v: { error: "context_request" } });
  assert.equal((await call("POST", "/api/research-context", body)).status, 404);
  assert.equal((await inspect()).qualification, "unknown");
  const launch = { ...form, planId: confirmed.planId };
  let run = await ok("POST", "/api/run", launch);
  assert.equal((await call("POST", "/api/run", launch)).status, 404);
  for (let n = 0; run.state === "running" && n < 200; n++) { await sleep(50); run = await ok("GET", "/api/run"); }
  assert.equal(run.exitCode, 0, run.stderr);
  const progress = await ok("GET", "/api/progress?out=" + out + "&batch=" + spec.batchId + "&from=0");
  assert.ok(progress.text.includes('"schemaVersion":1'));
  const record = JSON.parse(readFileSync(join(repo, out, "records", confirmed.plan.jobs[0].runId + ".json"), "utf8"));
  assert.equal(record.batchId, spec.batchId);
  const route = "/api/evidence-authorization";
  const batch = JSON.parse(readFileSync(join(repo, out, "batches", spec.batchId + ".json"), "utf8"));
  const digest = () => "sha256:" + createHash("sha256").update(JSON.stringify([batch, [record]])).digest("hex");
  const requestBody = { out, batchId: spec.batchId, sourceSha256: digest() };
  assert.deepEqual(await ok("POST", route, requestBody), {
    schema: "tutorbench.evidence-authorization", schemaVersion: "0.1", status: "authorized",
    code: "verified", maxTier: "case", profile: "synthetic-tiles", visibility: "synthetic", sourceSha256: digest(),
  });
  record.attempts[0].transcript[0].text = "synthetic substituted dialogue";
  const denied = await ok("POST", route, { ...requestBody, sourceSha256: digest() });
  assert.deepEqual([denied.status, denied.code, denied.maxTier], ["denied", "source_mismatch", null]);
  for (const r of [await call("POST", route + "?extra=1", requestBody), await call("POST", route, { ...requestBody, record })])
    assert.deepEqual(r, { status: 400, v: { error: "evidence_request" } });
  assert.equal(run.invocationId, W.readProgress(progress.text, spec.batchId).latest.invocationId);
  assert.deepEqual(run.attribution, { status: "verified", records: [{ logicalRunId: record.runId, runId: record.runId }] });
  assert.equal((await plan()).plan.counts.complete, 1);
  assert.equal((await inspect()).batches[0].batch, "verified");

  // 真正运行独立校准，批次同材料也不能自动建立依赖。
  const cfg = JSON.parse(readFileSync(join(repo, a.configPath), "utf8"));
  const calId = spec.batchId + "-cal";
  const calPath = "runs/workbench/profiles/" + spec.materials.profile + "/cal.json";
  const cal = { target: "calibrate", options: [["config", calPath], ...form.options.slice(1)] };
  writeFileSync(join(repo, calPath), JSON.stringify({ ...cfg, batchId: calId, kind: "calibration", budgetUsd: 0, reserveUsd: 0 }));
  const stopped = await ok("POST", "/api/plan", cal);
  assert.equal(stopped.preflight.checks.budget, "blocked");
  assert.equal(stopped.preflight.checks.authorization, "blocked");
  writeFileSync(join(repo, calPath), JSON.stringify({ ...cfg, batchId: calId, kind: "calibration" }));
  const planned = await ok("POST", "/api/plan", cal);
  assert.equal(planned.preflight.checks.authorization, "pass", JSON.stringify(planned));
  let child = await ok("POST", "/api/run", { ...cal, planId: planned.planId });
  for (let n = 0; child.state === "running" && n < 200; n++) { await sleep(50); child = await ok("GET", "/api/run"); }
  assert.equal(child.exitCode, 0, child.stderr);
  assert.equal((await inspect()).batches[0].calibration, "unlinked");
  const calFile = join(repo, out, "batches", calId + ".json");
  const bytes = readFileSync(calFile);
  const sha = data => "sha256:" + createHash("sha256").update(data).digest("hex");
  link.calibration = { batchId: calId, batchSha256: sha(bytes) };
  assert.equal((await inspect()).batches[0].calibration, "verified");
  assert.deepEqual(readFileSync(calFile), bytes);
  const other = { ...spec, batchId: spec.batchId + "-other", languages: ["zh-CN"] };
  const second = await ok("POST", "/api/compile-spec", { source: JSON.stringify(other) });
  t.after(() => rmSync(dirname(join(repo, second.artifact.configPath)), { recursive: true, force: true }));
  research.design = "paired";
  research.batches.push({ ...link, batchId: other.batchId, sourceSha256: second.sourceSha256 });
  assert.deepEqual((await inspect()).batches.map(b => [b.spec, b.batch, b.calibration]), [
    ["verified", "verified", "verified"], ["verified", "unknown", "mismatch"],
  ]);
  research.design = "single";
  research.batches.pop();
  link.calibration.batchSha256 = sha("wrong");
  assert.equal((await inspect()).batches[0].calibration, "mismatch");
  const replaced = JSON.stringify({ ...JSON.parse(bytes), languages: ["zh-CN"] });
  writeFileSync(calFile, replaced);
  link.calibration.batchSha256 = sha(replaced);
  assert.equal((await inspect()).batches[0].calibration, "mismatch");
  research.question += "?";
  assert.equal((await inspect()).batches[0].spec, "mismatch");
});

test("context never falls back to samples or echoes failures when Core or materials are missing", async t => {
  const root = mkdtempSync(join(tmpdir(), "context-helper-"));
  const wb = createWorkbench({ root });
  t.after(async () => { await wb.close(); rmSync(root, { recursive: true, force: true }); });
  const { call } = helperRequests(wb, Number(new URL(await wb.listen()).port));
  const get = () => call("GET", "/api/research-context");
  assert.deepEqual(await get(), { status: 409, v: { error: "context_missing" } });
  const module = join(root, "dist/src/premium/research-context.js");
  mkdirSync(dirname(module), { recursive: true });
  const core = pathToFileURL(join(repo, "dist/src/premium/research-context.js")).href;
  writeFileSync(module, 'export { researchContext } from ' + JSON.stringify(core));
  assert.deepEqual(await get(), { status: 409, v: { error: "context_blocked" } });
});
