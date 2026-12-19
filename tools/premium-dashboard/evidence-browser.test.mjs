// The evidence packs to share and the research context in a real browser (OBS-002 B6-B on Codex's B6-A). Chrome or
// Chromium over CDP (the transport of the other Observatory browser tests), synthetic data only: the page's own sample,
// and offline replays of the repository's synthetic example run by Core, through the local helper's workbench or Core's
// CLI. The leaks put in on purpose (an e-mail address, a phone number, a private path) are made up.
//
// From file:// (no helper):
// - Chapter VII holds the packs to share, the full review pack as it was, and the research context. With no helper
//   there is no research context, so no material matches a registry: no tier is built, previewed or saved, and nothing falls
//   back to the example. Picks still work; the full review pack still holds what it held.
// - Both languages, every word there, no key shown, no sideways scroll from 320 px.
// With the helper and Core (needs `npm run build`):
// - The research context is read from GET /api/research-context with no query, checked against the bundled schema,
//   shown as text and downloaded as research-context.v0.1.json, byte for byte Codex's example. A real offline replay
//   run in the workbench matches its registry and every tier is built, previewed and saved; nothing free-written
//   (batch id, folder, labels, prompts, run ids) reaches a pack, and the analysis holds no row per record (R02).
// - Each picked conversation is confirmed after opening and reading it, for that file; changing the picks, picking
//   the same ones again, loading the files again and a changed conversation text each take confirmations away (R03).
// - A leak in a picked conversation, a field off its type and a material Core does not register each block the
//   whole pack, previewing nothing and never repeating what was found (R01, R04).
// - A helper whose Core is not built (context_missing), whose materials drift (context_blocked) or that is gone
//   takes the old download with it, and the evidence packs with it (B6-A: no fallback).
// - The export waits for the research context to be read again; a change of tier, picks, confirmations, conversation
//   text, files or helper meanwhile cancels it, and only the bytes shown, unchanged, are ever saved (R06).
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, File, setTimeout, window, Event, evBuilt, evState, exportPack, goChapter, loadFiles, openDossier, openRun, relayout, render, st, T, togglePick */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

await import("./pack.js");
const P = globalThis.PremiumReviewPack;
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const CTX_TEXT = readFileSync(join(repo, "examples/premium/research-context.v0.1.json"), "utf8");
const CTX_SHA = P.sha256(P.bytesOf(CTX_TEXT));
const sleep = ms => new Promise(done => setTimeout(done, ms));
const BATCH = "synthetic-pilot-02", PILOT = "premium/" + BATCH;
// Made-up leaks. Not real paths or people.
const LEAK = { path: "D:\\example\\private-notes\\runs", mail: "li.lei@example.com", phone: "13812345678" };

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

async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, origin = null } = {}, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [], asked = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent") {
        if (!local(m.params.request.url)) external.push(m.params.request.url);
        if (/\/api\/research-context/u.test(m.params.request.url)) asked.push(m.params.request.url);
      }
      return false;
    }, "requests", 600000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 600000).promise.catch(() => {});
    // The language is one of two fixed words, never built from a value; the picks start empty.
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-lang", ${JSON.stringify(lang)}); localStorage.removeItem("premium-dashboard-case-picks"); } catch {}` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'").catch(() => false)); i++) await sleep(100);
    await sleep(100);
    const h = {
      page, errors, asked,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      open: (id, ch) => page.call((i, c) => { openDossier(i, c); return true; }, id, ch ?? null),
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
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => (typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr));
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      tier: async k => { await h.click(`.ev-tiers [data-tier="${k}"]`); },
      // The pack on screen: where its source stands, its files, what stopped it, the picked conversations and the
      // confirmation boxes, and whether it may be saved, with the reason when not.
      shown: () => page.call(() => {
        const txt = n => (n ? n.textContent.replace(/\s+/gu, " ").trim() : null);
        const src = document.querySelector("#dos-share .ev-source");
        return {
          source: txt(src), matched: !!src && src.classList.contains("ev-ok"), reasons: [...document.querySelectorAll("#dos-share .ev-reasons li")].map(txt),
          note: txt(document.querySelector("#dos-share .ev-scan strong")),
          files: [...document.querySelectorAll("#dos-share .ev-file")].map(d => d.dataset.path),
          rows: [...document.querySelectorAll("#dos-share table.ev-hits tbody tr")].map(r => [...r.children].map(txt)),
          disabled: document.getElementById("ev-export").disabled, why: txt(document.getElementById("ev-why")) || "",
          cases: [...document.querySelectorAll("#dos-share table.ev-cases tbody tr")].map(r => ({ run: r.dataset.run, reviewed: r.querySelector("[data-reviewed]").dataset.reviewed === "true" })),
          boxes: [...document.querySelectorAll("#dos-share .ev-confirm-box")].map(b => ({ i: Number(b.dataset.case), disabled: b.disabled, checked: b.checked })),
          blockers: evBuilt && evBuilt.b.blockers, preview: evBuilt && evBuilt.b.preview, sha: evBuilt && evBuilt.b.sha256,
          shareText: txt(document.getElementById("dos-share")),
        };
      }),
      // What a button saves, caught before it is saved, and read back. Saving can wait for the context to be read again.
      catchSave: async selector => {
        await page.evaluate("globalThis.__saved = []; globalThis.__keep = globalThis.saveFile; globalThis.saveFile = (data, name, type) => { __saved.push({ data: typeof data === 'string' ? data : Array.from(data), name, type }); }; true");
        try {
          await h.click(selector);
          for (let i = 0; i < 20 && !(await page.evaluate("__saved.length > 0 || (st.rc && st.rc.state !== 'loading' && !document.querySelector('#rc-read[disabled]'))")); i++) await sleep(100);
          await sleep(300);
        } finally { await page.evaluate("globalThis.saveFile = __keep; true"); }
        const got = await page.evaluate("__saved");
        return got.length ? got[0] : null;
      },
      save: async () => {
        const got = await h.catchSave("#ev-export");
        if (!got) return null;
        return { name: got.name, type: got.type, sha: P.sha256(Uint8Array.from(got.data)), files: unzip(got.data) };
      },
      // Opens a case file in the preview (as reading it) and ticks its confirmation.
      confirm: async i => {
        const path = "cases/" + String(i).padStart(2, "0") + ".json";
        if (!(await page.call(p => document.querySelector(`#dos-share .ev-file[data-path="${p}"]`).open, path))) await h.click(`#dos-share .ev-file[data-path="${path}"] > summary`);
        await h.click(`#dos-share .ev-confirm-box[data-case="${i - 1}"]`);
      },
      fullPack: async id => {
        const got = await page.call(async b => {
          const keep = globalThis.saveFile, out = [];
          globalThis.saveFile = data => out.push(Array.from(data));
          try { await exportPack(b); } finally { globalThis.saveFile = keep; }
          return out[0];
        }, id);
        return unzip(got);
      },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
    assert.deepEqual(asked.filter(u => u.includes("?")), [], "the research context is asked for with no query");
  } finally {
    await browser.close();
  }
}

// ---------- from file:// ----------
test("from file://: no helper, so no research context and no registry match; no tier is built, previewed or saved, and nothing falls back to the example", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.open(PILOT, "export");
    assert.deepEqual(await h.eval("[...document.querySelectorAll('#dossier .dos-plate')].map(s => s.id)"), ["dos-share", "dos-export", "dos-context"]);
    assert.deepEqual(await h.eval("[...document.querySelectorAll('.ev-tiers .tab')].map(b => [b.textContent, b.getAttribute('aria-pressed')])"),
      [["Summary", "true"], ["Analysis", "false"], ["Cases", "false"]]);
    for (const tier of ["summary", "analysis", "case"]) {
      await h.tier(tier);
      const s = await h.shown();
      assert.equal(s.matched, false, tier);
      assert.match(s.source, /^The materials do not match the registry or cannot be checked, so nothing leaves: no files built, previewed or exported\. The research context comes only from the local helper; file pages and the website demo never fall back to the example\./u);
      assert.deepEqual([s.reasons, s.files, s.preview, s.blockers, s.disabled, s.why], [["No valid research context has been read."], [], false, ["registry"], true, "The materials do not match the registry: not exportable."], tier);
      assert.equal(s.note, "The materials do not match the registry: no file is built.");
      assert.equal(await h.save(), null, "a disabled export saves nothing");
    }
    // The research context: only from the helper, so neither read nor download is offered here.
    assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "Read only from the local helper; there is none here");
    assert.deepEqual(await h.eval("[!!document.getElementById('rc-read'), !!document.getElementById('rc-download'), !!document.querySelector('#dos-context .rc-file')]"), [false, false, false]);
    assert.deepEqual(h.asked, [], "the page asks no helper for it");
    // Picking still works; a picked conversation is listed, not confirmed, and still not saved.
    const first = await h.call(id => { const r = st.dataset.runs.find(x => x.batchId === id); openRun(r.runId); return r.runId; }, BATCH);
    await h.click("#case-toggle");
    assert.equal(await h.eval("document.getElementById('case-toggle').getAttribute('aria-pressed')"), "true");
    await h.click("#drawer-close");
    await h.call(() => { evState().tier = "case"; goChapter("export"); return true; });
    const s = await h.shown();
    assert.deepEqual([s.cases, s.boxes, s.disabled], [[{ run: first, reviewed: false }], [], true]);
    // The full review pack holds what it held: the batch's own files, prompts and conversations, for this computer.
    const full = await h.fullPack(BATCH);
    const rec = [...full.keys()].find(k => k.endsWith("/records/" + first + ".json"));
    assert.ok(rec, "the record's own file");
    assert.equal(JSON.parse(full.get(rec)).runId, first);
    assert.ok(full.get(rec).includes("systemPrompt"));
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
      const found = await overflow(h, PILOT, lang);
      await h.call(id => { openRun(st.dataset.runs.filter(r => r.batchId === id)[0].runId); return true; }, BATCH);
      const drawer = await h.eval("(() => { const d = document.getElementById('drawer'); return d.scrollWidth - d.clientWidth; })()");
      if (drawer > 0) found.push(`${lang} drawer: ${drawer}px`);
      assert.deepEqual(found, []);
    });
  }
});
// Every tier of a dossier's chapter VII at five widths, all files open: sideways scroll, words shown as keys, hovers
// that repeat what is on screen.
async function overflow(h, id, lang) {
  const found = [];
  for (const width of [320, 390, 768, 1024, 1440]) {
    await h.page.viewport(width, 900);
    await sleep(150);
    for (const tier of ["summary", "analysis", "case"]) {
      const r = await h.call((d, k) => {
        // relayout: what the page's resize handler does, run now rather than at its next frame (as the dossier tests do).
        evState().tier = k; openDossier(d, "export"); relayout();
        for (const x of document.querySelectorAll(".ev-file")) x.open = true;
        const keys = new Set(Object.keys(T.en).filter(x => /^(ev|rc|case)[A-Z_]/u.test(x)));
        const shownKeys = [...document.querySelectorAll("#dossier *")].filter(n => n.children.length === 0 && keys.has(n.textContent.trim())).map(n => n.textContent);
        const sq = x => (x || "").replace(/\s+/g, " ").trim().toLowerCase();
        const repeats = [...document.querySelectorAll("#dos-share [data-tip], #dos-context [data-tip]")].filter(n => sq(n.textContent).includes(sq(n.getAttribute("data-tip")))).map(n => n.getAttribute("data-tip"));
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, shownKeys, repeats };
      }, id, tier);
      if (r.over > 0) found.push(`${lang} ${width}px ${tier}: ${r.over}px`);
      if (r.shownKeys.length) found.push(`${lang} ${tier}: keys ${r.shownKeys.join(",")}`);
      if (r.repeats.length) found.push(`${lang} ${tier}: hover repeats ${r.repeats.join(",")}`);
    }
  }
  await h.page.viewport(1440, 900);
  return found;
}

// ---------- with the helper and Core ----------
const built = () => existsSync(join(repo, "dist/src/premium/research-context.js")) && existsSync(join(repo, "dist/src/cli/premium.js"));
async function startHelper(root = repo) {
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root });
  const url = await wb.listen();
  return { wb, url, origin: url.replace(/\/$/u, "") };
}
// The files of a folder, as the folder picker hands them to the page (paths start with its name).
function folderFiles(dir, as) {
  const files = [];
  const walk = (d, at) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p, at + f.name + "/"); else if (!f.name.startsWith(".")) files.push({ path: at + f.name, text: readFileSync(p, "utf8") }); } };
  walk(dir, as + "/");
  return files;
}
const loadFolder = async (h, files, name) => {
  await h.call(async (list, n) => { const fs = list.map(x => { const f = new File([x.text], x.path.split("/").pop()); f.fullPath = x.path; return f; }); await loadFiles(fs, n); return true; }, files, name);
  await h.until("!!st.dataset && st.source.kind === 'folder' && !st.reading", "the folder read");
};
// A real offline replay of the repository's synthetic example, run by Core's CLI (no model is called).
function cliRun(out) {
  const r = spawnSync(process.execPath, [join(repo, "dist/src/cli/premium.js"), "run", "--config", "examples/premium/config.json", "--cards", "examples/premium/cards",
    "--tape", "examples/premium/tape.json", "--out", out], { cwd: repo, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(readFileSync(join(out, "batches", readdirSync(join(out, "batches"))[0]), "utf8")).batchId;
}
const edited = (files, fn) => files.map(f => {
  if (!f.path.endsWith(".json")) return f;
  const v = JSON.parse(f.text), out = fn(f.path, v);
  return out === false ? f : { path: f.path, text: JSON.stringify(v, null, 2) };
});
// The workbench's form, set to a folder, a batch id and repeats, planned, confirmed and started (executions tests).
async function wbStart(h, saved, { out, batch, repeats }) {
  await h.until("!!(st.wb && st.wb.suggest && st.wb.base) && !!document.querySelector('#wb-setup-actions .btn-primary')", "the workbench's form", 200);
  await h.call((q, v) => { const n = document.querySelector(q); n.value = v; n.dispatchEvent(new Event("change", { bubbles: true })); return true; }, "#wb-f-out", out);
  await sleep(200);
  for (const [q, v] of [["#wb-v-batch", batch], ["#wb-v-repeats", String(repeats)]]) {
    await h.call((s, x) => { const n = document.querySelector(s); n.value = x; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, q, v);
    await sleep(150);
  }
  const n = await h.eval("st.wb.plans.length");
  await h.click("#wb-setup-actions .btn-primary");
  await h.until(k => st.wb.plans.length > k && !st.wb.busy && st.wb.plans[st.wb.plans.length - 1].canRun === true, "Core's plan", 200, [n]);
  saved.add(await h.eval("st.wb.saved && st.wb.saved.path"));
  await h.click("#wb-4 .wb-confirm");
  await h.click("#wb-4 .wb-start");
}
const wbEnd = h => h.until("st.wb.run && st.wb.run.state === 'exited' && !!st.wb.live.state && st.wb.live.state.phase === 'complete'", "the run's end", 800);
function cleanWorkbench(rel, saved) {
  rmSync(join(repo, rel), { recursive: true, force: true });
  const dir = join(repo, "runs/workbench/configs");
  for (const p of saved) if (p && p.startsWith("runs/workbench/configs/")) rmSync(join(repo, p), { force: true });
  if (existsSync(dir) && !readdirSync(dir).length) rmSync(dir, { recursive: true, force: true });
  if (existsSync(join(repo, "runs/workbench")) && !readdirSync(join(repo, "runs/workbench")).length) rmSync(join(repo, "runs/workbench"), { recursive: true, force: true });
}

test("with the helper and Core: the research context is checked, previewed and downloaded as Core made it; a real replay's tiers match the registry, are saved free of free text, and each case confirmed for the file read (R02, R03)", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const helper = await startHelper(), rel = "runs/evidence-browser-a-" + process.pid, saved = new Set();
  try {
    const out = rel + "/out", batch = "b6b-a-" + process.pid;
    await withPage({ url: helper.url + "#workbench", origin: helper.origin }, async h => {
      await wbStart(h, saved, { out, batch, repeats: 1 });
      await wbEnd(h);
      await loadFolder(h, folderFiles(join(repo, out), "out"), "out");
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context");
      // The research context, as Core made it: checked, shown as text, downloaded byte for byte.
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "Read and checked against the bundled schema (0.1)");
      assert.equal(await h.eval("document.querySelector('#dos-context [data-tip^=\"' + st.rc.sha256.slice(0, 8) + '\"]').getAttribute('data-tip')"), CTX_SHA);
      await h.click("#dos-context .rc-file > summary");
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-pre').textContent"), CTX_TEXT);
      const ctx = await h.catchSave("#rc-download");
      assert.deepEqual([ctx.name, ctx.type, ctx.data === CTX_TEXT], ["research-context.v0.1.json", "application/json;charset=utf-8", true]);
      // Every tier of the real replay: matched, previewed and saved; nothing free-written reaches a pack.
      const runIds = await h.call(id => st.dataset.runs.filter(r => r.batchId === id).map(r => r.runId), batch);
      assert.equal(runIds.length, 2);
      const label = await h.call(id => st.dataset.runs.find(r => r.batchId === id).tutor.label, batch);
      for (const tier of ["summary", "analysis"]) {
        await h.tier(tier);
        const s = await h.shown();
        assert.equal(s.source, "Materials match the registry · profile synthetic-tiles registered in research context 0.1 (synthetic) · batch authorization not checked (waits for Codex's contract)");
        assert.deepEqual([s.preview, s.blockers, s.disabled, s.note], [true, [], false, "Registry match, field types and privacy scan all pass"]);
        const got = await h.save();
        assert.equal(got.sha, s.sha, "the bytes saved are the bytes previewed");
        assert.equal(got.name, "evidence-" + tier + ".zip");
        const all = [...got.files.values()].join("\n");
        for (const x of [batch, out, rel, label, ...runIds, "mock-host", "systemPrompt"]) assert.ok(!all.includes(x), tier + " holds " + x);
        const m = JSON.parse(got.files.get("evidence-" + tier + "/manifest.json"));
        assert.deepEqual([m.context.sha256, m.context.profile, m.source.registryMatch, m.source.batchAuthorization, m.checks.privacy.hits], [CTX_SHA, "synthetic-tiles", true, "not-checked", 0]);
        if (tier === "analysis") {
          assert.deepEqual([...got.files.keys()].map(k => k.slice(18)), ["README.txt", "summary.json", "analysis.json", "cells.csv", "manifest.json", "SHA256SUMS.txt"]);
          assert.equal(got.files.get("evidence-analysis/cells.csv").trim().split("\r\n").length, 3, "subject × case × language, two languages");
        }
      }
      // Cases: picked in the conversation and in chapter VII, each confirmed only after its file is opened.
      await h.call(id => { openRun(id); return true; }, runIds[0]);
      await h.click("#case-toggle");
      await h.click("#drawer-close");
      await h.call(id => { togglePick(st.dataset.runs.find(r => r.runId === id).batchId, id); return true; }, runIds[1]);
      await h.open("premium/" + batch, "export");
      await h.tier("case");
      let s = await h.shown();
      assert.deepEqual([s.preview, s.blockers, s.why, s.cases.map(c => c.reviewed)], [true, ["review"], "Open, read and confirm every conversation first.", [false, false]]);
      assert.deepEqual(s.boxes.map(b => b.disabled), [true, true], "nothing to confirm before reading it");
      await h.click('#dos-share .ev-file[data-path="cases/01.json"] > summary');
      assert.deepEqual((await h.shown()).boxes.map(b => b.disabled), [false, true]);
      await h.click('#dos-share .ev-confirm-box[data-case="0"]');
      assert.equal(await h.eval("document.activeElement.dataset.case"), "0", "the focus stays on the confirmation");
      s = await h.shown();
      assert.deepEqual([s.cases.map(c => c.reviewed), s.blockers], [[true, false], ["review"]]);
      await h.confirm(2);
      s = await h.shown();
      assert.deepEqual([s.cases.map(c => c.reviewed), s.blockers, s.disabled], [[true, true], [], false]);
      const got = await h.save();
      assert.equal(got.sha, s.sha);
      const c1 = JSON.parse(got.files.get("evidence-case/cases/01.json"));
      const rec = await h.call(id => { const r = st.dataset.runs.find(x => x.runId === id); return r.attempts.at(-1).transcript.map(m => ({ role: m.role, text: m.text })); }, runIds[0]);
      assert.deepEqual(c1.transcript, rec, "role and text, all of the kept conversation");
      // The helper's receipt for the run lists these records: a copy read at a stated time, not a check made at export.
      assert.deepEqual([c1.attribution.execution, c1.attribution.basis, typeof c1.attribution.readAt], ["receipt-snapshot", "receipt", "string"]);
      assert.deepEqual(JSON.parse(got.files.get("evidence-case/manifest.json")).checks.review, { picked: 2, confirmed: 2, by: "hand", basis: "sha256-of-the-case-file-read" });
      assert.ok(![...got.files.values()].join("\n").includes(runIds[0]));
      // R03: a change of picks takes every confirmation away, and picking the same ones again does not bring it back.
      await h.click('#dos-share table.ev-cases tbody tr:nth-child(2) .ev-unpick');
      await h.call(id => { togglePick(st.dataset.runs.find(r => r.runId === id).batchId, id); render(); return true; }, runIds[1]);
      s = await h.shown();
      assert.deepEqual([s.cases.map(c => c.run), s.cases.map(c => c.reviewed), s.blockers, s.disabled], [runIds, [false, false], ["review"], true]);
      assert.equal(await h.save(), null);
      // Confirmed again; the files loaded again: gone again.
      await h.confirm(1); await h.confirm(2);
      assert.deepEqual((await h.shown()).blockers, []);
      await loadFolder(h, folderFiles(join(repo, out), "out"), "out");
      await h.open("premium/" + batch, "export");
      s = await h.shown();
      assert.deepEqual([s.cases.map(c => c.reviewed), s.blockers], [[false, false], ["review"]]);
      // Confirmed again; one conversation's text changes in the page: that one's confirmation is for other bytes.
      await h.confirm(1); await h.confirm(2);
      await h.call(id => { const r = st.dataset.runs.find(x => x.runId === id); r.attempts.at(-1).transcript.find(m => m.role === "tutor").text += " (edited)"; render(); return true; }, runIds[1]);
      s = await h.shown();
      assert.deepEqual([s.cases.map(c => c.reviewed), s.blockers], [[true, false], ["review"]]);
      // Nothing scrolls sideways, in either language, with a matched pack's preview and cases open.
      const found = await overflow(h, "premium/" + batch, "en");
      await h.eval("document.getElementById('lang-toggle').click(); true");
      await sleep(150);
      found.push(...await overflow(h, "premium/" + batch, "zh"));
      assert.deepEqual(found, []);
      // The helper goes away: the download and the packs go with it; nothing falls back.
      await helper.wb.close();
      await h.eval("document.getElementById('lang-toggle').click(); true");
      await h.open("premium/" + batch, "export");
      assert.equal(await h.catchSave("#rc-download"), null, "nothing downloaded");
      await h.until("st.rc.state === 'failed'", "the context gone");
      assert.equal(await h.eval("st.rc.error"), "helper_unreachable");
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "No research context: the local helper cannot be reached");
      assert.deepEqual(await h.eval("[document.getElementById('rc-download').disabled, !!document.querySelector('#dos-context .rc-file')]"), [true, false]);
      for (const tier of ["summary", "case"]) {
        await h.tier(tier);
        s = await h.shown();
        assert.deepEqual([s.matched, s.reasons, s.files, s.disabled], [false, ["No valid research context has been read."], [], true], tier);
      }
    });
  } finally {
    await helper.wb.close();
    cleanWorkbench(rel, saved);
  }
});

test("with the helper and Core (R01, R04): a leak in a picked conversation, a field off its type and a material Core does not register each block the whole pack; nothing is previewed or repeated", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const dir = mkdtempSync(join(tmpdir(), "evidence-browser-b-")), helper = await startHelper();
  try {
    const batch = cliRun(join(dir, "runs")), files = folderFiles(join(dir, "runs"), "runs");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      // A leak in one conversation's text: the case pack that picks it is blocked whole, the summary is not.
      await loadFolder(h, edited(files, (p, v) => {
        if (!p.includes("/records/") || v.card.lang !== "en") return false;
        const m = v.attempts.at(-1).transcript.find(x => x.role === "student" && !x.fixed);
        m.text = "write to " + LEAK.mail + " or call " + LEAK.phone;
        v.transcript = v.attempts.at(-1).transcript;
      }), "leak");
      const leaky = await h.call(id => st.dataset.runs.find(r => r.batchId === id && r.card.lang === "en").runId, batch);
      await h.call((b, id) => { togglePick(b, id); return true; }, batch, leaky);
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context");
      await h.tier("case");
      let s = await h.shown();
      assert.equal(s.matched, true);
      assert.deepEqual([s.preview, s.blockers, s.files, s.boxes, s.disabled, s.why], [false, ["privacy"], [], [], true, "Privacy hits: not exportable."]);
      assert.equal(s.note, "The privacy scan found hits: no preview or export of any file, and nothing it found is shown.");
      assert.deepEqual(s.rows.map(r => [r[0], r[2], r[3]]), [["cases/01.json", "Personal data", "email"], ["cases/01.json", "Personal data", "phone-cn"]]);
      assert.match(s.rows[0][1], /^\/transcript\/\d+\/text$/u);
      for (const x of [LEAK.mail, LEAK.phone, "li.lei", "example.com", "138123"]) assert.ok(!(await h.eval("document.body.textContent")).includes(x), "the page shows " + x);
      assert.equal(await h.save(), null);
      await h.tier("summary");
      s = await h.shown();
      assert.deepEqual([s.blockers, s.disabled], [[], false], "the summary holds no conversation");
      const sum = await h.save();
      assert.ok(![...sum.files.values()].join("\n").includes(LEAK.mail));
      // A field off its type: the batch file's status written as free text, a private path in it.
      await loadFolder(h, edited(files, (p, v) => { if (!p.includes("/batches/")) return false; v.status = "stopped at " + LEAK.path; }), "typed");
      await h.open("premium/" + batch, "export");
      s = await h.shown();
      assert.deepEqual([s.matched, s.preview, s.blockers, s.files, s.disabled], [true, false, ["type"], [], true]);
      assert.equal(s.note, "A field does not match its type or the registry: no preview or export of any file.");
      assert.deepEqual(s.rows, [["summary.json", "/dossier/status", "wrong type", "type"]]);
      assert.ok(!s.shareText.includes("private-notes"), "the diagnosis does not repeat the value");
      // A material Core does not register: the case edited after registration (its fingerprint changes).
      await loadFolder(h, edited(files, (p, v) => {
        if (p.includes("/batches/")) v.cards[0].contentHash = "sha256:" + "e".repeat(64);
        else if (p.includes("/records/")) v.card.contentHash = "sha256:" + "e".repeat(64);
        else return false;
      }), "unregistered");
      await h.open("premium/" + batch, "export");
      s = await h.shown();
      assert.deepEqual([s.matched, s.preview, s.blockers, s.files, s.disabled], [false, false, ["registry"], [], true]);
      assert.deepEqual(s.reasons, ["A batch case is not registered (id, version or content fingerprint differs).", "A record's case is not registered."]);
      // Nothing in it to find, so the scan alone would pass it: a clean scan is not permission.
      assert.deepEqual(await h.call(b => { const E = globalThis.ObservatoryEvidence; return E.scanFiles([{ path: "x.json", json: st.dataset.runs.filter(r => r.batchId === b).map(r => r.attempts.at(-1).transcript.map(m => m.text)) }]).length; }, batch), 0);
    });
  } finally {
    await helper.wb.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// Holds the research context's answer while the export waits for it, makes a change meanwhile, then lets the answer
// through: what was saved, the bytes the plate showed when the button was pressed, and why the export stopped.
const HOLD = "globalThis.__realFetch = globalThis.__realFetch || globalThis.fetch; globalThis.__held = []; globalThis.fetch = (u, o) => (globalThis.__hold && String(u).includes('/api/research-context') ? new Promise(done => __held.push(() => done(__realFetch(u, o)))) : __realFetch(u, o)); true";
async function race(h, change) {
  await h.eval("globalThis.__hold = true; globalThis.__held = []; globalThis.__saved = []; globalThis.__keep = globalThis.saveFile; globalThis.saveFile = (data, name, type) => { __saved.push({ data: Array.from(data), name, type }); }; true");
  const before = await h.eval("evBuilt && evBuilt.b.ready ? evBuilt.b.sha256 : null");
  assert.ok(before, "a pack ready to save");
  try {
    await h.click("#ev-export");
    await h.until("__held.length === 1", "the export to wait for the research context");
    const waiting = await h.eval("evSaving === true && document.getElementById('ev-export').disabled === true");
    await change();
    await h.eval("globalThis.__hold = false; __held.splice(0).forEach(go => go()); true");
    await h.until("evSaving === false", "the export to end");
    await sleep(150);
    const saved = await h.eval("__saved");
    return {
      waiting, before, n: saved.length, sha: saved.length ? P.sha256(Uint8Array.from(saved[0].data)) : null,
      why: await h.eval("evState().cancelled"), note: await h.eval("(document.querySelector('#dos-share .ev-cancelled') || {}).textContent || null"),
    };
  } finally { await h.eval("globalThis.__hold = false; (globalThis.__held || []).splice(0).forEach(go => go()); globalThis.saveFile = __keep; true"); }
}

test("with the helper and Core (R06): whatever changes while the export waits for the research context cancels it; only the bytes shown, unchanged, are ever saved", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const dir = mkdtempSync(join(tmpdir(), "evidence-browser-r-")), helper = await startHelper();
  try {
    const batch = cliRun(join(dir, "runs")), files = folderFiles(join(dir, "runs"), "runs");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await loadFolder(h, files, "runs");
      const runs = await h.call(b => st.dataset.runs.filter(r => r.batchId === b).map(r => r.runId).sort(), batch);
      await h.call((b, ids) => { for (const id of ids) togglePick(b, id); return true; }, batch, runs);
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context");
      await h.eval(HOLD);
      // Nothing changes: the bytes shown are the bytes saved, after the wait (the control).
      let r = await race(h, async () => {});
      assert.deepEqual([r.waiting, r.n, r.sha, r.why, r.note], [true, 1, r.before, null, null]);
      // The tier changes while it waits.
      r = await race(h, () => h.tier("analysis"));
      assert.deepEqual([r.waiting, r.n, r.why], [true, 0, "view"]);
      assert.equal(r.note, "Export cancelled: the batch, chapter or tier changed while it waited. Look at the new preview, then export again.");
      // The case pack, both conversations read and confirmed; saved when nothing changes.
      await h.tier("case");
      await h.confirm(1);
      await h.confirm(2);
      r = await race(h, async () => {});
      assert.deepEqual([r.n, r.sha, r.why], [1, r.before, null]);
      // The picks change while it waits.
      r = await race(h, () => h.call((b, id) => { togglePick(b, id); render(); return true; }, batch, runs[1]));
      assert.deepEqual([r.n, r.why], [0, "gen"]);
      assert.equal(r.note, "Export cancelled: the picks or the materials changed while it waited, which voids the confirmations. Look at the new preview, then export again.");
      await h.call((b, id) => { togglePick(b, id); render(); return true; }, batch, runs[1]);
      let s = await h.shown();
      assert.deepEqual(s.cases.map(c => c.reviewed), [false, false], "picking the same ones again restores no confirmation");
      await h.confirm(1);
      await h.confirm(2);
      // The same picks again, unpicked and picked while it waits: still a change.
      r = await race(h, () => h.call((b, id) => { togglePick(b, id); togglePick(b, id); render(); return true; }, batch, runs[0]));
      assert.deepEqual([r.n, r.why], [0, "gen"]);
      s = await h.shown();
      assert.deepEqual(s.cases.map(c => c.reviewed), [false, false]);
      await h.confirm(1);
      await h.confirm(2);
      // A confirmation taken back while it waits.
      r = await race(h, () => h.click('#dos-share .ev-confirm-box[data-case="0"]'));
      assert.deepEqual([r.n, r.why], [0, "confirm"]);
      assert.equal(r.note, "Export cancelled: a confirmation was given or taken back while it waited. Look at the new preview, then export again.");
      // Taken back and given again while it waits: the same bytes and picks, a new confirmation, still cancelled.
      await h.confirm(1);
      r = await race(h, async () => { await h.click('#dos-share .ev-confirm-box[data-case="0"]'); await h.click('#dos-share .ev-confirm-box[data-case="0"]'); });
      assert.deepEqual([r.n, r.why], [0, "confirm"]);
      // A conversation's text changed in the page's data while it waits, with no reload: the pack built again at the same
      // export time is not the one shown.
      r = await race(h, () => h.call(id => { const m = st.dataset.runs.find(x => x.runId === id).attempts.at(-1).transcript.find(x => x.role === "tutor"); m.text += " (changed)"; return true; }, runs[0]));
      assert.deepEqual([r.n, r.why], [0, "content"]);
      assert.equal(r.note, "Export cancelled: the pack's content changed while it waited. Look at the new preview, then export again.");
      // The helper lost while it waits: the context goes, nothing is saved.
      await loadFolder(h, files, "runs");
      await h.open("premium/" + batch, "export");
      await h.tier("summary");
      r = await race(h, () => h.eval("rcRevoke('helper_unreachable'); true"));
      assert.equal(r.n, 0);
      assert.equal(await h.eval("st.rc.state + ':' + st.rc.error"), "failed:helper_unreachable");
      await h.click("#rc-read");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context read again");
      // The files loaded again while it waits, the same files: still a change.
      r = await race(h, () => loadFolder(h, files, "runs"));
      assert.deepEqual([r.n, r.why], [0, "data"]);
    });
  } finally {
    await helper.wb.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with a helper whose Core is not built, then built, then drifting: context_missing and context_blocked take the old download and the packs with them; nothing falls back", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const root = mkdtempSync(join(tmpdir(), "evidence-browser-c-")), dir = mkdtempSync(join(tmpdir(), "evidence-browser-c-runs-"));
  const helper = await startHelper(root);
  try {
    const batch = cliRun(join(dir, "runs")), files = folderFiles(join(dir, "runs"), "runs");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await loadFolder(h, files, "runs");
      await h.open("premium/" + batch, "export");
      // No Core build under the helper's root: context_missing, and no registry to match.
      await h.until("st.rc && st.rc.state === 'failed'", "the helper's answer");
      assert.equal(await h.eval("st.rc.error"), "context_missing");
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "No research context: Core is not built (context_missing)");
      assert.equal(await h.eval("document.getElementById('rc-download').disabled"), true);
      let s = await h.shown();
      assert.deepEqual([s.matched, s.reasons, s.disabled], [false, ["No valid research context has been read."], true]);
      // Core built (its module linked in) and its reviewed materials in place: read again, it is Core's own.
      const module = join(root, "dist/src/premium/research-context.js");
      mkdirSync(dirname(module), { recursive: true });
      writeFileSync(module, "export { researchContext } from " + JSON.stringify(pathToFileURL(join(repo, "dist/src/premium/research-context.js")).href) + ";\n");
      mkdirSync(join(root, "docs"), { recursive: true });
      cpSync(join(repo, "examples/premium"), join(root, "examples/premium"), { recursive: true });
      cpSync(join(repo, "docs/evaluation-spec.v0.1.schema.json"), join(root, "docs/evaluation-spec.v0.1.schema.json"));
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      assert.equal((await h.catchSave("#rc-download")).data, CTX_TEXT);
      s = await h.shown();
      assert.deepEqual([s.matched, s.blockers, s.disabled], [true, [], false]);
      // A reviewed material drifts: the download asks again, gets context_blocked and saves nothing; the packs go too.
      const spec = join(root, "examples/premium/evaluation-spec.v0.1.json");
      appendFileSync(spec, " ");
      assert.equal(await h.catchSave("#rc-download"), null, "nothing downloaded");
      await h.until("st.rc.state === 'failed'", "the context revoked");
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "No research context: materials missing, drifted or blocked for privacy (context_blocked)");
      assert.deepEqual(await h.eval("[document.getElementById('rc-download').disabled, !!document.querySelector('#dos-context .rc-file')]"), [true, false]);
      s = await h.shown();
      assert.deepEqual([s.matched, s.files, s.disabled], [false, [], true]);
      // Put back, read again: a pack is ready; the material drifts again, and the pack's own export asks first and
      // saves nothing.
      cpSync(join(repo, "examples/premium/evaluation-spec.v0.1.json"), spec);
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      assert.equal((await h.shown()).disabled, false);
      appendFileSync(spec, " ");
      assert.equal(await h.save(), null, "the pack is not saved under a context that is gone");
      assert.equal(await h.eval("st.rc.error"), "context_blocked");
      assert.deepEqual([(await h.shown()).matched, (await h.shown()).disabled], [false, true]);
      // Core gone again: context_missing.
      rmSync(join(root, "dist"), { recursive: true, force: true });
      await h.click("#rc-read");
      await h.until("st.rc.state === 'failed' && st.rc.error === 'context_missing'", "context_missing again");
      assert.ok(h.asked.length >= 6, "each read asked the helper");
    });
  } finally {
    await helper.wb.close();
    rmSync(root, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});
