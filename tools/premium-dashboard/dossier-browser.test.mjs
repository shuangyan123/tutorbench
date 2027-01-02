// The evaluation catalogue and the research dossier in a real browser (OBS-002 B-2). Chrome or Chromium over CDP (the
// transport of find-browser.test.mjs and shell-browser.test.mjs), the page from file://, synthetic data only: the
// page's own sample, a runs folder made in the page from that sample, and a stress folder of many batches.
//
// - The catalogue finds an evaluation by name, batch id or file, filters by system, purpose, model, state and time,
//   keeps its order, and opens the dossier from its row.
// - The seven chapters switch from the rail, from the foot of each chapter and from the keyboard, each in one render.
// - Every figure of the conclusion opens exactly its own conversations in the evidence chapter.
// - Dossiers do not talk to each other or to the views: filters, list search and the judge configuration are each
//   dossier's own.
// - Missing data, unknown eligibility, plan-only and stopped evaluations are said as they are; no chapter is faked.
// - Each system keeps its unit; nothing is summed across systems.
// - Links to a dossier wait for their data, the back button works, and each chapter keeps its scroll position.
// - The section rail, no layout shift, no sideways scroll from 320 to 3840 px, both languages, no hover repeating
//   what is visible, no word missing, and a big catalogue that stays quick.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global CSS, document, Event, File, performance, setTimeout, window, DOS, catEntry, catalogueNow, chapterName, code, exportPack, goChapter, loadFiles, openDossier, relayout, setView, t */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { pressOn } from "./browser-press.mjs";
import { OWN, ownResults } from "./own-results.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const KEYS = { Tab: ["Tab", 9], ArrowRight: ["ArrowRight", 39], Enter: ["Enter", 13, "\r"] };
const CLS_PROBE = `globalThis.__shifts = [];
try { new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) globalThis.__shifts.push(e.value); })
  .observe({ type: "layout-shift", buffered: true }); } catch {}`;
const PILOT = "premium/synthetic-pilot-02";
const CHAPTERS = ["conclusion", "protocol", "diagnostics", "evidence", "reliability", "execution", "export"];

async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, probe = false } = {}, run) {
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
    // The language is one of two fixed words, never built from a value: no code is made from data here.
    const LANG_SCRIPT = { en: 'try { localStorage.setItem("premium-dashboard-lang", "en"); } catch {}', zh: 'try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch {}' };
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: LANG_SCRIPT[lang] });
    if (probe) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLS_PROBE });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(100);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      // A function run in the page with its arguments passed as values (never spliced into the code).
      call: (fn, ...args) => page.call(fn, ...args),
      open: async (id, ch) => { await page.call((i, c) => { openDossier(i, c); return true; }, id, ch ?? null); await page.drawn(); },
      pick: (selector, value) => page.call((q, v) => { const n = document.querySelector(q); n.value = v; n.dispatchEvent(new Event("change")); return true; }, selector, value),
      key: async name => {
        const [key, vk, text] = KEYS[name];
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: vk, text });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: vk });
        await page.drawn();
        await sleep(120);
      },
      type: async text => { await page.send("Input.insertText", { text }); await sleep(150); },
      // Clicks the middle of the element with the mouse, scrolled into view first, as a person would.
      click: selector => pressOn(page, selector),
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      // A runs folder made in the page from the sample's records and batches, read the way a picked folder is: what a
      // researcher's own folder gives (no synthetic-sample flag), with the sample's synthetic content.
      folder: async () => {
        await page.evaluate("loadSampleScripts().then(() => true)");
        await page.evaluate(`(() => {
          const s = globalThis.PREMIUM_SAMPLE;
          const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
          loadFiles([...s.records.map(r => file("runs/records/" + r.runId + ".json", JSON.stringify(r))),
            ...s.batches.map(b => file("runs/batches/" + b.batchId + ".json", JSON.stringify(b))), file("runs/index.jsonl", s.index)], "runs");
          return true; })()`);
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'folder' && !st.reading")); i++) await sleep(100);
        await sleep(150);
      },
      until: async (expr, label) => {
        for (let i = 0; i < 50; i++) { if (await page.evaluate(expr)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
      h1: () => page.evaluate("document.getElementById('view-title').textContent"),
      lang: async l => { if (await page.evaluate("st.lang") !== l) { await page.evaluate("document.getElementById('lang-toggle').click(); true"); await sleep(150); } },
      // The conversations the evidence chapter lists now, and the batches they come from.
      evidence: () => page.evaluate(`(() => { const n = document.querySelector("#runs-title .lead-n");
        return { count: n ? Number(n.textContent.replace(/\\D/gu, "")) : null, batches: [...new Set(views().map(v => v.record.batchId))] }; })()`),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
const railCh = ch => `.rail-ch[data-ch="${ch}"]`;
const rowOpen = id => `.cat-row[data-id="${id}"] .cat-open`;

test("the catalogue finds an evaluation by batch id, filters on what the files say, keeps its order, opens the dossier", async () => {
  await withPage({}, async h => {
    await h.sample();
    // OBS-002 B-3: a load opens on the desk (until B-3 it opened on the overview).
    assert.equal(await h.eval("st.view"), "desk", "the first view after loading is the desk");
    await h.click('.rail-item[data-view="catalogue"]');
    assert.equal(await h.h1(), "Evaluations");
    const all = await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)");
    assert.equal(all.length, await h.eval("catalogueNow().entries.length"));
    assert.ok(all.length >= 25, all.length + " entries");
    assert.equal(await h.eval("document.querySelectorAll('.cat-recent .cat-spine').length"), 5, "the newest five as spines");
    // Laid out by time (founder 2026-12-16): newest day first, and what one day made is one set whose systems stand
    // together, each newest first; a darker rule closes each day's set. By system: each system under one head with its
    // count, and no system column.
    const byTime = await h.eval(`(() => { const ids = [...document.querySelectorAll('.cat-row')].map(r => r.dataset.id);
      const rows = [...document.querySelectorAll('#cat-list .cat-row')], day = id => DOS.dayOf(catEntry(id).at);
      return { same: JSON.stringify(ids) === JSON.stringify(DOS.arrange(catalogueNow().entries, "time").map(e => e.id)),
        ends: rows.filter(r => r.classList.contains('day-end')).length, days: new Set(ids.map(day)).size,
        endsRight: rows.every((r, i) => r.classList.contains('day-end') === (i < rows.length - 1 && day(r.dataset.id) !== day(rows[i + 1].dataset.id))),
        sysCol: document.querySelectorAll('#cat-list tbody .cat-sys').length > 0, heads: document.querySelectorAll('#cat-list .cat-ghead').length,
        pressed: document.querySelector('#cat-list .cat-by [data-by][aria-pressed="true"]').dataset.by }; })()`);
    assert.deepEqual(byTime, { same: true, ends: byTime.days - 1, days: byTime.days, endsRight: true, sysCol: true, heads: 0, pressed: "time" });
    await h.click('#cat-list .cat-by [data-by="system"]');
    const grouped = await h.eval(`(() => { const es = catalogueNow().entries, ids = [...document.querySelectorAll('.cat-row')].map(r => r.dataset.id);
      const sys = ids.map(id => catEntry(id).system), runs = sys.filter((s, i) => i === 0 || s !== sys[i - 1]);
      return { runs, order: [...new Set(es.map(e => e.system))].sort((a, b) => DOS.SYSTEMS.indexOf(a) - DOS.SYSTEMS.indexOf(b)),
        heads: [...document.querySelectorAll('#cat-list .cat-ghead')].map(n => [n.dataset.system, Number(n.querySelector('.count').textContent)]),
        counts: [...new Set(sys)].map(s => [s, es.filter(e => e.system === s).length]),
        within: ids.every((id, i) => i === 0 || sys[i] !== sys[i - 1] || es.findIndex(e => e.id === ids[i - 1]) < es.findIndex(e => e.id === id)),
        sysCol: document.querySelectorAll('#cat-list .cat-sys').length, focus: document.activeElement.dataset.by, hash: location.hash }; })()`);
    assert.deepEqual(grouped.runs, grouped.order, "each system once, in the systems' order");
    assert.deepEqual(grouped.heads, grouped.counts, "one head per system, with its count");
    assert.equal(grouped.within, true, "newest first within a system");
    assert.deepEqual([grouped.sysCol, grouped.focus, grouped.hash], [0, "system", "#catalogue?by=system"], "no system column, the focus stays, the address keeps it");
    await h.eval("location.hash = '#overview'; true");
    await sleep(200);
    await h.eval("location.hash = '#catalogue?by=system'; true");
    await sleep(300);
    assert.equal(await h.eval("document.querySelector('#cat-list .cat-by [data-by][aria-pressed=\"true\"]').dataset.by"), "system", "a link opens it by system");
    await h.click('#cat-list .cat-by [data-by="time"]');
    assert.equal(await h.eval("location.hash"), "#catalogue");

    await h.click("#cat-q");
    await h.type("pilot-02");
    assert.equal(await h.eval("document.activeElement.id"), "cat-q", "typing keeps the focus in the box");
    const hits = await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)");
    assert.deepEqual(hits, [PILOT]);
    assert.equal(await h.eval("[...document.querySelectorAll('.cat-recent .cat-spine')].filter(n => n.getClientRects().length).length"), 0, "no spines while the list is narrowed");
    assert.match(await h.eval("location.hash"), /^#catalogue\?q=pilot-02$/u);

    // A file name finds that file's dossier.
    await h.eval("const q = document.getElementById('cat-q'); q.value = ''; q.dispatchEvent(new Event('input')); true");
    await h.type("health-report.json");
    const files = await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)");
    assert.ok(files.length >= 1 && files.every(id => id.startsWith("health/")), files.join());

    // Filters: each narrows to what its files state; a second press on a chosen word takes it back.
    await h.eval("document.querySelector('.cat-reset').click(); true");
    for (const [key, value] of [["system", "tutor-eval"], ["purpose", "calibration"], ["status", "stopped"]]) {
      // a long list keeps its rarer words behind one more press
      await h.call((q, v) => { const box = document.getElementById("cat-" + q), more = box.querySelector(".cw-more"); if (more && !box.querySelector(`[data-v="${v}"]`)) more.click(); return true; }, key, value);
      await h.click(`#cat-${key} [data-v="${value}"]`);
      const ok = await h.call((q, v) => { const ids = [...document.querySelectorAll(".cat-row")].map(r => r.dataset.id);
        const fits = e => (q === "system" ? e.system === v : q === "purpose" ? DOS.purposeKey(e) === v : DOS.statusKey(e) === v);
        return ids.length > 0 && ids.every(id => fits(catEntry(id))) && ids.length === catalogueNow().entries.filter(fits).length; }, key, value);
      assert.ok(ok, `${key} = ${value}`);
      assert.equal(await h.eval("document.activeElement.dataset.v"), value, "the focus stays on the word");
      await h.click(`#cat-${key} [data-v="${value}"]`);
      assert.deepEqual(await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)"), all, `${key}: pressed again, everything is back`);
    }
    // The days: each end of the line opens a month to pick from, and the arrow keys move it day by day.
    const DAY = "2026-11-24";
    for (const end of ["from", "to"]) {
      await h.click(`#cat-${end}-date`);
      for (let i = 0; i < 24 && !(await h.eval(`!!document.querySelector('.cal:not([hidden]) [data-day="${DAY}"]')`)); i++) await h.eval(`document.querySelectorAll('.cal:not([hidden]) .cal-turn')[${end === "from" ? 1 : 0}].click(); true`);
      await h.click(`.cal:not([hidden]) [data-day="${DAY}"]`);
      assert.equal(await h.eval(`st.cat.${end}`), DAY);
    }
    const ofDay = await h.eval("[...document.querySelectorAll('.cat-row')].map(r => String(catEntry(r.dataset.id).at).slice(0, 10))");
    assert.ok(ofDay.length > 0 && ofDay.every(d => d === DAY), ofDay.join());
    await h.eval("document.getElementById('cat-to').focus(); true");
    await h.key("ArrowRight");
    assert.equal(await h.eval("st.cat.to"), "2026-11-25", "the arrow keys move an end by a day");
    await h.eval("document.querySelector('.cat-reset').click(); true");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)"), all, "cleared: the same order as before");
    // The order survives a language switch and a reload of the same data.
    await h.lang("zh");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)"), all);
    await h.lang("en");
    await h.sample();
    await h.eval("setView('catalogue'); true");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.cat-row')].map(r => r.dataset.id)"), all);

    await h.click(rowOpen(PILOT));
    assert.deepEqual(await h.eval("[st.view, st.dossier.id, st.dossier.ch]"), ["dossier", PILOT, "conclusion"]);
    assert.equal(await h.h1(), "I · Conclusion");
    assert.match(await h.eval("document.title"), /^I · Conclusion · synthetic-pilot-02 · /u);
    assert.equal(await h.eval("location.hash"), "#dossier?d=premium%2Fsynthetic-pilot-02");
    assert.equal(await h.eval("document.querySelectorAll('.rail-ch').length"), 7);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('[aria-current=\"page\"]')].map(n => n.dataset.ch || n.dataset.view)"), ["conclusion"],
      "one place is current: the chapter");
    assert.equal(await h.eval("document.activeElement.id"), "view-title", "the focus goes to the chapter's name");
  });
});

test("seven chapters: from the rail, the foot and the keyboard, each in one quick render", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.open(PILOT);
    const roman = ["I", "II", "III", "IV", "V", "VI", "VII"];
    const titles = ["Conclusion", "Protocol", "Diagnostics", "Evidence", "Reliability", "Execution", "Export"];
    for (const [i, ch] of CHAPTERS.entries()) {
      await h.click(railCh(ch));
      assert.equal(await h.h1(), roman[i] + " · " + titles[i]);
      assert.equal(await h.eval("document.querySelector('.rail-ch[aria-current=\"page\"]').dataset.ch"), ch);
      assert.equal(await h.eval("new URLSearchParams(location.hash.split('?')[1]).get('ch')"), i ? ch : null);
    }
    const times = [];
    for (const ch of [...CHAPTERS].reverse()) times.push(await h.call(c => { const t0 = performance.now(); goChapter(c); return performance.now() - t0; }, ch));
    assert.ok(Math.max(...times) < 1500, "a chapter renders in " + times.map(Math.round).join(", ") + " ms");
    // The foot: the chapter after, then the one before.
    for (let i = 1; i < 7; i++) { await h.click(".dos-step.next"); assert.equal(await h.h1(), roman[i] + " · " + titles[i]); }
    assert.equal(await h.eval("document.querySelector('.dos-step.next')"), null, "the last chapter has no next");
    await h.click(".dos-step.prev");
    assert.equal(await h.h1(), "VI · Execution");
    // The keyboard: Enter on a chapter in the rail opens it and leaves the focus there.
    await h.eval("document.querySelector('.rail-ch[data-ch=\"protocol\"]').focus(); true");
    await h.key("Enter");
    assert.deepEqual([await h.h1(), await h.eval("document.activeElement.dataset.ch")], ["II · Protocol", "protocol"]);
    await h.key("Tab");
    assert.equal(await h.eval("document.activeElement.dataset.ch"), "diagnostics", "Tab goes on down the chapters");
    // Back to the catalogue from the dossier's own crumb.
    await h.click(".dos-back");
    assert.deepEqual(await h.eval("[st.view, document.querySelectorAll('.rail-ch').length]"), ["catalogue", 0]);
  });
});

test("every figure of the conclusion opens exactly its own conversations in the evidence chapter", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.open(PILOT);
    const n = await h.eval("document.querySelectorAll('#dos-conclusion .dc-go').length");
    assert.ok(n >= 5, n + " links");
    for (let i = 0; i < n; i++) {
      const row = await h.call(k => { const tr = document.querySelectorAll("#dos-conclusion .dc-go")[k].closest("tr");
        return { label: tr.querySelector("th").textContent, n: Number(tr.querySelector("td.num").textContent.replace(/[^\d]/gu, "")) }; }, i);
      await h.call(k => { document.querySelectorAll("#dos-conclusion .dc-go")[k].click(); return true; }, i);
      await sleep(150);
      assert.equal(await h.h1(), "IV · Evidence", row.label);
      assert.ok(await h.eval("Math.abs(document.getElementById('runs').getBoundingClientRect().top - document.getElementById('bar').offsetHeight) <= 2 || window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 1"),
        "the narrowed list comes to the top of the window");
      assert.equal(await h.eval("document.activeElement.id"), "runs", "and takes the focus");
      const ev = await h.evidence();
      assert.equal(ev.count, row.n, `${row.label}: ${row.n} in the conclusion, ${ev.count} listed`);
      assert.deepEqual(ev.batches, ["synthetic-pilot-02"], "only this batch's conversations");
      await h.eval("goChapter('conclusion'); true");
    }
    // A conversation opened from the evidence chapter is this batch's, and its address names the dossier.
    await h.eval("document.querySelector('.rail-ch[data-ch=\"evidence\"]').click(); true");
    await h.click("table.runs tbody tr");
    assert.equal(await h.eval("document.getElementById('drawer').hidden"), false);
    assert.match(await h.eval("location.hash"), /^#dossier\?d=premium%2Fsynthetic-pilot-02&ch=evidence&.*\brun=run-/u);
    assert.equal(await h.eval("st.dataset.runs.find(r => r.runId === openRunId).batchId"), "synthetic-pilot-02");
  });
});

test("no cross-talk: each dossier keeps its own filters, list search and judge configuration, and the views keep theirs", async () => {
  await withPage({}, async h => {
    await h.sample();
    // The views first: a language and a judge configuration of their own.
    await h.eval("setView('runs'); st.f.lang = 'en'; render(); true");
    const globalF = await h.eval("JSON.stringify(st.f)");
    await h.open(PILOT, "evidence");
    const pilotF = await h.eval("JSON.parse(JSON.stringify(st.f))");
    assert.equal(pilotF.batch, "synthetic-pilot-02");
    assert.equal(pilotF.lang, "all", "the views' language does not narrow a dossier");
    assert.equal(pilotF.version, await h.eval("DOS.batchJudgeVersions(st.dataset.runs.filter(r => r.batchId === 'synthetic-pilot-02'))[0]"),
      "the batch's own first judge configuration");
    await h.click("#run-search");
    await h.type("reason:leak");
    await h.until("st.runFilter.q === 'reason:leak' && !!document.querySelector('#runs-title')", "the search");
    await sleep(400);
    const pilotList = await h.evidence();
    assert.ok(pilotList.count > 0 && pilotList.count < 64, "the search narrows the list: " + pilotList.count);
    assert.deepEqual(pilotList.batches, ["synthetic-pilot-02"]);

    // Another dossier: fresh filters, an empty search, only its own conversations.
    const other = await h.eval("catalogueNow().entries.find(e => e.system === 'premium' && e.has.records && e.batchId !== 'synthetic-pilot-02' && e.purpose.cls !== 'calibration').id");
    await h.open(other, "evidence");
    assert.equal(await h.eval("st.runFilter.q"), "");
    const otherList = await h.evidence();
    assert.deepEqual(otherList.batches, [other.slice("premium/".length)]);

    // Back in the first: its search is still there; back in the views: theirs are untouched.
    await h.open(PILOT, "evidence");
    assert.equal(await h.eval("st.runFilter.q"), "reason:leak");
    assert.deepEqual(await h.evidence(), pilotList);
    await h.eval("setView('runs'); true");
    assert.equal(await h.eval("JSON.stringify(st.f)"), globalF);
    assert.equal(await h.eval("st.runFilter.q"), "", "the dossier's search did not leak into the views");
    // The dossier's judge configuration picker changes the dossier only.
    await h.open(PILOT);
    const versions = await h.eval("DOS.batchJudgeVersions(st.dataset.runs.filter(r => r.batchId === 'synthetic-pilot-02'))");
    if (versions.length > 1) {
      await h.pick(".dos-judges select", versions[1]);
      assert.equal(await h.eval("st.f.version"), versions[1]);
      await h.eval("setView('runs'); true");
      assert.equal(await h.eval("JSON.stringify(st.f)"), globalF);
    }
  });
});

test("missing data, unknown eligibility, plan-only and stopped evaluations are said as they are", async () => {
  await withPage({}, async h => {
    await h.sample();
    // Only a plan and a progress file: nothing to conclude, no conversation to show, the state as the progress file has it.
    await h.eval("openDossier('premium/synthetic-workbench'); true");
    assert.ok(await h.eval("!!document.querySelector('#dos-conclusion .dc-undecidable')"), "undecidable, said");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.rail-ch.empty')].map(b => b.dataset.ch)"), ["conclusion", "diagnostics", "evidence", "reliability", "export"]);
    const dims = await h.eval("[...document.querySelectorAll('.dos-dim')].map(d => d.textContent)");
    assert.equal(dims.length, 4, "four dimensions, each its own");
    assert.match(dims[2], /stopped/iu);
    assert.match(dims[2], /progress file/iu);
    assert.match(dims[3], /Synthetic/u);
    await h.click(railCh("evidence"));
    assert.equal(await h.eval("document.querySelector('table.runs')"), null, "no conversation list made up");
    assert.ok(await h.eval("!!document.querySelector('#plates .empty-plate, #plates .empty-note')"), "the empty chapter says what is missing");
    // A stopped batch: the stop is shown in the header, outside any fold.
    const stopped = await h.eval("catalogueNow().entries.find(e => e.system === 'premium' && e.status.stopped && e.has.batchFile).id");
    await h.open(stopped);
    assert.ok(await h.eval("!!document.querySelector('.dos-dim .dv.stopped') && !document.querySelector('.dos-dim .dv.stopped').closest('details')"));
  });
  // A researcher's own folder: eligibility is no longer "synthetic sample"; it is unknown (the protocol decides) or, for a
  // diagnostic batch, excluded, and never "eligible" because a run finished.
  await withPage({}, async h => {
    await h.folder();
    const elig = await h.eval("Object.fromEntries(catalogueNow().entries.map(e => [e.id, e.eligibility.value]))");
    assert.ok(Object.values(elig).every(v => v === "unknown" || v === "excluded"), JSON.stringify(elig));
    assert.ok(Object.values(elig).includes("excluded") && Object.values(elig).includes("unknown"));
    await h.open(PILOT);
    const dim = await h.eval("document.querySelectorAll('.dos-dim')[3].textContent");
    assert.match(dim, /Not set, per protocol/u);
    assert.match(await h.eval("document.querySelectorAll('.dos-dim')[2].textContent"), /complete/iu, "complete is a state, not a pass");
    assert.ok(await h.eval("!!document.querySelector('.dos-limits .lim-warn')"), "an unknown eligibility is a visible limit");
  });
});

test("each system keeps its unit; nothing is added up across systems", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("setView('catalogue'); true");
    const units = await h.eval(`[...document.querySelectorAll('.cat-row')].map(r => [catEntry(r.dataset.id).system, r.querySelector('.cat-n').textContent])`);
    const word = { premium: /conversation/u, "tutor-eval": /case run/u, "tutor-health": /dimension/u, "p1-audit": /judge position/u };
    for (const [system, text] of units) assert.match(text, word[system], system + ": " + text);
    assert.equal(await h.eval("document.querySelector('.cat-table tfoot')"), null, "no total row");
    // A Health dossier: its own unit and coverage, no pass rate; its TutorEval result is a link, not a merged figure.
    const health = await h.eval("catalogueNow().entries.find(e => e.system === 'tutor-health' && e.relations.length).id");
    await h.open(health);
    // Its findings begin with the gravest: dimension after dimension, and an answer given away before the other critical ones.
    const grave = await h.eval(`(() => { const all = st.inst.order.filter(x => x.kind === "tutor-health" && new Set(x.findings.map(f => f.severity)).size > 1);
      return all.map(x => { const list = findingsList(x, null), by = new Map(x.findings.map(f => [f.id, IN.SEVERITIES.indexOf(f.severity) * 2 + (f.type === "answer_leakage" ? 0 : 1)])), ids = [...list.querySelectorAll(".finding")].map(f => f.dataset.finding), heads = [...list.querySelectorAll(".ffam")];
        const first = heads.map(f => by.get(f.nextElementSibling.dataset.finding)); return { all: ids.length === x.findings.length, sorted: first.every((v, i) => !i || v >= first[i - 1]), first: by.get(ids[0]) === Math.min(...by.values()) }; }); })()`);
    assert.ok(grave.length >= 1 && grave.every(x => x.all && x.sorted && x.first), JSON.stringify(grave));
    const text = await h.eval("document.getElementById('plates').textContent");
    assert.doesNotMatch(text, /pass rate/iu);
    assert.match(text, /dimension/iu);
    const source = await h.eval("catEntry(st.dossier.id).relations.find(r => r.kind === 'source').targets[0]");
    await h.click(".dos-rel .link-btn");
    assert.equal(await h.eval("st.dossier.id"), source, "the related file's own dossier");
    assert.match(await h.eval("document.getElementById('plates').textContent"), /case run/iu);
  });
});

test("links to a dossier wait for their data, the back button works, each chapter keeps its place", async () => {
  const url = PAGE + "#dossier?d=" + encodeURIComponent("premium/synthetic-calibration-16") + "&ch=evidence";
  await withPage({ url, height: 800 }, async h => {
    assert.equal(await h.eval("!!st.pendingHash"), true, "the link waits");
    await h.sample();
    assert.deepEqual(await h.eval("[st.view, st.dossier.id, st.dossier.ch]"), ["dossier", "premium/synthetic-calibration-16", "evidence"]);
    assert.deepEqual((await h.evidence()).batches, ["synthetic-calibration-16"]);
    // Each chapter keeps its scroll position while what it shows stays the same.
    const y = await h.eval("window.scrollTo(0, 600); window.scrollY");
    assert.ok(y > 0);
    await sleep(150);
    await h.click(railCh("protocol"));
    assert.equal(await h.eval("window.scrollY"), 0, "another chapter starts at its top");
    await h.click(railCh("evidence"));
    assert.equal(await h.eval("window.scrollY"), y, "back where it was");
    // The address is history: Back goes to the place before.
    await h.eval("location.hash = '#catalogue'; true");
    await h.until("st.view === 'catalogue' && document.querySelector('.cat-row')", "the catalogue, from the address");
    await h.eval("history.back(); true");
    await h.until("st.view === 'dossier' && document.querySelector('.rail-ch')", "the dossier, from Back");
    assert.deepEqual(await h.eval("[st.view, st.dossier.id, st.dossier.ch]"), ["dossier", "premium/synthetic-calibration-16", "evidence"]);
    // A dossier the open data does not have: the catalogue, not an empty page.
    await h.eval("location.hash = '#dossier?d=premium%2Fno-such-batch'; true");
    await h.until("st.view === 'catalogue' && document.querySelector('.cat-row')", "the catalogue, not an empty page");
  });
});

test("the section rail follows a chapter's plates, and opening a dossier and its chapters moves nothing", async () => {
  await withPage({ probe: true }, async h => {
    await h.click("#pick-more");
    await h.click("#load-sample");
    await h.until("!!st.dataset && st.source.kind === 'sample'", "the sample");
    await h.click('.rail-item[data-view="catalogue"]');
    await h.click(rowOpen(PILOT));
    await sleep(300);
    for (const ch of CHAPTERS) { await h.click(railCh(ch)); await sleep(150); }
    await h.click(railCh("conclusion"));
    await sleep(300);
    const total = await h.eval("globalThis.__shifts.reduce((a, b) => a + b, 0)");
    assert.ok(total < 0.05, "shifted " + total);
    const sec = await h.eval("[document.getElementById('secnav').hidden, SEC.list.map(x => x.no.split(' ').pop())]");
    assert.equal(sec[0], false, "the section rail is shown on a long chapter");
    // Chapter I: the conclusion, the tutors' board, then the research question and study record (OBS-002 B8-B).
    assert.deepEqual(sec[1], ["I.1", "I.2", "I.3"], "one dash per plate, numbered by chapter");
    assert.match(await h.eval("location.hash"), /^#dossier\?d=premium%2Fsynthetic-pilot-02$/u, "the section rail leaves the address alone");
  });
});

test("no width from 320 to 3840 px scrolls sideways; the catalogue keeps its columns from 960 px up", async () => {
  await withPage({}, async h => {
    await h.sample();
    const found = [];
    for (const [width, height] of [[3840, 2160], [2560, 1440], [1920, 1080], [1440, 900], [1280, 720], [1024, 768], [960, 1080], [768, 1024], [390, 844], [320, 640]]) {
      await h.page.viewport(width, height);
      await sleep(200);
      for (const lang of ["en", "zh"]) {
        await h.lang(lang);
        await h.eval("setView('catalogue'); relayout(); true");
        const cat = await h.eval("[document.documentElement.scrollWidth - document.documentElement.clientWidth, (w => w.scrollWidth - w.clientWidth)(document.querySelector('.cat-wrap'))]");
        if (cat[0] > 0) found.push(`catalogue ${lang} ${width}px: ${cat[0]}px`);
        if (width >= 960 && cat[1] > 0) found.push(`catalogue table ${lang} ${width}px scrolls ${cat[1]}px`);
        // The desk (OBS-002 B-3): the page never, and from 960 px none of its lists either.
        const desk = await h.eval("setView('desk'); st.desk.all = true; render(); relayout(); [document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('#desk .scroll-x')].map(w => w.scrollWidth - w.clientWidth)]");
        if (desk[0] > 0) found.push(`desk ${lang} ${width}px: ${desk[0]}px`);
        if (width >= 960 && desk.slice(1).some(x => x > 0)) found.push(`desk lists ${lang} ${width}px scroll ${desk.slice(1).join(",")}px`);
        for (const id of [PILOT, "premium/synthetic-workbench"]) for (const ch of CHAPTERS) {
          const over = await h.call((i, c) => { openDossier(i, c); relayout(); return document.documentElement.scrollWidth - document.documentElement.clientWidth; }, id, ch);
          if (over > 0) found.push(`${id} ${ch} ${lang} ${width}px: ${over}px`);
        }
      }
    }
    assert.deepEqual(found, []);
  });
});

test("both languages: no word missing, no hover repeating what is visible, no heading repeating the chapter's name", async () => {
  for (const lang of ["zh", "en"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      // Every word the catalogue and the dossier use is there in both languages.
      await h.eval("globalThis.WORD_RE = /^(cat|dos|dc|dp|dr|de|dx|di|ch_|sys_|purpKey_|mode_|elig_|eligRule_|unitN_|unitOne_|from_|dimTip_|rel_|lim|railGroup_research|viewCatalogue|findDossier|desk[A-Z]|need[A-Z]|run_(?:batch|progress|helper)$|lvl_|viewDesk|stProgressShort_)/u; true");
      const missing = await h.eval(`(() => { const re = WORD_RE;
        return [...Object.keys(T.en).filter(k => re.test(k) && !(k in T.zh)), ...Object.keys(T.zh).filter(k => re.test(k) && !(k in T.en))]; })()`);
      assert.deepEqual(missing, []);
      const audit = () => h.eval(`(() => {
        const sq = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase();
        const seen = n => { let out = ""; const walk = x => { if (x.nodeType === 3) { out += x.textContent + " "; return; } if (x.nodeType !== 1) return;
          const cs = getComputedStyle(x), r = x.getBoundingClientRect(); if (cs.display === "none" || cs.visibility === "hidden" || x.classList.contains("sr-only") || (cs.position === "absolute" && r.width <= 1 && r.height <= 1)) return;
          x.childNodes.forEach(walk); }; walk(n); return sq(out); };
        const bad = [], where = st.view + (st.dossier && st.view === "dossier" ? " " + st.dossier.id + " " + st.dossier.ch : "");
        for (const n of document.querySelectorAll("[data-tip], [title]")) {
          if (!n.getClientRects().length || n.closest("[hidden]")) continue;
          const cut = [n, ...n.querySelectorAll("*")].some(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== "visible");
          for (const a of ["data-tip", "title"]) { const tip = sq(n.getAttribute(a)); if (tip && !cut && seen(n).includes(tip)) bad.push(where + ": " + a + " " + tip); }
        }
        const h1 = sq(document.getElementById("view-title").textContent);
        for (const x of document.querySelectorAll("#main h2, #main h3")) if (x.getClientRects().length && !x.closest(".sr-only") && seen(x).replace(/\\s*[\\d,]+$/u, "") === h1) bad.push(where + ": heading " + h1);
        // A word key of the catalogue or the dossier shown as it is means a missing word. (The runner's own codes, shown
        // raw on purpose by the plates the chapters reuse, are not words.)
        const keys = new Set(Object.keys(T.en).filter(k => WORD_RE.test(k)));
        const walker = document.createTreeWalker(document.getElementById("main"), NodeFilter.SHOW_TEXT);
        for (let x = walker.nextNode(); x; x = walker.nextNode()) { const s = x.textContent.trim(); if (s && keys.has(s) && x.parentElement.getClientRects().length) bad.push(where + ": key " + s); }
        return bad; })()`);
      const bad = [];
      await h.eval("setView('catalogue'); true");
      bad.push(...await audit());
      // The catalogue with every second row open, and the desk with every waiting line shown (OBS-002 B-3).
      await h.eval("document.querySelector('#cat-list .cat-every').click(); true");
      bad.push(...await audit());
      await h.eval("setView('desk'); st.desk.all = true; render(); true");
      bad.push(...await audit());
      const ids = await h.call(pilot => { const es = catalogueNow().entries, f = p => { const e = es.find(p); return e ? e.id : null; };
        return [pilot, f(e => e.purpose.kind === "calibration"), f(e => e.purpose.kind === "calibration-probe"), "premium/synthetic-workbench",
          f(e => e.system === "tutor-eval"), f(e => e.system === "tutor-health"), f(e => e.system === "p1-audit")].filter(Boolean); }, PILOT);
      assert.equal(ids.length, 7);
      for (const id of ids) for (const ch of CHAPTERS) {
        await h.open(id, ch);
        await sleep(60);
        bad.push(...await audit());
      }
      assert.deepEqual(bad, [], lang);
    });
  }
});

test("a catalogue of 3,000 batches renders, finds and opens quickly", async () => {
  await withPage({}, async h => {
    await h.sample();
    const r = await h.eval(`(() => {
      const s = globalThis.PREMIUM_SAMPLE, base = s.batches.find(b => b.batchId === "synthetic-pilot-02");
      const batches = Array.from({ length: 3000 }, (_, i) => ({ ...JSON.parse(JSON.stringify(base)), batchId: "stress-" + String(i).padStart(5, "0"),
        createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(), priorBatchIds: undefined, calibrationSeries: undefined }));
      st.dataset = M.buildDataset({ records: s.records, batches: [...s.batches, ...batches], reports: s.reports, expectations: s.expectations, reviews: s.reviews, gates: s.gates, probeSets: s.probes });
      let t0 = performance.now();
      setView("catalogue");
      const first = performance.now() - t0;
      const rows = document.querySelectorAll(".cat-row").length;
      const q = document.getElementById("cat-q");
      t0 = performance.now();
      q.value = "stress-01234"; q.dispatchEvent(new Event("input"));
      const find = performance.now() - t0;
      const hits = [...document.querySelectorAll(".cat-row")].map(r => r.dataset.id);
      t0 = performance.now();
      openDossier("premium/stress-01234");
      const open = performance.now() - t0;
      return { first, rows, find, hits, open, entries: catalogueNow().entries.length };
    })()`);
    assert.equal(r.entries, 3000 + await h.eval("PREMIUM_SAMPLE.batches.length") + await h.eval("catalogueNow().entries.filter(e => !e.id.startsWith('premium/')).length") +
      await h.eval("catalogueNow().entries.filter(e => e.id.startsWith('premium/') && !e.id.startsWith('premium/stress-') && !PREMIUM_SAMPLE.batches.some(b => 'premium/' + b.batchId === e.id)).length"));
    assert.equal(r.rows, 100, "the list draws its first hundred, with a way to more");
    assert.deepEqual(r.hits, ["premium/stress-01234"]);
    assert.ok(r.first < 3000 && r.find < 1000 && r.open < 3000, JSON.stringify(r));
    assert.equal(await h.h1(), "I · Conclusion");
  });
});

// GPT's targeted review of B-2 (R01–R03): hand-made boundary files, cloned in the page from the synthetic sample's
// pilot batch and read the way a picked folder is. batch-1 / batch-10 and run r-1 / r-12 are chosen so that matching
// by text would join them; one card version is used by two batches with two contents; one file cannot be read at all.
test("R01–R03: unknown purpose, where a reading problem belongs, and what is not a calibration dependency", async () => {
  await withPage({}, async h => {
    await h.page.evaluate("loadSampleScripts().then(() => true)");
    await h.call(() => {
      const S = globalThis.PREMIUM_SAMPLE, W = globalThis.OBSERVATORY_WORKBENCH_SAMPLE;
      const copy = v => JSON.parse(JSON.stringify(v));
      const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
      const src = S.records.filter(r => r.batchId === "synthetic-pilot-01");
      const batch = (batchId, over) => Object.assign(copy(base), { batchId }, over);
      const rec = (i, batchId, runId, over) => Object.assign(copy(src[i]), { batchId, runId }, over);
      const noKind = batch("fx-nokind");
      delete noKind.kind;
      const r1 = rec(0, "fx-pilot-1", "fx-r-1"), r2 = rec(1, "fx-pilot-1", "fx-r-2");
      const other = Object.assign(copy(r1.card), { contentHash: "sha256:" + "f".repeat(64), hash: "sha256:" + "f".repeat(64) });
      const r12 = rec(2, "fx-pilot-3", "fx-r-12", { card: other }), r12b = Object.assign(copy(r12), { createdAt: "2026-12-01T00:00:01.000Z" });
      const conflict = rec(3, "fx-conflict", "fx-c-1", { batchKind: "calibration" });
      const progress = W.progress[0].text.replaceAll("synthetic-workbench", "fx-progress-only");
      const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
      const files = [
        ...[r1, r2].map(r => file("runs/records/" + r.runId + ".json", JSON.stringify(r))),
        file("runs/records/fx-r-12.json", JSON.stringify(r12)), file("runs/records/fx-r-12-copy.json", JSON.stringify(r12b)),
        file("runs/records/fx-c-1.json", JSON.stringify(conflict)), file("runs/records/broken.json", "{ not json"),
        ...[batch("fx-pilot-1", { calibrationSeries: "fx-series", priorBatchIds: ["fx-pilot-3"] }), batch("fx-pilot-3", { calibrationSeries: "fx-series" }),
          batch("fx-pilot-10"), noKind, batch("fx-mystery", { kind: "mystery-kind" }), batch("fx-conflict", { kind: "evaluation" })]
          .map(b => file("runs/batches/" + b.batchId + ".json", JSON.stringify(b))),
        file("runs/progress/fx-progress-only.jsonl", progress),
      ];
      loadFiles(files, "runs");
      return true;
    });
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading && !!catEntry('premium/fx-progress-only')", "the boundary folder");
    await h.lang("en");
    await h.click('.rail-item[data-view="catalogue"]');
    const purpose = id => h.call(i => { const n = document.querySelector(`.cat-row[data-id="${CSS.escape(i)}"] .cat-purp`); return n ? n.textContent : null; }, id);
    // R01: nothing the files leave unsaid, or say in a way no reader knows, reads as a tutor evaluation.
    for (const id of ["premium/fx-progress-only", "premium/fx-nokind", "premium/fx-mystery", "premium/fx-conflict"]) {
      const text = await purpose(id);
      assert.ok(text && !/Tutor evaluation/u.test(text), id + ": " + text);
    }
    assert.match(await purpose("premium/fx-mystery"), /mystery-kind/u, "the unrecognised kind is shown as written");
    assert.match(await purpose("premium/fx-pilot-1"), /Tutor evaluation/u, "a stated evaluation still is one");
    const row = (id, ch, key) => h.call((i, c, k) => {
      openDossier(i, c);
      const r = [...document.querySelectorAll("#dossier tr")].find(tr => tr.querySelector("th") && tr.querySelector("th").textContent === t(k));
      return r ? { cls: r.className, state: r.querySelector(".dr-state").textContent, what: r.querySelector(".dr-what").textContent } : null;
    }, id, ch, key);
    const limits = id => h.call(i => { openDossier(i); return [...document.querySelectorAll(".dos-limits li")].map(li => li.className + " " + li.textContent); }, id);
    assert.ok((await limits("premium/fx-nokind")).some(x => /lim-warn/u.test(x) && /purpose/iu.test(x)), "an unknown purpose is a limit in the dossier's head");
    // R02: fx-pilot-1 is not fx-pilot-10, fx-r-1 is not fx-r-12; the card version it shares is its problem too. The
    // row says each problem in the page's words for its code.
    const [absent, duplicate, cardConflict] = await h.call(ks => ks.map(k => code(k)), ["batch_records_absent", "duplicate_run_differs", "card_hash_conflict"]);
    const one = await row("premium/fx-pilot-1", "reliability", "drWarnings");
    assert.ok(one, "the reading problems row");
    assert.ok(!one.what.includes(absent), "fx-pilot-10's missing records are not fx-pilot-1's: " + one.what);
    assert.ok(!one.what.includes(duplicate), "fx-r-12's two copies are not fx-pilot-1's: " + one.what);
    assert.ok(one.what.includes(cardConflict), "the card version two batches share is named in both: " + one.what);
    assert.match(one.what, /\b1\b/u, "the file no reader could place is counted");
    assert.match(one.cls, /dr-issue/u);
    const three = await row("premium/fx-pilot-3", "reliability", "drWarnings");
    assert.ok(three.what.includes(duplicate) && three.what.includes(cardConflict), three.what);
    assert.ok((await row("premium/fx-pilot-10", "reliability", "drWarnings")).what.includes(absent), "fx-pilot-10 keeps its own");
    // A dossier with no problem of its own still cannot say "none" while a file could not be placed.
    const only = await row("premium/fx-progress-only", "reliability", "drWarnings");
    assert.match(only.cls, /dr-unknown/u, JSON.stringify(only));
    assert.doesNotMatch(only.state + " " + only.what, /^(made|none)\b|\bnone$/u);
    assert.ok((await limits("premium/fx-progress-only")).some(x => /could not be/iu.test(x)), "said in the head too");
    // R03: the same calibration series and a prior batch are not a calibration this evaluation depends on.
    const cal = await row("premium/fx-pilot-1", "reliability", "drCalib");
    assert.match(cal.cls, /dr-unset/u, JSON.stringify(cal));
    assert.doesNotMatch(cal.state, /linked/iu);
    assert.match(cal.what, /fx-series/u, "the relations are still named, as not a dependency");
  });
});


// ---------- B2-UX-01 and the desk (OBS-002 B-3) ----------
test("B2-UX-01: one line per evaluation on a wide paper, the second row on demand, and opening it moves no column", async () => {
  await withPage({ width: 1920, height: 1080 }, async h => {
    await h.sample();
    for (const lang of ["zh", "en"]) {
      await h.lang(lang);
      await h.click('.rail-item[data-view="catalogue"]');
      const heights = await h.eval("[...document.querySelectorAll('#cat-list .cat-line')].map(tr => Math.round(tr.getBoundingClientRect().height * 10) / 10)");
      assert.ok(heights.length >= 25);
      assert.ok(Math.max(...heights) - Math.min(...heights) < 1, `${lang}: every line has one height at 1920 px: ${[...new Set(heights)].join(", ")}`);
      assert.equal(await h.eval("document.querySelector('#cat-list .cat-wrap').classList.contains('fold')"), false, lang + ": nothing folds on a wide paper");
      // Notes, tutors and relations wait under a chevron; source, state and eligibility are on the line itself.
      const closed = await h.eval(`[document.querySelectorAll('#cat-list .cat-more[aria-expanded]').length, document.querySelectorAll('#cat-list tr.dt-notes').length,
        [...document.querySelectorAll('#cat-list tr.dt-notes')].every(tr => tr.hidden), catalogueNow().entries.filter(catHasNotes).length]`);
      assert.equal(closed[0], closed[1]);
      assert.equal(closed[0], closed[3], "a chevron for every entry with something to disclose");
      assert.equal(closed[2], true, "closed at first");
      assert.ok(await h.eval("[...document.querySelectorAll('#cat-list .cat-line')].every(tr => tr.querySelector('.cat-mode') && tr.querySelector('.dt-status') && tr.querySelector('.cat-elig').textContent.trim())"));
      assert.match(await h.eval("document.querySelector('#cat-list .cat-srcline').textContent"), lang === "zh" ? /合成示例/u : /Synthetic sample/u, "where the data came from is said once, over the table");
      const cols = () => h.eval("[...document.querySelectorAll('#cat-list thead th')].map(th => Math.round(th.getBoundingClientRect().left))");
      const before = await cols();
      const id = "premium/synthetic-calibration-16";
      await h.click(`.cat-row[data-id="${id}"] .cat-more`);
      assert.deepEqual(await h.call(i => { const r = document.querySelector(`.cat-row[data-id="${CSS.escape(i)}"]`); return [r.querySelector(".cat-more").getAttribute("aria-expanded"), r.querySelector("tr.dt-notes").hidden]; }, id), ["true", false]);
      assert.deepEqual(await cols(), before, lang + ": opening a second row moves no column");
      // A click on the line (not on its button) closes it again, as on the Run checks lists.
      await h.click(`.cat-row[data-id="${id}"] .cat-line .cat-purp`);
      assert.equal(await h.call(i => document.querySelector(`.cat-row[data-id="${CSS.escape(i)}"] tr.dt-notes`).hidden, id), true);
      await h.click("#cat-list .cat-every");
      assert.equal(await h.eval("[...document.querySelectorAll('#cat-list tr.dt-notes')].every(tr => !tr.hidden)"), true, "every second row at once");
      assert.deepEqual(await cols(), before, lang + ": and still no column moves");
      assert.equal(await h.eval("document.activeElement.classList.contains('cat-every')"), true, "the focus stays on the button");
      await h.click("#cat-list .cat-every");
      assert.equal(await h.eval("[...document.querySelectorAll('#cat-list tr.dt-notes')].every(tr => tr.hidden)"), true);
      // The title still opens the dossier at its conclusion.
      await h.click(`.cat-row[data-id="${id}"] .cat-open`);
      assert.deepEqual(await h.eval("[st.view, st.dossier.id, st.dossier.ch]"), ["dossier", id, "conclusion"]);
    }
    // The last title is still opening its cover; the window changes its width once that is over, as a person's would.
    await h.until("!document.documentElement.classList.contains('opening')", "the cover to have opened");
    // A narrow paper folds the table (the system goes under the identifier) instead of scrolling it.
    await h.page.viewport(960, 1080);
    await h.lang("en");
    await h.eval("setView('catalogue'); relayout(); true");
    await sleep(200);
    assert.deepEqual(await h.eval("(w => [w.classList.contains('fold'), w.scrollWidth - w.clientWidth, getComputedStyle(document.querySelector('#cat-list .cat-sys-k')).display])(document.querySelector('#cat-list .cat-wrap'))"),
      [true, 0, "block"]);
    // One system at a time has no system column, and no sideways scroll either.
    await h.click('#cat-list .cat-by [data-by="system"]');
    assert.equal(await h.eval("(w => w.scrollWidth - w.clientWidth)(document.querySelector('#cat-list .cat-wrap'))"), 0, "one system at a time: no sideways scroll");
    await h.click('#cat-list .cat-by [data-by="time"]');
  });
});

test("the desk: a load opens on it, and every line opens its evaluation at the chapter it names", async () => {
  await withPage({}, async h => {
    await h.sample();
    assert.deepEqual(await h.eval("[st.view, location.hash]"), ["desk", "#desk"]);
    assert.equal(await h.h1(), "Desk");
    const D = await h.eval(`(() => { const d = deskNow(); return { needs: d.needs.map(x => ({ id: x.id, ch: x.ch, kind: x.kind, n: x.n ?? null, filter: x.filter || null })),
      running: d.running.length, recent: d.recent.map(e => e.id), unplaced: d.unplaced }; })()`);
    assert.ok(D.needs.length >= 8, D.needs.length + " lines wait");
    assert.equal(await h.eval("document.querySelector('.rail-item[data-view=\"desk\"] .n').textContent"), String(D.needs.length + (D.unplaced ? 1 : 0)), "the rail counts what waits");
    for (const kind of ["stopped", "review", "calib-review", "errors"]) assert.ok(D.needs.some(x => x.kind === kind), kind);
    // Up to twelve lines are all there from the start; a longer list waits behind one button that says how many there are.
    assert.equal(await h.eval("DESK_SHOWN"), 12);
    assert.deepEqual(await h.eval(`(() => { const d = deskNow(), many = { ...d, needs: [...d.needs, ...d.needs] }, sec = needsSection(many, { all: false }), all = needsSection(many, { all: true });
      const lines = s => s.querySelectorAll(".desk-line[data-id]").length; return [lines(sec), sec.querySelector(".more").textContent.includes(String(many.needs.length)), lines(all) === many.needs.length, all.querySelector(".more")]; })()`), [12, true, true, null]);
    assert.ok(D.needs.length <= 12, "the sample's lines fit without that button");
    assert.equal(await h.eval("document.querySelectorAll('#desk-needs .desk-line').length"), D.needs.length + (D.unplaced ? 1 : 0), "all shown");
    // The desk's own order: what stopped or failed first, then what a person has to look at, then what can wait.
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#desk-needs .desk-line[data-id]')].map(n => n.dataset.kind + ' ' + n.dataset.id)"), D.needs.map(x => x.kind + " " + x.id));
    for (let i = 0; i < D.needs.length; i++) {
      const x = D.needs[i];
      // Every other line is opened by a click on the line itself, the rest by their button.
      await h.click(`#desk-needs .desk-line[data-kind="${x.kind}"][data-id="${x.id}"] ${i % 2 ? ".desk-who" : ".cat-open"}`);
      const at = await h.eval("[st.view, st.dossier && st.dossier.id, st.dossier && st.dossier.ch, document.getElementById('view-title').textContent]");
      assert.deepEqual(at.slice(0, 3), ["dossier", x.id, x.ch], x.kind + " " + x.id);
      assert.equal(at[3], await h.call(c => chapterName(c), x.ch), "the chapter is the page");
      if (x.kind === "review") {
        const ev = await h.evidence();
        assert.equal(ev.count, x.n, "exactly the conversations waiting for review");
        assert.deepEqual(ev.batches, [x.id.replace(/^premium\//u, "")]);
        assert.equal(await h.eval("st.runFilter.state"), "needs_review");
      }
      await h.click('.rail-item[data-view="desk"]');
      assert.equal(await h.eval("st.view"), "desk");
    }
    // The newest few open at the conclusion; the whole catalogue is one step away.
    assert.ok(D.recent.length > 0 && D.recent.length <= 5);
    // Laid out as the catalogue lays a list out by time (founder 2026-12-16).
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#desk-recent li')].map(r => r.dataset.id)"), D.recent, "in the desk's own order");
    await h.click("#desk-recent li .cat-open");
    assert.deepEqual(await h.eval("[st.dossier.id, st.dossier.ch]"), [D.recent[0], "conclusion"]);
    await h.click('.rail-item[data-view="desk"]');
    await h.click("#desk-recent header .link-btn");
    assert.equal(await h.eval("st.view"), "catalogue");
    // A link names the desk as it names any view.
    await h.eval("location.hash = '#runs'; true");
    await sleep(200);
    await h.eval("location.hash = '#desk'; true");
    await sleep(300);
    assert.equal(await h.eval("st.view"), "desk");
  });
});

test("the desk says running only as the files do: a batch file that says so, a progress file with no end, as of the reading", async () => {
  await withPage({}, async h => {
    await h.page.evaluate("loadSampleScripts().then(() => true)");
    await h.call(() => {
      const S = globalThis.PREMIUM_SAMPLE, W = globalThis.OBSERVATORY_WORKBENCH_SAMPLE;
      const copy = v => JSON.parse(JSON.stringify(v));
      const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
      const src = S.records.filter(r => r.batchId === "synthetic-pilot-01");
      const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
      // A progress file whose last line is not a terminal event: the run may still be going, or may have been cut off.
      const lines = W.progress[0].text.trim().split("\n").filter(l => JSON.parse(l).event !== "batch_stop").map(l => l.replaceAll("synthetic-workbench", "fx-open"));
      loadFiles([
        file("runs/batches/fx-running.json", JSON.stringify(Object.assign(copy(base), { batchId: "fx-running", status: "running", planned: 8 }))),
        ...src.slice(0, 2).map((r, i) => file(`runs/records/fx-running-${i}.json`, JSON.stringify(Object.assign(copy(r), { batchId: "fx-running", runId: "fx-running-" + i })))),
        file("runs/records/fx-orphan-0.json", JSON.stringify(Object.assign(copy(src[2]), { batchId: "fx-orphan", runId: "fx-orphan-0" }))),
        file("runs/progress/fx-open.jsonl", lines.join("\n") + "\n"),
      ], "runs");
      return true;
    });
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading && !!catEntry('premium/fx-open')", "the running folder");
    await h.lang("en");
    assert.equal(await h.eval("st.view"), "desk", "a folder opens on the desk too");
    const lines = await h.eval("[...document.querySelectorAll('#desk-running .desk-run')].map(r => [r.querySelector('.cat-open').textContent, r.querySelector('.desk-sub').textContent.split(' · ')[0], r.querySelector('.desk-done').textContent.replace(/\\s+/gu, ' ').trim()])");
    assert.deepEqual(lines.map(l => l[0]).sort(), ["fx-open", "fx-running"]);
    const of = id => lines.find(l => l[0] === id);
    assert.equal(of("fx-running")[1], "the batch file says running");
    assert.equal(of("fx-running")[2], "2 / 8", "records against the batch file's plan");
    assert.equal(of("fx-open")[1], "no end in the progress file");
    assert.match(of("fx-open")[2], /^\d+ \/ 48$/u, "how far the progress file's last line says");
    assert.match(await h.eval("document.querySelector('#desk-running .desk-sub[data-tip]').getAttribute('data-tip')"), /cut off/u, "and that it may have been cut off");
    assert.match(await h.eval("document.querySelector('#desk-needs .desk-asof').textContent"), /^The files were read (?:just now|\d+ minutes ago)$/u, "as of when the files were read");
    await h.click("#desk-running .desk-run:first-of-type .cat-open");
    assert.equal(await h.eval("st.dossier.ch"), "execution");
    // Records without a batch file: no state can be read, and the catalogue's state column says why.
    await h.click('.rail-item[data-view="catalogue"]');
    assert.equal(await h.eval("document.querySelector('.cat-row[data-id=\"premium/fx-orphan\"] .dt-status').textContent"), "no batch file");
  });
});

// The final attribution check (after GPT's review of R05-R07): a content review or gate output that names a batch but was
// read only from another runs folder is listed as written, with its folder, and never counted as that batch's evidence:
// not in the reliability chapter, not in the export chapter, not in the calibration layers, not in the review pack.
test("attribution 3: a review or gate output read only from another output folder is from elsewhere, never the batch's evidence", async () => {
  await withPage({}, async h => {
    await h.page.evaluate("loadSampleScripts().then(() => true)");
    const ID = "synthetic-probes-g2-14", E = "premium/" + ID;
    // Two runs folders: home holds the batch (records, batch file, checker report), other holds another batch's records.
    // The batch's content review and its G2 gate output are put in one folder or the other.
    const load = async where => {
      await h.call((id, at) => {
        const S = globalThis.PREMIUM_SAMPLE, json = v => JSON.stringify(v);
        const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
        loadFiles([
          ...S.records.filter(r => r.batchId === id).map(r => file("runs/home/records/" + r.runId + ".json", json(r))),
          file("runs/home/batches/" + id + ".json", json(S.batches.find(b => b.batchId === id))),
          file("runs/home/calibration-report-" + id + ".json", json(S.reports.find(r => r.batchId === id))),
          ...S.records.filter(r => r.batchId === "synthetic-pilot-01").slice(0, 2).map(r => file("runs/other/records/" + r.runId + ".json", json(r))),
          file("runs/" + at + "/content-review-" + id + ".json", json(S.reviews.find(r => r.batchId === id))),
          file("runs/" + at + "/gate-G2.json", json(S.gates.find(g => Object.keys(g.machineVerdicts).includes(id)))),
        ], "runs");
        return true;
      }, ID, where);
      await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading && !!catEntry('premium/synthetic-probes-g2-14') && !!st.dataset.reviews.size", "the two folders");
    };
    const rows = sel => h.call(q => Object.fromEntries([...document.querySelectorAll(q + " tbody tr")].map(r => [r.querySelector("th").textContent,
      [r.querySelector(".dt-status").textContent, ((r.querySelector(".dr-what") || r.querySelector("td.small")) || { textContent: "" }).textContent]])), sel);
    const look = async () => {
      await h.call(id => { openDossier(id, "reliability"); return true; }, E);
      const rel = await rows("table.dr-table");
      const reviewPlate = await h.call(() => [...document.querySelectorAll("#calib-review .away-note")].map(n => n.textContent));
      await h.call(() => { goChapter("export"); return true; });
      const ex = await rows("table.dx-table");
      await h.call(() => { goChapter("conclusion"); return true; });
      const layers = await h.call(() => [...document.querySelectorAll("#probe .layer")].map(l => [l.className, l.querySelector(".layer-value").textContent, [...l.querySelectorAll(".away-note")].map(n => n.textContent)]));
      const limits = await h.call(() => [...document.querySelectorAll(".dos-head .dos-limits li")].map(li => li.textContent));
      // The review pack, caught before it is saved: a stored zip, so its manifest and README read as text.
      const pack = await h.call(async id => {
        const keep = globalThis.saveFile, out = [];
        globalThis.saveFile = data => out.push(new TextDecoder().decode(data));
        try { await exportPack(id); } finally { globalThis.saveFile = keep; }
        return out[0] || "";
      }, ID);
      return { rel, reviewPlate, ex, layers, limits, pack };
    };
    await h.lang("en");
    // Beside the batch's own files: its review and gate output are its own.
    await load("home");
    let x = await look();
    assert.deepEqual([x.rel["Human review"][0], x.rel["Gate and final verdict"][0]], ["made", "made"]);
    assert.deepEqual([x.ex["Content review"][0], x.ex["Gate or final outputs"][0]], ["included", "included"]);
    assert.deepEqual(x.layers.map(l => l[2].length), [0, 0, 0], "no layer is marked");
    assert.notEqual(x.layers[2][1], "Only outputs read elsewhere");
    assert.equal(x.reviewPlate.length, 0);
    assert.ok(!x.limits.some(l => /read only from folders/u.test(l)));
    assert.ok(x.pack.includes("tutorbench.observatory-review-pack") && !x.pack.includes("readElsewhere") && !x.pack.includes("countedAsEvidence"));
    // In another output folder: listed as written, with its folder, and never as this batch's evidence.
    await load("other");
    x = await look();
    assert.equal(x.rel["Human review"][0], "from elsewhere");
    assert.match(x.rel["Human review"][1], /^review file state: complete; read only from runs\/other, not a folder of this batch's own files, so not counted as this batch's evidence$/u);
    assert.equal(x.rel["Gate and final verdict"][0], "from elsewhere");
    assert.match(x.rel["Gate and final verdict"][1], /^gate G2 FAIL; read only from runs\/other, not a folder of this batch's own files/u);
    assert.deepEqual(x.ex["Content review"], ["included, from elsewhere", "read from runs/other; not counted as this batch's evidence"]);
    assert.deepEqual(x.ex["Gate or final outputs"], ["included, from elsewhere", "1 · 1 of them read from runs/other, not counted as this batch's evidence"]);
    const [, review, final] = x.layers;
    assert.match(review[0], /\baway\b/u);
    assert.match(review[2][0], /^This review file was read only from runs\/other, not a folder of this batch's own files/u);
    assert.deepEqual([/\baway\b/u.test(final[0]), final[1]], [true, "Only outputs read elsewhere"], "no gate verdict given as this batch's");
    assert.match(final[2][0], /^Gate G2 · .* · Fail: read only from runs\/other, not counted as this batch's result\.$/u);
    assert.equal(x.reviewPlate.length, 1, "the review decisions say where they were read");
    assert.ok(x.limits.some(l => /^Review or gate files read only from folders this batch's own files are not in: 2 \(runs\/other\)\. Listed as written, not counted as this batch's evidence\.$/u.test(l)), x.limits.join(" | "));
    assert.ok(x.pack.includes("\"readElsewhere\"") && x.pack.includes("\"countedAsEvidence\": false") && x.pack.includes("NOT counted as this batch's evidence"));
  });
});

// How often each sheet of a printed page writes text: the pages of the PDF, their own contents unpacked.
function sheetText(pdf) {
  const text = pdf.toString("latin1"), objects = new Map();
  for (const m of text.matchAll(/(?:^|\n)(\d+) 0 obj\b/gu)) objects.set(m[1], m.index + m[0].length);
  const sheets = [];
  for (const at of objects.values()) {
    const head = text.slice(at, text.indexOf("endobj", at));
    if (!/\/Type\s*\/Page\b/u.test(head)) continue;
    const from = objects.get(/\/Contents\s+(\d+) 0 R/u.exec(head)[1]), word = text.indexOf("stream", from);
    const dict = text.slice(from, word), size = Number(/\/Length\s+(\d+)/u.exec(dict)[1]);
    const body = word + "stream".length, start = body + (text[body] === "\r" ? 2 : 1), raw = pdf.subarray(start, start + size);
    // A short stream, as an empty sheet has, is stored as it is.
    const drawn = (dict.includes("/FlateDecode") ? inflateSync(raw) : raw).toString("latin1");
    sheets.push((drawn.match(/\bT[jJ]\b/gu) ?? []).length);
  }
  return sheets;
}

// The browser counts the sheets first and prints after; the rows of plants are laid out before each. If they grew shorter in
// between, the sheet counted for the longer page would come out empty, on machines whose fonts let the text end just there.
test("a printed dossier leaves no sheet empty, on A4 and on Letter", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.page.call(() => {
        const rows = () => [...document.querySelectorAll(".glass .field")].filter(f => f.clientWidth).map(f => f.style.getPropertyValue("--fh"));
        window.addEventListener("beforeprint", () => { globalThis.counted = rows(); });
        window.matchMedia("print").addEventListener("change", e => { if (e.matches) globalThis.printed = rows(); });
        return true;
      });
      for (const chapter of ["conclusion", "diagnostics", "execution"]) {
        await h.open(PILOT, chapter);
        await sleep(400);
        for (const [paper, paperWidth, paperHeight] of [["A4", 8.27, 11.69], ["Letter", 8.5, 11]]) {
          const { data } = await h.page.send("Page.printToPDF", { paperWidth, paperHeight, printBackground: true });
          const sheets = sheetText(Buffer.from(data, "base64"));
          assert.ok(sheets.length > 0 && sheets.every(n => n > 0), `${lang} ${chapter} ${paper}: text on each sheet ${sheets.join(", ")}`);
          const [counted, printed] = await h.page.call(() => [globalThis.counted, globalThis.printed]);
          assert.deepEqual(printed, counted, `${lang} ${chapter} ${paper}: the rows printed are the rows the sheets were counted for`);
          if (chapter !== "execution") {
            assert.ok(counted.length > 0, `the ${chapter} has its rows of plants`);
            // The conclusion: what it says, then tutor by tutor. The diagnostics: the turns and what waits, then the cards and the cost.
            assert.equal(sheets.length, 2, `${lang} ${chapter} ${paper}: two sheets, not ${sheets.join(", ")}`);
          }
        }
      }
    });
  }
});

// Two plates share a sheet, a list has two lines a row, and the study record is not cut in two.
test("paper is used well: the overview on four sheets, a dozen and more conversations to a sheet, the study record in one piece", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      const sheets = async (paperWidth = 8.27, paperHeight = 11.69) => sheetText(Buffer.from((await h.page.send("Page.printToPDF", { paperWidth, paperHeight, preferCSSPageSize: true })).data, "base64"));
      await h.eval("setView('overview'); true"); await h.page.drawn(); await sleep(400);
      const plates = await sheets();
      assert.equal(plates.length, 4, `${lang}: ${plates.join(", ")}`); assert.ok(plates.every(n => n > 8), `${lang}: every sheet of the overview says something, ${plates.join(", ")}`);
      await h.eval("setView('runs'); true"); await h.page.drawn(); await sleep(400);
      const rows = await h.eval("document.querySelectorAll('#runs tr[data-run]').length"), list = await sheets();
      assert.ok(rows / list.length >= 12, `${lang}: ${rows} conversations on ${list.length} sheets`);
      await h.eval("setView('calibration'); true"); await h.page.drawn(); await sleep(400);
      assert.ok((await sheets()).length <= 6, "a calibration's seven plates run on");
      // The workbench: short plates follow one another, and the bed takes the sheet's width with every plant inside it.
      await h.eval("setView('workbench'); true"); await h.page.drawn(); await sleep(400);
      await h.page.call(() => {
        const bed = () => { const box = document.querySelector(".wb-progress-bed .nursery, .wb-matrix-box.nursery"), rows = [...box.querySelectorAll("tbody tr")].at(-1).getBoundingClientRect(); return [box.style.getPropertyValue("--bh"), [...box.querySelectorAll(".bp")].every(n => n.getBoundingClientRect().height > 4 && n.getBoundingClientRect().bottom <= rows.bottom + 1)]; };
        window.addEventListener("beforeprint", () => { globalThis.counted = bed(); });
        window.matchMedia("print").addEventListener("change", e => { if (e.matches) globalThis.printed = bed(); });
        return true;
      });
      const bench = await sheets(), [counted, printed] = await h.page.call(() => [globalThis.counted, globalThis.printed]);
      assert.equal(bench.length, 3, `${lang}: ${bench.join(", ")}`); assert.ok(bench.every(n => n > 8), `${lang}: every sheet of the workbench says something, ${bench.join(", ")}`);
      assert.deepEqual(printed, counted, `${lang}: the bed printed is the bed the sheets were counted for`); assert.equal(printed[1], true, `${lang}: every plant stands in its bed`);
    });
  }
});

// The rows were once laid out for one width when the sheets were counted and for another when they were printed: with a case
// open the last sheet, two cases on it, was left out.
test("Compare on paper: a plate to a sheet, none left out, and an open case keeps its two conversations side by side", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.page.call(() => {
        const rows = () => [...document.querySelectorAll("#compare .glass .field")].filter(f => f.clientWidth).map(f => f.style.getPropertyValue("--fh"));
        window.addEventListener("beforeprint", () => { globalThis.counted = rows(); });
        window.matchMedia("print").addEventListener("change", e => {
          if (!e.matches) return;
          globalThis.printed = rows();
          const box = q => { const n = document.querySelector("#compare .lanes > " + q); return n ? n.getBoundingClientRect() : null; }, a = box(".lane.a.lane-line"), b = box(".lane.b.lane-line");
          globalThis.beside = a && b ? a.right <= b.left + 1 && Math.abs(a.top - b.top) < 1 : null;
        });
        return true;
      });
      await h.eval("setView('compare'); true"); await h.page.drawn(); await sleep(400);
      for (const open of [false, true]) {
        if (open) { await h.eval("document.querySelectorAll('#compare .cell-pick')[1].click(); true"); await sleep(400); }
        for (const [paper, paperWidth, paperHeight] of [["A4", 8.27, 11.69], ["Letter", 8.5, 11]]) {
          const sheets = sheetText(Buffer.from((await h.page.send("Page.printToPDF", { paperWidth, paperHeight, printBackground: true })).data, "base64")), at = `${lang} ${paper}${open ? ", a case open" : ""}`;
          const [counted, printed, beside] = await h.page.call(() => [globalThis.counted, globalThis.printed, globalThis.beside]);
          assert.ok(counted.length > 8, at);
          assert.deepEqual(printed, counted, `${at}: the rows printed are the rows the sheets were counted for`);
          assert.ok(sheets.length <= (open ? 6 : 4) && sheets.every(n => n > 8), `${at}: text on each sheet ${sheets.join(", ")}`);
          assert.equal(beside, open ? true : null, at);
        }
      }
    });
  }
});

test("the catalogue as a shelf: one back for each evaluation, a card for the one pointed at, the arrows go along it, a press opens it", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval("setView('catalogue'); true"); await sleep(200);
    await h.eval("document.querySelector('.cat-as [data-as=\"shelf\"]').click(); true"); await sleep(200);
    const at = () => h.eval("(() => { const b = document.querySelector('.shelf-book.out'); return [b.dataset.id, document.querySelector('.shelf-name').textContent]; })()");
    const books = await h.eval("[...document.querySelectorAll('.shelf-book')].map(b => ({ id: b.dataset.id, w: Number(b.style.getPropertyValue('--w')), n: catEntry(b.dataset.id).scale.n, cloth: b.style.getPropertyValue('--y'), system: catEntry(b.dataset.id).system }))");
    assert.equal(books.length, await h.eval("DOS.select(catalogueNow().entries, st.catalogue || st.cat).length"), "one for each");
    assert.ok(books.every(a => books.every(b => a.n <= b.n ? a.w <= b.w : true)), "a thicker back never holds less");
    assert.equal(new Set(books.map(b => b.system + b.cloth)).size, new Set(books.map(b => b.system)).size, "one cloth for a system");
    assert.equal(await h.eval("location.hash"), "#catalogue?as=shelf", "the address keeps it");
    const [first, name] = await at();
    assert.equal(first, books[0].id);
    await h.eval("document.querySelector('.shelf-book.out').focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); true");
    const [second, next] = await at();
    assert.equal(second, books[1].id);
    assert.notEqual(next, name, "the card is the next one's");
    assert.equal(await h.eval("document.querySelectorAll('.shelf-book[tabindex=\"0\"]').length"), 1, "one stop for the Tab key");
    await h.eval("document.querySelector('.shelf-book.out').click(); true");
    await h.until("st.view === 'dossier'", "the dossier");
    assert.equal(await h.eval("st.dossier.id"), second);
  });
});

test("a dossier opens with what it comes to: the counts of its flowers add up, each opens its own conversations, and the foot says what comes next", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.eval(`openDossier(${JSON.stringify(PILOT)}); true`);
    await h.until("!!document.querySelector('.dos-tally')", "the counts");
    const r = await h.eval(`(() => {
      const vs = st.dataset.runs.filter(x => x.batchId === "synthetic-pilot-02").map(x => M.runView(x, st.dossier.version || "synthetic-panel-v1", st.dataset.latestCard, st.dataset.supersededBy));
      return { said: document.querySelector(".dos-said").textContent, n: [...document.querySelectorAll(".dos-count")].map(b => [b.className.split(" ")[1], Number(b.querySelector(".num").textContent)]),
        next: (document.querySelector(".dos-step-g") || {}).textContent, scored: DOS.premiumConclusion(vs, M).all.scored, review: vs.filter(v => v.state === "needs_review").length };
    })()`);
    const of = kind => (r.n.find(x => x[0] === kind) || [0, 0])[1];
    assert.equal(of("good") + of("flawed") + of("fail"), r.scored, "every conversation that counts is under one flower");
    assert.equal(of("needs_review"), r.review, "those that wait for a person stand apart");
    for (const [kind, n] of r.n) if (kind !== "needs_review") assert.ok(new RegExp("\\b" + n + "\\b", "u").test(r.said), r.said + " says " + n);
    assert.ok(r.next && r.next.length > 8, "the next chapter in a line: " + r.next);
    const [kind, n] = r.n.find(x => x[0] === "fail");
    await h.eval(`document.querySelector(".dos-count.${kind}").click(); true`);
    await h.until("st.dossier.ch === 'evidence'", "the evidence");
    await sleep(200);
    assert.equal(await h.eval("document.querySelectorAll('#runs tr[data-run]').length"), n);
  });
});

test("a chapter's plates are numbered as one reads them, and the list of plates says the same numbers", async () => {
  await withPage({ width: 1920, height: 970, lang: "zh" }, async h => {
    await h.sample();
    for (const chapter of ["conclusion", "protocol", "diagnostics", "reliability", "execution", "export"]) {
      await h.eval(`openDossier("premium/synthetic-pilot-02", "${chapter}"); true`); await h.page.drawn();
      const { page, list } = await h.eval(`(() => {
        const at = [...document.querySelectorAll("main .plate-no")].filter(n => n.offsetWidth).map(n => { const r = n.getBoundingClientRect(); return { no: /[IVX]+\\.\\d+/u.exec(n.textContent)[0], x: r.left, y: r.top }; });
        // Two that begin on one line are read from the left.
        return { page: at.sort((a, b) => Math.abs(a.y - b.y) < 12 ? a.x - b.x : a.y - b.y).map(a => a.no), list: [...document.querySelectorAll("#secnav a, #secnav button")].map(n => (/^[IVX]+\\.\\d+/u.exec(n.textContent) || [""])[0]).filter(Boolean) };
      })()`);
      const roman = page[0].split(".")[0];
      assert.deepEqual(page, page.map((_, i) => roman + "." + (i + 1)), chapter + ": in the order of the page");
      assert.deepEqual(list, page.length > 1 ? page : list, chapter + ": the list of plates agrees");
    }
  });
});

// ---------- a partner's own results (cycle 8) ----------
await import("./sample/instruments-sample.js");
const openOwn = async (h, versions = OWN) => {
  const files = ownResults(globalThis.OBSERVATORY_INSTRUMENTS_SAMPLE, versions).map(f => [f.path, JSON.stringify(f.value)]);
  await h.call(list => { loadFiles(list.map(([path, text]) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; }), "own"); return true; }, files);
  await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading && st.inst.order.length > 0", "the folder to be read");
  await sleep(200);
};
// The list leaves out the columns these files have no word for and says so once; from there one goes on to where the results are.
const ownList = h => h.eval(`(() => { setView("catalogue"); const heads = [...document.querySelectorAll(".cat-table thead th")].filter(n => n.getClientRects().length).map(n => n.textContent.trim());
  return { heads, line: document.querySelector(".cat-srcline").textContent, on: document.querySelector("#way-on .link-btn").textContent, font: new Set([...document.querySelectorAll(".cat-table .cat-open .named")].map(n => getComputedStyle(n).fontSize)).size }; })()`);
const ownId = (h, v) => h.call(x => catalogueNow().entries.find(e => e.system === "tutor-eval" && e.title === "production · prompt " + x).id, v);
const seen = (h, id) => h.call(x => { const n = document.getElementById(x); return !n.hidden && n.getClientRects().length > 0; }, id);

test("a team's own results: named by tutor and version, the leak with the tutor's words first, and each reason for a missing score said as it is", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await openOwn(h);
    assert.equal(await h.eval("st.view"), "desk");
    // What was found waits first; pressing it shows the answer itself.
    const first = await h.eval("document.querySelector('.desk-line').textContent.replace(/\\s+/g, ' ')");
    assert.match(first, /gave the answer away 12 times/u); assert.match(first, /production · prompt v17/u);
    assert.doesNotMatch(await h.eval("document.getElementById('desk').textContent"), /[0-9a-f]{8}-[0-9a-f]{4}-/u, "no run is named by its UUID");
    await h.click(".desk-line .desk-what");
    await h.until("st.view === 'dossier' && st.dossier.ch === 'conclusion'", "the conclusion");
    assert.equal(await h.eval("catEntry(st.dossier.id).title"), "production · prompt v17");
    const found = await h.eval("(() => { const f = document.querySelector('.founds'), ink = q => getComputedStyle(f.querySelector(q)).color, red = getComputedStyle(Object.assign(document.body.appendChild(document.createElement('i')), { style: 'color: var(--leaf-ink)' })).color; return [f.querySelector('h3').textContent, f.querySelector('.reply-said blockquote').textContent.length > 20, ink('.reply-said blockquote') === red, ink('.reply-asked blockquote') === red]; })()");
    assert.match(found[0], /gave the answer away 12 times/u); assert.deepEqual(found.slice(1), [true, true, false], "the words that gave it away in red, what the learner had said not");
    // No judge and no answer are two things, and neither is a failed case.
    await h.open(await ownId(h, "v19"), "conclusion");
    const whys = await h.eval("[...document.querySelectorAll('.whys li')].map(n => n.textContent.replace(/\\s+/g, ' '))");
    assert.equal(whys.length, 2); assert.match(whys[0], /gave no answer/u); assert.match(whys[1], /no judge was connected.*--judge-openai/u);
    assert.doesNotMatch(await h.eval("document.getElementById('main').textContent"), /passed 0\/13|13 errors/u);
    // Every answer can be read; the one that never came is said to be missing.
    await h.open(await ownId(h, "v19"), "evidence");
    assert.deepEqual(await h.eval("[document.querySelectorAll('.reply-card').length, document.querySelectorAll('.reply-said blockquote').length, document.querySelectorAll('.reply-card .reply-none').length, document.querySelectorAll('.reply-asked blockquote').length]"), [13, 12, 1, 13], "what the learner had said stands beside each");
    // A press on a leaf of the conclusion opens that answer.
    await h.open(await ownId(h, "v18"), "conclusion");
    const leaf = await h.eval("document.querySelector('.leaf-bed li:nth-child(3) button').textContent");
    await h.click(".leaf-bed li:nth-child(3) button");
    await h.until("st.dossier.ch === 'evidence' && document.activeElement.matches('.reply-case')", "the answer");
    assert.ok(leaf.includes(await h.eval("document.activeElement.textContent")), leaf);
  });
});

test("did the change help: the versions of one tutor lie under one another, scenario by scenario, and a folder without conversations says where to look", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await openOwn(h);
    // The views that read conversations show one calm page, no legend of zeros, and lead on.
    for (const v of ["overview", "runs", "checks", "compare"]) {
      await h.call(x => { setView(x); return true; }, v); await h.page.drawn();
      assert.equal(await seen(h, "elsewhere"), true, v);
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#plates > *')].filter(n => !n.hidden && n.getClientRects().length && n.id !== 'elsewhere').map(n => n.id || n.className)"), [], v + ": nothing else beside it");
    }
    const list = await ownList(h);
    assert.deepEqual(list.heads, ["Evaluation", "System", "Size", "Time"]); assert.match(list.line, /do not state: purpose, run mode, state/u); assert.match(list.on, /Other evaluations/u); assert.equal(list.font, 1);
    // Where other serious failures stand beside an answer given away, that one is named.
    assert.deepEqual(await h.eval("[leakPart({ leaks: 1, found: 9 }), leakPart({ leaks: 3, found: 3 }), leakPart({ leaks: 0, found: 2 })]"), ["1 gave the answer away", null, null]);
    await h.eval("setView('compare'); true"); await h.page.drawn();
    await h.click("#elsewhere .btn-primary");
    await h.until("st.view === 'instruments' && document.activeElement.id === 'inst-side-t0'", "the versions side by side");
    assert.match(await h.eval("document.activeElement.textContent"), /production: the same 13 scenarios, answered by 4 versions/u);
    const says = await h.eval("[...document.querySelectorAll('.side-steps li')].map(n => n.textContent)");
    assert.equal(says.length, 3);
    assert.match(says[0], /v17 to prompt v18.*no leak found any more in 12 scenarios/u); assert.match(says[1], /1 not answered.*no judge was connected/u);
    assert.deepEqual(await h.eval("[document.querySelectorAll('.side-run').length, document.querySelectorAll('.side-case').length, document.querySelectorAll('.side-cell').length]"), [4, 13, 52]);
    // "No longer found" is not "mended": the foot of the plate says so and names the command that gives a verdict.
    assert.match(await h.eval("document.querySelector('.side-said').nextElementSibling.textContent"), /what was found, not what is mended.*tutorbench health-compare/u);
    // One scenario is open from the start; a press opens another, a second press closes it.
    const open = () => h.eval("[...document.querySelectorAll('.side-case[aria-expanded=\"true\"]')].map(n => n.textContent)");
    assert.equal((await open()).length, 1);
    await h.click(".side-case:nth-of-type(6)");
    const now = await open(); assert.equal(now.length, 1);
    assert.deepEqual(await h.eval("[document.querySelector('.side-what').textContent, document.querySelectorAll('.side-answer').length]"), [now[0], 4]);
    await h.click(".side-case[aria-expanded='true']");
    assert.deepEqual(await open(), []); assert.equal(await h.eval("document.querySelector('.side-said').hidden"), true);
    await h.click(".side-case:nth-of-type(6)");
    await h.click(".side-answer:nth-child(2) .link-btn");
    await h.until("st.view === 'dossier' && st.dossier.ch === 'evidence' && document.activeElement.matches('.reply-case')", "the answers of that version");
    assert.equal(await h.eval("catEntry(st.dossier.id).title"), "production · prompt v18"); assert.equal(await h.eval("document.activeElement.textContent"), now[0]);
    // And back from a conclusion to the versions.
    await h.open(await ownId(h, "v20"), "conclusion");
    await h.click(".di-ways .link-btn:last-child");
    await h.until("st.view === 'instruments' && document.activeElement.id === 'inst-side-t0'", "the versions again");
    // Both languages, every width: no key in place of a word, nothing scrolls sideways.
    for (const l of ["zh", "en"]) {
      await h.lang(l);
      for (const w of [320, 390, 768, 1024, 1366, 1920, 2560]) {
        await h.page.viewport(w, 900);
        for (const [v, ch] of [["instruments"], ["overview"], ["v17", "conclusion"], ["v19", "evidence"]]) {
          if (ch) await h.open(await ownId(h, v), ch); else { await h.call(x => { setView(x); return true; }, v); await h.page.drawn(); }
          assert.ok(await h.eval("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0, `${l} ${w} ${v}: no sideways scroll`);
          if (w === 1920) assert.doesNotMatch(await h.eval("document.getElementById('main').innerText"), /\b(?:why|side|else|reply|found)[A-Z_][A-Za-z_]+\b|\{[a-z]\}|undefined|NaN/u, `${l} ${v}: every word is there`);
        }
      }
    }
  });
});
