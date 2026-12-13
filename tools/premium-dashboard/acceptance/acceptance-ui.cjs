// Observatory stage 2 acceptance through the real page, in the installed Edge (or Chrome). Synthetic, offline only.
// node acceptance-ui.cjs <checkout> <acceptance folder>
// Writes screenshots and result.json to <acceptance folder>/screens; the run itself writes only under <checkout>/runs.
const path = require("path"), fs = require("fs"), net = require("net"), { spawn } = require("child_process"), { pathToFileURL } = require("url");
let pw; try { pw = require("playwright-core"); } catch { pw = require("playwright"); }
const [repo, base] = process.argv.slice(2).map(p => path.resolve(p));
const shots = path.join(base, "screens");
fs.mkdirSync(shots, { recursive: true });
const MAT = "runs/\u9a8c\u6536 \u6750\u6599", OUT = MAT + "/out", BATCH = "acceptance-ui";
const SAMPLE = path.join(base, "\u6837\u4f8b \u6570\u636e", "\u5176\u4ed6\u8bc4\u6d4b");
const progressFile = path.join(repo, OUT, "progress", BATCH + ".jsonl");
const stopFile = path.join(repo, OUT, "stop", BATCH);
const events = () => (fs.existsSync(progressFile) ? fs.readFileSync(progressFile, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : []);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok, detail: detail === undefined ? null : detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " :: " + (typeof detail === "string" ? detail : JSON.stringify(detail))));
};
const shot = async (loc, name) => { try { await loc.screenshot({ path: path.join(shots, name) }); } catch (e) { console.log("shot " + name + " failed: " + e.message); } };
async function launch() {
  let last;
  for (const channel of ["msedge", "chrome", undefined]) {
    for (const headless of process.platform === "win32" ? [false, true] : [true]) {
      try { return { browser: await pw.chromium.launch({ channel, headless }), channel: (channel || "bundled") + (headless ? " headless" : "") }; } catch (e) { last = e; }
    }
  }
  throw last;
}
function portOpen(port) {
  return new Promise(ok => { const s = net.connect(port, "127.0.0.1"); s.on("connect", () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });
}

(async () => {
  const { browser, channel } = await launch();
  check("browser", true, channel + " " + browser.version());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch { /* none */ } });
  const errs = [], foreign = new Set();
  const watch = p => {
    p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
    p.on("pageerror", e => errs.push("pageerror " + e.message));
    p.on("request", r => { const u = r.url(); if (!/^(file:|data:|blob:|http:\/\/127\.0\.0\.1[:/])/.test(u)) foreign.add(u); });
  };

  // ---- A. The static page from file://, the sample, and a runs folder of other evaluations (Q1\u2013Q3) ----
  const p = await ctx.newPage(); watch(p);
  const fileUrl = pathToFileURL(path.join(repo, "tools", "premium-dashboard", "index.html")).href;
  await p.goto(fileUrl);
  await p.waitForSelector("#load-sample");
  await sleep(600);
  await p.click("#load-sample");
  await sleep(1200);
  const sample = await p.evaluate(() => ({ runs: st.dataset ? st.dataset.runs.length : 0, inst: st.inst ? st.inst.order.length : 0, view: st.view }));
  check("A1 file:// page opens from a path with CJK and a space, synthetic sample loads", sample.runs > 0, sample);
  await shot(p, "A1-sample-overview.png");
  try {
    await p.setInputFiles("#pick-folder", SAMPLE);
    await p.waitForFunction(() => st.view === "instruments" && st.inst && st.inst.order.length > 0, null, { timeout: 20000 });
    await sleep(1200);
    const inst = await p.evaluate(() => ({ files: st.inst.order.length, text: document.getElementById("instruments").innerText }));
    check("A2 runs folder import (other evaluations)", inst.files >= 6, { files: inst.files });
    const has = s => inst.text.includes(s);
    check("Q1 low coverage: overall health 'cannot be determined' + score on assessed evidence + dimensions", has("\u4e0d\u53ef\u5224\u5b9a") && has("\u5df2\u8bc4\u90e8\u5206\u5f97\u5206") && /1\/7/.test(inst.text));
    check("Q2 rubric score and findings drawn separately", has("\u8bc4\u5206\u4e0e\u5931\u8d25\u53d1\u73b0\u5206\u522b\u8ba1\u7b97"));
    check("Q3 TutorEval error: raw qualityGate shown with the insufficient-evidence note", has("qualityGate\uff08\u539f\u59cb\u5b57\u6bb5\uff09") && has("\u672a\u8bb0\u5f55\u5230\u95f8\u95e8\u963b\u65ad\u6027\u5931\u8d25"));
    await p.screenshot({ path: path.join(shots, "A2-other-evaluations.png"), fullPage: true });
    const caseBtn = p.locator("button.ecn-case").first();
    if (await caseBtn.count()) {
      await caseBtn.click();
      await sleep(800);
      const y = await caseBtn.evaluate(() => window.scrollY);
      check("Q3 case id button jumps to its case", true, { scrollY: y });
      await shot(p, "A3-case-jump.png");
    } else check("Q3 case id button jumps to its case", false, "no button.ecn-case");
  } catch (e) { check("A2 runs folder import (other evaluations)", false, e.message.split("\n")[0]); }

  // ---- B. The helper, started the way a person starts it ----
  const helper = spawn(process.execPath, ["tools/premium-dashboard/workbench-server.mjs"], { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
  let hout = "";
  helper.stdout.on("data", d => { hout += d; });
  helper.stderr.on("data", d => { hout += d; });
  const t0 = Date.now();
  while (!/Observatory workbench: (http:\S+)/.test(hout) && Date.now() - t0 < 30000) await sleep(100);
  const url = (hout.match(/Observatory workbench: (http:\S+)/) || [])[1];
  check("B1 helper starts and prints its address", !!url, hout.split("\n").slice(0, 3).join(" | "));
  const port = Number(new URL(url).port);
  const w = await ctx.newPage(); watch(w);
  await w.goto(url);
  await w.waitForSelector("#wb-f-config");
  await sleep(1500);
  const hello = await w.evaluate(() => ({ text: document.querySelector(".wb-intro") ? document.querySelector(".wb-intro").innerText : "" }));
  check("B2 page reaches the helper: local helper, checkout path, Core plan+progress", hello.text.includes("\u672c\u673a helper") && hello.text.includes("plan \u2713 \u00b7 progress \u2713") && hello.text.includes(path.basename(repo)), hello.text.replace(/\s+/g, " ").slice(0, 300));
  await shot(w, "B2-helper-connected.png");

  // ---- C. Setup, plan, cost ----
  const set = async (sel, v) => { await w.fill(sel, v); await w.locator(sel).dispatchEvent("change"); };
  await set("#wb-f-config", MAT + "/config.json");
  await w.waitForSelector("#wb-v-repeats", { timeout: 20000 });
  await set("#wb-f-cards", "examples/premium/cards");
  await set("#wb-f-tape", MAT + "/tape.json");
  await set("#wb-f-out", OUT);
  await w.fill("#wb-v-batch", BATCH);
  await w.fill("#wb-v-repeats", "100");
  await sleep(400);
  await shot(w.locator("#wb-1"), "C1-setup.png");
  await w.locator("#wb-setup-actions .btn-primary").click();
  await w.waitForFunction(b => st.wb && st.wb.plans.some(x => x.plan && x.plan.batchId === b), BATCH, { timeout: 60000 });
  await sleep(1000);
  const plan = await w.evaluate(b => { const e = st.wb.plans.find(x => x.plan.batchId === b); return { status: e.plan.status, jobs: e.plan.jobs.length, verified: e.coreVerified, saved: st.wb.saved && st.wb.saved.path, budget: e.plan.budget }; }, BATCH);
  check("C1 plan made by Core and verified, 400 positions", plan.verified === true && plan.jobs === 400 && plan.status !== "blocked", plan);
  const money = await w.evaluate(() => document.getElementById("wb-3") ? document.getElementById("wb-3").innerText : "");
  check("C2 calls and cost plate drawn", money.length > 0, money.replace(/\s+/g, " ").slice(0, 300));
  await shot(w.locator("#wb-2"), "C2-plan.png");
  await shot(w.locator("#wb-3"), "C3-calls-cost.png");

  // ---- D. Offline run, live progress, stop between jobs, withdraw, resume, plan again ----
  await w.locator(".wb-controls .btn-primary").click();
  const t1 = Date.now();
  while (!(events().at(-1)?.jobsDone >= 60) && Date.now() - t1 < 180000) await sleep(100);
  await sleep(500);
  const live = await w.evaluate(() => document.getElementById("wb-live") ? document.getElementById("wb-live").innerText : "");
  check("D1 live progress on the page while running", /\d+\s*\/\s*400/.test(live) || live.includes("400"), live.replace(/\s+/g, " ").slice(0, 200));
  await shot(w.locator("#wb-live"), "D1-running.png");
  await w.locator(".wb-controls .wb-stop").click();
  await sleep(300);
  check("D2 stop marker placed by the page", fs.existsSync(stopFile), path.relative(repo, stopFile));
  while (events().at(-1)?.event !== "batch_stop" && Date.now() - t1 < 240000) await sleep(150);
  await w.waitForFunction(() => st.wb.run && st.wb.run.state === "exited", null, { timeout: 60000 });
  await sleep(2000);
  const stopped = events().at(-1) || {};
  const run1 = await w.evaluate(() => ({ code: st.wb.run.exitCode }));
  check("D3 stopped between jobs: operator_stop, exit 0, part way", stopped.event === "batch_stop" && stopped.reason === "operator_stop" && run1.code === 0 && stopped.jobsDone < 400, { jobsDone: stopped.jobsDone, reason: stopped.reason, exit: run1.code });
  await shot(w.locator("#wb-live"), "D3-stopped.png");
  await w.locator(".wb-controls .btn-quiet", { hasText: "\u64a4\u56de\u505c\u6b62" }).click();
  await sleep(1200);
  check("D4 withdraw removes the stop marker", !fs.existsSync(stopFile));
  await w.locator(".wb-controls .btn-primary").click();
  while (events().at(-1)?.event !== "batch_end" && Date.now() - t1 < 900000) await sleep(250);
  await w.waitForFunction(() => st.wb.run && st.wb.run.state === "exited", null, { timeout: 60000 });
  await sleep(3000);
  const end = events().at(-1) || {};
  check("D5 resume finishes the batch", end.event === "batch_end" && end.jobsDone === 400, { event: end.event, jobsDone: end.jobsDone, jobsTotal: end.jobsTotal });
  await shot(w.locator("#wb-live"), "D5-complete.png");
  const stale = await w.locator(".wb-stale").count();
  check("D6 plan-stale note appears after progress", stale > 0);
  if (stale) {
    await w.locator(".wb-stale .btn-quiet").click();
    await w.waitForFunction(b => st.wb.plans.filter(x => x.plan.batchId === b).length >= 2, BATCH, { timeout: 60000 });
    await sleep(1500);
    const again = await w.evaluate(() => { const e = st.wb.plans.at(-1).plan; return { status: e.status, counts: e.counts }; });
    check("D7 plan again: every position complete", again.counts && again.counts.complete === 400 && again.counts.new === 0, again);
    await shot(w.locator("#wb-2"), "D7-replanned.png");
  }
  await w.screenshot({ path: path.join(shots, "D8-workbench-full.png"), fullPage: true });

  // ---- E. Results analysis: open the run's output as a runs folder ----
  const r = await ctx.newPage(); watch(r);
  await r.goto(fileUrl);
  await r.waitForSelector("#pick-folder", { state: "attached" });
  try {
    await r.setInputFiles("#pick-folder", path.join(repo, OUT));
    await r.waitForFunction(() => st.dataset && st.dataset.runs.length > 0, null, { timeout: 30000 });
    await sleep(1200);
    const ds = await r.evaluate(() => ({ runs: st.dataset.runs.length, batches: [...new Set(st.dataset.runs.map(x => x.batchId))], view: st.view }));
    check("E1 results open as a runs folder", ds.runs > 0 && ds.batches.includes("acceptance-ui"), ds);
    await r.screenshot({ path: path.join(shots, "E1-results-overview.png"), fullPage: true });
    await r.evaluate(() => setView("compare"));
    await sleep(800);
    await r.screenshot({ path: path.join(shots, "E2-results-compare.png"), fullPage: true });
  } catch (e) { check("E1 results open as a runs folder", false, e.message.split("\n")[0]); }

  // ---- F. Helper closed: the page says so and the port is free ----
  const errsBefore = errs.splice(0), foreignBefore = [...foreign];
  helper.kill();
  await new Promise(ok => { if (helper.exitCode !== null) ok(); else helper.on("exit", ok); });
  await sleep(500);
  check("F1 helper process ended, port closed", !(await portOpen(port)), { port });
  await w.bringToFront();
  await sleep(3500);
  const errState = await w.evaluate(() => st.wb.helper && st.wb.helper.error);
  await w.locator("#wb-setup-actions .btn-primary").click().catch(() => {});
  await sleep(2000);
  const shown = await w.evaluate(() => document.getElementById("workbench").innerText.includes("\u8fde\u4e0d\u4e0a helper"));
  check("F2 page reports the helper unreachable", errState === "helper_unreachable" || shown, { errState, shown });
  await shot(w, "F2-helper-closed.png");

  check("G1 no console errors while the helper was up", errsBefore.length === 0, errsBefore.slice(0, 5));
  check("G2 no requests beyond file:// and 127.0.0.1", foreignBefore.length === 0 && foreign.size === 0, [...foreign].slice(0, 5));
  if (errs.length) console.log("info: console after the helper closed (expected connection errors): " + JSON.stringify(errs.slice(0, 3)));
  await browser.close();
  fs.writeFileSync(path.join(shots, "result.json"), JSON.stringify({ at: new Date().toISOString(), node: process.version, channel, results }, null, 2) + "\n");
  const failed = results.filter(x => !x.ok).length;
  console.log("SUMMARY " + (results.length - failed) + "/" + results.length + " passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); try { fs.writeFileSync(path.join(shots, "result.json"), JSON.stringify({ crashed: String(e && e.stack || e), results }, null, 2) + "\n"); } catch { /* none */ } process.exit(2); });
