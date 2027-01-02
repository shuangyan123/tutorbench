// TutorEval in the new evaluation, joined to the real helper and Core (OBS-002 B9-B on Codex's B9-A contract v1,
// app/23-protocols.js and tutoreval.js), in a real browser: Chrome or Chromium over CDP, the page served by
// workbench-server.mjs over this checkout, Core from dist, a synthetic corpus written under artifacts/ (removed after,
// with every runs/tutor-eval/<plan hash>/ folder the tests made). No model is called and no paid API is reached.
//
// - The four ways to choose cases, each sent as the contract asks and planned by Core, its plan hash worked out again.
// - A normal run: one confirmed start, the progress, completion, the result claimed only by its bytes, the ledger, the
//   plan file and the helper's own check; then read as TutorEval's alone (case runs, unscored, no overall score, no 0),
//   with Premium's numbers, the catalogue's Premium entries and the evidence packs untouched.
// - A stop between tasks, and a run again from zero: a new attempt, a new plan, a new confirmation, the old output kept.
// - One run at a time per helper, both ways round (the page's own gates and the helper's run_busy).
// - Materials that change after the plan (plan_changed), a second press or confirmation (one start only), a plan
//   withdrawn by any change.
// - A result tampered with or of another run, a ledger or plan file changed, a request that times out (its late
//   answer never read, the start never retried), answers out of contract, the helper losing the run or its files.
// - B9 R01: a result whose scores do not follow Core's scoring rules, even with a receipt that names its bytes: never
//   claimed, and refused by the folder import too, so it reaches neither the catalogue nor a dossier.
// - B9 R02: a result whose case runs do not hold together by Core's rules (GPT's record copied over another, a case
//   and run twice, a run number past runsPerCase, counts that are not the records', failure signals Core would not
//   count): never claimed, never read from a folder, never in the catalogue or a dossier; the folder's legal results
//   beside them read as before.
// - B9 G13: a result in the old format (no scoring provenance) whose overall or category score has no source (every
//   case run in error, or an evaluator version that left a run with an error unscored): never claimed, never read
//   from a folder; a legal one reads with its own numbers, said to be unchecked, and Codex's 72 changes to the sample
//   read exactly as the new Core reads them.
//
// The helper's task boundary yields with node:timers/promises setImmediate; tests that need a run to last swap it in
// this process for a short timer (module.syncBuiltinESMExports), so the helper's and Core's code are the shipped code.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and `npm run build`. Run by the
// quality CI job.
/* global document, Event, Response, catalogueNow, openDossier, structuredClone, fetch, neProto, setTimeout, st, teRedraw, teStart, wbGate, wbState, window, workbenchConnect */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
await import("./sample/instruments-sample.js");
const SAMPLE = globalThis.OBSERVATORY_INSTRUMENTS_SAMPLE;
const repo = resolve(here, "../..");
const sleep = ms => new Promise(done => setTimeout(done, ms));
const built = () => existsSync(join(repo, "dist/src/runner/tutor-eval-offline.js"));

// The helper's task boundary, slowed on request.
const timers = createRequire(import.meta.url)("node:timers/promises");
const immediate = timers.setImmediate;
let SLOW = 0;
timers.setImmediate = (value, options) => (SLOW ? new Promise(done => setTimeout(() => done(value), SLOW)) : immediate(value, options));
syncBuiltinESMExports();

// ---------- the helper, a corpus, a page ----------
async function corpusOf(ids, runs, text) {
  const { deriveTutorResponseId } = await import("../../dist/src/corpus/identity.js");
  const { loadTutorEvalDataset } = await import("../../dist/src/datasets/index.js");
  const dataset = await loadTutorEvalDataset();
  const base = { schemaVersion: 1, corpusId: "observatory-synthetic", corpusVersion: "1", datasetId: dataset.id, datasetVersion: dataset.version, coverage: "partial", runsPerCase: runs,
    tutor: { provider: "review_workspace", model: "synthetic", promptVersion: "1" }, createdAt: "2026-12-21T00:00:00.000Z", provenance: "review_workspace" };
  const all = ids ?? dataset.cases.slice(0, 4).map(c => c.id);
  const responses = all.flatMap(caseId => Array.from({ length: runs }, (_, i) => {
    const caseVersion = dataset.cases.find(c => c.id === caseId).version, runIndex = i + 1;
    return { schemaVersion: 1, responseId: deriveTutorResponseId({ ...base, caseId, caseVersion, runIndex }), caseId, caseVersion, runIndex, responseText: text, provenance: base.provenance };
  }));
  return { bytes: JSON.stringify({ ...base, responses }), ids: all };
}
async function withHelper(t, { cases = null, runs = 2, lang = "en", slow = 0 } = {}, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const { createWorkbench } = await import("./workbench-server.mjs");
  const file = "observatory-b9b-" + randomUUID().slice(0, 8) + ".json", source = join(repo, "artifacts", file);
  const corpus = await corpusOf(cases, runs, "Synthetic response written for the Observatory's own test.");
  mkdirSync(dirname(source), { recursive: true });
  writeFileSync(source, corpus.bytes);
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen(), origin = url.replace(/\/$/u, "");
  const outputs = new Set(), extra = [];
  const api = async (method, path, body) => {
    const r = await fetch(origin + path, { method, headers: { "x-observatory-token": wb.token, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, v: await r.json() };
  };
  let closed = false;
  SLOW = slow;
  try {
    await withPage({ url: url + "#new?proto=tutoreval", origin, lang }, async h => {
      await h.until(() => !!wbState().helper && !!wbState().helper.hello && !!document.getElementById("te-1"), "the helper and TutorEval's plates", 150);
      h.outputs = outputs;
      await run({ h, wb, url, origin, api, file, source, corpus, outputs, extra, dir: hash => join(repo, "runs/tutor-eval", hash), close: async () => { if (!closed) { closed = true; await wb.close(); } } });
    });
  } finally {
    SLOW = 0;
    if (!closed) await wb.close();
    rmSync(source, { force: true });
    for (const d of outputs) rmSync(d, { recursive: true, force: true });
    for (const p of extra) rmSync(join(repo, p), { recursive: true, force: true });
    for (const d of [join(repo, "runs/tutor-eval"), join(repo, "runs/workbench/configs"), join(repo, "runs/workbench")]) try { rmdirSync(d); } catch { /* not empty, or not there */ }
  }
}
// Every request the page makes, in order: { method, url, body }; no request may leave for another origin.
async function withPage({ width = 1440, height = 900, lang = "en", url, origin }, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [], requests = [];
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent") {
        const u = m.params.request.url;
        requests.push({ method: m.params.request.method, url: u, path: u.startsWith(origin) ? u.slice(origin.length) : u, body: m.params.request.postData ?? null });
        if (!/^(data|blob):/u.test(u) && !u.startsWith(origin)) external.push(u);
      }
      return false;
    }, "requests", 900000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 900000).promise.catch(() => {});
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-lang", ${JSON.stringify(lang)}); } catch {}` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    const h = {
      page, errors, requests,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: async id => { assert.ok(await page.call(i => { const n = document.getElementById(i); if (!n) return false; n.click(); return true; }, id), "on the page: #" + id); await sleep(80); },
      fill: async (id, value) => {
        assert.ok(await page.call((i, v) => { const n = document.getElementById(i); if (!n) return false; n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, id, value), "#" + id);
        await sleep(80);
      },
      until: async (fn, label, tries = 100, args = []) => {
        for (let i = 0; i < tries; i++) { if (await page.call(fn, ...args)) return; await sleep(100); }
        assert.fail("waited for " + label + ": " + JSON.stringify(await page.call(() => st.te && { run: st.te.run && { state: st.te.run.state, error: st.te.run.error }, plan: !!st.te.plan, note: st.te.note, result: st.te.result && st.te.result.state })));
      },
      text: id => page.call(i => { const n = document.getElementById(i); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, id),
      calls: op => requests.filter(r => r.method === "POST" && r.path === "/api/tutor-eval/" + op),
      // The three files of a run (or any paths), handed to one of Plate V's file inputs as a person would pick them.
      pick: async (paths, input = "te-files") => {
        // A claimed result takes the pickers away; a test that picks again clears it first.
        await page.call(() => { st.te.result = null; teRedraw(); return true; });
        const { result } = await page.send("Runtime.evaluate", { expression: `document.getElementById(${JSON.stringify(input)})` });
        assert.ok(result.objectId, "#" + input);
        await page.send("DOM.setFileInputFiles", { objectId: result.objectId, files: paths });
        await h.until(() => !!st.te.result && st.te.result.state !== "checking", "the result read");
        return page.call(() => ({ state: st.te.result.state, checks: st.te.result.checks.map(c => c.k + ":" + (c.ok ? "ok" : "bad")) }));
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

// ---------- the page's steps, as a person takes them ----------
async function setForm(h, { file, way = "all", cases = null, limit = null, attempt = null }) {
  if (file !== undefined && (await h.eval("st.te.form.file")) !== file) await h.fill("te-file", file);
  if ((await h.eval("st.te.form.way")) !== way) await h.click("te-way-" + way);
  if (cases) await h.fill("te-cases", cases.join("\n"));
  if (limit !== null) await h.fill("te-limit", String(limit));
  if (attempt !== null) await h.fill("te-attempt", String(attempt));
}
async function makePlan(h) {
  await h.click("te-make");
  await h.until(() => !st.te.busy && ((!!st.te.plan && st.te.plan.hash !== "checking") || !!st.te.note), "a plan");
  return h.call(() => (st.te.plan ? { planId: st.te.plan.planId, hash: st.te.plan.hash, plan: st.te.plan.plan } : { note: st.te.note }));
}
async function confirm(h) {
  for (const k of ["plan", "judge", "output", "offline"]) if (!(await h.call(i => document.getElementById(i).checked, "te-rev-" + k))) await h.click("te-rev-" + k);
  await h.click("te-confirm");
  assert.ok(await h.eval("!!document.getElementById('te-confirmed')"), "confirmed");
}
async function start(h, outputs) {
  await h.click("te-start");
  await h.until(() => !!st.te.run && st.te.run.state !== "starting", "the start's answer");
  const run = await h.call(() => ({ state: st.te.run.state, planHash: st.te.run.planHash, invocationId: st.te.run.invocationId, error: st.te.run.error }));
  outputs.add(join(repo, "runs/tutor-eval", run.planHash));
  return run;
}
const until = (h, state, tries = 150) => h.until(s => !!st.te.run && st.te.run.state === s, "state " + state, tries, [state]);
const files = dir => ["result.json", "plan.json", "ledger.jsonl"].map(f => join(dir, f));
const plates = h => h.call(() => [...document.querySelectorAll("#new-eval .te-plate")].map(s => s.id));

// ---------- tests ----------
test("the four ways to choose cases: each sent as the contract asks, planned by Core, its hash worked out by the page", async t => {
  await withHelper(t, {}, async ({ h, file, corpus }) => {
    // With no file, no plan can be asked for; a name against the rule cannot be sent.
    assert.equal(await h.eval("document.getElementById('te-make').disabled"), true);
    await h.fill("te-file", "../escape.json");
    assert.equal(await h.eval("document.getElementById('te-make').disabled"), true);
    assert.equal(await h.eval("document.getElementById('te-list').disabled"), true);
    assert.match(await h.text("te-file-note"), /breaks the rule/u);
    assert.equal(h.calls("plan").length, 0, "nothing sent for a name the contract refuses");
    await h.fill("te-file", file);
    // The case list: one all-available plan, read for its ids only, never held as the plan.
    await h.click("te-list");
    await h.until(() => !!st.te.avail, "the case list");
    assert.deepEqual(await h.eval("st.te.avail.ids"), [...corpus.ids].sort());
    assert.equal(await h.eval("st.te.plan"), null, "the list is not a plan to confirm");
    assert.deepEqual(JSON.parse(h.calls("plan").at(-1).body), { file, attempt: 1 });
    const ids = [...corpus.ids].sort();
    const ways = [
      ["all", {}, { file, attempt: 1 }, "all_available", ids],
      ["cases", { cases: [ids[3], ids[1]] }, { file, caseIds: [ids[3], ids[1]], attempt: 1 }, "explicit_cases", [ids[1], ids[3]]],
      ["limit", { limit: 3 }, { file, limit: 3, attempt: 1 }, "available_limit", ids.slice(0, 3)],
      ["casesLimit", { cases: [ids[3], ids[2], ids[0]], limit: 2 }, { file, caseIds: [ids[3], ids[2], ids[0]], limit: 2, attempt: 1 }, "explicit_cases_limit", [ids[0], ids[2]]],
    ];
    for (const [way, form, body, mode, selected] of ways) {
      await setForm(h, { way, ...form });
      const p = await makePlan(h);
      assert.deepEqual(JSON.parse(h.calls("plan").at(-1).body), body, way + ": the request");
      assert.equal(p.hash, "ok", way + ": the page's hash is Core's");
      assert.equal(p.plan.selection.mode, mode);
      assert.deepEqual(p.plan.selection.selectedCaseIds, selected);
      assert.equal(await h.eval("document.querySelectorAll('#te-tasks tbody tr').length"), selected.length * 2);
      assert.match(await h.text("te-2"), new RegExp("Tasks\\s*" + selected.length * 2 + "\\s*" + selected.length + " cases × 2 runs each", "u"));
      // Every task of this dataset needs a Judge: all of them say they will be unscored, none a score.
      assert.equal(await h.eval("[...document.querySelectorAll('#te-tasks tbody tr td:last-child')].every(td => td.textContent === 'Needs a Judge · will be unscored')"), true);
      assert.match(await h.text("te-2"), /Not given by the contract: the tutor's model identity, cost, the corpus's coverage/u);
    }
    // The checkboxes from the list choose the same ids as typing them.
    await setForm(h, { way: "cases" });
    await h.fill("te-cases", "");
    await h.click("te-pick-2");
    await h.click("te-pick-0");
    assert.deepEqual(await h.eval("st.te.form.caseIds"), [ids[2], ids[0]]);
    assert.equal(await h.eval("document.getElementById('te-cases').value"), ids[2] + "\n" + ids[0]);
    // An id Core does not know is Core's to refuse.
    await h.fill("te-cases", "no-such-case-001");
    const refused = await makePlan(h);
    assert.equal(refused.note.code, "material_invalid");
    assert.match(await h.text("te-2"), /No plan the page can use: The corpus or dataset is invalid, or a chosen case is incomplete \(409 material_invalid\)/u);
    assert.equal(h.calls("run").length, 0, "nothing started");
  });
});

test("a run: one confirmed start, its progress, completion, the result claimed by its bytes and read as TutorEval's alone", async t => {
  await withHelper(t, { slow: 60 }, async ({ h, file, dir, outputs }) => {
    // The sample's Premium numbers and catalogue, before.
    await h.eval("document.getElementById('load-sample').click(); true");
    await h.until(() => !!st.dataset && st.source.kind === "sample", "the sample");
    await h.eval("location.hash = '#new?proto=tutoreval'; true");
    await h.until(() => !!document.getElementById("te-1"), "TutorEval again");
    const census = () => {
      const all = [...catalogueNow().byId.values()], by = {};
      for (const e of all) by[e.system] = (by[e.system] || 0) + 1;
      return { runs: st.dataset.runs.length, batches: st.dataset.batches.length, premium: all.filter(e => e.system === "premium").map(e => [e.id, e.scale && e.scale.n]), by };
    };
    const before = await h.call(census);
    await setForm(h, { file, way: "limit", limit: 2 });
    const p = await makePlan(h);
    assert.equal(p.hash, "ok");
    // The page goes on to the plan that was asked for.
    await sleep(900);
    const top = await h.eval("(() => { const n = document.getElementById('te-2-title'); return [document.activeElement === n, n.getBoundingClientRect().top > 40 && n.getBoundingClientRect().top < innerHeight * .5]; })()");
    assert.deepEqual(top, [true, true], "the plan's title is in sight and holds the keyboard");
    // Not before the confirmation; the confirmation only with every line ticked.
    assert.equal(await h.eval("document.getElementById('te-start').disabled"), true);
    await h.click("te-rev-plan");
    assert.equal(await h.eval("document.getElementById('te-confirm').disabled"), true);
    await confirm(h);
    const run = await start(h, outputs);
    assert.equal(run.state, "running");
    assert.match(run.invocationId, /^[0-9a-f-]{36}$/u);
    assert.deepEqual(JSON.parse(h.calls("run")[0].body), { planId: p.planId, planHash: p.plan.planHash, confirm: true });
    assert.match(await h.text("te-3"), /This plan was started once and cannot be used again/u);
    await until(h, "completed");
    // Progress was read with the run's identity, the prefix only ever growing.
    const asked = h.calls("progress").map(r => JSON.parse(r.body));
    assert.ok(asked.length >= 1);
    assert.ok(asked.every(b => JSON.stringify(b) === JSON.stringify({ protocol: "tutor-eval.offline", planHash: run.planHash, invocationId: run.invocationId })));
    assert.equal(h.calls("run").length, 1, "one start");
    const four = await h.text("te-4");
    assert.match(four, /Completed is not a pass/u);
    assert.match(four, /Done: all 4 tasks were processed/u);
    // What was confirmed is read, no longer ticked; the next thing to do is the one leading button on the plate below.
    assert.deepEqual(await h.eval("[document.querySelectorAll('#te-3 input').length, document.querySelectorAll('#te-3 .ne-rev').length]"), [0, 4]);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#te-live .btn-primary')].map(b => b.textContent)"), ["Open the results folder"]);
    assert.match(await h.text("te-5"), new RegExp("In the window that opens, pick runs/tutor-eval/" + run.planHash, "u"));
    // The result: the three files, claimed by their bytes, then the helper's own check.
    const got = await h.pick(files(dir(run.planHash)));
    assert.deepEqual(got, { state: "ok", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:ok", "helper:ok"] });
    const five = await h.text("te-5");
    assert.match(five, /The result is checked and ready to read/u);
    assert.match(five, /Case runs\s*4/u);
    assert.match(five, /Passed\s*0\s*\/4\s*passed 0 · failed 0 · error 4/u);
    assert.match(five, /Unscored\s*4/u);
    assert.match(five, /Overall score\s*Unscored\s*Core gives null: no overall score, never 0/u);
    assert.match(five, /Completed is not a pass\..*never added to the Premium set's numbers, with no research eligibility, never in an evidence pack/u);
    assert.doesNotMatch(five, /\b0\.00\b|\b0%/u, "no score of 0");
    // The catalogue: one more TutorEval entry, in case runs; Premium's entries, runs and batches as they were.
    const after = await h.call(census);
    assert.deepEqual([after.runs, after.batches, after.premium], [before.runs, before.batches, before.premium]);
    assert.equal(after.by["tutor-eval"], (before.by["tutor-eval"] || 0) + 1);
    const entry = await h.call(i => { const e = catalogueNow().byId.get("tutoreval/" + i + "@runs/tutor-eval/" + st.te.run.planHash + "/result.json"); return e && { system: e.system, unit: e.scale.unit, n: e.scale.n }; }, run.invocationId);
    assert.deepEqual(entry, { system: "tutor-eval", unit: "case-run", n: 4 });
    // Its dossier: the run's receipt, no score of 0, no evidence pack.
    await h.click("te-open");
    await h.until(() => st.view === "dossier", "the dossier");
    await sleep(300);
    const dossier = await h.eval("document.getElementById('main').textContent.replace(/\\s+/g, ' ')");
    assert.match(dossier, new RegExp("Run receipt\\s*This page's TutorEval run " + run.invocationId + " · plan " + run.planHash.slice(0, 12) + "… · attempt 1", "u"));
    assert.doesNotMatch(dossier, /Overall\s*0\.00/u);
    // Its source is this page's run, not the synthetic sample loaded before it; its eligibility the protocol's, never "synthetic".
    assert.match(dossier, /Source and execution\s*This page's TutorEval run · Offline replay\s*from the local helper's progress of this page's run/u);
    assert.match(dossier, /Execution state\s*Completed \(not a pass\)/u);
    assert.match(dossier, /Evidence eligibility\s*Not set, per protocol/u);
    assert.doesNotMatch(dossier, /Synthetic, not evidence|the figures are no real model's/u);
    assert.equal(await h.eval("!!document.querySelector('#ev-export, #ev-out, [id^=ev-gen]')"), false, "no evidence pack for a TutorEval result");
  });
});

test("a stop between tasks, then a run again from zero: a new attempt, a new plan and confirmation, the old output kept", async t => {
  await withHelper(t, { slow: 250 }, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file });
    const first = await makePlan(h);
    await confirm(h);
    const run = await start(h, outputs);
    await h.until(() => st.te.run.progress && st.te.run.progress.completed >= 1, "a task done");
    await h.click("te-stop");
    assert.deepEqual(JSON.parse(h.calls("stop")[0].body), { protocol: "tutor-eval.offline", planHash: run.planHash, invocationId: run.invocationId });
    await until(h, "stopped");
    const stopped = await h.call(() => st.te.run.progress);
    assert.ok(stopped.completed >= 1 && stopped.completed < stopped.total, JSON.stringify(stopped));
    const old = dir(run.planHash);
    assert.deepEqual(readdirSync(old).sort(), ["ledger.jsonl", "plan.json"], "no result written by a stopped run");
    const oldLedger = readFileSync(join(old, "ledger.jsonl"));
    const four = await h.text("te-4");
    assert.match(four, /Stopped at a task boundary\. No result file was written/u);
    assert.doesNotMatch(four, /\bresume\b|\bcontinue\b/iu, "never a resume");
    const rerun = await h.text("te-rerun");
    assert.match(rerun, new RegExp("Runs all 8 tasks from zero; the " + stopped.completed + " processed before are not reused", "u"));
    assert.match(rerun, /The attempt goes from 1 to 2, so this is a new plan: a new plan hash and a new output folder/u);
    assert.match(rerun, /you confirm it again line by line/u);
    assert.match(rerun, new RegExp("The earlier output runs/tutor-eval/" + run.planHash + "/ stays on this machine", "u"));
    assert.equal(await h.text("te-rerun-go"), "Run again (attempt 2)");
    assert.equal(h.calls("plan").length, 1);
    await h.click("te-rerun-go");
    await h.until(() => !!st.te.plan && st.te.plan.hash === "ok", "the new plan");
    const second = await h.call(() => st.te.plan.plan);
    assert.deepEqual(JSON.parse(h.calls("plan").at(-1).body), { file, attempt: 2 });
    assert.notEqual(second.planHash, first.plan.planHash);
    assert.equal(second.attempt, 2);
    // Nothing is confirmed for it, and nothing starts before.
    assert.equal(await h.eval("document.getElementById('te-start').disabled && !st.te.confirm"), true);
    assert.equal(h.calls("run").length, 1);
    assert.match(await h.text("te-history"), new RegExp("attempt 1 · stopped · processed " + stopped.completed + " / 8 · output kept in runs/tutor-eval/" + run.planHash + "/", "u"));
    await confirm(h);
    const again = await start(h, outputs);
    await until(h, "completed", 300);
    assert.equal(h.calls("run").length, 2);
    assert.equal(await h.eval("st.te.run.progress.completed"), 8, "all tasks, from zero");
    assert.deepEqual(readFileSync(join(old, "ledger.jsonl")), oldLedger, "the old output untouched");
    assert.deepEqual(readdirSync(dir(again.planHash)).sort(), ["ledger.jsonl", "plan.json", "result.json"]);
    // The same plan again cannot overwrite: Core says so, and the way on is another attempt.
    await setForm(h, { attempt: 2 });
    await makePlan(h);
    await confirm(h);
    const exists = await start(h, outputs);
    assert.deepEqual([exists.state, exists.error], ["refused", "output_exists"]);
    assert.match(await h.text("te-4"), /This plan's output folder already exists \(409 output_exists\).*Run again \(attempt 3\)/u);
  });
});

test("one run at a time per helper: a TutorEval run holds Premium's start, a Premium run holds TutorEval's", async t => {
  await withHelper(t, { slow: 300 }, async ({ h, api, file, extra, outputs }) => {
    await import("./workbench.js");
    const W = globalThis.ObservatoryWorkbench;
    const premiumForm = async (repeats, out) => {
      const base = await api("POST", "/api/read-config", { path: "examples/premium/config.json" });
      const saved = await api("POST", "/api/write-config", { config: W.editConfig(base.v.value, { batchId: "b9b-busy-" + process.pid + "-" + repeats, repeats }).config });
      extra.push(saved.v.path, out);
      return { target: "run", options: [["config", saved.v.path], ["cards", "examples/premium/cards"], ["tape", "examples/premium/tape.json"], ["out", out]] };
    };
    // TutorEval first.
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    await start(h, outputs);
    await h.until(() => st.te.run.state === "running", "running");
    assert.equal(await h.call(() => wbGate({ source: "helper", used: false })), "te_busy", "the page holds Premium's start");
    const form = await premiumForm(1, "runs/b9b-busy-a-" + process.pid);
    const planned = await api("POST", "/api/plan", form);
    assert.equal(planned.v.canRun, true);
    const busy = await api("POST", "/api/run", { planId: planned.v.planId, ...form });
    assert.deepEqual([busy.status, busy.v.error], [409, "run_busy"], "and so does the helper");
    await h.click("te-stop");
    await until(h, "stopped");
    assert.equal(await h.call(() => wbGate({ source: "helper", used: false })) === "te_busy", false, "released when it ends");
    // Then Premium.
    const long = await premiumForm(40, "runs/b9b-busy-b-" + process.pid);
    const p2 = await api("POST", "/api/plan", long);
    const r2 = await api("POST", "/api/run", { planId: p2.v.planId, ...long });
    assert.equal(r2.v.state, "running");
    await h.call(async () => { await workbenchConnect(); return true; });
    await h.until(() => wbState().run && wbState().run.state === "running", "the page sees Premium running");
    await setForm(h, { attempt: 2 });
    await makePlan(h);
    assert.equal(await h.eval("document.querySelector('#te-3 .te-gate').dataset.gate"), "premium");
    assert.match(await h.text("te-3"), /The local helper is running the Premium set: one run at a time per helper/u);
    assert.equal(await h.eval("document.getElementById('te-confirm')"), null, "nothing to confirm while it runs");
    const direct = await api("POST", "/api/tutor-eval/plan", { file, attempt: 3 });
    const refused = await api("POST", "/api/tutor-eval/run", { planId: direct.v.planId, planHash: direct.v.plan.planHash, confirm: true });
    assert.deepEqual([refused.status, refused.v.error], [409, "run_busy"], "the helper refuses TutorEval while Premium runs");
    for (let i = 0; i < 300 && (await api("GET", "/api/run")).v.state === "running"; i++) await sleep(100);
    assert.equal(h.calls("run").length, 1, "the page never pressed start while Premium ran");
  });
});

test("materials that change after the plan, a second press, a plan withdrawn by any change: one start, or none", async t => {
  await withHelper(t, {}, async ({ h, file, source, corpus, outputs }) => {
    await setForm(h, { file });
    const p = await makePlan(h);
    await confirm(h);
    // The corpus changes on disk between the plan and the start: Core's hash moves, the helper refuses.
    writeFileSync(source, corpus.bytes.replace("Observatory's own test", "Observatory's own test, changed"));
    const changed = await start(h, outputs);
    assert.deepEqual([changed.state, changed.error], ["refused", "plan_changed"]);
    assert.match(await h.text("te-4"), /The materials changed after the plan: the plan hash no longer matches \(409 plan_changed\)/u);
    assert.equal(await h.eval("st.te.plan.consumed && !st.te.confirm"), true, "that plan and its confirmation are spent");
    // Planned again, its corpus hash is the new file's.
    const q = await makePlan(h);
    assert.notEqual(q.plan.corpusSha256, p.plan.corpusSha256);
    assert.equal(await h.eval("st.te.run"), null, "the refused start is among the earlier runs");
    // A form change, a list read, a protocol switch: each withdraws the plan's confirmation (and a form change, the plan).
    await confirm(h);
    await setForm(h, { attempt: 5 });
    assert.equal(await h.eval("st.te.plan === null && st.te.confirm === null"), true);
    await setForm(h, { attempt: 1 });
    await makePlan(h);
    await confirm(h);
    await h.click("te-list");
    await h.until(() => !st.te.busy, "the list");
    assert.equal(await h.eval("st.te.plan === null && st.te.confirm === null"), true, "a list replaces the helper's plan: the page's goes too");
    await makePlan(h);
    await confirm(h);
    await h.eval("document.querySelector('.pr-opt[data-proto=premium]').click(); true");
    await h.until(() => neProto() === "premium", "Premium");
    await h.eval("document.querySelector('.pr-opt[data-proto=tutoreval]').click(); true");
    await h.until(() => !!document.getElementById("te-3"), "TutorEval");
    assert.equal(await h.eval("st.te.confirm"), null, "a switch withdraws it");
    // Two presses, and the start asked again by hand: one request.
    await confirm(h);
    await h.call(() => { const b = document.getElementById("te-start"); b.click(); b.click(); teStart(); teStart(); return true; });
    await h.until(() => !!st.te.run && st.te.run.state !== "starting", "the start");
    outputs.add(join(repo, "runs/tutor-eval", await h.eval("st.te.run.planHash")));
    await until(h, "completed");
    assert.equal(h.calls("run").length, 2, "the refused one and this one");
    assert.equal(await h.eval("document.getElementById('te-confirm')"), null);
  });
});

test("a result tampered with, of another run, with a changed ledger or plan file, or no longer the helper's: not claimed", async t => {
  await withHelper(t, {}, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file, way: "limit", limit: 1 });
    await makePlan(h);
    await confirm(h);
    const a = await start(h, outputs);
    await until(h, "completed");
    await setForm(h, { attempt: 2 });
    await makePlan(h);
    await confirm(h);
    const b = await start(h, outputs);
    await until(h, "completed");
    const A = dir(a.planHash), B = dir(b.planHash);
    const copy = mkdtempSync(join(tmpdir(), "te-copy-"));
    try {
      // Run A's files for run B: another run's bytes.
      assert.deepEqual(await h.pick(files(A)), { state: "refused", checks: ["bytes:bad"] });
      assert.match(await h.text("te-5"), /not claimed: one line above does not agree/u);
      // B's result with A's ledger and plan.
      assert.deepEqual(await h.pick([join(B, "result.json"), join(A, "plan.json"), join(A, "ledger.jsonl")]), { state: "refused", checks: ["bytes:ok", "plan:bad"] });
      assert.deepEqual(await h.pick([join(B, "result.json"), join(B, "plan.json"), join(A, "ledger.jsonl")]), { state: "refused", checks: ["bytes:ok", "plan:ok", "ledger:bad"] });
      // A result changed by one byte (still valid JSON, same name, same folder).
      for (const f of ["result.json", "plan.json", "ledger.jsonl"]) copyFileSync(join(B, f), join(copy, f));
      const original = readFileSync(join(B, "result.json"), "utf8");
      writeFileSync(join(copy, "result.json"), original.replace('"overallScore":null', '"overallScore":0'));
      assert.deepEqual(await h.pick(files(copy)), { state: "refused", checks: ["bytes:bad"] });
      // A missing file.
      assert.deepEqual(await h.pick([join(B, "result.json"), join(B, "plan.json")]), { state: "refused", checks: ["files:bad"] });
      // Good copies, but the ledger in the run's folder changed: the helper's own check fails (integrity).
      copyFileSync(join(B, "result.json"), join(copy, "result.json"));
      const ledger = readFileSync(join(B, "ledger.jsonl"));
      writeFileSync(join(B, "ledger.jsonl"), ledger.subarray(0, ledger.length - 2));
      assert.deepEqual(await h.pick(files(copy)), { state: "refused", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:ok", "helper:bad"] });
      assert.match(await h.eval("st.te.result.checks.at(-1).note"), /^integrity$/u);
      writeFileSync(join(B, "ledger.jsonl"), ledger);
      assert.equal(await h.call(() => (st.inst ? st.inst.order.filter(x => x.attest).length : 0)), 0, "nothing claimed so far");
      // The run's own files, as they are: claimed.
      const claimed = { state: "ok", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:ok", "helper:ok"] };
      assert.deepEqual(await h.pick(files(B), "te-files"), claimed);
      // A folder that holds both runs' files under the same names: found by the plan hash in the path, never by the first
      // name that matches (made both ways round, by name and by time, so no listing order can pass by chance).
      for (const [name, first] of [["z", "B"], ["0", "A"]]) {
        const both = join(copy, "both-" + name);
        const put = (to, from) => { mkdirSync(join(both, to), { recursive: true }); for (const f of ["result.json", "plan.json", "ledger.jsonl"]) copyFileSync(join(from, f), join(both, to, f)); };
        if (first === "B") { put(b.planHash, B); put(name, A); } else { put(name, A); put(b.planHash, B); }
        assert.deepEqual(await h.pick([both], "te-folder"), claimed, "folder " + name);
      }
      // Two copies, neither under the run's plan hash: which one is meant cannot be told, so neither is read.
      const twins = join(copy, "twins");
      for (const d of ["p", "q"]) { mkdirSync(join(twins, d), { recursive: true }); for (const f of ["result.json", "plan.json", "ledger.jsonl"]) copyFileSync(join(B, f), join(twins, d, f)); }
      assert.deepEqual(await h.pick([twins], "te-folder"), { state: "refused", checks: ["files:bad"] });
      assert.deepEqual(await h.pick([join(copy, "both-z")], "te-folder"), claimed);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
});

test("B9 R01: scores that do not follow Core's rules: not claimed even when the receipt names the bytes, not catalogued from a folder", async t => {
  await withHelper(t, {}, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file, way: "limit", limit: 1 });
    await makePlan(h);
    await confirm(h);
    const run = await start(h, outputs);
    await until(h, "completed");
    const A = dir(run.planHash), base = mkdtempSync(join(tmpdir(), "te-r01-"));
    const census = () => ({ te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").length, claimed: st.inst ? st.inst.order.filter(x => x.attest).length : 0 });
    try {
      const original = JSON.parse(readFileSync(join(A, "result.json"), "utf8"));
      assert.equal(original.evaluation.overallScore, null);
      assert.ok(original.evaluation.caseResults.every(c => c.status === "error" && c.diagnostics[0].code === "judge_unavailable"));
      const final = await h.call(() => st.te.run.progress);
      const ledger = readFileSync(join(A, "ledger.jsonl"), "utf8").trimEnd().split("\n");
      assert.equal(ledger.at(-1), JSON.stringify(final), "the ledger ends in the receipt");
      const before = await h.call(census);
      // As if Core itself had written a result that contradicts its own scoring: the receipt (the completed progress and
      // the ledger's last line) names these very bytes and the plan file is the run's, so only the content can tell.
      const forge = (name, change) => {
        const v = structuredClone(original);
        change(v);
        const text = JSON.stringify(v), sha = createHash("sha256").update(text).digest("hex"), folder = join(base, name);
        mkdirSync(folder);
        writeFileSync(join(folder, "result.json"), text);
        copyFileSync(join(A, "plan.json"), join(folder, "plan.json"));
        writeFileSync(join(folder, "ledger.jsonl"), [...ledger.slice(0, -1), JSON.stringify({ ...final, resultSha256: sha })].join("\n") + "\n");
        return { folder, sha };
      };
      const forged = {};
      for (const [name, change, rule] of [
        ["zero", v => { v.evaluation.overallScore = 0; }, "scores · overallScore"],
        ["ninety-two", v => { v.evaluation.overallScore = 92; }, "scores · overallScore"],
        ["category", v => { v.evaluation.categoryScores.diagnosis = 0; }, "scores · categoryScores.diagnosis"],
        ["case-category", v => { v.evaluation.caseResults[0].categoryScores.diagnosis = 0; }, "scores · caseResults[0].categoryScores"],
        ["case-passed", v => { v.evaluation.caseResults[0].passed = true; }, "runs · caseResults[0].passed"],
        ["config", v => { v.evaluation.scoringProvenance.config.casePassThreshold = 0.5; }, "scoringConfig"],
        // The old format, with no scoring provenance: never this run's result, whether its scores have a source or not.
        ["legacy", v => { delete v.evaluation.scoringProvenance; v.evaluation.overallScore = 92; }, "scoringIdentity"],
        ["legacy-legal", v => { delete v.evaluation.scoringProvenance; }, "scoringIdentity"],
      ]) {
        const f = forged[name] = forge(name, change);
        await h.call(sha => { st.te.run.progress = { ...st.te.run.progress, resultSha256: sha }; return true; }, f.sha);
        assert.deepEqual(await h.pick(files(f.folder)), { state: "refused", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:bad"] }, name);
        assert.equal(await h.eval("st.te.result.checks.at(-1).note"), rule, name);
        assert.match(await h.text("te-5"), /not claimed: one line above does not agree/u, name);
        assert.deepEqual(await h.call(census), before, name + ": nothing claimed, nothing catalogued");
      }
      // The run's own receipt and files: the null result, unscored for want of a Judge, is claimed as it is.
      await h.call(p => { st.te.run.progress = p; return true; }, final);
      assert.deepEqual(await h.pick(files(A)), { state: "ok", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:ok", "helper:ok"] });
      assert.deepEqual(await h.call(census), { te: before.te + 1, claimed: 1 });
      // The same files opened as a folder, the way any result is: a contradiction is named and not drawn, so there is no
      // catalogue entry and no dossier for it; the run's own folder reads.
      const open = async folder => {
        await h.call(() => { st.intake = null; return true; });
        const { result } = await h.page.send("Runtime.evaluate", { expression: "document.getElementById('pick-folder')" });
        await h.page.send("DOM.setFileInputFiles", { objectId: result.objectId, files: [folder] });
        await h.until(() => !!st.intake && !st.reading, "the folder read");
        return h.call(() => ({ invalid: st.intake.files.filter(f => f.cls === "invalid").map(f => f.detail),
          te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").map(e => e.id), warned: st.inst.warnings.map(w => w.code) }));
      };
      for (const [name, at] of [["zero", "evaluation.overallScore (scores do not follow Core's scoring rules)"], ["ninety-two", "evaluation.overallScore (scores do not follow Core's scoring rules)"],
        ["case-passed", "evaluation.caseResults[0].passed (its case runs do not hold together by Core's rules)"],
        ["config", "evaluation.scoringProvenance.identity (not the identity of its own scoring configuration)"],
        // B9 G13: in the old format too, every case run in error leaves an overall score of 92 without a source.
        ["legacy", "evaluation.overallScore (scores do not follow Core's scoring rules)"]]) {
        const got = await open(forged[name].folder);
        assert.deepEqual(got.invalid, [name + "/result.json: tutor-eval-corpus · " + at], name);
        assert.deepEqual(got.te, [], name + ": no catalogue entry, so no dossier");
        assert.deepEqual(got.warned, ["instrument_invalid"], name);
      }
      const own = await open(A);
      assert.deepEqual(own.invalid, []);
      assert.deepEqual(own.te, ["tutoreval/" + run.invocationId + "@" + run.planHash + "/result.json"]);
      // The same result in the old format, its aggregates null as Core wrote them, is read as Core reads it and said to
      // be unchecked on the plate (a legal old-format result with scores: the B9 G13 test below).
      const legacy = await open(forged["legacy-legal"].folder);
      assert.deepEqual([legacy.invalid, legacy.te], [[], ["tutoreval/" + run.invocationId + "@legacy-legal/result.json"]]);
      await h.call(i => { openDossier(i, "diagnostics"); return true; }, legacy.te[0]);
      await h.until(() => st.view === "dossier", "the dossier");
      await sleep(300);
      const main = () => h.eval("document.getElementById('main').textContent.replace(/\\s+/g, ' ')");
      const plate = await main();
      assert.match(plate, /Overall\s*n\/a\s*2 have no score, so no overall score/u);
      assert.match(plate, /This result records no scoring provenance \(the format from before Core recorded it\)/u);
      assert.deepEqual((await open(A)).te, own.te);
      for (const ch of ["conclusion", "diagnostics"]) {
        await h.call((i, c) => { openDossier(i, c); return true; }, own.te[0], ch);
        await h.until(i => st.view === "dossier" && st.dossier.id === i, "its dossier", 100, [own.te[0]]);
        await sleep(300);
        assert.doesNotMatch(await main(), /not checked against Core/u, "a result with its provenance is checked: " + ch);
      }
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

test("B9 R02: case runs that do not hold together by Core's rules: not claimed with a receipt naming the bytes, not read from a folder, in no catalogue or dossier", async t => {
  await withHelper(t, {}, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file, way: "all" });
    await makePlan(h);
    await confirm(h);
    const run = await start(h, outputs);
    await until(h, "completed");
    const A = dir(run.planHash), base = mkdtempSync(join(tmpdir(), "te-r02-"));
    const census = () => ({ te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").length, claimed: st.inst ? st.inst.order.filter(x => x.attest).length : 0 });
    const open = async folder => {
      await h.call(() => { st.intake = null; return true; });
      const { result } = await h.page.send("Runtime.evaluate", { expression: "document.getElementById('pick-folder')" });
      await h.page.send("DOM.setFileInputFiles", { objectId: result.objectId, files: [folder] });
      await h.until(() => !!st.intake && !st.reading, "the folder read");
      return h.call(() => ({ invalid: st.intake.files.filter(f => f.cls === "invalid").map(f => f.detail),
        te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").map(e => e.id), warned: st.inst.warnings.map(w => w.code) }));
    };
    try {
      const original = JSON.parse(readFileSync(join(A, "result.json"), "utf8")), e0 = original.evaluation;
      assert.deepEqual([e0.runsPerCase, e0.caseCount, e0.caseRunCount], [2, 4, 8]);
      assert.deepEqual(e0.caseResults.slice(0, 2).map(c => [c.caseId === e0.caseResults[0].caseId, c.runIndex]), [[true, 1], [true, 2]]);
      const final = await h.call(() => st.te.run.progress);
      const ledger = readFileSync(join(A, "ledger.jsonl"), "utf8").trimEnd().split("\n");
      const before = await h.call(census);
      // The receipt (the completed progress and the ledger's last line) names these very bytes and the plan file is the
      // run's: only the content can tell.
      const forged = {};
      const forge = (name, change) => {
        const v = structuredClone(original);
        change(v.evaluation, v);
        const text = JSON.stringify(v), sha = createHash("sha256").update(text).digest("hex"), folder = join(base, name);
        mkdirSync(folder);
        writeFileSync(join(folder, "result.json"), text);
        copyFileSync(join(A, "plan.json"), join(folder, "plan.json"));
        writeFileSync(join(folder, "ledger.jsonl"), [...ledger.slice(0, -1), JSON.stringify({ ...final, resultSha256: sha })].join("\n") + "\n");
        return (forged[name] = { folder, sha });
      };
      const id0 = e0.caseResults[0].caseId, step = (e, c, d) => { e[{ passed: "passedCount", failed: "failedCount", error: "errorCount" }[c.status]] += d; };
      const cases = [
        // GPT's change: one whole record copied over another, every count and score as it was.
        ["copied", e => { e.caseResults[1] = structuredClone(e.caseResults[0]); }, "caseOrder",
          "evaluation.caseResults[1] repeats caseResults[0]: case " + id0 + ", run 1 (its case runs do not hold together by Core's rules)"],
        // A case and run twice, the counts kept in step with the records.
        ["twice", e => { e.caseResults.push(structuredClone(e.caseResults[0])); e.caseRunCount++; step(e, e.caseResults[0], 1); }, "caseRuns",
          "evaluation.caseResults 9 > caseCount × runsPerCase 8 (its case runs do not hold together by Core's rules)"],
        ["run-number", e => { e.caseResults[1].runIndex = 3; }, "caseOrder",
          "evaluation.caseResults[1].runIndex 3 > runsPerCase 2 (its case runs do not hold together by Core's rules)"],
        ["counts", e => { e.errorCount--; e.failedCount++; }, "counts",
          "evaluation.failedCount 1 ≠ 0 failed case runs held (its case runs do not hold together by Core's rules)"],
        ["signals", e => { const m = e.failureSignalMetrics.criticalFailures; m.unavailableCount--; m.knownAbsentCount++; }, "signals · failureSignalMetrics.criticalFailures",
          "evaluation.failureSignalMetrics.criticalFailures (not the failure signals Core works out from its case runs)"],
      ];
      const asked = h.calls("progress").length;
      for (const [name, change, rule] of cases) {
        const f = forge(name, change);
        await h.call(sha => { st.te.run.progress = { ...st.te.run.progress, resultSha256: sha }; return true; }, f.sha);
        assert.deepEqual(await h.pick(files(f.folder)), { state: "refused", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:bad"] }, name);
        assert.equal(await h.eval("st.te.result.checks.at(-1).note"), rule, name);
        assert.match(await h.text("te-5"), /not claimed: one line above does not agree/u, name);
        assert.deepEqual(await h.call(census), before, name + ": nothing claimed, nothing catalogued");
      }
      assert.equal(h.calls("progress").length, asked, "each refused before the helper is asked about it");
      // The run's own receipt and files are claimed as they are.
      await h.call(p => { st.te.run.progress = p; return true; }, final);
      assert.deepEqual(await h.pick(files(A)), { state: "ok", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:ok", "helper:ok"] });
      assert.deepEqual(await h.call(census), { te: before.te + 1, claimed: 1 });
      // The same files opened as a folder: the same rules, so none of them is read; no catalogue entry, no dossier.
      for (const [name, , , detail] of cases) {
        const got = await open(forged[name].folder);
        assert.deepEqual(got.invalid, [name + "/result.json: tutor-eval-corpus · " + detail], name);
        assert.deepEqual([got.te, got.warned], [[], ["instrument_invalid"]], name + ": no catalogue entry, so no dossier, and no count warning to read past");
      }
      // GPT's counter-example exactly, on Core's own synthetic result (the sample's steady run): ps-explicit-help-request's
      // record over ps-underhelping's, every score unchanged. Opened beside the untouched result and one whose counts are
      // not its records' (formerly read with a warning): only the untouched one reads, and its dossier opens.
      const steady = SAMPLE.files.find(f => f.path === "health-steady/evaluation.json").value;
      const gpt = structuredClone(steady), counts = structuredClone(steady);
      gpt.caseResults[12] = structuredClone(gpt.caseResults[0]);
      counts.passedCount--; counts.failedCount++;
      const S = join(base, "sample");
      for (const [sub, v] of [["steady", steady], ["steady-gpt", gpt], ["steady-counts", counts]]) { mkdirSync(join(S, sub), { recursive: true }); writeFileSync(join(S, sub, "evaluation.json"), JSON.stringify(v, null, 2)); }
      const got = await open(S);
      assert.deepEqual(got.invalid.sort(), [
        "sample/steady-counts/evaluation.json: tutor-eval · passedCount 10 ≠ 11 passed case runs held (its case runs do not hold together by Core's rules)",
        "sample/steady-gpt/evaluation.json: tutor-eval · caseResults[12] repeats caseResults[0]: case ps-explicit-help-request, run 1 (its case runs do not hold together by Core's rules)",
      ]);
      assert.equal(got.te.length, 1, "one catalogue entry: the untouched result's");
      assert.match(got.te[0], /steady\/evaluation\.json$/u);
      assert.doesNotMatch(got.te[0], /steady-(gpt|counts)/u);
      assert.deepEqual(got.warned, ["instrument_invalid", "instrument_invalid"]);
      await h.call(i => { openDossier(i); return true; }, got.te[0]);
      await h.until(i => st.view === "dossier" && st.dossier.id === i, "its dossier", 100, [got.te[0]]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

// B9 G13 (Core #504): a result in the old format (no scoring provenance) is read only when each aggregate it gives has
// a source; it is never claimed, and what reads stays the file's numbers, said to be unchecked.
const MATRIX = JSON.parse(readFileSync(join(here, "sample/b9-g13-matrix.json"), "utf8"));
async function oldFormatRuns() {
  const { loadTutorEvalDataset } = await import("../../dist/src/datasets/index.js");
  const { runTutorEval } = await import("../../dist/src/runner/tutor-eval-runner.js");
  const ds = await loadTutorEvalDataset();
  const det = r => (r.evaluationType ?? (r.evaluatorId === undefined ? "judge" : "deterministic")) === "deterministic";
  const cases = ds.cases.map(c => ({ ...c, evaluatorOnly: { ...c.evaluatorOnly, rubrics: c.evaluatorOnly.rubrics.filter(det) } })).filter(c => c.evaluatorOnly.rubrics.length > 0).slice(0, 3);
  const texts = ["What do you think the first step is? Try it and tell me.", "The answer is 42.", "Let's look at your work together. Which part feels unsure?"];
  let n = 0;
  const tutor = { id: "synthetic-tutor", descriptor: { provider: "synthetic", model: "synthetic", promptVersion: "1" },
    respond: async () => { if (n === 2) { n++; throw new Error("synthetic adapter failure"); } return { text: texts[n++ % texts.length] }; } };
  // Core's own run, one case run in error; then as the first runner wrote it: no provenance, no version, the
  // aggregates those of the scored case runs.
  const run = await runTutorEval({ dataset: { ...ds, cases }, tutor, runsPerCase: 2, runId: "synthetic-old-format", now: () => new Date("2026-12-21T00:00:00Z") });
  const mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length * 1e4) / 1e4;
  const aggregate = v => {
    const scored = v.caseResults.filter(c => c.overallScore !== null);
    v.overallScore = mean(scored.map(c => c.overallScore));
    for (const k of Object.keys(v.categoryScores)) { const a = scored.map(c => c.categoryScores[k]).filter(x => x !== null); v.categoryScores[k] = a.length ? mean(a) : null; }
    return v;
  };
  const mixed = structuredClone(run);
  delete mixed.scoringProvenance;
  delete mixed.evaluatorVersion;
  aggregate(mixed);
  const blocking = { ...structuredClone(mixed), evaluatorVersion: "0.3a.6" };
  const short = structuredClone(mixed), gone = short.caseResults.pop();
  short.caseRunCount--;
  short[gone.status + "Count"]--;
  return { run, mixed, blocking, short: aggregate(short) };
}

test("B9 G13: old-format scores without a source are not read, a legal old-format result is read unchecked, and Codex's 72 changes read as Core reads them", async t => {
  await withHelper(t, {}, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file, way: "limit", limit: 1 });
    await makePlan(h);
    await confirm(h);
    const run = await start(h, outputs);
    await until(h, "completed");
    const A = dir(run.planHash), base = mkdtempSync(join(tmpdir(), "te-g13-"));
    const census = () => ({ te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").length, claimed: st.inst ? st.inst.order.filter(x => x.attest).length : 0 });
    const open = async folder => {
      await h.call(() => { st.intake = null; return true; });
      const { result } = await h.page.send("Runtime.evaluate", { expression: "document.getElementById('pick-folder')" });
      await h.page.send("DOM.setFileInputFiles", { objectId: result.objectId, files: [folder] });
      await h.until(() => !!st.intake && !st.reading, "the folder read", 300);
      return h.call(() => ({ invalid: st.intake.files.filter(f => f.cls === "invalid").map(f => f.detail),
        te: [...catalogueNow().byId.values()].filter(e => e.system === "tutor-eval").map(e => e.id), warned: st.inst.warnings.map(w => w.code) }));
    };
    const main = () => h.eval("document.getElementById('main').textContent.replace(/\\s+/g, ' ')");
    const SCORES = "(scores do not follow Core's scoring rules)";
    try {
      const { isTutorEvalRunResult: core } = await import("../../dist/src/contracts/tutor-eval-result-validation.js");
      const original = JSON.parse(readFileSync(join(A, "result.json"), "utf8"));
      assert.ok(original.evaluation.judge === null && original.evaluation.caseResults.every(c => c.status === "error"));
      const final = await h.call(() => st.te.run.progress);
      const ledger = readFileSync(join(A, "ledger.jsonl"), "utf8").trimEnd().split("\n");
      const before = await h.call(census);
      // The helper's own run, no Judge, every case run in error, in the old format with an overall score of 0 or 92,
      // with or without a version, and a receipt naming its bytes: never claimed, and refused from a folder.
      const forged = [];
      for (const [name, overall, version] of [["zero", 0, undefined], ["ninety-two", 92, undefined], ["ninety-two-0.3a.6", 92, "0.3a.6"], ["zero-9.9.9", 0, "9.9.9"]]) {
        const v = structuredClone(original), e = v.evaluation;
        delete e.scoringProvenance;
        if (version === undefined) delete e.evaluatorVersion; else e.evaluatorVersion = version;
        e.overallScore = overall;
        assert.equal(core(e), false, name + ": Core refuses it");
        const text = JSON.stringify(v), sha = createHash("sha256").update(text).digest("hex"), folder = join(base, "forged", name);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, "result.json"), text);
        copyFileSync(join(A, "plan.json"), join(folder, "plan.json"));
        writeFileSync(join(folder, "ledger.jsonl"), [...ledger.slice(0, -1), JSON.stringify({ ...final, resultSha256: sha })].join("\n") + "\n");
        await h.call(x => { st.te.run.progress = { ...st.te.run.progress, resultSha256: x }; return true; }, sha);
        assert.deepEqual(await h.pick(files(folder)), { state: "refused", checks: ["bytes:ok", "plan:ok", "ledger:ok", "content:bad"] }, name);
        // The first line that does not agree: the version, unless it is the run's own; then the missing provenance.
        assert.equal(await h.eval("st.te.result.checks.at(-1).note"), version === original.evaluation.evaluatorVersion ? "scoringIdentity" : "evaluatorVersion", name);
        assert.deepEqual(await h.call(census), before, name + ": nothing claimed, nothing catalogued");
        forged.push(name);
      }
      const all = await open(join(base, "forged"));
      assert.deepEqual(all.invalid.sort(), forged.map(n => "forged/" + n + "/result.json: tutor-eval-corpus · evaluation.overallScore " + SCORES).sort());
      assert.deepEqual([all.te, all.warned], [[], forged.map(() => "instrument_invalid")], "no catalogue entry, so no dossier");
      // Old-format results Core's own runner made: a mixed run as the first runner added it up (read, unchecked), the
      // same under 0.3a.6 (which left any run with an error unscored: refused), and one planned case run missing (read,
      // with the case runs it lacks said beside the counts).
      const old = await oldFormatRuns(), O = join(base, "old");
      assert.ok(core(old.mixed) && !core(old.blocking) && core(old.short));
      assert.ok(old.mixed.overallScore !== null && old.mixed.caseResults.some(c => c.status === "error"));
      for (const [sub, v] of [["mixed", old.mixed], ["mixed-0.3a.6", old.blocking], ["mixed-short", old.short]]) { mkdirSync(join(O, sub), { recursive: true }); writeFileSync(join(O, sub, "evaluation.json"), JSON.stringify(v, null, 2)); }
      const got = await open(O);
      assert.deepEqual(got.invalid, ["old/mixed-0.3a.6/evaluation.json: tutor-eval · overallScore " + SCORES]);
      assert.deepEqual(got.te.sort(), ["tutoreval/synthetic-old-format@old/mixed-short/evaluation.json", "tutoreval/synthetic-old-format@old/mixed/evaluation.json"].sort());
      const mixedId = got.te.find(i => i.endsWith("old/mixed/evaluation.json")), shortId = got.te.find(i => i.includes("mixed-short"));
      await h.call(i => { openDossier(i); return true; }, mixedId);
      await h.until(i => st.view === "dossier" && st.dossier.id === i, "its dossier", 100, [mixedId]);
      await sleep(300);
      assert.match(await main(), new RegExp("overall " + old.mixed.overallScore.toFixed(2).replace(".", "\\.") + " · not checked against Core", "u"));
      await h.call(i => { openDossier(i, "diagnostics"); return true; }, mixedId);
      await sleep(300);
      const plate = await main();
      assert.match(plate, new RegExp("Overall\\s*" + old.mixed.overallScore.toFixed(2).replace(".", "\\.") + "\\s*no scoring provenance; not checked against Core", "u"));
      assert.match(plate, /Core and this page check only that each comes from case runs that have scores; neither can work them out again by the scoring rules, so they stay unchecked\./u);
      assert.doesNotMatch(plate, /planned, \d+ missing/u, "every planned case run is held");
      await h.call(i => { openDossier(i, "diagnostics"); return true; }, shortId);
      await h.until(i => st.view === "dossier" && st.dossier.id === i, "its dossier", 100, [shortId]);
      await sleep(300);
      assert.match(await main(), /6 planned, 1 missing/u);
      // Codex's 72 changes to the sample, each a file of its own in one folder: the 44 Core reads are catalogued, the
      // 28 it refuses are named, and they are the matrix's own.
      const M = join(base, "matrix");
      MATRIX.forEach((row, i) => {
        const v = structuredClone(SAMPLE.files.find(f => f.path === row.path).value);
        for (const key of row.remove) delete v[key];
        Object.assign(v, row.patch);
        assert.equal(core(v), row.accepted, "row " + (i + 1));
        mkdirSync(join(M, "row-" + String(i + 1).padStart(2, "0")), { recursive: true });
        writeFileSync(join(M, "row-" + String(i + 1).padStart(2, "0"), "evaluation.json"), JSON.stringify(v, null, 2));
      });
      const m = await open(M);
      const rowOf = s => Number(/row-(\d+)/u.exec(s)[1]);
      assert.deepEqual(m.invalid.map(rowOf).sort((a, b) => a - b), MATRIX.flatMap((r, i) => (r.accepted ? [] : [i + 1])));
      for (const d of m.invalid) assert.match(d, /^matrix\/row-\d\d\/evaluation\.json: tutor-eval · (?:overallScore|categoryScores\.[a-z]+) \(scores do not follow Core's scoring rules\)$/u);
      assert.deepEqual(m.te.map(rowOf).sort((a, b) => a - b), MATRIX.flatMap((r, i) => (r.accepted ? [i + 1] : [])));
      assert.equal(m.warned.length, 28);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

// The page's fetch, wrapped: an answer can be held (the request still reaches the helper), changed, or made up.
function intercept() {
  const real = window.fetch;
  window.__te = { rules: {}, held: [], seen: [] };
  window.fetch = async (u, init) => {
    const m = /^\/api\/tutor-eval\/(\w+)$/u.exec(String(u)), rule = m && window.__te.rules[m[1]];
    if (!rule) return real(u, init);
    if (rule.once) delete window.__te.rules[m[1]];
    window.__te.seen.push(m[1] + ":" + rule.kind);
    if (rule.kind === "status") return new Response(rule.body, { status: rule.status, headers: { "content-type": "application/json" } });
    const { signal, ...rest } = init || {};
    void signal;
    const r = await real(u, rest), text = await r.text();
    if (rule.kind === "hold") return new Promise(done => window.__te.held.push(() => done(new Response(text, { status: r.status }))));
    const v = JSON.parse(text);
    Object.assign(rule.path === "plan" ? v.plan : v, rule.set);
    return new Response(JSON.stringify(v), { status: r.status });
  };
  return true;
}

test("a start whose answer is late is unknown and never retried; its late answer is not read", async t => {
  // Each of the eight tasks waits so long that the run is still going at the end of the test on any machine; closing the helper stops it.
  await withHelper(t, { slow: 5000 }, async ({ h, file, outputs }) => {
    await h.call(intercept);
    await h.eval("TE_RUN_MS = 700; true");
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    await h.call(() => { window.__te.rules.run = { kind: "hold", once: true }; return true; });
    const r = await start(h, outputs);
    assert.deepEqual([r.state, r.error, r.invocationId], ["unknown", "timeout", null]);
    assert.match(await h.text("te-4"), /The start's outcome is unknown: the run may have begun\. The page never retries on its own/u);
    // The late answer arrives: nothing changes, nothing is asked.
    await h.call(() => { window.__te.held.splice(0).forEach(f => f()); return true; });
    await sleep(1200);
    assert.deepEqual(await h.call(() => [st.te.run.state, st.te.run.invocationId]), ["unknown", null]);
    assert.equal(h.calls("run").length, 1, "never retried");
    assert.equal(h.calls("progress").length, 0, "no invocation to read");
    // The helper did start it: a run again (a new attempt, planned and confirmed by the person) is refused while it runs.
    await h.click("te-rerun-go");
    await h.until(() => !!st.te.plan && st.te.plan.hash === "ok", "a new plan");
    await confirm(h);
    const again = await start(h, outputs);
    assert.deepEqual([again.state, again.error], ["refused", "run_busy"]);
    assert.equal(h.calls("run").length, 2);
  });
});

test("a start answered with the helper's internal error, or out of contract: unknown, never retried, never followed", async t => {
  await withHelper(t, {}, async ({ h, file, outputs }) => {
    await h.call(intercept);
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    // A 500 that names no contract error: whether it started cannot be told (here it never reached the helper).
    await h.call(() => { window.__te.rules.run = { kind: "status", once: true, status: 500, body: '{"error":"internal"}' }; return true; });
    const a = await start(h, outputs);
    assert.deepEqual([a.state, a.error, a.invocationId], ["unknown", "internal", null]);
    assert.match(await h.text("te-4"), /Start outcome unknown.*Internal error in the local helper \(500\).*may have begun/u);
    await sleep(800);
    assert.deepEqual(await h.eval("window.__te.seen"), ["run:status"], "asked once, never again");
    assert.deepEqual([h.calls("run").length, h.calls("progress").length], [0, 0]);
    // A run again: a new plan, confirmed. The helper starts it, but its answer breaks the contract (a task already done).
    await h.click("te-rerun-go");
    await h.until(() => !!st.te.plan && st.te.plan.hash === "ok", "a new plan");
    assert.equal(await h.eval("st.te.plan.plan.attempt"), 2);
    await confirm(h);
    await h.call(() => { window.__te.rules.run = { kind: "edit", once: true, set: { completed: 1 } }; return true; });
    const b = await start(h, outputs);
    assert.deepEqual([b.state, b.error, b.invocationId], ["unknown", "abnormal:start", null]);
    assert.match(await h.text("te-4"), /The answer breaks the contract \(start\)/u);
    await sleep(800);
    assert.deepEqual([h.calls("run").length, h.calls("progress").length, h.calls("stop").length], [1, 0, 0], "the run is not followed by an id read from an answer out of contract");
    assert.equal(await h.eval("!!document.getElementById('te-5')"), false, "nothing to claim");
  });
});

test("a stop that crosses a progress read: the older answer is dropped and the run is followed to its end", async t => {
  await withHelper(t, { slow: 300, runs: 3 }, async ({ h, file, outputs }) => {
    await h.call(intercept);
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    await start(h, outputs);
    await h.until(() => st.te.run.progress && st.te.run.progress.completed >= 1, "a task done");
    // A read reaches the helper and its answer (running) is held; the stop is asked and answered meanwhile.
    await h.call(() => { window.__te.rules.progress = { kind: "hold", once: true }; return true; });
    await h.until(() => window.__te.held.length === 1, "a read held");
    await h.click("te-stop");
    await h.until(() => st.te.run.state === "stopping", "the stop taken");
    const n = await h.eval("st.te.run.accepted");
    await h.call(() => { window.__te.held.splice(0).forEach(f => f()); return true; });
    await sleep(200);
    assert.notEqual(await h.eval("st.te.run.state"), "abnormal", "the older answer is not read against the newer");
    assert.equal(await h.eval("st.te.run.accepted"), n, "and not taken");
    await until(h, "stopped");
    assert.equal(await h.eval("st.te.run.error"), null);
  });
});

test("a progress read that times out, answers out of contract, or says the run is lost: handled without a guess", async t => {
  await withHelper(t, { slow: 400, cases: null, runs: 3 }, async ({ h, file, outputs }) => {
    await h.call(intercept);
    await h.eval("TE_POLL_MS = 600; TE_LOST_MS = 300; true");
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    await start(h, outputs);
    // A read held past its time: connection lost, the state unknown, reading goes on, then the run is followed again.
    await h.call(() => { window.__te.rules.progress = { kind: "hold", once: true }; return true; });
    await until(h, "lost");
    assert.match(await h.text("te-4"), /cannot be reached for now and the run's state is unknown/u);
    assert.equal(await h.call(() => wbGate({ source: "helper", used: false })), "te_busy", "a lost run still holds Premium's start");
    await h.until(() => st.te.run.state === "running", "followed again");
    await h.call(() => { window.__te.held.splice(0).forEach(f => f()); return true; });
    // An answer out of contract (more done than there are tasks): reading stops; asked again by hand, it reads.
    await h.call(() => { window.__te.rules.progress = { kind: "edit", once: true, set: { completed: 99 } }; return true; });
    await until(h, "abnormal");
    assert.equal(await h.eval("st.te.run.error"), "abnormal:counts");
    const n = h.calls("progress").length;
    await sleep(1200);
    assert.equal(h.calls("progress").length, n, "no reading on its own after an answer out of contract");
    assert.match(await h.text("te-4"), /The answer breaks the contract \(counts\)/u);
    await h.click("te-ask");
    await h.until(() => ["running", "completed"].includes(st.te.run.state), "read again by hand");
    // Another run's id, or a state that moves back: out of contract.
    await h.call(() => { window.__te.rules.progress = { kind: "edit", once: true, set: { invocationId: "00000000-0000-4000-8000-000000000000" } }; return true; });
    await until(h, "abnormal");
    assert.equal(await h.eval("st.te.run.error"), "abnormal:invocationId");
    await h.call(() => { window.__te.rules.progress = { kind: "edit", once: true, set: { state: "running", completed: 0, resultSha256: null } }; return true; });
    await h.click("te-ask");
    await until(h, "abnormal");
    assert.equal(await h.eval("st.te.run.error"), "abnormal:backwards");
    // The helper no longer knows the run, or found its files changed: the end of following it, nothing claimed.
    await h.call(() => { window.__te.rules.progress = { kind: "status", once: true, status: 404, body: '{"error":"invocation_unknown"}' }; return true; });
    await h.click("te-ask");
    await until(h, "gone");
    assert.match(await h.text("te-4"), /no longer knows this run.*claims none of its result/u);
    assert.equal(await h.eval("!!document.getElementById('te-5')"), false);
    assert.equal(await h.eval("!!document.getElementById('te-rerun-go')"), true);
  });
});

test("a plan answer out of contract, or whose hash is not the page's own, cannot be confirmed", async t => {
  await withHelper(t, {}, async ({ h, file }) => {
    await h.call(intercept);
    await setForm(h, { file });
    await h.call(() => { window.__te.rules.plan = { kind: "edit", once: true, path: "plan", set: { output: "runs/elsewhere/result.json" } }; return true; });
    const a = await makePlan(h);
    assert.equal(a.note.code, "abnormal:output");
    assert.match(await h.text("te-2"), /No plan the page can use: The answer breaks the contract \(output\)/u);
    await h.call(() => { window.__te.rules.plan = { kind: "edit", once: true, path: "plan", set: { judge: { model: "made-up" } } }; return true; });
    assert.equal((await makePlan(h)).note.code, "abnormal:judge");
    // A well-formed hash, its output folder to match, that is not the plan's.
    const fake = "0".repeat(64);
    await h.call(f => { window.__te.rules.plan = { kind: "edit", once: true, path: "plan", set: { planHash: f, output: "runs/tutor-eval/" + f + "/result.json" } }; return true; }, fake);
    const c = await makePlan(h);
    assert.equal(c.hash, "bad");
    assert.equal(await h.eval("document.querySelector('#te-3 .te-gate').dataset.gate"), "hash_bad");
    assert.equal(await h.eval("document.getElementById('te-confirm')"), null);
    assert.match(await h.text("te-2"), /Plan hash\s*differs/u);
    // The helper's own errors, as the contract names them.
    await h.call(() => { window.__te.rules.plan = { kind: "status", once: true, status: 409, body: '{"error":"core_missing"}' }; return true; });
    assert.equal((await makePlan(h)).note.code, "core_missing");
    await h.call(() => { window.__te.rules.plan = { kind: "status", once: true, status: 404, body: '{"error":"not_found"}' }; return true; });
    assert.equal((await makePlan(h)).note.code, "not_found");
    assert.match(await h.text("te-2"), /This local helper has no TutorEval calls \(404\)/u);
    await h.call(() => { window.__te.rules.plan = { kind: "status", once: true, status: 502, body: "<html>" }; return true; });
    assert.equal((await makePlan(h)).note.code, "http_502");
    assert.equal(h.calls("run").length, 0);
  });
});

test("in Chinese, and at every width: the five plates read, nothing scrolls sideways, no word shows as its key", async t => {
  await withHelper(t, { lang: "zh" }, async ({ h, file, dir, outputs }) => {
    await setForm(h, { file, way: "casesLimit", cases: ["fraction-misconception-001"], limit: 1 });
    await makePlan(h);
    await confirm(h);
    const r = await start(h, outputs);
    await until(h, "completed");
    await h.pick(files(dir(r.planHash)));
    assert.deepEqual(await plates(h), ["te-1", "te-2", "te-3", "te-4", "te-5"]);
    const all = await h.eval("[...document.querySelectorAll('#new-eval .te-plate')].map(n => n.textContent).join(' ').replace(/\\s+/g, ' ')");
    assert.match(all, /跑完不等于评测通过/u);
    assert.match(all, /总分\s*未评分\s*Core 没有给总分，不当成 0/u);
    assert.doesNotMatch(all, /续跑|继续运行/u, "TutorEval is never resumed");
    const found = [];
    for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1440, 900], [1366, 768], [1024, 768], [720, 900], [390, 844], [320, 640]]) {
      await h.page.viewport(width, height);
      await sleep(160);
      const over = await h.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
      if (over > 0) found.push(width + "px: " + over + "px sideways");
    }
    assert.deepEqual(found, []);
    const keys = await h.call(() => [...document.querySelectorAll("#new-eval *")].filter(x => !x.children.length && /^(pr|te)[A-Z]\w*$/u.test(x.textContent.trim())).map(x => x.textContent.trim()));
    assert.deepEqual(keys, []);
  });
});

test("the helper closed while a run goes on: the state is unknown, nothing restarts, nothing is claimed", async t => {
  await withHelper(t, { slow: 300 }, async ({ h, file, outputs, close }) => {
    await h.eval("TE_POLL_MS = 800; TE_LOST_MS = 300; true");
    await setForm(h, { file });
    await makePlan(h);
    await confirm(h);
    await start(h, outputs);
    await h.until(() => st.te.run.progress.completed >= 1, "a task done");
    await close();
    await until(h, "lost");
    const four = await h.text("te-4");
    assert.match(four, /The local helper cannot be reached for now and the run's state is unknown; the page keeps reading the progress every two seconds and never starts again/u);
    assert.equal(await h.eval("!!document.getElementById('te-start') || !!document.getElementById('te-rerun-go') || !!document.getElementById('te-5')"), false, "no start, no run again, no result while it may still run");
    assert.equal(await h.call(() => wbGate({ source: "helper", used: false })), "te_busy");
    await sleep(1200);
    assert.equal(await h.eval("st.te.run.state"), "lost", "still unknown");
    assert.equal(h.calls("run").length, 1);
  });
});
