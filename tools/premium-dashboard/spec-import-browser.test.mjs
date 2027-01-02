// The external spec import in a real browser (OBS-002 B5-B, on Codex's B5-A contract, #490). Chrome or Chromium over
// CDP, as the other Observatory browser tests, with synthetic material only: the page from file://, the website's demo
// copy, and the page served by the real local helper over this checkout's own Core (dist/, from `npm run build`):
// POST /api/check-spec, POST /api/compile-spec, then the B4 plan, confirmation and run. No model is called and no
// paid API is reached; runs are offline replays under the helper's network guard. There is no mock: a test that needs
// an answer the real helper gives only when something is wrong replaces that one answer, and says so where it does.
//
// - A third way into the new evaluation, no new rail entry: a JSON file (picked or dropped) or pasted text, read byte
//   for byte (a byte order mark and CR LF kept) and laid out as format 0.1's fields, without the page judging it.
// - Both requests carry the source text exactly as read ({ "source": … }); every answer is held to the SHA-256 of the
//   bytes sent; Core's blocks, reminders and passes sit at their JSON Pointers with Core's suggestion; the page never
//   fixes or rewrites the text.
// - Any change of the text, even back to the same bytes, makes the check, the compile, the plan and the confirmation
//   stand for the earlier text; a late answer is dropped.
// - A compile leads, with the output folder the person names, into B4's plan of exactly the compiler's options, the
//   five lines ticked, one confirmation and one start; stop and Continue the run stay B4's; a plan whose config
//   fingerprint, cases or batch are not the compile's and the spec's is never confirmed.
// - Joint tests with the real helper and Core: a successful import, an authorization field, unknown materials,
//   material drift (in the spec, after the compile, after the confirmation), an edit, an old confirmation, stop and
//   resume.
// - Words in both languages (Core's suggestions in Core's own English), no sideways scroll from 320 to 3840 px, no
//   request leaving the page, no script error.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and `npm run build` for the helper.
/* global DataTransfer, DragEvent, Event, File, KeyboardEvent, document, spFormNow, st, wbApi, wbConfirm, wbConfirmed, wbLaunch, setTimeout, window */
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
import { writeDemo } from "./demo-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
// Codex's formal synthetic example (B5-A), the one spec every test starts from.
const EXAMPLE = readFileSync(join(repo, "examples/premium/evaluation-spec.v0.1.json"), "utf8");
const sleep = ms => new Promise(done => setTimeout(done, ms));
const sha256 = text => "sha256:" + createHash("sha256").update(text).digest("hex");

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
      click: selector => pressOn(page, selector),
      // A button inside scope whose words match, pressed with the mouse.
      press: (scope, re) => pressOn(page, { scope, re }),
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
      // A wait on fixed code, or on a function run in the page with its values passed as arguments (never spliced into code).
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

// Every call the page makes to the helper, with its body, in order. For a test only: one answer replaced (stub),
// held back (delay) or with one value of the real answer changed (alter), so an answer the real helper gives only when
// something is wrong, or late, can be read. Each is said where it is used; none is an answer the page may accept.
const SPY = `(() => {
  if (window.__spy) return true;
  window.__spy = { calls: [], stub: {}, delay: {}, alter: {} };
  const real = window.fetch;
  window.fetch = async (u, o) => {
    const key = ((o && o.method) || "GET") + " " + String(u).split("?")[0];
    window.__spy.calls.push([key, o && o.body ? JSON.parse(o.body) : null]);
    const fake = window.__spy.stub[key];
    if (fake) { delete window.__spy.stub[key]; return new Response(JSON.stringify(fake.body), { status: fake.status, headers: { "content-type": "application/json" } }); }
    const r = await real(u, o);
    const wait = window.__spy.delay[key];
    if (wait) { delete window.__spy.delay[key]; await new Promise(done => setTimeout(done, wait)); }
    const alter = window.__spy.alter[key];
    if (alter) {
      delete window.__spy.alter[key];
      const v = await r.json();
      for (const [path, value] of alter) { let o = v; for (const k of path.slice(0, -1)) o = o[k]; o[path[path.length - 1]] = value; }
      return new Response(JSON.stringify(v), { status: r.status, headers: { "content-type": "application/json" } });
    }
    return r;
  };
  return true; })()`;
const calls = (h, key) => h.call(k => window.__spy.calls.filter(c => c[0] === k), key);
// The requests that change something (every POST), in order; the reads the page makes while it follows a run are left out.
const posts = h => h.call(() => window.__spy.calls.map(c => c[0]).filter(k => k.startsWith("POST ")));
const stub = (h, key, status, body) => h.call((k, s, b) => { window.__spy.stub[k] = { status: s, body: b }; return true; }, key, status, body);
const delay = (h, key, ms) => h.call((k, m) => { window.__spy.delay[k] = m; return true; }, key, ms);
const alter = (h, key, changes) => h.call((k, c) => { window.__spy.alter[k] = c; return true; }, key, changes);
const idle = h => h.until("!st.wb.busy", "the helper call to end", 300);
// The import's state as the tests read it: the check, the compile, their holds, the plan and the B4 rule on it.
const look = h => h.eval(`(() => { const sp = st.sp, c = sp.check, e = sp.plan;
  return { gen: sp.gen, checked: c ? c.gen === sp.gen : null, valid: c ? c.ans.valid : null, compileHold: spCompileHold(), compiled: !!spCompileNow(), planHold: spPlanHold(),
    late: sp.late, error: sp.error && sp.error.code, unavailable: !!sp.unavailable,
    plan: e ? { gate: wbGate(e), confirmed: wbConfirmed(e), used: !!e.used, canRun: e.canRun, status: e.plan.status, jobs: e.plan.counts.jobs, batch: e.plan.batchId } : null }; })()`);
const checksOf = h => h.eval("st.sp.check ? st.sp.check.ans.checks.map(c => [c.status, c.code, c.path]) : null");
const OK_CHECKS = [["ok", "validated", ""], ["warn", "plan_required", ""]];
// A press on Plate IV's five lines, then the confirmation.
const TICKS = ["size", "money", "issues", "versions", "source"];
async function confirmPlan(h) {
  for (const k of TICKS) await h.click("#ne-rev-" + k);
  await h.click("#ne-confirm");
}
// Pushed past the buttons: a confirmation and a start called straight, as a script could. Neither may go through.
const pushed = h => h.call(async () => {
  const e = st.sp.plan;
  wbConfirm(e);
  await wbLaunch(e, spFormNow());
  return [wbConfirmed(e), !!e.used];
});

// ---------- without the helper: read, never judged ----------

test("a third way in, no new rail entry: a 0.1 spec file is read byte for byte and laid out as its fields, and the page judges nothing", async () => {
  await withPage({}, async h => {
    await h.openImport();
    assert.equal(await h.h1(), "New evaluation");
    assert.equal(await h.eval("location.hash"), "#new?mode=import", "the way in is in the address");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ne-mode')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed')])"), [["quick", "false"], ["full", "false"], ["import", "true"]]);
    assert.equal(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].filter(b => b.dataset.view === 'new').length"), 1, "one rail entry");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].slice(0, 3).map(b => b.dataset.view)"), ["desk", "new", "catalogue"], "the rail as it was");
    assert.match(await h.text(".ne-where"), /^A page opened as a file can import and read a spec; checking and compiling need the local helper/u);
    assert.equal(await h.text("#ne-1-title"), "No spec yet");
    // Pasted text can be looked at in the structured preview at once, and put away again.
    const over = () => h.eval("[document.querySelector('.sp-tab[data-view=\"preview\"]').disabled, !!document.querySelector('.sp-example'), !!document.querySelector('.sp-clear')]");
    assert.deepEqual(await over(), [true, true, false]);
    await h.fill("#sp-text", EXAMPLE);
    assert.deepEqual(await over(), [false, false, true], "after a paste");
    await h.fill("#sp-text", "");
    assert.deepEqual(await over(), [true, true, false], "and with the text gone");
    // Who has no spec yet can put the formal example in: the very bytes of its file, pasted, and nothing more happens.
    await h.click(".sp-example");
    await h.until("!document.querySelector('.sp-example')", "the example in the text");
    assert.equal(await h.eval("st.sp.text"), EXAMPLE, "the page's copy of the example is its file");
    // On paper the whole of it stands line by line: a text box cut over two sheets leaves its first lines out.
    assert.equal(await h.eval("(() => { window.dispatchEvent(new Event('beforeprint')); const all = [...document.querySelectorAll('#sp-sheet li')].map(n => n.textContent).join('\\n'); window.dispatchEvent(new Event('afterprint')); return all; })()"), EXAMPLE.split(/\r?\n/u).map(line => line || " ").join("\n"), "the text on paper");
    assert.deepEqual(await h.eval("[st.sp.how, st.sp.view, !!st.sp.check, !!st.sp.compile]"), ["paste", "preview", false, false]);
    await h.click(".sp-clear");
    await h.until("!!document.querySelector('.sp-example') && st.sp.text === ''", "the text cleared");
    // Codex's formal example, picked: read as UTF-8, its batch as the heading, laid out as format 0.1's fields.
    await h.file(EXAMPLE, "evaluation-spec.v0.1.json");
    assert.equal(await h.eval("st.sp.text"), EXAMPLE, "the text as the file holds it");
    assert.equal(await h.text("#ne-1-title"), "spec-tiles");
    assert.equal(await h.text("#sp-meta"), "evaluation-spec.v0.1.json" + Buffer.byteLength(EXAMPLE).toLocaleString("en-GB") + " bytes");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#sp-preview .sp-group')].map(g => g.id)"), ["sp-g-question", "sp-g-materials", "sp-g-subjects", "sp-g-cases", "sp-g-scoring", "sp-g-budget"]);
    const preview = await h.text("#sp-preview");
    for (const v of ["tutorbench.evaluation-spec · 0.1", "How does the synthetic tutor respond on the tiles card?", "spec-tiles", "Offline replay (premium.offline-replay)",
      "synthetic-tiles", "Core looks for this registration in examples/premium", "3750270b5bb4", "23db928fde49", "eab4e6e77278", "synthetic fixed scoring (fixture)",
      "@ tiles-v1", "v1.0.0 · 83fab76b0c60", "English", "1 tutor × 1 case × 1 language × 1 = 1 position", "premium.default", "synthetic-panel-v1", "$1.00", "$0.01", "$1.25"]) assert.ok(preview.includes(v), "preview: " + v);
    // Each line names its place in the spec (a JSON Pointer), as Core's checks name theirs; a pin is shown short, whole on hover.
    assert.equal(await h.text('#sp-preview .sp-row[data-path="/materials/configSha256"] .sp-path'), "/materials/configSha256");
    assert.equal(await h.eval("document.querySelector('#sp-preview .sp-item[data-path=\"/materials/configSha256\"] [data-tip]').getAttribute('data-tip')"), JSON.parse(EXAMPLE).materials.configSha256);
    assert.match(await h.text('#sp-preview .sp-item[data-path="/cases/0"]'), /^synthetic-tiles ?v1\.0\.0 · 83fab76b0c60$/u);
    // Without the helper nothing is checked or compiled: no buttons for it, no marks, no compile, no plan, and why.
    assert.equal(await h.has("#sp-check"), false);
    assert.equal(await h.has("#sp-compile"), false);
    assert.equal(await h.eval("document.getElementById('sp-build').hidden"), true);
    assert.match(await h.text("#sp-sum"), /Checking and compiling need the local helper/u);
    assert.equal(await h.eval("document.querySelectorAll('[data-sev], .sp-ln-block, .sp-ln-warn, .sp-on').length"), 0, "the page marks nothing as passed, warned or blocked");
    assert.match(await h.text("#wb-2"), /A page opened as a file neither compiles a spec nor plans/u);
    assert.equal(await h.has("#wb-4"), false, "nothing to confirm");
    assert.match(await h.text("#sp-sum .sp-fixed"), /gives no research evidence eligibility, even once it passes and compiles/u);
    // A field format 0.1 does not have: listed as written under Other fields, for Core to refuse.
    await h.click('.sp-tab[data-view="source"]');
    await h.fill("#sp-text", EXAMPLE.replace('"question":', '"title": "Tiles",\n  "question":'));
    await h.click('.sp-tab[data-view="preview"]');
    assert.match(await h.text("#sp-g-other + .sp-row"), /^\/title ?Tiles ?\/title$/u);
    assert.match(await h.text("#sp-preview .sp-other-note"), /Core refuses them/u);
    // Text that is not JSON: where it stops being JSON, and the way to that place in the text; nothing is guessed.
    await h.click('.sp-tab[data-view="source"]');
    await h.fill("#sp-text", '{\n  "batchId": oops\n}\n');
    await h.click('.sp-tab[data-view="preview"]');
    assert.match(await h.text("#sp-preview"), /cannot read this as JSON \(near line 2, column 14\)/u);
    assert.match(await h.text("#sp-meta"), /^evaluation-spec\.v0\.1\.json ?22 bytes · changed by hand$/u);
    // A file too large, or not UTF-8, is not read, and the text before it stays.
    await h.file("x".repeat(300 * 1024), "huge.json");
    assert.match(await h.text(".sp-file-err"), /^The file is 300 KiB, over 256 KiB: not read/u);
    await h.file(Buffer.from([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x7d]), "latin.json");
    assert.match(await h.text(".sp-file-err"), /^“latin\.json” is not UTF-8 text: not read\.$/u);
    assert.equal(await h.eval("st.sp.text"), '{\n  "batchId": oops\n}\n');
    // A byte order mark and CR LF line ends are kept as the file has them: what Core is sent is the file. (Core says
    // whether a BOM may be there; the page does not strip it, and its preview does not read past it.)
    const bom = "\uFEFF" + EXAMPLE.replace(/\n/gu, "\r\n");
    await h.file(bom, "bom.json");
    assert.equal(await h.eval("st.sp.text"), bom);
    assert.equal(await h.text("#sp-meta"), "bom.json" + Buffer.byteLength(bom).toLocaleString("en-GB") + " bytes");
    assert.match(await h.text("#sp-preview"), /cannot read this as JSON \(near line 1, column 1\)/u);
    // A file dropped while this way in is open is the spec, never a runs folder; two at once are refused.
    const before = await h.eval("st.source ? st.source.kind : null");
    await h.drop([{ name: "dropped.json", text: EXAMPLE }]);
    assert.equal(await h.eval("st.sp.name"), "dropped.json");
    assert.equal(await h.eval("st.sp.text"), EXAMPLE);
    assert.equal(await h.eval("st.source ? st.source.kind : null"), before, "no runs folder was read");
    await h.drop([{ name: "a.json", text: "{}" }, { name: "b.json", text: "{}" }]);
    assert.match(await h.text(".sp-file-err"), /^One spec file at a time\.$/u);
    assert.equal(await h.eval("st.sp.name"), "dropped.json");
  });
});

test("the website's copy imports and reads a spec as a demonstration, and checks, compiles and plans nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-demo-spec-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    await withPage({ url: pathToFileURL(join(dir, "index.html")).href + "#new?mode=import" }, async h => {
      await h.until("st.view === 'new' && !!document.getElementById('sp-text')", "the demo's import way in");
      assert.match(await h.text(".ne-where"), /^The website's sample is read-only: a spec can be imported and read here, not checked, compiled or run\.$/u);
      await h.fill("#sp-text", EXAMPLE);
      await h.click('.sp-tab[data-view="preview"]');
      assert.match(await h.text("#sp-preview"), /synthetic-tiles/u);
      assert.equal(await h.has("#sp-check"), false);
      assert.match(await h.text("#sp-sum"), /The website's sample has no local helper: a spec can be read here, not checked\./u);
      assert.match(await h.text("#wb-2"), /The website's sample neither compiles a spec nor plans/u);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const WIDTHS = [[3840, 2160], [2560, 1440], [1920, 1080], [1536, 864], [1366, 768], [1280, 720], [1024, 768], [960, 1080], [720, 900], [390, 844], [320, 640]];
async function sideways(h, lang, views, where) {
  const found = [];
  for (const view of views) {
    await h.click(`.sp-tab[data-view="${view}"]`);
    for (const [width, height] of WIDTHS) {
      await h.page.viewport(width, height);
      await sleep(200);
      const r = await h.eval(`(() => { const f = document.querySelector(".sp-main").getBoundingClientRect(), s = document.getElementById("sp-sum").getBoundingClientRect();
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, beside: s.left >= f.right - 1 }; })()`);
      if (r.over > 0) found.push(`${where} ${lang} ${view} ${width}px: ${r.over}px sideways`);
      if (width >= 1366 && !r.beside) found.push(`${where} ${lang} ${view} ${width}px: the check not beside the spec`);
    }
    await h.page.viewport(1440, 900);
    await sleep(150);
  }
  return found;
}

test("no width from 320 to 3840 px scrolls sideways in the import, in its preview or its text, in either language", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.openImport();
      await h.file(EXAMPLE.replace('"question":', '"title": "A long title that is not a field of format 0.1 at all, written out at length",\n  "question":'), "evaluation-spec.v0.1.json");
      assert.deepEqual(await sideways(h, lang, ["preview", "source"], "file"), []);
    });
  }
});

test("every word the import uses exists in both languages, Core's suggestions are Core's own English, and no mock is left", async () => {
  const words = readFileSync(join(here, "app/01-words.js"), "utf8");
  const src = readFileSync(join(here, "app/19-spec-import.js"), "utf8");
  const T = new Function(words.replace(/^"use strict";/mu, "") + "\nreturn T;")();
  // Core's codes and suggestions as Core writes them (src/premium/spec-reader.ts, src/premium/evaluation-spec.ts).
  const reader = readFileSync(join(repo, "src/premium/spec-reader.ts"), "utf8"), spec = readFileSync(join(repo, "src/premium/evaluation-spec.ts"), "utf8");
  const fixes = Object.fromEntries([...reader.slice(reader.indexOf("const fixes = {"), reader.indexOf("};", reader.indexOf("const fixes = {"))).matchAll(/^\s+(\w+): "([^"]+)",$/gmu)].map(m => [m[1], m[2]]));
  for (const m of spec.matchAll(/code: "(validated|plan_required)", path: "", suggestion: "([^"]+)"/gu)) fixes[m[1]] = m[2];
  assert.equal(Object.keys(fixes).length, 16, "Core's 14 block codes and its 2 success checks");
  for (const [code, text] of Object.entries(fixes)) assert.equal(T.en["spFix_" + code], text, "Core's own words: " + code);
  const used = new Set([...src.matchAll(/\bt\("([A-Za-z]\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  // Keys built from a value: the views, groups, fields, statuses, holds, late answers, errors, gates, and Core's codes.
  for (const k of [...["preview", "source"].map(v => "spView_" + v), ...["question", "materials", "subjects", "cases", "scoring", "budget", "other"].map(g => "spGroup_" + g),
    ...["question", "batchId", "protocol", "profile", "configSha", "tapeSha", "lockSha", "judgePrompts", "subjects", "cases", "languages", "repeats", "size", "criteria", "judgeConfig",
      "rulesVersion", "usd", "reserve", "hardCap"].map(k => "spK_" + k),
    ...["pass", "warn", "block"].map(s => "spStatus_" + s), ...["pass", "warn", "block"].map(s => "spGroupN_" + s),
    ...["stale", "unchecked", "other_text", "blocked"].map(x => "spHold_" + x), ...["stale", "uncompiled", "out_empty", "out_bad"].map(x => "spPlanHold_" + x),
    "spLate_check", "spLate_compile", "spLate_plan", "spErrIn_check", "spErrIn_compile",
    ...["spec_request", "spec_missing", "spec_storage", "spec_answer", "spec_other_text", "too_large", "json"].map(c => "spErr_" + c),
    "wbGate_spec_changed", "wbGate_spec_batch", "wbGateShort_spec_changed", "wbGateShort_spec_batch", "neMode_import", "neModeLine_import",
    ...Object.keys(fixes).flatMap(c => ["spCode_" + c, "spFix_" + c])]) used.add(k);
  for (const lang of ["zh", "en"]) assert.deepEqual([...used].filter(k => !(k in T[lang])), [], lang + ": every word");
  // And the two languages hold the same import words, no more in one than the other.
  const ours = lang => Object.keys(T[lang]).filter(k => /^sp[A-Z]|_spec_|_import$/u.test(k)).sort();
  assert.deepEqual(ours("zh"), ours("en"));
  // The prototype's mock and its draft interface are gone: no mock server, no mock words, no 0.1-proposal format.
  assert.equal(existsSync(join(here, "spec-mock")), false);
  assert.equal(existsSync(join(here, "SPEC-IMPORT-INTERFACES.zh-CN.md")), false);
  assert.doesNotMatch(src, /\bmock\b|\/api\/spec\/|0\.1-proposal/iu);
  assert.equal(ours("en").filter(k => /mock/iu.test(k)).length, 0);
  for (const lang of ["zh", "en"]) {
    await withPage({ lang }, async h => {
      await h.openImport();
      await h.file(EXAMPLE, "evaluation-spec.v0.1.json");
      const bad = await h.eval(`(() => {
        const sq = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase(), out = [];
        for (const n of document.querySelectorAll("#new-eval [data-tip]")) if (n.getClientRects().length && sq(n.textContent).includes(sq(n.getAttribute("data-tip")))) out.push(n.getAttribute("data-tip"));
        for (const n of document.querySelectorAll("#new-eval *")) if (!n.children.length && /\\bsp[A-Z][A-Za-z]+(_[a-z_]+)?\\b/.test(n.textContent)) out.push("a key on the page: " + n.textContent);
        return out; })()`);
      assert.deepEqual(bad, [], lang);
    });
  }
});

// ---------- with the real helper and Core ----------
// The page served by the local helper over this checkout. Each test registers its own synthetic profile, a copy of
// examples/premium under runs/workbench/profiles/<name> (the B5-A way to register local material), and its spec names
// that profile and that batch; everything written goes under runs/ (ignored by Git) and is removed afterwards: the
// profile, the output folder, and the spec folders Core wrote for the test's own sources.
const built = () => existsSync(join(repo, "dist/src/premium/evaluation-spec.js"));
async function withHelper(t, tag, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const name = "spec-browser-" + tag + "-" + process.pid, profiles = join(repo, "runs/workbench/profiles"), profile = join(profiles, name), out = "runs/" + name + "/out";
  mkdirSync(profiles, { recursive: true });
  cpSync(join(repo, "examples/premium"), profile, { recursive: true });
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  try {
    await run({ url, origin: url.replace(/\/$/u, ""), name, profile, out, spec: change => specOf(name, change) });
  } finally {
    await wb.close();
    rmSync(profile, { recursive: true, force: true });
    rmSync(join(repo, "runs", name), { recursive: true, force: true });
    const specs = join(repo, "runs/workbench/specs");
    if (existsSync(specs)) {
      for (const d of readdirSync(specs)) {
        const source = join(specs, d, "source.json");
        if (existsSync(source) && readFileSync(source, "utf8").includes(name)) rmSync(join(specs, d), { recursive: true, force: true });
      }
    }
    // Folders left empty go too; a folder another test is writing into is not empty, and rmdir never removes one that is not.
    for (const d of [specs, profiles, join(repo, "runs/workbench")]) try { rmdirSync(d); } catch { /* not empty, or not there */ }
  }
}
// Codex's example with the test's own profile and batch (so nothing it writes is anyone else's), changed as given.
function specOf(name, change = () => {}) {
  const s = JSON.parse(EXAMPLE);
  s.batchId = name;
  s.materials.profile = name;
  change(s);
  return JSON.stringify(s, null, 2) + "\n";
}
// The helper has answered and the page has asked it all it asks by itself: its heartbeat is set last (app/11). The spy starts
// after that, so what it writes down is what the person's presses asked for.
const ready = "!!(st.wb && st.wb.helper && st.wb.helper.hello) && st.wb.beat !== undefined && !!document.getElementById('sp-text')";
async function openHelper(h) {
  await h.until(ready, "the helper", 200);
  await h.eval(SPY);
}
async function checkNow(h) { await h.click("#sp-check"); await idle(h); }
async function compileNow(h) { await h.click("#sp-compile"); await idle(h); }
async function planNow(h, out) {
  if (out !== null) await h.fill("#sp-out", out);
  await h.click("#sp-plan");
  await idle(h);
}
async function toPlan(h, text, out) {
  await h.file(text, "spec.json");
  await checkNow(h);
  await compileNow(h);
  await planNow(h, out);
}

test("with the helper (joint, successful import): the file's bytes are checked and compiled as they are, and its compiled options with the folder named here are planned, confirmed and started once", { timeout: 300000 }, async t => {
  await withHelper(t, "ok", async ({ url, origin, name, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      assert.match(await h.text("#sp-sum"), /Import or paste a spec first/u);
      // CR LF line ends, as a file written on Windows has them: kept in what is sent and in what Core keeps.
      const text = spec().replace(/\n/gu, "\r\n"), sha = sha256(text);
      await h.file(text, "spec-windows.json");
      assert.equal(await h.eval("st.sp.text"), text);
      // Ctrl+Enter in the text asks for the check: the source as it is, and nothing else.
      await h.call(() => { const ta = document.getElementById("sp-text"); ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); return true; });
      await h.until("!!st.sp.check && !st.wb.busy", "the check", 200);
      assert.deepEqual((await calls(h, "POST /api/check-spec")).map(c => c[1]), [{ source: text }], "the source text, byte for byte");
      assert.deepEqual(await checksOf(h), OK_CHECKS);
      assert.equal(await h.eval("st.sp.check.ans.sourceSha256"), sha, "Core's fingerprint is the page's");
      assert.match(await h.text("#sp-sum .ne-facts"), new RegExp("^Verdict ?Pass, with a reminder ?Text fingerprint ?" + sha.slice(7, 19) + " the text the page sent ?Checked ?\\S+ · check$", "u"));
      // Core's checks, with its suggestions: passed, and the reminder to plan and confirm locally.
      assert.match(await h.text("#sp-sum .sp-findings"), /^Reminders 1 ?Plan and confirm locally ?whole file ?Plan and confirm locally\. Costs, conditional frames, ledger and scientific validity are not guaranteed\. ?Passed 1 ?Validated ?whole file ?Review the selected materials\.$/u);
      let s = await look(h);
      assert.deepEqual([s.checked, s.valid, s.compileHold, s.compiled, s.planHold], [true, true, null, false, "uncompiled"]);
      // Compiled: what Core kept and wrote, and its options in order; nothing planned yet, no folder named for you.
      await compileNow(h);
      assert.deepEqual((await calls(h, "POST /api/compile-spec")).map(c => c[1]), [{ source: text }]);
      const a = await h.eval("st.sp.compile.artifact");
      assert.equal(a.configPath, "runs/workbench/specs/" + sha.slice(7) + "/config.json");
      assert.deepEqual(a.options, [["config", a.configPath], ["cards", "runs/workbench/profiles/" + name + "/cards"], ["card-id", "synthetic-tiles"], ["tape", "runs/workbench/profiles/" + name + "/tape.json"]]);
      assert.deepEqual(readFileSync(join(repo, a.sourcePath)), Buffer.from(text), "Core keeps the source byte for byte, CR LF included");
      const prov = JSON.parse(readFileSync(join(repo, a.provenancePath), "utf8"));
      assert.deepEqual([prov.sourceSha256, prov.configSha256, prov.options], [sha, a.configSha256, a.options]);
      assert.equal(await h.eval("st.sp.text"), text, "the page changed nothing");
      assert.equal(await h.eval("st.sp.check.from"), "compile", "the compile checked the text again");
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#sp-build .sp-opts li')].map(li => li.textContent.replace(/\\s+/g, ' ').trim())"),
        ["--config config.json", "--cards runs/workbench/profiles/" + name + "/cards", "--card-id synthetic-tiles", "--tape runs/workbench/profiles/" + name + "/tape.json", "--out … (yours)"]);
      assert.match(await h.text("#sp-build .sp-built"), new RegExp("Source ?source\\.json · kept byte for byte · fingerprint " + sha.slice(7, 19) + " · [\\d,]+ bytes", "u"));
      assert.deepEqual(await posts(h), ["POST /api/check-spec", "POST /api/compile-spec"], "no plan asked, no config written by the page");
      assert.equal(await h.eval("document.activeElement && document.activeElement.id"), "sp-out", "next: the output folder");
      assert.deepEqual(await sideways(h, "en", ["preview"], "compiled"), []);
      // The output folder is the person's: empty, or not a plain relative path, holds the plan.
      assert.equal(await h.eval("document.getElementById('sp-plan').disabled"), true);
      assert.equal(await h.text("#sp-plan-hold"), "Name the output folder first.");
      for (const bad of ["../out", "/tmp/out", "runs/./x", "runs\\x", "runs/x/"]) {
        await h.fill("#sp-out", bad);
        assert.equal((await look(h)).planHold, "out_bad", bad);
      }
      assert.equal(await h.text(".sp-out-hint"), "Use runs/" + name);
      await planNow(h, out);
      const plans = await calls(h, "POST /api/plan");
      assert.deepEqual(plans.map(c => c[1]), [{ target: "run", options: [...a.options, ["out", out]] }], "exactly the compiler's options, then the folder named here");
      s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.confirmed, s.plan.canRun, s.plan.jobs, s.plan.batch], [null, false, true, 1, name]);
      assert.equal(await h.eval("st.sp.plan.plan.configSha256"), a.configSha256, "Core's plan holds to the compiled config");
      assert.deepEqual(await h.eval("st.sp.plan.plan.cards.map(c => [c.id, c.version, c.contentHash])"), JSON.parse(text).cases.map(c => [c.id, c.version, c.contentHash]));
      assert.equal(await h.text("#wb-2 .sp-from-note"), "From spec " + sha.slice(7, 19) + " · compiled to runs/workbench/specs/" + sha.slice(7, 19) + "…/config.json · output to " + out);
      // Planned is not confirmed, and nothing starts by itself; five lines to tick, the spec's source among them.
      await sleep(600);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#wb-4 .ne-rev input')].map(i => i.id)"), TICKS.map(k => "ne-rev-" + k));
      assert.match(await h.text("#wb-4"), new RegExp("Spec " + sha.slice(7, 19) + " · file “spec-windows\\.json” ?Core compiled it to runs/workbench/specs/" + sha.slice(7, 19) + "…/config\\.json · fingerprint " + a.configSha256.slice(7, 19) + " ?Cases the spec names: synthetic-tiles@1\\.0\\.0 #83fab76b", "u"));
      for (const k of TICKS.slice(0, 4)) await h.click("#ne-rev-" + k);
      assert.equal(await h.eval("document.getElementById('ne-confirm').disabled"), true, "four of five is not enough");
      await h.click("#ne-rev-source");
      await h.click("#ne-confirm");
      assert.equal((await look(h)).plan.confirmed, true);
      // Started once, even pressed twice; the run is the compiled options and the folder, no more.
      await h.call(() => { const b = document.querySelector("#wb-5 .wb-start"); b.click(); b.click(); return true; });
      await h.until("st.wb.run && st.wb.run.state === 'exited' && st.wb.live && st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run's end", 300);
      const runs = await calls(h, "POST /api/run");
      assert.equal(runs.length, 1, "one start");
      assert.deepEqual(runs[0][1], { planId: await h.eval("st.sp.plan.planId"), target: "run", options: [...a.options, ["out", out]] });
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal, st.wb.run.batchId]"), [0, 1, 1, name]);
      const records = readdirSync(join(repo, out, "records"));
      assert.equal(records.length, 1);
      assert.equal(JSON.parse(readFileSync(join(repo, out, "records", records[0]), "utf8")).batchId, name);
      assert.equal((await look(h)).plan.gate, "used");
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      // Calls in order: check, compile, plan, run. The page never wrote a config, a spec or anything else.
      assert.deepEqual(await posts(h), ["POST /api/check-spec", "POST /api/compile-spec", "POST /api/plan", "POST /api/run"]);
      // Never evidence, whatever passed and ran.
      assert.match(await h.text("#sp-sum .sp-fixed"), /gives no research evidence eligibility/u);
    });
  });
});

test("with the helper (joint, authorization): a spec that carries execution or authorization fields is blocked at the field, and nothing compiles, even when pushed", { timeout: 300000 }, async t => {
  await withHelper(t, "auth", async ({ url, origin, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      for (const [key, value] of [["authorization", { granted: true }], ["execution", { autoRun: true }], ["canRun", true], ["planId", "0123"], ["workbench-confirmation", "sha256:" + "0".repeat(64)]]) {
        const text = spec(s => { s[key] = value; });
        await h.file(text, key + ".json");
        await checkNow(h);
        assert.deepEqual(await checksOf(h), [["block", "authorization", "/" + key]], key);
        const s = await look(h);
        assert.deepEqual([s.valid, s.compileHold, s.compiled], [false, "blocked", false], key);
        assert.equal(await h.eval("document.getElementById('sp-compile').disabled"), true);
        // Marked where it is, in the preview, in the aside and in the margin of the text; Core's suggestion beside it.
        assert.equal(await h.eval("document.querySelector('#sp-preview .sp-row[data-sev=\"block\"]').getAttribute('data-path')"), "/" + key);
        assert.match(await h.text("#sp-sum .sp-findings"), new RegExp("^Blocking 1 ?Execution or authorization field ?/" + key + " ?Remove execution and authorization fields\\. Confirm a fresh plan locally\\.$", "u"));
        assert.match(await h.text("#sp-sum .sp-first"), /reports the first blocking check only/u);
        assert.equal(await h.eval("st.sp.text"), text, "the page removes nothing for you");
      }
      // A finding leads to its field in the text, selected.
      await h.click('.sp-tab[data-view="source"]');
      await h.click("#sp-sum .sp-f-go");
      assert.equal(await h.eval("st.sp.view"), "source");
      assert.equal(await h.eval("(() => { const ta = document.getElementById('sp-text'); return ta.value.slice(ta.selectionStart, ta.selectionEnd); })()"), '"workbench-confirmation": "sha256:' + "0".repeat(64) + '"');
      // Pushed past the disabled button: still no compile request.
      await h.eval("spCompileSpec().then(() => true)");
      assert.deepEqual(await calls(h, "POST /api/compile-spec"), [], "a blocked spec is never sent to be compiled");
      assert.equal(await h.eval("document.getElementById('sp-plan') === null && !st.sp.plan"), true);
    });
  });
});

test("with the helper (joint, unknown materials): an unregistered profile, an unknown case or tutor is blocked where it is; the person fixes the text, and only Core's next check passes it", { timeout: 300000 }, async t => {
  await withHelper(t, "unknown", async ({ url, origin, name, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      const good = spec();
      for (const [change, want] of [
        [s => { s.materials.profile = name + "-nowhere"; }, ["block", "reference", "/materials/profile"]],
        [s => { s.cases[0].id = "synthetic-nowhere"; }, ["block", "case", "/cases/0/id"]],
        [s => { s.cases[0].version = "9.9.9"; }, ["block", "case", "/cases/0/version"]],
        [s => { s.subjects[0].id = "tiles-nowhere"; }, ["block", "model", "/subjects/0/id"]],
        [s => { s.subjects[0].version = "tiles-v9"; }, ["block", "model", "/subjects/0/version"]],
      ]) {
        const text = spec(change);
        await h.fill("#sp-text", text);
        await checkNow(h);
        assert.deepEqual(await checksOf(h), [want]);
        assert.equal((await look(h)).compileHold, "blocked");
        // The line Core named carries the mark and Core's suggestion; the group heading the worst mark of its lines.
        assert.equal(await h.eval("document.querySelectorAll('#sp-preview [data-sev=\"block\"]').length > 0"), true);
        assert.ok(await h.call(p => [...document.querySelectorAll("#sp-preview [data-path]")].some(n => n.getAttribute("data-path") === p && n.getAttribute("data-sev") === "block"), want[2].replace(/\/(id|version)$/u, "")), want[2]);
      }
      assert.match(await h.text("#sp-preview"), /Registration missing|Case mismatch|Tutor mismatch/u);
      // The person puts the text right (the page suggests, never edits); it holds only once Core checks it again.
      await h.fill("#sp-text", good);
      let s = await look(h);
      assert.deepEqual([s.checked, s.compileHold], [false, "stale"]);
      assert.match(await h.text("#sp-sum .sp-stale"), /The last check no longer stands/u);
      await checkNow(h);
      assert.deepEqual(await checksOf(h), OK_CHECKS);
      s = await look(h);
      assert.deepEqual([s.valid, s.compileHold], [true, null]);
      assert.equal(await h.eval("st.sp.text"), good);
      // Nothing was compiled along the way.
      assert.deepEqual(await calls(h, "POST /api/compile-spec"), []);
      assert.equal(existsSync(join(repo, "runs/workbench/specs", sha256(good).slice(7))), false);
    });
  });
});

test("with the helper (joint, material drift): a pin that is not the material is blocked; material changed after the compile gives a plan that cannot run, and after the confirmation a start Core refuses", { timeout: 300000 }, async t => {
  await withHelper(t, "drift", async ({ url, origin, profile, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      // The spec pins other bytes than the registered tape, lock, config or case: Core names the pin.
      for (const [change, path] of [[s => { s.materials.tapeSha256 = "sha256:" + "1".repeat(64); }, "/materials/tapeSha256"],
        [s => { s.materials.lockSha256 = "sha256:" + "2".repeat(64); }, "/materials/lockSha256"],
        [s => { s.materials.configSha256 = "sha256:" + "3".repeat(64); }, "/materials/configSha256"],
        [s => { s.cases[0].contentHash = "sha256:" + "4".repeat(64); }, "/cases/0/contentHash"]]) {
        await h.fill("#sp-text", spec(change));
        await checkNow(h);
        assert.deepEqual(await checksOf(h), [["block", "drift", path]]);
        assert.match(await h.text("#sp-sum .sp-findings"), /Material drift/u);
      }
      // The registered material changed after the compile: Core's plan cannot run, and the page confirms nothing.
      const tape = join(profile, "tape.json"), bytes = readFileSync(tape, "utf8");
      await h.fill("#sp-text", spec());
      await checkNow(h);
      await compileNow(h);
      assert.equal((await look(h)).compiled, true);
      writeFileSync(tape, bytes + " ");
      await planNow(h, out);
      let s = await look(h);
      assert.ok(s.plan, "Core gave a plan");
      assert.deepEqual([s.plan.canRun, s.plan.gate, s.plan.confirmed], [false, "cannot", false]);
      assert.equal(await h.has("#ne-confirm:not([disabled])"), false);
      assert.deepEqual(await pushed(h), [false, false]);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
      // Checked again, Core says what drifted.
      await checkNow(h);
      assert.deepEqual(await checksOf(h), [["block", "drift", "/materials/tapeSha256"]]);
      // Put back as it was: checked, compiled, planned and confirmed; then the tape changes before the start.
      writeFileSync(tape, bytes);
      await checkNow(h);
      await compileNow(h);
      await planNow(h, null);
      s = await look(h);
      assert.deepEqual([s.plan.canRun, s.plan.gate], [true, null]);
      await confirmPlan(h);
      assert.equal((await look(h)).plan.confirmed, true);
      writeFileSync(tape, bytes + " ");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run && st.wb.run.state === 'exited'", "Core's answer to the start", 300);
      assert.equal(await h.eval("st.wb.run.exitCode"), 1, "Core refuses a confirmed plan whose material changed");
      assert.match(await h.eval("st.wb.run.stderr || ''"), /workbench\.plan_changed/u);
      assert.equal(existsSync(join(repo, out, "records")), false, "nothing ran");
      assert.equal(existsSync(join(repo, out, "progress")), false);
      assert.equal((await look(h)).plan.gate, "used", "the confirmation was spent on the refusal: a new plan is needed");
      writeFileSync(tape, bytes);
    });
  });
});

test("with the helper (joint, an edit voids): any change of the text, even back to the same bytes, leaves the check, the compile and the plan standing for the earlier text; late answers are dropped", { timeout: 300000 }, async t => {
  await withHelper(t, "edit", async ({ url, origin, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      const text = spec();
      await toPlan(h, text, out);
      let s = await look(h);
      assert.deepEqual([s.checked, s.compiled, s.plan.gate], [true, true, null]);
      // One key and back: the same bytes, an earlier check.
      await h.click('.sp-tab[data-view="source"]');
      await h.fill("#sp-text", text + " ");
      await h.fill("#sp-text", text);
      s = await look(h);
      assert.deepEqual([s.checked, s.compileHold, s.compiled, s.planHold, s.plan.gate, s.plan.confirmed], [false, "stale", false, "stale", "spec_changed", false]);
      assert.equal(await h.eval("document.getElementById('sp-compile').disabled && document.getElementById('sp-plan') === null"), true);
      assert.match(await h.text("#sp-build"), /The text changed, so the last compile no longer stands/u);
      assert.match(await h.text("#wb-2"), /The last check no longer stands/u);
      assert.equal(await h.has("#ne-confirm"), false, "nothing to confirm");
      assert.equal(await h.text("#wb-4 .ne-confirm-row"), "The spec or output folder changed: check and compile again, then plan");
      assert.deepEqual(await pushed(h), [false, false]);
      // Pushed past the buttons, nothing is compiled or planned for an earlier check.
      const before = (await posts(h)).length;
      await h.eval("spCompileSpec().then(() => spPlan()).then(() => true)");
      assert.equal((await posts(h)).length, before, "no request");
      // A check that comes back after the text changed is dropped, and so is a compile.
      await delay(h, "POST /api/check-spec", 1500);
      await h.click("#sp-check");
      await h.fill("#sp-text", text + "\n");
      await idle(h);
      s = await look(h);
      assert.deepEqual([s.checked, s.late], [false, "check"]);
      assert.match(await h.text("#sp-sum .wb-dropped"), /that late check was dropped/u);
      await checkNow(h);
      assert.equal((await look(h)).checked, true);
      await delay(h, "POST /api/compile-spec", 1500);
      await h.click("#sp-compile");
      await h.fill("#sp-text", text);
      await idle(h);
      s = await look(h);
      assert.deepEqual([s.compiled, s.late], [false, "compile"]);
      assert.match(await h.text("#sp-sum .wb-dropped"), /The text changed before the compile came back: it was dropped/u);
      // And a plan.
      await checkNow(h);
      await compileNow(h);
      await h.fill("#sp-out", out);
      await delay(h, "POST /api/plan", 1500);
      const planBefore = await h.eval("st.sp.plan && st.sp.plan.planId");
      await h.click("#sp-plan");
      await h.fill("#sp-text", text + "\n");
      await idle(h);
      assert.equal(await h.eval("st.sp.plan && st.sp.plan.planId"), planBefore, "the late plan was not taken");
      assert.equal(await h.eval("st.wb.dropped || st.sp.late === 'plan'"), true);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
    });
  });
});

test("with the helper (joint, an old confirmation): a confirmation is withdrawn by an edit, by a change of the output folder and by a new compile, and no start goes out for it", { timeout: 300000 }, async t => {
  await withHelper(t, "conf", async ({ url, origin, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      const text = spec();
      await toPlan(h, text, out);
      await confirmPlan(h);
      assert.equal((await look(h)).plan.confirmed, true);
      assert.ok(await h.has("#wb-5 .wb-start"));
      // An edit and its undoing: withdrawn; Start gone; a straight start sends nothing.
      await h.fill("#sp-text", text + "\n");
      await h.fill("#sp-text", text);
      let s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.confirmed], ["spec_changed", false]);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      assert.deepEqual(await pushed(h), [false, false]);
      assert.deepEqual(await calls(h, "POST /api/run"), [], "no start for an earlier text");
      // Checked, compiled, planned and confirmed again; then the output folder changed and put back: withdrawn too.
      await checkNow(h);
      await compileNow(h);
      await planNow(h, null);
      await confirmPlan(h);
      assert.equal((await look(h)).plan.confirmed, true);
      await h.fill("#sp-out", out + "-elsewhere");
      await h.fill("#sp-out", out);
      s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.confirmed], ["changed", false]);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      assert.deepEqual(await pushed(h), [false, false]);
      // Planned and confirmed again; then compiled again (Core drops its plan when it compiles): the plan is replaced.
      await planNow(h, null);
      await confirmPlan(h);
      const old = await h.eval("st.sp.plan.planId");
      await compileNow(h);
      s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.confirmed], ["replaced", false]);
      assert.equal(await h.eval("st.sp.plan.planId"), old);
      assert.equal(await h.has("#wb-5 .wb-start"), false);
      assert.deepEqual(await pushed(h), [false, false]);
      assert.deepEqual(await calls(h, "POST /api/run"), []);
      // The helper itself refuses that plan now: it has none (sent by the test, past the page).
      assert.equal(await h.call(async id => { try { await wbApi("POST", "/api/run", { planId: id }); return 200; } catch (e) { return e.status; } }, old), 404);
      assert.equal(existsSync(join(repo, out, "records")), false);
    });
  });
});

test("with the helper (joint, stop and resume): a compiled spec's run is stopped between jobs, and Continue the run plans what is left of the same batch and folder; only its confirmation and Resume start it", { timeout: 600000 }, async t => {
  await withHelper(t, "resume", async ({ url, origin, name, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      await toPlan(h, spec(s => { s.repeats = 300; }), out);
      assert.equal((await look(h)).plan.jobs, 300);
      await confirmPlan(h);
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await h.click("#wb-5 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
      const done = await h.eval("st.wb.live.state.latest.jobsDone");
      assert.ok(done < 300, "stopped before the end: " + done);
      assert.equal(existsSync(join(repo, out, "stop", name)), true, "the stop marker is there");
      assert.equal(await h.text("#wb-5 .wb-actions .wb-continue"), "Continue the run");
      // One press: Core's plan of the same compiled options and folder; the marker stays, nothing started.
      const before = (await calls(h, "POST /api/plan")).length;
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && !!document.querySelector('#wb-5 .wb-resume')", "the plan of what is left", 200);
      const plans = await calls(h, "POST /api/plan");
      assert.equal(plans.length, before + 1);
      assert.deepEqual(plans.at(-1)[1], plans.at(-2)[1], "the same options and folder");
      assert.deepEqual([(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length], [0, 1]);
      assert.equal(existsSync(join(repo, out, "stop", name)), true, "the marker stays until the confirmation and Resume");
      const s = await look(h);
      assert.deepEqual([s.plan.gate, s.plan.batch, s.plan.jobs], [null, name, 300]);
      assert.equal(await h.eval("st.sp.plan.resumeOf && st.sp.plan.resumeOf.batchId"), name);
      assert.match(await h.text("#wb-5 .wb-resume-head"), new RegExp("^Continue the run " + name + " · " + out + "$", "u"));
      assert.equal(await h.has("#wb-5 .wb-start"), false, "nothing to start before the confirmation");
      await h.click("#wb-5 .wb-resume-confirm");
      assert.equal(await h.text("#wb-5 .wb-start"), "Resume");
      assert.deepEqual([(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length], [0, 1], "confirmed is neither unstopped nor started");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the end", 600);
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal, st.wb.run.batchId]"), [0, 300, 300, name]);
      assert.deepEqual((await posts(h)).filter(k => k === "POST /api/unstop" || k === "POST /api/run"), ["POST /api/run", "POST /api/unstop", "POST /api/run"]);
      assert.equal(existsSync(join(repo, out, "stop", name)), false, "the marker withdrawn");
      assert.equal(readdirSync(join(repo, out, "records")).length, 300);
    });
  });
});

test("with the helper (counter-examples): an answer for other text, not in B5-A's form, a compile that names the output folder, a missing interface, and a plan whose config fingerprint, cases or batch are not the compile's are never used or confirmed", { timeout: 300000 }, async t => {
  await withHelper(t, "counter", async ({ url, origin, name, out, spec }) => {
    await withPage({ url: url + "#new?mode=import", origin }, async h => {
      await openHelper(h);
      const text = spec(), sha = sha256(text);
      await h.file(text, "spec.json");
      const okAnswer = (s, artifact = null) => ({ schemaVersion: 1, sourceSha256: s, valid: true, checks: [{ status: "ok", code: "validated", path: "", suggestion: "Review the selected materials." },
        { status: "warn", code: "plan_required", path: "", suggestion: "Plan and confirm locally. Costs, conditional frames, ledger and scientific validity are not guaranteed." }], artifact });
      // Replaced answer (never Core's for this text): a check of other bytes. Shown as such; nothing compiles.
      await stub(h, "POST /api/check-spec", 200, okAnswer(sha256(text + " ")));
      await checkNow(h);
      assert.equal((await look(h)).compileHold, "other_text");
      assert.match(await h.text("#sp-sum .ne-facts"), /not the text the page sent/u);
      assert.match(await h.text("#sp-sum .sp-hold"), /Core checked other text than the page sent/u);
      // Replaced answers not in B5-A's form: valid with a block, a status Core never gives, an artifact from a check.
      for (const bad of [{ ...okAnswer(sha), valid: true, checks: [{ status: "block", code: "drift", path: "/materials", suggestion: "x" }] },
        { ...okAnswer(sha), checks: [{ status: "pass", code: "validated", path: "", suggestion: "x" }] }, { ...okAnswer(sha), schemaVersion: 2 },
        okAnswer(sha, { target: "run" }), { ...okAnswer(sha), sourceSha256: "abc" }]) {
        await stub(h, "POST /api/check-spec", 200, bad);
        await checkNow(h);
        const s = await look(h);
        assert.equal(s.error, "spec_answer", JSON.stringify(bad));
        assert.match(await h.text("#sp-sum .sp-err"), /The answer is not in the form of Core's spec check: not used\./u);
      }
      // The real check, then compiles whose answers are replaced: options that name an output folder, a first option
      // that is not the config, another text. None is the compile.
      await checkNow(h);
      assert.equal((await look(h)).compileHold, null);
      const art = { configPath: "runs/workbench/specs/" + sha.slice(7) + "/config.json", sourcePath: "runs/workbench/specs/" + sha.slice(7) + "/source.json",
        provenancePath: "runs/workbench/specs/" + sha.slice(7) + "/provenance.json", configSha256: sha, target: "run" };
      for (const [bad, code] of [[okAnswer(sha, { ...art, options: [["config", art.configPath], ["out", "runs/elsewhere"]] }), "spec_answer"],
        [okAnswer(sha, { ...art, options: [["cards", "examples/premium/cards"], ["config", art.configPath]] }), "spec_answer"],
        [okAnswer(sha, { ...art, target: "calibrate", options: [["config", art.configPath]] }), "spec_answer"]]) {
        await stub(h, "POST /api/compile-spec", 200, bad);
        await compileNow(h);
        const s = await look(h);
        assert.deepEqual([s.compiled, s.error], [false, code], JSON.stringify(bad.artifact));
        assert.equal(await h.has("#sp-out"), false);
      }
      // Core's own refusal, said in its code's words.
      await stub(h, "POST /api/compile-spec", 409, { error: "spec_storage" });
      await compileNow(h);
      assert.match(await h.text("#sp-sum .sp-err"), /^The compile did not complete: Core could not keep the source, its provenance or the config safely/u);
      // A compile of other bytes than the page sent: not the compile, and its check is not this text's either.
      await stub(h, "POST /api/compile-spec", 200, okAnswer(sha256("other"), { ...art, options: [["config", art.configPath]] }));
      await compileNow(h);
      let s = await look(h);
      assert.deepEqual([s.compiled, s.error, s.compileHold], [false, "spec_other_text", "other_text"]);
      assert.match(await h.text("#sp-sum .sp-err"), /Core compiled other text than the page sent: not used\./u);
      // Replaced answer: a helper without the interface (404): said, and the spec can still be read; nothing else.
      await stub(h, "POST /api/check-spec", 404, { error: "not_found" });
      await checkNow(h);
      s = await look(h);
      assert.equal(s.unavailable, true);
      assert.match(await h.text("#sp-sum .sp-unavailable"), /This helper has no spec interface/u);
      assert.equal(await h.has("#sp-compile"), false);
      assert.equal(await h.eval("document.getElementById('sp-build').hidden"), true);
      // The real check and compile again, then Core's real plan with one value changed in the answer: the page holds
      // its plan to the compiled config's fingerprint, the spec's cases (id, version, content hash) and its batch.
      await checkNow(h);
      await compileNow(h);
      assert.equal((await look(h)).compiled, true);
      for (const [path, value, gate] of [[["plan", "configSha256"], "sha256:" + "5".repeat(64), "differs"],
        [["plan", "cards", 0, "contentHash"], "sha256:" + "6".repeat(64), "differs"],
        [["plan", "cards", 0, "version"], "1.0.1", "differs"],
        [["plan", "cards", 0, "id"], "synthetic-other", "differs"],
        [["plan", "batchId"], name + "-other", "spec_batch"]]) {
        const change = [[path, value]];
        await alter(h, "POST /api/plan", change);
        await planNow(h, out);
        const s = await look(h);
        assert.deepEqual([s.plan.gate, s.plan.confirmed], [gate, false], JSON.stringify(change));
        assert.equal(await h.has("#ne-confirm"), false, "nothing to confirm");
        assert.equal(await h.text("#wb-4 .ne-noconfirm"), gate === "differs" ? "materials differ from what is shown" : "batch differs");
        assert.deepEqual(await pushed(h), [false, false]);
      }
      assert.match(await h.text("#ne-live"), /This plan's batch is not the batch the spec names: it cannot be confirmed\./u);
      assert.deepEqual(await calls(h, "POST /api/run"), [], "no start for a plan that is not the spec's");
      // Core's real plan, unchanged, stands.
      await planNow(h, out);
      assert.deepEqual([(await look(h)).plan.gate], [null]);
    });
  });
});
