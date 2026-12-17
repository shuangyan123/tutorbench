// The external spec import in a real browser (OBS-002 B5-B). Chrome or Chromium over CDP, as the other Observatory
// browser tests, with synthetic material only: the page from file://, the website's demo copy, the page served by the
// real local helper (which has no spec interface yet), and the same helper behind the prototype's MOCK spec check
// (spec-mock/, Node side, never the browser). No model is called and no paid API is reached; runs are offline replays.
//
// - A third way into the new evaluation, no new rail entry: a JSON file (picked or dropped) or pasted text, read as a
//   structured preview (question, models, cases, scoring contract, budget) and as its text, without the page judging it.
// - Core's answer (mock until Codex's S1/S2 contract): pass, warnings and blocks, each at its place in the preview and
//   the text; a block holds the compile; warnings are read and ticked once per check; the page never fixes the text.
// - Any change of the text, even back to the same bytes, makes the check, the compile, the plan and the confirmation
//   stand for the earlier text; a late answer is dropped; an answer for other text or another check is never used.
// - A mock compile's plan is read only: never confirmed, never started, even when the page is pushed to.
// - A compile that is the check's own leads into B4's plan, the five lines ticked, one confirmation and one start.
// - Words in both languages, no sideways scroll from 320 to 3840 px, no request leaving the page, no script error.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and `npm run build` for the helper.
/* global DataTransfer, DragEvent, Event, File, KeyboardEvent, document, spFormNow, st, wbConfirm, wbConfirmed, wbLaunch, setTimeout, window */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const EXAMPLES = join(here, "spec-mock/examples");
const sleep = ms => new Promise(done => setTimeout(done, ms));
const example = name => readFileSync(join(EXAMPLES, name), "utf8");

async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, origin = null } = {}, run) {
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
    const LANG_SCRIPT = { en: 'try { localStorage.setItem("premium-dashboard-lang", "en"); } catch {}', zh: 'try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch {}' };
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: LANG_SCRIPT[lang] });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(150);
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
        await sleep(200);
      },
      // The text typed or pasted as a person would: the value set, then the input event the page listens to.
      fill: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.focus(); n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(250);
      },
      // A file as the file picker hands it to the page (bytes, so a file that is not UTF-8 can be given too).
      file: async (bytes, name) => {
        assert.ok(await page.call((list, n) => {
          const input = document.getElementById("sp-file");
          if (!input) return false;
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(list)], n, { type: "application/json" }));
          input.files = dt.files;
          input.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }, [...Buffer.from(bytes)], name), "the file input");
        await sleep(300);
      },
      // Files dropped anywhere on the page.
      drop: async files => {
        await page.call(list => {
          const dt = new DataTransfer();
          for (const f of list) dt.items.add(new File([f.text], f.name, { type: "application/json" }));
          document.body.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true, cancelable: true }));
          document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
          return true;
        }, files);
        await sleep(300);
      },
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr);
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
      has: sel => page.call(q => !!document.querySelector(q), sel),
      // From file:// the page opens on Start until something is read, as for the other ways in: the sample, then the
      // new evaluation, then the spec way in, pressed.
      openImport: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        await page.evaluate("setView('new'); true");
        await sleep(200);
        await h.click('.ne-mode[data-mode="import"]');
        await h.until("st.view === 'new' && !!document.getElementById('sp-text')", "the import way in");
      },
      h1: () => page.evaluate("document.getElementById('view-title').textContent"),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

// Every call the page makes to the helper, with its body, in order; for a test fixture only, one answer replaced
// (stub) or held back (delay), so an answer the real helper gives only when something breaks, or late, can be read.
// The replaced answers are said where they are used; no Core result is made up for the page to accept.
const SPY = `(() => {
  if (window.__spy) return true;
  window.__spy = { calls: [], stub: {}, delay: {} };
  const real = window.fetch;
  window.fetch = async (u, o) => {
    const key = ((o && o.method) || "GET") + " " + String(u).split("?")[0];
    window.__spy.calls.push([key, o && o.body ? JSON.parse(o.body) : null]);
    const fake = window.__spy.stub[key];
    if (fake) { delete window.__spy.stub[key]; return new Response(JSON.stringify(fake.body), { status: fake.status, headers: { "content-type": "application/json" } }); }
    const r = await real(u, o);
    const wait = window.__spy.delay[key];
    if (wait) { delete window.__spy.delay[key]; await new Promise(done => setTimeout(done, wait)); }
    return r;
  };
  return true; })()`;
const calls = (h, key) => h.call(k => window.__spy.calls.filter(c => c[0] === k), key);
const stub = (h, key, status, body) => h.call((k, s, b) => { window.__spy.stub[k] = { status: s, body: b }; return true; }, key, status, body);
const delay = (h, key, ms) => h.call((k, m) => { window.__spy.delay[k] = m; return true; }, key, ms);
const idle = h => h.until("!st.wb.busy", "the helper call to end", 200);
// The import's state as the tests read it: the check, its hold, the plan and the B4 rule on that plan.
const look = h => h.eval(`(() => { const sp = st.sp, c = sp.check, e = sp.plan;
  return { gen: sp.gen, checkGen: c ? c.gen : null, status: c ? c.ans.status : null, hold: spCompileHold(), late: sp.late, error: sp.error && sp.error.code, unavailable: !!sp.unavailable,
    mock: c ? c.ans.mock === true : null, plan: e ? { gate: wbGate(e), confirmed: wbConfirmed(e), used: !!e.used, specGen: e.spec.gen, mock: e.spec.mock, status: e.plan.status, jobs: e.plan.counts.jobs } : null }; })()`);
const findings = h => h.eval("(st.sp.check ? st.sp.check.ans.findings : []).map(f => [f.severity, f.code, f.path])");

// ---------- without the helper: read, never judged ----------

test("a third way in, no new rail entry: a spec file is read and previewed, and the page judges nothing", async () => {
  await withPage({}, async h => {
    await h.openImport();
    assert.equal(await h.h1(), "New evaluation");
    assert.equal(await h.eval("location.hash"), "#new?mode=import", "the way in is in the address");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ne-mode')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed')])"), [["quick", "false"], ["full", "false"], ["import", "true"]]);
    assert.equal(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].filter(b => b.dataset.view === 'new').length"), 1, "one rail entry");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].slice(0, 3).map(b => b.dataset.view)"), ["desk", "new", "catalogue"], "the rail as it was");
    assert.match(await h.text(".ne-where"), /^A page opened as a file can import and read a spec; checking and compiling need the local helper/u);
    assert.match(await h.text("#ne-1-title"), /^No spec yet$/u);
    // A file picked: read as UTF-8, shown as its question, models, cases, scoring contract, budget and run.
    const text = example("needs-fixes.json");
    await h.file(text, "needs-fixes.json");
    assert.equal(await h.eval("st.sp.text"), text, "the text as the file holds it");
    assert.equal(await h.text("#ne-1-title"), "Synthetic tiles tutor, two versions (external AI draft)");
    assert.match(await h.text("#sp-meta"), /^needs-fixes\.json ?[\d,]+ bytes$/u);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#sp-preview .sp-group')].map(g => g.id)"), ["sp-g-question", "sp-g-models", "sp-g-cases", "sp-g-scoring", "sp-g-budget", "sp-g-execution", "sp-g-other"]);
    const preview = await h.text("#sp-preview");
    for (const v of ["Does the newer synthetic tutor leak the answer less often", "Students learn better", "tiles-next", "@latest", "synthetic-fractions", "synthetic-panel-v1", "mock-prices-v1", "Offline replay"]) assert.ok(preview.includes(v), "preview: " + v);
    // Each row names its place in the spec (a JSON Pointer), the way Core's findings will name theirs.
    assert.equal(await h.text('#sp-preview .sp-row[data-path="/models/tutors"] .sp-path'), "/models/tutors");
    assert.match(await h.text('#sp-preview .sp-item[data-path="/models/tutors/1"]'), /^tiles-next ?Synthetic tutor, next · mock-host\/tiles @latest$/u);
    // Without the helper nothing is checked or compiled: no buttons for it, no marks, no plan, and the reason said.
    assert.equal(await h.has("#sp-check"), false);
    assert.equal(await h.has("#sp-compile"), false);
    assert.match(await h.text("#sp-sum"), /Checking and compiling need the local helper/u);
    assert.equal(await h.eval("document.querySelectorAll('[data-sev], .sp-ln-block, .sp-ln-warn, .sp-on').length"), 0, "the page marks nothing as passed, warned or blocked");
    assert.match(await h.text("#wb-2"), /A page opened as a file neither compiles a spec nor plans/u);
    assert.equal(await h.has("#wb-4"), false, "nothing to confirm");
    // Its eligibility and run are fixed, whatever the spec says (it asks for both).
    assert.match(await h.text("#sp-sum .sp-fixed"), /gives no research evidence eligibility, even once it passes and compiles/u);
    // Text that is not JSON: where it stops being JSON, and the way to that place in the text; nothing is guessed.
    await h.click('.sp-tab[data-view="source"]');
    await h.fill("#sp-text", '{\n  "title": oops\n}\n');
    await h.click('.sp-tab[data-view="preview"]');
    assert.match(await h.text("#sp-preview"), /cannot read this as JSON \(near line 2, column 12\)/u);
    assert.match(await h.text("#sp-meta"), /^needs-fixes\.json ?20 bytes · changed by hand$/u);
    // A file too large, or not UTF-8, is not read, and the text before it stays.
    await h.file("x".repeat(300 * 1024), "huge.json");
    assert.match(await h.text(".sp-file-err"), /^The file is 300 KiB, over 256 KiB: not read/u);
    await h.file(Buffer.from([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x7d]), "latin.json");
    assert.match(await h.text(".sp-file-err"), /^“latin\.json” is not UTF-8 text: not read\.$/u);
    assert.equal(await h.eval("st.sp.text"), '{\n  "title": oops\n}\n');
    // A file dropped while this way in is open is the spec, never a runs folder; two at once are refused.
    const before = await h.eval("st.source ? st.source.kind : null");
    await h.drop([{ name: "ready.json", text: example("ready.json") }]);
    assert.equal(await h.eval("st.sp.name"), "ready.json");
    assert.equal(await h.eval("st.sp.text"), example("ready.json"));
    assert.equal(await h.eval("st.source ? st.source.kind : null"), before, "no runs folder was read");
    await h.drop([{ name: "a.json", text: "{}" }, { name: "b.json", text: "{}" }]);
    assert.match(await h.text(".sp-file-err"), /^One spec file at a time\.$/u);
    assert.equal(await h.eval("st.sp.name"), "ready.json");
  });
});

test("the website's copy imports and reads a spec as a demonstration, and checks, compiles and plans nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-demo-spec-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    await withPage({ url: pathToFileURL(join(dir, "index.html")).href + "#new?mode=import" }, async h => {
      await h.until("st.view === 'new' && !!document.getElementById('sp-text')", "the demo's import way in");
      assert.match(await h.text(".ne-where"), /^The website's sample is read-only: a spec can be imported and read here, not checked, compiled or run\.$/u);
      await h.fill("#sp-text", example("ready.json"));
      await h.click('.sp-tab[data-view="preview"]');
      assert.match(await h.text("#sp-preview"), /Synthetic tutor/u);
      assert.equal(await h.has("#sp-check"), false);
      assert.match(await h.text("#sp-sum"), /The website's sample has no local helper: a spec can be read here, not checked\./u);
      assert.match(await h.text("#wb-2"), /The website's sample neither compiles a spec nor plans/u);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no width from 320 to 3840 px scrolls sideways in the import, in its preview or its text, in either language", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.openImport();
      await h.file(example("needs-fixes.json"), "needs-fixes.json");
      const found = [];
      for (const view of ["preview", "source"]) {
        await h.click(`.sp-tab[data-view="${view}"]`);
        for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1536, 864], [1366, 768], [1280, 720], [1024, 768], [960, 1080], [720, 900], [390, 844], [320, 640]]) {
          await h.page.viewport(width, height);
          await sleep(200);
          const r = await h.eval(`(() => { const f = document.querySelector(".sp-main").getBoundingClientRect(), s = document.getElementById("sp-sum").getBoundingClientRect();
            return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, beside: s.left >= f.right - 1 }; })()`);
          if (r.over > 0) found.push(`${lang} ${view} ${width}px: ${r.over}px sideways`);
          if (width >= 1366 && !r.beside) found.push(`${lang} ${view} ${width}px: the check not beside the spec`);
        }
        await h.page.viewport(1440, 900);
        await sleep(150);
      }
      assert.deepEqual(found, []);
    });
  }
});

test("every word the import uses exists in both languages, and no hover repeats what is visible", async () => {
  const words = readFileSync(join(here, "app/01-words.js"), "utf8");
  const src = readFileSync(join(here, "app/19-spec-import.js"), "utf8");
  const T = new Function(words.replace(/^"use strict";/mu, "") + "\nreturn T;")();
  const keys = new Set([...src.matchAll(/\bt\("([A-Za-z]\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  // Keys built from a value: the views, groups, statuses, holds, late answers, errors, gates, and every code the
  // mock can give (Core's own codes, once Codex sends them, get their words the same way or show Core's message).
  const codes = [...new Set([...readFileSync(join(here, "spec-mock/mock-core.mjs"), "utf8").matchAll(/"spec\.([a-z_]+)"/gu)].map(m => m[1]))].filter(c => c !== "ok_");
  for (const k of [...["preview", "source"].map(v => "spView_" + v), ...["question", "models", "cases", "scoring", "budget", "execution", "other"].map(g => "spGroup_" + g),
    ...["pass", "warn", "block", "unknown"].map(s => "spStatus_" + s), ...["pass", "warn", "block"].map(s => "spGroupN_" + s),
    ...["stale", "unchecked", "blocked", "not_compilable", "not_core", "other_text", "warnings"].map(x => "spHold_" + x), "spLate_check", "spLate_compile", "spErrIn_check", "spErrIn_compile",
    ...["spec_text", "spec_too_large", "too_large", "spec_check_unknown", "spec_changed", "spec_blocked", "spec_checker_missing", "spec_compile_refused", "spec_compile_other", "config_exists"].map(c => "spErr_" + c),
    "wbGate_spec_mock", "wbGate_spec_changed", "wbGateShort_spec_mock", "wbGateShort_spec_changed", "neMode_import", "neModeLine_import", "spWho_mock", "spWho_core",
    ...["parse", ...codes, ...["question", "models", "cases", "scoring", "budget", "execution"].map(s => "ok_" + s)].map(c => "spCode_spec_" + c)]) keys.add(k);
  for (const lang of ["zh", "en"]) assert.deepEqual([...keys].filter(k => !(k in T[lang])), [], lang + ": every word");
  // And the two languages hold the same import words, no more in one than the other.
  const ours = lang => Object.keys(T[lang]).filter(k => /^sp[A-Z]|_spec_|_import$/u.test(k)).sort();
  assert.deepEqual(ours("zh"), ours("en"));
  for (const lang of ["zh", "en"]) {
    await withPage({ lang }, async h => {
      await h.openImport();
      await h.file(example("needs-fixes.json"), "needs-fixes.json");
      const bad = await h.eval(`(() => {
        const sq = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase(), out = [];
        for (const n of document.querySelectorAll("#new-eval [data-tip]")) if (n.getClientRects().length && sq(n.textContent).includes(sq(n.getAttribute("data-tip")))) out.push(n.getAttribute("data-tip"));
        for (const n of document.querySelectorAll("#new-eval *")) if (!n.children.length && /\\bsp[A-Z][A-Za-z]+(_[a-z_]+)?\\b/.test(n.textContent)) out.push("a key on the page: " + n.textContent);
        return out; })()`);
      assert.deepEqual(bad, [], lang);
    });
  }
});

// ---------- with the helper ----------
// The page served by the local helper over this checkout. Everything written goes under runs/ (ignored by Git): the
// test's own output folder, removed afterwards, and the configs the compile writes, named after the test's own batch
// ids (spec-browser-<tag>-<pid>…), removed by that name. No model is called: offline replays only.
const built = () => existsSync(join(repo, "dist/src/premium/materials.js"));
async function withServer(t, tag, how, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const rel = "runs/spec-browser-" + tag + "-" + process.pid, batch = "spec-browser-" + tag + "-" + process.pid;
  let server;
  if (how === "helper") {
    const { createWorkbench } = await import("./workbench-server.mjs");
    const wb = createWorkbench({ root: repo });
    const url = await wb.listen();
    server = { url, close: () => wb.close() };
  } else {
    const { startSpecMock } = await import("./spec-mock/serve.mjs");
    server = await startSpecMock({ root: repo, mark: how === "mock" });
  }
  try {
    await run({ url: server.url, origin: server.url.replace(/\/$/u, ""), rel, batch });
  } finally {
    await server.close();
    rmSync(join(repo, rel), { recursive: true, force: true });
    const dir = join(repo, "runs/workbench/configs");
    if (existsSync(dir)) {
      for (const f of readdirSync(dir)) if (f.startsWith(batch)) rmSync(join(dir, f), { force: true });
      if (!readdirSync(dir).length) rmSync(dir, { recursive: true, force: true });
    }
    if (existsSync(join(repo, "runs/workbench")) && !readdirSync(join(repo, "runs/workbench")).length) rmSync(join(repo, "runs/workbench"), { recursive: true, force: true });
  }
}
// An example spec with the test's own output folder and batch id (so nothing it writes is anyone else's).
const specOf = (name, rel, batch, change = s => s) => {
  const s = JSON.parse(example(name));
  s.execution.out = rel;
  s.execution.batchId = batch;
  return JSON.stringify(change(s), null, 2) + "\n";
};
const helperReady = "!!(st.wb && st.wb.helper && st.wb.helper.hello) && !!document.getElementById('sp-text')";

test("with the helper but before Codex's spec contract: the check is asked for, the missing interface is said, and nothing is compiled or planned", { timeout: 300000 }, async t => {
  await withServer(t, "none", "helper", async ({ url, origin, rel, batch }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(helperReady, "the helper", 200);
      await h.eval(SPY);
      // Pasted, not a file: said as pasted.
      await h.fill("#sp-text", specOf("ready.json", rel, batch));
      assert.match(await h.text("#sp-meta"), /^pasted or typed ?[\d,]+ bytes$/u);
      assert.match(await h.text("#sp-sum"), /Ask Core to check|Check/u);
      await h.click("#sp-check");
      await idle(h);
      const s = await look(h);
      assert.deepEqual([s.unavailable, s.checkGen, s.hold], [true, null, "unchecked"]);
      assert.match(await h.text("#sp-sum .sp-unavailable"), /^This helper has no spec check yet: Core's check \(S1\) and compile \(S2\) wait for Codex's contract\./u);
      assert.equal(await h.has("#sp-compile"), false, "no compile without the interface");
      assert.equal((await calls(h, "POST /api/spec/check")).length, 1);
      for (const k of ["POST /api/spec/compile", "POST /api/write-config", "POST /api/plan", "POST /api/run"]) assert.deepEqual(await calls(h, k), [], k);
      assert.equal(await h.has("#wb-4"), false);
      assert.equal(existsSync(join(repo, rel)), false, "nothing written");
    });
  });
});

test("with the MOCK check: blocks at their places hold the compile, the text is never fixed for the person, an edit makes the check stale, a late check is dropped", { timeout: 300000 }, async t => {
  await withServer(t, "mock-a", "mock", async ({ url, origin, rel, batch }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(helperReady, "the helper", 200);
      await h.eval(SPY);
      const text = specOf("needs-fixes.json", rel, batch);
      await h.file(text, "needs-fixes.json");
      await h.click("#sp-check");
      await idle(h);
      let s = await look(h);
      assert.deepEqual([s.status, s.mock, s.hold], ["block", true, "blocked"]);
      // Each finding at its pointer: two blocks, two warnings (a claim beyond the protocol, an authorization ignored).
      const f = (await findings(h)).filter(x => x[0] !== "pass");
      assert.deepEqual(f.sort(), [
        ["block", "spec.card_unknown", "/cases/ids/1"], ["block", "spec.version_unpinned", "/models/tutors/1/version"],
        ["warn", "spec.claim_construct", "/claims/1"], ["warn", "spec.ignored_authorization", "/execution/authorize"]].sort());
      // Stamped mock wherever its answer shows; the compile is held and says why.
      assert.match(await h.text("#sp-sum .sp-mock"), /^MOCK These answers come from the prototype's mock checker \(in Node\), not from Core\./u);
      assert.match(await h.text("#sp-sum .ne-facts"), /mock answer/u);
      assert.equal(await h.eval("document.getElementById('sp-compile').disabled"), true);
      assert.equal(await h.text("#sp-sum .sp-hold"), "Blocked: fix it in the text, then check again.");
      assert.equal(await h.has("#sp-ack"), false, "warnings are not ticked past a block");
      // In the preview: the rows and groups that hold a finding say so (an unknown field under "Other fields", where it
      // is shown); in the text: the lines.
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#sp-preview .sp-group[data-sev]')].map(g => [g.id, g.dataset.sev])"),
        [["sp-g-question", "warn"], ["sp-g-models", "block"], ["sp-g-cases", "block"], ["sp-g-scoring", "pass"], ["sp-g-budget", "pass"], ["sp-g-other", "warn"]]);
      // A group with a warned line is never marked passed, even where Core passed its own field (the question).
      assert.equal(await h.eval("(st.sp.check.ans.findings || []).some(f => f.code === 'spec.ok_question')"), true);
      await h.click('.sp-tab[data-view="source"]');
      const lines = text.split("\n");
      const at = s2 => lines.findIndex(l => l.includes(s2)) + 1;
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#sp-gutter .sp-ln-block')].map(n => Number(n.textContent))"), [at('"version": "latest"'), at('"synthetic-fractions"')].sort((a, b) => a - b));
      // A finding pressed: its place selected in the text, for the person to change.
      await h.click(".sp-f-block .sp-f-go");
      const sel = await h.eval("(() => { const ta = document.getElementById('sp-text'); return [document.activeElement === ta, ta.value.slice(ta.selectionStart, ta.selectionEnd)]; })()");
      assert.equal(sel[0], true);
      assert.ok(/"latest"|"synthetic-fractions"/u.test(sel[1]), "the finding's value selected: " + sel[1]);
      // The check changed nothing: the text is the person's, byte for byte.
      assert.equal(await h.eval("st.sp.text"), text);
      assert.equal(await h.eval("document.getElementById('sp-text').value"), text);
      // An edit: the check stands for the earlier text, said so, and holds the compile until checked again.
      const fixed = text.replace('"version": "latest"', '"version": "tiles-v2"').replace(/,\s*"synthetic-fractions"/u, "");
      await h.fill("#sp-text", fixed);
      s = await look(h);
      assert.deepEqual([s.hold, s.checkGen === s.gen], ["stale", false]);
      assert.match(await h.text("#sp-sum .sp-stale"), /^The last check no longer stands/u);
      assert.ok(await h.has("#sp-gutter.stale") || await h.has(".sp-findings.stale"), "the old findings shown as old");
      // A check asked for, and the text changed before it came back: dropped, never shown as this text's check.
      const old = await h.eval("st.sp.check.ans.checkId");
      await delay(h, "POST /api/spec/check", 1500);
      await h.click("#sp-check");
      await sleep(300);
      await h.fill("#sp-text", fixed + " ");
      await idle(h);
      s = await look(h);
      assert.equal(s.late, "check");
      assert.equal(await h.eval("st.sp.check.ans.checkId"), old, "the late check was not taken");
      assert.equal(s.hold, "stale");
      assert.match(await h.text("#sp-sum"), /The text changed before the check came back: that late check was dropped\./u);
      for (const k of ["POST /api/spec/compile", "POST /api/plan", "POST /api/run"]) assert.deepEqual(await calls(h, k), [], k);
    });
  });
});

test("with the MOCK check: warnings are ticked once per check; a mock compile's plan is read only and never confirmed or started, even when pushed", { timeout: 300000 }, async t => {
  await withServer(t, "mock-b", "mock", async ({ url, origin, rel, batch }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(helperReady, "the helper", 200);
      await h.eval(SPY);
      const text = specOf("needs-fixes.json", rel, batch).replace('"version": "latest"', '"version": "tiles-v2"').replace(/,\s*"synthetic-fractions"/u, "");
      await h.file(text, "needs-fixes.json");
      await h.click("#sp-check");
      await idle(h);
      let s = await look(h);
      assert.deepEqual([s.status, s.hold], ["warn", "warnings"]);
      assert.equal(await h.eval("document.getElementById('sp-compile').disabled"), true);
      assert.equal(await h.text("#sp-sum .sp-hold"), "Read the warnings and tick them first.");
      await h.click("#sp-ack");
      assert.equal((await look(h)).hold, null);
      // Checked again (same text): a new check, so the tick is asked for again.
      await h.click("#sp-check");
      await idle(h);
      assert.equal((await look(h)).hold, "warnings");
      assert.equal(await h.eval("document.getElementById('sp-ack').checked"), false);
      await h.click("#sp-ack");
      assert.match(await h.text("#sp-compile"), /mock/iu);
      await h.click("#sp-compile");
      await h.until("!!st.sp.plan && !st.wb.busy", "the mock compile's plan", 300);
      s = await look(h);
      assert.deepEqual([s.plan.mock, s.plan.gate, s.plan.confirmed], [true, "spec_mock", false]);
      // The plan is Core's real plan of the mock-compiled config: read it, never confirm or start it.
      assert.equal(await h.eval("st.sp.plan.coreVerified"), true);
      assert.match(await h.text("#wb-2 .sp-from-note"), /MOCK$/u);
      assert.equal(await h.has("#ne-confirm"), false);
      assert.equal(await h.text("#wb-4 .ne-noconfirm"), "mock compile, read only");
      assert.equal(await h.eval("document.querySelectorAll('#wb-4 input[type=checkbox]:not(:disabled)').length"), 0, "nothing to tick");
      assert.match(await h.text("#wb-4 .ne-rev.bad"), /mock check: Warnings · 2 warnings read.*· MOCK$/u);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      // Pushed: a confirmation forced on the plan and a start called by hand send nothing.
      const pushed = await h.call(async () => {
        const e = st.sp.plan;
        wbConfirm(e);
        const refused = !e.confirm;
        e.confirm = { gen: st.wb.formGen, at: Date.now() };
        await wbLaunch(e, spFormNow());
        return [refused, wbConfirmed(e), !!e.used];
      });
      assert.deepEqual(pushed, [true, false, false]);
      assert.deepEqual(await calls(h, "POST /api/run"), [], "no start");
      // The config the mock compile wrote says it is a mock compile.
      const path = await h.eval("st.sp.compile.ans.config.path");
      assert.match(path, new RegExp("^runs/workbench/configs/" + batch + "-[0-9a-f]{10}\\.json$", "u"));
      assert.match(JSON.parse(readFileSync(join(repo, path), "utf8")).purpose, /\(MOCK compile, not Core\)/u);
      // The page wrote nothing of its own: the compile is one request, the plan the B4 plan of the options it named.
      const [[, cmp]] = await calls(h, "POST /api/spec/compile");
      assert.deepEqual(Object.keys(cmp).sort(), ["checkId", "specSha256"]);
      const [[, plan]] = await calls(h, "POST /api/plan");
      assert.deepEqual(plan.options, await h.eval("st.sp.compile.ans.plan.options"));
      assert.deepEqual(await calls(h, "POST /api/write-config"), [], "the page wrote no config itself");
      assert.equal(await h.eval("st.sp.text"), text, "and changed no byte of the spec");
    });
  });
});

test("with a fixture compile: a late compile, a check of other text, a compile of another check and a check not by Core are each never used", { timeout: 300000 }, async t => {
  await withServer(t, "fx-a", "fixture", async ({ url, origin, rel, batch }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(helperReady, "the helper", 200);
      await h.eval(SPY);
      const text = specOf("ready.json", rel, batch);
      await h.fill("#sp-text", text);
      await h.click("#sp-check");
      await idle(h);
      assert.deepEqual([(await look(h)).status, (await look(h)).hold], ["pass", null]);
      // A compile asked for, and the text changed before it came back: dropped, no plan asked for.
      await delay(h, "POST /api/spec/compile", 1500);
      await h.click("#sp-compile");
      await sleep(300);
      await h.fill("#sp-text", text + "\n");
      await idle(h);
      let s = await look(h);
      assert.deepEqual([s.late, s.plan], ["compile", null]);
      assert.deepEqual(await calls(h, "POST /api/plan"), [], "no plan from a late compile");
      assert.match(await h.text("#sp-sum"), /The text or setup changed before the compile came back: it was dropped and no plan was made\./u);
      // Test fixture: a check answer for other text than the page sent (its fingerprint differs) is not compiled.
      await stub(h, "POST /api/spec/check", 200, { checkId: "fixture-other-text", specSha256: "sha256:" + "0".repeat(64), schema: "tutorbench.evaluation-spec", schemaVersion: "0.1-proposal", status: "pass", findings: [], compilable: true, coreVerified: true });
      await h.click("#sp-check");
      await idle(h);
      s = await look(h);
      assert.equal(s.hold, "other_text");
      assert.equal(await h.eval("document.getElementById('sp-compile').disabled"), true);
      assert.match(await h.text("#sp-sum"), /Core checked other text than the page sent: check again\./u);
      // Test fixture: a check that says neither Core nor mock is not compiled.
      const sha = await h.eval("st.sp.check.pageSha");
      await stub(h, "POST /api/spec/check", 200, { checkId: "fixture-not-core", specSha256: sha, status: "pass", findings: [], compilable: true });
      await h.click("#sp-check");
      await idle(h);
      assert.equal((await look(h)).hold, "not_core");
      // The real check, then (test fixture) a compile answer for another check: not used, no plan asked for.
      await h.click("#sp-check");
      await idle(h);
      assert.equal((await look(h)).hold, null);
      await stub(h, "POST /api/spec/compile", 200, { compileId: "fixture-cmp-x", checkId: "fixture-chk-other", specSha256: sha, config: { path: "runs/workbench/configs/x.json", configSha256: "sha256:" + "1".repeat(64) }, plan: { target: "run", options: [] }, eligibility: "unassessed" });
      await h.click("#sp-compile");
      await idle(h);
      s = await look(h);
      assert.deepEqual([s.error, s.plan], ["spec_compile_other", null]);
      assert.match(await h.text("#sp-sum .sp-err"), /The compile answer is not for this spec and this check: not used\./u);
      assert.deepEqual(await calls(h, "POST /api/plan"), []);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
    });
  });
});

test("with a fixture compile: the compiled plan is confirmed line by line and started once; an edit, even back to the same text, withdraws the confirmation", { timeout: 300000 }, async t => {
  await withServer(t, "fx-b", "fixture", async ({ url, origin, rel, batch }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await h.until(helperReady, "the helper", 200);
      await h.eval(SPY);
      const text = specOf("ready.json", rel, batch);
      await h.file(text, "ready.json");
      // Ctrl+Enter in the text asks for the check.
      await h.call(() => { const ta = document.getElementById("sp-text"); ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); return true; });
      await h.until("!!st.sp.check && !st.wb.busy", "the check", 200);
      assert.equal((await look(h)).status, "pass");
      await h.click("#sp-compile");
      await h.until("!!st.sp.plan && !st.wb.busy", "the plan", 300);
      let s = await look(h);
      assert.deepEqual([s.plan.mock, s.plan.gate, s.plan.confirmed, s.plan.jobs], [false, null, false, 2]);
      // The plan holds to the config the compile wrote, by Core's own fingerprint.
      assert.equal(await h.eval("st.sp.plan.plan.configSha256"), await h.eval("st.sp.compile.ans.config.configSha256"));
      assert.match(await h.text("#wb-2 .sp-from-note"), new RegExp("runs/workbench/configs/" + batch + "-", "u"));
      // Planned is not confirmed, and nothing starts by itself.
      await sleep(800);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      // Five lines to tick, the spec's source among them, before the confirmation.
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#wb-4 .ne-rev input')].map(i => i.id)"), ["ne-rev-size", "ne-rev-money", "ne-rev-issues", "ne-rev-versions", "ne-rev-source"]);
      assert.match(await h.text("#wb-4"), /Core's check/u);
      for (const k of ["size", "money", "issues", "versions"]) await h.click("#ne-rev-" + k);
      assert.equal(await h.eval("document.getElementById('ne-confirm').disabled"), true, "four of five is not enough");
      await h.click("#ne-rev-source");
      await h.click("#ne-confirm");
      assert.equal((await look(h)).plan.confirmed, true);
      assert.ok(await h.has("#wb-5 .wb-start"));
      // An edit and its undoing: the plan stands for the earlier text; the confirmation is gone; nothing starts.
      await h.fill("#sp-text", text + "\n");
      await h.fill("#sp-text", text);
      s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.confirmed, s.hold], ["spec_changed", false, "stale"]);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      assert.match(await h.text("#wb-2"), /The last check no longer stands/u);
      const pushed = await h.call(async () => { const e = st.sp.plan; e.confirm = { gen: st.wb.formGen, at: Date.now() }; await wbLaunch(e, spFormNow()); return [wbConfirmed(e), !!e.used]; });
      assert.deepEqual(pushed, [false, false]);
      assert.deepEqual(await calls(h, "POST /api/run"), [], "no start for an earlier text");
      // Checked, compiled, planned and confirmed again: then started once, the options the compile named.
      const first = await h.eval("st.sp.plan.planId");
      await h.click("#sp-check");
      await idle(h);
      await h.click("#sp-compile");
      await h.until(id => !!st.sp.plan && st.sp.plan.planId !== id && !st.wb.busy, "the new plan", 300, [first]);
      for (const k of ["size", "money", "issues", "versions", "source"]) await h.click("#ne-rev-" + k);
      await h.click("#ne-confirm");
      await h.call(() => { const b = document.querySelector("#wb-5 .wb-start"); b.click(); b.click(); return true; });
      await h.until("st.wb.run && st.wb.run.state === 'exited' && st.wb.live && st.wb.live.state && st.wb.live.state.phase === 'complete'", "the run's end", 300);
      const runs = await calls(h, "POST /api/run");
      assert.equal(runs.length, 1, "one start");
      const form = await h.eval("st.sp.plan.form");
      assert.deepEqual(runs[0][1], { planId: await h.eval("st.sp.plan.planId"), target: form.target, options: form.options });
      assert.deepEqual(form.options, await h.eval("st.sp.compile.ans.plan.options"), "the run is the compile's options, no more");
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal]"), [0, 2, 2]);
      assert.equal((await look(h)).plan.gate, "used");
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      // Never evidence: the batch config says unassessed nowhere else than Core does, and the page says it again.
      assert.match(await h.text("#sp-sum .sp-fixed"), /gives no research evidence eligibility/u);
      assert.equal(await h.eval("st.sp.compile.ans.eligibility"), "unassessed");
    });
  });
});
