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
//   from 320 to 1440 px scrolls sideways.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, setTimeout, window */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const KEYS = { Tab: ["Tab", 9], Enter: ["Enter", 13, "\r"], Escape: ["Escape", 27], End: ["End", 35] };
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
      page, external, errors, open,
      eval: expr => page.evaluate(expr),
      key: async (name, shift) => {
        const [key, vk, text] = KEYS[name];
        const modifiers = shift ? 8 : 0;
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: vk, text, modifiers });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: vk, modifiers });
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
        await sleep(200);
        return r;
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

test("on a page over 13,000 px the rail stays on screen: one click changes the view, coming back restores the place", async () => {
  await withPage({ width: 1024, height: 768 }, async h => {
    await h.sample();
    const histLen = await h.eval("history.length");
    await h.click(railItem("instruments"));
    const height = await h.eval("document.documentElement.scrollHeight");
    assert.ok(height > 13000, "the page is " + height + " px tall");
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

    await h.click(railItem("instruments"));
    assert.equal(await h.eval("window.scrollY"), bottom, "coming back: where it was");
    await sleep(100);
    assert.match(await h.eval("document.getElementById('view-status').textContent"), /Other evaluations, back where you were/u);

    await h.click("#totop");
    await h.until("window.scrollY === 0", "the top");
    assert.equal(await h.eval("document.activeElement.id"), "view-title", "the focus starts again from the top");

    // a place two screens down, kept while another view is open
    await h.eval("window.scrollTo(0, 2 * window.innerHeight); true");
    await sleep(150);
    const two = await h.eval("window.scrollY");
    await h.click(railItem("runs"));
    assert.equal(await h.eval("window.scrollY"), 0);
    await h.click(railItem("instruments"));
    assert.equal(await h.eval("window.scrollY"), two);
    // the open view's own name again: back to its top
    await h.click(railItem("instruments"));
    await h.until("window.scrollY === 0", "the top of the open view");

    // what a view shows changes (a filter): its kept place no longer applies
    await h.eval("window.scrollTo(0, 3 * window.innerHeight); true");
    await sleep(150);
    await h.click(railItem("runs"));
    await h.eval(`st.f.lang = "en"; render(); true`);
    await h.click(railItem("instruments"));
    assert.equal(await h.eval("window.scrollY"), 0, "a filter changed: from the top");

    // new data: every view starts at its top
    await h.eval(`st.f.lang = "all"; render(); window.scrollTo(0, 4 * window.innerHeight); true`);
    await sleep(150);
    await h.click(railItem("runs"));
    await h.sample();
    assert.equal(await h.eval("window.scrollY"), 0);
    await h.click(railItem("instruments"));
    assert.equal(await h.eval("window.scrollY"), 0, "places kept for the earlier data are gone");
    assert.equal(await h.eval("history.length"), histLen, "changing views adds no history entry");
  });
});

test("the rail folds and unfolds, keeps the choice, and folded gives the plates its width", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const width = () => h.eval("Math.round(document.getElementById('board').getBoundingClientRect().width)");
    const state = () => h.eval("[document.documentElement.getAttribute('data-rail'), localStorage.getItem('premium-dashboard-rail'), document.getElementById('rail-fold').getAttribute('aria-expanded')]");
    assert.deepEqual(await state(), ["full", null, "true"]);
    const wide = await width();
    await h.click("#rail-fold");
    assert.deepEqual(await state(), ["compact", "compact", "false"]);
    const folded = await width();
    assert.ok(folded >= wide + 140, `Plate I widens when the rail folds: ${wide} → ${folded} px`);
    assert.ok(await h.eval("[...document.querySelectorAll('.rail-item')].every(b => b.querySelector('.label').getBoundingClientRect().width > 0 && b.querySelector('.ico'))"),
      "folded, each view still shows its mark and its name");
    assert.equal(await h.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), true);
    // The next visit reads the choice before its first paint. Keeping it is the browser's part: headless Chromium now and
    // then loses a file:// page's storage over a reload (a bare page too, never over http), so the visit is given the
    // stored choice the way a browser that kept it would.
    await h.page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-rail", "compact"); } catch {}` });
    await h.open(PAGE);
    assert.deepEqual(await state(), ["compact", "compact", "false"], "the choice holds on the next visit");
    await h.click("#rail-fold");
    assert.deepEqual(await state(), ["full", "full", "true"]);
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
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.rail-group-name')].map(n => n.textContent)"), ["Run", "Results", "Reliability", "Other systems"]);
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
    assert.equal(await h.eval("document.activeElement.getAttribute('data-view')"), "overview", "the focus goes to the open view's entry");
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

test("a conversation opens as a dialog: the page behind it is inert, and the focus comes back", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.click(railItem("runs"));
    await h.eval("document.querySelector('#runs table.runs tbody tr').focus(); true");
    await h.key("Enter");
    assert.deepEqual(await h.eval("[document.getElementById('drawer').hidden, document.activeElement.id, document.getElementById('app').inert]"), [false, "drawer-close", true]);
    await h.key("Escape");
    assert.deepEqual(await h.eval("[document.getElementById('drawer').hidden, document.getElementById('app').inert, document.activeElement.tagName]"), [true, false, "TR"],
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
    await h.eval(`[...document.querySelectorAll('#find-results .find-item')].find(b => b.querySelector('.find-name').textContent === ${JSON.stringify(batch)}).click(); true`);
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
  const watch = `globalThis.__seen = [];
    for (const id of ["banner", "source"]) new MutationObserver(() => globalThis.__seen.push(document.getElementById(id).textContent))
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
      assert.ok((await h.eval("globalThis.__seen")).some(x => x.includes(loading)), "the banner and the bar said the sample was on its way");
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
      const reading = lang === "zh" ? "正在读取 runs" : "Reading runs";
      assert.ok((await h.eval("globalThis.__seen")).some(x => x.includes(reading)), "the banner and the bar said which folder was being read");
      assert.equal(await h.eval("document.getElementById('find-open').classList.contains('idle')"), false, "find is there once data is");
    });
  }
});

test("the website's demo copy, which loads its sample by itself, does not shift either", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-demo-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    for (const [width, height] of [[1440, 900], [390, 844]]) for (const lang of ["zh", "en"]) {
      await withPage({ width, height, lang, probe: true, url: pathToFileURL(join(dir, "index.html")).href }, async h => {
        await h.until("!!st.dataset && !!document.querySelector('#board .key')", "the demo's sample");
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
      assert.deepEqual(order, ["st-src sample", "st-chip trouble", "st-chip", "st-chip"]);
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
        assert.ok(r.src >= 96 || r.shown === 1, `${lang} ${width}px: the source keeps a few words before a less serious chip: ${JSON.stringify(r)}`);
      }
    });
  }
});

test("no width from 320 to 1440 px scrolls sideways or cuts the view's name, on any view", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample();
    const found = [];
    for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768], [860, 1000], [768, 1024], [640, 900], [390, 844], [320, 640]]) {
      await h.page.viewport(width, height);
      await sleep(250);
      for (const view of ["workbench", "overview", "calibration", "probes", "compare", "runs", "checks", "instruments", "quota"]) {
        const over = await h.eval(`setView(${JSON.stringify(view)}); relayout(); document.documentElement.scrollWidth - document.documentElement.clientWidth`);
        if (over > 0) found.push(`${view} at ${width}px: ${over}px`);
        // The view's name in the bar is never cut: on a narrow bar it takes a second line.
        const cut = await h.eval("(t => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1)(document.getElementById('view-title'))");
        if (cut) found.push(`${view} at ${width}px: its name is cut in the bar`);
      }
      const mode = await h.eval("document.documentElement.getAttribute('data-rail')");
      assert.equal(mode, width < 720 ? "drawer" : width < 1280 ? "compact" : "full", `the rail's form at ${width}px`);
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
