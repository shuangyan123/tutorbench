// End to end with this checkout's own Core (dist/, from `npm run build`): the helper writes an edited config, Core
// plans it, an offline replay runs under the network guard, the operator's stop marker stops it between jobs, the
// marker is withdrawn and the same command resumes it to the end. On Windows the stop, the withdrawal and the resume
// are the page's own PowerShell lines, run in Windows PowerShell 5.1, so the quoting a person copies is the quoting
// tested. Materials are synthetic (examples/premium) and sit in a folder whose name has a space and CJK characters.
/* global URL, setTimeout */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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

  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  t.after(() => wb.close());
  const port = Number(new URL(url).port);
  // A fresh connection per call (agent: false). On Windows the PowerShell steps run through spawnSync, which holds this
  // process (and the helper inside it) for longer than the server's 5 s keep-alive; a pooled socket reused right after
  // that was reset (ECONNRESET), seen on a real Windows PC though not on the CI runner.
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
  const planned = await ok("POST", "/api/plan", { target: "run", options });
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
  assert.ok(started.argv.includes("--workbench"));
  const t0 = Date.now();
  while (!((await pull()).latest?.jobsDone >= 5) && Date.now() - t0 < 60000) await sleep(20);
  const marks = W.stopCommands(out, batchId);
  if (isWindows) powershell(marks.create, process.env);
  else await ok("POST", "/api/stop", { out, batch: batchId });
  assert.equal((await ok("GET", "/api/stop?" + q)).exists, true);
  let run = await ok("GET", "/api/run");
  while (run.state === "running" && Date.now() - t0 < 120000) { await sleep(50); run = await ok("GET", "/api/run"); }
  assert.equal(run.exitCode, 0, run.stderr);
  let s = await pull();
  assert.equal(s.phase, "stopped");
  assert.equal(s.stopReason, "operator_stop");
  const stoppedAt = s.latest.jobsDone;
  assert.ok(stoppedAt >= 5 && stoppedAt < 160, "stopped between jobs, part way: " + stoppedAt);

  // Withdraw the marker, then resume with the same command.
  if (isWindows) powershell(marks.remove, process.env);
  else await ok("POST", "/api/unstop", { out, batch: batchId });
  assert.equal((await ok("GET", "/api/stop?" + q)).exists, false);
  if (isWindows) {
    // The run line exactly as the page shows it, in PowerShell 5.1, with the same allow-listed environment and guard.
    powershell(cmd.powershell, { ...childEnv(), NODE_OPTIONS: "--import=" + pathToFileURL(join(repo, "scripts/test-network-guard.mjs")).href });
  } else {
    assert.equal((await ok("POST", "/api/run", { planId: planned.planId })).state, "running");
    run = await ok("GET", "/api/run");
    while (run.state === "running" && Date.now() - t0 < 180000) { await sleep(50); run = await ok("GET", "/api/run"); }
    assert.equal(run.exitCode, 0, run.stderr);
  }
  s = await pull();
  assert.equal(s.phase, "complete");
  assert.equal(s.invocations.length, 2);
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
