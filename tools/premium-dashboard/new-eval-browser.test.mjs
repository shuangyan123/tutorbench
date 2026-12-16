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
/* global document, Event, setTimeout, window */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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
      until: async (expr, label, tries = 80) => {
        for (let i = 0; i < tries; i++) { if (await page.evaluate(expr)) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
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
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ne-mode')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed')])"), [["quick", "true"], ["full", "false"]]);
    const q = await h.eval(`(() => { const d = neNow(), rows = [...document.querySelectorAll("#ne-1 .ne-row > .ne-k")].map(n => n.textContent);
      return { rows, tutors: [...document.querySelectorAll("input[name=ne-tutor]")].map(i => [i.value, i.checked]), cards: [...document.querySelectorAll("input[name=ne-card]")].map(i => [i.value, i.checked]),
        langs: [...document.querySelectorAll("input[name=ne-lang]")].map(i => [i.value, i.checked]), repeats: document.getElementById("ne-repeats").value, out: d.out, batch: d.batchId }; })()`);
    for (const k of ["Config", "Tutors", "Cards folder", "Card", "Languages", "Repeats", "Run", "Eligibility", "Student", "Judge panel", "Scoring contract", "Prices", "Budget"]) assert.ok(q.rows.includes(k), "a row: " + k);
    assert.deepEqual(q.tutors, [["tiles", true], ["tiles-b", false]], "one tutor, the config's first");
    assert.deepEqual(q.cards, [["synthetic-tiles", true]], "one card, from the plans Core wrote over this folder");
    assert.deepEqual(q.langs, [["en", true], ["zh-CN", false]], "one language, the config's first");
    assert.equal(q.repeats, "1");
    assert.equal(q.out, "runs/quick", "a quick test keeps its own ledger");
    assert.match(q.batch, /^synthetic-workbench-quick-\d{8}-\d{4}$/u, "and its own batch");
    assert.match(await h.text("#ne-k-elig + .ne-v"), /^Exploratory · not research evidence/u);
    assert.match(await h.text("#ne-k-mode + .ne-v"), /^Offline replay/u);
    // What the config fixes, as the config says it, and the words that it is not changed here.
    const fixed = await h.text(".ne-fixed-box");
    for (const v of ["learner", "DeepSeek-V4.1-Flash", "j1", "j2", "j3", "alternate1", "synthetic-panel-v1", "mock-prices-v1", "$2.00"]) assert.ok(fixed.includes(v), "fixed: " + v);
    assert.match(fixed, /neither changes nor replaces/u);
    // The summary counts positions as the page sees them and lists every change to the config, before and after.
    assert.match(await h.text("#ne-sum .ne-facts"), /1 tutors × 1 cards × 1 languages × 1 = 1 positions/u);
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
    assert.match(await h.text("#ne-sum .ne-facts"), /1 tutors × 1 cards × 1 languages × 3 = 3 positions/u);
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
      "ne-budgetUsd", "ne-reserveUsd", "ne-hardCapUsd", "ne-tape"]) assert.ok(await h.eval(`!!document.getElementById(${JSON.stringify(id)})`), "a control: " + id);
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
    // Plates II to V: the plan, its money, the confirmation, the run; the run command waits for the confirmation.
    for (const id of ["wb-2", "wb-3", "wb-4", "wb-5"]) assert.ok(await h.eval(`!!document.getElementById(${JSON.stringify(id)})`), id);
    assert.match(await h.text("#wb-2 .wb-cmds"), /Confirm the plan on Plate IV first/u);
    assert.match(await h.text("#wb-5 .wb-manual"), /Confirm the plan on Plate IV first/u);
    assert.equal(await h.eval("document.querySelectorAll('#wb-4 .ne-rev input[type=checkbox]').length"), 4, "four points to tick");
    assert.equal(await h.eval("document.getElementById('ne-confirm').disabled"), true);
    for (const k of ["size", "money", "issues"]) await h.click("#ne-rev-" + k);
    assert.equal(await h.eval("document.getElementById('ne-confirm').disabled"), true, "every point, not three");
    await h.click("#ne-rev-versions");
    assert.match(await h.text("#wb-4"), /config sha256:[0-9a-f]{12}… · matches this setup/u);
    assert.match(await h.text("#wb-4 .ne-auth"), /needing no authorization/u);
    await h.click("#ne-confirm");
    assert.match(await h.text("#wb-4 .ne-confirm-row"), /^Confirmed · /u);
    assert.match(await h.text("#wb-5 .wb-manual"), /'--workbench'/u, "confirmed, the run command is given");
    // A change: the plan stays readable as the plan of the earlier setup, the confirmation is withdrawn, the run held.
    await h.fill("#ne-repeats", "13");
    assert.ok(await h.eval("!!document.querySelector('#wb-2 .ne-stale') && document.getElementById('wb-2').classList.contains('ne-old')"));
    assert.match(await h.text("#wb-5 .wb-manual"), /The setup changed: plan it again first/u);
    assert.doesNotMatch(await h.text("#wb-5 .wb-manual"), /'--workbench'/u);
    assert.equal(await h.eval("neNow().confirm"), null);
    // Going back to the same setup makes the plan current again, but the confirmation is not given back.
    await h.fill("#ne-repeats", "12");
    assert.equal(await h.eval("!!document.querySelector('#wb-2 .ne-stale')"), false);
    assert.equal(await h.eval("document.getElementById('ne-confirm').disabled"), true);
    assert.match(await h.text("#wb-5 .wb-manual"), /Confirm the plan on Plate IV first/u);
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
  const src = readFileSync(join(here, "app/18-new-eval.js"), "utf8");
  // Every literal key the view asks for (keys built from a value, like neMode_ + mode, are listed with their values).
  const keys = new Set([...src.matchAll(/\bt\("([A-Za-z]\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  for (const k of ["neMode_quick", "neMode_full", "neModeLine_quick", "neModeLine_full", "neKind_quick", "neKind_full", "nePlanFrom_quick", "nePlanFrom_full", "neAuthNone", "neAuthNoneFile",
    "neAdjust", "neAdvanced", "neOutQuickTip", "neOutTip", "neEligQuickShort", "neEligFullShort", "neLockNote", "neLockFromPlans", "neFoundSample", "neFoundFile", "neFixedQuick",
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

// The page served by the helper over this checkout: Core plans, the page confirms, Core runs an offline replay under
// the network guard. Everything it writes goes under runs/ (ignored by Git) and is removed afterwards.
test("with the helper: Core plans a quick test, the run waits for the confirmation, runs to the end, and a change holds it", { timeout: 240000 }, async t => {
  if (!existsSync(join(repo, "dist/src/premium/planning.js"))) { t.skip("needs npm run build"); return; }
  const { createWorkbench } = await import("./workbench-server.mjs");
  const out = "runs/new-eval-browser-" + process.pid;
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  const origin = url.replace(/\/$/u, "");
  const written = [];
  try {
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until("!!(st.wb && st.wb.suggest && st.wb.helper.hello) && !!document.querySelector('#ne-config option[value=\"examples/premium/config.json\"]') && neNow().seeded", "the helper's configs", 120);
      // Only premium configs are offered; other files named config are counted, not listed.
      const options = await h.eval("[...document.querySelectorAll('#ne-config option')].map(o => o.value).filter(Boolean)");
      assert.ok(options.includes("examples/premium/config.json"));
      assert.ok(!options.some(o => /tsconfig/u.test(o)), "tsconfig.json is not offered");
      await h.until("neNow().cardId === 'synthetic-tiles' && !!neNow().tape", "the card from cards.lock.json and the tape");
      assert.match(await h.text("#ne-k-cards + .ne-v"), /1 listed · rules 1\.0\.0 \(cards\.lock\.json/u);
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", out);
      assert.equal(await h.eval("document.getElementById('ne-make').disabled"), false);
      written.push(await h.eval("neBuild(neNow()).path"));
      await h.click("#ne-make");
      await h.until("!!neNow().plan", "Core's plan", 200);
      const p = await h.eval("(() => { const e = neNow().plan; return { v: e.coreVerified, status: e.plan.status, jobs: e.plan.counts.jobs, n: e.plan.counts.new, batch: e.plan.batchId, tutors: e.plan.tutors.map(x => x.id), langs: e.plan.languages, repeats: e.plan.repeats, cards: e.plan.cards.map(c => c.id), mode: e.plan.mode, auth: e.plan.command.executionRequiresAuthorization }; })()");
      assert.deepEqual(p, { v: true, status: p.status, jobs: 1, n: 1, batch: await h.eval("neNow().batchId"), tutors: ["tiles"], langs: ["en"], repeats: 1, cards: ["synthetic-tiles"], mode: "offline_replay", auth: false });
      assert.notEqual(p.status, "blocked");
      // The page's fingerprint of the config it had the helper write is the one Core recorded.
      assert.match(await h.text("#wb-4"), /matches this setup/u);
      // Planned is not confirmed: nothing to start yet, and the reason is said.
      assert.equal(await h.eval("!!document.querySelector('#wb-5 .wb-actions .btn-primary')"), false);
      assert.match(await h.text("#wb-5 .wb-hold"), /Confirm the plan on Plate IV first/u);
      await h.click("#ne-confirm");
      assert.match(await h.text("#wb-5 .wb-actions .btn-primary"), /^Start offline run$/u);
      await h.click("#wb-5 .wb-actions .btn-primary");
      await h.until("st.wb.live && st.wb.live.state && st.wb.live.state.phase === 'complete' && st.wb.run.state === 'exited'", "the run's end", 300);
      assert.deepEqual(await h.eval("[st.wb.run.exitCode, st.wb.live.state.latest.jobsDone, st.wb.live.state.latest.jobsTotal]"), [0, 1, 1]);
      // The plan is the workbench's too: one list of plans, one run.
      await h.eval("setView('workbench'); true");
      assert.ok((await h.eval("st.wb.plans.map(p => p.path).join('|')")).includes("Quick test · 1"));
      assert.ok((await h.text("#wb-2")).includes(p.batch), "the workbench shows the quick test's plan");
      await h.eval("setView('new'); true");
      await sleep(200);
      // A change: the plan is the earlier setup's, the confirmation withdrawn, the run held.
      await h.fill("#ne-repeats", "2");
      assert.ok(await h.eval("!!document.querySelector('#wb-2 .ne-stale')"));
      assert.equal(await h.eval("neNow().confirm"), null);
      assert.match(await h.text("#wb-5"), /The setup changed: plan it again first/u);
      // A full evaluation's budget, hard cap and purpose reach Core as set.
      await h.click('.ne-mode[data-mode="full"]');
      await h.until("neNow().seeded && neNow().filled && !!neNow().tape", "the full evaluation's setup");
      await h.fill("#ne-budgetUsd", "0.5");
      await h.fill("#ne-hardCapUsd", "0.6");
      await h.fill("#ne-purpose", "Observatory browser test (synthetic)");
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", out);
      await h.fill("#ne-adv-batchId", "new-eval-browser-" + process.pid);
      written.push(await h.eval("neBuild(neNow()).path"));
      await h.click("#ne-make");
      await h.until("!!neNow().plan", "Core's plan of the full evaluation", 200);
      const f = await h.eval("(() => { const e = neNow().plan.plan; return [e.budget.budgetUsd, e.budget.hardCapUsd, e.counts.jobs, e.languages, e.cards.length]; })()");
      assert.deepEqual(f, [0.5, 0.6, 2, ["en", "zh-CN"], 1]);
      const cfg = JSON.parse(readFileSync(join(repo, written[1]), "utf8"));
      assert.equal(cfg.purpose, "Observatory browser test (synthetic)");
      assert.equal(cfg.student.id, "learner", "the student as the config has it");
      assert.deepEqual(cfg.judges.map(j => j.id), ["j1", "j2", "j3"], "the panel as the config has it");
    });
  } finally {
    await wb.close();
    rmSync(join(repo, out), { recursive: true, force: true });
    for (const p of written) if (p && p.startsWith("runs/workbench/configs/")) rmSync(join(repo, p), { force: true });
    const dir = join(repo, "runs/workbench/configs");
    if (existsSync(dir) && !readdirSync(dir).length) rmSync(dir, { recursive: true, force: true });
  }
});
