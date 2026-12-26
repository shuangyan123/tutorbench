// Executions and their records in a real browser (OBS-002 N9-B, on Codex's N9-A contract, #492 at 103cb74b:
// tools/premium-dashboard/N9-A.zh-CN.md). Chrome or Chromium over CDP, as the other Observatory browser tests, and the
// page served by the real local helper over this checkout's own Core (dist/, from `npm run build`). Synthetic material
// only; every run is an offline replay under the helper's network guard. No model is called and no paid API is
// reached. Nothing the helper answers is replaced: every invocationId and attribution below is the real helper's, and
// each list is checked against the ledger itself (Core's readAttribution). Where a test breaks something on purpose
// (the ledger's attribution tables, the helper's channel to its child, the helper itself), it says so where it does.
//
// - Three levels, never folded together: the batch (cumulative: progress, ledger, batch dossier), the execution (one
//   invocationId), the task attempt (one runId at a logical position, restartOf for a restart).
// - Only attribution.status "verified" confirms the records listed; "unknown" lists none and is never zero; a verified
//   empty list is a verified zero.
// - Exit codes, scores, exported files, the newest execution in the progress file, times, folders and batches of the
//   same id never stand in for attribution.
// - The helper keeps only its current or last child: an earlier execution's receipt is this page's snapshot, with its
//   time, never a ledger check made now; a restarted helper or an old execution gives no receipt, and the page says so.
// - Joint tests: a normal execution, stop and resume, a command line resume, the same batch id in two folders, old
//   data (a ledger without the attribution tables) and a restarted helper, a missing IPC receipt, a verified zero.
// - After GPT's integration review: R01, a receipt is a check made now only while a view that reads the run (the
//   workbench, the new evaluation) reads it, the helper answers, and its last read is younger than WB_LIVE_MS; in the
//   dossier, past that time, with a read that hangs or the helper gone, it is this page's snapshot and says why. R02,
//   only a list of the contract's own strings, in rising run id order with none twice, is verified.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and `npm run build` for the helper.
/* global Event, File, MouseEvent, Response, document, loadFiles, renderWorkbenchLive, setTimeout, st, wbApi, wbAttribution, wbExecAttr, wbFormNow, wbLaunch, window */
import assert from "node:assert/strict";
import childProcess, { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const sleep = ms => new Promise(done => setTimeout(done, ms));

async function withPage({ width = 1440, height = 900, lang = "en", url, origin }, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => { if (m.method === "Network.requestWillBeSent" && !local(m.params.request.url)) external.push(m.params.request.url); return false; }, "requests", 600000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 600000).promise.catch(() => {});
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-lang", ${JSON.stringify(lang)}); } catch {}` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'").catch(() => false)); i++) await sleep(100);
    await sleep(100);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: async selector => {
        const r = await page.call(s => {
          const n = document.querySelector(s);
          if (!n) return null;
          let b = n.getBoundingClientRect();
          if (b.top < 70 || b.bottom > window.innerHeight) { n.scrollIntoView({ block: "center" }); b = n.getBoundingClientRect(); }
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }, selector);
        assert.ok(r, "on the page: " + selector);
        await sleep(60);
        await page.click(r.x, r.y);
        await page.drawn();
        await sleep(200);
      },
      fill: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(150);
      },
      pick: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("change", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(200);
      },
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => (typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr));
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label + " " + JSON.stringify(await page.evaluate("st.wb && [st.wb.run, st.wb.live && st.wb.live.state && [st.wb.live.state.phase, st.wb.live.state.latest]]").catch(e => String(e))).slice(0, 1500));
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
      press: async (scope, re) => {
        const r = await page.call((q, src) => {
          const rx = new RegExp(src, "u"), n = [...document.querySelectorAll(q + " button")].find(b => rx.test(b.textContent.trim()));
          if (!n) return null;
          n.scrollIntoView({ block: "center" });
          const b = n.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }, scope, re.source);
        assert.ok(r, "a button " + re + " in " + scope);
        await sleep(60);
        await page.click(r.x, r.y);
        await page.drawn();
        await sleep(200);
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

// ---------- the real helper and Core ----------
const built = () => existsSync(join(repo, "dist/src/premium/plan-ledger.js"));
// Core's own reading of the ledger (N9-A), to hold the page's lists to what the ledger says.
const ledger = async () => import(pathToFileURL(join(repo, "dist/src/premium/plan-ledger.js")).href);
async function startHelper() {
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  return { wb, url, origin: url.replace(/\/$/u, "") };
}
async function withHelper(t, tag, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const rel = "runs/executions-browser-" + tag + "-" + process.pid;
  const helper = await startHelper();
  const saved = new Set();
  const state = { helper };
  try {
    await run({ ...helper, rel, saved, state });
  } finally {
    await state.helper.wb.close();
    rmSync(join(repo, rel), { recursive: true, force: true });
    const dir = join(repo, "runs/workbench/configs");
    for (const p of saved) if (p && p.startsWith("runs/workbench/configs/")) rmSync(join(repo, p), { force: true });
    if (existsSync(dir) && !readdirSync(dir).length) rmSync(dir, { recursive: true, force: true });
    if (existsSync(join(repo, "runs/workbench")) && !readdirSync(join(repo, "runs/workbench")).length) rmSync(join(repo, "runs/workbench"), { recursive: true, force: true });
  }
}
// The files of a folder under the checkout, as the folder picker hands them to the page (paths start with its name).
function folderFiles(rel, as) {
  const files = [];
  const walk = (dir, at) => { for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); if (f.isDirectory()) walk(p, at + f.name + "/"); else if (!f.name.startsWith(".")) files.push({ path: at + f.name, text: readFileSync(p, "utf8") }); } };
  walk(join(repo, rel), (as || rel.split("/").pop()) + "/");
  return files;
}
const loadFolder = (h, files, name) => h.call(async (list, n) => { const fs = list.map(x => { const f = new File([x.text], x.path.split("/").pop()); f.fullPath = x.path; return f; }); await loadFiles(fs, n); return true; }, files, name);
// The workbench's form, set to a folder, a batch id and repeats, planned, confirmed and started; the run followed.
async function wbStart(h, saved, { out, batch, repeats }) {
  await h.until("!!(st.wb && st.wb.suggest && st.wb.base) && !!document.querySelector('#wb-setup-actions .btn-primary')", "the workbench's form", 200);
  await h.pick("#wb-f-out", out);
  await h.fill("#wb-v-batch", batch);
  await h.fill("#wb-v-repeats", String(repeats));
  const n = await h.eval("st.wb.plans.length");
  await h.click("#wb-setup-actions .btn-primary");
  await h.until(k => st.wb.plans.length > k && !st.wb.busy && st.wb.plans[st.wb.plans.length - 1].canRun === true, "Core's plan", 200, [n]);
  saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
  await h.click("#wb-4 .wb-confirm");
  await h.click("#wb-4 .wb-start");
}
const wbEnd = h => h.until("st.wb.run && st.wb.run.state === 'exited' && !!st.wb.live.state && st.wb.live.state.phase === 'complete'", "the run's end", 800);
async function wbStopAt(h, k) {
  await h.until(n => st.wb.run && st.wb.run.state === "running" && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= n), "a few jobs done", 400, [k]);
  await h.click("#wb-4 .wb-stop");
  await h.until("st.wb.run.state === 'exited' && !!st.wb.live.state && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 400);
}
async function wbResume(h) {
  await h.press("#wb-4 .wb-actions", /^(Continue the run|继续运行)$/u);
  await h.until("!st.wb.busy && wbGate(st.wb.plans[st.wb.plans.length - 1]) === null", "the plan of what is left", 200);
  await h.click("#wb-4 .wb-resume-confirm");
  await h.click("#wb-4 .wb-start");
}
// The executions table of Plate IV (the batch's history), row by row, and the opened execution.
const rows = h => h.call(() => [...document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr")].map(tr => {
  const td = [...tr.children];
  return { n: td[0].textContent, id: td[1].getAttribute("data-tip"), attr: td[7].textContent.trim(), key: [...td[7].classList].find(c => c.startsWith("wb-attr-")).slice(8),
    tip: td[7].getAttribute("data-tip"), end: td[6].textContent.trim() };
}));
const openExec = async (h, i) => { await h.click(`#wb-4 > .wb-inv-box tbody tr:nth-child(${i}) .wb-exec-view`); await h.until("!!document.querySelector('#wb-exec-4 .wb-exec')", "the execution"); };
const panel = h => h.call(() => {
  const q = s => { const n = document.querySelector("#wb-exec-4 " + s); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; };
  const runs = [...document.querySelectorAll("#wb-exec-4 .wb-exec-table tbody tr")].map(tr => ({ run: tr.children[2].getAttribute("data-tip"), restart: tr.children[3].getAttribute("data-tip"),
    pos: tr.children[1].textContent.trim(), rec: tr.children[4] ? tr.children[4].textContent.trim() : null }));
  return { title: q(".wb-exec-title"), attr: q(".wb-exec-attr dd"), proc: q(".wb-exec-facts > div:nth-child(2) dd"), prog: q(".wb-exec-facts > div:nth-child(3) dd"),
    mine: q(".wb-exec-this .rf-num"), mineSub: q(".wb-exec-this .rf-sub"), batch: q(".wb-exec-batch .rf-num"), read: q(".wb-exec-read .rf-num"), split: q(".wb-exec-split"),
    runsTitle: q(".wb-exec-runs-title"), noList: q(".wb-exec-nolist"), where: q(".wb-exec-where"), cols: document.querySelectorAll("#wb-exec-4 .wb-exec-table thead th").length, runs,
    more: q(".wb-exec-more") };
});
// All of a long list, shown.
const showAll = async h => { if (await h.eval("!!document.querySelector('#wb-exec-4 .wb-exec-more')")) { await h.click("#wb-exec-4 .wb-exec-more"); await sleep(200); } };
const ids = list => list.map(x => x.runId).sort();

test("with the helper (N9-B normal): the helper's receipt names the execution and its records; the batch, the execution and its task attempts stay apart", { timeout: 300000 }, async t => {
  await withHelper(t, "a", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-a-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 3 });
      await wbEnd(h);
      // The helper's receipt: the execution Core registered, and its records as the ledger holds them.
      const run = await h.eval("({ id: st.wb.run.invocationId, a: st.wb.run.attribution, progress: st.wb.live.state.invocations.map(i => i.id), done: st.wb.live.state.latest.jobsDone })");
      assert.deepEqual(run.progress, [run.id], "one execution, the helper's");
      assert.equal(run.a.status, "verified");
      const truth = (await ledger()).readAttribution(join(repo, out), batch, run.id);
      assert.deepEqual(ids(run.a.records), ids(truth.records), "the receipt is the ledger's");
      assert.equal(run.a.records.length, 6);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "the table's attribution");
      assert.deepEqual((await rows(h)).map(r => [r.n, r.id, r.attr, r.key]), [["1", run.id, "6 · verified", "verified"]]);
      // The run line names the execution after the child's end, and the batch dossier is the batch's, cumulative.
      assert.match(await h.text("#wb-4 .wb-run-exec"), new RegExp("^Execution " + run.id.slice(0, 8) + ": 6 · verified\\. View this execution$", "u"));
      // The execution, opened: its levels, its receipt, its process and progress; this execution beside the batch.
      await openExec(h, 1);
      let p = await panel(h);
      assert.match(p.title, new RegExp("^Execution 1 of 1 " + run.id.slice(0, 8) + "$", "u"));
      assert.match(await h.text("#wb-exec-4 .wb-exec-path"), new RegExp("^Batch " + batch + " · " + out + " › execution › task attempts$", "u"));
      assert.match(p.attr, new RegExp("^6 · verified At .* the helper checked the ledger of " + out + ": this execution committed these 6 original records\\.$", "u"));
      assert.match(p.proc, /^The helper's child \d+ · plan [0-9a-f]{8} · exited, exit code 0\. An exit code says how the process ended, not the attribution, and not that the evaluation passed\.$/u);
      assert.match(p.prog, /^Done 0 → 6 · took .* · complete\. Progress records the course only; it proves no record this execution's\.$/u);
      assert.deepEqual([p.mine, p.mineSub, p.batch, p.read], ["6", "original records clearly its own", "6/6", "—"]);
      // The attempts in the plan's order of positions; no record column until the folder that holds the progress is read.
      assert.equal(p.runsTitle, "Task attempts this execution committed (6)");
      assert.deepEqual(p.runs.map(r => r.run).sort(), ids(truth.records));
      // Listed in the order of the plan's positions (the helper gives them by run id; only the order changes).
      assert.deepEqual(p.runs.map(r => r.run), await h.call(set => st.wb.plans[st.wb.plans.length - 1].plan.jobs.map(j => j.runId).filter(x => set.includes(x)), ids(truth.records)));
      assert.ok(p.runs.every(r => /^tiles · synthetic-tiles · (en|zh) · #[123]$/u.test(r.pos)), JSON.stringify(p.runs.map(r => r.pos)));
      assert.equal(p.cols, 4, "no record column before the folder is read");
      assert.match(p.where, new RegExp("^Record contents come only from the folder that holds this execution's progress; no such folder is read yet \\(" + out + "\\)\\. Open " + out + "$", "u"));
      // The output folder read: each attempt's record from that folder, with its state and its conversation.
      await h.call(() => { document.querySelector("#wb-exec-4 label.wb-exec-load").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await h.until(() => document.querySelectorAll("#wb-exec-4 .wb-exec-open").length === 6, "the records' states", 100);
      p = await panel(h);
      assert.equal(p.cols, 5);
      assert.ok(p.runs.every(r => /Open conversation$/u.test(r.rec)), JSON.stringify(p.runs));
      assert.equal(p.read, "6");
      assert.equal(p.split, "Of the 6 records read from out: 6 are on this execution's list, 0 are not (earlier or other executions, older material, or attribution not known).");
      assert.equal(p.where, "Record contents from out: the folder read on this page that holds this execution's progress.");
      await h.click("#wb-exec-4 .wb-exec-table tbody tr:nth-child(1) .wb-exec-open");
      assert.equal(await h.eval("openRunId"), p.runs[0].run, "the conversation of that attempt");
      await h.eval("closeDrawer(); true");
      // The batch dossier from the execution: the batch's, cumulative, said first; chapter VI lists the execution.
      await h.click("#wb-exec-4 .wb-exec-batch-dossier");
      await h.until(id => st.view === "dossier" && st.dossier && st.dossier.id === id, "the batch dossier", 100, ["premium/" + batch]);
      const first = await h.call(() => { const li = document.querySelector(".dos-head .dos-limits li"); return [li.className, li.textContent]; });
      assert.equal(first[0], "lim-warn");
      // In the dossier the page asks the helper nothing, so the receipt is this page's snapshot with its time (R01).
      assert.match(first[1], new RegExp("^Opened from execution 1 \\(" + run.id.slice(0, 8) + ", 6 · page snapshot, read at \\d\\d:\\d\\d:\\d\\d\\): this is the cumulative dossier of batch " + batch + ", other executions' records included, and every figure here is the batch's; the records this execution clearly committed are listed only in the workbench's execution history\\.$", "u"));
      await h.eval("goChapter('execution'); true");
      await h.until(() => !!document.querySelector("#dos-execution .de-exec"), "chapter VI");
      assert.match(await h.text("#dos-execution .de-exec"), new RegExp("^" + run.id.slice(0, 8) + " · 6 · page snapshot, read at \\d\\d:\\d\\d:\\d\\d Open in the workbench$", "u"));
      // Back in the workbench from there: the same execution opened.
      await h.click("#dos-execution .de-exec-go");
      await h.until(id => st.view === "workbench" && st.wb.execSel === id && !!document.querySelector("#wb-exec-4 .wb-exec"), "the execution again", 100, [run.id]);
      // Nothing scrolls sideways at a desktop or a narrow width.
      for (const w of [1024, 390]) {
        await h.page.viewport(w, 900);
        await sleep(300);
        assert.ok(await h.eval("document.documentElement.scrollWidth <= window.innerWidth + 1"), "no sideways scroll at " + w);
      }
    });
  });
});

test("with the helper (N9-B stop and resume): each execution has only its own records; the earlier receipt becomes this page's snapshot, never a check made now", { timeout: 300000 }, async t => {
  await withHelper(t, "b", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-b-" + process.pid;
    await withPage({ url: url + "#workbench", origin, lang: "en" }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 100 });
      await wbStopAt(h, 5);
      await h.until("st.wb.run.attribution && st.wb.run.attribution.status === 'verified'", "the first receipt");
      const one = await h.eval("({ id: st.wb.run.invocationId, n: st.wb.run.attribution.records.length, records: st.wb.run.attribution.records, done: st.wb.live.state.latest.jobsDone })");
      assert.equal(one.n, one.done, "a replay commits one record per position done");
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "the table");
      assert.deepEqual((await rows(h)).map(r => [r.id, r.attr]), [[one.id, one.n + " · verified"]]);
      await wbResume(h);
      await wbEnd(h);
      const two = await h.eval("({ id: st.wb.run.invocationId, records: st.wb.run.attribution.records, status: st.wb.run.attribution.status })");
      assert.notEqual(two.id, one.id);
      assert.equal(two.status, "verified");
      const L = await ledger();
      assert.deepEqual(ids(two.records), ids(L.readAttribution(join(repo, out), batch, two.id).records));
      assert.deepEqual(ids(one.records), ids(L.readAttribution(join(repo, out), batch, one.id).records), "the first execution's records stay its own in the ledger");
      assert.equal(new Set([...ids(one.records), ...ids(two.records)]).size, 200, "the two executions together are the batch, none twice");
      // The table: the first execution is this page's snapshot (the helper no longer reports it), the second verified now.
      await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 2 && !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-snapshot"), "both executions");
      const r = await rows(h);
      assert.deepEqual(r.map(x => [x.id, x.attr, x.key]), [[one.id, one.n + " · page snapshot", "snapshot"], [two.id, (200 - one.n) + " · verified", "verified"]]);
      assert.equal(r[0].tip, "A receipt this page read earlier, not a ledger check made now. The helper keeps only the last execution it started, and nothing across a restart, so it can no longer be asked about this one.");
      assert.deepEqual(await h.call(a => [wbExecAttr(a).live, wbExecAttr(a).key, wbExecAttr(a).why], one.id), [false, "snapshot", "gone"]);
      // The snapshot opened: said as this page's copy, with its time, its list headed as such.
      await openExec(h, 1);
      let p = await panel(h);
      assert.match(p.attr, new RegExp("^" + one.n + " · page snapshot A receipt this page read at \\d\\d:\\d\\d:\\d\\d: the helper then verified " + one.n + "\\. The helper keeps only the last execution it started, and nothing across a restart, so it can no longer be asked about this one\\. This snapshot is not a ledger check made now\\.$", "u"));
      assert.match(p.proc, /exited, exit code 0 · operator_stop\./u);
      assert.match(p.mineSub, /^this page's snapshot of \d\d:\d\d:\d\d$/u);
      assert.match(p.runsTitle, new RegExp("^Task attempts in this page's snapshot of \\d\\d:\\d\\d:\\d\\d \\(" + one.n + "\\)$", "u"));
      assert.equal(p.batch, "200/200", "the batch, cumulative, beside it");
      // The live one opened, all of its list shown: exactly its own records, none of the first execution's.
      await openExec(h, 2);
      await showAll(h);
      p = await panel(h);
      assert.equal(p.mine, String(200 - one.n));
      assert.deepEqual(p.runs.map(x => x.run).sort(), ids(two.records));
      assert.ok(!p.runs.some(x => one.records.some(y => y.runId === x.run)), "no record of the first execution in the second's list");
      // The folder read: the second's records are on its list, the first's are counted apart, not added together.
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await h.until(() => !!document.querySelector("#wb-exec-4 .wb-exec-split"), "the split");
      p = await panel(h);
      assert.equal(p.split, "Of the 200 records read from out: " + (200 - one.n) + " are on this execution's list, " + one.n + " are not (earlier or other executions, older material, or attribution not known).");
      assert.match(await h.text("#wb-4 .wb-batch-note"), new RegExp("^The batch dossier is batch " + batch + " in all: every file of it the page has read, earlier and other executions included; the records this execution clearly committed are listed only in the execution history\\.$", "u"));
    });
  });
});

test("with the helper (N9-B command line resume): the helper still reports its own execution; the command line's has no receipt, and the newest progress is never taken for it", { timeout: 300000 }, async t => {
  await withHelper(t, "c", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-c-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 100 });
      await wbStopAt(h, 5);
      await h.until("st.wb.run.attribution && st.wb.run.attribution.status === 'verified'", "the helper's receipt");
      const mine = await h.eval("({ id: st.wb.run.invocationId, n: st.wb.run.attribution.records.length, argv: st.wb.plans[st.wb.plans.length - 1].plan.command.argv })");
      // The rest by hand, from a command line, as a person would: the marker taken away, the plan's own run line.
      rmSync(join(repo, out, "stop", batch), { force: true });
      const { childEnv } = await import("./workbench-server.mjs");
      const cli = spawnSync(process.execPath, ["--import=" + pathToFileURL(join(repo, "scripts/test-network-guard.mjs")).href, ...mine.argv.slice(1), "--workbench"],
        { cwd: repo, env: childEnv(), encoding: "utf8", timeout: 180000 });
      assert.equal(cli.status, 0, cli.stderr);
      await h.until("!!st.wb.live.state && st.wb.live.state.phase === 'complete' && st.wb.live.state.invocations.length === 2", "the command line's end in the progress file", 300);
      const progress = await h.eval("st.wb.live.state.invocations.map(i => i.id)");
      assert.equal(progress[0], mine.id);
      // The helper still reports its own child, and its records only.
      const now = await h.eval("({ id: st.wb.run.invocationId, n: st.wb.run.attribution.records.length, status: st.wb.run.attribution.status, exit: st.wb.run.exitCode })");
      assert.deepEqual(now, { id: mine.id, n: mine.n, status: "verified", exit: 0 });
      const L = await ledger();
      assert.equal(L.readAttribution(join(repo, out), batch, progress[1]).records.length, 200 - mine.n, "the ledger holds the command line's records under its own execution");
      await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 2, "both rows");
      assert.deepEqual((await rows(h)).map(x => [x.id, x.attr, x.key, x.end]), [[mine.id, mine.n + " · verified", "verified", "operator stop"], [progress[1], "no receipt", "none", "complete"]]);
      // The run line stays the helper's run: its stop and its own count, not the batch's 200.
      assert.match(await h.text("#wb-4 .wb-run-line"), /^Offline replay stopped between jobs \(exit code 0 · operator_stop\)/u);
      assert.match(await h.text("#wb-4 .wb-run-exec"), new RegExp("^Execution " + mine.id.slice(0, 8) + ": " + mine.n + " · verified\\.", "u"));
      // The command line's execution: no receipt, no list, no number, nothing inferred from the progress it wrote.
      await openExec(h, 2);
      const p = await panel(h);
      assert.match(p.attr, /^no receipt This page has no helper receipt for this execution\. .*The page infers nothing it committed from progress, time, folders or a batch of the same id\.$/u);
      assert.match(p.proc, /^No process facts on this page/u);
      assert.match(p.prog, new RegExp("^Done " + mine.n + " → 200 · took .* · complete\\.", "u"));
      assert.deepEqual([p.mine, p.mineSub, p.batch, p.runsTitle, p.cols], ["—", "no receipt, nothing inferred", "200/200", null, 0]);
      assert.equal(p.noList, "No receipt, so no records listed: the page does not infer from progress or folders what this execution committed.");
      // The helper's execution against the folder read: its own records on the list, the command line's apart.
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await openExec(h, 1);
      await h.until(() => !!document.querySelector("#wb-exec-4 .wb-exec-split"), "the split");
      assert.equal((await panel(h)).split, "Of the 200 records read from out: " + mine.n + " are on this execution's list, " + (200 - mine.n) + " are not (earlier or other executions, older material, or attribution not known).");
    });
  });
});

test("with the helper (N9-B same batch id): two folders hold records of the same ids; an execution shows record contents only from the folder that holds its progress", { timeout: 300000 }, async t => {
  await withHelper(t, "d", async ({ url, origin, rel, saved }) => {
    const one = rel + "/one", two = rel + "/two", batch = "n9b-d-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbStart(h, saved, { out: one, batch, repeats: 2 });
      await wbEnd(h);
      const first = await h.eval("({ id: st.wb.run.invocationId, records: st.wb.run.attribution.records })");
      await wbStart(h, saved, { out: two, batch, repeats: 2 });
      await h.until(o => st.wb.run && st.wb.run.out === o && st.wb.run.state === "exited" && !!st.wb.live.state && st.wb.live.state.phase === "complete", "the run in two", 400, [two]);
      const second = await h.eval("({ id: st.wb.run.invocationId, records: st.wb.run.attribution.records })");
      assert.notEqual(second.id, first.id);
      // Core derives run ids from the batch and the position: the two folders hold records of the same ids.
      assert.deepEqual(ids(second.records), ids(first.records));
      // Folder one is read while the helper follows folder two: two's execution takes nothing from one.
      await loadFolder(h, folderFiles(one), "one");
      await h.eval("setView('workbench'); true");
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "the table");
      assert.deepEqual((await rows(h)).map(x => [x.id, x.attr]), [[second.id, "4 · verified"]], "the plate follows folder two: one execution, its own");
      await openExec(h, 1);
      let p = await panel(h);
      assert.equal(p.cols, 4, "no record contents from folder one");
      assert.match(p.where, new RegExp("no such folder is read yet \\(" + two + "\\)", "u"));
      assert.equal(p.split, "No folder holding this execution's progress is read, so the records read are not checked against its list.");
      assert.equal(p.read, "4", "the page did read four records of this batch id, from folder one");
      // Both folders read, folder one first: the page's copy of each id is folder one's, said as from there, never this
      // execution's; the folder holding this execution's progress is named.
      await loadFolder(h, [...folderFiles(one, "both/one"), ...folderFiles(two, "both/two")], "both");
      await h.eval("setView('workbench'); true");
      await h.until(() => document.querySelectorAll("#wb-exec-4 .wb-exec-table tbody tr td:nth-child(5)").length === 4, "the record column");
      p = await panel(h);
      assert.ok(p.runs.every(x => x.rec === "the record of this id on the page is from both/one, not taken as this execution's"), JSON.stringify(p.runs));
      assert.equal(p.where, "Record contents from both/two: the folder read on this page that holds this execution's progress.");
      assert.equal(p.split, "None of the 4 records of this batch read on the page comes from both/two (the folder that holds this execution's progress), so none is checked against its list.");
      // Folder one's progress picked by hand: its execution is the first one, this page's snapshot, never the second.
      const i = await h.call(() => st.wb.streams.findIndex(s => s.path.startsWith("both/one/")));
      await h.call(k => { st.wb.streamSel = k; st.wb.execSel = null; renderWorkbenchLive(); return true; }, i);
      await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 1, "folder one's table");
      assert.deepEqual((await rows(h)).map(x => [x.id, x.attr]), [[first.id, "4 · page snapshot"]]);
      await openExec(h, 1);
      p = await panel(h);
      assert.equal(p.where, "Record contents from both/one: the folder read on this page that holds this execution's progress.");
      assert.ok(p.runs.every(x => /Open conversation$/u.test(x.rec)));
    });
  });
});

test("with the helper (N9-B old data and a restarted helper): a ledger without attribution says unknown, never zero, at once; later executions own only theirs; a new helper has no receipts", { timeout: 300000 }, async t => {
  await withHelper(t, "e", async ({ url, origin, rel, saved, state }) => {
    const out = rel + "/out", batch = "n9b-e-" + process.pid;
    let one;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 100 });
      await wbStopAt(h, 5);
      await h.until("st.wb.run.attribution && st.wb.run.attribution.status === 'verified'", "the receipt");
      one = await h.eval("({ id: st.wb.run.invocationId, n: st.wb.run.attribution.records.length })");
      // Old data, on purpose: the ledger's attribution tables dropped, as in a ledger written before N9-A (Codex's own
      // test does the same). The helper's next answer is unknown, and the page says so at once: the verified answer it
      // read a moment ago is not kept in its place.
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(join(repo, out, ".premium.sqlite"));
      try { db.exec("DROP TABLE run_owners; DROP TABLE invocations"); } finally { db.close(); }
      await h.until("st.wb.run.attribution.status === 'unknown'", "the helper's unknown", 100);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-unknown"), "unknown in the table");
      assert.deepEqual((await rows(h)).map(x => [x.id, x.attr]), [[one.id, "not verified"]]);
      assert.match(await h.text("#wb-4 .wb-run-exec"), new RegExp("^Execution " + one.id.slice(0, 8) + ": not verified\\.", "u"));
      await openExec(h, 1);
      let p = await panel(h);
      assert.deepEqual([p.mine, p.mineSub, p.cols, p.runsTitle], ["—", "not verified, not zero", 0, null]);
      assert.match(p.attr, /^not verified The helper's receipt at .* says unknown and lists no record: .* It is not zero commits; the page reads it again as it polls\.$/u);
      assert.equal(p.noList, "Attribution not verified, so no records listed. It is not zero commits.");
      // Resumed through the helper: the new execution owns only the records it committed.
      await wbResume(h);
      await wbEnd(h);
      const two = await h.eval("({ id: st.wb.run.invocationId, records: st.wb.run.attribution.records, status: st.wb.run.attribution.status })");
      assert.equal(two.status, "verified");
      assert.equal(two.records.length, 200 - one.n);
      assert.deepEqual(ids(two.records), ids((await ledger()).readAttribution(join(repo, out), batch, two.id).records));
      await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 2 && !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "both rows");
      assert.deepEqual((await rows(h)).map(x => [x.id, x.attr]), [[one.id, "not verified · page snapshot"], [two.id, (200 - one.n) + " · verified"]]);
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await openExec(h, 2);
      await h.until(() => !!document.querySelector("#wb-exec-4 .wb-exec-split"), "the split");
      assert.equal((await panel(h)).split, "Of the 200 records read from out: " + (200 - one.n) + " are on this execution's list, " + one.n + " are not (earlier or other executions, older material, or attribution not known).");
    });
    // The helper restarted (on purpose): a new helper keeps no child, a new page has no receipts. The folder read shows
    // both executions without one, and says why.
    await state.helper.wb.close();
    state.helper = await startHelper();
    await withPage({ url: state.helper.url + "#workbench", origin: state.helper.origin }, async h => {
      await h.until("!!(st.wb && st.wb.helper && st.wb.helper.hello)", "the new helper");
      assert.deepEqual(await h.eval("st.wb.run"), { state: "idle" });
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 2, "the folder's executions");
      assert.deepEqual((await rows(h)).map(x => x.attr), ["no receipt", "no receipt"]);
      await openExec(h, 2);
      const p = await panel(h);
      assert.match(p.attr, /^no receipt This page has no helper receipt for this execution\. So it is for a command line run, one from before this page opened or the helper restarted, and one by an older Core/u);
      assert.deepEqual([p.mine, p.cols], ["—", 0]);
    });
  });
});

test("with the helper (N9-B missing IPC): with the channel to its child broken, the helper names no execution; the page names none either and infers nothing", { timeout: 300000 }, async t => {
  await withHelper(t, "f", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-f-" + process.pid;
    // On purpose: Core's receipt is lost on the way. Every child the helper starts keeps its IPC channel, but the
    // helper's listener for its message is never attached, so the message Core sends finds no one (Core runs on and
    // exits as ever). The helper and Core are this checkout's, unchanged. (Closing the channel from the helper's side
    // instead would also stop Node from ever emitting the child's "close", which the helper waits for.)
    const real = childProcess.spawn;
    childProcess.spawn = (...args) => {
      const p = real(...args), once = p.once;
      p.once = function (event, fn) { return event === "message" ? this : once.call(this, event, fn); };
      return p;
    };
    syncBuiltinESMExports();
    try {
      await withPage({ url: url + "#workbench", origin }, async h => {
        await wbStart(h, saved, { out, batch, repeats: 100 });
        await h.until("st.wb.run && st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 3)", "the run", 300);
        assert.equal(await h.text("#wb-4 .wb-run-exec"), "Execution not registered yet: the helper has no execution id from Core so far.");
        await wbEnd(h);
        const run = await h.eval("({ id: st.wb.run.invocationId, a: st.wb.run.attribution, exit: st.wb.run.exitCode, progress: st.wb.live.state.invocations.map(i => i.id) })");
        assert.deepEqual([run.id, run.a, run.exit, run.progress.length], [null, { status: "unknown", records: [] }, 0, 1]);
        // Core did register it: the ledger knows the execution the helper never heard of.
        assert.equal((await ledger()).readAttribution(join(repo, out), batch, run.progress[0]).records.length, 200);
        await h.until(() => document.querySelectorAll("#wb-4 > .wb-inv-box tbody tr").length === 1, "the row");
        assert.deepEqual((await rows(h)).map(x => x.attr), ["no receipt"], "the progress file's only execution is not taken for the child's");
        assert.equal(await h.text("#wb-4 .wb-run-exec"), "The helper got no execution id for this start (Core registered no execution, or the channel carrying it broke): what it committed cannot be said, and the page infers nothing from progress, time or folders.");
        assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-exec-go')"), false, "no way to an execution from the run line");
        await openExec(h, 1);
        assert.deepEqual(await h.call(() => [document.querySelector("#wb-exec-4 .wb-exec-this .rf-num").textContent, document.querySelectorAll("#wb-exec-4 .wb-exec-table").length]), ["—", 0]);
        // The output folder read holds the progress; without a receipt the page cannot tie it to this run.
        await loadFolder(h, folderFiles(out), "out");
        await h.eval("setView('workbench'); true");
        await h.until(() => !!document.querySelector("#wb-4 .wb-load-miss"), "the run line's word on the folder");
        assert.equal(await h.text("#wb-4 .wb-load-miss"), "No execution receipt: the page cannot tell whether the folder read is this run's output.");
      });
    } finally {
      childProcess.spawn = real;
      syncBuiltinESMExports();
    }
  });
});

test("with the helper (N9-B verified zero): an execution stopped before its first job is a verified zero, said as zero; only the contract's verified confirms anything", { timeout: 300000 }, async t => {
  await withHelper(t, "g", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-g-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await h.until("!!(st.wb && st.wb.suggest && st.wb.base) && !!document.querySelector('#wb-setup-actions .btn-primary')", "the workbench's form", 200);
      await h.pick("#wb-f-out", out);
      await h.fill("#wb-v-batch", batch);
      await h.fill("#wb-v-repeats", "2");
      await h.click("#wb-setup-actions .btn-primary");
      await h.until("st.wb.plans.length > 0 && !st.wb.busy && st.wb.plans[st.wb.plans.length - 1].canRun === true", "Core's plan", 200);
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
      await h.click("#wb-4 .wb-confirm");
      // The stop marker put down after the confirmation (the helper's own request): Core stops before the first job.
      await h.call(async (o, b) => { await wbApi("POST", "/api/stop", { out: o, batch: b }); return true; }, out, batch);
      await h.call(async () => { const e = st.wb.plans[st.wb.plans.length - 1]; await wbLaunch(e, wbFormNow()); return true; });
      await h.until("st.wb.run && st.wb.run.state === 'exited' && st.wb.run.attribution.status === 'verified'", "the end", 300);
      assert.deepEqual(await h.eval("[st.wb.run.attribution.records, st.wb.run.exitCode, !!st.wb.run.invocationId]"), [[], 0, true]);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "the row");
      assert.deepEqual((await rows(h)).map(x => x.attr), ["0 · verified"]);
      await openExec(h, 1);
      const p = await panel(h);
      assert.equal(p.mine, "0");
      assert.match(p.attr, /^0 · verified At .* this execution committed no record \(a verified zero, as when it stopped before the first job or skipped every one\)\.$/u);
      assert.equal(await h.text("#wb-exec-4 .wb-exec-runs > p"), "Verified: no record.");
      // The page reads attribution exactly as the contract writes it: anything but verified is unknown, never zero.
      const r = "run-" + "a".repeat(64), s = "run-" + "b".repeat(64);
      assert.deepEqual(await h.call((x, y) => [
        wbAttribution({ status: "verified", records: [] }),
        wbAttribution({ status: "unknown", records: [{ logicalRunId: x, runId: x }] }),
        wbAttribution({ status: "verified", records: [{ logicalRunId: x, runId: y }] }),
        wbAttribution({ status: "verified", records: [{ logicalRunId: x, runId: y, restartOf: x }] }),
        wbAttribution({ status: "Verified", records: [] }), wbAttribution(null), wbAttribution({ status: "verified" })], r, s),
      [{ status: "verified", records: [] }, { status: "unknown", records: [] }, { status: "unknown", records: [] },
        { status: "verified", records: [{ logicalRunId: r, runId: s, restartOf: r }] }, { status: "unknown", records: [] }, { status: "unknown", records: [] }, { status: "unknown", records: [] }]);
    });
  });
});

// R01 (GPT's integration review): a receipt is a check made now only while a view that reads the run reads it, the
// helper answers and its last read is younger than WB_LIVE_MS. Visible attribution words, anywhere on the page.
const shownAttr = h => h.call(() => [...document.querySelectorAll(".wb-attr, .wb-exec-attr")].filter(n => n.getClientRects().length)
  .map(n => [...n.classList].find(c => c.startsWith("wb-attr-")).slice(8)));
test("with the helper (R01, receipt freshness): current only while the workbench reads the run; in the dossier past the receipt's validity, with a read that hangs, or the helper gone, this page's snapshot", { timeout: 300000 }, async t => {
  await withHelper(t, "h", async ({ url, origin, rel, saved, state }) => {
    const out = rel + "/out", batch = "n9b-h-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 2 });
      await wbEnd(h);
      const id = await h.eval("st.wb.run.invocationId"), id8 = id.slice(0, 8), ms = await h.eval("WB_LIVE_MS");
      assert.ok(ms >= 5000 && ms <= 15000, "a validity of a few polls: " + ms);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "verified now");
      assert.deepEqual((await rows(h)).map(x => x.attr), ["4 · verified"]);
      // The folder read, so the batch dossier can be opened from the execution.
      await loadFolder(h, folderFiles(out), "out");
      await h.eval("setView('workbench'); true");
      await openExec(h, 1);
      await h.until(() => !!document.querySelector("#wb-exec-4 .wb-exec-batch-dossier") && !!document.querySelector("#wb-exec-4 .wb-attr-verified"), "the dossier button");
      // Into the dossier: the page asks the helper nothing there, so nothing on it is a check made now, at once.
      await h.click("#wb-exec-4 .wb-exec-batch-dossier");
      await h.until(e => st.view === "dossier" && st.dossier && st.dossier.id === e, "the dossier", 100, ["premium/" + batch]);
      const limit = new RegExp("^Opened from execution 1 \\(" + id8 + ", 4 · page snapshot, read at \\d\\d:\\d\\d:\\d\\d\\): this is the cumulative dossier", "u");
      const dossier = async () => {
        assert.match(await h.text(".dos-head .dos-limits li"), limit);
        await h.eval("goChapter('execution'); true");
        await h.until(() => !!document.querySelector("#dos-execution .de-exec"), "chapter VI");
        assert.match(await h.text("#dos-execution .de-exec"), new RegExp("^" + id8 + " · 4 · page snapshot, read at \\d\\d:\\d\\d:\\d\\d Open in the workbench$", "u"));
        assert.equal(await h.call(() => document.querySelector("#dos-execution .de-exec .wb-attr").getAttribute("data-tip")),
          "A receipt this page read earlier, not a ledger check made now. The page asks the helper only while the workbench or the new evaluation follows the run; here it asks nothing.");
        assert.deepEqual(await shownAttr(h), ["snapshot"], "no attribution on screen is current");
        assert.deepEqual(await h.call(x => { const a = wbExecAttr(x); return [a.key, a.live, a.why]; }, id), ["snapshot", false, "away"]);
      };
      await dossier();
      // Staying in the dossier past the receipt's validity: still nothing current, drawn again or not, and the
      // workbench's polling has stopped.
      await sleep(ms + 1500);
      assert.deepEqual(await h.eval(`[st.view, st.wb.polling, Date.now() - st.wb.runAt > ${ms}]`), ["dossier", false, true]);
      await dossier();
      await h.eval("render(); true");
      await dossier();
      // Back to the workbench: the first drawing finds the last read too old (a snapshot, "stale"), never the
      // dossier-time receipt as current; the polling's first read makes it current again.
      assert.deepEqual(await h.call(x => {
        document.querySelector("#dos-execution .de-exec-go").click();
        const a = wbExecAttr(x), td = document.querySelector("#wb-4 > .wb-inv-box td.wb-attr");
        return [st.view, a.key, a.why, td && td.textContent];
      }, id), ["workbench", "snapshot", "stale", "4 · page snapshot"]);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified") && Date.now() - st.wb.runAt < 3000, "current again after a fresh read", 100);
      assert.deepEqual((await rows(h)).map(x => x.attr), ["4 · verified"]);
      // A read that hangs (on purpose: the page's GET /api/run never answers, the helper itself is fine): no error, no
      // newer read, and once the last read is WB_LIVE_MS old the receipt is drawn again as a snapshot ("stale").
      await h.call(() => {
        const real = window.fetch;
        window.n9Real = real; window.n9Hung = [];
        window.fetch = (u, o) => (String(u) === "/api/run" && (!o || o.method === "GET") ? new Promise((_, no) => window.n9Hung.push(no)) : real(u, o));
        return true;
      });
      await h.until("window.n9Hung.length === 1", "a read that hangs", 100);
      const hungAt = await h.eval("st.wb.runAt");
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-snapshot"), "the receipt past its validity", Math.ceil((ms + 4000) / 150));
      assert.ok(await h.eval(`Date.now() - ${hungAt} >= ${ms}`), "not before its validity ended");
      assert.deepEqual(await h.eval("[window.n9Hung.length, st.wb.helper.error]"), [1, null], "no newer read, no error: time alone");
      let r = (await rows(h))[0];
      assert.deepEqual([r.attr, r.tip], ["4 · page snapshot", "A receipt this page read earlier, not a ledger check made now. The helper has not answered for more than " + ms / 1000 + " s."]);
      assert.match(await h.text("#wb-4 .wb-run-exec"), new RegExp("^Execution " + id8 + ": 4 · page snapshot\\.", "u"));
      let p = await panel(h);
      assert.match(p.attr, /^4 · page snapshot A receipt this page read at \d\d:\d\d:\d\d: the helper then verified 4\. The helper has not answered for more than \d+ s\. This snapshot is not a ledger check made now\.$/u);
      assert.deepEqual(await shownAttr(h), ["snapshot", "snapshot"], "table and card");
      // The hung read fails (as a broken connection would): the helper is unreachable for the page, still a snapshot;
      // the next read answers and the receipt is current again.
      await h.call(() => { window.fetch = window.n9Real; window.n9Hung.forEach(no => no(new TypeError("Failed to fetch"))); return true; });
      await h.until(x => { const a = wbExecAttr(x); return a.key === "snapshot" && a.why === "helper"; }, "the helper not reached", 100, [id]);
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "current again", 100);
      // The helper gone (closed on purpose): the next read fails, and the receipt is this page's snapshot at once.
      await state.helper.wb.close();
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-snapshot"), "the helper gone", 100);
      r = (await rows(h))[0];
      assert.deepEqual([r.attr, r.tip], ["4 · page snapshot", "A receipt this page read earlier, not a ledger check made now. The helper cannot be reached now."]);
      p = await panel(h);
      assert.match(p.attr, /^4 · page snapshot A receipt this page read at \d\d:\d\d:\d\d: the helper then verified 4\. The helper cannot be reached now\. This snapshot is not a ledger check made now\.$/u);
      assert.equal(p.mine, "4", "the count it then verified, said as the snapshot's");
      assert.match(p.mineSub, /^this page's snapshot of \d\d:\d\d:\d\d$/u);
    });
  });
});

// R02 (GPT's integration review): attribution.records is read strictly. Run ids are strings of the contract's shape
// (no array or object that prints as one), records carry only the contract's keys, and the list rises strictly by run
// id as the helper gives it, so a run id twice makes the whole answer unknown, never a count with it twice.
test("with the helper (R02, strict records): ids that are not strings, other keys, a run id twice or out of order make the answer unknown, never counted", { timeout: 300000 }, async t => {
  await withHelper(t, "i", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", batch = "n9b-i-" + process.pid;
    await withPage({ url: url + "#workbench", origin }, async h => {
      // The function on its own: each counter-example against one well-formed answer.
      const a = "run-" + "a".repeat(64), b = "run-" + "b".repeat(64), c = "run-" + "c".repeat(64);
      const good = [{ logicalRunId: a, runId: a }, { logicalRunId: a, runId: c, restartOf: a }];
      const bad = {
        "runId as an array": [{ logicalRunId: a, runId: [a] }],
        "logicalRunId as an array": [{ logicalRunId: [a], runId: a }],
        "restartOf as an array": [{ logicalRunId: a, runId: c, restartOf: [a] }],
        "runId as an array, logical too": [{ logicalRunId: [a], runId: [a] }],
        "a run id twice": [{ logicalRunId: a, runId: a }, { logicalRunId: a, runId: a }],
        "a run id twice, apart": [{ logicalRunId: a, runId: a }, { logicalRunId: b, runId: b }, { logicalRunId: a, runId: a }],
        "out of order": [{ logicalRunId: b, runId: b }, { logicalRunId: a, runId: a }],
        "another key": [{ logicalRunId: a, runId: a, note: "x" }],
        "restartOf null": [{ logicalRunId: a, runId: a, restartOf: null }],
        "a restart without restartOf": [{ logicalRunId: a, runId: c }],
        "restartOf on a first attempt": [{ logicalRunId: a, runId: a, restartOf: b }],
        "a record as an array": [[a, a]],
        "a record null": [null],
        "a number": [{ logicalRunId: a, runId: 7 }],
        "upper case": [{ logicalRunId: a.toUpperCase(), runId: a.toUpperCase() }],
      };
      const got = await h.call((g, list) => [wbAttribution({ status: "verified", records: g }),
        ...Object.values(list).map(x => wbAttribution({ status: "verified", records: x })),
        wbAttribution([{ status: "verified", records: [] }]), wbAttribution({ status: ["verified"], records: [] })], good, bad);
      assert.deepEqual(got[0], { status: "verified", records: [{ logicalRunId: a, runId: a, restartOf: null }, { logicalRunId: a, runId: c, restartOf: a }] });
      Object.keys(bad).forEach((k, i) => assert.deepEqual(got[i + 1], { status: "unknown", records: [] }, k));
      assert.deepEqual(got.slice(-2), [{ status: "unknown", records: [] }, { status: "unknown", records: [] }], "an answer as an array, a status as an array");
      // Through the real helper: its answer changed on its way to the page (on purpose, in this test only) into a list
      // with a run id twice, then one whose ids are arrays. Each is unknown: no count, no list, not zero; the ledger
      // keeps its 4. With the helper's own answer back, 4 verified, never 8.
      await wbStart(h, saved, { out, batch, repeats: 2 });
      await wbEnd(h);
      const id = await h.eval("st.wb.run.invocationId");
      await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "verified");
      assert.equal((await ledger()).readAttribution(join(repo, out), batch, id).records.length, 4);
      const twist = how => h.call(k => {
        if (!window.n9Real) window.n9Real = window.fetch;
        const real = window.n9Real;
        window.fetch = !k ? real : async (u, o) => {
          const r = await real(u, o);
          if (String(u) !== "/api/run") return r;
          const v = await r.json();
          const recs = v.attribution && v.attribution.records;
          if (Array.isArray(recs) && recs.length) {
            if (k === "twice") v.attribution.records = [recs[0], ...recs];
            if (k === "arrays") v.attribution.records = recs.map(x => ({ ...x, runId: [x.runId], logicalRunId: [x.logicalRunId] }));
          }
          return new Response(JSON.stringify(v), { status: r.status, headers: { "content-type": "application/json" } });
        };
        return true;
      }, how);
      await openExec(h, 1);
      for (const how of ["twice", "arrays"]) {
        await twist(how);
        await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-unknown"), "unknown: " + how, 100);
        assert.deepEqual((await rows(h)).map(x => x.attr), ["not verified"], how);
        const p = await panel(h);
        assert.deepEqual([p.mine, p.mineSub, p.cols, p.runsTitle], ["—", "not verified, not zero", 0, null], how);
        assert.equal(p.noList, "Attribution not verified, so no records listed. It is not zero commits.", how);
        assert.deepEqual(await h.call(k => { const rs = st.wb.run.attribution.records; return [k === "twice" ? rs.length === 5 && rs[0].runId === rs[1].runId : Array.isArray(rs[0].runId), wbExecAttr(st.wb.run.invocationId).n]; }, how),
          [true, null], how + ": the twisted answer reached the page and was not counted");
        await twist(null);
        await h.until(() => !!document.querySelector("#wb-4 > .wb-inv-box td.wb-attr-verified"), "verified again", 100);
        assert.deepEqual((await rows(h)).map(x => x.attr), ["4 · verified"]);
      }
    });
  });
});

test("every word of the executions exists in both languages, and none of them is left as a key", () => {
  const words = readFileSync(join(here, "app/01-words.js"), "utf8");
  const T = new Function(words.replace(/^"use strict";/mu, "") + "\nreturn T;")();
  const src = readFileSync(join(here, "app/11-workbench.js"), "utf8") + readFileSync(join(here, "app/16-dossier.js"), "utf8");
  const keys = new Set([...src.matchAll(/\bt\("((?:wbExec|wbInv|wbRunExec|deExec|limFrom|wbLoadNoReceipt)\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  const states = ["verified", "running", "unknown", "snapshot", "snapshotUnknown", "none"];
  for (const k of [...states.flatMap(x => ["wbExecCell_" + x, "wbExecTip_" + x, "wbExecAttr_" + x]), "wbExecAttr_verified0", "wbExecAttr_snapshot0",
    ...["gone", "away", "helper", "stale"].map(x => "wbExecWhy_" + x),
    "wbExecThisSub_none", "wbExecThisSub_unknown", "wbExecNoList_none", "wbExecNoList_unknown"]) keys.add(k);
  assert.ok(keys.size > 70, "the executions' words are found: " + keys.size);
  for (const lang of ["zh", "en"]) assert.deepEqual([...keys].filter(k => !(k in T[lang])), [], lang + ": every word");
  // The two languages say the same things: the same placeholders in each word.
  const holes = s => [...String(s).matchAll(/\{(\w+)\}/gu)].map(m => m[1]).sort().join();
  assert.deepEqual([...keys].filter(k => holes(T.zh[k]) !== holes(T.en[k])), [], "the same placeholders");
});
