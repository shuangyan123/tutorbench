// Evaluation protocols in the new evaluation, in a real browser (OBS-002 B9-B, app/23-protocols.js): Chrome or Chromium
// over CDP, synthetic material only (the page's own sample from file://, the website's demo copy, and the page served
// by the local helper over this checkout). No model is called and no paid API is reached.
//
// - The protocol is chosen at the head of the new evaluation: no new rail entry, Premium's three ways in unchanged, and
//   a table that says how each protocol counts (its own unit, denominators, scores, states and eligibility).
// - TutorEval, with no contract yet, is a labelled interaction prototype: no request leaves the page when it is chosen
//   or used (with the helper behind the page, only the page's own background poll goes on), nothing in it says a state
//   was checked, every fact a contract would give says "no contract yet", and it has no plan, confirm or start control.
// - The address names the protocol; a switch withdraws every confirmation; Premium's setup survives the trip.
// - No sideways scroll from 320 to 3840 px, both protocols, both languages; no hover repeats what is visible.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job, after
// `npm run build`.
/* global document, Event, neNow, neProto, setTimeout, spOwnsDrop, st, wbState, window */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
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

// Every request the page makes, any scheme, in order: { method, url }.
async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, origin = null } = {}, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [], requests = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent") {
        requests.push({ method: m.params.request.method, url: m.params.request.url });
        if (!local(m.params.request.url)) external.push(m.params.request.url);
      }
      return false;
    }, "requests", 600000).promise.catch(() => {});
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
      page, errors, requests,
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
      fill: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(150);
      },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      until: async (fn, label, tries = 80, args = []) => {
        for (let i = 0; i < tries; i++) { if (await page.call(fn, ...args)) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

// What the prototype holds: its controls, what they can do, and what it says.
const protoFacts = () => {
  const box = document.getElementById("new-eval");
  const buttons = [...box.querySelectorAll("button")].filter(b => !b.closest("#wb-alert")).map(b => (b.classList.contains("pr-opt") ? "pr-opt:" + b.dataset.proto : b.className));
  const inputs = [...box.querySelectorAll("input, select, textarea")].map(n => [n.id, n.type, n.disabled]);
  const lists = [...box.querySelectorAll(".tp-list")].map(tb => [tb.id, [...tb.querySelectorAll("tbody td")].map(td => td.textContent.trim())]);
  const plates = [...box.querySelectorAll(".tp-plate")].map(s => [s.id, s.querySelector(".tp-tag") ? s.querySelector(".tp-tag").textContent : null]);
  return {
    buttons, inputs, lists, plates, banner: (document.getElementById("tp-banner") || {}).textContent || null,
    premium: ["ne-1", "ne-live", "ne-sum", "ne-make", "wb-2", "wb-3", "wb-4", "wb-5", "sp-sum", "ne-pre"].filter(id => document.getElementById(id)),
    marks: box.querySelectorAll(".ne-pre-s, .sy-state, .dr-state, .wb-cmd").length,
    text: box.textContent.replace(/\s+/gu, " "),
  };
};

test("the protocol is chosen inside the new evaluation: no new rail entry, Premium's ways in unchanged, a table of how each counts", async () => {
  await withPage({}, async h => {
    await h.sample();
    // The rail as Phase A drew it (B-1 to B-8): a protocol is an item of the catalogue, never an entry of its own.
    const rail = ["desk", "new", "catalogue", "workbench", "checks", "quota", "overview", "compare", "runs", "calibration", "probes", "instruments"];
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].map(b => b.dataset.view)"), rail);
    await h.click('.rail-item[data-view="new"]');
    assert.equal(await h.eval("location.hash"), "#new");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].map(b => b.dataset.view)"), rail, "the rail is as it was");
    assert.equal(await h.eval("[...document.querySelectorAll('#rail-list .rail-item')].some(b => /tutoreval/i.test(b.textContent + b.dataset.view))"), false, "no rail entry for a protocol");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#pr-choose .pr-opt')].map(b => [b.dataset.proto, b.getAttribute('aria-pressed')])"), [["premium", "true"], ["tutoreval", "false"]]);
    assert.equal(await h.text("#pr-choose-k"), "Evaluation protocol");
    assert.match(await h.text('.pr-opt[data-proto="premium"]'), /Premium set.*Multi-turn conversations · counted in conversations.*On Core's contracts/u);
    assert.match(await h.text('.pr-opt[data-proto="tutoreval"]'), /TutorEval.*Single-turn responses · counted in case runs.*Interaction prototype · awaiting the B9-A contract/u);
    // Premium's three ways in, its Plate I and its live plates, as before.
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ne-mode')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed')])"), [["quick", "true"], ["full", "false"], ["import", "false"]]);
    assert.equal(await h.eval("!!document.getElementById('ne-1') && !!document.getElementById('ne-live') && !!document.getElementById('wb-2')"), true);
    assert.equal(await h.eval("!!document.getElementById('tp-banner')"), false);
    // How each protocol counts: closed at first, one column each, every aspect in both.
    assert.equal(await h.eval("document.getElementById('pr-table').open"), false);
    await h.click("#pr-table > summary");
    const table = await h.eval(`(() => { const t = document.querySelector("#pr-table table");
      return { head: [...t.querySelectorAll("thead th")].map(n => n.textContent), rows: [...t.querySelectorAll("tbody tr")].map(r => [r.dataset.row, ...[...r.querySelectorAll("td")].map(d => d.dataset.proto + "=" + (d.textContent.trim() ? "ok" : "blank"))]) }; })()`);
    assert.deepEqual(table.head, ["Aspect", "Premium set", "TutorEval"]);
    assert.deepEqual(table.rows.map(r => r[0]), ["unit", "den", "score", "items", "run", "elig", "exec", "contract"]);
    for (const r of table.rows) assert.deepEqual(r.slice(1), ["premium=ok", "tutoreval=ok"], r[0]);
    const tx = await h.text("#pr-table");
    assert.match(tx, /never converted, never added, never put on one axis/u);
    assert.match(tx, /one multi-turn conversation/u);
    assert.match(tx, /one case run \(one run of one case; the corpus sets how many runs each case has\)/u);
    assert.match(tx, /the score is unavailable, never 0/u);
    assert.match(tx, /B4-CORE · B5-A · N9-A · B6-A · B6-R05 · B7-A · B8-A/u);
    assert.match(await h.text('#pr-table tr[data-row="run"] td[data-proto="tutoreval"]'), /^no contract yet/u);
    assert.match(tx, /Sources: Premium set: tools\/premium-dashboard\/B4-CORE\.zh-CN\.md/u);
    // Its open state lasts through a redraw.
    await h.click('.ne-mode[data-mode="full"]');
    assert.equal(await h.eval("document.getElementById('pr-table').open"), true);
  });
});

test("TutorEval is a labelled prototype: it reads nothing, asks nothing, says nothing was checked and offers no way to run", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.eval("setView('new'); true");
      await sleep(300);
      const before = h.requests.length;
      await h.click('.pr-opt[data-proto="tutoreval"]');
      assert.equal(await h.eval("location.hash"), "#new?proto=tutoreval");
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#pr-choose .pr-opt')].map(b => b.getAttribute('aria-pressed'))"), ["false", "true"]);
      const f = await h.call(protoFacts);
      // Labelled as a prototype, everywhere.
      assert.match(f.banner, lang === "en" ? /Interaction prototype · cannot run.*no formal contract yet \(Codex's B9-A is awaited\).*nothing is read, nothing is asked of the local helper or Core, no plan is made, and nothing can be confirmed or started/u
        : /交互原型 · 不可执行.*还没有正式契约（等待 Codex 的 B9-A）.*不读取任何文件，不向本机助手或 Core 发请求，不生成计划，也不能确认或启动/u);
      assert.deepEqual(f.plates.map(p => p[0]), ["tp-1", "tp-2", "tp-3", "tp-4", "tp-5"]);
      for (const [, tag] of f.plates) assert.equal(tag, lang === "en" ? "Prototype · not wired" : "原型 · 未接入");
      assert.equal(await h.text(".tp-mode .ne-mode-name"), lang === "en" ? "Replay frozen responses" : "重放冻结回应");
      // None of Premium's plates, plan, confirmation, run, command or pre-run check; no state mark of Core's.
      assert.deepEqual(f.premium, []);
      assert.equal(f.marks, 0);
      // The only buttons choose the protocol; the few controls change the drawing only, and the corpus list is shut.
      assert.deepEqual(f.buttons, ["pr-opt:premium", "pr-opt:tutoreval"]);
      assert.deepEqual(f.inputs, [["tp-corpus", "select-one", true], ...["all_available", "explicit_cases", "available_limit", "explicit_cases_limit"].map(v => ["tp-select-" + v, "radio", false]),
        ["tp-full", "checkbox", false], ["tp-locale-en", "radio", false], ["tp-locale-zh-CN", "radio", false]]);
      // Every fact a contract would give says so, never blank, never 0, never a state.
      const none = lang === "en" ? "No contract yet" : "契约未提供";
      assert.deepEqual(f.lists.map(([id, cells]) => [id, cells.length, cells.every(c => c === none)]), [["tp-plan", 7, true], ["tp-calls", 3, true], ["tp-checks", 8, true], ["tp-run", 5, true]]);
      assert.equal(await h.text('#tp-sum dd:nth-of-type(4)'), none, "size: no contract yet");
      assert.doesNotMatch(f.text, lang === "en" ? /\bverified\b|✓|\$0\b|\b0 calls\b/u : /已核验|核验通过|✓|\$0\b|0 次调用/u);
      assert.match(f.text, lang === "en" ? /There is no “Make the plan” here/u : /这里没有「生成计划」/u);
      assert.match(f.text, lang === "en" ? /There is no confirmation box and no start button here/u : /这里没有确认框，也没有启动按钮/u);
      // The choices change the drawing and nothing else.
      await h.click("#tp-select-explicit_cases_limit");
      assert.equal(await h.eval("!!document.querySelector('#tp-1 [data-row=cases]') && !!document.getElementById('tp-limit')"), true);
      await h.fill("#tp-limit", "3");
      await h.click("#tp-full");
      await h.click("#tp-locale-zh-CN");
      const sum = await h.text("#tp-sum");
      assert.match(sum, lang === "en" ? /Named cases, then the first n \(n = 3\)/u : /指定后再取前 n 个（n = 3）/u);
      assert.match(sum, lang === "en" ? /Complete corpus\s*required/u : /完整语料\s*要求/u);
      assert.match(sum, /zh-CN/u);
      assert.equal(await h.eval("location.hash"), "#new?proto=tutoreval", "the prototype's choices stay out of the address");
      await h.click("#tp-select-all_available");
      assert.equal(await h.eval("!!document.getElementById('tp-limit')"), false);
      await sleep(300);
      assert.deepEqual(h.requests.slice(before), [], "no request of any kind while TutorEval is chosen and used");
      // A spec dropped on the view is not the import's: the prototype reads nothing.
      await h.eval("st.ne.mode = 'import'; true");
      assert.equal(await h.call(() => spOwnsDrop()), false);
      await h.eval("st.ne.mode = 'quick'; true");
    });
  }
});

test("the address names the protocol, a switch withdraws every confirmation, and Premium's setup survives the trip", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("location.hash = '#new?proto=tutoreval'; true");
    await h.until(() => !!document.getElementById("tp-banner"), "a link opens the prototype");
    assert.equal(await h.call(() => neProto()), "tutoreval");
    // Back to Premium, then its full evaluation, with a confirmation held on a plan.
    await h.click('.pr-opt[data-proto="premium"]');
    assert.equal(await h.eval("location.hash"), "#new");
    await h.click('.ne-mode[data-mode="full"]');
    assert.equal(await h.eval("location.hash"), "#new?mode=full");
    const batch = await h.call(() => neNow().batchId);
    const gen = await h.call(() => { const w = wbState(); w.plans[0].confirm = { at: 1 }; return w.formGen; });
    await h.click('.pr-opt[data-proto="tutoreval"]');
    assert.equal(await h.eval("location.hash"), "#new?mode=full&proto=tutoreval");
    assert.deepEqual(await h.call(() => { const w = wbState(); return [w.plans.every(p => p.confirm === null), w.formGen]; }), [true, gen + 1], "the switch withdrew the confirmation");
    // A link to Premium's full evaluation (the address is replaced, never stacked) returns to it, its batch as it was.
    await h.eval("location.hash = '#new?mode=full'; true");
    await h.until(() => !document.getElementById("tp-banner") && !!document.getElementById("ne-1"), "back to Premium");
    assert.equal(await h.eval("location.hash"), "#new?mode=full");
    assert.equal(await h.eval("document.querySelector('.ne-mode[aria-pressed=true]').dataset.mode"), "full");
    assert.equal(await h.call(() => neNow().batchId), batch);
    // Naming the same protocol again changes nothing; an unknown one is Premium.
    const g2 = await h.call(() => wbState().formGen);
    await h.eval("location.hash = '#new?mode=full&proto=premium'; true");
    await sleep(400);
    assert.equal(await h.call(() => wbState().formGen), g2);
    await h.eval("location.hash = '#new?proto=nope'; true");
    await sleep(400);
    assert.equal(await h.call(() => neProto()), "premium");
    assert.equal(await h.call(() => st.ne.proto), "premium", "an unknown protocol is never held");
    assert.equal(await h.eval("location.hash"), "#new", "nor written back (the link named no way in: the quick test)");
    assert.equal(await h.eval("!!document.getElementById('ne-1')"), true);
  });
});

test("the website's demo copy shows the same choice and the same prototype, and asks for nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "protocols-demo-"));
  try {
    writeDemo(dir);
    await withPage({ url: pathToFileURL(join(dir, "index.html")).href }, async h => {
      await h.until(() => !!st.dataset, "the demo opens on its sample", 120);
      await h.eval("setView('new'); true");
      await sleep(300);
      const before = h.requests.length;
      await h.click('.pr-opt[data-proto="tutoreval"]');
      const f = await h.call(protoFacts);
      assert.ok(f.banner, "the prototype");
      assert.deepEqual(f.buttons, ["pr-opt:premium", "pr-opt:tutoreval"]);
      assert.deepEqual(f.premium, []);
      await sleep(300);
      assert.deepEqual(h.requests.slice(before), []);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with the helper behind the page, the prototype adds no request: only the page's own background poll goes on", async t => {
  if (!existsSync(join(repo, "dist/src/premium/plan-contract.js"))) { t.skip("needs npm run build"); return; }
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen(), origin = url.replace(/\/$/u, "");
  try {
    await withPage({ url, origin }, async h => {
      await h.until(() => !!wbState().helper, "the helper answers", 120);
      await h.eval("location.hash = '#new'; true");
      await h.until(() => !!document.getElementById("ne-1"), "Premium's new evaluation");
      await sleep(1500);
      const before = h.requests.length;
      await h.click('.pr-opt[data-proto="tutoreval"]');
      await h.click("#tp-select-available_limit");
      await h.fill("#tp-limit", "2");
      await h.click("#tp-locale-zh-CN");
      // Long enough for the poll (2.5 s) to come round at least once.
      await sleep(3500);
      const after = h.requests.slice(before).map(r => [r.method, r.url.slice(origin.length).replace(/\?.*$/u, "")]);
      const POLL = new Set(["/api/hello", "/api/run", "/api/progress", "/api/stop", "/api/version"]);
      assert.deepEqual(after.filter(([m, p]) => m !== "GET" || !POLL.has(p)), [], "nothing but the background poll");
      // The recorder sees the page's helper calls: Premium's own read of the materials came before the switch.
      assert.ok(h.requests.slice(0, before).some(r => r.method === "POST" && r.url === origin + "/api/materials"), "the helper's calls are recorded");
      assert.ok(await h.eval("!!wbState().helper"), "the helper is still followed");
      assert.equal(await h.eval("!!document.getElementById('tp-banner') && !document.getElementById('ne-live')"), true);
      assert.equal(await h.eval("document.getElementById('tp-running').hidden"), true, "no Premium run in progress");
    });
  } finally {
    await wb.close();
  }
});

test("no width from 320 to 3840 px scrolls sideways for either protocol, and no hover repeats what is visible", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.eval("setView('new'); true");
      const found = [];
      for (const proto of ["premium", "tutoreval"]) {
        await h.click(`.pr-opt[data-proto="${proto}"]`);
        await h.eval("document.getElementById('pr-table').open = true; true");
        if (proto === "tutoreval") { await h.click("#tp-select-explicit_cases_limit"); }
        for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1440, 900], [1366, 768], [1024, 768], [720, 900], [390, 844], [320, 640]]) {
          await h.page.viewport(width, height);
          await sleep(180);
          const r = await h.call(() => {
            const out = { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cards: null, beside: null };
            const cards = [...document.querySelectorAll(".pr-opt")].map(n => n.getBoundingClientRect());
            out.cards = cards.length === 2 && cards[1].top === cards[0].top ? "row" : "stack";
            const f = document.querySelector("#tp-1 .ne-form"), s = document.getElementById("tp-sum");
            if (f && s) out.beside = s.getBoundingClientRect().left >= f.getBoundingClientRect().right;
            return out;
          });
          if (r.over > 0) found.push(`${lang} ${proto} ${width}px: ${r.over}px sideways`);
          if (width >= 1024 && r.cards !== "row") found.push(`${lang} ${proto} ${width}px: protocol cards not side by side`);
          if (width <= 390 && r.cards !== "stack") found.push(`${lang} ${proto} ${width}px: protocol cards squeezed side by side`);
          if (proto === "tutoreval" && width >= 1366 && r.beside !== true) found.push(`${lang} ${width}px: prototype summary not beside the form`);
        }
        await h.page.viewport(1440, 900);
        await sleep(150);
      }
      assert.deepEqual(found, []);
      const bad = await h.call(() => {
        const sq = s => (s || "").replace(/\s+/gu, " ").trim().toLowerCase(), out = [];
        for (const n of document.querySelectorAll("#new-eval [data-tip]")) if (n.getClientRects().length && sq(n.textContent).includes(sq(n.getAttribute("data-tip")))) out.push(n.getAttribute("data-tip"));
        const h1 = sq(document.getElementById("view-title").textContent);
        for (const x of document.querySelectorAll("#new-eval h2, #new-eval h3")) if (sq(x.textContent) === h1) out.push("heading " + h1);
        // A word missing from the list shows as its key.
        for (const x of document.querySelectorAll("#new-eval *")) if (!x.children.length && /^(pr|tp)[A-Z]\w*$/u.test(x.textContent.trim())) out.push("key " + x.textContent.trim());
        return out;
      });
      assert.deepEqual(bad, [], lang);
    });
  }
});
