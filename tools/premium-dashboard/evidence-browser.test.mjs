// The evidence packs to share in a real browser (OBS-002 B6-B). Chrome or Chromium over CDP (the transport of the other
// Observatory browser tests), the page from file://, synthetic data only: the page's own sample and runs folders made in
// the page from it, some with made-up leaks put in on purpose (a key, a private path, an e-mail address, a phone number:
// none of them real).
//
// - Chapter VII holds the packs to share by tier, the full review pack as it was, and the research context pack.
// - The bytes previewed are the bytes saved; a pack is a zip whose manifest, sums and files agree.
// - A case pack holds exactly the conversations picked by hand, and is saved only after the person confirms; a change of
//   picks asks again.
// - Leak counter-examples: a private path the batch file states, and personal data in a picked conversation, stop the
//   export and say where, without showing the value; a key in a tutor prompt never reaches a pack at all; the opened
//   folder's name never does either, nor do the folders a batch was read from. The full review pack still holds what
//   it held.
// - The research context pack waits for Codex's contract and builds nothing.
// - Every premium dossier of the sample packs at every tier with no hit.
// - Both languages, no missing word, no sideways scroll from 320 px, nothing leaves the page, no script error.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, File, setTimeout, structuredClone, window, evBuilt, evState, exportPack, goChapter, loadFiles, openDossier, openRun, relayout, st, T, togglePick */
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

await import("./pack.js");
const P = globalThis.PremiumReviewPack;
const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const BATCH = "synthetic-pilot-02", PILOT = "premium/" + BATCH;
// Made-up leaks, put into copies of the sample in the page. Not real keys, paths or people.
// The key is put together at run time, so no tracked file holds one whole (the repository hygiene test).
const LEAK = { key: "sk-" + "SYNTHETICb6abcdefghijklmnopqrstuvwxyz0123", path: "E:\\AI\\private research\\runs", mail: "li.lei@example.com", phone: "13812345678", folder: "D-private-folder-name" };

function unzip(bytes) {
  const u8 = Uint8Array.from(bytes), view = new DataView(u8.buffer), out = new Map(), dec = new TextDecoder("utf-8", { ignoreBOM: true });
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true), nameLen = view.getUint16(at + 26, true), extra = view.getUint16(at + 28, true);
    const name = dec.decode(u8.subarray(at + 30, at + 30 + nameLen)), start = at + 30 + nameLen + extra;
    out.set(name, dec.decode(u8.subarray(start, start + size)));
    at = start + size;
  }
  return out;
}

async function withPage({ width = 1440, height = 900, lang = "en" } = {}, run) {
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
    // The language is one of two fixed words, never built from a value; the picks start empty.
    const START = { en: 'try { localStorage.setItem("premium-dashboard-lang", "en"); } catch {}', zh: 'try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch {}' };
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: START[lang] });
    await page.send("Page.navigate", { url: PAGE });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await page.evaluate("try { localStorage.removeItem('premium-dashboard-case-picks'); } catch {} true");
    await sleep(100);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      open: (id, ch) => page.call((i, c) => { openDossier(i, c); return true; }, id, ch ?? null),
      click: async selector => {
        const r = await page.call(s => {
          const n = document.querySelector(s);
          if (!n) return null;
          let b = n.getBoundingClientRect();
          if (b.top < 0 || b.bottom > window.innerHeight) { n.scrollIntoView({ block: "center" }); b = n.getBoundingClientRect(); }
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }, selector);
        assert.ok(r, "on the page: " + selector);
        await sleep(60);
        await page.click(r.x, r.y);
        await sleep(200);
      },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      // A runs folder made in the page from the sample's pilot batch, changed by edit (run in the page on the sample's
      // copies), read the way a picked folder is.
      folder: async (name, edit) => {
        await page.evaluate("loadSampleScripts().then(() => true)");
        const ids = await page.call((n, id, leak, how) => {
          const s = structuredClone(globalThis.PREMIUM_SAMPLE), recs = s.records.filter(r => r.batchId === id), batch = s.batches.find(b => b.batchId === id);
          if (how.purpose) batch.purpose = "rerun from " + leak.path;
          if (how.prompt) recs[0].tutor.systemPrompt = "internal key " + leak.key;
          if (how.message) recs[1].attempts.at(-1).transcript.find(m => m.role === "student" && !m.fixed).text = "write to " + leak.mail + " or call " + leak.phone;
          const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
          loadFiles([...recs.map(r => file(n + "/records/" + r.runId + ".json", JSON.stringify(r))), file(n + "/batches/" + id + ".json", JSON.stringify(batch))], n);
          return { leaky: recs[1].runId, clean: recs[2].runId };
        }, name, BATCH, LEAK, edit);
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'folder' && !st.reading")); i++) await sleep(100);
        await sleep(150);
        return ids;
      },
      until: async (expr, label) => {
        for (let i = 0; i < 50; i++) { if (await page.evaluate(expr)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
      lang: async l => { if (await page.evaluate("st.lang") !== l) { await page.evaluate("document.getElementById('lang-toggle').click(); true"); await sleep(150); } },
      tier: async k => { await h.click(`.ev-tiers [data-tier="${k}"]`); },
      // The pack on screen: its scan line, files, hits and whether it may be saved, with the reason when not.
      shown: () => page.call(() => ({
        scan: document.querySelector(".ev-scan strong").textContent,
        files: [...document.querySelectorAll(".ev-file")].map(d => d.dataset.path),
        hits: [...document.querySelectorAll("table.ev-hits tbody tr")].map(r => [...r.children].slice(0, 4).map(c => c.textContent)),
        disabled: document.getElementById("ev-export").disabled, why: (document.getElementById("ev-why") || { textContent: "" }).textContent,
        cases: [...document.querySelectorAll("table.ev-cases tbody tr")].map(r => r.dataset.run),
        permit: document.getElementById("ev-permit") ? { checked: document.getElementById("ev-permit").checked, disabled: document.getElementById("ev-permit").disabled } : null,
        sha: evBuilt.b.sha256,
      })),
      // What the export button saves, caught before it is saved, and read back.
      save: async () => {
        await page.evaluate("globalThis.__saved = []; globalThis.__keep = globalThis.saveFile; globalThis.saveFile = (data, name, type) => { __saved.push({ data: Array.from(data), name, type }); }; true");
        try { await h.click("#ev-export"); } finally { await page.evaluate("globalThis.saveFile = __keep; true"); }
        const got = await page.evaluate("__saved");
        if (!got.length) return null;
        return { name: got[0].name, type: got[0].type, sha: P.sha256(Uint8Array.from(got[0].data)), files: unzip(got[0].data) };
      },
      fullPack: async () => {
        const got = await page.call(async id => {
          const keep = globalThis.saveFile, out = [];
          globalThis.saveFile = data => out.push(Array.from(data));
          try { await exportPack(id); } finally { globalThis.saveFile = keep; }
          return out[0];
        }, BATCH);
        return unzip(got);
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
const inPack = (files, s) => [...files.entries()].filter(([, text]) => text.includes(s)).map(([path]) => path);

test("three tiers to share: the preview is the pack, its zip agrees with itself, and nothing leaves the page", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.open(PILOT, "export");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#dossier .dos-plate')].map(s => s.id)"), ["dos-share", "dos-export", "dos-context"]);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ev-tiers .tab')].map(b => [b.textContent, b.getAttribute('aria-pressed')])"),
      [["Summary", "true"], ["Analysis", "false"], ["Cases", "false"]]);
    let s = await h.shown();
    assert.deepEqual([s.scan, s.files, s.disabled], ["Privacy scan: 0 hits", ["README.txt", "summary.json", "manifest.json", "SHA256SUMS.txt"], false]);
    // A file's text, on demand.
    await h.click('.ev-file[data-path="summary.json"] > summary');
    const shownText = await h.eval("document.querySelector('.ev-file[data-path=\"summary.json\"] .ev-pre').textContent");
    const got = await h.save();
    assert.equal(got.name, "evidence-summary-" + BATCH + ".zip");
    assert.equal(got.type, "application/zip");
    assert.equal(got.sha, s.sha, "the bytes saved are the bytes previewed");
    const dir = "evidence-summary-" + BATCH + "/";
    assert.equal(got.files.get(dir + "summary.json"), shownText);
    const m = JSON.parse(got.files.get(dir + "manifest.json"));
    assert.deepEqual([m.schema, m.tier, m.batchId, m.source.kind, m.eligibility.value, m.privacy.hits], ["tutorbench.observatory-evidence-pack", "summary", BATCH, "synthetic-sample", "synthetic", 0]);
    for (const f of m.files) assert.equal(f.sha256, P.sha256(P.bytesOf(got.files.get(dir + f.path))), f.path);
    // The summary says what the dossier says: the whole denominator, under the dossier's judge configuration.
    const sum = JSON.parse(got.files.get(dir + "summary.json"));
    const want = await h.call(id => { const vs = st.dataset.runs.filter(r => r.batchId === id).map(r => globalThis.PremiumDashboardModel.runView(r, st.f.version, st.dataset.latestCard, st.dataset.supersededBy));
      const a = globalThis.PremiumDashboardModel.summarize(vs); return { records: a.total, scored: a.scored, needsReview: a.needsReview, v: st.f.version }; }, BATCH);
    assert.deepEqual([sum.denominator.records, sum.denominator.scored, sum.denominator.needsReview, sum.judgeConfig.counted], [want.records, want.scored, want.needsReview, want.v]);
    assert.equal(sum.denominator.records, 64);
    assert.equal(sum.conclusion.read, "tutors");
    // Analysis and cases, and the address keeps the tier.
    await h.tier("analysis");
    s = await h.shown();
    assert.deepEqual(s.files, ["README.txt", "summary.json", "analysis.json", "cells.csv", "records.csv", "manifest.json", "SHA256SUMS.txt"]);
    assert.match(await h.eval("location.hash"), /[?&]tier=analysis\b/u);
    assert.equal(await h.eval("document.activeElement.dataset.tier"), "analysis", "the focus stays on the tier");
    const an = await h.save();
    assert.equal(an.files.get("evidence-analysis-" + BATCH + "/records.csv").trim().split("\r\n").length, 65);
    await h.tier("case");
    s = await h.shown();
    assert.deepEqual([s.disabled, s.why, s.cases, s.permit], [true, "Pick at least one conversation first. Tick the confirmation above first.", [], { checked: false, disabled: true }]);
    assert.equal(await h.save(), null, "a disabled export saves nothing");
  });
});

test("a case pack: exactly the conversations picked by hand, saved only once the person confirms", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.open(PILOT, "evidence");
    // Picked in the conversation itself.
    await h.click("table.runs tbody tr");
    const first = await h.eval("openRunId");
    assert.equal(await h.eval("document.getElementById('case-toggle').getAttribute('aria-pressed')"), "false");
    await h.click("#case-toggle");
    assert.deepEqual(await h.eval("[document.getElementById('case-toggle').getAttribute('aria-pressed'), document.getElementById('case-toggle').textContent]"), ["true", "✓ In case pack"]);
    await h.click("#drawer-close");
    assert.equal(await h.eval("document.querySelectorAll('table.runs .case-mark').length"), 1, "the list marks it");
    await h.call(() => { goChapter("export"); evState().tier = "case"; goChapter("export"); return true; });
    let s = await h.shown();
    assert.deepEqual([s.cases, s.disabled, s.why, s.permit], [[first], true, "Tick the confirmation above first.", { checked: false, disabled: false }]);
    await h.click("#ev-permit");
    s = await h.shown();
    assert.deepEqual([s.disabled, s.permit.checked], [false, true]);
    assert.equal(await h.eval("document.activeElement.id"), "ev-permit", "the focus stays on the confirmation");
    const got = await h.save();
    assert.equal(got.sha, s.sha);
    const dir = "evidence-case-" + BATCH + "/", caseFiles = [...got.files.keys()].filter(k => k.startsWith(dir + "cases/") && k.endsWith(".json"));
    assert.equal(caseFiles.length, 1);
    const c = JSON.parse(got.files.get(caseFiles[0]));
    const rec = await h.call(id => { const r = st.dataset.runs.find(x => x.runId === id); return { text: r.attempts.at(-1).transcript.map(m => m.text), prompt: r.tutor.systemPrompt }; }, first);
    assert.equal(c.runId, first);
    assert.deepEqual(c.record.transcript.map(m => m.text), rec.text);
    assert.deepEqual([c.selection.by, c.attribution.execution.status, c.eligibility.value], ["hand", "unverified", "synthetic"]);
    const m = JSON.parse(got.files.get(dir + "manifest.json"));
    assert.deepEqual(m.cases, { picked: 1, selection: "by hand", permission: "confirmed in the page before saving", pickedNotLoaded: 0 });
    // The tutor prompt is in the full review pack, which keeps what it held, and in no pack to share.
    assert.ok(rec.prompt && rec.prompt.length > 10);
    assert.deepEqual(inPack(got.files, rec.prompt), []);
    const full = await h.fullPack();
    assert.ok(inPack(full, rec.prompt).length > 0, "the full review pack still holds the original records");
    assert.equal(JSON.parse(full.get("review-pack-" + BATCH + "/manifest.json")).schema, "tutorbench.observatory-review-pack");
    // A change of picks asks again.
    await h.call(id => { openRun(st.dataset.runs.filter(r => r.batchId === id)[7].runId); return true; }, BATCH);
    await h.click("#case-toggle");
    await h.click("#drawer-close");
    s = await h.shown();
    assert.deepEqual([s.cases.length, s.disabled, s.permit.checked], [2, true, false]);
    // Removed from the pack in chapter VII.
    await h.click("table.ev-cases tbody tr:last-child .ev-unpick");
    s = await h.shown();
    assert.deepEqual(s.cases, [first]);
    // The picks are kept in this browser.
    assert.deepEqual(await h.eval("JSON.parse(localStorage.getItem('premium-dashboard-case-picks')).picks['" + BATCH + "'].map(p => p.runId)"), [first]);
  });
});

test("leak counter-examples: a private path or personal data stops the pack and says where; a prompt key and the folder name never reach it", async () => {
  await withPage({}, async h => {
    // A private path in the purpose the batch file states.
    await h.folder(LEAK.folder, { purpose: true, prompt: true });
    await h.open(PILOT, "export");
    let s = await h.shown();
    assert.equal(s.scan, "Privacy scan: 1 hits");
    assert.deepEqual(s.hits, [["summary.json", "/dossier/purpose/text", "Private path", "E:\\A…(13)"]]);
    assert.deepEqual([s.disabled, s.why], [true, "Privacy hits: not exportable. Remove the conversations with hits, or fix the source files."]);
    assert.ok(!(await h.eval("document.getElementById('dos-share').textContent")).includes(LEAK.path), "the page never shows the whole path");
    assert.equal(await h.save(), null);
    // Clean purpose; a key in a tutor's prompt; personal data in one conversation.
    const { leaky, clean } = await h.folder(LEAK.folder, { prompt: true, message: true });
    await h.open(PILOT, "export");
    s = await h.shown();
    assert.deepEqual([s.scan, s.disabled], ["Privacy scan: 0 hits", false], "the prompt key never reaches a pack");
    await h.call((id, a, b) => { openRun(a); document.getElementById("case-toggle").click(); openRun(b); document.getElementById("case-toggle").click(); goChapter("export"); evState().tier = "case"; goChapter("export"); return true; }, BATCH, leaky, clean);
    await h.click("#ev-permit");
    s = await h.shown();
    assert.equal(s.scan, "Privacy scan: 2 hits");
    assert.deepEqual(s.hits.map(r => [r[0].replace(/-run-[0-9a-f]{12}/u, ""), r[1].replace(/\/\d+\//u, "/n/"), r[2]]),
      [["cases/01.json", "/record/transcript/n/text", "Personal data"], ["cases/01.json", "/record/transcript/n/text", "Personal data"]]);
    for (const r of s.hits) assert.ok(!r[3].includes(LEAK.mail) && !r[3].includes(LEAK.phone), r[3]);
    assert.deepEqual([s.disabled, s.why], [true, "Privacy hits: not exportable. Remove the conversations with hits, or fix the source files."]);
    // Taking the conversation out from the hit itself clears the pack; the confirmation is asked again.
    await h.click("table.ev-hits tbody tr .ev-unpick");
    s = await h.shown();
    assert.deepEqual([s.scan, s.cases, s.disabled], ["Privacy scan: 0 hits", [clean], true]);
    await h.click("#ev-permit");
    const got = await h.save();
    assert.ok(got, "saved");
    for (const v of [LEAK.key, LEAK.mail, LEAK.phone, LEAK.folder, "systemPrompt"]) assert.deepEqual(inPack(got.files, v), [], v);
    // Every tier, with no conversation picked: no prompt key and no folder name.
    for (const k of ["summary", "analysis"]) {
      await h.tier(k);
      const p = await h.save();
      for (const v of [LEAK.key, LEAK.folder]) assert.deepEqual(inPack(p.files, v), [], k + " " + v);
      assert.equal(JSON.parse(p.files.get("evidence-" + k + "-" + BATCH + "/manifest.json")).source.kind, "folder");
    }
  });
});

test("a batch read from two folders: the dossier names them, no pack does", async () => {
  await withPage({}, async h => {
    await h.eval("loadSampleScripts().then(() => true)");
    // The pilot batch's records split between two folders inside the one picked; the batch file in the first.
    await h.call((id, a, b) => {
      const s = globalThis.PREMIUM_SAMPLE, recs = s.records.filter(r => r.batchId === id), batch = s.batches.find(x => x.batchId === id);
      const file = (path, text) => { const f = new File([text], path.split("/").pop()); Object.defineProperty(f, "fullPath", { value: path }); return f; };
      loadFiles([...recs.map((r, i) => file("picked/" + (i % 2 ? b : a) + "/records/" + r.runId + ".json", JSON.stringify(r))), file("picked/" + a + "/batches/" + id + ".json", JSON.stringify(batch))], "picked");
      return true;
    }, BATCH, "alpha-private-folder", "beta-private-folder");
    await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder");
    await h.open(PILOT, "export");
    // The dossier itself names both folders (this machine's view) ...
    const head = await h.eval("dossierLimits(catalogueNow().entries.find(e => e.id === 'premium/synthetic-pilot-02'), false).map(x => x.text).join(' ')");
    assert.match(head, /alpha-private-folder/u);
    assert.match(head, /beta-private-folder/u);
    // ... while every tier's pack says only that folder names are not exported.
    await h.call(id => { for (const r of st.dataset.runs.filter(x => x.batchId === id).slice(0, 2)) togglePick(id, r.runId); return true; }, BATCH);
    for (const k of ["summary", "analysis", "case"]) {
      const all = await h.call(t => { evState().tier = t; openDossier("premium/synthetic-pilot-02", "export"); return evBuilt.b.files.map(f => f.data).join("\n"); }, k);
      for (const v of ["alpha-private-folder", "beta-private-folder", "picked/"]) assert.ok(!all.includes(v), k + " " + v);
      assert.ok(all.includes("folder names not exported"), k + ": the limit says the names stay out");
    }
  });
});

test("the research context pack waits for Codex's contract and builds nothing, in every dossier", async () => {
  await withPage({}, async h => {
    await h.sample();
    for (const id of [PILOT, await h.eval("catalogueNow().entries.find(e => e.system === 'tutor-eval').id")]) {
      await h.open(id, "export");
      const ctx = await h.call(() => { const n = document.getElementById("dos-context"); return { text: n.textContent, buttons: n.querySelectorAll("button, a").length }; });
      assert.match(ctx.text, /Waiting for Codex's formal contract \(P-4\)/u);
      assert.match(ctx.text, /never puts Core's registry facts together itself/u);
      assert.equal(ctx.buttons, 0);
    }
    await h.lang("zh");
    assert.match(await h.eval("document.getElementById('dos-context').textContent"), /等待 Codex 的正式契约（P-4）/u);
  });
});

test("every premium dossier of the sample packs at every tier with no hit (probe and calibration batches included)", async () => {
  await withPage({}, async h => {
    await h.sample();
    const ids = await h.eval("catalogueNow().entries.filter(e => e.system === 'premium' && e.has.records).map(e => e.id)");
    assert.ok(ids.length >= 15, "the sample has its premium batches: " + ids.length);
    const found = [];
    for (const id of ids) {
      // Up to two records picked by hand for the case tier; no permission given, so that tier stops only for want of it.
      const picked = await h.call(i => { const b = i.slice("premium/".length), rs = st.dataset.runs.filter(x => x.batchId === b).slice(0, 2); for (const r of rs) togglePick(b, r.runId); return rs.length; }, id);
      for (const tier of ["summary", "analysis", "case"]) {
        const got = await h.call((i, k) => { evState().tier = k; evState().permit = null; openDossier(i, "export"); return { hits: evBuilt.b.hits.length, blockers: evBuilt.b.blockers, cases: evBuilt.b.files.filter(f => f.path.startsWith("cases/")).length }; }, id, tier);
        const want = tier === "case" ? { hits: 0, blockers: ["permission"], cases: picked } : { hits: 0, blockers: [], cases: 0 };
        if (JSON.stringify(got) !== JSON.stringify(want)) found.push([id, tier, got]);
      }
    }
    assert.deepEqual(found, []);
  });
});

test("both languages: every word there, no key shown, no hover repeating what is visible, no sideways scroll from 320 px", async () => {
  for (const lang of ["zh", "en"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      const missing = await h.eval(`(() => { const re = /^(ev|rc|case)[A-Z_]|^dxLocalOnly$/u;
        return [...Object.keys(T.en).filter(k => re.test(k) && !(k in T.zh)), ...Object.keys(T.zh).filter(k => re.test(k) && !(k in T.en))]; })()`);
      assert.deepEqual(missing, []);
      await h.call(id => { const runs = st.dataset.runs.filter(r => r.batchId === id); openRun(runs[0].runId); document.getElementById("case-toggle").click(); document.getElementById("drawer-close").click(); return true; }, BATCH);
      const found = [];
      for (const width of [320, 390, 768, 1024, 1440]) {
        await h.page.viewport(width, 900);
        await sleep(150);
        for (const tier of ["summary", "analysis", "case"]) {
          const r = await h.call((id, k) => {
            // relayout: what the page's resize handler does, run now rather than at its next frame (as the dossier tests do).
            evState().tier = k; openDossier(id, "export"); relayout();
            for (const d of document.querySelectorAll(".ev-file")) d.open = true;
            const keys = new Set(Object.keys(T.en).filter(x => /^(ev|rc|case)[A-Z_]/u.test(x)));
            const shownKeys = [...document.querySelectorAll("#dossier *")].filter(n => n.children.length === 0 && keys.has(n.textContent.trim())).map(n => n.textContent);
            const sq = x => (x || "").replace(/\s+/g, " ").trim().toLowerCase();
            const repeats = [...document.querySelectorAll("#dos-share [data-tip], #dos-context [data-tip]")].filter(n => sq(n.textContent).includes(sq(n.getAttribute("data-tip")))).map(n => n.getAttribute("data-tip"));
            return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, shownKeys, repeats };
          }, PILOT, tier);
          if (r.over > 0) found.push(`${lang} ${width}px ${tier}: ${r.over}px`);
          if (r.shownKeys.length) found.push(`${lang} ${tier}: keys ${r.shownKeys.join(",")}`);
          if (r.repeats.length) found.push(`${lang} ${tier}: hover repeats ${r.repeats.join(",")}`);
        }
      }
      // The drawer's button, at phone width too.
      await h.call(id => { openRun(st.dataset.runs.filter(r => r.batchId === id)[0].runId); return true; }, BATCH);
      const drawer = await h.eval("(() => { const d = document.getElementById('drawer'); return d.scrollWidth - d.clientWidth; })()");
      if (drawer > 0) found.push(`${lang} drawer: ${drawer}px`);
      assert.deepEqual(found, []);
    });
  }
});
