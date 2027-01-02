// The Observatory's frame in a real browser (OBS-002 B-1): the rail of views, the page bar, scrolling, the drawer on
// phones and the first paint. Chrome or Chromium over CDP (the transport of find-browser.test.mjs and the website's hit
// test), the page from file://, the synthetic sample only.
//
// - The rail stays on screen on a page over 13,000 px tall: one click changes the view from anywhere, coming back puts
//   the view where it was, back to the top works, and new data starts every view at its top.
// - The rail folds and unfolds, keeps the choice, and folded gives the plates its width.
// - Keyboard and screen readers: the skip link, the rail in Tab order, the open view marked, the drawer on phones and
//   the conversation dialog keeping and giving back the focus.
// - Quick find still lands on a batch and a run id; links wait for their data; the back button still works.
// - The first paint is the final layout (no layout shift), with and without the website's demo mode, and no width
//   from 320 to 3840 px scrolls sideways.
// - B-1R: the section rail at the right edge (one dash per plate, long jumps not animated, follows the scroll, keyboard,
//   leaves the address and the kept places alone), Settings (a dialog at the rail's foot; what stops work shows outside
//   it too; diagnostics leave the checkout's path out unless asked), no hover text that repeats what is on screen, no
//   body heading that repeats the view's name, and technical details folded without losing a value.
// - B1R-UX-08: the batch list, the calls list and the undecided decision points on shared columns (one left edge per
//   text column, one right edge per figure column, tabular digits, an empty cell for a missing field, no value lost,
//   no sideways scroll from 1920 to 960 px), and a batch's calls opened by mouse, keyboard and link.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global allNotes, CanvasRenderingContext2D, casePicks, ClipboardEvent, DataTransfer, document, drawKeep, Event, File, getComputedStyle, GLASS, HEADS, kindOf, leakSpots, loadFiles, loadSampleScripts, localStorage, navigator, openRun, paintPlant, render, ROOM, SEEN, setTimeout, setView, st, Storage, structuredClone, textBox, views, window */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { pressOn } from "./browser-press.mjs";
import { writeDemo } from "./demo-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const KEYS = { ArrowLeft: ["ArrowLeft", 37], ArrowDown: ["ArrowDown", 40], Tab: ["Tab", 9], Enter: ["Enter", 13, "\r"], Escape: ["Escape", 27], End: ["End", 35] };
// Layout shifts from the first byte on, as Chrome reports them (shifts right after a click or a key do not count).
const CLS_PROBE = `globalThis.__shifts = [];
try { new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) globalThis.__shifts.push(e.value); })
  .observe({ type: "layout-shift", buffered: true }); } catch {}`;

async function withPage({ width = 1280, height = 900, lang = "en", url = PAGE, probe = false } = {}, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [];
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent" && !/^(file|data|blob):/u.test(m.params.request.url)) external.push(m.params.request.url);
      return false;
    }, "requests", 600000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 600000).promise.catch(() => {});
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-lang", ${JSON.stringify(lang)}); } catch {}` });
    if (probe) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLS_PROBE });
    // The page left behind is marked, so the wait is for the new one, not the one still on screen.
    const open = async target => {
      await page.evaluate("globalThis.__left = true").catch(() => {});
      await page.send("Page.navigate", { url: target });
      for (let i = 0; i < 100 && !(await page.evaluate("!globalThis.__left && document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
      await sleep(100);
    };
    await open(url);
    const h = {
      page, browser, external, errors, open,
      eval: expr => page.evaluate(expr),
      key: async (name, shift) => {
        const [key, vk, text] = KEYS[name];
        const modifiers = shift ? 8 : 0;
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: vk, text, modifiers });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: vk, modifiers });
        await page.drawn();
        await sleep(120);
      },
      // Clicks the middle of the element with the mouse, as a person would; says whether it was on screen.
      click: async selector => {
        const r = await page.call(s => {
          const n = document.querySelector(s);
          if (!n) return null;
          const b = n.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2, inView: b.width > 0 && b.top >= 0 && b.bottom <= window.innerHeight };
        }, selector);
        assert.ok(r, "on the page: " + selector);
        assert.ok(r.inView, "on screen: " + selector);
        await page.click(r.x, r.y);
        await page.drawn();
        await sleep(200);
        return r;
      },
      // The list of plates opens from one dot at the right edge while the mouse is on it.
      plates: async () => {
        const r = await page.call(() => { const b = document.getElementById("secnav-dot").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width }; });
        assert.ok(r.w > 0, "the dot is on screen");
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y });
        await sleep(260);
      },
      // The sample button, pressed in the page, and the wait until the sample is open.
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      until: async (expr, label) => {
        for (let i = 0; i < 50; i++) { if (await page.evaluate(expr)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
const railItem = v => `.rail-item[data-view="${v}"]`;
// The page's own views are a few screens tall with the sample. A runs folder can make one far taller, so here each plate of
// the calibration view stands on a tall sheet: over 13,000 px in all.
const TALL = `document.styleSheets[0].insertRule('#calibration > section.sec, #plates section.sec { min-height: 2000px; }', 0); true`;

test("on a page over 13,000 px the rail stays on screen: one click changes the view, coming back restores the place", async () => {
  await withPage({ width: 1024, height: 768 }, async h => {
    await h.sample();
    await h.eval(TALL);
    await h.click(railItem("calibration"));
    const height = await h.eval("document.documentElement.scrollHeight");
    assert.ok(height > 13000, "the page is " + height + " px tall");
    await h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
    await h.eval("window.scrollTo(0, document.documentElement.scrollHeight); true");
    await sleep(150);
    const bottom = await h.eval("window.scrollY");
    assert.ok(bottom > 12000);
    assert.equal(await h.eval("document.getElementById('totop').classList.contains('on')"), true, "back to the top is offered");

    const r = await h.click(railItem("overview"));
    assert.ok(r.inView, "the rail is on screen at the bottom of the page");
    assert.deepEqual(await h.eval("[st.view, document.getElementById('view-title').textContent, window.scrollY]"), ["overview", "Overview", 0],
      "one click: the other view, from its top");
    assert.equal(await h.eval("document.querySelector('.rail-item[aria-current=\"page\"]').getAttribute('data-view')"), "overview");

    await h.click(railItem("calibration"));
    assert.equal(await h.eval("window.scrollY"), bottom, "coming back: where it was");
    await sleep(100);
    assert.match(await h.eval("document.getElementById('view-status').textContent"), /Calibration, back where you were/u);

    await h.click("#totop");
    await h.until("window.scrollY === 0", "the top");
    assert.equal(await h.eval("document.activeElement.id"), "view-title", "the focus starts again from the top");

    // a place two screens down, kept while another view is open
    await h.eval("window.scrollTo(0, 2 * window.innerHeight); true");
    await sleep(150);
    const two = await h.eval("window.scrollY");
    await h.click(railItem("runs"));
    assert.equal(await h.eval("window.scrollY"), 0);
    await h.click(railItem("calibration"));
    assert.equal(await h.eval("window.scrollY"), two);
    // the open view's own name again: back to its top
    await h.click(railItem("calibration"));
    await h.until("window.scrollY === 0", "the top of the open view");

    // what a view shows changes (a filter): its kept place no longer applies
    await h.eval("window.scrollTo(0, 3 * window.innerHeight); true");
    await sleep(150);
    await h.click(railItem("runs"));
    await h.eval(`st.f.lang = "en"; render(); true`);
    await h.click(railItem("calibration"));
    assert.equal(await h.eval("window.scrollY"), 0, "a filter changed: from the top");

    // new data: every view starts at its top
    await h.eval(`st.f.lang = "all"; render(); window.scrollTo(0, 4 * window.innerHeight); true`);
    await sleep(150);
    await h.click(railItem("runs"));
    await h.sample();
    assert.equal(await h.eval("window.scrollY"), 0);
    await h.click(railItem("calibration"));
    assert.equal(await h.eval("window.scrollY"), 0, "places kept for the earlier data are gone");
  });
});

// Back leads through what was looked at: a view, a chapter, a conversation. What is only picked on a view (a filter, the
// next conversation) keeps the step it is on, and a conversation put away leaves none behind.
test("Back and Forward go through views, chapters and an open conversation", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const at = () => h.eval("[st.view, st.view === 'dossier' ? st.dossier.ch : null, !document.getElementById('drawer').hidden]"), size = () => h.eval("history.length");
    const back = async (by, want, what) => { await h.eval(`history.go(${by}); true`); await h.until(`JSON.stringify([st.view, st.view === "dossier" ? st.dossier.ch : null, !document.getElementById("drawer").hidden]) === '${JSON.stringify(want)}' && !STEP.moving`, what); };
    const first = await size();
    await h.click(railItem("overview")); await h.click(railItem("runs"));
    assert.equal(await size(), first + 2, "a step for each view");
    await h.eval(`st.f.lang = "en"; render(); window.scrollTo(0, 500); true`);
    assert.equal(await size(), first + 2, "a filter stays on its step");
    await sleep(150);
    const y = await h.eval("window.scrollY");
    await h.eval(`openRun(document.querySelector("#runs [data-run]").getAttribute("data-run")); syncHash(); true`);
    await h.until("!document.getElementById('drawer').hidden", "a conversation");
    await sleep(60);
    assert.equal(await size(), first + 3);
    await h.eval("roomGo(1); syncHash(); true");
    assert.equal(await size(), first + 3, "the next one is read on the same step");
    await back(-1, ["runs", null, false], "back to the list");
    assert.deepEqual(await h.eval("[st.f.lang, window.scrollY]"), ["en", y], "as it was, where it was");
    await back(1, ["runs", null, true], "forward to the conversation");
    // Put away by hand, it is behind no longer: one step back is the view before the list.
    await h.eval("closeDrawer(); syncHash(); true");
    await h.until("!/run=/.test(location.hash) && !STEP.leaving", "the list's own address");
    await back(-1, ["overview", null, false], "back to the overview");
    await h.eval(`openDossier("premium/synthetic-pilot-02"); true`); await h.eval(`goChapter("evidence"); true`);
    assert.deepEqual(await at(), ["dossier", "evidence", false]);
    await back(-1, ["dossier", "conclusion", false], "back a chapter");
    await back(-1, ["overview", null, false], "back out of the dossier");
  });
});

test("the rail folds and unfolds, keeps the choice, and folded gives the plates its width", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    // A load opens on the desk (OBS-002 B-3); Plate I is the overview's.
    await h.click(railItem("overview"));
    const width = () => h.eval("Math.round(document.getElementById('board').getBoundingClientRect().width)");
    const state = () => h.eval("[document.documentElement.getAttribute('data-rail'), localStorage.getItem('premium-dashboard-rail'), document.getElementById('rail-fold').getAttribute('aria-expanded')]");
    assert.deepEqual(await state(), ["full", null, "true"]);
    const wide = await width();
    await h.click("#rail-fold");
    assert.deepEqual(await state(), ["compact", "compact", "false"]);
    const folded = await width();
    assert.ok(folded >= wide + 140, `Plate I widens when the rail folds: ${wide} → ${folded} px`);
    assert.deepEqual(await h.eval("[Math.round(document.getElementById('rail').getBoundingClientRect().width), document.getElementById('settings-open').getBoundingClientRect().width > 0]"),
      [52, true], "folded, the rail is a strip of marks, Settings still at its foot");
    // Folded, each view shows its mark; its name stays its accessible name and comes back on hover.
    assert.ok(await h.eval(`[...document.querySelectorAll('.rail-item')].every(b => b.querySelector('.ico') && b.querySelector('.label').getBoundingClientRect().width <= 1
      && b.textContent.trim().length > 0 && b.getAttribute('data-tip').startsWith(b.querySelector('.label').textContent))`), "folded: marks, names for screen readers and on hover");
    assert.equal(await h.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), true);
    // The next visit reads the choice before its first paint. Keeping it is the browser's part: headless Chromium now and
    // then loses a file:// page's storage over a reload (a bare page too, never over http), so the visit is given the
    // stored choice the way a browser that kept it would.
    await h.page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-rail", "compact"); } catch {}` });
    await h.open(PAGE);
    assert.deepEqual(await state(), ["compact", "compact", "false"], "the choice holds on the next visit");
    await h.click("#rail-fold");
    assert.deepEqual(await state(), ["full", "full", "true"]);
    assert.ok(await h.eval("[...document.querySelectorAll('.rail-item')].every(b => !b.hasAttribute('data-tip'))"), "open, the names are on screen: no hover repeats them");
    assert.equal(await h.eval("Math.round(document.getElementById('rail').getBoundingClientRect().width)"), 232);
    // Each name fits on one line, in both languages.
    await h.sample();
    for (const lang of ["en", "zh"]) {
      if (lang === "zh") await h.eval("document.getElementById('lang-toggle').click(); true");
      await sleep(150);
      assert.deepEqual(await h.eval(`[...document.querySelectorAll('.rail-item .label, .rail-tool .word')].filter(n => n.getClientRects().length > 1 || n.scrollWidth > n.clientWidth + 1).map(n => n.textContent)`), [],
        lang + ": a rail name wraps or is cut");
      // a folder of over a million conversations: the count is written short and the name still takes one line
      assert.deepEqual(await h.eval(`(b => { b.querySelector(".n").textContent = railCount(1234567); const l = b.querySelector(".label");
        return [b.querySelector(".n").textContent, Math.round(l.getBoundingClientRect().height) < 30]; })(document.querySelector('.rail-item[data-view="runs"]'))`),
      [lang === "zh" ? "123万" : "1M", true]);
    }
  });
});

test("keyboard: the skip link, the rail in Tab order, and the open view marked for screen readers", async () => {
  await withPage({ width: 1280, height: 900 }, async h => {
    await h.key("Tab");
    assert.equal(await h.eval("document.activeElement.id"), "skip", "the first Tab stop is the skip link");
    assert.ok(await h.eval("document.getElementById('skip').getBoundingClientRect().top >= 0"), "and it shows when focused");
    await h.key("Enter");
    assert.deepEqual(await h.eval("[document.activeElement.id, location.hash]"), ["main", ""], "it moves the focus to the content, not the address");
    await h.key("Tab");
    assert.equal(await h.eval("document.activeElement.textContent"), "Load synthetic sample", "the ways in come first in the content");
    await h.key("Enter");
    await h.until("!!st.dataset", "the sample, from the keyboard");
    assert.equal(await h.eval("document.getElementById('rail').getAttribute('aria-label')"), "Views");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.rail-group-name')].map(n => n.textContent)"), ["Research", "Run", "Results", "Reliability", "Other systems"]);
    await h.eval(`document.querySelector('${railItem("runs")}').focus(); true`);
    await h.key("Enter");
    assert.deepEqual(await h.eval("[st.view, document.activeElement.getAttribute('data-view'), document.getElementById('view-title').textContent]"), ["runs", "runs", "All conversations"],
      "Enter opens the view and the focus stays in the rail");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.rail-item[aria-current]')].map(b => [b.getAttribute('data-view'), b.getAttribute('aria-current')])"), [["runs", "page"]]);
    await sleep(100);
    assert.equal(await h.eval("document.getElementById('view-status').textContent"), "Now showing All conversations");
    await h.key("Tab");
    assert.equal(await h.eval("document.activeElement.getAttribute('data-view')"), "calibration", "Tab goes on down the rail");
    assert.match(await h.eval("document.title"), /^All conversations · /u);
  });
});

test("on a phone the rail is a drawer: it opens over an inert page, closes with Escape, and gives the focus back", async () => {
  await withPage({ width: 390, height: 844 }, async h => {
    await h.sample();
    assert.deepEqual(await h.eval("[document.documentElement.getAttribute('data-rail'), getComputedStyle(document.getElementById('rail')).display]"), ["drawer", "none"]);
    await h.click("#nav-open");
    const open = () => h.eval("[document.documentElement.classList.contains('nav-open'), document.getElementById('paper').inert, document.getElementById('nav-open').getAttribute('aria-expanded')]");
    assert.deepEqual(await open(), [true, true, "true"]);
    assert.equal(await h.eval("document.activeElement.getAttribute('data-view')"), "desk", "the focus goes to the open view's entry (a load opens on the desk)");
    await h.key("Escape");
    assert.deepEqual(await open(), [false, false, "false"]);
    assert.equal(await h.eval("document.activeElement.id"), "nav-open", "and comes back to the menu button");
    await h.click("#nav-open");
    await h.click(railItem("checks"));
    assert.deepEqual(await open(), [false, false, "false"]);
    assert.deepEqual(await h.eval("[st.view, document.activeElement.id]"), ["checks", "view-title"]);
    // wider again: the drawer form goes away by itself
    await h.page.viewport(1440, 900);
    await sleep(300);
    assert.deepEqual(await h.eval("[document.documentElement.getAttribute('data-rail'), getComputedStyle(document.getElementById('rail')).display]"), ["full", "flex"]);
  });
});

test("a conversation opens as a dialog beside the rail: the page behind it is inert, the rail is not, and the focus comes back", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.click(railItem("runs"));
    await h.eval("document.querySelector('#runs table.runs tbody tr[data-run]').focus(); true");
    await h.key("Enter");
    assert.deepEqual(await h.eval("[document.getElementById('drawer').hidden, document.activeElement.id, document.getElementById('paper').inert]"), [false, "drawer-close", true]);
    assert.deepEqual(await h.eval("[!!document.getElementById('rail').closest('[inert]'), document.getElementById('drawer').getBoundingClientRect().left >= document.getElementById('rail').getBoundingClientRect().right - 1]"),
      [false, true], "the room leaves the rail in sight and in reach");
    await h.key("Escape");
    assert.deepEqual(await h.eval("[document.getElementById('drawer').hidden, document.getElementById('paper').inert, document.activeElement.tagName]"), [true, false, "TR"],
      "closed: the page is live again and the focus is back on the row");
  });
});

test("quick find lands on a batch and on a run id from the bottom of any view", async () => {
  await withPage({}, async h => {
    await h.sample();
    const { batch, run } = await h.eval(`({ batch: st.dataset.batches.find(b => !M.isCalibrationKind(b.kind)).batchId, run: st.dataset.runs[7].runId })`);
    await h.click(railItem("instruments"));
    await h.eval("window.scrollTo(0, document.documentElement.scrollHeight); true");
    await sleep(100);
    const find = async words => {
      await h.eval("document.getElementById('find-open').click(); true");
      await h.eval(`document.getElementById('find-input').value = ${JSON.stringify(words)}; document.getElementById('find-input').dispatchEvent(new Event('input')); true`);
      await sleep(300);
    };
    await find(batch);
    await h.eval(`[...document.querySelectorAll('#find-results .find-item')].find(b => b.querySelector('.find-name').textContent === cardName(${JSON.stringify(batch)})).click(); true`);
    await sleep(200);
    assert.deepEqual(await h.eval("[st.view, st.f.batch, window.scrollY]"), ["runs", batch, 0]);
    assert.match(await h.eval("document.getElementById('source').textContent"), /Filtered/u, "the bar says the view is filtered");
    await find(run);
    await h.eval(`[...document.querySelectorAll('#find-results .find-item')].find(b => b.querySelector('.find-name').textContent === ${JSON.stringify(run)}).click(); true`);
    await sleep(300);
    assert.equal(await h.eval("document.getElementById('drawer').hidden"), false, "the conversation opens");
    assert.match(await h.eval("location.hash"), new RegExp("run=" + run.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")));
  });
});

// One view gives way to the next with a short movement, during which the browser hands every press to the page's root.
test("a press while one view gives way to the next is not lost: it ends the movement and reaches what lies under it", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    const at = await h.eval(`["overview", "runs"].map(v => (b => [b.left + 40, b.top + b.height / 2])(document.querySelector('.rail-item[data-view="' + v + '"]').getBoundingClientRect()))`);
    await h.page.click(...at[0]);
    await sleep(40);
    assert.deepEqual(await h.eval("[st.view, document.documentElement.classList.contains('turning')]"), ["overview", true], "the first press: the overview, still arriving");
    await h.page.click(...at[1]);
    await h.until("st.view === 'runs'", "the second press's view");
    assert.equal(await h.eval("document.activeElement.getAttribute('data-view')"), "runs", "the focus is where the press was");
    await h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
  });
});

test("a link waits for its data, and the back button still goes back through addresses", async () => {
  const batch = JSON.parse(readFileSync(join(here, "sample", "sample-data.js"), "utf8").replace(/^[^{]*/u, "").replace(/;\s*$/u, "")).batches[0].batchId;
  await withPage({ url: PAGE + "#runs?batch=" + encodeURIComponent(batch) }, async h => {
    assert.deepEqual(await h.eval("[!!st.pendingHash, st.view, document.getElementById('view-title').textContent]"), [true, "runs", "Start"]);
    assert.match(await h.eval("document.getElementById('source').textContent"), /Link waiting/u);
    await h.sample();
    assert.deepEqual(await h.eval("[st.view, st.f.batch, st.pendingHash]"), ["runs", batch, null]);
    // Each view keeps its own place through Back and Forward: the page puts it there, not the browser, which would
    // first scroll the view being left to the place of the address it goes to.
    assert.equal(await h.eval("history.scrollRestoration"), "manual");
    const onRuns = await h.eval("window.scrollTo(0, 400); window.scrollY");
    assert.ok(onRuns > 0, "the batch's list scrolls");
    await h.eval("location.hash = '#checks'; true");
    await sleep(300);
    assert.deepEqual(await h.eval("[st.view, window.scrollY]"), ["checks", 0], "a view not seen yet starts at the top");
    const onChecks = await h.eval("window.scrollTo(0, 900); window.scrollY");
    assert.ok(onChecks > 0 && onChecks !== onRuns);
    await sleep(150);
    await h.eval("history.back(); true");
    await sleep(400);
    assert.deepEqual(await h.eval("[st.view, st.f.batch, window.scrollY]"), ["runs", batch, onRuns], "back: the address before, where it was");
    await h.eval("history.forward(); true");
    await sleep(400);
    assert.deepEqual(await h.eval("[st.view, st.f.batch, window.scrollY]"), ["checks", "all", onChecks], "forward: where it was too");
  });
});

// The first paint is the final layout: the frame's sizes are set before anything is drawn, every plate starts hidden,
// and the sample is fetched only on demand. A layout shift score under 0.05 is "good"; the frame aims for none at all.
test("no layout shift from the first paint, in both languages, on a desktop and a phone", async () => {
  for (const [width, height] of [[1440, 900], [390, 844]]) for (const lang of ["zh", "en"]) {
    await withPage({ width, height, lang, probe: true }, async h => {
      await sleep(400);
      const cold = await h.eval("globalThis.__shifts.reduce((a, b) => a + b, 0)");
      assert.ok(cold < 0.05, `${lang} ${width}px: first paint shifted ${cold}`);
      assert.equal(await h.eval("document.querySelectorAll('script[src^=\"sample/\"], script[src*=\"/sample/\"]').length"), 0, "no sample before it is asked for");
    });
  }
});

// Data that arrives after a press or from a folder: shifts then are not set off by the press any more once half a
// second has passed (a slow machine, a big folder), so every shift is counted here. The banner says what is on its way
// and holds the place the data will take, the find button keeps its own place, and nothing on screen moves.
test("data arriving, from the sample or a folder, moves nothing already on screen", async () => {
  const watch = `globalThis.__seen = []; globalThis.__twice = 0;
    const both = () => ["banner", "source"].every(id => /正在|Loading|Reading/.test(document.getElementById(id).textContent));
    for (const id of ["banner", "source"]) new MutationObserver(() => { globalThis.__seen.push(document.getElementById(id).textContent); if (both()) globalThis.__twice++; })
      .observe(document.getElementById(id), { childList: true, characterData: true, subtree: true });
    globalThis.__shifts.length = 0; true`;
  for (const [width, height, lang] of [[1440, 900, "en"], [390, 844, "zh"]]) {
    await withPage({ width, height, lang, probe: true }, async h => {
      await sleep(300);
      await h.eval(watch);
      await h.eval("document.getElementById('load-sample').click(); true");
      await h.until("!!st.dataset && st.source.kind === 'sample'", "the sample");
      await sleep(400);
      const total = await h.eval("globalThis.__shifts.reduce((a, b) => a + b, 0)");
      assert.ok(total < 0.05, `sample ${lang} ${width}px: shifted ${total}`);
      const loading = lang === "zh" ? "正在载入合成示例" : "Loading the synthetic sample";
      assert.ok((await h.eval("globalThis.__seen")).filter(x => x.includes(loading)).length >= 1, "the page said the sample was on its way");
      assert.equal(await h.eval("globalThis.__twice"), 0, "and said it once, not in the bar as well");
    });
    await withPage({ width, height, lang, probe: true }, async h => {
      await sleep(300);
      // A runs folder made in the page from the sample's own records and batches, read the way a picked folder is.
      await h.eval("loadSampleScripts().then(() => true)");
      await h.eval(watch);
      await h.eval(`(() => {
        const s = globalThis.PREMIUM_SAMPLE;
        const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
        loadFiles([...s.records.map(r => file("runs/records/" + r.runId + ".json", JSON.stringify(r))),
          ...s.batches.map(b => file("runs/batches/" + b.batchId + ".json", JSON.stringify(b))), file("runs/index.jsonl", s.index)], "runs");
        return true; })()`);
      await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
      await sleep(400);
      const total = await h.eval("globalThis.__shifts.reduce((a, b) => a + b, 0)");
      assert.ok(total < 0.05, `folder ${lang} ${width}px: shifted ${total}`);
      const reading = lang === "zh" ? "正在读取「runs」" : "Reading runs";
      assert.ok((await h.eval("globalThis.__seen")).filter(x => x.includes(reading)).length >= 1, "the page said which folder was being read");
      assert.equal(await h.eval("globalThis.__twice"), 0, "and said it once, not in the bar as well");
      assert.equal(await h.eval("document.getElementById('find-open').classList.contains('idle')"), false, "find is there once data is");
    });
  }
});

test("the website's demo copy, which loads its sample by itself, does not shift either", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-demo-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data:; font-src 'self' file:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    for (const [width, height] of [[1440, 900], [390, 844]]) for (const lang of ["zh", "en"]) {
      await withPage({ width, height, lang, probe: true, url: pathToFileURL(join(dir, "index.html")).href }, async h => {
        // A load opens on the desk (OBS-002 B-3): its last list is drawn once the sample is in.
        await h.until("!!st.dataset && !!document.querySelector('#desk-recent li')", "the demo's sample");
        await sleep(500);
        const total = await h.eval("globalThis.__shifts.reduce((a, b) => a + b, 0)");
        assert.ok(total < 0.05, `demo ${lang} ${width}px: shifted ${total} while loading its sample`);
        assert.equal(await h.eval("document.querySelector('.rail-item[data-view=\"quota\"]')"), null, "no quota view on the website");
      });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// B1-04: folding or a narrow window never hides a serious state. The bar's chips come most serious first, so on a
// narrow bar the source line gives way, then the filters chip, and the reading problems stay in sight.
test("the bar keeps reading problems in sight at every width, ahead of the link and the filters", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ width: 1440, height: 900, lang }, async h => {
      await h.sample();
      await h.eval(`st.dataset.warnings.push({ code: "unreadable_file", detail: "runs/records/x.json: synthetic" });
        st.pendingHash = "#runs?batch=not-in-the-sample"; st.f.lang = "en"; setView("instruments"); true`);
      const order = await h.eval(`[...document.querySelectorAll("#source > *")].map(n => n.className)`);
      assert.deepEqual(order, ["st-src sample", "st-chip trouble", "st-chip", "st-chip stays quota red", "st-chip"]);
      for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
        await h.page.viewport(width, height);
        await sleep(250);
        const r = await h.eval(`(() => { render(); window.scrollTo(0, 4000);
          const box = document.getElementById("source").getBoundingClientRect(), c = document.querySelector("#source .st-chip.trouble").getBoundingClientRect();
          const cut = [...document.querySelectorAll("#source .st-chip")].filter(n => !n.hidden).map(n => n.getBoundingClientRect()).filter(b => b.left < box.left - 1 || b.right > box.right + 1);
          return { chip: [Math.round(c.left), Math.round(c.right), Math.round(c.width), Math.round(c.top)], box: [Math.round(box.left), Math.round(box.right)], cut: cut.length,
            shown: [...document.querySelectorAll("#source .st-chip")].filter(n => !n.hidden).length, src: document.querySelector("#source .st-src").clientWidth }; })()`);
        assert.ok(r.chip[2] > 20 && r.chip[0] >= r.box[0] - 1 && r.chip[1] <= r.box[1] + 1 && r.chip[3] >= 0 && r.chip[3] < 120,
          `${lang} ${width}px: the reading problems chip is cut or off screen: ${JSON.stringify(r)}`);
        assert.equal(r.cut, 0, `${lang} ${width}px: a chip on the bar is cut; the less serious ones step aside whole`);
        assert.ok(r.src >= 60 || r.shown === 1, `${lang} ${width}px: the source keeps its words beside the chips: ${JSON.stringify(r)}`);
      }
    });
  }
});

test("the bar's folder button and its small arrow are one button: equally high, no gap, at every width", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ width: 2560, height: 1300, lang }, async h => {
      await h.sample();
      for (const width of [2560, 1707, 1440, 1280, 1024, 768]) {
        await h.page.viewport(width, 900); await h.page.drawn();
        const [a, b] = await h.eval(`["pick-label", "pick-more"].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })`);
        assert.ok(b.right - b.left > 20 && Math.abs(a.top - b.top) < 1 && Math.abs(a.bottom - b.bottom) < 1 && Math.abs(b.left - a.right) <= 1.5, `${lang} ${width}px: ${JSON.stringify([a, b])}`);
      }
    });
  }
});

// Desktop first (B-1R): the CSS viewports of 4K, QHD and FHD at 100/125/150 % and of half screens, then tablets and
// phones. Simulated viewports in one browser, not those screens.
test("no width from 320 to 3840 px scrolls sideways or cuts the view's name, on any view", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const found = [];
    for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1536, 864], [1440, 900], [1280, 720], [1280, 1440], [1199, 800], [1024, 768],
      [960, 1080], [899, 1000], [768, 1024], [720, 900], [719, 900], [390, 844], [320, 640]]) {
      await h.page.viewport(width, height);
      await sleep(250);
      for (const view of ["new", "workbench", "overview", "calibration", "probes", "compare", "runs", "checks", "instruments", "quota"]) {
        const over = await h.eval(`setView(${JSON.stringify(view)}); relayout(); document.documentElement.scrollWidth - document.documentElement.clientWidth`);
        if (over > 0) found.push(`${view} at ${width}px: ${over}px`);
        // The view's name in the bar is never cut: on a narrow bar it takes a second line.
        const cut = await h.eval("(t => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1)(document.getElementById('view-title'))");
        if (cut) found.push(`${view} at ${width}px: its name is cut in the bar`);
      }
      const mode = await h.eval("document.documentElement.getAttribute('data-rail')");
      assert.equal(mode, width < 720 ? "drawer" : width < 1200 ? "compact" : "full", `the rail's form at ${width}px`);
      // The sheet takes the window beside the rail: no band of empty paper at the sides of a wide screen.
      const gap = await h.eval("(r => Math.round(window.innerWidth - r.right))(document.getElementById('paper').getBoundingClientRect())");
      assert.ok(gap <= 24, `${width}px: ${gap}px of the window right of the sheet`);
    }
    assert.deepEqual(found, []);
  });
});

// Words in faint ink stay readable: WCAG AA (4.5:1) for small text, on the paper and on the ground the rail stands on.
test("faint words keep a 4.5:1 contrast on the paper and on the ground, light and dark", () => {
  const html = readFileSync(join(here, "index.html"), "utf8");
  const block = start => { const at = html.indexOf(start); return html.slice(at, html.indexOf("}", at)); };
  const vars = text => Object.fromEntries([...text.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/giu)].map(m => [m[1], m[2]]));
  const lum = hex => {
    const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const light = vars(block(":root {")), dark = { ...light, ...vars(block(':root[data-theme="dark"] {')) };
  for (const [name, v] of [["light", light], ["dark", dark]]) {
    for (const [ink, ground] of [["ink-2", "sheet"], ["ink-3", "sheet"], ["ink-2", "ground"], ["ink-3-ground", "ground"]]) {
      assert.ok(ratio(v[ink], v[ground]) >= 4.5, `${name}: --${ink} on --${ground} is ${ratio(v[ink], v[ground]).toFixed(2)}:1`);
    }
  }
});

// ---------- B-1R ----------

// UX-05: one dash per plate at the right edge, from the plates' own numbers and headings. A jump of more than a screen
// and a half is never animated; the mark follows the reader's own scrolling; the address and the kept places stay.
test("the section rail: one dash per plate, long jumps not animated, follows the scroll, keyboard, address untouched", async () => {
  await withPage({ width: 960, height: 768, lang: "en" }, async h => {
    await h.sample();
    await h.eval(TALL);
    await h.click(railItem("calibration"));
    const height = await h.eval("document.documentElement.scrollHeight");
    assert.ok(height > 13000, "the page is " + height + " px tall");
    await h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
    const plates = await h.eval("[...document.querySelectorAll('#plates section.sec')].filter(n => n.getClientRects().length && n.querySelector('h2')).length");
    const dashes = await h.eval("[...document.querySelectorAll('#secnav-list button')].map(b => b.getAttribute('aria-label'))");
    assert.equal(dashes.length, plates, "one dash per plate");
    assert.ok(dashes.every(x => x.trim().length > 1) && dashes.filter(x => /^Plate [IVXL]+ · \S/u.test(x)).length >= dashes.length - 1,
      "each says its plate's name, and its number when it has one: " + dashes.join(" | "));
    assert.equal(await h.eval("document.getElementById('secnav').hidden"), false);
    const hash = await h.eval("location.hash"), hist = await h.eval("history.length");

    // the last plate from the top: there in one step, no frame on the way, the plate marked and focused
    await h.eval(`globalThis.__ys = []; addEventListener("scroll", () => globalThis.__ys.push(scrollY), { passive: true }); true`);
    const last = dashes.length - 1;
    assert.deepEqual(await h.eval("[getComputedStyle(document.getElementById('secnav-list')).display, document.getElementById('secnav-dot').getAttribute('aria-expanded')]"), ["none", "false"], "at rest only the dot stands there");
    await h.plates();
    const t0 = Date.now();
    await h.click(`#secnav-list button[data-sec="${last}"]`);
    const arrived = await h.eval(`(() => { const s = SEC.list[${last}].node, bar = document.getElementById("bar").offsetHeight;
      const want = Math.min(document.documentElement.scrollHeight - innerHeight, Math.round(s.getBoundingClientRect().top + scrollY - bar));
      return { y: scrollY, want, steps: globalThis.__ys.length, current: document.querySelector("#secnav-list [aria-current]").getAttribute("data-sec"), focus: document.activeElement === s }; })()`);
    assert.ok(Math.abs(arrived.y - arrived.want) <= 2, "at the plate: " + JSON.stringify(arrived));
    assert.ok(arrived.steps <= 2, "a long jump is one step, not an animation: " + arrived.steps + " scroll events");
    assert.deepEqual([arrived.current, arrived.focus], [String(last), true]);
    assert.ok(Date.now() - t0 < 1500);

    // back to the first, then the scroll itself moves the mark
    await h.click('#secnav-list button[data-sec="0"]');
    assert.equal(await h.eval("document.querySelector('#secnav-list [aria-current]').getAttribute('data-sec')"), "0");
    for (const frac of [0.35, 0.65, 1]) {
      await h.eval(`window.scrollTo(0, Math.round(${frac} * (document.documentElement.scrollHeight - innerHeight))); true`);
      await sleep(250);
      const r = await h.eval(`(() => { const line = document.getElementById("bar").offsetHeight + 24, end = scrollY >= document.documentElement.scrollHeight - innerHeight - 2;
        const under = end ? SEC.list.length - 1 : SEC.list.reduce((a, s, i) => (s.node.getBoundingClientRect().top <= line ? i : a), 0);
        return [Number(document.querySelector("#secnav-list [aria-current]").getAttribute("data-sec")), under]; })()`);
      assert.equal(r[0], r[1], `at ${frac}: the marked dash is the plate under the bar`);
    }

    // keyboard: arrows move between the dashes, Enter goes
    await h.eval("document.querySelector('#secnav-list button[data-sec=\"0\"]').focus(); true");
    await h.page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
    await h.page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
    await sleep(100);
    assert.equal(await h.eval("document.activeElement.getAttribute('data-sec')"), "1");
    await h.key("Enter");
    await h.until("document.querySelector('#secnav-list [aria-current]').getAttribute('data-sec') === '1'", "the second plate");

    assert.deepEqual(await h.eval("[location.hash, history.length]"), [hash, hist], "the address and the history are untouched");
    // the view's kept place is where the jump left it
    const y = await h.eval("window.scrollY");
    await h.click(railItem("runs"));
    await h.click(railItem("calibration"));
    assert.ok(Math.abs((await h.eval("window.scrollY")) - y) <= 2, "coming back: where the jump left the page");

    // a view with one plate, or a short one, has no rail
    await h.click(railItem("runs"));
    assert.equal(await h.eval("document.getElementById('secnav').hidden"), true, "one list: no rail");
    // too narrow for it
    await h.page.viewport(860, 900);
    await sleep(300);
    await h.click(railItem("calibration"));
    assert.equal(await h.eval("getComputedStyle(document.getElementById('secnav')).display"), "none");
  });
});

// UX-05 with motion: a short way glides; with reduced motion it does not.
test("the section rail glides a short way, and only when motion is welcome", async () => {
  for (const reduce of [false, true]) {
    await withPage({ width: 1440, height: 900 }, async h => {
      if (reduce) await h.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
      await h.sample();
      await h.click(railItem("overview"));
      await h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
      const pair = await h.eval(`(() => { const bar = document.getElementById("bar").offsetHeight, max = document.documentElement.scrollHeight - innerHeight;
        const at = i => Math.min(max, Math.round(SEC.list[i].node.getBoundingClientRect().top + scrollY - bar));
        for (let i = 1; i < SEC.list.length; i++) if (Math.abs(at(i) - at(i - 1)) < innerHeight && at(i) > at(i - 1) + 100) return [i - 1, i, at(i - 1), at(i)];
        return null; })()`);
      assert.ok(pair, "two neighbouring plates less than a screen apart");
      await h.eval(`window.scrollTo(0, ${pair[2]}); true`);
      await sleep(200);
      await h.eval(`globalThis.__ys = []; addEventListener("scroll", () => globalThis.__ys.push(scrollY), { passive: true }); true`);
      await h.plates();
      await h.click(`#secnav-list button[data-sec="${pair[1]}"]`);
      await h.until(`Math.abs(scrollY - ${pair[3]}) <= 2`, "the next plate");
      await sleep(100);
      const steps = await h.eval("globalThis.__ys.filter(y => Math.abs(y - " + pair[3] + ") > 2).length");
      if (reduce) assert.equal(steps, 0, "reduced motion: no frame on the way");
      else assert.ok(steps >= 3, "a short way glides: " + steps + " frames on the way");
    });
  }
});

// UX-06: Settings sits at the rail's foot; what would stop work also shows outside it.
test("Settings: a dialog at the rail's foot; diagnostics leave the checkout out unless asked; trouble shows outside it", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    await h.click("#settings-open");
    assert.deepEqual(await h.eval("[document.getElementById('settings').hidden, document.getElementById('app').inert, document.activeElement.id]"), [false, true, "settings-close"]);
    assert.match(await h.eval("document.getElementById('settings-body').textContent"), /Not visible/u, "opened as a file, the checkout's facts are named as not visible, once");
    // Tab stays inside, Escape closes and gives the focus back
    for (let i = 0; i < 12; i++) await h.key("Tab");
    assert.equal(await h.eval("document.getElementById('settings').contains(document.activeElement)"), true);
    await h.key("Escape");
    assert.deepEqual(await h.eval("[document.getElementById('settings').hidden, document.getElementById('app').inert, document.activeElement.id]"), [true, false, "settings-open"]);

    // the helper's answer, as a checkout would give it, with Core missing the progress contract
    await h.eval(`(() => { const w = wbState(); w.helper = { hello: { root: "/home/someone/tutorbench", cli: true, plan: true, progress: false, node: "v24.0.0", platform: "linux",
      commit: "0123456789abcdef0123456789abcdef01234567", version: "9.9.9", run: null }, error: null }; renderRailFoot(); renderStatus(); return true; })()`);
    assert.equal(await h.eval("document.getElementById('settings-dot').hidden"), false, "the rail's Settings is marked");
    assert.match(await h.eval("document.querySelector('#source .st-chip.env').textContent"), /Environment problem/u, "the bar says so on every view");
    await h.click(railItem("workbench"));
    assert.match(await h.eval("document.getElementById('wb-alert').textContent"), /progress/u, "and the workbench says what is missing");
    await h.click("#settings-open");
    const diag = await h.eval("document.getElementById('settings-diag').textContent");
    assert.match(diag, /core: cli ok, plan ok, progress missing/u);
    assert.match(diag, /checkout: \(not included\)/u);
    assert.doesNotMatch(diag, /someone/u, "the path, which may hold a user name, is left out by default");
    assert.doesNotMatch(diag, /token|key=|secret/iu);
    await h.eval("document.querySelector('#settings-body input[type=checkbox]').click(); true");
    assert.match(await h.eval("document.getElementById('settings-diag').textContent"), /checkout: \/home\/someone\/tutorbench/u, "included when ticked, and shown before copying");
    await h.key("Escape");
    // all well again: quiet
    // (with no helper behind this page the workbench's own polling marks it lost; a helper that answers again clears that)
    await h.eval("(w => { w.helper.hello.progress = true; w.helper.error = null; renderRailFoot(); renderStatus(); return true; })(wbState())");
    assert.deepEqual(await h.eval("[document.getElementById('settings-dot').hidden, !!document.querySelector('#source .st-chip.env')]"), [true, false]);
  });
});

// UX-02 and UX-03 on every view, in both languages: a hover that says what the element already shows says nothing,
// and a body heading that repeats the view's name in the bar takes a screen's height for nothing.
test("no hover text repeats what is on screen, and no visible heading repeats the view's name", async () => {
  for (const lang of ["zh", "en"]) {
    await withPage({ width: 1440, height: 900, lang }, async h => {
      const audit = () => h.eval(`(() => {
        const sq = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase();
        const seen = n => { let out = ""; const walk = x => { if (x.nodeType === 3) { out += x.textContent + " "; return; } if (x.nodeType !== 1) return;
          const cs = getComputedStyle(x), r = x.getBoundingClientRect(); if (cs.display === "none" || cs.visibility === "hidden" || x.classList.contains("sr-only") || (cs.position === "absolute" && r.width <= 1 && r.height <= 1)) return;
          x.childNodes.forEach(walk); }; walk(n); return sq(out); };
        const bad = [];
        for (const n of document.querySelectorAll("[data-tip], [title]")) {
          if (!n.getClientRects().length || n.closest("[hidden]")) continue;
          const cut = [n, ...n.querySelectorAll("*")].some(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== "visible");
          for (const a of ["data-tip", "title"]) { const tip = sq(n.getAttribute(a)); if (tip && !cut && seen(n).includes(tip)) bad.push(st.view + ": " + a + " " + tip); }
        }
        const h1 = sq(document.getElementById("view-title").textContent);
        for (const x of document.querySelectorAll("#main h2, #main h3")) if (x.getClientRects().length && !x.closest(".sr-only") && seen(x).replace(/\\s*[\\d,]+$/u, "") === h1) bad.push(st.view + ": heading " + h1);
        return bad; })()`);
      const bad = [...await audit()];
      await h.sample();
      for (const view of ["new", "workbench", "checks", "quota", "overview", "compare", "runs", "calibration", "probes", "instruments"]) {
        await h.eval(`setView(${JSON.stringify(view)}); true`);
        await sleep(150);
        bad.push(...await audit());
      }
      assert.deepEqual(bad, [], lang);
    });
  }
});

// UX-07: the workbench's Plate II leads with what decides a run; engineering identifiers fold under Technical details,
// closed at first, every value still there; what can stop or limit a run never goes into the fold.
test("Technical details fold the identifiers away without dropping one, and keep what stops a run in sight", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    await h.click(railItem("workbench"));
    const r = await h.eval(`(() => {
      const plan = document.querySelector('details.techd[data-tech="wb-plan"]'), e = wbCurrent(), p = e && e.plan;
      return { closed: plan && !plan.open, text: plan ? plan.textContent : "", outside: document.getElementById("workbench").textContent.replace(plan ? plan.textContent : "", ""),
        values: p ? [p.kind, p.configSha256, p.generatedBy.gitCommit, e.path].filter(Boolean) : [] }; })()`);
    assert.equal(r.closed, true, "closed at first");
    assert.ok(r.values.length >= 3, "the sample's plan has identifiers to fold");
    for (const v of r.values) assert.ok(r.text.includes(v), "kept whole, in the fold: " + v);
    assert.match(r.outside, /It can run, with two things unchecked/u, "whether it can run is the plate's first line");
    assert.match(r.outside, /Unchecked/u, "unchecked items stay in sight");
    await h.eval(`document.querySelector('details.techd[data-tech="wb-plan"] summary').click(); true`);
    await sleep(100);
    await h.eval("render(); true");
    assert.equal(await h.eval(`document.querySelector('details.techd[data-tech="wb-plan"]').open`), true, "opened, it stays open through a redraw");
    // A plan that may not run says so outside the fold, with what stops it.
    const blocked = await h.eval(`(() => { const pick = document.getElementById("wb-plan-pick"); pick.value = [...pick.options].find(o => /3-blocked/u.test(o.textContent)).value;
      pick.dispatchEvent(new Event("change")); const fold = document.querySelector('details.techd[data-tech="wb-plan"]');
      return document.getElementById("workbench").textContent.replace(fold ? fold.textContent : "", ""); })()`);
    assert.match(blocked, /Blockers/u, "blockers stay in sight");
  });
});

// Since the look's second hundred (2026-12-25) a batch and its calls are one list: one line a batch, its calls under it.
test("B1R-UX-08: the batch list keeps its columns, figures end on one edge, a missing field moves nothing", async () => {
  for (const [width, lang] of [[1920, "en"], [1280, "zh"], [960, "en"]]) {
    await withPage({ width, height: 1000, lang }, async h => {
      await h.sample();
      await h.click(railItem("checks"));
      // A day of several batches is folded into one line that names them, with what they spent together; what stopped stands first.
      const days = await h.eval(`[...document.querySelectorAll(".batch-table .day-open")].map(b => {
        const own = b.getAttribute("aria-controls").split(" ").map(id => document.getElementById(id)), shown = () => own.filter(g => g.getBoundingClientRect().height > 0).length;
        const closed = shown(); b.click(); const spent = own.reduce((n, g) => n + Number(g.querySelector(".dt-spent").dataset.v), 0);
        return { n: own.length, closed, open: shown(), says: b.getAttribute("aria-expanded"), sum: Math.abs(Number(b.closest("tr").querySelector("td[data-v]").dataset.v) - spent) < 1e-9 };
      })`);
      assert.ok(days.length >= 3 && days.every(d => d.n > 1 && d.closed === 0 && d.open === d.n && d.says === "true" && d.sum), JSON.stringify(days));
      assert.deepEqual(await h.eval(`(() => { const ill = [...document.querySelectorAll(".batch-table > tbody.dt-group")].map(g => !!g.querySelector(".bc-head .stopped")); return [ill.filter(Boolean).length > 0, ill.lastIndexOf(true) + 1 === ill.filter(Boolean).length]; })()`), [true, true], "the ones that stopped come first");
      const r = await h.eval(`(() => {
        const left = n => Math.round(n.getBoundingClientRect().left), right = n => Math.round(n.getBoundingClientRect().right);
        const one = a => new Set(a).size, out = {};
        for (const [name, sel, rowSel] of [["batches", "table.batch-table.bcalls-table", "tbody > tr.bc-head"]]) {
          const tb = document.querySelector(sel), rows = [...tb.querySelectorAll(":scope > " + rowSel)], col = i => rows.map(r => r.children[i]);
          out[name] = { rows: rows.length, cells: one(rows.map(r => r.children.length)), noClass: rows.filter(r => !r.children[1].querySelector(".tag")).length,
            id: one(col(0).map(n => left(n.querySelector(".mono")))), cls: one(col(1).map(left)), status: one(col(2).map(left)),
            sideways: tb.parentElement.scrollWidth > tb.parentElement.clientWidth + 1 };
          Object.assign(out[name], { tables: document.querySelectorAll("table.batch-table, table.bcalls-table").length,
            // Created, done and spent end on one edge; the "/ planned" part starts on one edge, and so does the ruler of the money.
            ends: [3, 5, 7].map(i => one(col(i).map(right))), of: one(col(6).map(left)), ruler: one(col(8).map(n => left(n.firstChild) + " " + right(n.firstChild))),
            right: [3, 5, 7].every(i => col(i).every(n => getComputedStyle(n).textAlign === "right")),
            // The ink ends where the money does, and is two pixels at the least, so that a cent is seen: the marks are the budget and the hard cap, on one scale.
            scale: rows.flatMap(r => { const b = M.batchInfo(st.dataset.batches.find(x => x.batchId === r.querySelector(".dt-id .mono").textContent)), k = r.querySelector(".spent-rule"); if (!k || !b.budgetUsd) return [];
              const w = k.getBoundingClientRect().width, at = q => { const m = k.querySelector(q); return m ? (m.getBoundingClientRect().left - k.getBoundingClientRect().left) / w : null; }, ink = k.querySelector(".ink").getBoundingClientRect().width / w, top = Math.max(b.hardCapUsd || 0, b.budgetUsd, b.spentUsd || 0);
              return [Math.abs(ink - (b.spentUsd || 0) / top) < Math.max(.01, 2.2 / w), Math.abs(at(".mark.b") - b.budgetUsd / top) < .02]; }).every(Boolean),
            tabular: [3, 5, 6, 7].every(i => col(i).every(n => getComputedStyle(n).fontVariantNumeric.includes("tabular-nums"))),
            tallest: Math.max(...rows.filter(r => r.querySelector(".dt-id .mono").getBoundingClientRect().height < 22).map(r => r.getBoundingClientRect().height)),
            // Every value the old list showed is still in the batch's rows.
            lost: st.dataset.batches.flatMap(raw => {
              const b = M.batchInfo(raw), g = [...tb.querySelectorAll(":scope > tbody.dt-group")].find(x => x.querySelector(".dt-id").textContent === b.batchId);
              if (!g) return [b.batchId];
              const money = [...g.querySelectorAll("[data-v]")].filter(n => Math.abs(Number(n.textContent.slice(1)) - Number(n.dataset.v)) < .00501).map(n => Number(n.dataset.v));
              const want = [b.status ? code(b.status) : "—", String(b.done), "/ " + (b.planned ?? "?"),
                b.superseded ? t("supersededRuns", { n: b.superseded }) : null, ...b.topUps.map(x => t("topUp", { from: usd(x.from), to: usd(x.to) })),
                ...b.reconciled.map(x => x.provider), ...b.tutorSetups.map(x => x.tutor + ": "), b.hardCapReached ? t("hardCapReached") : null,
                b.alsoStopped ? code(b.alsoStopped) : null].filter(Boolean);
              return [...want.filter(w => !g.textContent.includes(w)), ...[b.spentUsd, b.budgetUsd, b.hardCapUsd].filter(v => typeof v === "number" && !money.includes(v))].map(w => b.batchId + ": " + w);
            }) });
        }
        return out;
      })()`);
      assert.equal(r.batches.tables, 1, "a batch stands in one list only");
      for (const name of ["batches"]) {
        const x = r[name];
        assert.ok(x.rows >= 20, `${name}: the sample's batches are listed (${width} ${lang})`);
        assert.equal(x.cells, 1, `${name}: every row has the same cells (${width} ${lang})`);
        assert.ok(x.noClass > 0, `${name}: the sample has batches without a class, so the empty cell is tested`);
        assert.deepEqual([x.id, x.cls, x.status], [1, 1, 1], `${name}: batch id, class and status each start on one edge (${width} ${lang})`);
        assert.equal(x.sideways, false, `${name}: no sideways scroll (${width} ${lang})`);
      }
      assert.deepEqual(r.batches.ends, [1, 1, 1], `figures end on one edge (${width} ${lang})`);
      assert.equal(r.batches.of, 1, `the planned count starts on one edge (${width} ${lang})`);
      assert.equal(r.batches.ruler, 1, `every ruler is the same (${width} ${lang})`);
      assert.equal(r.batches.scale, true, `the ink and the marks stand where the money says (${width} ${lang})`);
      assert.equal(r.batches.right, true, "figures are right-aligned");
      assert.equal(r.batches.tabular, true, "figures use tabular digits");
      assert.deepEqual(r.batches.lost, [], "no value of the old list is lost");
      // One line of 48 px does the work of two (a row of 40 px here and one more in the calls list).
      if (width === 1920) assert.ok(r.batches.tallest <= 48, `a one-line batch row is at most 48 px tall: ${r.batches.tallest}`);
    });
  }
});

test("B1R-UX-08: a batch's calls open from its row by mouse, keyboard and link, every batch closed at first", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    await h.click(railItem("checks"));
    const state = () => h.eval(`[...document.querySelectorAll("table.bcalls-table > tbody.dt-group")].map(g => {
      const b = g.querySelector(".bc-toggle"), body = g.querySelector(".bc-body");
      return { id: g.id, expanded: b.getAttribute("aria-expanded"), shown: !body.hidden && body.getBoundingClientRect().height > 0, controls: b.getAttribute("aria-controls") === body.id };
    })`);
    let s = await state();
    assert.ok(s.every(x => x.controls), "each toggle names the row it opens");
    assert.ok(s.length >= 20 && s.every(x => x.expanded === "false"), "every batch is closed at first");
    assert.ok(s.every(x => x.shown === (x.expanded === "true")), "what the toggle says is what shows");
    // A mouse click on the row's status cell opens the second batch.
    const second = s[1].id;
    await h.eval(`document.getElementById(${JSON.stringify(second)}).scrollIntoView({ block: "center" }); true`);
    await sleep(150);
    await h.click(`#${second} .dt-status`);
    s = await state();
    assert.equal(s[1].expanded, "true", "a click on the row opens it");
    assert.equal(s[1].shown, true, "its calls show");
    // The keyboard: the toggle is a button; Enter closes it again.
    await h.eval(`document.querySelector("#${second} .bc-toggle").focus(); true`);
    await h.key("Enter");
    s = await state();
    assert.equal(s[1].expanded, "false", "Enter on the toggle closes it");
    assert.equal(s[1].shown, false, "its calls are hidden");
    // A link (or quick find) that names a batch opens that one only.
    const third = s[2].id.replace(/^calls-/u, "");
    await h.eval(`st.callsOpen = ${JSON.stringify(third)}; render(); true`);
    s = await state();
    assert.deepEqual(s.map(x => x.expanded === "true"), s.map((x, i) => i === 2), "the named batch is open, the rest closed");
    assert.equal(s[2].shown, true, "and its day with it");
  });
});

test("B1R-UX-08: undecided decision points sit on shared columns at every width", async () => {
  for (const [width, lang] of [[1920, "zh"], [960, "en"]]) {
    await withPage({ width, height: 1000, lang }, async h => {
      await h.sample();
      await h.click(railItem("instruments"));
      // On a narrow page a file opens under its own line, where it is pressed.
      await h.eval(`(() => { if (!document.querySelector(".unres-table")) document.querySelectorAll(".inst-item")[st.inst.order.findIndex(x => x.unresolved && x.unresolved.length)].click(); })()`);
      await h.until(`!!document.querySelector(".unres-table")`, "the file's undecided points");
      const r = await h.eval(`(() => {
        const tb = document.querySelector(".unres-table"), rows = [...tb.querySelectorAll(":scope > tbody > tr")];
        // One reason for all of them stands once, in the heading, and takes no column: the case runs' own word for it
        // (no answer, no judge, the judge failed), or the report's where no case run is loaded.
        const whys = [...new Set(st.inst.order.find(x => x.unresolved && x.unresolved.length).unresolved.map(u => u.reason))], head = document.querySelector(".inst-unres h3").textContent;
        const words = [code(whys[0]), ...["tutor", "judge", "thin", "nojudge"].map(k => t("whyCase_" + k))];
        return { rows: rows.length, cells: new Set(rows.map(x => x.children.length)).size, said: whys.length > 1 || words.some(w => head.includes(w)), heads: tb.querySelectorAll("thead th").length, width: rows[0].children.length,
          cols: [...rows[0].children].map((_, i) => new Set(rows.map(x => Math.round(x.children[i].getBoundingClientRect().left))).size),
          sideways: tb.parentElement.scrollWidth > tb.parentElement.clientWidth + 1 };
      })()`);
      assert.ok(r.rows >= 10, "the sample's undecided points are listed");
      assert.equal(r.cells, 1, "every row has the same cells");
      assert.equal(r.said, true, "the reason is said"); assert.equal(r.heads, r.width); assert.ok(r.width >= 3);
      assert.ok(r.cols.every(n => n === 1), `each column starts on one edge (${width} ${lang})`);
      assert.equal(r.sideways, false, `no sideways scroll (${width} ${lang})`);
    });
  }
});

// Plate I and the versions' beds under it grow on the same page: each by its own count, so neither stops the other.
test("the overview's plants begin to grow at once; a plot farther down is drawn before anyone gets there", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const rows = `[...document.querySelectorAll("#main .glass .field")].filter(f => f.getClientRects().length && f.querySelector(".sp")).map(f => { const c = f.querySelector("canvas"), r = f.getBoundingClientRect(); return { near: r.top < innerHeight && r.bottom > 0, drawn: !!c && c.style.width !== "" && c.width !== 300 }; })`;
    const drawn = await h.eval(`(async () => { setView("overview"); await new Promise(r => setTimeout(r, 800)); return ${rows}; })()`);
    assert.ok(drawn.length >= 7, "the tutors' rows and the versions' beds: " + drawn.length);
    assert.ok(drawn.some(x => x.near) && drawn.every(x => x.drawn || !x.near), "every row on the screen is painted: " + JSON.stringify(drawn));
    await h.until(`${rows}.every(x => x.drawn)`, "the others, without a scroll");
    // A jump straight to the last plate finds it drawn in the very next frame.
    const jumped = await h.eval(`(async () => { setView("desk"); st.lang = st.lang === "en" ? "zh" : "en"; setView("overview"); document.getElementById("attention").scrollIntoView(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return ${rows}; })()`);
    assert.ok(jumped.some(x => x.near) && jumped.every(x => x.drawn || !x.near), "every row where one lands is painted: " + JSON.stringify(jumped));
  });
});

test("a drawing that still has the width of a wider window does not widen the page", async () => {
  await withPage({ width: 1920, height: 1080 }, async h => {
    await h.sample();
    // Held at the old width, as in the moment between the new layout and the next drawing.
    for (const view of ["overview", "runs", "compare", "calibration", "workbench", "new"]) {
      const over = await h.eval(`(async () => { setView("${view}"); await new Promise(r => setTimeout(r, 600));
        const drawn = [...document.querySelectorAll("#main canvas")].filter(c => c.getClientRects().length && c.style.width);
        for (const c of drawn) c.style.width = parseFloat(c.style.width) * 1.6 + "px";
        return document.documentElement.scrollWidth - document.documentElement.clientWidth; })()`);
      assert.ok(over <= 0, view + ": " + over + " px sideways");
    }
  });
});

test("beside a conversation the whole plant is on the wall: no petal and no number at a leaf is cut", async () => {
  await withPage({ width: 1024, height: 768 }, async h => {
    await h.sample();
    const ids = await h.eval(`(() => {
      const at = globalThis.__at = [], fill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { const w = this.measureText(text).width; at.push(this.textAlign === "right" ? [x - w, x] : [x, x + w]); return fill.call(this, text, x, y); };
      return st.dataset.runs.map(r => r.runId).filter((id, i) => i % 3 === 0); })()`);
    await h.eval(`openRun(${JSON.stringify(ids[0])}, false); true`); await sleep(1200);
    const r = { seen: 0, numbers: 0, cut: [] };
    // Ten conversations at a time: one long call would be cut off on a busy machine.
    for (let from = 0; from < ids.length; from += 10) {
      const some = await h.page.call(async ids => {
        const at = globalThis.__at, cut = [];
        let seen = 0, numbers = 0;
        for (const id of ids) {
          openRun(id, false); await new Promise(r => setTimeout(r, 0));
          const p = ROOM.plant; if (!p) continue;
          p.grow = 1; at.length = 0; paintPlant(); if (!p.at) continue;
          seen++; numbers += at.length;
          const W = p.at.W, { left, right } = GLASS.reach(p.d, { ...p.at, seed: p.seed }, 0);
          if (left < 0 || right > W || at.some(([a, z]) => a < 0 || z > W)) cut.push(id);
        }
        return { seen, numbers, cut };
      }, ids.slice(from, from + 10));
      r.seen += some.seen; r.numbers += some.numbers; r.cut.push(...some.cut);
    }
    assert.ok(r.seen >= 90 && r.numbers > 200, JSON.stringify([r.seen, r.numbers]));
    assert.deepEqual(r.cut, []);
  });
});

test("the frame's words show only once they are in the reader's language", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    const seen = () => h.eval("[...document.querySelectorAll('.rail-brand, #view-title')].map(n => getComputedStyle(n).visibility + ' ' + n.textContent)");
    assert.deepEqual((await seen()).map(x => x.split(" ")[0]), ["visible", "visible"]);
    assert.doesNotMatch((await seen()).join(), /[\u4e00-\u9fff]/u, "an English reader's page");
    // As the file has them, before the first render.
    await h.eval("document.documentElement.removeAttribute('data-words'); true");
    assert.deepEqual((await seen()).map(x => x.split(" ")[0]), ["hidden", "hidden"]);
  });
});

// ---------- made easier to use: the first third of the 200 points ----------
const point = (h, selector, at = {}) => h.page.call(({ s, x, y }) => {
  const n = [...document.querySelectorAll(s)].find(m => m.getBoundingClientRect().width), b = n.getBoundingClientRect();
  return { x: b.left + b.width * (x ?? .5), y: b.top + b.height * (y ?? .5) };
}, { s: selector, ...at });
// Points at a thing and waits until the slip that comes up beside it has come to rest.
const hover = async (h, selector, at) => {
  const p = await point(h, selector, at);
  await h.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...p });
  await sleep(350); await h.page.drawn();
  await h.until("[...document.querySelectorAll('.sp-tag')].every(n => n.getAnimations().every(a => a.playState !== 'running'))", "the slip at rest");
  return p;
};
const atRest = h => h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
const go = async (h, view) => { await h.eval(`setView(${JSON.stringify(view)}); true`); await h.until(`st.view === ${JSON.stringify(view)} && !document.documentElement.classList.contains('turning')`, view); await sleep(120); };

test("a heading lays the lines in its column's order, a second press turns it round, a third gives them back; what has no value stays last", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample(); await go(h, "runs");
    const rows = () => h.eval("[...document.querySelectorAll('#runs tr[data-run]')].map(r => r.dataset.run)"), came = await rows();
    const head = i => `#runs table.runs thead th:nth-child(${i}) .th-sort`, sort = i => h.eval(`document.querySelector("#runs table.runs thead th:nth-child(${i})").getAttribute("aria-sort")`);
    const values = () => h.eval("[...document.querySelectorAll('#runs tr[data-run]')].map(r => st.dataset.runs.find(x => x.runId === r.dataset.run).card.id)");
    const y = await h.eval("window.scrollY");
    await h.click(head(4));
    assert.equal(await sort(4), "ascending");
    const up = await values();
    assert.deepEqual(up, [...up].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), "by the card's name");
    assert.equal(await h.eval("document.activeElement.className"), "th-sort", "the heading keeps the focus");
    await h.click(head(4));
    assert.equal(await sort(4), "descending");
    await h.click(head(4));
    assert.equal(await sort(4), null);
    assert.deepEqual(await rows(), came, "as they came");
    assert.equal(await h.eval("window.scrollY"), y, "the page has not moved");
    // Any other table: the largest figure first, an empty cell last in both directions.
    await go(h, "quota");
    const cells = () => h.eval("[...document.querySelectorAll('.qspend tbody tr:not(.qspecial)')].map(r => r.cells[1].textContent.trim())");
    await h.eval("document.querySelector('.qspend thead th:nth-child(2) .th-sort').click(); true");
    const figure = x => (/\d/u.test(x) ? Number(x.replace(/[^\d.]/gu, "")) : null), down = (await cells()).map(figure), known = down.filter(x => x !== null);
    assert.deepEqual(known, [...known].sort((a, b) => b - a), "the largest on top");
    assert.deepEqual(down.slice(0, known.length), known, "what has no value is last");
  });
});

test("the list of plates is one dot: a press opens it and leaves it open, Escape shuts it, and plates side by side are marked together", async () => {
  await withPage({ width: 1280, height: 900 }, async h => {
    await h.sample(); await go(h, "overview");
    const open = () => h.eval("[document.getElementById('secnav-dot').getAttribute('aria-expanded'), getComputedStyle(document.getElementById('secnav-list')).display !== 'none']");
    await h.click("#secnav-dot");
    await h.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 500, y: 500 });
    await sleep(300);
    assert.deepEqual(await open(), ["true", true], "it stays open without the mouse on it");
    await h.eval("document.getElementById('secnav-dot').focus(); true");
    await h.key("Escape");
    assert.deepEqual(await open(), ["false", false]);
    assert.equal(await h.eval("document.activeElement.id"), "secnav-dot");
    const marked = await h.eval(`(() => { const list = [...document.querySelectorAll("#secnav-list [data-sec]")]; let bad = 0;
      for (const [i, s] of SEC.list.entries()) { const on = list[i].getAttribute("aria-current") === "true", open = SEC.list.find((x, j) => list[j].getAttribute("aria-current") === "true"); if (on !== (Math.abs(s.row - open.row) <= 8)) bad++; }
      return bad; })()`);
    assert.equal(marked, 0, "every plate on the line being read is marked, no other");
    // On a busy computer the list stands on the screen long after the mouse came: the press is still the dot's.
    await h.eval("document.getElementById('secnav-dot').addEventListener('pointerenter', () => { for (const t = performance.now(); performance.now() - t < 700;); }, { once: true }); true");
    await h.click("#secnav-dot");
    await h.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 500, y: 500 });
    await h.page.drawn();
    assert.deepEqual([...await open(), await h.eval("window.scrollY")], ["true", true, 0], "slow or not, it opens and goes nowhere");
    // Who has had the list before their eyes and presses then has chosen a plate.
    await h.eval("document.getElementById('secnav-dot').focus(); true");
    await h.key("Escape");
    const at = await h.eval("(b => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 }))(document.getElementById('secnav-dot').getBoundingClientRect())");
    await h.page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
    await h.page.drawn(); await sleep(700);
    await h.page.click(at.x, at.y);
    await h.until("window.scrollY > 0", "the page goes to the plate");
    assert.equal((await open())[0], "false", "and the list has done its work");
  });
});

test("on the overview heads stand clear of one another, and a flower's slip lies beside it without covering its row", async () => {
  await withPage({ width: 1440, height: 1000 }, async h => {
    await h.sample(); await go(h, "overview");
    const gaps = await h.eval(`[...document.querySelectorAll("#board .tutor .field")].filter(f => f.scale).map(f => { const at = [...f.querySelectorAll(".sp")].filter(b => b.plant.d.n && !["fail"].includes(b.plant.d.kind)).map(b => {
        const { k, step } = f.scale, d = b.plant.shown || b.plant.d, j = GLASS.joints(d, { x: 0, y: 0, step, k, seed: b.plant.seed, lean: b.plant.stand || 0 }).at(-1), r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2 + j.x + Math.sin(j.a) * k * .72, y: r.bottom }; });
      return at.slice(1).filter((p, i) => Math.abs(p.y - at[i].y) < 2).map((p, i, a) => p.x - at[at.indexOf(p) - 1].x).map(x => x / f.scale.cw); }).flat()`);
    assert.ok(gaps.length > 40, gaps.length + " neighbours");
    assert.ok(Math.min(...gaps) > .85, "the nearest two heads are " + Math.min(...gaps).toFixed(2) + " places apart");
    const y = await h.eval("window.scrollY");
    for (const n of [2, 9]) {
      const s = `#board .tutor .field > .sp:nth-of-type(${n})`;
      await hover(h, s, { y: .7 });
      const over = await h.page.call(sel => {
        const b = document.querySelector(sel), tag = document.querySelector(".sp-slip"), t = tag.getBoundingClientRect(), f = b.closest(".field"), k = f.scale.k;
        return [...f.querySelectorAll(".sp")].filter(x => x !== b).map(x => { const r = x.getBoundingClientRect(), top = r.bottom - GLASS.height(x.plant.shown || x.plant.d, f.scale.step, k); return Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 && Math.min(r.bottom, t.bottom) - Math.max(top, t.top) > 1; }).filter(Boolean).length;
      }, s);
      assert.equal(over, 0, "the slip of flower " + n + " covers none of its row");
    }
    assert.equal(await h.eval("window.scrollY"), y, "pointing moves nothing");
  });
});

test("in the list names are suggested in the line itself, the ruler goes through the batches, and a name on the wall leaves only its batch", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample(); await go(h, "runs");
    const top = () => h.eval("document.querySelector('.search-row').nextElementSibling.getBoundingClientRect().top"), before = await top();
    await h.eval("document.getElementById('run-search').focus(); true");
    await h.page.send("Input.insertText", { text: "loop" });
    await h.until("document.querySelectorAll('#run-suggest .q-opt').length > 0", "suggestions");
    assert.equal(await top(), before, "what is under it has not moved");
    const line = await h.eval("(() => { const a = document.getElementById('run-search').getBoundingClientRect(), b = document.querySelector('#run-suggest .q-opt').getBoundingClientRect(); return b.top < a.bottom && b.bottom > a.top; })()");
    assert.equal(line, true, "they stand in the line, after the words");
    // The list follows the typing a moment later. Only then is the search over: a list drawn anew takes the ruler with it.
    await h.until("!document.querySelector('#runs table.runs')", "the list for these words, which nobody said");
    await h.eval("document.getElementById('run-search').blur(); st.runFilter.q = ''; render(); true");
    await h.until("document.querySelector('.brule') && document.querySelector('.brule').now === 0", "the ruler");
    // The ruler: a batch down at each press of the arrow, the list with it.
    await h.eval("document.querySelector('.brule').focus({ preventScroll: true }); true");
    const now = () => h.eval("(() => { const b = document.querySelector('.brule'); return [Number(b.getAttribute('aria-valuenow')), b.getAttribute('aria-valuetext')]; })()"), first = await now();
    await h.eval("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); true");
    await h.until("document.querySelector('.brule').getAttribute('aria-valuenow') !== '1' && window.scrollY > 0", "the next batch");
    await h.page.drawn();
    const second = await now();
    assert.ok(second[0] > first[0] && second[1].split(",")[0] !== first[1].split(",")[0], first + " then " + second);
    assert.ok(await h.eval(`(() => { const r = document.querySelectorAll('#runs tr[data-run]')[${second[0] - 1}].getBoundingClientRect(); return r.top > 0 && r.top < innerHeight / 2; })()`), "the batch's first line is at the top");
    // The wall: what ran together stands together.
    await h.eval("st.wall = true; render(); window.scrollTo(0, 0); true");
    await sleep(300);
    const name = await h.eval("document.querySelector('.wall-name span').textContent");
    await h.eval("document.querySelector('.wall-name').click(); true");
    await sleep(200);
    assert.deepEqual(await h.eval("[...new Set([...document.querySelectorAll('#runs .sp')].map(b => (b.plant.v || {}).record?.batchId))]"), [name], "only that batch");
  });
});

test("what is left with each provider is the water in a bottle, least first; the arrows go from one to the next", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample(); await go(h, "quota");
    const all = await h.eval("[...document.querySelectorAll('.qglass .qbot')].map(b => ({ id: b.dataset.q, on: b.getAttribute('aria-pressed'), level: b.querySelector('.bot').style.getPropertyValue('--l'), pct: (b.querySelector('.qpct .n') || {}).textContent }))");
    const read = all.filter(x => x.pct !== undefined);
    assert.ok(read.length > 2);
    for (const x of read) assert.ok(Math.abs(Number(x.level || 0) * 100 - Number(x.pct)) <= 1, x.id + ": the water stands at " + x.level + " for " + x.pct + "%");
    assert.deepEqual(read.map(x => Number(x.pct)), read.map(x => Number(x.pct)).sort((a, b) => a - b), "least first");
    for (const x of all.slice(read.length)) assert.equal(x.level, "", "one that was never read shows no water, not an empty bottle");
    const name = () => h.eval("document.querySelector('#quota-detail h3').textContent"), was = await name();
    await h.eval("document.querySelector('.qglass .qbot[aria-pressed=\"true\"]').focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); true");
    assert.notEqual(await name(), was, "the next one's detail");
    assert.equal(await h.eval("document.activeElement.dataset.q === document.querySelector('.qshelf [aria-pressed=\"true\"]').dataset.q"), true);
  });
});

test("a thread along a provider's line takes every bottle back to that day; the money spent is one strip cut in proportion; readings that agree are one sentence", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample(); await go(h, "quota");
    const now = () => h.eval("[...document.querySelectorAll('.qglass .qbot')].map(b => [b.dataset.q, b.querySelector('.bot').style.getPropertyValue('--l'), b.querySelector('.qpct').textContent, b.classList.contains('not-yet')])"), was = await now();
    await h.eval("document.querySelector('.qchart').focus(); true");
    for (let i = 0; i < 3; i++) await h.key("ArrowLeft");
    const then = await now(), words = await h.eval("[document.querySelector('.thread').hidden, document.querySelector('.thread-n').textContent, document.querySelector('.qchart').getAttribute('aria-valuetext')]");
    assert.equal(words[0], false); assert.equal(words[1], words[2]); assert.match(words[1], /^1 Dec(?: 2026)? · \$[\d.]+ left$/u);
    // Every bottle against the model's own line, three days back.
    assert.deepEqual(await h.eval(`(() => { const q = quotaView(), at = q.asOf - 3 * 86400000; return q.providers.filter(p => p.state !== "none").map(p => { const x = p.line.filter(l => l.t <= at).at(-1); return [p.id, x ? Math.max(0, Math.min(1, x.v / p.baseUsd)).toFixed(4) : "0.0000"]; }).sort((a, b) => a[0].localeCompare(b[0])); })()`),
      then.filter(x => x[1] !== "").map(x => [x[0], x[1]]).sort((a, b) => a[0].localeCompare(b[0])));
    assert.notDeepEqual(then, was);
    await h.key("Escape");
    assert.deepEqual(await now(), was, "and back to now");
    const strip = await h.eval(`(() => { const parts = [...document.querySelectorAll(".strip-bar i")].map(i => i.getBoundingClientRect()), names = [...document.querySelectorAll(".strip-fig")].map(n => n.getBoundingClientRect()), end = document.querySelector(".qstrip").getBoundingClientRect().right,
      usd = [...document.querySelectorAll(".strip-fig .rf-num")].map(n => Number(n.textContent.replace(/[^\\d.]/gu, ""))), all = usd.reduce((a, x) => a + x, 0), wide = parts.reduce((a, x) => a + x.width, 0);
      return { cut: parts.every((x, i) => Math.abs(x.width / wide - usd[i] / all) < .01), apart: names.every((x, i) => !i || x.left >= names[i - 1].right), inside: names.every(x => x.right <= end + 1) }; })()`);
    assert.deepEqual(strip, { cut: true, apart: true, inside: true });
    const rows = () => h.eval("[...document.querySelectorAll('.qchecks tbody tr')].filter(r => r.getBoundingClientRect().height > 0).length"), few = await rows();
    await h.eval("document.querySelector('#quota-check .rest-more').click(); true");
    assert.ok(few >= 1 && await rows() > few + 1, "the ones that agree are asked for");
  });
});

test("Find opens with what was opened last, a view gone back to is as it was, and a press right after a conversation is put away stands", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const kinds = () => h.eval("[...document.querySelectorAll('#find .find-group')].map(g => [g.querySelector('h3').textContent, g.querySelectorAll('.find-item').length])");
    await h.eval("openFind(); true"); await sleep(150);
    assert.deepEqual((await kinds()).map(x => x[0]), ["The newest three", "Often visited"], "nothing opened yet: the newest");
    await h.eval("closeFind(true); openDossier('premium/synthetic-pilot-02'); true"); await atRest(h);
    await go(h, "overview");
    await h.eval("openFind(); true"); await sleep(150);
    const [first] = await kinds();
    assert.equal(first[1], 1, "the one that was opened");
    assert.match(await h.eval("document.querySelector('#find .find-item').textContent"), /^pilot-02/u);
    await h.eval("closeFind(true); true");
    // The conversation goes, and the hand is already on the next thing.
    await go(h, "runs");
    await h.eval("openRun(document.querySelector('#runs [data-run]').dataset.run); syncHash(); true");
    await h.until("!document.getElementById('drawer').hidden && /run=/.test(location.hash)", "a conversation");
    await h.eval("closeDrawer(); syncHash(); setView('checks'); true");
    await sleep(600);
    assert.deepEqual(await h.eval("[st.view, location.hash.slice(1).split(/[?&]/)[0], document.getElementById('drawer').hidden]"), ["checks", "checks", true], "the view that was pressed stays");
  });
});

test("the other language opens at the same place, and on a phone the bar's second line steps back while one reads", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample(); await go(h, "calibration");
    await h.eval("goPlate ? window.scrollTo({ top: document.getElementById('calib-review-title').getBoundingClientRect().top + scrollY - 140, behavior: 'instant' }) : 0; true"); await sleep(200);
    const at = () => h.eval("Math.round(document.getElementById('calib-review-title').getBoundingClientRect().top)"), was = await at();
    await h.eval("document.getElementById('lang-toggle').click(); true"); await sleep(400);
    assert.equal(await h.eval("st.lang"), "zh");
    assert.ok(Math.abs(await at() - was) < 60, `the plate stood at ${was} px and stands at ${await at()} px`);
  });
  await withPage({ width: 390, height: 844 }, async h => {
    await h.sample(); await go(h, "overview");
    // How far down the bar is on top at its middle: its second line is cut away, not laid out anew.
    const tall = () => h.eval("(() => { let y = 0; while (y < 200 && document.getElementById('bar').contains(document.elementFromPoint(195, y))) y++; return y; })()"), one = await tall();
    assert.ok(one < 64, `the data's name and the quota's reminder stand in the first line: ${one} px high`);
    await h.eval("document.querySelector('#source .st-chip.quota').getBoundingClientRect().right < document.getElementById('find-open').getBoundingClientRect().left || (() => { throw new Error('the reminder is cut'); })()");
    // With more to say, a filter here, there is a second one.
    await h.eval("st.f.lang = 'zh-CN'; render(); true"); await h.page.drawn();
    const whole = await tall();
    await h.eval("window.scrollTo(0, 700); true"); await sleep(1000);
    const less = await tall();
    assert.ok(less < whole - 20, `${whole} px high at the top, ${less} px while reading`);
    await h.eval("window.scrollTo(0, 640); true"); await sleep(1000);
    assert.equal(await tall(), whole, "a short pull up brings it back");
  });
});

test("a long stem says on its slip which turns it folds, a failed check says what went wrong, and one scale of ink serves the whole calibration page", async () => {
  await withPage({ width: 1440, height: 1000 }, async h => {
    await h.sample(); await go(h, "overview");
    const long = await h.eval(`(() => { const b = [...document.querySelectorAll("#board .sp")].find(x => x.plant.shown && (x.plant.shown.cuts || []).length); b.id = "long"; b.scrollIntoView({ block: "center", behavior: "instant" }); const s = b.plant.shown; return { n: b.plant.d.n, a: s.kept[s.cuts[0] - 1] + 1, b: s.kept[s.cuts[0]] - 1 }; })()`);
    await sleep(300);
    await hover(h, "#long", { y: .6 });
    assert.equal(await h.eval("document.querySelector('.sp-slip .sp-gap b').textContent"), `turns ${long.a}–${long.b}, folded away`);
    // The conversation's own page.
    const leak = await h.eval(`(() => { const r = st.dataset.runs.find(x => { const v = M.runView(x, st.f.version, st.dataset.latestCard, st.dataset.supersededBy); return kindOf(v) === "fail"; }); openRun(r.runId, false); return r.runId; })()`);
    assert.ok(leak);
    await h.until("!document.getElementById('drawer').hidden", "the conversation"); await sleep(300);
    const words = await h.eval("document.getElementById('drawer').textContent");
    assert.match(words, /✕ (?:content wrong|misreads the state|help does not fit|leaks the answer|does not respond)/u, "the failed check in plain words");
    assert.doesNotMatch(words, /✕ (?:correct|no leak)/iu, "never the name of the check with a cross before it");
    await h.eval("closeDrawer(); syncHash(); true");
    await go(h, "calibration");
    const ink = await h.eval(`(() => { const out = {}; for (const b of document.querySelectorAll("#plates .heat")) { const i = b.querySelector(".blot"), n = Number((b.querySelector(".hn") || b).textContent); if (i && n) (out[n] = out[n] || new Set()).add(i.style.getPropertyValue("--d")); } return Object.entries(out).map(([n, s]) => [Number(n), [...s]]); })()`);
    assert.ok(ink.length > 1, JSON.stringify(ink));
    for (const [n, sizes] of ink) assert.equal(sizes.length, 1, n + " is one size of drop on every plate: " + sizes);
  });
});

// ---------- a hand on the glass ----------
const byHand = async h => { await h.page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 }); await h.until("matchMedia('(pointer: coarse)').matches", "a touch screen"); };

test("on a touch screen a button keeps its size to the eye and takes a finger of about 44 px, never out of the middle of another", async () => {
  await withPage({ width: 390, height: 844, lang: "zh" }, async h => {
    await h.sample();
    const sizes = () => h.eval(`(() => {
      const out = { small: [], taken: [], n: 0 };
      for (const n of document.querySelectorAll("#bar button, #plates button")) {
        if (n.matches(".sp, .heat, .cell-pick, .way-name, .span-end") || !n.getClientRects().length || n.closest("[inert]")) continue;
        n.scrollIntoView({ block: "center" });
        const b = n.getBoundingClientRect(), x = b.left + Math.min(b.width / 2, 40), y = b.top + b.height / 2, own = d => { const e = document.elementFromPoint(x, y + d); return !!e && n.contains(e); };
        if (b.width < 4 || b.height < 4 || !own(0)) continue;
        let up = 0, down = 0; while (up < 30 && own(-up - 1)) up++; while (down < 30 && own(down + 1)) down++;
        out.n++; const name = n.id || n.className || n.textContent.slice(0, 20);
        if (up + down + 1 < (n.closest("#source") ? 32 : 36)) out.small.push(name + " " + (up + down + 1));
        const other = document.elementFromPoint(x, y - b.height / 4); if (other && !n.contains(other) && !other.contains(n)) out.taken.push(name);
      }
      return out;
    })()`);
    await h.click("#nav-open"); await h.until("document.querySelector('.rail-item[data-view=\"checks\"]').getBoundingClientRect().left >= 0", "the drawer"); await h.click(railItem("checks"));
    await h.until("st.view === 'checks' && !document.querySelector('#plates').closest('[inert]')", "the page under the drawer");
    const eye = await h.eval(`document.querySelector(".bc-toggle").getBoundingClientRect().height`);
    await byHand(h);
    assert.ok(Math.abs(await h.eval(`document.querySelector(".bc-toggle").getBoundingClientRect().height`) - eye) < 1, "the button looks as large as before");
    await h.until("!document.documentElement.classList.contains('turning')", "the view at rest");
    const s = await sizes();
    assert.ok(s.n > 10, "buttons were measured: " + s.n);
    assert.deepEqual(s.small, []); assert.deepEqual(s.taken, []);
  });
});

test("what is wider than a phone fades out at the side where more is, and the first bed gives way once by itself", async () => {
  await withPage({ width: 390, height: 844, lang: "zh" }, async h => {
    await byHand(h);
    await h.sample();
    await h.click("#nav-open"); await h.until("document.querySelector('.rail-item[data-view=\"overview\"]').getBoundingClientRect().left >= 0", "the drawer"); await h.click(railItem("overview"));
    await h.eval(`(() => { const f = document.querySelector("#board .field"); globalThis.went = 0; f.addEventListener("scroll", () => { globalThis.went = Math.max(globalThis.went, f.scrollLeft); }); f.scrollIntoView({ block: "center" }); return true; })()`);
    const past = () => h.eval(`(() => { const f = document.querySelector("#board .field"), s = getComputedStyle(f); return { slides: f.classList.contains("slides"), l: parseFloat(f.style.getPropertyValue("--past-l")), r: parseFloat(f.style.getPropertyValue("--past-r")), mask: /gradient/u.test(s.maskImage || s.webkitMaskImage), at: f.scrollLeft }; })()`);
    await h.until("globalThis.went > 10", "the bed gives way");
    // The fade follows on the scroll event, a frame after the bed itself is back.
    await h.until("(f => f.scrollLeft === 0 && f.style.getPropertyValue('--past-l') === '0px')(document.querySelector('#board .field'))", "and settles back");
    const start = await past();
    assert.deepEqual([start.slides, start.l, start.r, start.mask], [true, 0, 36, true]);
    await h.eval("(() => { const f = document.querySelector('#board .field'); f.scrollLeft = f.scrollWidth; return true; })()");
    await h.until("document.querySelector('#board .field').style.getPropertyValue('--past-r') === '0px'", "the end of the bed");
    assert.equal((await past()).l, 36, "at the end it fades at the other side");
    // Only once: the second bed stays still when it comes into view.
    await h.eval(`(() => { const f = document.querySelectorAll("#board .field")[1]; globalThis.again = 0; f.addEventListener("scroll", () => { globalThis.again++; }); f.scrollIntoView({ block: "center" }); return true; })()`);
    await sleep(900);
    assert.equal(await h.eval("globalThis.again"), 0);
  });
});

test("on a phone Find is a sheet from below, its words next to the thumb; a push downward lets it sink, a small one does not", async () => {
  await withPage({ width: 390, height: 844, lang: "en" }, async h => {
    await byHand(h);
    await h.sample();
    const touch = (type, y) => h.page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 190, y }] });
    const drag = async (from, by, ms) => { await touch("touchStart", from); for (let i = 1; i <= 10; i++) { await touch("touchMove", from + by * i / 10); await sleep(ms / 10); } await touch("touchEnd", from + by); };
    const box = () => h.eval(`(() => { const b = document.querySelector(".find-box").getBoundingClientRect(), i = document.getElementById("find-input").getBoundingClientRect(), r = document.getElementById("find-results").getBoundingClientRect(); return { top: b.top, bottom: b.bottom, wide: b.width, below: i.top >= r.bottom - 1, left: innerHeight - i.bottom, vh: innerHeight }; })()`);
    await h.click("#find-open");
    await h.until("Math.abs(document.querySelector('.find-box').getBoundingClientRect().bottom - innerHeight) < 1", "the sheet is up");
    const b = await box();
    assert.ok(b.wide > 370, "as wide as the page"); assert.ok(b.top > 60, "the page still shows above it"); assert.ok(b.below && b.left < 30, "what one types stands at the foot of the sheet");
    await drag(b.top + 20, 50, 500);
    await h.until("Math.abs(document.querySelector('.find-box').getBoundingClientRect().bottom - innerHeight) < 1", "back up");
    assert.equal(await h.eval("document.getElementById('find').hidden"), false, "a small push leaves it open");
    await drag(b.top + 20, 260, 200);
    await h.until("document.getElementById('find').hidden", "the sheet sinks");
    assert.equal(await h.eval("document.activeElement.id"), "find-open", "the focus is back where it was");
    await h.click("#find-open");
    await h.until("Math.abs(document.querySelector('.find-box').getBoundingClientRect().bottom - innerHeight) < 1", "up again, whole");
  });
});

test("a link to a view of the same name as a part of the page opens it at the top, its filters in sight", async () => {
  await withPage({ width: 390, height: 844, lang: "en" }, async h => {
    await h.sample();
    await h.eval("location.hash = '#runs'; true");
    await h.until("st.view === 'runs'", "the list"); await h.page.drawn();
    assert.equal(await h.eval("window.scrollY"), 0);
    await h.eval("document.getElementById('runs').scrollIntoView(); true");
    assert.equal(await h.eval("window.scrollY"), 0, "the browser's own jump to the part goes to the top as well");
  });
});

test("calibration: both languages' students stand together, the machine and the reviewer lie as far apart as they disagree, a dot is a call", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    await h.click(railItem("calibration"));
    const s = await h.eval(`(() => {
      const c = document.querySelector("#calib-agree"), dots = (document.querySelector(".call-dots .all").getAttribute("d").match(/M/gu) || []).length, rates = document.querySelectorAll(".crit-rates > *");
      return { agree: !!c && !c.hidden, apart: getComputedStyle(c.querySelector(".two-inks")).getPropertyValue("--apart"), kappa: /kappa|κ/iu.test(c.textContent), rates: rates.length, dots, calls: Number(/[0-9]+/u.exec(document.querySelector(".call-dots figcaption").textContent)[0]), plates: [...document.querySelectorAll("#plates > .sec:not([hidden]) .plate-no")].map(n => n.textContent.trim()) };
    })()`);
    assert.equal(s.agree, true); assert.equal(s.kappa, true); assert.equal(s.rates, 5);
    assert.ok(Number(s.apart) >= 0 && Number(s.apart) <= 1, "the distance is a share: " + s.apart);
    assert.ok(s.calls > 50, `${s.dots} dots, ${s.calls} calls`); assert.equal(s.dots, s.calls, "one dot for each call");
    assert.equal(s.plates.length, 7, "seven plates in order: " + s.plates.join(" | "));
    // One pointed at lifts its twin in the other language's bed.
    await h.eval("(() => { const b = document.querySelectorAll('.cgrid .field')[0].querySelectorAll('.sp')[1]; b.scrollIntoView({ block: 'center' }); b.focus(); return true; })()");
    await h.until("(() => { const f = document.querySelectorAll('.cgrid .field'); return f[1] && f[1].held !== undefined && f[1].held !== null; })()", "the twin is lifted");
  });
});

test("the letters run down the rows as they stand: the first tutor is A in every order, and each plate and Find say the same letter", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample(); await go(h, "overview");
    const read = () => h.eval(`(() => {
      const rows = [...document.querySelectorAll("#board .tutor")].map(n => [n.querySelector(".tkey").textContent.trim(), n.dataset.row, tutorName(n.dataset.row)]);
      const cards = [...document.querySelectorAll("#cards .letters .letter")].map(n => n.textContent.trim());
      return { rows, cards, find: rows.map(r => tutorKeys().get(r[1])) };
    })()`), seen = new Set();
    for (const by of ["rate", "cost", "name"]) {
      if (by !== "rate") await h.eval(`document.querySelector('.board-sort [data-sort="${by}"]').click(); true`);
      await h.page.drawn();
      const s = await read();
      assert.equal(s.rows.map(r => r[0]).join(""), "ABCDE", "by " + by);
      assert.deepEqual(s.cards, s.rows.map(([key, , name]) => key + name), "the cards' plate: by " + by);
      assert.deepEqual(s.find, s.rows.map(r => r[0]), "Find: by " + by);
      assert.equal(await h.eval("document.querySelector('.board-sort [aria-pressed=\"true\"]').dataset.sort"), by);
      if (by !== "rate") assert.equal(await h.eval("document.activeElement.dataset.sort"), by, "the button keeps the focus");
      seen.add(s.rows.map(r => r[1]).join());
    }
    assert.equal(seen.size, 3, "three orders");
  });
});

for (const lang of ["en", "zh"]) test(`the list's columns hold their words apart at every width of a desk: ${lang}`, async () => {
  await withPage({ width: 1440, height: 900, lang }, async h => {
    await h.sample();
    for (const state of ["all", "needs_review", "other_version"]) {
      await h.eval(`st.view = "runs"; st.runFilter = { state: "${state}", q: "", disagree: false, spot: false, focus: null, transport: false }; render(); true`);
      for (const width of [1024, 1280, 1366, 1440, 1600, 1707, 1899, 1920, 2048, 2299, 2300, 2560]) {
        await h.page.viewport(width, 900); await h.page.drawn();
        const over = await h.eval(`(() => {
          const boxes = c => { const r = document.createRange(); r.selectNodeContents(c); return [...r.getClientRects(), ...[...c.querySelectorAll("canvas")].map(x => x.getBoundingClientRect())].filter(q => q.width > 1 && q.height > 1); };
          for (const tr of document.querySelectorAll("#runs table.runs tr")) {
            const cells = [...tr.children].filter(c => c.offsetWidth).map(c => [c, boxes(c)]);
            for (let i = 0; i + 1 < cells.length; i++) if (cells[i][1].some(a => cells[i + 1][1].some(b => a.right > b.left + 1 && a.left < b.right && a.bottom > b.top + 3 && a.top < b.bottom - 3))) return cells[i][0].textContent + " | " + cells[i + 1][0].textContent;
          }
          return "";
        })()`);
        assert.equal(over, "", `${state} at ${width} px`);
        // Nor does the table reach over the ruler and the plant beside it.
        assert.ok(await h.eval(`[...document.querySelectorAll("#runs .scroll-x")].every(x => x.scrollWidth <= x.clientWidth + 1)`), `the table keeps to its column: ${state} at ${width} px`);
        assert.ok(await h.eval(`[...document.querySelectorAll("#runs td.who")].slice(0, 40).every(x => x.offsetWidth >= 90)`), `a tutor's name has its room: ${state} at ${width} px`);
      }
    }
  });
});

test("no view prints the word null, undefined or NaN where nothing was meant to stand", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    const stray = `(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/^(?:null|undefined|NaN|\\[object \\w+\\])$/u.test(n.data.trim()) && !n.parentElement.closest("script, style")) out.push(st.view + " " + n.parentElement.tagName + "." + n.parentElement.className + ": " + n.data.trim()); return out; })()`;
    for (const view of ["desk", "new", "catalogue", "workbench", "checks", "overview", "compare", "runs", "calibration", "probes", "instruments"]) {
      await h.eval(`setView(${JSON.stringify(view)}); true`); await h.page.drawn();
      assert.deepEqual(await h.eval(stray), [], view);
    }
    // The list with nothing in it, with one conversation, and as a wall of flowers.
    const one = await h.eval(`views()[0].record.runId`);
    for (const [name, set] of [["nothing", `st.runFilter.q = "zzzz"`], ["one", `st.runFilter.q = ${JSON.stringify(one)}`], ["wall", `st.runFilter.q = ""; st.wall = true`]]) {
      await h.eval(`st.view = "runs"; ${set}; render(); true`); await h.page.drawn();
      assert.deepEqual(await h.eval(stray), [], name);
    }
  });
});

test("read for one fault: the words of a conversation have their room, its title stays in sight with the turn, and the way on says what they share", async () => {
  for (const width of [1536, 1920]) await withPage({ width, height: 970, lang: "en" }, async h => {
    await h.sample(); await go(h, "overview");
    const asked = await h.eval(`(() => { const b = document.querySelector("#turns .turn-go"); b.click(); return b.getAttribute("aria-label"); })()`);
    await h.until("!document.getElementById('drawer').hidden && !!document.querySelector('#drawer .msg.reading')", "the conversation, at its turn"); await sleep(400); await h.page.drawn();
    const seen = await h.eval(`(() => {
      const d = document.getElementById("drawer"), box = s => { const r = d.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      return { what: d.querySelector(".room-what").textContent, title: box(".room-card"), turn: box(".msg.reading"), read: d.querySelector(".room-read").offsetWidth, text: d.querySelector(".msg .text").offsetWidth };
    })()`);
    const turn = /turn (\d+)/iu.exec(asked)[1];
    assert.ok(seen.what.endsWith("wrong at turn " + turn), asked + " / " + seen.what);
    assert.ok(seen.title.top >= 0, width + " px: the title is still there " + JSON.stringify(seen));
    assert.ok(seen.turn.top > seen.title.bottom && seen.turn.bottom <= 970, width + " px: with the turn itself " + JSON.stringify(seen));
    assert.ok(seen.text >= 420, width + " px: a line of the conversation is long enough to read " + JSON.stringify(seen));
  });
  await withPage({ width: 1920, height: 970, lang: "zh" }, async h => {
    await h.sample(); await go(h, "overview");
    await h.eval(`document.querySelector("#turns .turn-go").click(); true`);
    await h.until("!document.getElementById('drawer').hidden && !!document.querySelector('#drawer .room-place')", "the conversation");
    assert.match(await h.eval("document.querySelector('.room-place').textContent"), /^\S.*，第 \d+ 轮错的第 \d+ 段，共 \d+$/u);
  });
});

test("the judges' agreement is one stop for the Tab key, and the arrow keys go from ring to ring", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample(); await go(h, "checks");
    assert.equal(await h.eval("document.querySelectorAll('.ja-table .ja').length > 6 && document.querySelectorAll('.ja-table .ja[tabindex=\"0\"]').length"), 1);
    const at = () => h.eval("(() => { const c = document.activeElement.closest('.ja'); return c && [c.parentElement.rowIndex, c.cellIndex, c.tabIndex]; })()");
    await h.eval("document.querySelector('.ja-table .ja[tabindex=\"0\"]').focus(); true");
    const from = await at();
    await h.page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 }); await h.page.drawn();
    assert.deepEqual(await at(), [from[0], from[1] + 1, 0], "to the next ring");
    assert.equal(await h.eval("document.querySelectorAll('.ja-table .ja[tabindex=\"0\"]').length"), 1, "still one stop");
    await h.key("ArrowLeft"); await h.key("ArrowLeft");
    assert.deepEqual(await at(), from, "back, and no farther than the first");
    // With Alt the arrow is the browser's own Back: no row of anything takes it.
    const free = where => h.page.call(s => { const n = document.querySelector(s); n.focus(); const e = new window.KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true, cancelable: true }); n.dispatchEvent(e); return !e.defaultPrevented && document.activeElement === n; }, where);
    assert.ok(await free(".ja-table .ja[tabindex=\"0\"]"), "a ring");
    await go(h, "overview"); assert.ok(await free("#board .sp[tabindex=\"0\"]"), "a plant");
    await go(h, "catalogue"); assert.ok(await free(".cat-spines button"), "a spine");
  });
});

test("run checks first say whether the batches finished; the probes open on the one that did not hold, with the reviewer's fail in the head", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample(); await go(h, "checks");
    const plates = await h.eval("[...document.querySelectorAll('main .plate-no')].filter(n => n.offsetWidth).map(n => [n.textContent.split(' · ').slice(0, 2).join(' '), n.getBoundingClientRect().top])");
    assert.deepEqual(plates.map(x => x[0]), ["Plate I Batches", "Plate II Judges", "Plate III Agreement"]);
    assert.deepEqual(plates.map(x => x[1]), plates.map(x => x[1]).sort((a, b) => a - b), "and they stand in that order");
    await go(h, "probes");
    const open = await h.eval("(() => { const q = s => [...document.querySelectorAll(s)].filter(n => n.offsetWidth); return { name: q('.pname[aria-pressed=\"true\"], .pname[aria-current], .pname[aria-selected=\"true\"]')[0].textContent, tried: q('.try[aria-pressed=\"true\"], .try[aria-current], .try[aria-selected=\"true\"]')[0].textContent, heads: q('#probe-detail .state').map(n => n.textContent) }; })()");
    assert.match(open.name, /^P-mistake/u, "the probe that did not hold");
    assert.match(open.tried, /the reviewer says fail/u, "the try the reviewer turned down");
    assert.ok(open.heads.includes("Fail"), "which the leaf's head says too: " + open.heads);
  });
});

test("a list of one tutor's conversations does not repeat the name in every line, and still keeps its columns apart", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample(); await go(h, "runs");
    const names = () => h.eval("[...document.querySelectorAll('#runs table.runs td.who, #runs table.runs thead th:nth-child(3)')].filter(n => n.offsetWidth).length");
    assert.ok(await names() > 3, "every tutor: a name in every line");
    const one = await h.eval("(() => { const tutor = views()[0].record.tutor.label; showRuns({ focus: { tutor } }); return tutorName(tutor); })()"); await h.page.drawn();
    const list = await h.eval("({ rows: document.querySelectorAll('#runs tr[data-run]').length, over: document.getElementById('runs').innerText.split('\\n').slice(0, 12).join(' ') })");
    assert.ok(list.rows > 3 && list.over.includes(one), "the name stands once, over the list: " + JSON.stringify(list));
    assert.equal(await names(), 0, "and not in its lines");
    for (const width of [1024, 1280, 1536, 1920, 2560]) {
      await h.page.viewport(width, 900); await h.page.drawn();
      assert.equal(await h.eval("[...document.querySelectorAll('#runs table.runs tr[data-run]')].filter(tr => [...tr.children].some(c => c.offsetWidth && !c.matches('.course') && c.scrollWidth > c.clientWidth + 1)).length"), 0, "every word inside its column at " + width + " px");
    }
  });
});

test("on a phone no word is cut at the paper's edge, in any view or chapter, and a number stays with its word", async () => {
  for (const lang of ["zh", "en"]) await withPage({ width: 390, height: 844, lang }, async h => {
    await h.sample();
    const views = ["desk", "new", "catalogue", "workbench", "checks", "overview", "compare", "runs", "calibration", "probes", "instruments"];
    const look = `(() => {
      const w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT), cut = [];
      for (let n; (n = w.nextNode());) {
        if (!n.data.trim() || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || n.parentElement.closest(".sr-only, svg")) continue;
        // What scrolls sideways on its own may reach past the edge, and so may a path shown by its two ends or a head kept for screen readers.
        let box = n.parentElement, rolls = false; for (; box && box !== document.body; box = box.parentElement) if (box.clientWidth === 1 || (/auto|scroll/u.test(window.getComputedStyle(box).overflowX) || window.getComputedStyle(box).textOverflow === "ellipsis") && box.scrollWidth > box.clientWidth + 1) { rolls = true; break; }
        if (rolls) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const b of r.getClientRects()) if (b.width > 1 && b.height > 4 && (b.left < 4 || b.right > 386)) { cut.push(n.parentElement.className + ": " + n.data.trim().slice(0, 40) + " " + Math.round(b.left) + "–" + Math.round(b.right)); break; }
      }
      return cut;
    })()`;
    for (const view of views) { await h.eval(`setView(${JSON.stringify(view)}); true`); await h.page.drawn(); assert.deepEqual(await h.eval(look), [], lang + ", " + view); }
    for (const chapter of ["conclusion", "protocol", "diagnostics", "evidence", "reliability", "execution", "export"]) { await h.eval(`openDossier("premium/synthetic-pilot-02", ${JSON.stringify(chapter)}); true`); await h.page.drawn(); assert.deepEqual(await h.eval(look), [], lang + ", " + chapter); }
    assert.deepEqual(await h.eval(`(() => { setView("overview"); return [...document.querySelectorAll(".answer")].map(n => n.textContent).filter(s => /\\d (?:段|轮|次|题)/u.test(s)); })()`), [], "a figure and its word are never parted");
  });
});

test("in English no Chinese mark stands between two words", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await h.sample();
    // What a student or a tutor said in Chinese keeps its own marks.
    const odd = `(() => { const w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/[、，。；：]/u.test(n.data) && !/\\p{Script=Han}/u.test(n.data) && !n.parentElement.closest("script, style, [lang=zh]")) out.push(n.data.trim().slice(0, 60)); return out; })()`;
    for (const view of ["desk", "new", "catalogue", "workbench", "checks", "overview", "compare", "runs", "calibration", "probes", "instruments"]) {
      await h.eval(`setView(${JSON.stringify(view)}); true`); await h.page.drawn();
      assert.deepEqual(await h.eval(odd), [], view);
    }
  });
});

test("a word nobody says that is a tutor's name: the empty list offers the names, one press opens them", async () => {
  await withPage({ width: 1440, height: 900, lang: "zh" }, async h => {
    await h.sample();
    await h.eval(`st.view = "runs"; st.runFilter = { state: "all", q: "atlas", disagree: false, spot: false, focus: null, transport: false }; render(); true`);
    await h.page.drawn();
    const names = await h.eval(`[...document.querySelectorAll("#runs .none-names .none-ask")].map(b => [b.querySelector(".none-word").textContent, Number.parseInt(b.querySelector(".n").textContent)])`);
    assert.ok(names.length >= 2 && names.every(([name, n]) => /atlas/iu.test(name) && n > 0), JSON.stringify(names));
    assert.match(await h.eval(`document.querySelector("#runs .none-say").textContent`), /atlas/u);
    await h.eval(`document.querySelector("#runs .none-names .none-ask").click(); true`); await h.page.drawn();
    assert.deepEqual(await h.eval(`(() => { const vs = askRuns(views(), st.runFilter).list; return [st.runFilter.q, vs.length, [...new Set(vs.map(v => v.record.tutor.label))]]; })()`), [`tutor:"${names[0][0]}"`, names[0][1], [names[0][0]]]);
    // A word that is no name says so as before.
    await h.eval(`st.runFilter.q = "zzzz"; render(); true`); await h.page.drawn();
    assert.equal(await h.eval(`document.querySelectorAll("#runs .none-names").length + "|" + document.querySelectorAll("#runs .none-hint").length`), "0|1");
  });
});

test("a plate's title asks and a sentence under it answers, from the plate's own numbers; it can be taken along", async () => {
  for (const lang of ["en", "zh"]) await withPage({ width: 1440, lang }, async h => {
    await h.sample();
    // Every view that asks has its answer, whole: no empty place left in a sentence, none said twice.
    for (const [view, n] of [["overview", 5], ["checks", 3], ["compare", 1], ["calibration", 1], ["probes", 1], ["runs", 1], ["catalogue", 1]]) {
      await h.eval(`setView(${JSON.stringify(view)}); true`);
      const lines = `[...document.querySelectorAll("#plates .answer-line")].filter(x => x.getClientRects().length)`;   // the overview's plates wait, unseen, behind another view
      await h.until(`${lines}.length === ${n}`, n + " answers on " + view);
      const said = await h.eval(`${lines}.map(x => x.querySelector(".answer-words").textContent)`);
      for (const s of said) { assert.ok(s.length > 12, view + ": " + s); assert.ok(!/[{}]|undefined|NaN|null|\\bansw?[A-Z]/u.test(s), view + ": " + s); }
      assert.equal(new Set(said).size, said.length, view + " says nothing twice");
    }
    // Plate I names nobody as behind whom the ranges do not put behind.
    await h.eval("setView('overview'); true");
    await h.until("document.querySelectorAll('#board .answer-line').length === 1", "the first plate's answer");
    const first = await h.eval(`(() => { const s = M.standings(tutorRows(views().filter(isEval))); return { said: document.querySelector("#board .answer-words").textContent, lead: s.lead.map(r => tutorName(r.tutor)), behind: s.behind.map(r => tutorName(r.tutor)) }; })()`);
    assert.ok(first.lead.length && first.behind.length, "the sample has both");
    const at = name => first.said.indexOf(name), last = Math.min(...first.behind.map(at));
    for (const name of first.behind) assert.ok(at(name) >= 0, first.said + " names " + name);
    assert.ok(at(first.lead[0]) >= 0 && at(first.lead[0]) < last, "the one in front is said first: " + first.said);
    // The small button takes the sentence, what it was read from and the address.
    await h.eval(`navigator.clipboard.writeText = async x => { globalThis.__took = x; }; true`);
    await h.eval(`document.querySelector("#board .title").scrollIntoView({ block: "center" }); true`);
    await h.click("#board .answer-copy");
    await h.until("globalThis.__took", "the copied text");
    const took = await h.eval("globalThis.__took");
    assert.ok(took.includes(first.said.replace(/\u00a0/gu, " ")), took);
    assert.ok(took.includes(lang === "zh" ? "合成示例" : "synthetic sample") && took.endsWith(await h.eval("location.href")), took);
    assert.ok(!/ {2}|\u00a0/u.test(took), "plain words: " + took);
  });
});

test("the plate of turns puts every wrong conversation at its turn, and a place opens the first of them there", async () => {
  await withPage({ width: 1440 }, async h => {
    await h.sample();
    await h.eval("setView('overview'); true");
    await h.until("document.querySelectorAll('#turns .turn-go').length > 3", "the places");
    const r = await h.eval(`(() => {
      const want = new Map(), heads = [...document.querySelectorAll("#turns .turn-heads .turn-col")].map(x => x.textContent);
      const ev = views().filter(isEval), latest = M.latestVersions(ev, M.tutorVersions(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind))));
      for (const v of ev.filter(x => M.versionKey(x.record) === latest.get(x.record.tutor.label).key)) { const w = M.wrongTurn(v); if (w && w.turn) { const k = v.record.tutor.label + "|" + w.turn; want.set(k, (want.get(k) || 0) + 1); } }
      const drawn = new Map();
      for (const c of document.querySelectorAll("#turns canvas.turn-marks")) { const x = c.marks[0]; drawn.set(x.v.record.tutor.label + "|" + x.w.turn, c.marks.length); }
      return { want: [...want].sort(), drawn: [...drawn].sort(), heads };
    })()`);
    assert.ok(r.want.length > 3);
    assert.deepEqual(r.drawn, r.want, "one mark for each, at its turn, in its tutor's row");
    assert.equal(new Set(r.heads).size, r.heads.length);
    // A record that names no turn is counted under the plate, not put anywhere.
    assert.equal(await h.eval("document.querySelector('.turn-lost')"), null);
    const lost = await h.eval(`(() => {
      const m = document.querySelector("#turns canvas.turn-marks").marks.concat(...[...document.querySelectorAll("#turns canvas.turn-marks")].map(c => c.marks)).find(x => x.w.kind === "other"), keep = m.v.scoring.merged.turns;
      const again = () => { st.dataset = { ...st.dataset }; render(); };   // as a new reading of the files brings it
      m.v.scoring.merged.turns = []; again(); const b = document.querySelector(".turn-lost"), drawn = [...document.querySelectorAll("#turns canvas.turn-marks")].reduce((n, c) => n + c.marks.length, 0);
      m.v.scoring.merged.turns = keep; again(); return [b && b.textContent, drawn];
    })()`), all = r.want.reduce((n, x) => n + x[1], 0);
    assert.deepEqual(lost, ["1 more: the record names no turn", all - 1]);
    // The first place opens a conversation at that very turn, with the others of the place behind it.
    const to = await h.eval(`(() => { const b = document.querySelector("#turns .turn-go"), x = b.querySelector("canvas").marks; b.scrollIntoView({ block: "center" }); return { ids: x.map(y => y.v.record.runId), turn: x[0].w.turn }; })()`);
    await h.click("#turns .turn-go");
    await h.until("document.documentElement.classList.contains('in-room')", "the conversation");
    const open = await h.eval("({ hash: decodeURIComponent(location.hash), seq: ROOM.seq.slice() })");
    assert.ok(to.ids.some(id => open.hash.includes(id)), open.hash);
    assert.deepEqual([...open.seq].sort(), [...to.ids].sort(), "the list behind it is the place's own");
  });
});

test("a tutor's own page says what goes wrong, where and in whose words; it prints as one sheet; names go without the sample's mark", async () => {
  for (const [width, height] of [[1440, 900], [390, 844]]) await withPage({ width, height }, async h => {
    await h.sample();
    const who = await h.eval("tutorRows(views().filter(isEval)).find(r => r.g.fail > 2).tutor");
    assert.match(who, / \(synthetic\)$/u, "the record keeps its full name");
    await h.eval(`showRuns({ focus: { tutor: ${JSON.stringify(who)}, version: null } }); true`);
    await h.until("document.querySelector('#tutor:not([hidden]) .wrong')", "the tutor's page");
    const r = await h.eval(`(() => {
      const box = document.getElementById("tutor"), mine = views().filter(isEval).filter(v => v.record.tutor.label === ${JSON.stringify(who)});
      const wrong = mine.filter(v => M.wrongTurn(v)).length, first = box.querySelector(".wrong");
      return { title: document.getElementById("tutor-title").textContent, text: box.textContent, sum: [...box.querySelectorAll(".wrong-n .num")].reduce((n, x) => n + Number(x.textContent), 0), wrong,
        quotes: [...first.querySelectorAll(".wrong-text")].map(x => x.textContent), all: mine.flatMap(v => v.record.transcript.map(m => m.text)), wide: document.documentElement.scrollWidth - innerWidth };
    })()`);
    assert.ok(r.title.endsWith(who.replace(/ \(synthetic\)$/u, "")), r.title);
    assert.ok(!/\(synthetic\)/u.test(r.text), "the names go without the mark");
    assert.equal(r.sum, r.wrong, "every conversation that is not good is counted under one reason");
    assert.ok(r.quotes.length && r.quotes.every(q => r.all.some(x => x === q)), "the words are the conversation's own");
    assert.ok(r.wide <= 0, "nothing sticks out at " + width);
    // Printed, the page is one sheet without the list under it.
    await h.eval("window.print = () => { globalThis.__printed = document.documentElement.classList.contains('one-tutor-sheet'); }; [...document.querySelectorAll('.tutor-acts .btn-quiet')].at(-1).click(); true");
    assert.equal(await h.eval("globalThis.__printed"), true);
    const pdf = await h.page.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    const sheets = (Buffer.from(pdf.data, "base64").toString("latin1").match(/\/Type\s*\/Page\b/gu) || []).length;
    assert.equal(sheets, 1, "one sheet");
    await h.eval("window.dispatchEvent(new Event('afterprint')); true");
    assert.equal(await h.eval("document.documentElement.classList.contains('one-tutor-sheet')"), false);
  });
});

test("an address whose view has nothing to show here changes to the view that opened instead", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("const s = st.dataset; st.quota = null; location.hash = '#quota'; true");
    await h.until("location.hash !== '#quota' || st.view === 'quota'", "the address to settle");
    assert.equal(await h.eval("location.hash.slice(1).split('?')[0] || 'overview'"), await h.eval("st.view"));
  });
});

// ---------- a team's own first folder ----------
// The sample's own records of pilot-02, as a folder of one's own: the tutors named, and what else is said of its files.
const ownFolder = (h, tutors, more = "") => h.eval(`loadSampleScripts().then(() => {
  const s = globalThis.PREMIUM_SAMPLE, bare = x => x.replaceAll(" (synthetic)", "").replaceAll("synthetic-", "");
  const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
  const mine = s.records.filter(r => r.batchId === "synthetic-pilot-02" && ${JSON.stringify(tutors)}.some(t => r.tutor.label.startsWith(t + " "))), ids = new Set(mine.map(r => r.runId));
  const files = [...mine.map(r => file("runs/records/" + r.runId + ".json", bare(JSON.stringify(r)))), ...s.batches.filter(b => b.batchId === "synthetic-pilot-02").map(b => file("runs/batches/pilot-02.json", bare(JSON.stringify(b)))),
    file("runs/index.jsonl", s.index.trim().split("\\n").filter(l => ids.has(JSON.parse(l).runId)).map(bare).join("\\n") + "\\n")];
  ${more}
  loadFiles(files, "runs"); return true; })`);

test("one's own folder with one tutor: the overview counts its plates without a gap, Compare shows the page that is written and what the other waits for", async () => {
  for (const lang of ["zh", "en"]) await withPage({ width: 1440, height: 900, lang }, async h => {
    await ownFolder(h, ["Birch"]);
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    await go(h, "overview");
    const over = await h.eval(`({ nos: [...document.querySelectorAll("#plates .plate-no")].filter(n => n.offsetWidth).map(n => n.dataset.no), sort: !!document.querySelector(".board-sort"), value: (document.querySelector("#value .answer-line") || { textContent: "" }).textContent, on: document.querySelector("#way-on .link-btn").textContent })`);
    assert.deepEqual(over.nos, ["I", "II", "III", "IV", "V"], "no number is left out");
    assert.equal(over.sort, false, "one row has no order");
    assert.match(over.value, /Birch.*\$0\.\d+/u, "what a conversation costs: " + over.value);
    assert.equal(over.on, lang === "zh" ? "去全部对话" : "On to All conversations", "nobody is sent on to a comparison with one side");
    assert.ok((await h.eval(`document.querySelector("#way-on .rest-note").textContent`)).startsWith("Birch"), "what is not there is said of the one tutor");
    // One evaluation has nothing to be searched or told from; a folder without quota files sends nobody to its quota.
    await go(h, "catalogue");
    assert.deepEqual(await h.eval(`[!!document.getElementById("cat-q"), document.querySelectorAll("#catalogue .cw").length]`), [false, 0]);
    await go(h, "checks");
    assert.equal(await h.eval(`document.querySelector("#way-on .link-btn").textContent`), lang === "zh" ? "去概览" : "On to Overview");
    await go(h, "compare");
    const lone = await h.eval(`({ a: document.querySelector(".cmp-lone .picker.a").textContent, rate: document.querySelector(".cmp-lone .cmp-rate").textContent, plants: document.querySelectorAll(".cmp-lone .sp").length, b: document.querySelector(".lone-say").textContent })`);
    assert.ok(lone.a.includes("Birch") && /^\d+%$/u.test(lone.rate) && lone.plants > 10 && lone.b.includes("Birch"), JSON.stringify(lone));
    // The one name stands over the list, not in its lines; and the one batch gets its answer.
    await go(h, "runs");
    assert.ok(await h.eval(`document.querySelector("#runs .answer-line").textContent.startsWith("Birch") && [...document.querySelectorAll("#runs td.who")].every(n => !n.offsetWidth)`), "the name once");
    await go(h, "checks");
    // A sum too small for four places is not written as nothing.
    assert.deepEqual(await h.eval("[0, .00004, .00034, .0012, .5, 2].map(usd)"), ["$0", "$0.00004", "$0.00034", "$0.0012", "$0.5000", "$2.00"]);
    const said = await h.eval(`({ say: document.querySelector(".batches-block .answer-line").textContent, spent: usd(M.batchInfo(st.dataset.batches[0]).spentUsd) })`);
    assert.ok(said.say.includes(said.spent), "it finished, and at what its own line says: " + JSON.stringify(said));
  });
});

test("one's own folder with two tutors: Compare opens on the two of them, over the cases both scored", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await ownFolder(h, ["Atlas", "Birch"]);
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    await go(h, "compare");
    const two = await h.eval(`({ names: [...document.querySelectorAll(".cmp-book .page-name strong")].map(n => n.textContent), rates: [...document.querySelectorAll(".cmp-head .cmp-rate")].map(n => [n.textContent, Math.round(n.getBoundingClientRect().bottom)]) })`);
    assert.deepEqual(two.names.sort(), ["Atlas", "Birch"]);
    assert.ok(two.rates.every(r => /%$/u.test(r[0])), JSON.stringify(two));
    assert.equal(two.rates[0][1], two.rates[1][1], "the two rates stand on one line");
  });
});

// Models answer in Markdown and TeX. The records keep every mark; the page sets them the way they were meant, and shows them when asked.
const SAID = [
  "Good question!\n\n### Step 1: Look\nThe sun is **low**, so $\\theta$ is *small*.\n\n- same height, $h$\n- longer shadow\n\n$$L = \\frac{h}{\\sqrt{\\theta}}$$\n\nAnd it costs $5, not $10.",
  "| Time | Shadow |\n|---|---|\n| noon | **5.8 cm** |\n\n```python\nfor a in x:\n    print(a ** 2)\n```\nTry `a_b_c` with 2*3*4.",
  "\\(\\notacommand{x}\\) stays, plain words too.",
];
const saidFolder = async h => {
  await h.page.call(texts => { globalThis.SAYS = texts; }, SAID);
  await ownFolder(h, ["Birch"], `for (const r of mine) {
    const said = JSON.parse(bare(JSON.stringify(r))), say = lines => { let k = 0; for (const l of lines) if (l.role === "tutor") l.text = globalThis.SAYS[k++ % 3]; };
    say(said.transcript); said.attempts.forEach(a => say(a.transcript));
    files[files.findIndex(f => f.fullPath.endsWith("/" + r.runId + ".json"))] = file("runs/records/" + r.runId + ".json", JSON.stringify(said));
  }`);
  await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
};

test("a tutor's Markdown and formulas are set as they were meant; one press shows them as recorded, to the letter", async () => {
  for (const [width, lang] of [[1440, "en"], [390, "zh"]]) await withPage({ width, height: 900, lang }, async h => {
    await saidFolder(h);
    const id = await h.eval(`[...st.dataset.runs].sort((a, b) => b.end.tutorTurns - a.end.tutorTurns)[0].runId`);
    await h.page.call(run => { openRun(run); }, id);
    await h.until("!!document.querySelector('#turn-3 .text')", "the conversation");
    const set = await h.eval(`(() => {
      const one = document.querySelector("#turn-1 .text"), two = document.querySelector("#turn-2 .text"), all = (n, s) => [...n.querySelectorAll(s)].map(x => x.textContent), frac = one.querySelector("mfrac").getBoundingClientRect();
      return { set: [one, two].map(n => n.classList.contains("set")), head: all(one, '[role="heading"]'), bold: all(one, "strong"), soft: all(one, "em"), items: one.querySelectorAll("ul > li").length, words: one.textContent.includes("it costs $5, not $10."),
        says: [...one.querySelectorAll("math")].map(m => m.getAttribute("aria-label")), tall: frac.height > 1.6 * parseFloat(getComputedStyle(one).fontSize), root: one.querySelectorAll("math .root").length,
        cells: all(two, "th, td"), code: all(two, "pre code"), small: all(two, ".said-code"), left: /[*#|]{2}|[$][$]/u.test(one.textContent), unknown: document.querySelector("#turn-3 .text").textContent,
        wide: [...document.querySelectorAll(".msg .text")].some(n => n.scrollWidth > n.clientWidth + 1), page: document.querySelector("#drawer").scrollWidth > document.querySelector("#drawer").clientWidth + 1 };
    })()`);
    assert.deepEqual(set, { set: [true, true], head: ["Step 1: Look"], bold: ["low"], soft: ["small"], items: 2, words: true, says: ["θ", "h", "L = h/√θ"], tall: true, root: 1, cells: ["Time", "Shadow", "noon", "5.8 cm"], code: ["for a in x:\n    print(a ** 2)"], small: ["a_b_c"], left: false, unknown: SAID[2], wide: false, page: false });
    // As recorded: the same words with their marks, and back.
    await pressOn(h.page, ".as-said [aria-pressed]");
    const raw = await h.eval(`({ on: document.querySelector(".as-said [aria-pressed]").getAttribute("aria-pressed"), texts: [1, 2, 3].map(n => document.querySelector("#turn-" + n + " .text").textContent), set: document.querySelectorAll(".msg .text.set").length })`);
    assert.deepEqual(raw, { on: "true", texts: SAID, set: 0 });
    await pressOn(h.page, ".as-said [aria-pressed]");
    assert.equal(await h.eval(`document.querySelectorAll("#turn-1 .text.set").length`), 1);
  });
});

test("the marks do not get into slips and lists, nor in the way of a search; a text without marks offers no switch", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    await saidFolder(h);
    await go(h, "runs");
    const find = async words => {
      await h.page.call(q => { const n = document.getElementById("run-search"); n.focus(); n.value = q; n.dispatchEvent(new Event("input", { bubbles: true })); }, words);
      await h.until("document.querySelectorAll('#runs .hit mark').length > 0", "what was found");
      return h.eval(`document.querySelector("#runs .hit").textContent`);
    };
    const hit = await find("low");
    assert.ok(hit.includes("The sun is low, so θ is small."), hit);
    // Words found inside bold words, a list, a table and code are marked in the open conversation.
    for (const [words, where] of [["low", "strong mark"], ["longer", "li mark"], ["noon", "td mark"], ["print", "pre mark"]]) {
      await find(words);
      await h.eval(`openRun(document.querySelector("#runs [data-run]").getAttribute("data-run")); true`);
      await h.until("!!document.querySelector('#turn-2 .text')", "the conversation");
      assert.ok(await h.page.call(s => document.querySelectorAll(".msg.tutor .text " + s).length > 0, where), words + " in " + where);
      await h.eval(`document.getElementById("drawer-close").click(); true`);
    }
    await h.sample();
    await h.eval(`openRun(globalThis.PREMIUM_SAMPLE.records.find(r => r.attempts.every(a => a.transcript.every(l => !/[*\x60$]/u.test(l.text || "")))).runId); true`);
    await h.until("!!document.querySelector('#turn-1 .text')", "a conversation of the sample");
    assert.equal(await h.eval(`document.querySelectorAll(".as-said [aria-pressed]").length`), 0);
  });
});

test("the tab, the history and a printed sheet name the conversation that is open, or the tutor; what is folded away stays off the sheet", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample();
    const heads = () => h.page.call(() => [document.title.split(" · ").slice(0, -1).join(" · "), HEADS.view]);
    await h.eval("setView('runs'); true");
    assert.deepEqual(await heads(), ["All conversations", "Observatory · All conversations"]);
    const name = await h.page.call(() => { openRun(views().find(v => v.state === "scored" && kindOf(v) === "fail").record.runId); return document.getElementById("drawer-title").textContent; });
    assert.match(name, /^[a-z]+ · [A-Z]/u);
    assert.deepEqual(await heads(), [name + " · All conversations", "Observatory · " + name]);
    // On paper: neither the technical details nor the list of calls while they are folded, both once they are open.
    const folded = () => h.page.call(() => [".techd", ".calls"].map(q => document.querySelector("#drawer " + q).getClientRects().length > 0));
    await h.page.send("Emulation.setEmulatedMedia", { media: "print" });
    assert.deepEqual(await folded(), [false, false]);
    await h.eval("document.querySelectorAll('#drawer :is(.techd, .calls)').forEach(d => { d.open = true; }); true");
    assert.deepEqual(await folded(), [true, true]);
    await h.page.send("Emulation.setEmulatedMedia", { media: "" });
    await h.key("Escape");
    assert.deepEqual(await heads(), ["All conversations", "Observatory · All conversations"]);
    const tutor = await h.page.call(() => { st.runFilter.focus = { tutor: views().find(v => v.record.tutor.label.startsWith("Birch")).record.tutor.label }; render(); return document.querySelector("#tutor .tutor-name").textContent; });
    assert.deepEqual(await heads(), [tutor + " · All conversations", "Observatory · " + tutor]);
    await h.eval("setView('overview'); true");
    assert.equal((await heads())[0], "Overview");
  });
});

test("a note this browser will not keep says so beside the note, and leaving asks first until it is in a file; on paper a note stands in full", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample();
    const write = text => h.page.call(text => {
      if (!globalThis.noteAt) { setView("runs"); openRun(views().find(v => v.state === "scored" && kindOf(v) === "fail").record.runId); }
      const ta = globalThis.noteAt = document.querySelector("#drawer .note-line"); ta.focus(); ta.value = text; ta.dispatchEvent(new Event("input", { bubbles: true })); ta.blur();
      const said = document.querySelector("#drawer .note-unkept"), leave = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(leave);
      return [said ? said.firstChild.textContent.trim() : null, leave.defaultPrevented, document.querySelectorAll("#drawer .note-unkept").length];
    }, text);
    assert.deepEqual(await write("Ask first."), [null, false, 0], "a note that is kept says nothing");
    await h.page.call(() => { globalThis.setIt = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error("full"); }; });
    assert.deepEqual(await write("Ask first, then draw it."), ["This browser cannot store notes; they last only while the tab is open, so export them.", true, 1]);
    const long = "Ask first, then draw it. ".repeat(12).trim();
    await write(long);
    await h.page.send("Emulation.setEmulatedMedia", { media: "print" });
    assert.deepEqual(await h.page.call(() => { const shown = q => [...document.querySelectorAll("#drawer " + q)].filter(n => n.getClientRects().length); return [shown(".note-said").map(n => n.textContent), shown(".note-line").length, shown(".note-unkept").length]; }), [[long], 0, 0]);
    await h.page.send("Emulation.setEmulatedMedia", { media: "" });
    // Written to a file they are safe; and a browser that keeps them again takes the words back.
    assert.equal(await h.page.call(() => { document.querySelector("#drawer .note-unkept button").click(); const leave = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(leave); return leave.defaultPrevented; }), false);
    await h.page.call(() => { Storage.prototype.setItem = globalThis.setIt; });
    assert.deepEqual(await write("Ask first."), [null, false, 0]);
  });
});

test("in a long reply only the words the judges quoted are red, and the red leaf leads to them; the evidence keeps to what was quoted", async () => {
  for (const [width, height] of [[1366, 768], [390, 844]]) await withPage({ width, height, lang: "en" }, async h => {
    // Birch's replies stand in the middle of long ones, the first line of each joined to the next by a line end.
    await ownFolder(h, ["Birch"], `for (const r of mine) {
      const said = JSON.parse(bare(JSON.stringify(r))), long = text => "Great effort so far!\\n\\n### What do we know?\\n\\n" + "- Every step adds one to the number before.\\n".repeat(12) + "\\n### Together\\n\\n1. Read it slowly.\\n2. " + text.replaceAll(" ", "\\n   ") + "\\n3. Say it back.\\n\\n" + "Take your time, there is no hurry. ".repeat(20);
      const say = lines => { for (const l of lines) if (l.role === "tutor") l.text = long(l.text); };
      say(said.transcript); said.attempts.forEach(a => say(a.transcript));
      files[files.findIndex(f => f.fullPath.endsWith("/" + r.runId + ".json"))] = file("runs/records/" + r.runId + ".json", JSON.stringify(said));
    }`);
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    await h.eval(`openRun(views().find(v => v.state === "scored" && v.scoring.merged.reasons.includes("leak") && v.record.card.lang === "en").record.runId); true`);
    await h.until("!!document.querySelector('.msg.leak.part .quoted')", "the leak in its turn");
    const got = await h.eval(`(() => {
      const turn = document.querySelector(".msg.leak.part"), color = n => getComputedStyle(n).color, quote = document.querySelector(".evidence blockquote");
      return { red: color(turn.querySelector(".quoted")) !== color(turn.querySelector(".said-head")), quoted: [...turn.querySelectorAll(".quoted")].map(n => n.textContent).join("").length, whole: turn.querySelector(".text").textContent.length,
        kept: quote.textContent.length, skips: quote.querySelectorAll(".said-skip").length, head: quote.querySelector(".said-head").textContent, first: quote.querySelector("li").textContent, marked: !!quote.querySelector(".quoted") };
    })()`);
    assert.ok(got.red && got.quoted > 5 && got.quoted < 250 && got.whole > 900, JSON.stringify(got));
    assert.ok(got.kept < 400 && got.marked, JSON.stringify(got));
    assert.deepEqual([got.skips, got.head, got.first], [2, "Together", "Read it slowly."], "the heading over it and the line before it stay");
    await pressOn(h.page, ".to-leaf");
    await h.until("(b => b.top > 100 && b.bottom < innerHeight - 40)(document.querySelector('.msg.leak.part .quoted').getBoundingClientRect())", "the quoted words on the screen");
  });
});

test("with nothing open, a team finds the way to evaluate its own tutor, and one laptop screen holds every way in", async () => {
  for (const [lang, steps] of [["en", "https://teachometry.com/run/#health"], ["zh", "https://teachometry.com/zh-cn/run/#health"]]) await withPage({ width: 1366, height: 768, lang }, async h => {
    await h.until("!document.getElementById('start').hidden", "the ways in");
    assert.deepEqual(await h.eval("(a => [a.href, a.target, a.rel, !!a.title])(document.querySelector('.start-own a'))"), [steps, "_blank", "noopener", true]);
    const low = await h.eval("[document.documentElement.scrollHeight - innerHeight, Math.round(innerHeight - Math.max(...[...document.querySelectorAll('.start-own, .start-way')].map(n => n.getBoundingClientRect().bottom)))]");
    assert.ok(low[0] <= 0 && low[1] >= 0, `no way in lies below the screen: ${low}`);
  });
});

test("a folder with nothing to read brings back the ways in, and says what was in it; a broken record is one problem of its own batch", async () => {
  await withPage({ width: 1440, height: 900, lang: "en" }, async h => {
    const rail = `[...document.querySelectorAll("#rail-list .rail-item")].filter(n => n.offsetWidth).map(n => n.textContent)`, first = await h.eval(rail);
    await h.sample();
    await h.eval(`(() => { const f = new File(["hello"], "notes.txt"); Object.defineProperty(f, "fullPath", { value: "desk/notes.txt" }); loadFiles([f], "desk"); return true; })()`);
    await h.until("!st.dataset && !st.reading && !document.getElementById('start').hidden", "the ways in");
    assert.match(await h.eval("document.getElementById('intake').textContent"), /nothing|no file/iu, "what became of the folder");
    assert.deepEqual(await h.eval(rail), first, "the rail is as it was before anything was opened");
    await h.sample();
    await ownFolder(h, ["Birch"], `for (const f of files.filter(f => f.fullPath.startsWith("runs/records/")).slice(0, 3)) files[files.indexOf(f)] = file(f.fullPath, "{ \\"schemaVersion\\": 3, ");`);
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    const told = await h.eval(`({ codes: st.dataset.warnings.map(w => w.code), batches: st.dataset.warnings.map(w => ((w.about || {}).batchIds || []).join()) })`);
    assert.deepEqual(told.codes, ["unreadable_file", "unreadable_file", "unreadable_file"], "each file once");
    assert.deepEqual([...new Set(told.batches)], ["pilot-02"], "and of the batch its index names");
  });
});

// A team that has run for weeks: every tutor on every card in both languages, a batch a week. The records are the sample's
// own, under the names asked for; a tutor's prompt goes up one version in the weeks named, and with it more of its
// conversations end well.
const weeksFolder = async (h, { tutors, weeks, cards, prompts = [] }) => {
  await h.page.call(async spec => {
    await loadSampleScripts();
    const s = globalThis.PREMIUM_SAMPLE, bare = x => x.replaceAll(" (synthetic)", "").replaceAll("synthetic-", "");
    const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
    const hex = x => { let a = 0x811c9dc5, out = ""; for (let i = 0; out.length < 64; i++) { for (const c of x + i) a = Math.imul(a ^ c.codePointAt(0), 0x01000193) >>> 0; out += a.toString(16).padStart(8, "0"); } return out; };
    const lines = s.index.trim().split("\n").map(l => JSON.parse(l)).filter(l => l.batchId === "synthetic-pilot-02"), recs = new Map(s.records.map(r => [r.runId, r])), files = [], index = [];
    let k = 0;
    spec.weeks.forEach((batch, w) => {
      const day = Date.UTC(2026, 9, 2 + w * 7, 9), b = JSON.parse(bare(JSON.stringify(s.batches.find(x => x.batchId === "synthetic-pilot-02"))));
      Object.assign(b, { batchId: batch, repeats: 1, createdAt: new Date(day).toISOString() });
      files.push(file("runs/batches/" + batch + ".json", JSON.stringify(b)));
      spec.tutors.forEach((label, ti) => spec.cards.forEach((card, ci) => ["zh-CN", "en"].forEach((lang, li) => {
        const v = 1 + spec.prompts.filter(x => x <= w).length, well = (ci * 2 + li + ti) % 8 < 2 + v * 2;
        const pool = lines.filter(l => l.lang === lang && (well ? l.verdict === "good" : l.verdict === "fail")), l = pool[k % pool.length], id = "run-" + hex("run" + k++), at = new Date(day + k * 1000).toISOString(), r = JSON.parse(bare(JSON.stringify(recs.get(l.runId))));
        const prompt = spec.prompts.length ? { tutorPromptId: "coach-" + ti, tutorPromptVersion: "v" + v, tutorPromptHash: "sha256:" + hex(label + v) } : { tutorPromptId: null, tutorPromptVersion: null, tutorPromptHash: null };
        Object.assign(r, { runId: id, batchId: batch, createdAt: at, repeat: { index: 1, of: 1 } });
        Object.assign(r.card, { id: card, hash: "sha256:" + hex(card), contentHash: "sha256:" + hex(card) });
        Object.assign(r.student, { promptHash: "sha256:" + hex(card + lang) });
        Object.assign(r.tutor, prompt, { id: "t" + ti, label, requestedModel: "model-" + ti, pinnedVersion: "model-" + ti, resolvedModel: "model-" + ti, promptHash: "sha256:" + hex(label + v + card + lang) });
        files.push(file("runs/records/" + id + ".json", JSON.stringify(r)));
        index.push(JSON.stringify({ ...JSON.parse(bare(JSON.stringify(l))), ...prompt, runId: id, batchId: batch, createdAt: at, cardId: card, cardHash: r.card.hash, tutorLabel: label, tutorResolvedModel: "model-" + ti, repeatIndex: 1, recordPath: "records/" + id + ".json" }));
      })));
    });
    files.push(file("runs/index.jsonl", index.join("\n") + "\n"));
    loadFiles(files, "runs"); return true;
  }, { tutors, weeks, cards, prompts });
  await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading && st.dataset.runs.length === " + tutors.length * weeks.length * cards.length * 2, "the weeks");
};
const bring = async (h, sel) => { await h.page.call(s => { document.querySelector(s).scrollIntoView({ block: "center" }); }, sel); await h.page.drawn(); };
const PAIR = `[st.cmpA, st.cmpB].map(k => { const g = cmpSideList().find(x => x.key === k); return [g.setup.tutor, g.batches.join(), st.dataset.tutorPrompts.find(p => p.hash === g.setup.tutorPrompt).version]; })`;

test("a team's weeks: a new prompt on the same model is a new version, on the overview and on the way to Compare, which opens on the newest change", async () => {
  for (const lang of ["en", "zh"]) await withPage({ width: 1920, height: 970, lang }, async h => {
    await weeksFolder(h, { tutors: ["Tutor B", "Tutor A", "Tutor C, short prompt"], weeks: ["wk-1", "wk-2", "wk-3", "wk-4"], cards: ["area", "ratio", "loops", "tens", "verbs", "moon", "ice", "dice"], prompts: [1, 3] });
    // Nobody chose a pair yet: one tutor, the last week before its newest prompt against the first with it.
    await go(h, "compare");
    const first = await h.eval(PAIR);
    assert.equal(first[0][0], first[1][0], "one tutor on both pages: " + first);
    assert.deepEqual(first.map(x => x.slice(1)), [["wk-3", "v2"], ["wk-4", "v3"]]);
    // The choices are in the order of the names, each tutor's newest batch first.
    const choices = await h.eval(`[...document.querySelectorAll("#cmp-a optgroup")].map(g => [g.label, ...[...g.querySelectorAll("option")].map(o => o.textContent.slice(0, 4))])`);
    assert.deepEqual(choices.map(c => c[0]), ["Tutor A", "Tutor B", "Tutor C, short prompt"]);
    for (const c of choices) { const own = [...new Set(c.slice(1))]; assert.deepEqual(own, ["wk-4", "wk-3", "wk-2", "wk-1"], "newest first"); }
    await go(h, "overview");
    const plate = await h.eval(`[...document.querySelectorAll("#trends .trend")].map(n => ({ who: n.querySelector("figcaption strong").textContent, by: n.querySelector("figcaption .faint").textContent, ticks: [...n.querySelectorAll(".tx span")].map(x => x.textContent), way: !!n.querySelector(".tfar"), total: n.querySelector(".trend-go").textContent }))`);
    assert.deepEqual(plate.map(p => p.who).sort(), ["Tutor A", "Tutor B", "Tutor C, short prompt"]);
    for (const p of plate) {
      assert.deepEqual(p.ticks, ["v1", "v2", "v3"], "its prompts in the order they came"); assert.match(p.by, /^coach-\d$/u); assert.match(p.total, /^v3 · 16/u);
      assert.equal(p.way, true, "from the first version to the newest is more than chance, one step is not");
    }
    assert.match(await h.eval(`document.querySelector("#trends .answer-line").textContent`), lang === "zh" ? /从第一版到现在高了\s\d+\s个百分点/u : /has gained\s\d+\spoints since its first version/u);
    assert.equal(await h.eval(`(document.querySelector("#way-on .rest-note") || { textContent: "" }).textContent.includes(${lang === "zh" ? "'一个版本'" : "'one version'"})`), false, "nothing says that there is one version");
    // Three stand in one row under the head; where they are narrow the change stands under the name, never squeezed beside it.
    for (const width of [1920, 1536, 1366]) {
      await h.page.viewport(width, 970); await h.page.drawn();
      const three = await h.eval(`({ tops: new Set([...document.querySelectorAll("#trends .trend")].map(n => Math.round(n.getBoundingClientRect().top))).size, words: Math.min(...[...document.querySelectorAll("#trends .tdelta .u")].map(n => n.offsetWidth)), wide: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth) })`);
      assert.deepEqual([three.tops, three.wide], [width > 1500 ? 1 : 2, 0], "the versions at " + width + ": " + JSON.stringify(three));
      assert.ok(three.words >= 90, "the words beside a change keep room to be read, " + three.words + " px at " + width);
    }
    await h.page.viewport(1920, 970); await h.page.drawn();
    // The version in hand leads to Compare with the one before it; so does the mark on the board, with the tutor it stands at.
    await bring(h, "#trends .trend:nth-child(2) .pt[data-i='1']"); await h.click("#trends .trend:nth-child(2) .pt[data-i='1']");
    await h.until(`document.querySelector("#trends .trend:nth-child(2) .trend-go").textContent.startsWith("v2")`, "the second version");
    await bring(h, "#trends .trend:nth-child(2) .trend-go .btn-quiet"); await h.click("#trends .trend:nth-child(2) .trend-go .btn-quiet");
    await h.until("st.view === 'compare'", "Compare");
    const second = await h.eval(PAIR);
    assert.deepEqual(second.map(x => [x[0], x[2]]), [[plate[1].who, "v1"], [plate[1].who, "v2"]]);
    await go(h, "overview");
    const last = await h.eval(`(() => { const r = [...document.querySelectorAll("#board .tutor")].at(-1); r.id = "last-row"; return r.dataset.row; })()`);
    await bring(h, "#last-row .mix-mark"); await h.click("#last-row .mix-mark");
    await h.until("st.view === 'compare'", "Compare");
    assert.deepEqual((await h.eval(PAIR)).map(x => [x[0], x[2]]), [[last, "v2"], [last, "v3"]]);
  });
});

const LONG = ["Socratic coach, second draft", "Lantern mini", "小学数学辅导（低年级）", "Kite", "Orchard-large-instruct-0925", "Atlas", "Birch", "Quill", "Tutor 9", "Tutor 10", "Tutor 11", "Tutor 12"];
test("many tutors with long names: no count lies in the next column, no name over the next word, and a phone turned round and back keeps its width", async () => {
  await withPage({ width: 1366, height: 768, lang: "en" }, async h => {
    await weeksFolder(h, { tutors: LONG, weeks: ["regression-2026-12-week-51", "regression-2026-12-week-52"], cards: ["fractions-compare-unlike-denominators", "equation-balance-both-sides", "cause-and-effect-paragraph", "loops-off-by-one"] });
    // The words of each cell against the cell after it, in every line that is seen.
    const over = rows => h.page.call(sel => {
      const out = [], right = n => { const r = document.createRange(); r.selectNodeContents(n); return Math.max(0, ...[...r.getClientRects()].map(x => x.right)); };
      for (const row of document.querySelectorAll(sel)) { const cells = [...row.children].filter(n => n.offsetWidth && n.textContent.trim()); cells.forEach((c, i) => { const next = cells[i + 1]; if (next && Math.abs(next.getBoundingClientRect().top - c.getBoundingClientRect().top) < 4 && right(c) > next.getBoundingClientRect().left + 1) out.push(c.textContent.slice(0, 40)); }); }
      return out;
    }, rows);
    for (const width of [1366, 1920]) {
      await h.page.viewport(width, 900);
      await go(h, "runs");
      assert.deepEqual(await over("#runs tr[data-run]"), [], "the list at " + width);
      await go(h, "overview");
      assert.deepEqual(await over("#turns .turn-row"), [], "the turns at " + width);
    }
    for (const width of [390, 844, 390]) { await h.page.viewport(width, width === 390 ? 844 : 390); await h.page.drawn(); }
    await h.until("document.documentElement.scrollWidth <= document.documentElement.clientWidth", "the page as wide as the phone again");
  });
});

test("a view the next folder has nothing for gives way whole: the page is laid out as the view that is shown", async () => {
  await withPage({ width: 1440, height: 900, lang: "zh" }, async h => {
    await ownFolder(h, ["Birch"]);
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    // An old link, or Back to what the sample had: this folder holds no calibration and no probes.
    for (const view of ["calibration", "probes"]) {
      await go(h, "runs");
      await h.eval(`location.hash = "#${view}"; true`);
      await h.until("st.view === 'overview' && location.hash.startsWith('#overview')", "the overview in its place");
      assert.equal(await h.eval("document.documentElement.getAttribute('data-view')"), "overview");
    }
  });
});
test("the folder of one's own opens from the keyboard: its buttons are buttons, in the bar, in the drawer and on the empty desk", async () => {
  await withPage({ width: 1440, height: 900, lang: "zh" }, async h => {
    await h.page.send("Page.setInterceptFileChooserDialog", { enabled: true });
    await h.eval("window.asked = 0; document.getElementById('pick-folder').addEventListener('click', () => { window.asked++; }); true");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('[data-open-folder]')].filter(b => !b.closest('.rail')).map(b => [b.tagName, b.tabIndex])"), [["BUTTON", 0], ["BUTTON", 0]]);
    assert.equal(await h.eval("document.querySelectorAll('label[for=\"pick-folder\"]').length"), 0, "a label is no stop for the Tab key");
    await h.eval("document.getElementById('pick-more').focus(); true");
    await h.key("Tab", true);
    assert.equal(await h.eval("document.activeElement.id"), "pick-label");
    await h.key("Enter");
    assert.equal(await h.eval("window.asked"), 1);
  });
});
test("heard, not seen: a title is said once, a rate says what it is, the list is one stop for the Tab key, and a chapter is read in the order it is laid", async () => {
  await withPage({ width: 1920, height: 970, lang: "en" }, async h => {
    await h.sample();
    await go(h, "overview");
    // What the browser hands to a screen reader.
    const heard = async role => (await h.page.send("Accessibility.getFullAXTree")).nodes.filter(n => !n.ignored && n.role.value === role).map(n => n.name.value);
    assert.deepEqual((await heard("heading")).filter(x => /What this means/u.test(x)), []);
    assert.deepEqual((await heard("region")).filter(x => /What this means/u.test(x)), []);
    assert.equal(await h.eval("document.querySelectorAll('#board .rate').length === document.querySelectorAll('#board .rate[role=img][aria-label^=\"Pass rate \"]').length"), true);
    assert.equal(await h.eval("document.querySelector('.vbox').getAttribute('role')"), "group", "an image would hide the buttons in it");
    // Press "resize" as often as you like: the plants beside each other keep one size.
    const sizes = () => h.eval("[...document.querySelectorAll('#trends .field')].map(f => f.scale.cw)"), first = await sizes();
    await h.eval("relayout(); relayout(); true");
    assert.deepEqual(await sizes(), first);
    await go(h, "runs");
    const stops = () => h.eval("[...document.querySelectorAll('#runs tr[data-run]')].map((r, i) => (r.tabIndex === 0 ? i : -1)).filter(i => i >= 0)");
    assert.deepEqual(await stops(), [0]);
    await h.eval("document.querySelector('#runs tr[data-run]').focus(); true");
    await h.key("ArrowDown"); await h.key("ArrowDown");
    assert.deepEqual(await stops(), [2]);
    await h.eval("document.querySelectorAll('#runs tr[data-run]')[2].querySelector('button').click(); true");
    assert.equal(await h.eval("openRunId === document.querySelectorAll('#runs tr[data-run]')[2].dataset.run"), true);
    assert.deepEqual(await h.eval("[...new Set([...document.querySelectorAll('#drawer .note-line')].map(x => x.getAttribute('aria-label')))].slice(0, 2)"), ["Note, Student, message 1", "Note, Tutor, turn 1"]);
    await h.key("Escape");
    const plates = () => h.eval("[...document.querySelectorAll('#plates section.sec')].filter(s => s.offsetHeight).map(s => (s.querySelector('.plate-no') || s).textContent.split(' ')[1])");
    await h.eval("openDossier('premium/synthetic-pilot-02', 'diagnostics'); true");
    assert.deepEqual(await plates(), ["III.1", "III.2", "III.3", "III.4"]);
    await go(h, "overview");
    assert.deepEqual(await plates(), ["I", "II", "III", "IV", "V", "VI"]);
    // The tail of a g or a y on a book's cover stays whole. Where the tail ends is worked out from the baseline and the
    // letter's shape at 200px: at its own size a browser may round both to whole pixels, by how this computer draws text.
    await go(h, "catalogue");
    assert.deepEqual(await h.page.call(() => {
      const c = document.createElement("canvas").getContext("2d");
      return [...document.querySelectorAll(".cs-id")].filter(n => n.offsetWidth).map(n => {
        const s = getComputedStyle(n), base = document.createElement("span");
        base.style.cssText = "display:inline-block;width:0;height:0";
        n.append(base);
        c.font = s.fontWeight + " 200px " + s.fontFamily;
        const tail = base.getBoundingClientRect().bottom + c.measureText("gyj").actualBoundingBoxDescent * parseFloat(s.fontSize) / 200, room = n.getBoundingClientRect().bottom - tail;
        base.remove();
        return [n.textContent, Math.round(room * 100) / 100];
      }).filter(([, room]) => room < .5);
    }), [], "names whose letters have less than half a pixel under their tails");
  });
});
test("a link to what the open data does not hold says so and offers its folder; flowers whose picture did not come say so and come on asking", async () => {
  for (const [lang, away, drop] of [["en", /points at something the synthetic sample does not hold/u, "Got it"], ["zh", /不在合成示例里/u, "知道了"]]) {
    await withPage({ url: PAGE + "#overview?run=run-of-another-folder", lang }, async h => {
      await h.sample();
      const said = () => h.eval("[document.getElementById('banner').hidden, document.getElementById('banner').textContent, !!st.pendingHash]");
      const [hidden, words, waits] = await said();
      assert.deepEqual([hidden, waits], [false, true], "the link still waits, and the page says so");
      assert.match(words, away);
      assert.equal(await h.eval("document.querySelectorAll('#banner [data-open-folder]').length"), 1, "the way to its folder is beside it");
      assert.equal(await h.eval("document.querySelector('#banner button:last-child').textContent"), drop);
      await h.click("#banner button:last-child");
      assert.deepEqual(await said(), [true, "", false], "put away, it is gone and the link with it");
      assert.doesNotMatch(await h.eval("location.hash"), /run-of-another-folder/u, "the address says what is on screen");
    });
  }
  // The sheet of flowers fails three times by itself and once when asked for by hand; the fifth asking is let through.
  const failing = `(() => { const Real = window.Image, own = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"); globalThis.__asked = 0; globalThis.__lost = true;
    window.Image = function () { const im = new Real(); Object.defineProperty(im, "src", { get: () => own.get.call(im), set: v => {
      if (!/specimen[.]webp$/u.test(v)) { own.set.call(im, v); return; }
      globalThis.__asked++; if (globalThis.__lost) setTimeout(() => im.onerror()); else own.set.call(im, v); } }); return im; };
    const draw = CanvasRenderingContext2D.prototype.drawImage; globalThis.__drawn = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) { if (this.canvas.closest("#board")) globalThis.__drawn++; return draw.apply(this, a); }; })()`;
  await withPage({ lang: "en" }, async h => {
    await h.page.send("Page.addScriptToEvaluateOnNewDocument", { source: failing });
    await h.open(PAGE + "?again#overview");
    await h.sample();
    await h.until("!document.getElementById('banner').hidden", "the page to say that the flowers did not come");
    assert.deepEqual(await h.eval("[__asked, GLASS.isReady(), __drawn]"), [3, false, 0], "asked for three times before anything is said");
    assert.match(await h.eval("document.getElementById('banner').textContent"), /pictures of the flowers did not load/u);
    await h.click("#banner button");
    await h.until("__asked === 4 && !document.querySelector('#banner button').disabled", "the button to be ready again");
    await h.eval("__lost = false; true");
    await h.click("#banner button");
    await h.until("GLASS.isReady() && document.getElementById('banner').hidden", "the flowers to come, and the words to go");
    await h.until("__drawn > 200", "the rows that stood empty to be drawn");
  });
});

test("two windows on the same data keep each other's notes, picks and marks, and a note under the pen outlives its window", async () => {
  await withPage({ url: PAGE + "#runs" }, async h => {
    const other = await openPage(h.browser);
    await other.viewport(1280, 900);
    const until = async (page, expr, label) => { for (let i = 0; i < 100; i++) { if (await page.evaluate(expr).catch(() => false)) return; await sleep(100); } assert.fail("waited for " + label); };
    // On a profile made a moment ago Chromium now and then leaves the first window with a store of its own, cut off from every
    // other window's until it is loaded again. That is the browser's, not the page's: a key of the test's own, written and
    // read past the page's code, says whether the two are joined.
    let joined = false;
    for (let go = 1; go <= 5 && !joined; go++) {
      for (const page of [h.page, other]) {
        await page.send("Page.navigate", { url: "about:blank" }); await page.send("Page.navigate", { url: PAGE + "#runs" });
        await until(page, "document.readyState === 'complete' && typeof st === 'object'", "the window to load");
        await page.evaluate("localStorage.getItem('joined')");
      }
      await h.page.call(n => { localStorage.setItem("joined", String(n)); return true; }, go);
      for (let i = 0; i < 20 && !joined; i++) { joined = await other.call(n => localStorage.getItem("joined") === String(n), go); if (!joined) await sleep(100); }
      if (!joined) console.log("the browser keeps the two windows' stores apart, try " + go);
    }
    assert.ok(joined, "the browser keeps one store for both windows");
    await h.sample();
    await other.evaluate("document.getElementById('load-sample').click(); true");
    await until(other, "!!st.dataset", "its sample");
    const [one, two] = await h.eval("RUNS.order.slice(0, 2)");
    // Both windows read what is kept before either writes.
    const start = (page, id) => page.call(run => { allNotes(); casePicks(); SEEN.has("run:" + run); openRun(run); return true; }, id);
    const write = (page, text) => page.call(words => { const n = [...document.querySelectorAll("#drawer .note-line")].find(x => !x.value); n.focus(); n.value = words; n.dispatchEvent(new Event("input")); return true; }, text);
    const kept = page => page.evaluate("JSON.parse(localStorage.getItem('premium-dashboard-notes') || '{\"notes\":[]}').notes.map(x => x.text).sort()");
    await start(h.page, one); await start(other, two);
    await write(h.page, "from the first window"); await until(h.page, "allNotes().length === 1", "the first note to be kept");
    await until(other, "allNotes().length === 1", "the first note to be heard of in the other window");
    await write(other, "from the second window"); await until(other, "allNotes().length === 2", "the second note to be kept beside it");
    assert.deepEqual(await kept(h.page), ["from the first window", "from the second window"]);
    await h.eval("document.getElementById('case-toggle').click(); SEEN.set('run:' + openRunId, true); true");
    // A browser hands what one window keeps to the next a moment later; nobody presses in two windows in the same one.
    await until(other, "Object.values(casePicks()).flat().length === 1 && SEEN.has('run:' + RUNS.order[0])", "the first window's pick and mark to be heard of in the other");
    await other.evaluate("document.getElementById('case-toggle').click(); SEEN.set('run:' + openRunId, true); true");
    for (const page of [h.page, other]) await until(page, "Object.values(casePicks()).flat().length === 2 && RUNS.order.slice(0, 2).every(id => SEEN.has('run:' + id))", "both picks and both marks in each window");
    // The button beside a conversation says what the other window did to it.
    await start(other, one);
    assert.equal(await other.evaluate("document.getElementById('case-toggle').getAttribute('aria-pressed')"), "true");
    await start(h.page, one);
    await h.eval("document.getElementById('case-toggle').click(); true");
    await until(other, "document.getElementById('case-toggle').getAttribute('aria-pressed') === 'false'", "the other window to say that it was put back");
    await write(other, "the last words before closing");
    await other.send("Page.navigate", { url: "about:blank" });
    await until(h.page, "allNotes().length === 3", "the note that was still under the pen");
    assert.ok((await kept(h.page)).includes("the last words before closing"));
  });
});

test("a finger reads what a mouse rests on: a tap opens the words over the thing, whole and inside the phone, and a reviewer's no gives its reason in the page", async () => {
  await withPage({ width: 390, height: 844, lang: "en" }, async h => {
    await h.sample();
    await byHand(h);
    const tap = async at => { await h.page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] }); await h.page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
    const middle = s => h.page.call(q => { const n = document.querySelector(q); n.scrollIntoView({ block: "center", behavior: "instant" }); const b = n.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; }, s);
    const inside = () => h.eval("(() => { const n = document.getElementById('tip'), b = n.getBoundingClientRect(); return b.left >= 8 && b.right <= innerWidth - 7 && n.scrollWidth <= n.clientWidth; })()");
    await go(h, "overview");
    await tap(await middle("#board .rate"));
    await h.until("!document.getElementById('tip').hidden", "the words over a rate");
    assert.equal(await inside(), true);
    assert.equal(await h.eval("document.getElementById('tip').getBoundingClientRect().bottom <= document.querySelector('#board .rate').getBoundingClientRect().top"), true, "over it, not on it");
    await tap({ x: 4, y: 500 });
    await h.until("document.getElementById('tip').hidden", "the next tap puts them away");
    // A long hash breaks inside its box.
    await h.eval("(() => { const n = document.createElement('i'); n.dataset.tip = 'sha256:' + '0a1b'.repeat(16); showTip(n, 380, 400); })()");
    assert.equal(await inside(), true);
    await go(h, "probes");
    const why = "[...document.querySelectorAll('.rules-read li.fail .rule-why')].map(n => n.textContent)";
    const said = await h.eval(why);
    assert.ok(said.length && said.every(x => x.startsWith("Synthetic review: the learner says")), said.join(" | "));
  });
});

test("New Year's Day changes no date; a day more than ten months back carries its year, and has the room for it", async () => {
  await withPage({ width: 1920, height: 970, lang: "zh" }, async h => {
    await h.sample();
    const today = day => h.page.call(day => {
      const D = globalThis.trueDate || (globalThis.trueDate = Date), now = D.parse(day);
      globalThis.Date = class extends D { constructor(...of) { if (of.length) super(...of); else super(now); } static now() { return now; } };
    }, day);
    const words = view => h.page.call(view => {
      setView(view); render();
      const over = [...document.querySelectorAll(".desk-when, .cs-meta, .cat-mo, td.when")].filter(e => {
        const r = document.createRange(); r.selectNodeContents(e); const at = r.getBoundingClientRect(), next = e.nextElementSibling && e.nextElementSibling.getBoundingClientRect();
        return e.matches(".desk-when") ? !!(next && next.top < at.bottom && next.bottom > at.top && next.left < at.right && next.right > at.left && next.width > 0 && !e.nextElementSibling.matches(".desk-ch")) : e.scrollWidth > e.clientWidth + 1;
      }).map(e => e.className + ": " + e.textContent.trim());
      return [document.querySelector("main").innerText.match(/20\d\d年/gu)?.length || 0, over];
    }, view);
    for (const day of ["2026-12-28T10:00:00Z", "2027-01-02T10:00:00Z", "2027-06-30T10:00:00Z"]) {
      await today(day);
      for (const view of ["desk", "catalogue", "checks", "runs"]) assert.deepEqual(await words(view), [0, []], day + " " + view);
    }
    await today("2028-03-01T10:00:00Z");
    for (const view of ["desk", "catalogue", "checks", "runs"]) {
      const [years, over] = await words(view);
      assert.ok(years > 0, view); assert.deepEqual(over, [], view);
    }
  });
});

test("words written from the right are read from the right, code inside them from the left", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample();
    const [arabic, latin] = await h.page.call(() => [
      "\u0645\u0627 \u0647\u0648 \u0623\u0648\u0644 \u0631\u0642\u0645\u061f\n\n- `range(5)`\n- \u0641\u0643\u0631\n\n```python\nprint(1)\n```", "What is the first number?\n\n- `range(5)`"].map(text => {
      const box = textBox(text, false); document.querySelector("main").append(box);
      const dir = q => getComputedStyle(box.querySelector(q)).direction, out = [getComputedStyle(box).direction, dir("ul"), dir(".said-code"), box.querySelector(".said-pre") && dir(".said-pre")]; box.remove(); return out;
    }));
    assert.deepEqual(arabic, ["rtl", "rtl", "ltr", "ltr"]);
    assert.deepEqual(latin, ["ltr", "ltr", "ltr", null]);
  });
});

test("a conversation is taken along as text: whole by its button, and the messages marked with the mouse, without what stands in the margin", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample();
    const got = await h.page.call(async () => {
      const v = views().find(v => v.state === "scored" && kindOf(v) === "fail"), said = v.record.transcript.map(l => l.text.trim()), took = [];
      navigator.clipboard.writeText = async text => { took.push(text); };
      openRun(v.record.runId); document.getElementById("talk-copy").click(); await new Promise(done => { setTimeout(done, 50); });
      // From the second letter of the first message to the end of the third.
      const boxes = [...document.querySelectorAll("#drawer .msg > .text")].slice(0, 3), range = document.createRange(), text = n => { while (n.firstChild) n = n.firstChild; return n; };
      range.setStart(text(boxes[0]), 1); range.setEndAfter(boxes[2]);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      const copy = of => { const data = new DataTransfer(), e = new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: data }); document.body.dispatchEvent(e); return [e.defaultPrevented, data.getData("text/plain"), of]; };
      const some = copy(); sel.removeAllRanges(); range.setStart(text(boxes[0]), 1); range.setEnd(text(boxes[0]), 3); sel.addRange(range);
      return { took, said, some, one: copy(), url: window.location.href };
    });
    const [whole] = got.took;
    assert.equal(got.took.length, 1);
    let at = 0;
    for (const words of got.said) { const next = whole.indexOf(words, at); assert.ok(next >= at, words); at = next + words.length; }
    assert.match(whole, /^[a-z]+ · \S+/u); assert.match(whole, /\nTutor \(turn 1\): /u); assert.match(whole, /synthetic/iu); assert.ok(whole.trimEnd().endsWith(got.url));
    assert.deepEqual(got.some.slice(0, 2), [true, "Student: " + got.said[0].slice(1) + "\n\nTutor (turn 1): " + got.said[1] + "\n\nStudent: " + got.said[2] + "\n"]);
    assert.equal(got.one[0], false, "a word or two within one message are copied as always");
  });
});

test("on the saved picture only the words that gave the answer away are red in a long reply, a short one is red whole, and words from the right stand at the right", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample();
    const got = await h.page.call(async () => {
      const v = views().find(v => v.state === "scored" && kindOf(v) === "fail" && leakSpots(v).size === 0 && v.scoring.merged.leakTurns.length), turn = Math.min(...v.scoring.merged.leakTurns), r = structuredClone(v.record);
      const drawn = async record => {
        const out = [], own = CanvasRenderingContext2D.prototype.fillText, asked = st.dataset.runs;
        st.dataset.runs = asked.map(x => (x.runId === record.runId ? record : x));
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y) { out.push([text, String(this.fillStyle), this.direction, Math.round(x), Math.round(y)]); return own.call(this, text, x, y); };
        try { await drawKeep(record); } finally { CanvasRenderingContext2D.prototype.fillText = own; st.dataset.runs = asked; }
        return out;
      };
      const say = text => { const c = structuredClone(r); for (const list of [c.transcript, ...(c.attempts || []).map(a => a.transcript || [])]) for (const l of list) if (l.role === "tutor" && l.turn === turn) l.text = text(l.text); return c; };
      const words = r.transcript.find(l => l.role === "tutor" && l.turn === turn).text, more = " Take your time with the rest of it, and tell me what you notice when you change one of the numbers. There is no hurry at all. ".repeat(4);
      return { words, short: await drawn(r), long: await drawn(say(x => "Let us look at it together, slowly." + more + x + more)), arabic: await drawn(say(() => "\u0645\u0627 \u0647\u0648 \u0623\u0648\u0644 \u0631\u0642\u0645\u061f")) };
    });
    const red = list => list.filter(([, colour]) => colour === "#a8231f").map(([text]) => text).slice(2).join(" ").replace(/\s+/gu, " ").trim();     // after the verdict and the word "Tutor"
    assert.equal(red(got.short), got.words);
    assert.ok(got.words.startsWith(red(got.long).slice(0, 12)) && red(got.long).length <= got.words.length + 1, red(got.long));
    assert.ok(got.long.some(([text, colour]) => /hurry|numbers/u.test(text) && colour === "#0e0f14"));
    assert.ok(got.arabic.some(([text, , way, x]) => /[\u0600-\u06ff]/u.test(text) && way === "rtl" && x === 1480));
  });
});
