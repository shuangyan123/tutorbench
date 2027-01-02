// Study records, student calibration links and pre-run checks (OBS-002 B8-B on Codex's B8-A contract, app/22-study.js)
// in a real browser: Chrome or Chromium over the DevTools protocol (scripts/website-browser.mjs), with synthetic
// material only. The page from file://, and the page served by the real local helper over this checkout's own Core
// (dist/, from `npm run build`): POST /api/research-record for the record, the B5 spec import's POST /api/plan for the
// preflight, and real offline replays (no model is called, no paid API is reached). There is no mock and no preview
// data: a test that needs an answer the real helper gives only when something is wrong replaces that one answer and
// says so where it does.
//
// - Chapter I imports the person's own record (a file or pasted text) and sends it exactly as read, with the ledger
//   root named on the page; Core's answer is held to the page's fingerprint, the evaluationId and every batch by id in
//   the record's order. Spec, ledger batch and calibration link stay three words in three columns; qualification is
//   always unknown; what the contract does not give (protocol groups, a compiled config fingerprint, calibration
//   quality, coverage) is said to be not given.
// - Core's answer is about the batches in the ledger at the root named on the page, never about the dossier the page
//   loaded (R01, GPT's final B8 review). Chapters II and V and the reliability row give it to the dossier only when the
//   page proves the two are one batch (a receipt of an execution the helper started in that root, whose progress is in
//   the one folder the dossier's files come from); otherwise "this dossier's attribution not verified". A folder of the
//   same name, another folder's batch of the same id and two folders loaded together never get ledger A's "verified".
// - Chapters II and V and the reliability row read only that held answer; "link checked" is never a calibration
//   passed; the same series or a prior batch is never a dependency.
// - Plate IV shows Core's preflight as it is (missing or not in the contract's form: unknown), and the gate stays
//   Core's canRun, the confirmation and the one-time check at /api/run.
// - A new text, a new ledger root, a plan or run that changed, an expired answer, a helper lost, a timeout, a late
//   answer and an answer that breaks the contract each take the answer away; nothing old is shown.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and `npm run build` for the helper.
/* global rrBasis, DataTransfer, Event, File, T, fetch, document, loadFiles, openDossier, preBlock, render, setTimeout, st, window */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { pressOn, RUN_SHOWN } from "./browser-press.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const sha256 = data => "sha256:" + createHash("sha256").update(data).digest("hex");
const EXAMPLE = readFileSync(join(repo, "examples/premium/research-record.v0.1.json"), "utf8");
const SPEC = readFileSync(join(repo, "examples/premium/evaluation-spec.v0.1.json"), "utf8");
// A synthetic study: a made-up evaluation id and question, never a real one.
const EVAL = "eval-5b8a0c1e2d3f4a5b6c7d8e9f0a1b2c3d";
const QUESTION = "Does the synthetic tutor keep the tiles idea in view? (synthetic test)";
const recordOf = (batches, { design = batches.length === 1 ? "single" : batches.length === 2 ? "paired" : "descriptive", question = QUESTION, evaluationId = EVAL } = {}) =>
  JSON.stringify({ schema: "tutorbench.research-record", schemaVersion: "0.1", evaluationId, question, design, batches }, null, 2) + "\n";

async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, origin = null } = {}, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => { if (m.method === "Network.requestWillBeSent" && !local(m.params.request.url)) external.push(m.params.request.url); return false; }, "requests", 900000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 900000).promise.catch(() => {});
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: lang === "zh" ? 'try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch {}' : 'try { localStorage.setItem("premium-dashboard-lang", "en"); } catch {}' });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: SPY });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(150);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: selector => pressOn(page, selector),
      // Text typed as a person would: the value set, then the event the field listens to.
      fill: async (selector, value, event = "input") => {
        assert.ok(await page.call((q, v, ev) => { const n = document.querySelector(q); if (!n) return false; n.focus(); n.value = v; n.dispatchEvent(new Event(ev, { bubbles: true })); return true; }, selector, value, event), selector);
        await sleep(200);
      },
      // A file as the file picker hands it to the page, as bytes.
      file: async (id, bytes, name) => {
        assert.ok(await page.call((i, list, n) => {
          const input = document.getElementById(i);
          if (!input) return false;
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(list)], n, { type: "application/json" }));
          input.files = dt.files;
          input.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }, id, [...Buffer.from(bytes)], name), "the file input " + id);
        await sleep(250);
      },
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr);
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
      has: sel => page.call(q => !!document.querySelector(q), sel),
      lang: async l => { await page.call(x => { st.lang = x; render(); return true; }, l); await sleep(150); },
      open: async (id, ch) => { await page.call((i, c) => { openDossier(i, c); return true; }, id, ch); await sleep(250); },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

// Every call the page makes, with its body, in order. For a test only: one answer replaced (stub), held back (delay) or
// with values of the real answer changed (alter), each said where it is used; none is an answer the page may accept.
const SPY = `(() => {
  if (window.__spy) return true;
  window.__spy = { calls: [], stub: {}, delay: {}, alter: {} };
  const real = window.fetch;
  window.fetch = async (u, o) => {
    const key = ((o && o.method) || "GET") + " " + String(u).split("?")[0];
    window.__spy.calls.push([key, o && o.body ? JSON.parse(o.body) : null]);
    const fake = window.__spy.stub[key];
    if (fake) { delete window.__spy.stub[key]; return new Response(typeof fake.body === "string" ? fake.body : JSON.stringify(fake.body), { status: fake.status, headers: { "content-type": "application/json" } }); }
    const wait = window.__spy.delay[key];
    if (wait) delete window.__spy.delay[key];
    const r = await real(u, o);
    if (wait) await new Promise(done => setTimeout(done, wait));
    const alter = window.__spy.alter[key];
    if (alter) {
      delete window.__spy.alter[key];
      const v = await r.json();
      for (const [path, value] of alter) { let x = v; for (const k of path.slice(0, -1)) x = x[k]; if (value === undefined) delete x[path[path.length - 1]]; else x[path[path.length - 1]] = value; }
      return new Response(JSON.stringify(v), { status: r.status, headers: { "content-type": "application/json" } });
    }
    return r;
  };
  return true; })()`;
const calls = (h, key) => h.call(k => window.__spy.calls.filter(c => c[0] === k), key);
const posts = h => h.call(() => window.__spy.calls.map(c => c[0]).filter(k => k.startsWith("POST ")));
const stub = (h, key, status, body) => h.call((k, s, b) => { window.__spy.stub[k] = { status: s, body: b }; return true; }, key, status, body);
const delay = (h, key, ms) => h.call((k, m) => { window.__spy.delay[k] = m; return true; }, key, ms);
const alter = (h, key, changes) => h.call((k, c) => { window.__spy.alter[k] = c; return true; }, key, changes);
const RR = "POST /api/research-record";
// The helper's heartbeat has told the page how the last run ended, so nothing is asked again on its own from here: the same as
// when the page comes back into sight, instead of up to 15 s later in the middle of something else.
const caughtUp = async (h, env) => {
  const last = (await env.ok("GET", "/api/hello")).run;
  assert.equal(last && last.state, "exited", "the run has ended");
  await h.until(id => {
    const r = st.wb.helper && st.wb.helper.hello && st.wb.helper.hello.run;
    if (r && r.state === "exited" && r.invocationId === id) return !st.rr || (st.rr.state !== "loading" && (!st.rr.held || st.rr.held.basis === rrBasis()));
    document.dispatchEvent(new Event("visibilitychange"));
    return false;
  }, "the helper's heartbeat after the run", 300, [last.invocationId]);
};
const settled = h => h.until("!!st.rr && st.rr.state !== 'loading'", "Core's answer to the record", 200);
// The page's own state of the record, as the tests read it.
const rr = h => h.eval("(() => { const r = st.rr; return { state: r.state, why: r.why, error: r.error, problems: r.problems.slice(), held: !!r.held, out: r.out, text: r.text, answer: r.held ? r.held.answer : null }; })()");
// Chapter I's batch table: number, batch, place, spec, ledger batch, calibration link, page count.
const table = h => h.call(() => [...document.querySelectorAll("#sy-table tbody tr")].map(tr => [...tr.children].map(c => c.textContent.replace(/\s+/gu, " ").trim())));
const coreCols = rows => rows.map(r => [r[3], r[5].split(" · ")[0], r[4]]).map(([s, c, b]) => [s, b, c]);
// Text pasted into chapter I's import and used, as a person would; paste waits for Core's answer.
async function pasteNow(h, text) {
  await h.call(() => { const d = document.getElementById("rr-paste"); d.open = true; return true; });
  await h.fill("#rr-paste-text", text);
  await h.click("#rr-paste-use");
}
async function paste(h, text) {
  await pasteNow(h, text);
  await settled(h);
}
// The reliability table's row for the student calibration: its class, state and basis.
const calRow = h => h.call(() => {
  const tr = [...document.querySelectorAll("#dos-reliability table.dr-table tbody tr")].find(r => /Student calibration|模拟学生校准/u.test(r.querySelector("th").textContent));
  return tr ? { cls: tr.className, state: tr.children[1].textContent, what: tr.children[2].textContent } : null;
});
// Rows of a plate's list: [term, value].
const listOf = (h, sel) => h.call(q => [...document.querySelectorAll(q + " .sy-list > div")].map(d => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.replace(/\s+/gu, " ").trim()]), sel);
// The open chapter's plates in reading order (chapter I's own conclusion, the tutors' board, then the study record).
const plates = h => h.eval("[...document.querySelectorAll('#plates section.sec')].filter(s => s.getClientRects().length).map(s => s.id)");

test("file page, both languages: the record is read as written and never checked; nothing is asked, nothing reads as verified, and no preview data is left", { timeout: 180000 }, async () => {
  await withPage({}, async h => {
    await h.sample();
    // No frame left: no preview views, no hand-put hooks, no gate of its own, no frame words.
    assert.equal(await h.eval("typeof prePut === 'undefined' && typeof preHold === 'undefined' && typeof studyHeadLine === 'undefined' && !('WIRED' in ObservatoryStudy) && !('sy' in st)"), true);
    const keys = await h.call(() => [Object.keys(T.zh), Object.keys(T.en)]);
    for (const k of keys[0].concat(keys[1])) assert.doesNotMatch(k, /Unwired|^syGroup|^syBoundary_|^syVerdict|^syDim_|^syCov_|^wbGate_preflight|^syLink_/u, k);
    // Every study word in both languages.
    const mine = ks => ks.filter(k => /^(rr|sy|drCalib)/u.test(k)).sort();
    assert.deepEqual(mine(keys[0]), mine(keys[1]));
    const id = await h.eval("st.dataset.batches.find(b => b.kind !== 'calibration' && b.kind !== 'calibration-probe').batchId");
    for (const lang of ["en", "zh"]) {
      await h.lang(lang);
      await h.open("premium/" + id, "conclusion");
      assert.deepEqual(await plates(h), ["dos-conclusion", "board", "dos-study"], "the batch's own conclusion and board first, then the study record");
      assert.equal(await h.text("#rr-state"), lang === "zh" ? "离线：文件页不核验研究记录" : "Offline: a file page checks no study record");
      assert.equal(await h.eval("document.getElementById('rr-check').disabled"), true);
      assert.equal(await h.has("#sy-record"), false);
      await h.open("premium/" + id, "protocol");
      assert.deepEqual((await plates(h)).slice(-1), ["dos-spec"]);
      assert.match(await h.text("#dos-spec"), lang === "zh" ? /没有经 Core 核验的研究记录/u : /No study record checked by Core/u);
      await h.open("premium/" + id, "reliability");
      const row = await calRow(h);
      assert.match(row.cls, /dr-unset/u);
      assert.match(row.what, lang === "zh" ? /没有经 Core 核验的研究记录/u : /No study record checked by Core/u);
      assert.match(await h.text("#dos-calib-dep"), lang === "zh" ? /没有经 Core 核验/u : /No study record checked by Core/u);
    }
    // The example record through the file picker: read as written, every Core column "not checked", nothing sent.
    await h.lang("en");
    await h.open("premium/" + id, "conclusion");
    await h.file("rr-file", EXAMPLE, "research-record.v0.1.json");
    await h.until("!!st.rr.pageSha", "the page's fingerprint");
    assert.equal(await h.eval("st.rr.text"), EXAMPLE, "the text as read");
    assert.equal(await h.eval("st.rr.pageSha"), sha256(EXAMPLE));
    assert.equal(await h.text("#rr-state"), "Offline: the record's text only, not checked");
    assert.match(await h.text("#sy-record .sy-asread"), /not checked by Core/u);
    assert.deepEqual(await table(h), [["1", "spec-tiles", "single", "not checked", "not checked", "not checked", "this page holds none of its records"]]);
    const facts = Object.fromEntries(await listOf(h, "#sy-record"));
    assert.equal(facts["Research question (as written)"], "How does the synthetic tutor respond on the tiles card?");
    assert.equal(facts.evaluationId, "eval-18326ccd9770406491ec3937f7ee169c");
    assert.equal(facts["Research eligibility"], "unknown (Core does not decide it here)");
    assert.equal(facts["In the record, by this batch id"], "the record does not list batch " + id);
    assert.equal(facts["This dossier's attribution"], undefined, "no attribution line for a batch the record does not list");
    assert.match(await h.text("#dos-study .dos-limits"), /gives no protocol key/u);
    assert.equal(await h.eval("document.getElementById('rr-check').disabled"), true);
    assert.deepEqual(await h.call(() => window.__spy.calls.filter(c => c[0].includes("/api/")).length), 0, "no request at all");
    // A file Core would never see: too large, or not UTF-8. Nothing is read.
    await h.file("rr-file", "x".repeat(256 * 1024 + 1), "big.json");
    assert.match(await h.text("#dos-study .wb-err"), /over the contract's 256 KiB limit/u);
    await h.file("rr-file", Buffer.from([0x7b, 0xff, 0xfe, 0x7d]), "latin.json");
    assert.match(await h.text("#dos-study .wb-err"), /latin\.json is not UTF-8 text/u);
    assert.equal(await h.eval("st.rr.text"), EXAMPLE, "the last text read stays");
    // Plate IV of a plan read from a file: no preflight from Core, every check unknown, never a pass.
    assert.match(await h.call(() => preBlock({ source: "file" }).textContent), /A plan read from a file has no pre-run checks from Core: every check is unknown\./u);
    // No sideways scroll from 320 to 3840 px with a record and its table, in either language.
    for (const lang of ["en", "zh"]) {
      await h.lang(lang);
      for (const w of [320, 390, 768, 1024, 1440, 1920, 2560, 3840]) {
        await h.page.viewport(w, 900);
        await sleep(120);
        const over = await h.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth");
        assert.ok(over <= 0, lang + " " + w + " px scrolls sideways by " + over);
      }
    }
  });
});

// ---------- with the helper and Core ----------
const built = () => existsSync(join(repo, "dist/src/premium/research-record.js")) && existsSync(join(repo, "dist/src/premium/evaluation-spec.js"));
async function withHelper(t, tag, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const name = "study-browser-" + tag + "-" + process.pid, profiles = join(repo, "runs/workbench/profiles"), profile = join(profiles, name), out = "runs/" + name;
  mkdirSync(profiles, { recursive: true });
  cpSync(join(repo, "examples/premium"), profile, { recursive: true });
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen(), origin = url.replace(/\/$/u, "");
  let closed = false;
  const api = async (method, path, body) => {
    const r = await fetch(origin + path, { method, headers: { "x-observatory-token": wb.token, "content-type": "application/json", origin }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, v: await r.json() };
  };
  const ok = async (method, path, body) => { const r = await api(method, path, body); assert.equal(r.status, 200, path + " " + JSON.stringify(r.v)); return r.v; };
  try {
    await run({ url, origin, name, profile, out, api, ok, spec: change => specOf(name, change), close: async () => { if (!closed) { closed = true; await wb.close(); } } });
  } finally {
    if (!closed) await wb.close();
    rmSync(profile, { recursive: true, force: true });
    for (const d of [out, out + "-twin"]) rmSync(join(repo, d), { recursive: true, force: true });
    const specs = join(repo, "runs/workbench/specs");
    if (existsSync(specs)) {
      for (const d of readdirSync(specs)) {
        const source = join(specs, d, "source.json");
        if (existsSync(source) && readFileSync(source, "utf8").includes(name)) rmSync(join(specs, d), { recursive: true, force: true });
      }
    }
    for (const d of [specs, profiles, join(repo, "runs/workbench")]) try { rmdirSync(d); } catch { /* not empty, or not there */ }
  }
}
// Codex's example spec with the test's own profile, batch and question (so nothing it writes is anyone else's).
function specOf(name, change = () => {}) {
  const s = JSON.parse(SPEC);
  s.batchId = name;
  s.materials.profile = name;
  s.question = QUESTION;
  change(s);
  return JSON.stringify(s, null, 2) + "\n";
}
// A plan of one form, run to its end, through the helper as the page would (the B4 rules: canRun, then one start).
async function runForm(ok, form) {
  const p = await ok("POST", "/api/plan", form);
  assert.equal(p.canRun, true, JSON.stringify(p.plan && p.plan.blockers));
  let r = await ok("POST", "/api/run", { planId: p.planId, ...form });
  for (let n = 0; r.state === "running" && n < 400; n++) { await sleep(100); r = await ok("GET", "/api/run"); }
  assert.equal(r.exitCode, 0, r.stderr);
  return p;
}
// The test's spec compiled and run in its own folder; on request a batch of the same id in a twin folder (other
// materials), a student calibration of the same scope in the same folder, and a second spec in Chinese only.
async function prepare({ ok, name, out, spec }, { run = true, twin = false, cal = false, other = false } = {}) {
  const c = await ok("POST", "/api/compile-spec", { source: spec() });
  const a = c.artifact, form = { target: a.target, options: [...a.options, ["out", out]] }, cfg = JSON.parse(readFileSync(join(repo, a.configPath), "utf8"));
  const made = { c, a, form };
  if (run) await runForm(ok, form);
  if (twin) {
    const path = "runs/workbench/profiles/" + name + "/twin.json";
    writeFileSync(join(repo, path), JSON.stringify({ ...cfg, repeats: 2 }));
    await runForm(ok, { target: "run", options: [["config", path], ...a.options.slice(1), ["out", out + "-twin"]] });
  }
  if (cal) {
    made.calId = name + "-cal";
    const path = "runs/workbench/profiles/" + name + "/cal.json";
    writeFileSync(join(repo, path), JSON.stringify({ ...cfg, batchId: made.calId, kind: "calibration" }));
    await runForm(ok, { target: "calibrate", options: [["config", path], ...form.options.slice(1)] });
    made.calSha = sha256(readFileSync(join(repo, out, "batches", made.calId + ".json")));
  }
  if (other) {
    made.otherId = name + "-zh";
    made.other = await ok("POST", "/api/compile-spec", { source: spec(s => { s.batchId = made.otherId; s.languages = ["zh-CN"]; }) });
  }
  return made;
}
// The files of a folder, as the folder picker hands them to the page (paths start with its name).
function folderFiles(dir, as) {
  const files = [];
  const walk = (d, at) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p, at + f.name + "/"); else if (!f.name.startsWith(".")) files.push({ path: at + f.name, text: readFileSync(p, "utf8") }); } };
  walk(dir, as + "/");
  return files;
}
// Folders picked together under one parent (each [dir, path under the parent]), as one folder pick hands them over.
const loadFolders = async (h, dirs, name) => {
  await h.call(async (list, n) => { const fs = list.map(x => { const f = new File([x.text], x.path.split("/").pop()); f.fullPath = x.path; return f; }); await loadFiles(fs, n); return true; }, dirs.flatMap(([d, as]) => folderFiles(d, as)), name);
  await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder read");
};
const loadFolder = (h, dir, name) => loadFolders(h, [[dir, name]], name);
// The dossier's attribution as chapter I, II and V and the reliability row say it, for a batch the record lists.
const attrOf = async (h, name) => {
  await h.open("premium/" + name, "conclusion");
  const one = Object.fromEntries(await listOf(h, "#sy-record"))["This dossier's attribution"], row = (await table(h)).find(r => r[1].startsWith(name + " · "));
  await h.open("premium/" + name, "protocol");
  const two = await listOf(h, "#dos-spec"), twoText = await h.text("#dos-spec");
  await h.open("premium/" + name, "reliability");
  const cal = await calRow(h), five = await listOf(h, "#dos-calib-dep"), fiveText = await h.text("#dos-calib-dep");
  return { one, row, two, twoText, cal, five, fiveText };
};
// Ledger A's checks given to nothing on this page: chapter I keeps them as the ledger's, chapters II and V and the
// reliability row say the dossier's attribution is not verified, and why.
async function notThisDossier(h, name, out, why) {
  const a = await attrOf(h, name);
  assert.equal(a.one, "this dossier's attribution not verified · " + why, "chapter I");
  assert.equal(a.row[1], name + " · same id as this dossier · attribution not verified");
  assert.deepEqual(a.two, [["This dossier's attribution", "this dossier's attribution not verified · " + why],
    ["Checks in the ledger", "Core's spec and ledger checks of the record's batch with this id (ledger " + out + ") are shown in chapter I only; they are not a spec source checked for this dossier."]], "chapter II");
  assert.doesNotMatch(a.twoText, /spec matches|ledger matches|Spec text fingerprint/u);
  assert.deepEqual([a.cal.cls, a.cal.state], ["dr-unattributed", "attribution not verified"], "the reliability row");
  assert.equal(a.cal.what, "This dossier's attribution is not verified: the study record lists a batch with id " + name + ", and Core checked that batch in ledger " + out + "; " + why + ". The ledger's checks are shown in chapter I only; this dossier cannot be taken as calibrated.");
  const v = Object.fromEntries(a.five);
  assert.deepEqual([v["This dossier's attribution"], v["Link check (Core)"], v["Calibration quality verdict"], v["Research eligibility"]],
    ["this dossier's attribution not verified · " + why, "not checked for this dossier (attribution not verified)", "not given by the contract", "unknown (Core does not decide it here)"], "chapter V");
  assert.doesNotMatch(a.fiveText, /link checked · |Declared calibration batch/u);
  return a;
}
const WHY_NONE = o => "this page knows no execution of this batch the helper started in ledger " + o + "; a folder of the same name or the same batch id proves nothing";
const WHY_MISS = o => "this page knows an execution of this batch the helper started in ledger " + o + ", but its files of the batch do not all come from the one folder holding that progress";
const WHY_FOLDERS = "this page holds the batch from 2 folders and cannot tell them apart";
const PROVEN = o => new RegExp("^proven: the progress of execution [0-9a-f]{8}…, which the helper started in ledger " + o.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&") + ", is in the one folder all of this batch's files on this page come from$", "u");
const ready = "!!(st.wb && st.wb.helper && st.wb.helper.hello)";
const idle = h => h.until("!st.wb.busy", "the helper call to end", 300);
// Codex's preflight for this spec planned as it is (workbench-e2e): Core's words, read as they are.
const PRE = { plan: "warning", materials: "pass", modelPins: "pass", casePins: "pass", budget: "unknown", authorization: "pass", comparison: "unknown", qualification: "unknown" };
const preRows = h => h.call(() => [...document.querySelectorAll("#ne-pre tbody tr")].map(tr => [tr.getAttribute("data-check"), tr.children[0].textContent, tr.children[1].textContent]));

test("with the helper (joint): Plate IV shows Core's preflight as given and never as a permission; the record imported in chapter I is checked by Core with spec, ledger batch and calibration link apart; a new ledger root, a run and a new text each check again; the answer reaches the dossier only with the run's proof, never for another folder of the same batch id or two folders together", { timeout: 600000 }, async t => {
  await withHelper(t, "ok", async env => {
    const { url, origin, name, out, spec } = env;
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(ready + " && !!document.getElementById('sp-text')", "the helper", 200);
      // The spec imported, checked, compiled and planned through the page (B5-B), into the test's own folder.
      await h.file("sp-file", spec(), "spec.json");
      await h.click("#sp-check"); await idle(h);
      await h.click("#sp-compile"); await idle(h);
      await h.fill("#sp-out", out);
      await h.click("#sp-plan"); await idle(h);
      await h.until("!!st.sp.plan", "Core's plan", 200);
      assert.deepEqual(await h.eval("st.sp.plan.pre"), { state: "ok", checks: PRE, missing: [] }, "Core's preflight, as Core gave it");
      assert.deepEqual(await preRows(h), [["plan", "Plan", "warning"], ["materials", "Materials", "pass"], ["modelPins", "Models pinned", "pass"], ["casePins", "Case versions pinned", "pass"],
        ["budget", "Budget", "unknown"], ["authorization", "May run here", "pass"], ["comparison", "Comparison", "unknown"], ["qualification", "Research eligibility", "unknown"]]);
      assert.equal(await h.text("#ne-pre-counts"), "pass 4 · warning 1 · blocked 0 · unknown 3");
      assert.match(await h.text("#ne-pre .ne-pre-detail"), /^The plan as written · blockers: — · warnings: \S+/u);
      assert.match(await h.text("#ne-pre .ne-pre-rule"), /^A pass says only that this one check is met: it is not a permission to start and judges no research validity\.$/u);
      // What a short name leaves out is said on it, and in the plate's fold for who has no pointer: the config alone for the
      // pins, the helper's offline conditions (never a paid or live run) for where it may run; and who decides in the end.
      const less = { modelPins: "Only whether the config names a fixed version of each model.", authorization: "Only whether the local helper can run it offline now: no authorization of a paid or live run." };
      for (const [k, word] of Object.entries(less)) assert.equal(await h.eval(`document.querySelector('#ne-pre tr[data-check="${k}"] [data-tip]').dataset.tip`), word);
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#ne-pre details.techd .ne-pre-what')].map(n => n.textContent)"), ["Models pinned: " + less.modelPins, "May run here: " + less.authorization]);
      assert.match(await h.text("#ne-pre details.techd .ne-pre-who"), /canRun.*line-by-line confirmation.*one-time check at \/api\/run/u);
      assert.equal(await h.eval("document.getElementById('ne-pre').classList.contains('ne-pre-unknown')"), true, "unknown checks colour the plate as unknown, never as a pass");
      // Shown only: the gate is Core's canRun and the page's B4 rules, with warnings and unknowns as they are.
      assert.equal(await h.eval("wbGate(st.sp.plan)"), null);
      // Replaced answers (said so): a plan whose preflight says pass everywhere but Core cannot run it is not confirmable;
      // a preflight not in the contract's form, or none, is every check unknown.
      await alter(h, "POST /api/plan", [[["canRun"], false], ...Object.keys(PRE).map(k => [["preflight", "checks", k], "pass"])]);
      await h.click("#sp-plan"); await idle(h);
      await h.until("st.sp.plan && st.sp.plan.canRun === false", "the replaced plan", 200);
      assert.equal(await h.eval("st.sp.plan.pre.checks.authorization"), "pass");
      assert.equal(await h.eval("wbGate(st.sp.plan)"), "cannot", "eight passes never stand in for canRun");
      await alter(h, "POST /api/plan", [[["preflight", "overall"], "pass"]]);
      await h.click("#sp-plan"); await idle(h);
      await h.until("st.sp.plan && st.sp.plan.pre.state === 'invalid'", "the broken preflight", 200);
      assert.equal(await h.text("#ne-pre .ne-pre-state"), "Core's pre-run checks break the contract: every check is unknown.");
      assert.equal(await h.has("#ne-pre tbody"), false);
      await alter(h, "POST /api/plan", [[["preflight"], undefined]]);
      await h.click("#sp-plan"); await idle(h);
      await h.until("st.sp.plan && st.sp.plan.pre.state === 'absent'", "no preflight", 200);
      assert.equal(await h.text("#ne-pre .ne-pre-state"), "Core gave no pre-run checks for this plan (an older Core): every check is unknown.");
      // Core's own answer again: ticked, confirmed and started once, through B4's rules.
      await h.click("#sp-plan"); await idle(h);
      await h.until("st.sp.plan && st.sp.plan.pre.state === 'ok' && st.sp.plan.canRun === true", "Core's plan again", 200);
      for (const k of ["size", "money", "issues", "versions", "source"]) await h.click("#ne-rev-" + k);
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run && st.wb.run.state === 'exited' && st.wb.live && st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run's end", 400);
      assert.equal((await calls(h, "POST /api/run")).length, 1, "one start");
      await caughtUp(h, env);
      const compiled = await h.eval("st.sp.compile.ans");
      // The folder the run wrote, opened in the page; the batch's dossier, chapter I.
      await loadFolder(h, join(repo, out), name);
      await h.open("premium/" + name, "conclusion");
      assert.deepEqual(await plates(h), ["dos-conclusion", "board", "dos-study"]);
      assert.equal(await h.text("#rr-state"), "No study record imported");
      assert.equal(await h.eval("document.getElementById('rr-out').value"), "runs/premium");
      // The person's record for this batch, picked as a file: sent as read, with the ledger root on the page.
      const record = recordOf([{ batchId: name, sourceSha256: compiled.sourceSha256, calibration: null }]);
      await h.file("rr-file", record, "study.json");
      await settled(h);
      assert.deepEqual((await calls(h, RR)).map(c => c[1]), [{ source: record, out: "runs/premium" }], "the record's text, byte for byte, and the root");
      let s = await rr(h);
      assert.equal(s.state, "ok");
      assert.equal(s.answer.recordSha256, sha256(record), "Core's fingerprint is the page's");
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "cannot check", "none declared"]], "spec matches while this root holds no such batch: two separate checks");
      // The run this page started wrote another root: Core's answer is that root's, never this dossier's.
      assert.equal((await table(h))[0][1], name + " · same id as this dossier · attribution not verified");
      assert.equal(Object.fromEntries(await listOf(h, "#sy-record"))["This dossier's attribution"], "this dossier's attribution not verified · " + WHY_NONE("runs/premium"));
      assert.equal(await h.text("#dos-study .sy-ledger-of"), "Core's three columns are about the batches in ledger runs/premium, not the dossier this page loaded; whether they are the same batch is under \"This dossier's attribution\" above.");
      // The ledger the run wrote: the old answer goes, and Core is asked again for that root.
      await h.fill("#rr-out", out, "change");
      await settled(h);
      s = await rr(h);
      assert.deepEqual([s.state, s.why, s.out], ["ok", "out", out]);
      assert.deepEqual((await calls(h, RR)).map(c => c[1].out), ["runs/premium", out]);
      const rows = await table(h);
      assert.deepEqual(rows[0].slice(0, 6), ["1", name + " · this dossier", "single", "spec matches", "ledger matches", "none declared"]);
      assert.match(rows[0][6], /^scored \d+ of 1 · judge configuration /u, "the page's own count of this batch alone");
      assert.match(await h.text("#rr-state"), /^Core answered · .+ · checked again: the ledger root changed$/u);
      const facts = Object.fromEntries(await listOf(h, "#sy-record"));
      assert.deepEqual([facts["Research question (as written)"], facts.Design, facts.evaluationId, facts["Research eligibility"], facts["In the record, by this batch id"]],
        [QUESTION, "single batch", EVAL, "unknown (Core does not decide it here)", "batch 1 of 1 · single"]);
      // The execution this page saw the helper start in that root, its progress in the one folder the dossier comes from.
      assert.match(facts["This dossier's attribution"], PROVEN(out));
      assert.match(facts["Record fingerprint"], new RegExp("^" + sha256(record).slice(7, 19) + "… · the same in Core's answer$", "u"));
      assert.match(await h.text("#dos-study .dos-limits"), /None says a calibration is good or grants research eligibility.*gives no protocol key.*never in an evidence pack/u);
      // II: the spec check and the ledger batch check, each its own line; what the contract does not give, said so.
      await h.open("premium/" + name, "protocol");
      const two = await listOf(h, "#dos-spec");
      assert.deepEqual(two[0][0], "This dossier's attribution");
      assert.match(two[0][1], PROVEN(out));
      assert.deepEqual(two.slice(1), [
        ["Spec text fingerprint (as declared)", compiled.sourceSha256.slice(7, 19) + "…"],
        ["Spec check (Core)", "spec matches · the compiled materials exist, and their batch id and research question match the record"],
        ["Compiled config fingerprint", "not given by the contract"],
        ["Ledger batch check (a separate check)", "ledger matches · this batch in the ledger matches the compiled materials"],
      ]);
      // V: no calibration declared; never calibrated.
      await h.open("premium/" + name, "reliability");
      let row = await calRow(h);
      assert.deepEqual([row.cls, row.state], ["dr-unset", "not established"]);
      assert.match(row.what, /^The study record declares no calibration for this batch; it cannot be taken as calibrated\./u);
      assert.equal(Object.fromEntries(await listOf(h, "#dos-calib-dep"))["Link check (Core)"], "none declared · nothing declared, so no link to check");
      // A run the page did not start (a student calibration of the same scope, through the helper): the helper's
      // heartbeat sees the new execution, the answer goes and Core is asked again.
      const n = (await calls(h, RR)).length;
      const made = await prepare(env, { run: false, cal: true });
      await h.until(k => window.__spy.calls.filter(c => c[0] === "POST /api/research-record").length > k && st.rr.state === "ok", "the check after the run", 300, [n]);
      assert.equal((await rr(h)).why, "moved");
      await caughtUp(h, env);
      // Same materials, same folder: still no dependency, because the record declares none.
      assert.equal((await calRow(h)).state, "not established");
      // The record with the calibration declared, pasted: the link is checked, and that is all it says.
      const linked = recordOf([{ batchId: name, sourceSha256: compiled.sourceSha256, calibration: { batchId: made.calId, batchSha256: made.calSha } }]);
      await h.open("premium/" + name, "conclusion");
      await paste(h, linked);
      s = await rr(h);
      assert.deepEqual([s.state, s.why, s.text === linked], ["ok", "text", true]);
      // Asked again by hand, the plate is drawn anew twice, and the line being read stays where it is.
      const line = () => h.eval("Math.round(document.getElementById('rr-check').getBoundingClientRect().top)");
      await h.eval("document.getElementById('rr-check').scrollIntoView({ block: 'center' }); true");
      const was = await line();
      await h.click("#rr-check");
      await settled(h);
      assert.ok(Math.abs(await line() - was) < 2, "the page stays where it was read");
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "ledger matches", "link checked"]]);
      assert.match((await table(h))[0][5], new RegExp("^link checked · " + made.calId + "$", "u"));
      await h.open("premium/" + name, "reliability");
      row = await calRow(h);
      assert.deepEqual([row.cls, row.state], ["dr-verified", "link checked"]);
      assert.equal(row.what, "Core checked the link to calibration batch " + made.calId + ". That is a link check only: it says nothing about the calibration's quality and grants no research eligibility.");
      const v = Object.fromEntries(await listOf(h, "#dos-calib-dep"));
      assert.equal(v["Declared calibration batch (as written)"], made.calId + " · " + made.calSha.slice(7, 19) + "…");
      assert.match(v["Link check (Core)"], /^link checked · only that the link check passed/u);
      assert.deepEqual([v["Calibration quality verdict"], v["Coverage, item by item"], v["Research eligibility"]], ["not given by the contract", "not given by the contract", "unknown (Core does not decide it here)"]);
      assert.match(v["This dossier's attribution"], PROVEN(out));
      assert.match(await h.text("#dos-calib-dep .dos-limits"), /complete offline ordinary calibration.*No conversation is replayed.*never derives a calibration dependency from a series/u);
      // With the proof, Core's other words reach this dossier as they are: a pin that is not the calibration's bytes
      // is a problem, a question changed by one character is a spec that does not match.
      await h.open("premium/" + name, "conclusion");
      await paste(h, recordOf([{ batchId: name, sourceSha256: compiled.sourceSha256, calibration: { batchId: made.calId, batchSha256: sha256("not the batch file") } }]));
      await h.open("premium/" + name, "reliability");
      row = await calRow(h);
      assert.deepEqual([row.cls, row.state], ["dr-issue", "problem"]);
      assert.match(row.what, new RegExp("^The calibration batch " + made.calId + " the study record declares does not match", "u"));
      await h.open("premium/" + name, "conclusion");
      await paste(h, recordOf([{ batchId: name, sourceSha256: compiled.sourceSha256, calibration: null }], { question: QUESTION + "?" }));
      await h.open("premium/" + name, "protocol");
      const spec2 = Object.fromEntries(await listOf(h, "#dos-spec"));
      assert.match(spec2["Spec check (Core)"], /^spec does not match · the compiled materials' batch id or research question differs/u);
      assert.match(spec2["Ledger batch check (a separate check)"], /^cannot check · no ledger evidence/u);
      await h.open("premium/" + name, "conclusion");
      await paste(h, linked);
      // The calibration batch's own dossier: itself, and named by the record only as the declared calibration. A run
      // this page did not see start: its attribution is not verified either.
      await loadFolder(h, join(repo, out), name);
      await h.open("premium/" + made.calId, "conclusion");
      const calFacts = Object.fromEntries(await listOf(h, "#sy-record"));
      assert.equal(calFacts["In the record, by this batch id"], "the calibration declared for batch 1");
      assert.equal(calFacts["This dossier's attribution"], "this dossier's attribution not verified · " + WHY_NONE(out));
      await h.open("premium/" + made.calId, "reliability");
      assert.equal((await calRow(h)).state, "this batch");
      assert.equal(await h.has("#dos-calib-dep"), false);
      // Chinese: Core's words and the limits in the page's other language; the answer itself unchanged.
      await h.lang("zh");
      await h.open("premium/" + name, "conclusion");
      assert.deepEqual(coreCols(await table(h)), [["规格一致", "账本一致", "关联已核验"]]);
      assert.match(await h.text("#rr-state"), /^Core 已答复 · /u);
      await h.open("premium/" + name, "reliability");
      assert.equal((await calRow(h)).what, "Core 核对了与校准批次 " + made.calId + " 的关联。这只是关联核验，不代表校准质量合格，也不代表科研资格成立。");
      // R01 (GPT's final B8 review): ledger A stays checked and held; the page then loads another folder's batch of the
      // same id (B, run from other materials into a twin root, picked under the same folder name), then A and B
      // together. A's "verified" is never given to B, nor to the two read together; A alone gets it back.
      const runs = (await calls(h, RR)).length;
      await prepare(env, { run: false, twin: true });
      await h.until(k => window.__spy.calls.filter(c => c[0] === "POST /api/research-record").length > k && st.rr.state === "ok", "the check after the twin's run", 300, [runs]);
      await caughtUp(h, env);
      const heldA = (await rr(h)).answer;
      assert.deepEqual([heldA.batches[0].spec, heldA.batches[0].batch, heldA.batches[0].calibration], ["verified", "verified", "verified"], "ledger A, checked again after the twin's run");
      await loadFolder(h, join(repo, out + "-twin"), name);
      await h.open("premium/" + name, "conclusion");
      assert.equal(Object.fromEntries(await listOf(h, "#sy-record"))["当前档案归属"], "当前档案归属未核验 · 本页知道助手在账本 " + out + " 为该批次启动的执行，但本页的该批次文件并非全部来自含其进度的那一个目录");
      assert.equal((await table(h))[0][1], name + " · 与本档案同名 · 归属未核验");
      await h.open("premium/" + name, "reliability");
      assert.deepEqual([(await calRow(h)).cls, (await calRow(h)).state], ["dr-unattributed", "当前档案归属未核验"]);
      assert.match((await calRow(h)).what, new RegExp("^当前档案归属未核验：研究记录列出同名批次 " + name + "，Core 核验的是账本 " + out + " 中的该批次", "u"));
      assert.doesNotMatch(await h.text("#dos-calib-dep"), /关联已核验/u);
      await h.lang("en");
      const b = await notThisDossier(h, name, out, WHY_MISS(out));
      assert.deepEqual(coreCols([b.row]), [["spec matches", "ledger matches", "link checked"]], "chapter I keeps ledger A's checks, as the ledger's");
      assert.match(b.row[6], /^scored \d+ of 2 · /u, "the page's count is B's own folder (two repeats), never ledger A's");
      assert.deepEqual((await rr(h)).answer, heldA, "ledger A's answer unchanged and still held");
      // A and B picked together: two folders hold the batch, so neither is this dossier's proof.
      await loadFolders(h, [[join(repo, out), "both/a"], [join(repo, out + "-twin"), "both/b"]], "both");
      const both = await notThisDossier(h, name, out, WHY_FOLDERS);
      assert.equal(both.row[6], "this page loaded the same batch id from 2 folders and cannot tell which is meant, so it counts nothing");
      assert.deepEqual(coreCols([both.row]), [["spec matches", "ledger matches", "link checked"]]);
      // A alone again: proven again, and the link is this dossier's once more.
      await loadFolder(h, join(repo, out), name);
      const again = await attrOf(h, name);
      assert.match(again.one, PROVEN(out));
      assert.equal(again.row[1], name + " · this dossier");
      assert.deepEqual([again.cal.cls, again.cal.state], ["dr-verified", "link checked"]);
      assert.deepEqual((await rr(h)).answer, heldA);
      // The page wrote nothing: its POSTs are the import, the plans, the config read, one start and the record checks.
      const writes = [...new Set(await posts(h))].sort();
      assert.deepEqual(writes, ["POST /api/check-spec", "POST /api/compile-spec", "POST /api/plan", "POST /api/read-config", "POST /api/research-record", "POST /api/run"], "read-config is the workbench reading the config, a read");
    });
  });
});

test("with the helper (joint, wrong attribution and drift): ledger A's checks never given to a dossier the page cannot prove is A (A's folder without a receipt, another folder's batch of the same id, both folders together), a pin that is not the calibration's bytes, a calibration of another scope, a changed question, a batch of the same id in another folder, a record that does not name the batch, material changed after the compile and Core's refusals", { timeout: 600000 }, async t => {
  await withHelper(t, "attr", async env => {
    const { url, origin, name, out, profile } = env;
    const made = await prepare(env, { twin: true, cal: true, other: true });
    await withPage({ url: url + "#overview", origin }, async h => {
      await h.until(ready, "the helper", 200);
      await loadFolder(h, join(repo, out), name);
      await h.open("premium/" + name, "conclusion");
      await h.fill("#rr-out", out, "change");
      const mine = (calibration = { batchId: made.calId, batchSha256: made.calSha }) => ({ batchId: name, sourceSha256: made.c.sourceSha256, calibration });
      await paste(h, recordOf([mine()]));
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "ledger matches", "link checked"]], "the baseline");
      // R01: the runs were started before this page opened, so it holds no receipt of them. The folder it loaded is
      // ledger A's, by name and by batch id, and that proves nothing: Core's "verified" stays the ledger's (chapter I)
      // and never becomes this dossier's.
      await notThisDossier(h, name, out, WHY_NONE(out));
      // Another folder's batch of the same id (B, other materials), picked under the same folder name, then A and B
      // together: ledger A's answer is unchanged, and neither is given it.
      const heldA = (await rr(h)).answer;
      await loadFolder(h, join(repo, out + "-twin"), name);
      const b = await notThisDossier(h, name, out, WHY_NONE(out));
      assert.deepEqual(coreCols([b.row]), [["spec matches", "ledger matches", "link checked"]], "ledger A's checks, as the ledger's");
      assert.match(b.row[6], /^scored \d+ of 2 · /u, "B's own count");
      await loadFolders(h, [[join(repo, out), "both/a"], [join(repo, out + "-twin"), "both/b"]], "both");
      await notThisDossier(h, name, out, WHY_FOLDERS);
      assert.deepEqual((await rr(h)).answer, heldA, "ledger A's answer unchanged");
      await loadFolder(h, join(repo, out), name);
      await h.open("premium/" + name, "conclusion");
      // A pin that is not the calibration batch's bytes: Core's word for the ledger, and still not this dossier's.
      await paste(h, recordOf([mine({ batchId: made.calId, batchSha256: sha256("not the batch file") })]));
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "ledger matches", "link fails"]]);
      await h.open("premium/" + name, "reliability");
      let row = await calRow(h);
      assert.deepEqual([row.cls, row.state], ["dr-unattributed", "attribution not verified"]);
      // A pair: the second batch is a spec in Chinese only, so the same calibration is out of its scope; nothing of
      // the second batch is in this page's folder, so it is counted nowhere and added to nothing.
      await h.open("premium/" + name, "conclusion");
      await paste(h, recordOf([mine(), { batchId: made.otherId, sourceSha256: made.other.sourceSha256, calibration: { batchId: made.calId, batchSha256: made.calSha } }]));
      const pair = await table(h);
      assert.deepEqual(coreCols(pair), [["spec matches", "ledger matches", "link checked"], ["spec matches", "cannot check", "link fails"]]);
      assert.deepEqual(pair.map(r => [r[0], r[2]]), [["1", "A"], ["2", "B"]], "A and B in the record's order");
      assert.equal(pair[1][6], "this page holds none of its records");
      assert.equal(await h.has("#sy-table tfoot"), false, "no total row");
      // A question changed by one character: the spec no longer matches, and nothing after it is checked.
      await paste(h, recordOf([mine()], { question: QUESTION + "?" }));
      assert.deepEqual(coreCols(await table(h)), [["spec does not match", "cannot check", "cannot check"]]);
      await h.open("premium/" + name, "protocol");
      assert.doesNotMatch(await h.text("#dos-spec"), /spec does not match|spec matches/u, "chapter II gives no word of Core's to an unproven dossier");
      // A record that does not name this batch: nothing about this batch is claimed anywhere.
      await h.open("premium/" + name, "conclusion");
      await paste(h, recordOf([{ batchId: made.otherId, sourceSha256: made.other.sourceSha256, calibration: null }]));
      assert.equal(Object.fromEntries(await listOf(h, "#sy-record"))["In the record, by this batch id"], "the record does not list batch " + name);
      await h.open("premium/" + name, "reliability");
      row = await calRow(h);
      assert.deepEqual([row.cls, row.state], ["dr-unset", "not established"]);
      assert.match(row.what, /^The study record Core checked does not list this batch/u);
      assert.match(await h.text("#dos-calib-dep"), new RegExp("the record does not list batch " + name, "u"));
      await h.open("premium/" + name, "protocol");
      assert.match(await h.text("#dos-spec"), new RegExp("the record does not list batch " + name, "u"));
      // The same batch id in another folder, run from other materials: Core finds the ledger does not match.
      await h.open("premium/" + name, "conclusion");
      await paste(h, recordOf([mine(null)]));
      await h.fill("#rr-out", out + "-twin", "change");
      await settled(h);
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "ledger does not match", "none declared"]]);
      assert.match((await table(h))[0][6], /^scored \d+ of 1 /u, "the page's count is of the folder it opened, never Core's ledger");
      await h.fill("#rr-out", out, "change");
      await settled(h);
      // Material changed after the compile: the spec cannot be checked; restored, the next check matches again.
      const tape = join(profile, "tape.json"), bytes = readFileSync(tape);
      writeFileSync(tape, Buffer.concat([bytes, Buffer.from(" ")]));
      await h.click("#rr-check");
      await settled(h);
      assert.deepEqual(coreCols(await table(h)), [["cannot check", "cannot check", "none declared"]]);
      writeFileSync(tape, bytes);
      await h.click("#rr-check");
      await settled(h);
      assert.deepEqual(coreCols(await table(h)), [["spec matches", "ledger matches", "none declared"]]);
      // Core's refusals: a calibration that names the record's own batch, a duplicated key. No result at all.
      for (const text of [recordOf([mine({ batchId: name, batchSha256: made.calSha })]), recordOf([mine(null)]).replace("\"design\": \"single\",", "\"design\": \"single\", \"design\": \"single\",")]) {
        await paste(h, text);
        const s = await rr(h);
        assert.deepEqual([s.state, s.error, s.held], ["failed", "research_request", false]);
        assert.equal(await h.text("#rr-state"), "Check failed: Core finds the request or the record invalid (research_request). No result is shown.");
        assert.ok((await table(h)).every(r => r[3] === "not checked" && r[4] === "not checked" && r[5].startsWith("not checked")));
      }
      // Never sent: a root outside the checkout, a text over the limit.
      const before = (await calls(h, RR)).length;
      await h.fill("#rr-out", "../outside", "change");
      assert.equal(await h.eval("document.getElementById('rr-check').disabled"), true);
      assert.match(await h.text("#rr-out-note"), /must be a relative path in the checkout/u);
      assert.deepEqual([(await rr(h)).error, (await calls(h, RR)).length], ["out_bad", before]);
      await h.click("#rr-out-use");
      await settled(h);
      await paste(h, recordOf([mine(null)]).replace(QUESTION, QUESTION + " ".repeat(256 * 1024)));
      assert.deepEqual([(await rr(h)).error, (await calls(h, RR)).length], ["too_large", before + 1], "only the check for the root put back went out");
    });
  });
});

test("with the helper (joint, failures, expiry and abnormal answers): a timeout and its late answer, Core's errors, an answer that does not hold to the record in any one way, an expired answer, a newer text overtaking an older check, and a helper lost", { timeout: 600000 }, async t => {
  await withHelper(t, "fail", async env => {
    const { url, origin, name, out, close } = env;
    const made = await prepare(env, { run: true });
    const text = recordOf([{ batchId: name, sourceSha256: made.c.sourceSha256, calibration: null }]);
    const pair = recordOf([{ batchId: name, sourceSha256: made.c.sourceSha256, calibration: null }, { batchId: name + "-b", sourceSha256: sha256("other spec"), calibration: null }]);
    await withPage({ url: url + "#overview", origin }, async h => {
      await h.until(ready, "the helper", 200);
      await loadFolder(h, join(repo, out), name);
      await h.open("premium/" + name, "conclusion");
      await h.fill("#rr-out", out, "change");
      const gone = async (state, error) => {
        const s = await rr(h);
        assert.deepEqual([s.state, s.error, s.held], [state, error, false]);
        assert.ok((await table(h)).every(r => r[3] === "not checked" && r[4] === "not checked"), "no result shown");
        await h.open("premium/" + name, "reliability");
        assert.match((await calRow(h)).what, /^No study record checked by Core/u);
        await h.open("premium/" + name, "conclusion");
      };
      // A timeout: the request is cancelled, and its answer, when it comes, is never read.
      await h.eval("RR_MS = 400; true");
      await delay(h, RR, 1500);
      await paste(h, text);
      await gone("failed", "timeout");
      assert.match(await h.text("#rr-state"), /no answer in time \(timeout\)/u);
      await sleep(1600);
      await gone("failed", "timeout");
      await h.eval("RR_MS = 30000; true");
      // Core's errors (replaced answers, said so: the real helper gives these only when its Core is broken).
      for (const [status, body, word] of [[409, { error: "research_unavailable" }, "research_unavailable"], [409, { error: "research_missing" }, "research_missing"], [500, "not json", "http_500"], [409, { error: "context_blocked" }, "http_409"]]) {
        await stub(h, RR, status, body);
        await h.click("#rr-check");
        await settled(h);
        await gone("failed", word);
      }
      // Answers that do not hold to the record (the real answer, one value changed, said so): void whole.
      const breaks = [
        [[["recordSha256"], sha256(text + " ")], "recordSha256"],
        [[["evaluationId"], "eval-" + "0".repeat(32)], "evaluationId"],
        [[["schemaVersion"], "0.2"], "schemaVersion"],
        [[["qualification"], "pass"], "qualification"],
        [[["verdict"], "PASS"], "keys"],
        [[["batches", 0, "batchId"], name + "-x"], "batchOrder"],
        [[["batches", 0, "protocol"], "panel-v2"], "batchKeys"],
        [[["batches", 0, "calibration"], "verified"], "calibrationLink"],
        [[["batches", 0, "spec"], "mismatch"], "batchWithoutSpec"],
        [[["batches", 0, "batch"], "passed"], "batch"],
      ].map(([pair, rule]) => [[pair], rule]);
      for (const [change, rule] of breaks) {
        await alter(h, RR, change);
        await h.click("#rr-check");
        await settled(h);
        const s = await rr(h);
        assert.ok(s.problems.includes(rule), rule + ": " + s.problems.join(","));
        await gone("invalid", "contract");
        assert.match(await h.text("#rr-state"), new RegExp("^Core's answer breaks the contract \\(.*" + rule + ".*\\); the whole answer is void", "u"));
      }
      // A pair answered in the other order: identity and order, never matched by id alone.
      await paste(h, pair);
      assert.equal((await rr(h)).state, "ok");
      await alter(h, RR, [[["batches"], [{ batchId: name + "-b", spec: "unknown", batch: "unknown", calibration: "unlinked" }, { batchId: name, spec: "verified", batch: "verified", calibration: "unlinked" }]]]);
      await h.click("#rr-check");
      await settled(h);
      assert.ok((await rr(h)).problems.includes("batchOrder"));
      await gone("invalid", "contract");
      // Held, then expired: taken away and asked again by itself.
      await paste(h, text);
      assert.equal((await rr(h)).state, "ok");
      await h.eval("RR_TTL = 1200; true");
      await paste(h, text + " ");
      let n = (await calls(h, RR)).length;
      await h.until(k => window.__spy.calls.filter(c => c[0] === "POST /api/research-record").length > k && st.rr.state === "ok", "the expired answer asked again", 100, [n]);
      assert.equal((await rr(h)).why, "expired");
      await h.eval("RR_TTL = 600000; true");
      await h.click("#rr-check");
      await settled(h);
      // A newer text overtakes a check on its way: the older answer, coming later, is never read.
      n = (await calls(h, RR)).length;
      await delay(h, RR, 1500);
      await pasteNow(h, pair);
      await pasteNow(h, text);
      await settled(h);
      await sleep(1700);
      let s = await rr(h);
      assert.deepEqual([s.state, s.text === text, s.answer.batches.length], ["ok", true, 1], "the newer text's answer, never the older one");
      assert.deepEqual((await calls(h, RR)).slice(n).map(c => c[1].source === pair ? "pair" : c[1].source === text ? "text" : "?"), ["pair", "text"]);
      // The helper lost: its heartbeat takes the answer away; nothing is shown as checked afterwards.
      await close();
      await h.until("st.rr.state === 'failed'", "the heartbeat to notice", 250);
      s = await rr(h);
      assert.deepEqual([s.held, s.error], [false, "helper_unreachable"]);
      assert.equal(await h.text("#rr-state"), "Check failed: the local helper cannot be reached. No result is shown.");
    });
  });
});

test("with a helper over a checkout without Core's record module: Core is missing, said in its own word, and nothing is made up", { timeout: 300000 }, async t => {
  await withHelper(t, "missing", async env => {
    const { name, out } = env;
    await prepare(env, { run: true });
    // A second helper, over an empty checkout: the page it serves is this one; its Core has no record module.
    const root = mkdtempSync(join(tmpdir(), "study-helper-"));
    const { createWorkbench } = await import("./workbench-server.mjs");
    const wb = createWorkbench({ root });
    const url = await wb.listen();
    try {
      await withPage({ url: url + "#overview", origin: url.replace(/\/$/u, "") }, async h => {
        await h.until(ready, "the helper", 200);
        await loadFolder(h, join(repo, out), name);
        await h.open("premium/" + name, "conclusion");
        await h.file("rr-file", EXAMPLE, "research-record.v0.1.json");
        await settled(h);
        const s = await rr(h);
        assert.deepEqual([s.state, s.error, s.held], ["failed", "research_missing", false]);
        assert.equal(await h.text("#rr-state"), "Check failed: Core lacks the study record module (research_missing; run npm run build). No result is shown.");
        assert.deepEqual((await calls(h, RR)).map(c => c[1]), [{ source: EXAMPLE, out: "runs/premium" }]);
      });
    } finally {
      await wb.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
