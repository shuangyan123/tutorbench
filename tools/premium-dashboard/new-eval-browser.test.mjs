// The new evaluation in a real browser (OBS-002 B4-A). Chrome or Chromium over CDP (the transport of the other
// Observatory browser tests), synthetic material only: the page's own sample from file://, the website's demo copy,
// and the page served by the local helper over this checkout's own Core (dist/, from `npm run build`), which plans and
// runs an offline replay under the network guard. No model is called and no paid API is reached.
//
// - Two ways in, one rail entry: a quick test asks for a config, a tutor, a card, a language and repeats, shows the run
//   mode, and shows what the config fixes (student, panel, scoring contract, price table, budget) without changing it.
// - A full evaluation sets purpose, scope, languages, repeats, budget and materials, and says what Core cannot do.
// - A plan stands for one setup: a plan Core wrote earlier is shown only when its config fingerprint and materials are
//   this setup's; a change makes it the plan of an earlier setup, withdraws the confirmation and holds the run.
// - Making a plan, confirming it and authorizing a run stay three things; the page never authorizes.
// - With the helper: Core plans a quick test, the page checks Core's config fingerprint against its own, the run waits
//   for the confirmation, runs to the end, and the plan is the workbench's too.
// - No sideways scroll from 320 to 3840 px in either mode, both languages, no hover repeating what is visible, no word
//   missing, no request leaving the page, no script error.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job, after
// `npm run build`.
/* global crypto, document, Event, File, MouseEvent, Response, catEntry, loadFiles, neMat, neNow, neRender, openDossier, st, wbApi, wbBusy, wbMakePlan, wbOutOf, wbRunProof, setTimeout, window */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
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
const sleep = ms => new Promise(done => setTimeout(done, ms));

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
    await sleep(100);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: selector => pressOn(page, selector),
      // A field's value typed as a person would: the value set, then the input event the page listens to.
      fill: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(150);
      },
      pick: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("change", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(200);
      },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      // A wait on fixed code, or on a function run in the page with its values passed as arguments (never spliced into code).
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr);
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
      // A button inside scope whose words match, pressed with the mouse.
      press: (scope, re) => pressOn(page, { scope, re }),
      h1: () => page.evaluate("document.getElementById('view-title').textContent"),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
const sha256 = text => "sha256:" + createHash("sha256").update(text, "utf8").digest("hex");

test("one rail entry, two ways in; a quick test asks for the few things it needs and shows what its config fixes", async () => {
  await withPage({}, async h => {
    await h.sample();
    // The entry sits after the desk, as in Phase A's rail (desk, new evaluation, evaluations).
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].slice(0, 3).map(b => b.dataset.view)"), ["desk", "new", "catalogue"]);
    await h.click('.rail-item[data-view="new"]');
    assert.equal(await h.h1(), "New evaluation");
    assert.equal(await h.eval("location.hash"), "#new");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ne-mode')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed')])"), [["quick", "true"], ["full", "false"], ["import", "false"]]);
    const q = await h.eval(`(() => { const d = neNow(), rows = [...document.querySelectorAll("#ne-1 .ne-row > .ne-k")].map(n => n.textContent);
      return { rows, tutors: [...document.querySelectorAll("input[name=ne-tutor]")].map(i => [i.value, i.checked]), cards: [...document.querySelectorAll("input[name=ne-card]")].map(i => [i.value, i.checked]),
        langs: [...document.querySelectorAll("input[name=ne-lang]")].map(i => [i.value, i.checked]), repeats: document.getElementById("ne-repeats").value, out: d.out, batch: d.batchId }; })()`);
    for (const k of ["Config", "Tutors", "Cards folder", "Card", "Languages", "Repeats", "Run", "Eligibility", "Student", "Judge panel", "Scoring contract", "Prices", "Budget"]) assert.ok(q.rows.includes(k), "a row: " + k);
    assert.deepEqual(q.tutors, [["tiles", true], ["tiles-b", false]], "one tutor, the config's first");
    assert.deepEqual(q.cards, [["synthetic-tiles", true]], "one card, from the plans Core wrote over this folder");
    assert.deepEqual(q.langs, [["en", true], ["zh-CN", false]], "one language, the config's first");
    assert.equal(q.repeats, "1");
    assert.equal(q.out, "runs/quick", "a quick test keeps its own ledger");
    assert.match(q.batch, /^synthetic-workbench-quick-\d{8}-\d{6}-[0-9a-f]{6}$/u, "and its own batch");
    assert.match(await h.text("#ne-k-elig + .ne-v"), /^Exploratory · not research evidence/u);
    assert.match(await h.text("#ne-k-mode + .ne-v"), /^Offline replay/u);
    // What the config fixes, as the config says it, and the words that it is not changed here.
    const fixed = await h.text(".ne-fixed-box");
    for (const v of ["learner", "DeepSeek-V4.1-Flash", "j1", "j2", "j3", "alternate1", "synthetic-panel-v1", "mock-prices-v1", "$2.00"]) assert.ok(fixed.includes(v), "fixed: " + v);
    assert.match(fixed, /neither changes nor replaces/u);
    // The summary counts positions as the page sees them and lists every change to the config, before and after.
    assert.match(await h.text("#ne-sum .ne-facts"), /1 tutor × 1 card × 1 language × 1 = 1 position(?!s)/u);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#ne-sum .ne-changes dt')].map(n => n.textContent)"), ["Batch id", "Languages", "Repeats", "Tutors", "Purpose"]);
    // No helper behind a file page: no plan button, the command and the changed config instead; no plan of this setup.
    assert.equal(await h.eval("!!document.getElementById('ne-make')"), false);
    assert.match(await h.text("#ne-sum .wb-cmd-v"), /'plan' '--target' 'run'/u);
    assert.match(await h.text("#wb-2"), /no plan for this setup/u);
    assert.equal(await h.eval("!!document.getElementById('wb-3') || !!document.getElementById('wb-4')"), false, "no money or confirmation without a plan");
    // Defaults can change: another tutor, the other language, three repeats.
    await h.click("#ne-tutor-tiles-b");
    await h.click("#ne-lang-zh-CN");
    await h.fill("#ne-repeats", "3");
    assert.deepEqual(await h.eval("[neNow().tutors, neNow().languages, neNow().repeats]"), [["tiles-b"], ["zh-CN"], 3]);
    assert.match(await h.text("#ne-sum .ne-facts"), /1 tutor × 1 card × 1 language × 3 = 3 positions/u);
    // The page's own checks say what Core would refuse before it is asked.
    await h.fill("#ne-repeats", "0");
    assert.match(await h.text("#ne-sum .ne-problems"), /Repeats must be a whole number above 0/u);
    await h.fill("#ne-repeats", "1");
    assert.equal(await h.eval("!!document.querySelector('#ne-sum .ne-problems')"), false);
    // The address names the way in; a link to the full evaluation opens it.
    await h.click('.ne-mode[data-mode="full"]');
    assert.equal(await h.eval("location.hash"), "#new?mode=full");
    await h.click('.ne-mode[data-mode="quick"]');
    assert.equal(await h.eval("location.hash"), "#new");
    await h.eval("location.hash = '#new?mode=full'; true");
    await h.until("st.ne.mode === 'full' && !!document.querySelector('#ne-k-purpose')", "the link's full evaluation");
  });
});

test("a full evaluation shows every setting Core takes, says what it cannot take, and finds only its own setup's plan", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("setView('new'); true");
    await h.click('.ne-mode[data-mode="full"]');
    const groups = await h.eval("[...document.querySelectorAll('#ne-1 .ne-group')].map(n => n.textContent)");
    assert.deepEqual(groups, ["Purpose", "Scope", "Student and judges", "Budget", "Materials and versions", "Run"]);
    for (const id of ["ne-target-run", "ne-target-calibrate", "ne-purpose", "ne-tutors-tiles", "ne-tutors-tiles-b", "ne-scope-all", "ne-scope-one", "ne-langs-zh-CN", "ne-langs-en", "ne-repeats",
      "ne-budgetUsd", "ne-reserveUsd", "ne-hardCapUsd", "ne-tape"]) assert.ok(await h.call(i => !!document.getElementById(i), id), "a control: " + id);
    // Limits said where they apply, not made into options: a few cards of a folder, another student or panel, a live run.
    assert.match(await h.text("#ne-k-scope + .ne-v"), /every card of a folder or one of them, not a few/u);
    assert.match(await h.text(".ne-fixed-box"), /choose another config/u);
    assert.match(await h.text("#ne-k-mode + .ne-v"), /existing authorized launcher/u);
    assert.match(await h.text("#ne-k-elig + .ne-v"), /grants no eligibility/u);
    // Unchanged, the setup is the one Core planned in the sample: same materials, config fingerprint of exactly this
    // config. The plan found is the newest that is not blocked; the blocked one (another card) is not this setup's.
    await h.until("!!document.querySelector('#wb-2 .ne-found')", "the sample's plan of this setup");
    const found = await h.eval(`(() => { const d = neNow(), b = neBuild(d); return { path: d.plan.path, sha: b.sha, core: d.plan.plan.configSha256, text: b.text }; })()`);
    assert.equal(found.path, "plans/2-after-stop.json");
    assert.equal(found.sha, found.core, "the page's SHA-256 of the config is the fingerprint Core wrote");
    assert.equal(found.sha, sha256(found.text), "and is SHA-256 of the config text");
    assert.match(await h.text("#wb-2 .ne-found"), /same config fingerprint and the same materials/u);
    // Plates II to V: the plan, its money, the review, the run. A page without the helper confirms nothing (B4-C): the
    // points to review are shown, not ticked, no confirm button, and the run command is the person's own to copy.
    for (const id of ["wb-2", "wb-3", "wb-4", "wb-5"]) assert.ok(await h.call(i => !!document.getElementById(i), id), id);
    assert.equal(await h.eval("document.querySelectorAll('#wb-4 .ne-rev input[type=checkbox]').length"), 4, "four points to review");
    assert.equal(await h.eval("[...document.querySelectorAll('#wb-4 .ne-rev input')].every(i => i.disabled && !i.checked)"), true, "none can be ticked here");
    assert.equal(await h.eval("!!document.getElementById('ne-confirm')"), false, "no confirmation without the helper");
    assert.match(await h.text("#wb-4 .ne-noconfirm"), /^No local helper on this page: .* cannot be confirmed or run here/u);
    assert.match(await h.text("#wb-4"), /config sha256:[0-9a-f]{12}… · matches this setup/u);
    assert.match(await h.text("#wb-4 .ne-auth"), /needing no authorization.*neither confirms nor runs it/u);
    assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-actions')"), false, "no start, no fake run permission");
    assert.match(await h.text("#wb-5 .wb-manual"), /'--workbench'/u, "the command to copy");
    // A change: the plan stays readable as the plan of the earlier setup, and its command is held.
    await h.fill("#ne-repeats", "13");
    assert.ok(await h.eval("!!document.querySelector('#wb-2 .ne-stale') && document.getElementById('wb-2').classList.contains('ne-old')"));
    assert.match(await h.text("#wb-5 .wb-manual"), /The setup changed: plan it again first/u);
    assert.doesNotMatch(await h.text("#wb-5 .wb-manual"), /'--workbench'/u);
    // Going back to the same setup: Core's plan of exactly this config is this setup's plan again (still nothing to
    // confirm here).
    await h.fill("#ne-repeats", "12");
    assert.equal(await h.eval("!!document.querySelector('#wb-2 .ne-stale')"), false);
    assert.equal(await h.eval("!!document.getElementById('ne-confirm')"), false);
    assert.match(await h.text("#wb-5 .wb-manual"), /'--workbench'/u);
    // Ticking a tutor off and on again keeps it (each box says which way it went).
    await h.click("#ne-tutors-tiles-b");
    assert.deepEqual(await h.eval("neNow().tutors"), ["tiles"]);
    await h.click("#ne-tutors-tiles-b");
    assert.deepEqual(await h.eval("neNow().tutors"), ["tiles", "tiles-b"]);
    // The quick test carried over keeps its choices as a full evaluation of its own.
    await h.click('.ne-mode[data-mode="quick"]');
    await h.click("#ne-tutor-tiles-b");
    await h.click("#ne-sum .ne-link");
    assert.deepEqual(await h.eval("[st.ne.mode, neNow().tutors, neNow().languages, neNow().repeats, neNow().cardScope, neNow().cardId, neNow().batchId, neNow().out]"),
      ["full", ["tiles-b"], ["en"], 1, "one", "synthetic-tiles", "synthetic-workbench", "runs/workbench-sample/out"]);
  });
});

test("without the helper the changed config is saved under the name the helper gives it, and the command names it", async () => {
  await withPage({ lang: "zh" }, async h => {
    await h.sample();
    await h.eval("setView('new'); true");
    await h.until("!!neBuild(neNow()) && typeof neBuild(neNow()).sha === 'string'", "the config's fingerprint");
    const b = await h.eval("(() => { const b = neBuild(neNow()); return { path: b.path, name: b.name, sha: b.sha, text: b.text, batch: b.edited.config.batchId }; })()");
    assert.equal(b.sha, sha256(b.text));
    // workbench-server.mjs: runs/workbench/configs/<batch id>-<first ten hex of the SHA-256 of the text>.json
    assert.equal(b.path, "runs/workbench/configs/" + b.batch + "-" + b.sha.slice(7, 17) + ".json");
    assert.ok((await h.text("#ne-sum .wb-cmd-v")).includes("'" + b.path + "'"), "the plan command names that file");
    assert.ok((await h.text("#ne-sum")).includes(b.path), "and the page says to save it there");
    assert.equal(await h.eval("document.querySelector('#ne-sum .btn-primary').textContent"), "下载改动后的配置");
    assert.equal(await h.h1(), "新评测");
  });
});

test("the website's copy shows the new evaluation as a synthetic demonstration that plans and runs nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-demo-new-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    await withPage({ url: pathToFileURL(join(dir, "index.html")).href + "#new" }, async h => {
      await h.until("!!st.dataset && st.view === 'new' && !!document.getElementById('ne-1')", "the demo's new evaluation");
      assert.match(await h.text(".ne-where"), /^Synthetic sample: .* makes no plan and runs nothing\.$/u);
      assert.equal(await h.eval("!!document.getElementById('ne-make')"), false, "no plan button");
      assert.match(await h.text("#wb-2"), /The synthetic sample has no plan for this setup, and the website makes none/u);
      await h.click('.ne-mode[data-mode="full"]');
      await h.until("!!document.querySelector('#wb-2 .ne-found')", "the sample's own plan");
      assert.match(await h.text("#wb-2 .ne-found"), /^A plan Core wrote in the synthetic sample/u);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-actions .btn-primary')"), false, "nothing to start");
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no width from 320 to 3840 px scrolls sideways in either way in, and the summary stands beside the form on wide pages", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.eval("setView('new'); true");
      const found = [];
      for (const mode of ["quick", "full"]) {
        await h.click(`.ne-mode[data-mode="${mode}"]`);
        for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1536, 864], [1366, 768], [1280, 720], [1024, 768], [960, 1080], [720, 900], [390, 844], [320, 640]]) {
          await h.page.viewport(width, height);
          await sleep(200);
          const r = await h.eval(`(() => { const f = document.querySelector(".ne-form").getBoundingClientRect(), s = document.getElementById("ne-sum").getBoundingClientRect();
            return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, beside: s.left >= f.right, sticky: getComputedStyle(document.getElementById("ne-sum")).position }; })()`);
          if (r.over > 0) found.push(`${lang} ${mode} ${width}px: ${r.over}px sideways`);
          // Beside the form (and held under the bar) once the plate is wide: 1366 px and up with the full rail.
          if (width >= 1366 && (!r.beside || r.sticky !== "sticky")) found.push(`${lang} ${mode} ${width}px: summary not beside the form`);
          if (width <= 1024 && r.beside) found.push(`${lang} ${mode} ${width}px: summary squeezed beside the form`);
        }
        await h.page.viewport(1440, 900);
        await sleep(150);
      }
      assert.deepEqual(found, []);
    });
  }
});

test("no hover repeats what is visible, and every word the view uses exists in both languages", async () => {
  const words = readFileSync(join(here, "app/01-words.js"), "utf8");
  const src = readFileSync(join(here, "app/18-new-eval.js"), "utf8") + readFileSync(join(here, "app/11-workbench.js"), "utf8");
  // Every literal key the view asks for (keys built from a value, like neMode_ + mode, are listed with their values).
  const keys = new Set([...src.matchAll(/\bt\("([A-Za-z]\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  for (const k of ["neMode_quick", "neMode_full", "neModeLine_quick", "neModeLine_full", "neKind_quick", "neKind_full", "nePlanFrom_quick", "nePlanFrom_full", "neAuthNone", "neAuthNoneFile",
    "neAdjust", "neAdvanced", "neOutQuickTip", "neOutTip", "neEligQuickShort", "neEligFullShort", "neLockCore", "neLockFromPlans", "neFoundSample", "neFoundFile", "neFixedQuick",
    "neCompat_plan_required", "neQual_unassessed", "neNoConfirmDemo", "neNoConfirmFile",
    ...["file", "used", "unverified", "cannot", "resume_other", "resume_identity", "resume_ledger", "resume_stop", "resume_state", "resume_done", "unheld", "differs", "changed",
      "replaced"].flatMap(g => ["wbGate_" + g, "wbGateShort_" + g]),
    // The resume card's reasons, built from what broke (Codex's resume handover).
    ...["phase", "reason", "exit", "marker"].map(k => "wbResumeStop_" + k), ...["unknown", "unchecked", "budget"].map(k => "wbResumeState_" + k),
    ...["absent", "unavailable", "no_batch", "lost", "fewer"].map(k => "wbResumeLedger_" + k),
    ...["target", "mode", "kind", "config", "commit", "cards", "languages", "repeats", "tutors", "student", "judges", "alternates", "panels", "jobs", "runs", "options"].map(k => "wbResumeId_" + k),
    ...["plan_unknown", "plan_changed", "run_busy", "run_not_offline", "plan_unverified", "plan_path", "guard_missing", "run_out", "form_changed", "stop_stays", "stop_gone", "form_unstopped", "helper_unreachable",
      "materials_missing", "config_invalid", "config_exists", "workbench_plan_unverified"].map(c => "wbErr_" + c),
    // The executions' attribution words, built from its state (N9-B).
    ...["verified", "running", "unknown", "snapshot", "snapshotUnknown", "none"].flatMap(k => ["wbExecCell_" + k, "wbExecTip_" + k, "wbExecAttr_" + k]), "wbExecAttr_verified0", "wbExecAttr_snapshot0",
    ...["gone", "away", "helper", "stale"].map(x => "wbExecWhy_" + x),
    "wbExecThisSub_none", "wbExecThisSub_unknown", "wbExecNoList_none", "wbExecNoList_unknown",
    ...["purpose", "scope", "panel", "budget", "materials", "run"].map(g => "neGroup_" + g), ...["match", "differs", "original", "pending", "none"].map(c => "neSha_" + c),
    ...["batchId", "languages", "repeats", "budgetUsd", "reserveUsd", "hardCapUsd", "tutors", "purpose"].map(f => "neField_" + f)]) keys.add(k);
  const T = new Function(words.replace(/^"use strict";/mu, "") + "\nreturn T;")();
  for (const lang of ["zh", "en"]) assert.deepEqual([...keys].filter(k => !(k in T[lang])), [], lang + ": every word");
  for (const lang of ["zh", "en"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.eval("setView('new'); true");
      const bad = [];
      for (const mode of ["quick", "full"]) {
        await h.click(`.ne-mode[data-mode="${mode}"]`);
        if (mode === "full") for (const k of ["size", "money", "issues", "versions"]) await h.click("#ne-rev-" + k);
        bad.push(...await h.eval(`(() => {
          const sq = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase(), out = [];
          for (const n of document.querySelectorAll("#new-eval [data-tip]")) if (n.getClientRects().length && sq(n.textContent).includes(sq(n.getAttribute("data-tip")))) out.push(n.getAttribute("data-tip"));
          const h1 = sq(document.getElementById("view-title").textContent);
          for (const x of document.querySelectorAll("#new-eval h2, #new-eval h3")) if (sq(x.textContent) === h1) out.push("heading " + h1);
          return out; })()`));
      }
      assert.deepEqual(bad, [], lang);
    });
  }
});

// ---------- with the helper (OBS-002 B4-A + B4-C, over Codex's B4-B helper) ----------
// The page served by the helper over this checkout: Core reads the materials, plans, and runs offline replays under the
// network guard. Everything written goes under runs/ (ignored by Git) in a folder of the test's own, removed afterwards;
// configs the helper saves are removed by name. No model is called: replays only, and no request leaves the page.
const built = () => existsSync(join(repo, "dist/src/premium/materials.js"));
async function withHelper(t, tag, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const { createWorkbench } = await import("./workbench-server.mjs");
  const rel = "runs/new-eval-browser-" + tag + "-" + process.pid;
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  const saved = new Set();
  // A test may close the helper itself, as a person closes its window in the middle of a run.
  let shut = null;
  const close = () => (shut ||= wb.close());
  try {
    await run({ url, origin: url.replace(/\/$/u, ""), rel, saved, close });
  } finally {
    await close();
    rmSync(join(repo, rel), { recursive: true, force: true });
    const dir = join(repo, "runs/workbench/configs");
    for (const p of saved) if (p && p.startsWith("runs/workbench/configs/")) rmSync(join(repo, p), { force: true });
    if (existsSync(dir) && !readdirSync(dir).length) rmSync(dir, { recursive: true, force: true });
    if (existsSync(join(repo, "runs/workbench")) && !readdirSync(join(repo, "runs/workbench")).length) rmSync(join(repo, "runs/workbench"), { recursive: true, force: true });
  }
}
// Every call the page makes to the helper, with its body, in order; and, for a test fixture only, one answer replaced
// (stub: { "POST /api/run": { status, body } }), so the page's words for an answer the real helper gives only when
// something breaks can be read. The replaced answers are said where they are used; no Core result is made up.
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
const ready = "!!(st.wb && st.wb.suggest && st.wb.helper.hello) && !!st.ne && !!neNow().seeded && !!neNow().cardId && !!neNow().tape";
const entryOf = expr => `(() => { const e = ${expr}; return e ? { v: e.coreVerified, canRun: e.canRun, id: !!e.planId, issued: !!e.planId && st.wb.issued === e.planId, gate: wbGate(e),
  confirmed: wbConfirmed(e), used: !!e.used, status: e.plan.status, jobs: e.plan.counts.jobs, complete: e.plan.counts.complete, batch: e.plan.batchId } : null; })()`;
// A copy of the repository's synthetic example under the test's own folder, for materials the test may change.
function copyExample(rel) {
  cpSync(join(repo, "examples/premium"), join(repo, rel), { recursive: true });
  return { config: rel + "/config.json", cards: rel + "/cards", tape: rel + "/tape.json", out: rel + "/out" };
}
// The files of a folder under the checkout, as the folder picker hands them to the page (paths start with its name).
function folderFiles(rel) {
  const files = [];
  const walk = (dir, at) => { for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); if (f.isDirectory()) walk(p, at + f.name + "/"); else if (!f.name.startsWith(".")) files.push({ path: at + f.name, text: readFileSync(p, "utf8") }); } };
  walk(join(repo, rel), rel.split("/").pop() + "/");
  return files;
}
const loadFolder = (h, files) => h.call(async list => { const fs = list.map(x => { const f = new File([x.text], x.path.split("/").pop()); f.fullPath = x.path; return f; }); await loadFiles(fs, list[0].path.split("/")[0]); return true; }, files);
// A path typed by hand: "another path…" chosen, the path typed and left.
async function typePath(h, id, value) {
  await h.pick("#" + id, "\u0000other");
  await h.until(i => !!document.getElementById(i), "the field for " + id, 80, [id + "-path"]);
  await h.pick("#" + id + "-path", value);
}

test("with the helper: Core's materials, a quick test planned, confirmed and started once, its end, and its batch dossier", { timeout: 300000 }, async t => {
  await withHelper(t, "a", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until(ready, "the helper's materials", 200);
      // Only what Core reads as a valid premium config is offered; other files named config are counted, not listed.
      const options = await h.eval("[...document.querySelectorAll('#ne-config option')].map(o => o.value).filter(v => v && v !== '\\u0000other')");
      assert.ok(options.includes("examples/premium/config.json"));
      assert.ok(!options.some(o => /tsconfig/u.test(o)), "tsconfig.json is not offered");
      assert.ok(await h.eval("[...st.ne.mats.configs.values()].some(m => m.state === 'bad')"), "Core said which files are not configs");
      assert.match(await h.text("#ne-k-config + .ne-v .ne-note"), /valid for Core · [0-9a-f]{8}$/u);
      assert.ok(!/tsconfig/u.test(await h.text(".ne-form")), "a compiler's config is not worth a line");
      // Each card as Core lists it: id, version, the start of its content hash, the whole hash on hover.
      const { cardInventory } = await import(pathToFileURL(join(repo, "dist/src/premium/materials.js")).href);
      const [card] = cardInventory(join(repo, "examples/premium/cards"));
      assert.match(await h.text("#ne-k-cards + .ne-v"), /Core checked 1 · rules 1\.0\.0/u);
      assert.equal(await h.text("#ne-k-card + .ne-v .ne-c-sub"), "v" + card.version + " · " + card.contentHash.replace(/^sha256:/u, "").slice(0, 8));
      assert.equal(await h.eval("document.querySelector('#ne-k-card + .ne-v .ne-c-sub').dataset.tip"), card.contentHash);
      // A valid structure is not fit, eligibility or permission.
      assert.match(await h.text("#ne-sum .ne-facts"), /structure valid · fit decided by the plan · eligibility unassessed/u);
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", rel);
      saved.add(await h.eval("neBuild(neNow()).path"));
      await h.click("#ne-make");
      await h.until("!!neNow().plan", "Core's plan", 200);
      const e = await h.eval(entryOf("neNow().plan"));
      assert.deepEqual([e.v, e.canRun, e.id, e.issued, e.gate, e.jobs], [true, true, true, true, null, 1]);
      assert.match(await h.text("#wb-2 .wb-essentials"), /Run here ?one offline replay, once confirmed/u);
      assert.match(await h.text("#wb-4"), /matches this setup/u);
      // Planned is not confirmed: nothing to start, and the reason said.
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false);
      assert.match(await h.text("#wb-5 .wb-hold"), /Confirm the plan on Plate IV first/u);
      await h.eval(SPY);
      await h.click("#ne-confirm");
      assert.match(await h.text("#wb-5 .wb-start"), /^Start offline run$/u);
      // Two presses in one go start it once: the plan is used up on the page before the request leaves.
      await h.call(() => { const b = document.querySelector("#wb-5 .wb-start"); b.click(); b.click(); return true; });
      await h.until("st.wb.run && st.wb.run.state === 'exited' && st.wb.live && st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run's end", 300);
      const runs = await calls(h, "POST /api/run");
      assert.equal(runs.length, 1, "one start");
      const sent = await h.eval("neNow().plan.form");
      assert.deepEqual(runs[0][1], { planId: runs[0][1].planId, target: sent.target, options: sent.options }, "the start names the plan, the target and the options of the form");
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal]"), [0, 1, 1]);
      assert.match(await h.text("#wb-5 .wb-run-said"), /^The run ended normally \(exit code 0\) and Core reports the batch complete\. .*not that the evaluation passed/u);
      // Used: said, with the way to plan again; never a second start of the same plan.
      assert.equal((await h.eval(entryOf("neNow().plan"))).gate, "used");
      assert.match(await h.text("#wb-5 .wb-hold"), /started once/u);
      assert.match(await h.text("#wb-4 .ne-confirm-row"), /^started once already$/u);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false);
      // One list of plans: the quick test's plan is the workbench's too, under the same rule.
      await h.eval("setView('workbench'); true");
      assert.ok((await h.eval("st.wb.plans.map(p => p.path).join('|')")).includes("Quick test · 1"));
      assert.match(await h.text("#wb-2 .wb-essentials"), /Run here ?started once already/u);
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-start') || !!document.querySelector('#wb-4 .wb-confirm')"), false);
      await h.eval("setView('new'); true");
      await sleep(200);
      // The batch's dossier: its output folder is read (as the folder picker would hand it); nothing opens by itself, and
      // the dossier of the batch is opened by hand (final attribution check: it is the batch's, not proof of this run).
      const batch = e.batch;
      assert.deepEqual([await h.text("#wb-5 .wb-dossier"), await h.text("#wb-5 .wb-dossier-where")], ["Open the results folder", "In the window that opens, pick " + rel]);
      await h.call(() => { document.querySelector("#wb-5 .wb-dossier").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      // N9-B: the folder check also carries the execution id from the helper's receipt (N9-A), so the proof after loading
      // looks for that execution's progress, never for the newest one.
      const inv = await h.eval("st.wb.run.invocationId");
      assert.match(inv, /^[0-9a-f-]{36}$/u);
      assert.deepEqual(await h.eval("st.wb.afterLoad"), { id: "premium/" + batch, out: rel, batchId: batch, inv });
      const name = rel.split("/").pop(), files = folderFiles(rel);
      assert.ok(files.some(f => /^[^/]+\/records\//u.test(f.path)) && files.some(f => f.path === name + "/batches/" + batch + ".json"));
      await loadFolder(h, files);
      await h.until("!!document.querySelector('#wb-5 button.wb-batch-dossier')", "the way to the batch dossier");
      assert.equal(await h.eval("st.view"), "new", "nothing opens by itself");
      await h.click("#wb-5 button.wb-batch-dossier");
      await h.until(id => st.view === "dossier" && !!st.dossier && st.dossier.id === id, "the batch's dossier", 100, ["premium/" + batch]);
      assert.deepEqual(await h.call(id => { const e = catEntry(id); return [e.has.records, e.has.batchFile, e.has.progress, e.scale.n]; }, "premium/" + batch), [true, true, true, 1]);
    });
  });
});

test("with the helper: an edit, going back, a switch of way in, a newer plan and a late answer each leave nothing to start", { timeout: 300000 }, async t => {
  await withHelper(t, "b", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until(ready, "the helper's materials", 200);
      // The workbench's form gets its own output folder first (an edit, before any plan).
      await h.eval("setView('workbench'); true");
      await h.until("!!document.getElementById('wb-f-out')", "the workbench's form");
      await h.pick("#wb-f-out", rel + "/wb");
      await h.eval("setView('new'); true");
      await h.until("!!document.querySelector('.ne-adv > summary')", "the new evaluation");
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", rel);
      const plan = async () => { saved.add(await h.eval("neBuild(neNow()).path")); const n = await h.eval("st.wb.plans.length"); await h.click("#ne-make"); await h.until(k => st.wb.plans.length > k && !st.wb.busy, "Core's plan", 200, [n]); };
      await plan();
      await h.click("#ne-confirm");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), true);
      // Any edit withdraws the confirmation at once; the plan stays readable as the earlier setup's.
      await h.fill("#ne-repeats", "2");
      let e = await h.eval(entryOf("neNow().plan"));
      assert.deepEqual([e.confirmed, e.gate], [false, "changed"]);
      assert.ok(await h.eval("!!document.querySelector('#wb-2 .ne-stale')"));
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false);
      // Going back to the same values is still a change: the plan is not this form's again.
      await h.fill("#ne-repeats", "1");
      assert.equal((await h.eval(entryOf("neNow().plan"))).gate, "changed");
      assert.ok(await h.eval("!!document.querySelector('#wb-2 .ne-stale')"));
      // Planned again: current, confirmable. A switch to the full evaluation and back withdraws it too.
      await h.press("#wb-2 .ne-stale", /^Plan the setup now$/u);
      await h.until("!st.wb.busy && !!neNow().plan && wbGate(neNow().plan) === null", "the plan again", 200);
      await h.click("#ne-confirm");
      await h.click('.ne-mode[data-mode="full"]');
      await h.click('.ne-mode[data-mode="quick"]');
      e = await h.eval(entryOf("neNow().plan"));
      assert.deepEqual([e.confirmed, e.gate], [false, "changed"]);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false);
      // A newer plan, made on the workbench, replaces it: the helper keeps only its newest plan, and so does the page.
      await h.press("#wb-2 .ne-stale", /^Plan the setup now$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan again", 200);
      await h.eval("setView('workbench'); true");
      await h.until("!!document.querySelector('#wb-setup-actions .btn-primary') && !document.querySelector('#wb-setup-actions .btn-primary').disabled", "the workbench's plan button");
      const before = await h.eval("st.wb.plans.length");
      await h.click("#wb-setup-actions .btn-primary");
      await h.until(k => st.wb.plans.length > k && !st.wb.busy, "the workbench's plan", 200, [before]);
      await h.eval("setView('new'); true");
      await sleep(200);
      assert.equal((await h.eval(entryOf("neNow().plan"))).gate, "replaced");
      assert.match(await h.text("#wb-4 .ne-confirm-row"), /^replaced by a newer plan$/u);
      assert.match(await h.text("#wb-5 .wb-hold"), /keeps only its newest plan/u);
      // A late answer: asked, then the form changed before it came back. It is dropped, never shown as this form's.
      await h.eval(SPY);
      await h.call(() => { window.__spy.delay["POST /api/plan"] = 1500; return true; });
      const plans = await h.eval("st.wb.plans.length");
      await h.press("#wb-5 .wb-actions", /^Plan again$/u);
      await h.fill("#ne-repeats", "3");
      await h.until("!st.wb.busy", "the late answer", 200);
      assert.deepEqual(await h.eval("[st.wb.plans.length, st.wb.dropped, st.wb.issued]"), [plans, true, null]);
      assert.match(await h.text("#ne-sum .wb-dropped"), /changed before the plan came back/u);
      // A plan the helper no longer knows (another tab of the page planned meanwhile): the start is refused with 404,
      // said, and the plan used up; nothing runs, nothing is retried.
      await plan();
      await h.click("#ne-confirm");
      const form = await h.eval("neNow().plan.form");
      await h.call(async body => { await wbApi("POST", "/api/plan", body); return true; }, form);
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && !!st.wb.launch", "the refused start");
      assert.deepEqual(await h.eval("[st.wb.launch.error, st.wb.launch.status, neNow().plan.used, st.wb.run.state]"), ["plan_unknown", 404, true, "idle"]);
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The helper no longer knows this plan .* HTTP 404$/u);
      assert.equal((await calls(h, "POST /api/run")).length, 1);
      // A helper that is busy (test fixture: the helper's own 409 answer, replaced in the page) is said as such.
      await plan();
      await h.click("#ne-confirm");
      await h.call(() => { window.__spy.stub["POST /api/run"] = { status: 409, body: { error: "run_busy" } }; return true; });
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && st.wb.launch.error === 'run_busy'", "the busy answer");
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The helper is running another batch; nothing started\./u);
      assert.equal(await h.eval("wbGate(neNow().plan)"), "used");
    });
  });
});

test("with the helper: the workbench keeps the same rule: confirm, start once, stop between jobs, resume only by a new plan and confirmation", { timeout: 300000 }, async t => {
  await withHelper(t, "c", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#workbench", origin }, async h => {
      await h.until("!!(st.wb && st.wb.suggest && st.wb.base) && !!document.querySelector('#wb-setup-actions .btn-primary')", "the workbench's form", 200);
      await h.pick("#wb-f-out", rel);
      await h.fill("#wb-v-batch", "new-eval-browser-c-" + process.pid);
      await h.fill("#wb-v-repeats", "200");
      const plan = async () => { const n = await h.eval("st.wb.plans.length"); await h.click("#wb-setup-actions .btn-primary"); await h.until(k => st.wb.plans.length > k && !st.wb.busy, "Core's plan", 200, [n]); };
      await plan();
      saved.add(await h.eval("st.wb.saved.path"));
      let e = await h.eval(entryOf("st.wb.plans[st.wb.plans.length - 1]"));
      assert.deepEqual([e.v, e.canRun, e.gate, e.jobs], [true, true, null, 400]);
      assert.match(await h.text("#wb-2 .wb-essentials"), /Run here ?one offline replay, once confirmed/u);
      // Planned, not confirmed: the confirmation is asked here, then the start.
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-start')"), false);
      assert.match(await h.text("#wb-4 .wb-confirm"), /^Confirm this plan$/u);
      // An edit of the form after the plan: nothing to confirm, the reason said, going back is still a change.
      await h.fill("#wb-v-repeats", "201");
      assert.match(await h.text("#wb-2 .wb-essentials"), /Run here ?setup changed/u);
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-confirm')"), false);
      await h.fill("#wb-v-repeats", "200");
      assert.equal((await h.eval(entryOf("st.wb.plans[st.wb.plans.length - 1]"))).gate, "changed");
      await h.press("#wb-4 .wb-actions", /^Plan again$/u);
      await h.until("!st.wb.busy && wbGate(st.wb.plans[st.wb.plans.length - 1]) === null", "the plan again", 200);
      await h.eval(SPY);
      await h.click("#wb-4 .wb-confirm");
      assert.match(await h.text("#wb-4 .wb-start"), /^Start offline run$/u);
      await h.call(() => { const b = document.querySelector("#wb-4 .wb-start"); b.click(); b.click(); return true; });
      // Running only says the child started; it is stopped between jobs from the page.
      await h.until("st.wb.run && st.wb.run.state === 'running' && !!document.querySelector('#wb-4 .wb-stop')", "the run", 200);
      await h.until("!!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "a few jobs done", 300);
      await h.click("#wb-4 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
      const done = await h.eval("st.wb.live.state.latest.jobsDone");
      assert.ok(done >= 2 && done < 400, "stopped between jobs at " + done);
      // Resuming is a new plan and a new confirmation, reached in one press since UX-02: Continue the run asks Core for
      // what is left; then one confirmation, then Resume withdraws the stop marker and starts.
      assert.match(await h.text("#wb-4 .wb-hold"), /^Stopped, the stop marker still down: Continue the run asks Core for what is left/u);
      await h.press("#wb-4 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && st.wb.live.stop && wbGate(st.wb.plans[st.wb.plans.length - 1]) === null", "the plan of what is left", 200);
      e = await h.eval(entryOf("st.wb.plans[st.wb.plans.length - 1]"));
      assert.ok(e.complete >= done && e.jobs === 400, "Core counts the positions already done: " + e.complete);
      await h.click("#wb-4 .wb-resume-confirm");
      assert.match(await h.text("#wb-4 .wb-start"), /^Resume$/u);
      await h.click("#wb-4 .wb-start");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the end", 600);
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal]"), [0, 400, 400]);
      assert.equal((await calls(h, "POST /api/run")).length, 2, "one start, one resume");
    });
  });
});

test("with the helper: paths typed by hand, materials or ledger changed after the plan, and missing checkers are said and never retried", { timeout: 300000 }, async t => {
  await withHelper(t, "d", async ({ url, origin, rel, saved }) => {
    const m = copyExample(rel);
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until(ready, "the helper's materials", 200);
      // A path typed by hand is put to Core like the listed ones: a missing file is not a config, a valid one is taken.
      await typePath(h, "ne-config", rel + "/nope.json");
      await h.until(`!!document.querySelector('#ne-k-config + .ne-v .ne-note') && /does not read as a premium config/u.test(document.querySelector('#ne-k-config + .ne-v .ne-note').textContent)`, "Core's no");
      await typePath(h, "ne-config", m.config);
      await h.until(c => neNow().config === c && neNow().seeded === c, "the typed config", 80, [m.config]);
      await typePath(h, "ne-cards", m.cards);
      await h.until(c => neNow().cards === c && neNow().cardId === "synthetic-tiles", "the typed card folder", 80, [m.cards]);
      assert.match(await h.text("#ne-k-cards + .ne-v"), /Core checked 1 · rules 1\.0\.0/u);
      await typePath(h, "ne-tape", m.tape);
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", m.out);
      const plan = async () => { saved.add(await h.eval("neBuild(neNow()).path")); const n = await h.eval("st.wb.plans.length"); await h.click("#ne-make"); await h.until(k => st.wb.plans.length > k && !st.wb.busy, "Core's plan", 200, [n]); };
      await plan();
      assert.equal((await h.eval(entryOf("neNow().plan"))).gate, null);
      assert.deepEqual(await h.eval("neNow().plan.form.options.filter(([k]) => ['cards', 'tape', 'out'].includes(k))"), [["cards", m.cards], ["tape", m.tape], ["out", m.out]]);
      await h.eval(SPY);
      // This plan's run has ended, and the page has drawn it: until the helper answers a second start the page still holds
      // the first run, which was refused too, and a run's end is drawn only after its progress has been read.
      const REFUSED = "st.wb.run && st.wb.run.state === 'exited' && st.wb.run.planId === neNow().plan.planId && !/^The run has started/u.test(document.querySelector('#wb-5 .wb-run-line').textContent)";
      // The tape changes after the plan: the helper starts the child, Core refuses to run, nothing is written.
      await h.click("#ne-confirm");
      writeFileSync(join(repo, m.tape), readFileSync(join(repo, m.tape), "utf8") + " ");
      await h.click("#wb-5 .wb-start");
      await h.until(REFUSED, "Core's refusal, as the page shows it", 200);
      assert.equal(await h.eval("st.wb.run.exitCode"), 1);
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The materials or the ledger changed after the plan: Core refused to run and wrote no job\./u);
      assert.equal(existsSync(join(repo, m.out, "progress")), false);
      // The ledger changes after the plan: the same.
      await plan();
      await h.click("#ne-confirm");
      const { Store } = await import(pathToFileURL(join(repo, "dist/src/premium/store.js")).href);
      const store = new Store(join(repo, m.out));
      try { store.bind("other", "new"); } finally { store.close(); }
      await h.click("#wb-5 .wb-start");
      await h.until(REFUSED, "Core's refusal, as the page shows it", 200);
      await h.until("st.wb.run.exitCode === 1", "the exit code");
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The materials or the ledger changed after the plan/u);
      // Never retried: two refused starts, two requests, after a wait.
      await sleep(2000);
      assert.equal((await calls(h, "POST /api/run")).length, 2);
      assert.equal(existsSync(join(repo, m.out, "progress")), false);
      // Missing checkers (test fixture: the helper's own 409 answers and a plan answer without Core's verification,
      // replaced in the page, since breaking this checkout's build is not this test's to do).
      await h.call(() => { window.__spy.stub["POST /api/materials"] = { status: 409, body: { error: "materials_missing" } }; st.ne.mats = { configs: new Map(), cards: new Map(), error: null }; return true; });
      await h.eval("neRender(); true");
      await h.until("st.ne.mats.error === 'materials_missing'", "the missing materials checker");
      assert.match(await h.text("#ne-k-config + .ne-v .ne-note"), /Core's materials checker is missing/u);
      await h.call(() => { st.ne.mats = { configs: new Map(), cards: new Map(), error: null }; neRender(); return true; });
      await h.until(c => !!neMat("configs", c) && neMat("configs", c).state === "ok" && !!neNow().plan, "Core's materials again", 80, [m.config]);
      await h.call(() => {
        const real = window.fetch;
        window.fetch = async (u, o) => {
          const r = await real(u, o);
          if (String(u) !== "/api/plan") return r;
          window.fetch = real;
          const v = await r.json();
          return new Response(JSON.stringify({ ...v, coreVerified: null, planId: null, canRun: false }), { status: 200, headers: { "content-type": "application/json" } });
        };
        return true;
      });
      await plan();
      assert.equal((await h.eval(entryOf("neNow().plan"))).gate, "unverified");
      assert.match(await h.text("#ne-sum .wb-err"), /Core's plan checker is missing: the plan is a preview/u);
      assert.match(await h.text("#wb-4 .ne-confirm-row"), /^not verified by Core$/u);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false);
    });
  });
});

// ---------- GPT's integration review of B4-C (R01–R04 and two checks): counter-examples ----------
// Each fails on the integration head before the fix (70fee57) on the behaviour it names, and passes after it.
// Synthetic material only; offline replay under the network guard.
const quickReady = async (h, out) => {
  await h.until(ready, "the helper's materials", 200);
  await h.click(".ne-adv > summary");
  await h.fill("#ne-adv-out", out);
};
const nePlan = async (h, saved) => {
  saved.add(await h.eval("neBuild(neNow()).path"));
  const n = await h.eval("st.wb.plans.length");
  await h.click("#ne-make");
  await h.until(k => st.wb.plans.length > k && !st.wb.busy, "Core's plan", 200, [n]);
  // A quick test given a new batch on the way (R04) writes its config under the new name.
  saved.add(await h.eval("neNow().saved && neNow().saved.path"));
};
const wbPlanNow = async h => {
  const n = await h.eval("st.wb.plans.length");
  await h.click("#wb-setup-actions .btn-primary");
  await h.until(k => st.wb.plans.length > k && !st.wb.busy, "the workbench's plan", 200, [n]);
};
const wbReady = h => h.until("!!(st.wb && st.wb.suggest && st.wb.base) && !!document.querySelector('#wb-setup-actions .btn-primary')", "the workbench's form", 200);
// A copy of the example config under the test's folder with a batch id of its own.
function configCopy(rel, tag) {
  const dir = join(repo, rel, tag);
  cpSync(join(repo, "examples/premium"), dir, { recursive: true });
  const c = JSON.parse(readFileSync(join(dir, "config.json"), "utf8"));
  c.batchId = "r01-" + tag + "-" + process.pid;
  writeFileSync(join(dir, "config.json"), JSON.stringify(c, null, 2) + "\n");
  return { path: rel + "/" + tag + "/config.json", batchId: c.batchId };
}
// A quick test of one job planned, confirmed and run to its end in out, under a batch id typed by hand.
async function quickRun(h, saved, out, batch) {
  await h.fill("#ne-adv-out", out);
  if (batch) await h.fill("#ne-adv-batchId", batch);
  await nePlan(h, saved);
  await h.click("#ne-confirm");
  await h.click("#wb-5 .wb-start");
  await h.until(o => st.wb.run && st.wb.run.out === o && st.wb.run.state === "exited" && st.wb.live.state && st.wb.live.state.phase === "complete"
    && ![...document.querySelectorAll(".wb-stop, .wb-attr-running")].some(n => n.getClientRects().length), "the run's end in " + out, 300, [out]);
}

test("with the helper (R01): a config read that comes back last never replaces the config chosen after it, nor its changes, its saved copy or its plan", { timeout: 300000 }, async t => {
  await withHelper(t, "r01a", async ({ url, origin, rel, saved }) => {
    const A = configCopy(rel, "a"), B = configCopy(rel, "b");
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-out", rel + "/out");
      await h.eval(SPY);
      // A is chosen and read slowly; B is chosen, read first and changed; A's answer then comes last.
      await h.call(() => { window.__spy.delay["POST /api/read-config"] = 1500; return true; });
      await h.pick("#wb-f-config", A.path);
      await h.pick("#wb-f-config", B.path);
      await h.until(b => !!st.wb.base && st.wb.base.config.batchId === b, "B read", 80, [B.batchId]);
      await h.fill("#wb-v-repeats", "2");
      await sleep(1800);
      assert.equal((await calls(h, "POST /api/read-config")).length, 2);
      assert.deepEqual(await h.eval("[st.wb.setup.config, st.wb.base && st.wb.base.path, st.wb.base && st.wb.base.config.batchId, JSON.stringify(st.wb.edits)]"), [B.path, B.path, B.batchId, '{"repeats":2}']);
      assert.equal(await h.text("#wb-1 .plate-id"), B.batchId);
      // The plan is B's: its batch, its change, its saved copy.
      await wbPlanNow(h);
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
      assert.deepEqual(await h.eval("(() => { const p = st.wb.plans[st.wb.plans.length - 1]; return [p.plan.batchId, p.plan.repeats, st.wb.saved.path.split('/').pop().startsWith(p.plan.batchId + '-')]; })()"), [B.batchId, 2, true]);
    });
  });
});

test("with the helper (R01): while the chosen config is read, nothing is planned from the config before it", { timeout: 300000 }, async t => {
  await withHelper(t, "r01b", async ({ url, origin, rel }) => {
    const A = configCopy(rel, "a");
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-out", rel + "/out");
      // A change to the config open now (the example): it belongs to that config only.
      await h.fill("#wb-v-repeats", "3");
      await h.eval(SPY);
      await h.call(() => { window.__spy.delay["POST /api/read-config"] = 1500; return true; });
      await h.pick("#wb-f-config", A.path);
      // Neither the button nor a direct call plans while A is read.
      assert.equal(await h.eval("document.querySelector('#wb-setup-actions .btn-primary').disabled"), true, "no plan button while a config is read");
      await h.call(() => { wbBusy("plan", wbMakePlan); return true; });
      await sleep(2000);
      assert.equal((await calls(h, "POST /api/plan")).length + (await calls(h, "POST /api/write-config")).length, 0, "nothing planned from the config before");
      // Once A is read, the form is A's, without the example's change.
      assert.deepEqual(await h.eval("[st.wb.base && st.wb.base.config.batchId, JSON.stringify(st.wb.edits)]"), [A.batchId, "{}"]);
    });
  });
});

test("with the helper (R01): a key typed into a field of the workbench withdraws the confirmation before the field is left", { timeout: 300000 }, async t => {
  await withHelper(t, "r01c", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-out", rel + "/out");
      await h.fill("#wb-v-batch", "r01c-" + process.pid);
      await wbPlanNow(h);
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
      await h.click("#wb-4 .wb-confirm");
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-start')"), true);
      // The folder is a word of the sentence: a press on it opens its field, with the caret in it.
      await h.click('#wb-say [data-path="out"]');
      assert.equal(await h.eval("document.activeElement && document.activeElement.id"), "wb-f-out", "the word opens its field");
      await h.fill("#wb-f-out", rel + "/out2");
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-start')"), false, "no start after a key typed");
      assert.match(await h.text("#wb-2 .wb-essentials"), /Run here ?setup changed/u);
      assert.equal(await h.eval("document.activeElement && document.activeElement.id"), "wb-f-out", "the field keeps the caret");
    });
  });
});

test("with the helper (R02): the address switches the way in under the buttons' rule, and only a real switch withdraws a confirmation", { timeout: 300000 }, async t => {
  await withHelper(t, "r02", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel);
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      const gen = () => h.eval("st.wb.formGen");
      const quick = () => h.eval("[!!st.ne.quick.plan.confirm, wbGate(st.ne.quick.plan)]");
      // The address written again, and the same way in named again (another view, then back): nothing withdrawn.
      let g = await gen();
      await h.eval("document.body.click(); true");
      await sleep(100);
      await h.eval("location.hash = '#workbench'; true");
      await h.until("st.view === 'workbench'", "the workbench");
      await h.eval("location.hash = '#new'; true");
      await h.until("st.view === 'new' && !!document.getElementById('wb-5')", "the new evaluation");
      assert.equal(await gen(), g, "no withdrawal without a switch");
      assert.deepEqual(await quick(), [true, null]);
      // Typed into the address bar: the full evaluation, and the quick test's confirmation is gone, once.
      await h.eval("location.hash = '#new?mode=full'; true");
      await h.until("st.ne.mode === 'full'", "the full evaluation");
      assert.deepEqual(await quick(), [false, "changed"], "the address switch withdrew the confirmation");
      assert.equal(await gen(), g + 1);
      // Back and forward are switches too, each once; the quick test's plan is not confirmable after the round trip.
      g = await gen();
      await h.eval("history.back(); true");
      await h.until("st.ne.mode === 'quick' && location.hash === '#new'", "back to the quick test");
      assert.equal(await gen(), g + 1);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false);
      await h.eval("history.forward(); true");
      await h.until("st.ne.mode === 'full'", "forward to the full evaluation");
      assert.equal(await gen(), g + 2);
      // The buttons: the same rule; the way in on screen pressed again changes nothing.
      await h.click('.ne-mode[data-mode="quick"]');
      assert.equal(await gen(), g + 3);
      await h.click('.ne-mode[data-mode="quick"]');
      assert.equal(await gen(), g + 3);
    });
    // A link straight to the full evaluation opens it.
    await withPage({ url: url + "#new?mode=full", origin }, async h => {
      await h.until("!!st.ne && st.ne.mode === 'full' && !!document.querySelector('.ne-mode[data-mode=\"full\"][aria-pressed=\"true\"]')", "the link's full evaluation", 200);
    });
  });
});

test("with the helper (R03): a run in one folder is not the run, the progress or the stop of a plan of the same batch id in another folder", { timeout: 300000 }, async t => {
  await withHelper(t, "r03a", async ({ url, origin, rel, saved }) => {
    const batch = "r03a-" + process.pid, one = rel + "/one", two = rel + "/two";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, one);
      await h.fill("#ne-adv-batchId", batch);
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run && st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "folder one running", 300);
      // The same batch id into folder two, planned while folder one runs.
      await h.fill("#ne-adv-out", two);
      await nePlan(h, saved);
      assert.equal(await h.eval("neNow().plan.form.options.find(([k]) => k === 'out')[1]"), two);
      assert.equal(await h.eval("st.wb.run.state"), "running");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-stop')"), false, "no stop for a run of another folder");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-run-line')"), false, "no run line of another folder");
      // Folder one's run is stopped from its own plan, and the marker goes into folder one.
      await h.eval("setView('workbench'); true");
      const i = await h.call(o => st.wb.plans.findIndex(p => p.form && p.form.options.some(([k, v]) => k === "out" && v === o)), one);
      await h.until("!!document.getElementById('wb-plan-pick')", "the choice of plan");
      await h.pick("#wb-plan-pick", String(i));
      await h.until("!!document.querySelector('#wb-4 .wb-stop')", "folder one's stop");
      // The first progress changes how tall what stands above the controls is (the bed of the plan gives way to the nursery
      // below them). Drawn once as before it was read, then read again from the start: Stop stays where it is on the
      // screen, under the pointer.
      // The way to the plan's plate, begun when the plan was made, is over first: a person who changes the view presses something, and a press ends it.
      await h.until("!WB_WAY.id || performance.now() >= WB_WAY.until", "the page at rest");
      const moved = await h.eval(`(async () => {
        const top = () => document.querySelector("#wb-4 .wb-stop").getBoundingClientRect().top, L = st.wb.live;
        L.reader = WB.progressReader(L.batchId);
        L.next = 0;
        L.state = L.reader.state();
        wbLiveRedraw();
        document.querySelector("#wb-4 .wb-stop").scrollIntoView({ block: "center", behavior: "instant" });
        const before = top(), plate = document.querySelector("#wb-4").offsetTop;
        for (let i = 0; i < 400 && document.querySelector("#wb-4").offsetTop === plate; i += 1) await new Promise(done => setTimeout(done, 20));
        return { by: Math.abs(top() - before), grew: document.querySelector("#wb-4").offsetTop - plate };
      })()`);
      assert.ok(Math.abs(moved.grew) > 20 && moved.by <= 1, "Stop stays under the pointer while what stands above grows by " + moved.grew + " px: moved by " + moved.by);
      await h.click("#wb-4 .wb-stop");
      await h.until("st.wb.run.state === 'exited'", "the stop", 300);
      assert.equal(existsSync(join(repo, one, "stop", batch)), true);
      assert.equal(existsSync(join(repo, two, "stop")), false);
      assert.equal(await h.eval("st.wb.run.result && st.wb.run.result.stopReason"), "operator_stop");
    });
  });
});

test("with the helper (R03): a dossier of the same batch id from another folder is never taken for the run's output, and no folder opens a dossier by itself", { timeout: 300000 }, async t => {
  await withHelper(t, "r03b", async ({ url, origin, rel, saved }) => {
    const batch = "r03b-" + process.pid, one = rel + "/one", two = rel + "/two";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, one);
      await quickRun(h, saved, one, batch);
      // Folder one is open in the page; then the same batch id runs in folder two.
      await loadFolder(h, folderFiles(one));
      await h.eval("setView('new'); true");
      await h.until("!!document.getElementById('ne-adv-out')", "the new evaluation");
      await quickRun(h, saved, two, null);
      assert.equal(await h.eval("st.wb.run.batchId"), batch);
      // A dossier of this batch id is open, but it is folder one's: never offered as this run's, and said not to be from
      // this run's output folder.
      assert.equal(await h.call(id => !!catEntry(id) && catEntry(id).has.records, "premium/" + batch), true);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 button.wb-dossier:not([data-open-folder])')"), false, "no direct dossier of another folder");
      assert.match(await h.text("#wb-5 .wb-load-miss"), /does not hold this run's progress/u);
      assert.deepEqual([await h.text("#wb-5 .wb-dossier"), await h.text("#wb-5 .wb-dossier-where")], ["Open the results folder", "In the window that opens, pick " + two]);
      // Folder one read again by mistake: no dossier opens, and the page says why.
      await h.call(() => { document.querySelector("#wb-5 button.wb-dossier[data-open-folder]").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      await loadFolder(h, folderFiles(one));
      await sleep(300);
      assert.equal(await h.eval("st.view"), "new", "no dossier opened from the wrong folder");
      assert.match(await h.text("#wb-5 .wb-load-miss"), /does not hold this run's progress/u);
      // Folder two: no dossier opens by itself either (final attribution check); the note goes, the batch dossier waits.
      await h.call(() => { document.querySelector("#wb-5 button.wb-dossier[data-open-folder]").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      await loadFolder(h, folderFiles(two));
      await h.until("!document.querySelector('#wb-5 .wb-load-miss') && !!document.querySelector('#wb-5 button.wb-batch-dossier')", "folder two read");
      await sleep(300);
      assert.equal(await h.eval("st.view"), "new", "no dossier opened by itself from the run's own folder");
    });
  });
});

test("with the helper (R04): quick tests set up in the same minute never share a batch", { timeout: 300000 }, async t => {
  await withHelper(t, "r04a", async ({ url, origin, rel }) => {
    const m = copyExample(rel);
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until(ready, "the helper's materials", 200);
      const first = await h.eval("neNow().batchId");
      // Another quick test set up at once (another config, then the first again): each its own batch.
      await typePath(h, "ne-config", m.config);
      await h.until(c => neNow().seeded === c, "the copied config", 80, [m.config]);
      const second = await h.eval("neNow().batchId");
      await h.pick("#ne-config", "examples/premium/config.json");
      await h.until("neNow().seeded === 'examples/premium/config.json'", "the example again");
      const third = await h.eval("neNow().batchId");
      assert.equal(new Set([first, second, third]).size, 3, [first, second, third].join(" "));
      assert.match(third, /-quick-\d{8}-\d{6}-[0-9a-f]{6}$/u);
    });
  });
});

test("with the helper (R04): a quick test run to the end gives the next one a new batch; a stop keeps the batch for the resume", { timeout: 300000 }, async t => {
  await withHelper(t, "r04b", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel + "/out");
      const first = await h.eval("neNow().batchId");
      await quickRun(h, saved, rel + "/out", null);
      await nePlan(h, saved);
      const second = await h.eval("neNow().batchId");
      assert.notEqual(second, first, "a new batch after a quick test that ran to the end");
      assert.equal(await h.eval("neNow().plan.plan.batchId"), second);
      assert.match(await h.text("#wb-2 .ne-renewed"), /new quick test, batch/u);
      // A stop keeps the batch: planned again after the stop, Core continues it.
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      assert.equal(await h.eval("neNow().batchId"), second, "nothing of this batch ran to the end yet");
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await h.click("#wb-5 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
      assert.match(await h.text("#wb-5 .wb-run-line"), /^Offline replay stopped between jobs \(exit code 0 · operator_stop\)/u);
      const done = await h.eval("st.wb.live.state.latest.jobsDone");
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan of what is left", 200);
      assert.equal(await h.eval("neNow().batchId"), second);
      assert.ok((await h.eval("neNow().plan.plan.counts.complete")) >= done);
    });
  });
});

// The full evaluation over a copy of the example, as it stands (Core reads the config file itself), typed paths.
async function fullOverCopy(h, m) {
  await h.until(ready, "the helper's materials", 200);
  await h.click('.ne-mode[data-mode="full"]');
  await typePath(h, "ne-config", m.config);
  await h.until(c => neNow().config === c && neNow().seeded === c, "the typed config", 80, [m.config]);
  await typePath(h, "ne-cards", m.cards);
  await h.until(c => neNow().cards === c && neMat("cards", c) && neMat("cards", c).state === "ok", "the typed card folder", 80, [m.cards]);
  await typePath(h, "ne-tape", m.tape);
  await h.click(".ne-adv > summary");
  await h.fill("#ne-adv-out", m.out);
  assert.equal(await h.eval("neBuild(neNow()).changed.length"), 0, "the config as it stands");
}
const relabel = (m, label) => { const p = join(repo, m.config), c = JSON.parse(readFileSync(p, "utf8")); c.tutors[0].label = label; writeFileSync(p, JSON.stringify(c, null, 2) + "\n"); };

test("with the helper: a config changed on disk after the page read it is caught by Core's fingerprint before any confirmation", { timeout: 300000 }, async t => {
  await withHelper(t, "drift-config", async ({ url, origin, rel, saved }) => {
    const m = copyExample(rel);
    await withPage({ url: url + "#new", origin }, async h => {
      await fullOverCopy(h, m);
      // The config changes on disk after the page read it, before the plan: Core plans the new file.
      relabel(m, "Synthetic tutor, changed on disk");
      await nePlan(h, saved);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false, "nothing to confirm");
      assert.equal(await h.eval("wbGate(neNow().plan)"), "differs");
      assert.match(await h.text("#wb-2 .wb-differs"), /config fingerprint: this page shows [0-9a-f]{12}…, Core planned [0-9a-f]{12}…/u);
      assert.match(await h.text("#wb-4 .ne-rev:nth-child(4)"), /does not match this setup/u);
      // Read again: the page shows what Core read; the plan is then made again and stands.
      await h.click("#wb-2 .wb-reread");
      await h.until("!!document.querySelector('#ne-k-tutors + .ne-v') && /changed on disk/u.test(document.querySelector('#ne-k-tutors + .ne-v').textContent)", "the config read again", 100);
      await h.press("#wb-2 .ne-stale", /^Plan the setup now$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan again", 200);
      assert.match(await h.text("#wb-4 .ne-rev:nth-child(4)"), /matches this setup/u);
    });
  });
});

test("with the helper: a card changed on disk after the page listed it is caught by its content hash before any confirmation", { timeout: 300000 }, async t => {
  await withHelper(t, "drift-card", async ({ url, origin, rel, saved }) => {
    const m = copyExample(rel);
    const { hash } = await import(pathToFileURL(join(repo, "dist/src/premium/cards.js")).href);
    await withPage({ url: url + "#new", origin }, async h => {
      await fullOverCopy(h, m);
      // A card changes on disk (its rules and the lock's content hash, so Core still reads it).
      const dir = join(repo, m.cards), lockPath = join(dir, "cards.lock.json");
      writeFileSync(join(dir, "rules.en.md"), readFileSync(join(dir, "rules.en.md"), "utf8") + "\nChanged on disk.\n");
      const lock = JSON.parse(readFileSync(lockPath, "utf8")), raw = readFileSync(join(dir, "synthetic-tiles/card.json"), "utf8"), card = JSON.parse(raw);
      const text = f => readFileSync(join(dir, f), "utf8");
      const before = lock.cards[0].contentHash;
      lock.cards[0].contentHash = hash(JSON.stringify([raw, text("synthetic-tiles/" + card.studentCard["zh-CN"]), text("synthetic-tiles/" + card.studentCard.en), text("rules.zh-CN.md"), text("rules.en.md")]));
      writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
      await nePlan(h, saved);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm')"), false, "nothing to confirm");
      assert.equal(await h.eval("wbGate(neNow().plan)"), "differs");
      const said = await h.text("#wb-2 .wb-differs");
      assert.ok(said.includes(before.slice(7, 15)) && said.includes(lock.cards[0].contentHash.slice(7, 15)), said);
      // Read again, plan again: it stands.
      await h.click("#wb-2 .wb-reread");
      await h.until(c => neMat("cards", c) && neMat("cards", c).state === "ok", "the cards read again", 100, [m.cards]);
      await h.press("#wb-5 .wb-actions", /^Plan again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan again", 200);
    });
  });
});

test("with the helper: the workbench holds its plan to the config it read in the same way", { timeout: 300000 }, async t => {
  await withHelper(t, "drift-wb", async ({ url, origin, rel }) => {
    const m = copyExample(rel);
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-config", m.config);
      await h.until(c => !!st.wb.base && st.wb.base.path === c, "the config read", 80, [m.config]);
      await h.pick("#wb-f-cards", m.cards);
      await h.pick("#wb-f-tape", m.tape);
      await h.pick("#wb-f-out", m.out);
      relabel(m, "Synthetic tutor, changed again");
      await wbPlanNow(h);
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-confirm')"), false, "nothing to confirm");
      assert.equal(await h.eval("wbGate(st.wb.plans[st.wb.plans.length - 1])"), "differs");
      await h.click("#wb-2 .wb-reread");
      await h.until("!st.wb.loading && !!st.wb.base && st.wb.base.config.tutors[0].label === 'Synthetic tutor, changed again'", "the config read again", 100);
      await wbPlanNow(h);
      assert.equal(await h.eval("wbGate(st.wb.plans[st.wb.plans.length - 1])"), null);
    });
  });
});

test("with the helper: a start whose answer is lost after the child started is told by the helper's run state: started, exited normally, complete, and none of it a pass", { timeout: 300000 }, async t => {
  await withHelper(t, "outcome-a", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel);
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.eval(SPY);
      // Test fixture: the page's fetch throws after the real request, as if the answer were lost on the way back.
      await h.call(() => {
        const real = window.fetch;
        window.fetch = async (u, o) => { if (String(u) === "/api/run" && o && o.method === "POST") { window.fetch = real; await real(u, o); throw new TypeError("Failed to fetch"); } return real(u, o); };
        return true;
      });
      await h.click("#wb-5 .wb-start");
      await h.until("!!st.wb.launch && !!st.wb.launch.error", "the lost answer");
      await h.until("st.wb.run && st.wb.run.planId === neNow().plan.planId && st.wb.run.state === 'exited' && st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run's end", 300);
      assert.match(await h.text("#wb-5 .wb-run-said"), /^The run ended normally \(exit code 0\) and Core reports the batch complete\. .*not that the evaluation passed/u);
      assert.equal(await h.eval("wbGate(neNow().plan)"), "used");
      assert.equal((await calls(h, "POST /api/run")).length, 1);
    });
  });
});

test("with the helper: a start with no answer and no run is said as unknown, a refusal as a refusal, and neither is retried", { timeout: 300000 }, async t => {
  await withHelper(t, "outcome-b", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel);
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.eval(SPY);
      // Test fixture: the page's fetch fails before the request reaches the helper.
      await h.call(() => {
        const real = window.fetch;
        window.fetch = async (u, o) => { if (String(u) === "/api/run" && o && o.method === "POST") { window.fetch = real; throw new TypeError("Failed to fetch"); } return real(u, o); };
        return true;
      });
      await h.click("#wb-5 .wb-start");
      await h.until("!!st.wb.launch && !!st.wb.launch.error && !st.wb.busy", "no answer");
      await sleep(1500);
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The start request got no answer: this page cannot tell whether the helper started this plan/u);
      assert.deepEqual(await h.eval("[wbGate(neNow().plan), st.wb.run.state]"), ["used", "idle"]);
      // A refusal is a refusal (the helper's own 404, from a plan it no longer knows).
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.call(async body => { await wbApi("POST", "/api/plan", body); return true; }, await h.eval("neNow().plan.form"));
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && st.wb.launch.status === 404", "the refusal");
      assert.match(await h.text("#wb-5 .wb-run-line"), /^The helper no longer knows this plan .* HTTP 404$/u);
      await sleep(1000);
      assert.equal((await calls(h, "POST /api/run")).length, 1, "the fixture's start never reached the helper; the refused one was sent once");
    });
  });
});

// ---------- GPT's second integration review: R05–R07 ----------
// Test fixture only: the page's SHA-256 (crypto.subtle.digest) slowed by ms, failing ("fail", as where the browser
// cannot work it out), or as the browser has it ("real"). Core's own fingerprints are never made up.
const digest = (h, how) => h.call(w => {
  const s = crypto.subtle;
  if (!window.__digest) window.__digest = s.digest.bind(s);
  const real = window.__digest;
  const fn = w === "real" ? real : w === "fail" ? () => Promise.reject(new Error("test fixture: no digest"))
    : (a, b) => new Promise(done => setTimeout(done, w)).then(() => real(a, b));
  Object.defineProperty(s, "digest", { value: fn, configurable: true, writable: true });
  return true;
}, how);
const lastPlan = "st.wb.plans[st.wb.plans.length - 1]";

test("with the helper (R05): a plan is asked for the form as it was pressed; an edit while the page works out its fingerprint drops it", { timeout: 300000 }, async t => {
  await withHelper(t, "r05a", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-out", rel + "/out");
      await h.fill("#wb-v-batch", "r05a-" + process.pid);
      await h.fill("#wb-v-repeats", "2");
      await h.eval(SPY);
      await digest(h, 1500);
      const n = await h.eval("st.wb.plans.length");
      await h.click("#wb-setup-actions .btn-primary");
      // While the edited config's fingerprint is worked out, the form changes.
      await h.fill("#wb-v-repeats", "3");
      await sleep(2200);
      await h.until("!st.wb.busy", "the press handled", 100);
      assert.equal(await h.eval("st.wb.plans.length"), n, "no plan of the form as it was before the edit");
      assert.equal((await calls(h, "POST /api/write-config")).length + (await calls(h, "POST /api/plan")).length, 0, "nothing sent for the form before the edit");
      assert.equal(await h.eval("st.wb.dropped"), true, "the page says the press was dropped");
      // Pressed again: the form as it stands now.
      await digest(h, "real");
      await wbPlanNow(h);
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
      assert.deepEqual(await h.eval("[" + lastPlan + ".plan.repeats, wbGate(" + lastPlan + ")]"), [3, null]);
    });
  });
});

test("with the helper (R05): a plan whose config fingerprint the page could not work out is never confirmed, in either way in", { timeout: 300000 }, async t => {
  await withHelper(t, "r05b", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#workbench", origin }, async h => {
      await wbReady(h);
      await h.pick("#wb-f-out", rel + "/w");
      await h.fill("#wb-v-batch", "r05b-" + process.pid);
      await digest(h, "fail");
      await wbPlanNow(h);
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
      assert.equal(await h.eval("!!document.querySelector('#wb-4 .wb-confirm')"), false, "no confirmation without the fingerprint (workbench)");
      assert.equal(await h.eval("wbGate(" + lastPlan + ")"), "unheld");
    });
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel + "/n");
      await digest(h, "fail");
      await h.fill("#ne-repeats", "2");
      await nePlan(h, saved);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false, "no confirmation without the fingerprint (new evaluation)");
      assert.equal(await h.eval("wbGate(neNow().plan)"), "unheld");
      assert.match(await h.text("#wb-2 .wb-unheld"), /fingerprint/u);
    });
  });
});

test("with the helper (R05): a plan pressed while the fingerprint is still being worked out waits for it, and is then held to it", { timeout: 300000 }, async t => {
  await withHelper(t, "r05c", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel);
      await nePlan(h, saved);
      await h.eval(SPY);
      await digest(h, 1500);
      // An edit makes the plan an earlier setup's; its "plan now" is pressed at once, while the edited config's
      // fingerprint is still being worked out (the form's own plan button waits for it; this one did not).
      await h.fill("#ne-repeats", "2");
      const n = await h.eval("st.wb.plans.length");
      await h.press("#wb-2 .ne-stale", /^Plan the setup now$/u);
      await sleep(300);
      assert.equal((await calls(h, "POST /api/plan")).length, 0, "nothing planned before the fingerprint is known");
      assert.equal(await h.eval("!!document.getElementById('ne-confirm')"), false);
      await h.until(k => st.wb.plans.length > k && !st.wb.busy, "Core's plan", 200, [n]);
      saved.add(await h.eval("neNow().saved && neNow().saved.path"));
      assert.deepEqual(await h.eval("(() => { const e = neNow().plan; return [typeof e.expect.configSha, e.expect.configSha === e.plan.configSha256, e.plan.repeats, wbGate(e)]; })()"), ["string", true, 2, null]);
      await h.click("#ne-confirm");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), true);
    });
  });
});

test("with the helper (R06): a batch read from more than one folder is said to be mixed, and no folder opens a run's dossier by itself", { timeout: 300000 }, async t => {
  await withHelper(t, "r06", async ({ url, origin, rel, saved }) => {
    const batch = "r06-" + process.pid, one = rel + "/one", two = rel + "/two";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, one);
      await quickRun(h, saved, one, batch);
      await quickRun(h, saved, two, null);
      assert.deepEqual(await h.eval("[st.wb.run.batchId, st.wb.run.out]"), [batch, two]);
      // The folder holding both outputs is read: two's progress proves the run, but the batch's records come from two folders.
      await h.call(() => { document.querySelector("#wb-5 button.wb-dossier[data-open-folder]").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      await loadFolder(h, folderFiles(rel));
      await sleep(300);
      assert.equal(await h.eval("st.view"), "new", "no dossier opened from mixed folders");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 button.wb-dossier:not([data-open-folder])')"), false, "no direct dossier from mixed folders");
      assert.match(await h.text("#wb-5 .wb-load-miss"), /more than one folder/u);
      // Its own folder alone: the note goes, and still nothing opens by itself (final attribution check).
      await h.call(() => { document.querySelector("#wb-5 button.wb-dossier[data-open-folder]").dispatchEvent(new MouseEvent("click", { bubbles: false })); return true; });
      await loadFolder(h, folderFiles(two));
      await h.until("!document.querySelector('#wb-5 .wb-load-miss') && !!document.querySelector('#wb-5 button.wb-batch-dossier')", "folder two read");
      await sleep(300);
      assert.equal(await h.eval("st.view"), "new", "no dossier opened by itself from the run's own folder");
    });
  });
});

test("with the helper (R07): leaving the view during a run and coming back to the same plan follows the run again to its end", { timeout: 300000 }, async t => {
  await withHelper(t, "r07", async ({ url, origin, rel, saved }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel);
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run && st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      // One chain of polling at a time (a tick every 0.7 s while running, 2.5 s after): never one more per redraw.
      await h.eval(SPY);
      const polls = async () => { const n = (await calls(h, "GET /api/run")).length; await sleep(2100); return (await calls(h, "GET /api/run")).length - n; };
      assert.ok(await polls() <= 5, "one polling chain while the run goes");
      // Away from the evaluation views long enough for the page to stop following, then back to the same plan.
      await h.eval("location.hash = '#overview'; true");
      await h.until("st.view === 'overview'", "another view");
      await sleep(2000);
      await h.eval("location.hash = '#new'; true");
      await h.until("st.view === 'new' && !!document.getElementById('wb-5')", "the new evaluation again");
      assert.ok(await polls() <= 5, "one polling chain after coming back");
      await h.until("st.wb.run.state === 'exited' && !!st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run followed to its end", 300);
      await h.until("!/^The run has started/u.test(document.querySelector('#wb-5 .wb-run-line').textContent)", "the line drawn again");
      assert.match(await h.text("#wb-5 .wb-run-said"), /^The run ended normally \(exit code 0\) and Core reports the batch complete\./u);
      // The workbench view, the same way.
      await h.eval("location.hash = '#overview'; true");
      await h.until("st.view === 'overview'", "another view");
      await sleep(1000);
      await h.eval("location.hash = '#workbench'; true");
      await h.until("st.view === 'workbench' && !!st.wb.timer", "the workbench following again");
    });
  });
});

// The first run of one's own (cycle 6): where the page opens, what stands where nothing is planned yet, and the place
// under the reader's eyes through Confirm, Start and the run's own redraws.
test("with the helper (first run): the page opens on Start, an empty workbench has one empty plate, Confirm and Start keep the reader at the run, and its end leads with the results", { timeout: 300000 }, async t => {
  await withHelper(t, "first", async ({ url, origin, rel, saved }) => {
    await withPage({ url, origin, width: 1366, height: 768 }, async h => {
      await h.until("st.view === 'desk' && !!(st.wb && st.wb.helper)", "Start, with the helper", 200);
      // The third way in leads to a new evaluation; the steps for getting the helper are not shown to who has it.
      const card = await h.eval("(() => { const b = [...document.querySelectorAll('#start button')].find(n => n.textContent.trim() === 'Set up a new evaluation'); if (!b) return false; b.click(); return true; })()");
      assert.ok(card, "the way to a new evaluation");
      await h.until("st.view === 'new'", "the new evaluation");
      await h.eval("setView('workbench'); true");
      await h.until("!!document.getElementById('wb-2')", "the workbench");
      assert.deepEqual(await h.eval("[...document.querySelectorAll('.wb-plate')].filter(n => n.offsetHeight > 0).map(n => n.id)"), ["wb-1", "wb-2"], "nothing planned: the setup and one empty plate");
      assert.equal(await h.text("#wb-2-title"), "No plan yet");
      await h.eval("setView('new'); true");
      await quickReady(h, rel);
      await h.fill("#ne-repeats", "40");
      await nePlan(h, saved);
      // Where a plate's title stands in the window, and what holds the keyboard.
      const at = () => h.eval("(() => { const n = document.getElementById('wb-5-title'), r = n.getBoundingClientRect(); return { top: Math.round(r.top), view: innerHeight, focus: document.activeElement && document.activeElement.id }; })()");
      const seen = (a, when) => assert.ok(a.top > 40 && a.top < a.view * .8, when + ": the run's title stands at " + a.top + " of " + a.view);
      await h.click("#ne-confirm");
      await sleep(900);
      const confirmed = await at();
      seen(confirmed, "after Confirm");
      assert.equal(confirmed.focus, "wb-5-title");
      await h.click("#wb-5 .wb-start");
      for (let i = 0; i < 6; i++) { await sleep(150); seen(await at(), "while it starts"); }
      await h.until("st.wb.run && st.wb.run.state === 'exited' && !!st.wb.live.state && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the run's end", 300);
      await h.until(() => !!document.querySelector("#wb-5 .wb-run-line.ok"), "the line of its end");
      await sleep(300);
      seen(await at(), "at its end");
      // The title says it is done; then the one leading button, before every figure.
      assert.equal(await h.text("#wb-5-title"), "Done: all 40 conversations have a score");
      assert.deepEqual(await h.eval("(() => { const p = document.getElementById('wb-5'), b = p.querySelector('.wb-dossier'), f = p.querySelector('.rates'); return [b.classList.contains('btn-primary'), p.querySelectorAll('.btn-primary').length, !!(b.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), b.getBoundingClientRect().bottom < innerHeight]; })()"), [true, 1, true, true]);
      // A replay costs nothing: said as such, with what Core works out for a live run folded below it, not hidden.
      assert.equal(await h.text("#wb-3-title"), "This run costs nothing");
      assert.match(await h.text("#wb-3 .wb-free"), /^All of it is replay: no paid service is called\. Run live, the same calls would cost \$[\d.,]+ at most by the price table; the budget is \$[\d.,]+\.$/u);
      assert.ok(await h.eval("!!document.querySelector('#wb-3 details.techd table.wb-calls')"), "Core's calls and prices stay on the plate");
    });
  });
});

// The final attribution check (after GPT's review of R05-R07): until the helper names the invocation it ran (N9, Codex's),
// no dossier is taken for a run's result, opened by itself, or offered as anything but the batch's dossier.
test("with the helper (attribution 1): even the folder holding the run's own progress opens no dossier by itself, and nothing calls its files this run's result", { timeout: 300000 }, async t => {
  await withHelper(t, "at1", async ({ url, origin, rel, saved }) => {
    const batch = "at1-" + process.pid, one = rel + "/one";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, one);
      await quickRun(h, saved, one, batch);
      // The run's own output folder is read: the folder holds the progress the helper read for this run ...
      // (pressed as a person does, with the browser's own folder window left out)
      await h.call(() => { document.getElementById("pick-folder").click = () => {}; document.querySelector("#wb-5 button.wb-dossier[data-open-folder]").click(); return true; });
      await loadFolder(h, folderFiles(one));
      await sleep(400);
      const stands = await h.eval("[Math.round(document.getElementById('wb-5-title').getBoundingClientRect().top), innerHeight]");
      assert.ok(stands[0] > 40 && stands[0] < stands[1] * .5, "the page stays at the run its folder was asked for from: " + stands);
      // The folder is found by the execution the helper's receipt names (N9-A), not by the newest one in the progress file.
      assert.equal(await h.call((o, b) => wbRunProof(o, b, st.wb.run.invocationId).ok, one, batch), true, "the folder holds the progress of the helper's execution");
      assert.equal(await h.call((o, b) => wbRunProof(o, b, null).why, one, batch), "noreceipt", "no receipt, no folder");
      // ... and still nothing opens, and nothing is offered as this run's result: the batch dossier, said for what it is.
      assert.equal(await h.eval("st.view"), "new", "no dossier opens by itself");
      // The run line says how the child ran and stops there: it sends no one to a dossier for this run's results.
      assert.match(await h.text("#wb-5 .wb-run-said > span"), /not that the evaluation passed\.$/u);
      assert.doesNotMatch(await h.text("#wb-5 .wb-run-line"), /research dossier/u);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 button.wb-dossier:not([data-open-folder])')"), false, "nothing offered as this run's dossier");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-load-miss')"), false);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 button.wb-dossier[data-open-folder]')"), false, "the folder is read: not asked for again");
      assert.equal(await h.text("#wb-5 button.wb-batch-dossier"), "See this batch's results");
      // Since N9-B the batch dossier is said to be the batch's, cumulative; this execution's own records are in the history.
      assert.match(await h.text("#wb-5 .wb-batch-note"), new RegExp("^The batch dossier is batch " + batch + " in all: every file of it the page has read, earlier and other executions included; the records this execution clearly committed are listed only in the execution history\\.$", "u"));
    });
  });
});

test("with the helper (attribution 2): the batch dossier is opened by hand, even of another folder, and says first that it is not the run's result", { timeout: 300000 }, async t => {
  await withHelper(t, "at2", async ({ url, origin, rel, saved }) => {
    const batch = "at2-" + process.pid, one = rel + "/one", two = rel + "/two";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, one);
      await quickRun(h, saved, one, batch);
      // Folder one is read; then the same batch id runs again in folder two. The batch dossier in the page is folder one's.
      await loadFolder(h, folderFiles(one));
      await h.eval("setView('new'); true");
      await h.until("!!document.getElementById('ne-adv-out')", "the new evaluation");
      await quickRun(h, saved, two, null);
      assert.deepEqual(await h.eval("[st.wb.run.batchId, st.wb.run.out]"), [batch, two]);
      // Offered by hand as the batch's dossier, beside why it is not from this run's output folder and the folder to read.
      assert.equal(await h.text("#wb-5 button.wb-batch-dossier"), "See this batch's results");
      assert.match(await h.text("#wb-5 .wb-load-miss"), /does not hold this run's progress .*the batch dossier is not from this run's output folder/u);
      assert.deepEqual([await h.text("#wb-5 .wb-dossier"), await h.text("#wb-5 .wb-dossier-where")], ["Open the results folder", "In the window that opens, pick " + two]);
      assert.equal(await h.eval("st.view"), "new");
      // Opened by hand: the head says first that this is the batch's dossier, not the run's result.
      await h.click("#wb-5 button.wb-batch-dossier");
      await h.until(id => st.view === "dossier" && !!st.dossier && st.dossier.id === id, "the batch dossier", 100, ["premium/" + batch]);
      const limits = () => h.eval("[...document.querySelectorAll('.dos-head .dos-limits li')].map(li => li.textContent)");
      const first = (await limits())[0];
      assert.match(first, new RegExp("^Opened from a run: this is the cumulative dossier of batch " + batch + ", every file of it the page has read, not that run's result; the records that run's execution clearly committed are listed only in the workbench's execution history\\.$", "u"));
      assert.equal(await h.eval("document.querySelector('.dos-head .dos-limits li').className"), "lim-warn");
      // The same dossier opened another way is a batch dossier like any other, with no word about a run.
      await h.call(id => { openDossier(id); return true; }, "premium/" + batch);
      assert.ok(!(await limits()).some(x => /Opened from a run/u.test(x)), "no run named when opened from elsewhere");
    });
  });
});

// The founder's Windows hands-on (2026-12-17): languages by name only (UX-01), and continuing after a stop in one press
// (UX-02). Core, the helper and the research contract are unchanged.
test("(UX-01): a language is offered by its name only, English and 中文, while the config and the plan keep en and zh-CN", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("setView('new'); true");
    const labels = name => h.call(n => [...document.querySelectorAll("input[name='" + n + "']")].map(i => [i.value, i.closest("label").textContent.replace(/\s+/gu, " ").trim()]), name);
    assert.deepEqual(await labels("ne-lang"), [["en", "English"], ["zh-CN", "中文"]], "the quick test");
    await h.click("#ne-lang-zh-CN");
    assert.deepEqual(await h.eval("neNow().languages"), ["zh-CN"]);
    assert.deepEqual(await h.eval("neBuild(neNow()).edited.config.languages"), ["zh-CN"], "the config keeps the code");
    await h.click('.ne-mode[data-mode="full"]');
    assert.deepEqual(await labels("ne-langs"), [["en", "English"], ["zh-CN", "中文"]], "the full evaluation");
    // The workbench's form, the same two names.
    await h.eval("setView('workbench'); true");
    await h.until("!!document.querySelector('.wb-checks')", "the workbench's form");
    const wb = await h.call(() => [...document.querySelectorAll(".wb-checks:not(.col) .wb-check")].map(l => [l.querySelector("input").value, l.textContent.replace(/\s+/gu, " ").trim()]));
    assert.deepEqual(wb, [["en", "English"], ["zh-CN", "中文"]], "the workbench");
  });
});

test("with the helper (UX-02): after a stop, Continue the run asks Core for what is left of the same batch and folder in one press; only the confirmation and Resume withdraw the stop and start", { timeout: 300000 }, async t => {
  await withHelper(t, "ux02", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, out);
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      const batch = await h.eval("neNow().plan.plan.batchId");
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await h.click("#wb-5 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
      const done = await h.eval("st.wb.live.state.latest.jobsDone");
      // Stopped: the way on is Continue the run, on the run's plate and on Plate II; no Plan again, no Withdraw stop.
      assert.equal(await h.text("#wb-5 .wb-actions .wb-continue"), "Continue the run");
      assert.match(await h.text("#wb-5 .wb-hold"), /^Stopped, the stop marker still down: Continue the run asks Core for what is left; the marker is withdrawn and the run starts only when you confirm and press Resume\.$/u);
      assert.equal(await h.call(() => [...document.querySelectorAll("#wb-5 .wb-actions button, #wb-2 button")].some(b => /^(Plan again|Withdraw stop)$/u.test(b.textContent.trim()))), false);
      assert.equal(await h.text("#wb-2 .wb-stale .wb-continue"), "Continue the run");
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "the stop marker is there");
      // One press: Core's plan of the same form asked once; the marker stays, nothing started (the order of the final
      // close: plan, show what is left, confirm, then withdraw the stop and run).
      await h.eval(SPY);
      const asked = async () => [(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/plan")).length, (await calls(h, "POST /api/run")).length];
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && !!document.querySelector('#wb-5 .wb-resume')", "the plan of what is left", 200);
      assert.deepEqual(await asked(), [0, 1, 0]);
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "the marker stays until the confirmation and Resume");
      const e = await h.eval(entryOf("neNow().plan"));
      assert.deepEqual([e.gate, e.batch, await h.eval("wbOutOf(neNow().plan.plan)")], [null, batch, out], "the same batch, the same output folder");
      assert.ok(e.complete >= done && e.jobs === 300, "Core counts what is done: " + e.complete);
      // What is left, its cost and the one confirmation, where the person is (not Plate II).
      assert.equal(await h.eval("document.activeElement && document.activeElement.id"), "wb-resume-title");
      assert.match(await h.text("#wb-5 .wb-resume-head"), new RegExp("^Continue the run " + batch + " · " + out + "$", "u"));
      assert.doesNotMatch(await h.text("#wb-5 .wb-resume"), /\b(null|undefined|NaN)\b/u);
      assert.equal(await h.text("#wb-5 .wb-resume-left"), (300 - e.complete) + " left (" + e.complete + " of 300 done)");
      // The cost as Plate III says it: Core's upper bound and its status, the budget, Core's within-budget answer.
      // Codex's resume handover, step 4: the spend so far is on the line too, and a within-budget answer Core could not
      // give (null) is said as not guaranteed, never as within budget.
      const within = await h.text("#wb-3 [class*='wb-within-'] .rf-num"), money = await h.text("#wb-5 .wb-resume-money");
      assert.match(money, /^All replay: these calls are not paid · run live: upper bound \$[0-9.]+ \(estimated upper bound\) · budget \$1\.00 · spent (\$[0-9.]+|—) · (Within budget|Over budget|not guaranteed to suffice)$/u);
      const said = within === "Cannot tell" ? "not guaranteed to suffice" : within;
      assert.ok(money.endsWith(" · " + said), "the same answer as Plate III: " + within);
      // What Core could not check, by its codes, seen before the confirmation; both are the replay's ordinary ones.
      assert.deepEqual(await h.eval("[...new Set(neNow().plan.plan.unchecked.map(u => u.code))].filter(c => !WB_RESUME_UNCHECKED.has(c))"), []);
      assert.equal(await h.text("#wb-5 .wb-resume-unchecked"), await h.eval("[...new Set(neNow().plan.plan.unchecked.map(u => code(u.code)))].join(wbDot)"));
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false, "nothing to start before the confirmation");
      assert.equal(await h.text("#wb-5 .wb-resume-confirm"), "Confirm the resume");
      await h.click("#wb-5 .wb-resume-confirm");
      assert.equal(await h.text("#wb-5 .wb-start"), "Resume");
      assert.deepEqual(await asked(), [0, 1, 0], "confirmed is neither unstopped nor started");
      assert.equal(existsSync(join(repo, out, "stop", batch)), true);
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'complete' && " + RUN_SHOWN, "the end", 600);
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal, st.wb.run.batchId]"), [0, 300, 300, batch]);
      // Resume withdrew the marker, then started: in that order, once each.
      assert.deepEqual(await h.call(() => window.__spy.calls.map(c => c[0]).filter(k => k === "POST /api/unstop" || k === "POST /api/run")), ["POST /api/unstop", "POST /api/run"]);
      assert.equal(existsSync(join(repo, out, "stop", batch)), false, "the marker withdrawn");
    });
  });
});

test("with the helper (UX-02): Continue the run after the materials changed says why it cannot be confirmed, starts nothing, and stands once they are put back as they were", { timeout: 300000 }, async t => {
  await withHelper(t, "ux02m", async ({ url, origin, rel, saved }) => {
    const m = copyExample(rel);
    // Enough jobs to stop in, written in the file itself: the page then plans this file as it stands, not a copy it
    // writes, so a change on disk after the read is Core's to see.
    const cp = join(repo, m.config), cfg = JSON.parse(readFileSync(cp, "utf8")), first = JSON.stringify({ ...cfg, repeats: 100 }, null, 2) + "\n";
    writeFileSync(cp, first);
    const { hash } = await import(pathToFileURL(join(repo, "dist/src/premium/cards.js")).href);
    await withPage({ url: url + "#new", origin }, async h => {
      await fullOverCopy(h, m);
      await nePlan(h, saved);
      assert.equal(await h.eval("neNow().plan.plan.counts.jobs"), 200, "the file's own 100 repeats");
      for (const k of ["size", "money", "issues", "versions"]) await h.click("#ne-rev-" + k);
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await h.click("#wb-5 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
      const batch = await h.eval("st.wb.run.batchId");
      await h.eval(SPY);
      const nothingToStart = async what => {
        assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-resume-confirm') || !!document.querySelector('#wb-5 .wb-start') || !!document.getElementById('ne-confirm')"), false, what + ": nothing to confirm or start");
        assert.equal((await calls(h, "POST /api/run")).length, 0, what + ": nothing started");
      };
      // 1. A card changes on disk after the stop (its rules, and the lock's content hash so Core still reads it): the
      // batch already ran with the old version, so Core blocks the resume (version drift) and the card says so.
      const dir = join(repo, m.cards), lockPath = join(dir, "cards.lock.json"), rulesPath = join(dir, "rules.en.md");
      const kept = { lock: readFileSync(lockPath, "utf8"), rules: readFileSync(rulesPath, "utf8") };
      writeFileSync(rulesPath, kept.rules + "\nChanged after the stop.\n");
      const lock = JSON.parse(kept.lock), raw = readFileSync(join(dir, "synthetic-tiles/card.json"), "utf8"), card = JSON.parse(raw);
      const text = f => readFileSync(join(dir, f), "utf8");
      lock.cards[0].contentHash = hash(JSON.stringify([raw, text("synthetic-tiles/" + card.studentCard["zh-CN"]), text("synthetic-tiles/" + card.studentCard.en), text("rules.zh-CN.md"), text("rules.en.md")]));
      writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && !!document.querySelector('#wb-5 .wb-resume')", "the resume plan", 200);
      assert.deepEqual(await h.eval("[wbGate(neNow().plan), neNow().plan.plan.batchId, [...new Set(neNow().plan.plan.blockers.map(x => x.code))]]"), ["cannot", batch, ["version_drift"]]);
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "The materials differ from the versions this batch already ran with, and one batch cannot mix two versions: put them back, then Continue the run again; new materials need a new batch. This resume plan cannot run: version drift.");
      // A blocked plan places no position: the card says Core did not tell, never "0 done".
      assert.equal(await h.text("#wb-5 .wb-resume-left"), "Core did not say which of the 200 jobs are done");
      assert.doesNotMatch(await h.text("#wb-5 .wb-resume"), /\b(null|undefined|NaN)\b/u);
      await nothingToStart("version drift");
      // 2. The card is put back, and the config file is saved again on disk after the page read it (the same settings,
      // laid out anew): Core's fingerprint of the file is no longer the one the stopped run was planned with. Codex's
      // resume handover keeps that fingerprint as part of the run's identity, so the card says what differs and offers
      // no confirmation; reading the file again does not make it the stopped run's file.
      writeFileSync(rulesPath, kept.rules);
      writeFileSync(lockPath, kept.lock);
      writeFileSync(cp, JSON.stringify(JSON.parse(first), null, 4) + "\n");
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) !== 'cannot'", "the resume plan again", 200);
      assert.equal(await h.eval("wbGate(neNow().plan)"), "resume_identity");
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "This plan is not the same research as the run that stopped (what differs: config fingerprint). Set it back, then Continue the run again.");
      assert.doesNotMatch(await h.text("#wb-5 .wb-resume"), /\b(null|undefined|NaN)\b/u);
      await nothingToStart("another config fingerprint");
      // 3. The file's own bytes put back, Continue the run again: the plan stands for the same batch and folder, and
      // waits for the confirmation.
      writeFileSync(cp, first);
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the resume plan stands", 200);
      assert.deepEqual(await h.eval("[neNow().plan.plan.batchId, wbOutOf(neNow().plan.plan), !!neNow().plan.resumeOf]"), [batch, m.out, true]);
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-resume-why')"), false, "no reason left");
      assert.equal(await h.text("#wb-5 .wb-resume-confirm"), "Confirm the resume");
      assert.equal((await calls(h, "POST /api/run")).length, 0, "nothing started before the confirmation");
    });
  });
});

// The final close of the resume (founder 2026-12-17, after an independent source review found that a resume plan of
// another batch or folder still passed wbGate): the gate itself, which both the confirmation and the start go through,
// holds a resume plan to the stopped run's batch, output folder, research identity and ledger.
async function stoppedQuick(h, saved, out, repeats) {
  await quickReady(h, out);
  await h.fill("#ne-repeats", String(repeats));
  await nePlan(h, saved);
  const batch = await h.eval("neNow().plan.plan.batchId");
  await h.click("#ne-confirm");
  await h.click("#wb-5 .wb-start");
  await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
  await h.click("#wb-5 .wb-stop");
  await h.until("st.wb.run.state === 'exited' && st.wb.live.state.phase === 'stopped' && !!document.querySelector('.wb-actions .wb-continue')", "the stop, as the page shows it", 300);
  return { batch, done: await h.eval("st.wb.live.state.latest.jobsDone") };
}
// A resume plan held by the gate: no button to confirm or start, and wbConfirm, a confirmation set by hand and
// wbLaunch called directly all leave it unconfirmed and unstarted.
async function heldEverywhere(h, gate, what) {
  assert.equal(await h.eval("wbGate(neNow().plan)"), gate, what);
  assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-resume-confirm') || !!document.querySelector('#wb-5 .wb-start') || !!document.getElementById('ne-confirm')"), false, what + ": nothing to confirm or start");
  const direct = await h.eval(`(async () => {
    const e = neNow().plan;
    wbConfirm(e);
    const confirmed = !!e.confirm;
    e.confirm = { gen: st.wb.formGen, at: Date.now() };
    const forged = wbConfirmed(e);
    await wbLaunch(e, neFormNow(neNow()));
    e.confirm = null;
    return [confirmed, forged, e.used];
  })()`);
  assert.deepEqual(direct, [false, false, false], what + ": wbConfirm, a forged confirmation and wbLaunch all held");
  assert.deepEqual([(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length], [0, 0], what + ": no unstop, no start");
}

test("with the helper (final close): a resume plan of another output folder or another batch id is held by the gate itself, called directly too; set back, it stands", { timeout: 300000 }, async t => {
  await withHelper(t, "fc-other", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out", away = rel + "/elsewhere";
    await withPage({ url: url + "#new", origin }, async h => {
      const { batch } = await stoppedQuick(h, saved, out, 300);
      await h.eval(SPY);
      // 1. The output folder changed after the stop.
      await h.fill("#ne-adv-out", away);
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until(o => !st.wb.busy && wbOutOf(neNow().plan.plan) === o, "the plan", 200, [away]);
      assert.deepEqual(await h.eval("[neNow().plan.plan.batchId, wbOutOf(neNow().plan.plan), neNow().plan.resumeOf.out]"), [batch, away, out]);
      await heldEverywhere(h, "resume_other", "another output folder");
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "This plan does not continue the stopped run: it is " + batch + " · " + away + ", the stopped one was " + batch + " · " + out + " (the setup changed). Set the batch and output folder back, then Continue the run.");
      // 2. Set back: the same batch and folder, the plan stands.
      await h.fill("#ne-adv-out", out);
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan set back", 200);
      // 3. The batch id changed after the stop.
      await h.fill("#ne-adv-batchId", batch + "-x");
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until(b => !st.wb.busy && neNow().plan.plan.batchId === b, "the plan", 200, [batch + "-x"]);
      saved.add(await h.eval("neNow().saved && neNow().saved.path"));
      await heldEverywhere(h, "resume_other", "another batch id");
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "This plan does not continue the stopped run: it is " + batch + "-x · " + out + ", the stopped one was " + batch + " · " + out + " (the setup changed). Set the batch and output folder back, then Continue the run.");
      // 4. Set back: it stands and waits for the confirmation; the stop marker is still down.
      await h.fill("#ne-adv-batchId", batch);
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan set back", 200);
      saved.add(await h.eval("neNow().saved && neNow().saved.path"));
      assert.deepEqual(await h.eval("[neNow().plan.plan.batchId, wbOutOf(neNow().plan.plan)]"), [batch, out]);
      assert.equal(await h.text("#wb-5 .wb-resume-confirm"), "Confirm the resume");
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "the stop marker stays");
      assert.equal((await calls(h, "POST /api/run")).length, 0);
    });
  });
});

test("with the helper (final close): a missing ledger is said and held, called directly too; the research identity and the ledger are part of the gate", { timeout: 300000 }, async t => {
  await withHelper(t, "fc-ledger", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      const { batch, done } = await stoppedQuick(h, saved, out, 300);
      await h.eval(SPY);
      // 1. The ledger gone after the stop, its batch file and records with it, only the progress left: Core sees an
      // empty folder and would run all 300 jobs again as new, a plan it can run. The page's own gate holds it: the
      // stopped run's progress is there, its ledger is not.
      const db = join(repo, out, ".premium.sqlite"), files = ["batches", "records"].map(f => join(repo, out, f));
      renameSync(db, db + ".away");
      for (const f of files) renameSync(f, f + ".away");
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && !!document.querySelector('#wb-5 .wb-resume')", "the plan", 200);
      assert.deepEqual(await h.eval("[neNow().plan.canRun, neNow().plan.plan.ledger.status, neNow().plan.plan.counts.new]"), [true, "absent", 300], "Core alone would run the batch again from the start");
      await heldEverywhere(h, "resume_ledger", "no ledger at all");
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "The output folder " + out + " has no ledger (.premium.sqlite): this plan would run the whole batch again from the start, not continue where it stopped. Put the ledger back, then Continue the run again.");
      // 2. The batch file and the records back, the ledger still away: Core blocks it, and the card says why in words.
      for (const f of files) renameSync(f + ".away", f);
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === 'cannot'", "the plan without the ledger", 200);
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "The output folder " + out + " holds this batch's batch file or records, but the ledger does not: the ledger is missing or was replaced. Put the original ledger back, then Continue the run again. This resume plan cannot run: batch file outside the ledger.");
      await heldEverywhere(h, "cannot", "no ledger, Core's block");
      // Put back: the plan stands.
      renameSync(db + ".away", db);
      await h.press("#wb-5 .wb-actions", /^Continue the run again$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan with the ledger back", 200);
      assert.ok((await h.eval("neNow().plan.plan.counts.complete")) >= done);
      // The same gate on the same plan with one thing changed (the page's own check, whatever Core says): another
      // research identity, no ledger, a ledger without this batch, a ledger that holds fewer jobs than the progress.
      // Codex's resume handover adds: the configuration fingerprint, Core's commit, the logical run ids and the options
      // in order are identity too; a position once complete that is no longer complete breaks the ledger; a run that
      // did not end as an ordinary operator stop (exit 0, marker down) is shown, never resumed; unknown positions,
      // unexplained unchecked conditions and over budget hold it; and with nothing left there is nothing to confirm.
      const variants = await h.eval(`(() => {
        const e = neNow().plan, p = e.plan, done = p.jobs.find(j => j.state === "complete").runId;
        const v = (plan, from, form) => {
          const x = { ...e, plan, resumeOf: { ...e.resumeOf, ...from }, form: form || e.form, confirm: { gen: st.wb.formGen, at: Date.now() } }, g = wbGate(x);
          const why = g && g.startsWith("resume_") ? wbResumeCard(x, g, {}).querySelector(".wb-resume-why").textContent : null;
          return [g, wbConfirmed(x), why];
        };
        return {
          repeats: v({ ...p, repeats: p.repeats + 1 }),
          languages: v({ ...p, languages: p.languages.includes("en") ? ["zh-CN"] : ["en"] }),
          tutors: v({ ...p, tutors: p.tutors.map(m => ({ ...m, pinnedVersion: m.pinnedVersion + "-other" })) }),
          cards: v({ ...p, cards: p.cards.map(c => ({ ...c, contentHash: "sha256:" + "0".repeat(64) })) }),
          config: v({ ...p, configSha256: "sha256:" + "1".repeat(64) }),
          commit: v({ ...p, generatedBy: { ...p.generatedBy, gitCommit: "2".repeat(40) } }),
          runs: v({ ...p, jobs: p.jobs.map((j, i) => (i ? j : { ...j, runId: j.runId + "-x" })) }),
          options: v(p, { form: JSON.stringify([e.form.target, [...e.form.options].reverse()]) }),
          absent: v({ ...p, ledger: { ...p.ledger, status: "absent", snapshotIdentity: null } }),
          noBatch: v({ ...p, ledger: { ...p.ledger, batchStatus: null } }),
          fewer: v({ ...p, counts: { ...p.counts, complete: 0, restart: 0 } }),
          lost: v({ ...p, jobs: p.jobs.map(j => (j.runId === done ? { ...j, state: "new" } : j)) }, { committed: [done] }),
          kept: v(p, { committed: [done] }),
          open: v(p, { phase: "open", stopReason: null }),
          budgetStop: v(p, { stopReason: "budget_stop" }),
          exit1: v(p, { exitCode: 1 }),
          exitUnseen: v(p, { exitCode: null }),
          noMarker: v(p, { marker: false }),
          unknown: v({ ...p, counts: { ...p.counts, unknown: 1 } }),
          unchecked: v({ ...p, unchecked: [...p.unchecked, { code: "external_checker", message: "fixture" }] }),
          overBudget: v({ ...p, budget: { ...p.budget, withinBudget: false } }),
          nothingLeft: v({ ...p, counts: { ...p.counts, new: 0, restart: 0, complete: p.counts.jobs } }),
          same: v(p),
        };
      })()`);
      const id = w => "This plan is not the same research as the run that stopped (what differs: " + w + "). Set it back, then Continue the run again.";
      assert.deepEqual(variants, {
        repeats: ["resume_identity", false, id("repeats")], languages: ["resume_identity", false, id("languages")], tutors: ["resume_identity", false, id("tutors")],
        cards: ["resume_identity", false, id("card versions")], config: ["resume_identity", false, id("config fingerprint")],
        commit: ["resume_identity", false, id("Core version (commit)")], runs: ["resume_identity", false, id("job list (logical run ids)")],
        options: ["resume_identity", false, id("plan options (order and values)")],
        absent: ["resume_ledger", false, variants.absent[2]], noBatch: ["resume_ledger", false, "The ledger in " + out + " does not hold this batch (as happens when a run stops before its first job is dispatched): the batch cannot be confirmed as the original one, so this is shown only, not resumed."],
        fewer: ["resume_ledger", false, variants.fewer[2]],
        lost: ["resume_ledger", false, "1 jobs that were complete are no longer complete in the ledger: it does not match the run (replaced or rolled back?). Check the ledger in " + out + " by hand."],
        kept: [null, true, null],
        open: ["resume_stop", false, "The run has no ordinary stop on record (progress: open), so its state is unclear: check the process, the stop marker and the ledger by hand; this is not an ordinary resume."],
        budgetStop: ["resume_stop", false, "The run stopped for budget_stop, not by an operator stop: a budget stop, a provider error and the like are not resumed the ordinary way. Check by hand."],
        exit1: ["resume_stop", false, "The run's exit code was 1, not 0 (or this page did not see it exit): its state is unclear. Check by hand before continuing."],
        exitUnseen: ["resume_stop", false, "The run's exit code was ?, not 0 (or this page did not see it exit): its state is unclear. Check by hand before continuing."],
        noMarker: ["resume_stop", false, "The stop marker is gone (withdrawn elsewhere, or by a Resume whose start did not go): the state is unclear. Check the process and the ledger, put the stop marker back, then Continue the run again."],
        unknown: ["resume_state", false, "Core cannot place 1 jobs. The resume does not start in these cases; check by hand."],
        unchecked: ["resume_state", false, variants.unchecked[2]], overBudget: ["resume_state", false, "By Core's count this plan is over budget. The resume does not start in these cases; check by hand."],
        nothingLeft: ["resume_done", false, "Every job of this batch is complete (300 of 300); there is nothing left to resume."],
        same: [null, true, null],
      });
      assert.match(variants.unchecked[2], /^Core has unchecked conditions that are not explained: .+\. The resume does not start in these cases; check by hand\.$/u);
      assert.doesNotMatch(JSON.stringify(variants), /wbResume|wbGate|undefined|NaN/u, "every reason in words");
      // Held in words on Plate II too, not by a key (the plan's "can it run here" line).
      assert.doesNotMatch(await h.text("#wb-2"), /wbGateShort_|wbResume/u);
      assert.deepEqual([(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length], [0, 0]);
      assert.equal(await h.eval("neNow().plan.plan.batchId"), batch);
    });
  });
});

test("with the helper (final close): an edit after the confirmation withdraws it; Resume is gone and a direct start sends nothing; the stop marker stays", { timeout: 300000 }, async t => {
  await withHelper(t, "fc-edit", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      const { batch } = await stoppedQuick(h, saved, out, 300);
      await h.eval(SPY);
      await h.press("#wb-5 .wb-actions", /^Continue the run$/u);
      await h.until("!st.wb.busy && wbGate(neNow().plan) === null", "the plan", 200);
      await h.click("#wb-5 .wb-resume-confirm");
      assert.equal(await h.text("#wb-5 .wb-start"), "Resume");
      // An edit after the confirmation, then going back: both withdraw it.
      await h.fill("#ne-repeats", "301");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false, "Resume is gone");
      await h.fill("#ne-repeats", "300");
      const direct = await h.eval(`(async () => { const e = neNow().plan; const was = [wbGate(e), wbConfirmed(e)]; await wbLaunch(e, neFormNow(neNow())); return [...was, e.used]; })()`);
      assert.deepEqual(direct, ["changed", false, false], "going back is still a change: not confirmed, not started");
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-start')"), false);
      assert.deepEqual([(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length], [0, 0]);
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "the stop marker stays");
    });
  });
});

test("with the helper (final close, Codex's resume handover step 5): at Resume the page finds the old run exited and the marker down before it withdraws the stop, and the marker gone before it starts; each step is its own request, none is retried", { timeout: 300000 }, async t => {
  await withHelper(t, "fc-launch", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      const { batch } = await stoppedQuick(h, saved, out, 300);
      const marker = join(repo, out, "stop", batch);
      await h.eval(SPY);
      const asked = async () => [(await calls(h, "POST /api/unstop")).length, (await calls(h, "POST /api/run")).length];
      const ready = async label => {
        await h.press("#wb-5 .wb-actions", /^Continue the run( again)?$/u);
        await h.until("!st.wb.busy && wbGate(neNow().plan) === null", label, 200);
        await h.click("#wb-5 .wb-resume-confirm");
        assert.equal(await h.text("#wb-5 .wb-start"), "Resume", label);
      };
      // 1. Test fixture: the helper answers that a run is going (another start, from elsewhere) while Resume is pressed.
      // The page withdraws nothing and starts nothing.
      await ready("the first resume plan");
      await h.call(() => {
        const real = window.fetch;
        window.fetch = async (u, o) => (String(u) === "/api/run" && !(o && o.method === "POST") && window.__busy
          ? new Response(JSON.stringify({ state: "running", pid: 1, planId: "fixture", batchId: "fixture", out: "fixture" }), { status: 200, headers: { "content-type": "application/json" } })
          : real(u, o));
        window.__busy = true;
        return true;
      });
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && !!st.wb.launch && !!st.wb.launch.error", "the busy helper", 100);
      await h.call(() => { window.__busy = false; return true; });
      assert.deepEqual(await h.eval("[st.wb.launch.error, neNow().plan.used]"), ["run_busy", true], "the plan is spent, nothing else happened");
      assert.deepEqual(await asked(), [0, 0], "no unstop, no start");
      assert.equal(existsSync(marker), true, "the marker stays");
      await h.until("st.wb.run.state === 'exited'", "the helper as it is", 100);
      // 2. The marker withdrawn behind the page's back after the confirmation (by hand, in the folder): at Resume the
      // page finds it gone, withdraws nothing and starts nothing; Continue the run then says the stop is unclear.
      await ready("the second resume plan");
      rmSync(marker);
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && !!st.wb.launch && !!st.wb.launch.error", "the missing marker", 100);
      assert.equal(await h.eval("st.wb.launch.error"), "stop_gone");
      assert.equal(await h.text("#wb-5 .wb-run-line"), "The stop marker was already gone at Resume (withdrawn elsewhere?); this page withdrew nothing and sent no start. Check the process, the marker and the ledger, then Continue the run again.");
      assert.deepEqual(await asked(), [0, 0], "no unstop, no start");
      await h.press("#wb-5 .wb-actions", /^Continue the run( again)?$/u);
      await h.until("!st.wb.busy && !!neNow().plan.resumeOf && !neNow().plan.used", "the plan without the marker", 200);
      await heldEverywhere(h, "resume_stop", "the marker gone");
      assert.equal(await h.text("#wb-5 .wb-resume-why"), "The stop marker is gone (withdrawn elsewhere, or by a Resume whose start did not go): the state is unclear. Check the process and the ledger, put the stop marker back, then Continue the run again.");
      // 3. The marker put back the ordinary way (the helper's stop for this batch and folder, one press on the card);
      // then an edit while the withdrawal is on its way: the marker is withdrawn, the start is not sent.
      assert.equal(await h.text("#wb-5 .wb-restop"), "Put the stop marker back");
      await h.click("#wb-5 .wb-restop");
      await h.until("!st.wb.busy && st.wb.live.stop === true", "the marker back", 100);
      assert.equal(existsSync(marker), true);
      await ready("the third resume plan");
      await h.call(() => {
        const real = window.fetch;
        window.fetch = async (u, o) => {
          const r = await real(u, o);
          if (String(u) === "/api/unstop") { const n = document.querySelector("#ne-repeats"); n.value = "301"; n.dispatchEvent(new Event("input", { bubbles: true })); }
          return r;
        };
        return true;
      });
      await h.click("#wb-5 .wb-start");
      await h.until("!st.wb.busy && !!st.wb.launch && !!st.wb.launch.error", "the edit meanwhile", 100);
      assert.equal(await h.eval("st.wb.launch.error"), "form_unstopped");
      assert.deepEqual(await asked(), [1, 0], "withdrawn once, never started");
      assert.equal(existsSync(marker), false, "the marker withdrawn");
      assert.equal(await h.eval("st.wb.run.planId === neNow().plan.planId"), false, "the helper never ran this plan");
    });
  });
});

// ---------- when something goes wrong (cycle 7) ----------
test("with the helper (trouble): a page read again in the middle of a run says so on every view, leads to the run, stops it from there and lays its settings out again", { timeout: 300000 }, async t => {
  await withHelper(t, "again", async ({ url, origin, rel, saved }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, out);
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      const batch = await h.eval("neNow().plan.plan.batchId");
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await h.page.send("Page.reload");
      await sleep(300);
      await h.until("document.readyState === 'complete' && typeof st === 'object' && !!(st.wb && st.wb.helper && st.wb.helper.hello) && !!document.querySelector('.st-chip.run')", "the run, in the bar of the page read again", 200);
      assert.equal(await h.eval("st.wb.plans.length"), 0, "this page has made no plan");
      await h.eval("setView('desk'); true");
      await h.until("/^Running \\d+ of 300$/u.test(document.querySelector('.st-chip.run').textContent)", "how far it is, on Start", 100);
      const before = Number(await h.eval("document.querySelector('.st-chip.run').textContent.match(/\\d+/u)[0]"));
      await h.until(n => Number((document.querySelector(".st-chip.run").textContent.match(/\d+/u) || [0])[0]) > n, "the count goes on away from the workbench", 100, [before]);
      await h.click(".st-chip.run");
      await h.until("st.view === 'workbench' && document.activeElement.id === 'wb-4-title'", "the run's own plate", 40);
      assert.equal(await h.text("#wb-4 .plate-id"), batch);
      assert.match(await h.text("#wb-4"), /before this page was opened/u);
      // Its one execution is going: neither an end that is missing nor a second bar beside the course.
      assert.match(await h.text("#wb-4 .wb-executions, #wb-4"), /Running/u);
      assert.doesNotMatch(await h.text("#wb-4"), /no end event|without an end/u);
      assert.equal(await h.eval("document.querySelectorAll('#wb-4 .wb-strip').length"), 0);
      await h.click("#wb-4 .wb-stop");
      await h.until("st.wb.run.state === 'exited' && !!document.querySelector('#wb-4 .wb-refill')", "the stop", 300);
      const done = await h.eval("st.wb.live.state.latest.jobsDone");
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "stopped by the marker");
      await h.click("#wb-4 .wb-refill");
      await h.until("!!st.wb.base && !st.wb.loading", "the run's config, read again", 100);
      assert.deepEqual(await h.eval("[st.wb.setup.out, st.wb.base.config.batchId, st.wb.base.config.repeats, st.wb.plans.length]"), [out, batch, 300, 0], "laid out; nothing planned by itself");
      await wbPlanNow(h);
      const e = await h.eval(entryOf("st.wb.plans[0]"));
      assert.deepEqual([e.batch, e.jobs, e.confirmed, e.used], [batch, 300, false, false]);
      assert.ok(e.complete >= done, "Core counts what is done: " + e.complete);
      assert.equal(existsSync(join(repo, out, "stop", batch)), true, "the marker stays until a resume is confirmed");
    });
  });
});
test("with the helper (trouble): its window closed in the middle of a run, the page says so, what is kept and the line to go on with; nothing stands as running", { timeout: 300000 }, async t => {
  await withHelper(t, "gone", async ({ url, origin, rel, saved, close }) => {
    const out = rel + "/out";
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, out);
      await h.fill("#ne-repeats", "300");
      await nePlan(h, saved);
      await h.click("#ne-confirm");
      await h.click("#wb-5 .wb-start");
      await h.until("st.wb.run.state === 'running' && !!(st.wb.live.state && st.wb.live.state.latest && st.wb.live.state.latest.jobsDone >= 2)", "the run", 300);
      await close();
      await h.until("document.getElementById('wb-5-title').textContent === 'The helper does not answer'", "the plate says it", 80);
      const said = await h.text("#wb-5 .wb-lost"), seen = await h.eval("st.wb.live.state.latest.jobsDone");
      assert.match(said, new RegExp("Last seen: " + seen + " of 300 done\\. Everything finished is already written in " + out, "u"));
      const line = await h.text("#wb-5 .wb-lost .wb-cmd-v");
      assert.ok(line.includes("'run'") && line.includes("'--out' '" + out + "'"), "the same run as a line: " + line);
      assert.equal(await h.eval("document.querySelectorAll('#wb-5 .wb-stop, #wb-5 .wb-start, .st-chip.run').length"), 0, "nothing to press that needs the helper");
      assert.equal(await h.text(".st-chip.trouble.env"), "Environment problem");
      assert.match(await h.eval("document.querySelector('.st-chip.trouble.env').dataset.tip"), /npm run observatory/u);
    });
  });
});
test("with the helper (trouble): a config that cannot be read, a path out of the checkout, and what stands in a plan's way are each said where they are, with what to do", { timeout: 300000 }, async t => {
  await withHelper(t, "mend", async ({ url, origin, rel, saved }) => {
    const c = JSON.parse(readFileSync(join(repo, "examples/premium/config.json"), "utf8"));
    mkdirSync(join(repo, rel, "lacks"), { recursive: true });
    writeFileSync(join(repo, rel, "config.json"), JSON.stringify(c, null, 2).replace(/\}\s*$/u, ",}"));
    writeFileSync(join(repo, rel, "lacks/config.json"), JSON.stringify({ ...c, budgetUsd: "1" }, null, 2));
    writeFileSync(join(repo, rel, "two.json"), JSON.stringify({ ...c, batchId: "two-" + process.pid, tutors: [...c.tutors, { ...c.tutors[0], id: "tiles-b", requestedModel: "tiles-b", pinnedVersion: "tiles-b-v1" }] }, null, 2));
    await withPage({ url: url + "#new", origin }, async h => {
      await quickReady(h, rel + "/out");
      // Two configs of this team's own that cannot be chosen: named, each with its reason, under the choice.
      await h.click(".ne-others > summary");
      await h.until("[...document.querySelectorAll('.ne-others li')].every(li => li.querySelector('.ne-other-why'))", "the reasons", 80);
      const why = Object.fromEntries(await h.call(() => [...document.querySelectorAll(".ne-others li")].map(li => [li.firstChild.textContent, li.lastChild.textContent])));
      assert.match(why[rel + "/config.json"], /^Broken JSON: most likely a comma/u);
      assert.match(why[rel + "/lacks/config.json"], /^Readable, but not a premium config/u);
      // A path that leaves the checkout for certain is a problem before a plan is asked for, and leads to its field.
      for (const p of ["C:\\Users\\me\\out", "/tmp/out", "../out"]) {
        await h.fill("#ne-adv-out", p);
        assert.deepEqual(await h.eval("[document.getElementById('ne-make').disabled, document.querySelectorAll('.ne-problems li').length]"), [true, 1], p);
      }
      await h.click(".ne-adv > summary");
      assert.equal(await h.eval("document.querySelector('.ne-adv').open"), false);
      await h.click(".ne-problems .ne-to");
      await h.until("document.querySelector('.ne-adv').open && document.activeElement.id === 'ne-adv-out'", "the field, unfolded and ready to type in", 40);
      // One only the helper can judge is asked, refused, and said by the field's name.
      await h.fill("#ne-adv-out", "runs/../../out");
      await h.click("#ne-make");
      await h.until("!st.wb.busy && !!document.querySelector('#ne-sum .wb-err')", "the refusal", 80);
      assert.equal(await h.text("#ne-sum .wb-err"), "“Output” points outside this checkout, so no plan was made. Give a path inside it.");
      assert.equal(await h.eval("st.wb.plans.length"), 0);
      // The workbench: why a config cannot be laid out stands where its values would be.
      await h.eval("setView('workbench'); true");
      await wbReady(h);
      if (!await h.eval("!!document.getElementById('wb-f-config') && document.getElementById('wb-f-config').offsetWidth > 0")) await h.click(".wb-word.all");
      const config = async p => { await h.pick("#wb-f-config", p); await h.until("!st.wb.loading", "read: " + p, 80); return h.text(".wb-cfg-no"); };
      assert.match(await config(rel + "/nothing.json"), /nothing\.json cannot be read\. Check the folder and the name/u);
      assert.match(await config("C:\\Users\\me\\config.json"), /is outside this checkout/u);
      assert.match(await config(rel + "/config.json"), /^The JSON of this file is broken/u);
      assert.match(await config(rel + "/lacks/config.json"), /^Core does not accept this config .* Press “Make the plan” to see which item it is\.$/u);
      // The plan names the item; nothing about size or money is made up where Core counted nothing.
      await wbPlanNow(h);
      await h.until("document.activeElement.id === 'wb-2-title'", "the plan comes into sight", 40);
      assert.match(await h.text("#wb-2 .wb-issues.block li"), /^budgetUsd in the config is not right · config ?A number without quotes, such as 5\.$/u);
      assert.equal(await h.eval("document.querySelectorAll('#wb-2 .rates').length"), 0);
      assert.equal(await h.text("#wb-3-title"), "No cost worked out yet");
      assert.doesNotMatch(await h.text("#wb-3"), /\$|—/u);
      // A tape without one tutor's lines: what is missing, by the keys this plan looks for.
      assert.equal(await config(rel + "/two.json"), null);
      await h.pick("#wb-f-out", rel + "/out");
      await wbPlanNow(h);
      assert.match(await h.text("#wb-2 .wb-issues.block li"), /^the tape lacks a conversation to run · tape/u);
      assert.ok((await h.call(() => [...document.querySelectorAll("#wb-2 .wb-keys span")].map(s => s.textContent))).includes("synthetic-tiles/en/tiles-b"));
      saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
    });
  });
});
