// The evidence packs to share, the research context and the batch authorization in a real browser (OBS-002 B6-B on
// Codex's B6-A and B6-R05). Chrome or Chromium over CDP (the transport of the other Observatory browser tests),
// synthetic data only: the page's own sample, and offline replays of the repository's synthetic example run by Core,
// through the local helper's workbench or Core's CLI. The leaks put in on purpose (an e-mail address, a phone number,
// a private path) are made up.
//
// From file:// (no helper):
// - Chapter VII holds the packs to share, the full review pack as it was, and the research context. With no helper
//   the source is not verified: no tier is built, previewed or saved, no authorization is asked for, and nothing
//   falls back to the example. Picks still work; the full review pack still holds what it held.
// - Both languages, every word there, no key shown, no sideways scroll from 320 px.
// With the helper and Core (needs `npm run build`):
// - The research context is read from GET /api/research-context with no query, checked against the bundled schema,
//   shown as text and downloaded as research-context.v0.1.json, byte for byte Codex's example. A real offline replay
//   run in the workbench is authorized by Core (POST /api/evidence-authorization with only the output folder the
//   person picks, the batch id and the snapshot's fingerprint) before each generation and again before each download;
//   every tier is built from that snapshot, previewed and saved; nothing free-written reaches a pack (R02, B6-R05).
// - Each picked conversation is confirmed after opening and reading it, for that file; changing the picks, picking
//   the same ones again and loading the files again each take confirmations away (R03).
// - No output folder, a bad one or one Core cannot find; a forged record; a record copied in two folders; materials
//   Core does not register (never asked); a record changed on disk after the authorization (the download asks again
//   and is refused); answers off the contract (extra key, number version, another fingerprint, a lower tier, a denial
//   with values, errors, not JSON) and an answer that never comes: each leaves nothing built, previewed or saved.
// - A helper whose Core is not built (context_missing), whose authorization is not built (evidence_missing), whose
//   materials drift (context_blocked) or that is gone takes the old download and the packs with it (no fallback).
// - The export waits for the research context and then the authorization to be read again; a change of tier, picks,
//   confirmations, output folder, conversation text, files or helper during either cancels it, an answer to an older
//   request never stands for a newer one, and only the bytes shown, unchanged, are ever saved (R06, extended).
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, File, setTimeout, window, Event, evAuth, evBuilt, evRecheck, evSaving, evSnapshot, evState, exportPack, goChapter, loadFiles, openDossier, openRun, relayout, render, st, T, togglePick */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
    const external = [], errors = [], asked = [], authAsked = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent") {
        if (!local(m.params.request.url)) external.push(m.params.request.url);
        if (/\/api\/research-context/u.test(m.params.request.url)) asked.push(m.params.request.url);
        if (/\/api\/evidence-authorization/u.test(m.params.request.url)) authAsked.push({ url: m.params.request.url, method: m.params.request.method, body: m.params.request.postData ?? null });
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
      page, errors, asked, authAsked,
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
        await page.drawn();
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
      // The output folder, typed as a person would (the field's change event).
      out: async v => {
        await page.call(x => { const n = document.getElementById("ev-out"); n.value = x; n.dispatchEvent(new Event("change", { bubbles: true })); return true; }, v);
        await sleep(100);
      },
      // The local Core's answer for the generation on screen, once it is in (or the reason none was asked for).
      settled: async label => {
        await h.until("!document.querySelector('#dos-share .ev-auth[data-state=\"checking\"]') && (!st.ev || !st.ev.auth || !st.ev.auth.want)", label || "the authorization's answer", 120);
        await sleep(100);
        return h.shown();
      },
      // The pack on screen: where its source stands, its files, what stopped it, the picked conversations and the
      // confirmation boxes, and whether it may be saved, with the reason when not.
      shown: () => page.call(() => {
        const txt = n => (n ? n.textContent.replace(/\s+/gu, " ").trim() : null);
        const src = document.querySelector("#dos-share .ev-source"), auth = document.querySelector("#dos-share .ev-auth");
        return {
          source: txt(src), matched: !!src && src.classList.contains("ev-ok"), reasons: [...document.querySelectorAll("#dos-share .ev-reasons li")].map(txt),
          registry: !!document.querySelector("#dos-share .ev-reg"), auth: auth ? auth.dataset.state : null, code: auth ? auth.dataset.code || null : null, authText: txt(auth),
          out: (document.getElementById("ev-out") || {}).value ?? null, outHint: txt(document.getElementById("ev-out-hint")),
          planned: [...document.querySelectorAll("#dos-share .ev-out-planned button")].map(txt),
          note: txt(document.querySelector("#dos-share .ev-scan strong")),
          files: [...document.querySelectorAll("#dos-share .ev-file")].map(d => d.dataset.path),
          rows: [...document.querySelectorAll("#dos-share table.ev-hits tbody tr")].map(r => [...r.children].map(txt)),
          disabled: document.getElementById("ev-export").disabled, why: txt(document.getElementById("ev-why")) || "",
          cases: [...document.querySelectorAll("#dos-share table.ev-cases tbody tr")].map(r => ({ run: r.dataset.run, reviewed: r.querySelector("[data-reviewed]").dataset.reviewed === "true" })),
          boxes: [...document.querySelectorAll("#dos-share .ev-confirm-box")].map(b => ({ i: Number(b.dataset.case), disabled: b.disabled, checked: b.checked })),
          blockers: evBuilt ? evBuilt.b.blockers : null, preview: evBuilt ? evBuilt.b.preview : false, sha: evBuilt ? evBuilt.b.sha256 : null,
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
    // The authorization is asked for by POST with no query, and with only the output folder, the batch id and the
    // snapshot's fingerprint (B6-R05): no tier, text, path or answer of the page goes with it.
    for (const r of authAsked) {
      assert.deepEqual([r.method, r.url.includes("?")], ["POST", false]);
      const body = JSON.parse(r.body);
      assert.deepEqual(Object.keys(body), ["out", "batchId", "sourceSha256"]);
      assert.match(body.out, /^runs\//u);
      assert.match(body.sourceSha256, /^sha256:[0-9a-f]{64}$/u);
    }
  } finally {
    await browser.close();
  }
}

// ---------- from file:// ----------
test("from file://: no helper, so the source is not verified; no tier is built, previewed or saved, no authorization is asked for, and nothing falls back to the example", async () => {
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
      assert.equal(s.source, "Source not verified: nothing is built, previewed or exported. There is no local helper here, so neither the research context nor the batch can be checked; file pages and the website demo never fall back to the example.");
      assert.deepEqual([s.registry, s.auth, s.files, s.preview, s.blockers, s.disabled], [false, null, [], false, null, true], tier);
      // The reason is said once, beside the button it closes: that line is what describes the button.
      assert.equal(s.why, s.source, tier);
      assert.equal(s.note, null, tier);
      assert.equal(s.shareText.split("Source not verified").length, 2, tier);
      assert.equal(await h.save(), null, "a disabled export saves nothing");
    }
    // The research context: only from the helper, so neither read nor download is offered here.
    assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "Read only from the local helper; there is none here");
    assert.deepEqual(await h.eval("[!!document.getElementById('rc-read'), !!document.getElementById('rc-download'), !!document.querySelector('#dos-context .rc-file')]"), [false, false, false]);
    assert.deepEqual([h.asked, h.authAsked], [[], []], "the page asks no helper for either");
    // Picking still works; a picked conversation is listed, not confirmed, and still not saved.
    const first = await h.call(id => { const r = st.dataset.runs.find(x => x.batchId === id); openRun(r.runId); return r.runId; }, BATCH);
    await h.click("#case-toggle");
    assert.equal(await h.eval("document.getElementById('case-toggle').getAttribute('aria-pressed')"), "true");
    await h.click("#drawer-close");
    await h.call(() => { evState().tier = "case"; goChapter("export"); return true; });
    const s = await h.shown();
    // Nothing is read from the conversations before an authorization: only how many are picked.
    assert.deepEqual([s.cases, s.boxes, s.disabled], [[], [], true]);
    assert.equal(await h.eval("document.querySelector('#dos-share .ev-cases-block h3').textContent"), "Picked conversations 1");
    assert.ok(first);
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
// that repeat what is on screen. Each tier waits for its authorization (with a helper) before it is measured.
async function overflow(h, id, lang) {
  const found = [];
  for (const tier of ["summary", "analysis", "case"]) {
    await h.call((d, k) => { evState().tier = k; openDossier(d, "export"); return true; }, id, tier);
    await h.settled(tier + " settled");
    for (const width of [320, 390, 768, 1024, 1440]) {
      await h.page.viewport(width, 900);
      await sleep(150);
      const r = await h.call(d => {
        // relayout: what the page's resize handler does, run now rather than at its next frame (as the dossier tests do).
        openDossier(d, "export"); relayout();
        for (const x of document.querySelectorAll(".ev-file")) x.open = true;
        const keys = new Set(Object.keys(T.en).filter(x => /^(ev|rc|case)[A-Z_]/u.test(x)));
        const shownKeys = [...document.querySelectorAll("#dossier *")].filter(n => n.children.length === 0 && keys.has(n.textContent.trim())).map(n => n.textContent);
        const sq = x => (x || "").replace(/\s+/g, " ").trim().toLowerCase();
        const repeats = [...document.querySelectorAll("#dos-share [data-tip], #dos-context [data-tip]")].filter(n => sq(n.textContent).includes(sq(n.getAttribute("data-tip")))).map(n => n.getAttribute("data-tip"));
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, shownKeys, repeats };
      }, id);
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

test("with the helper and Core: the research context is checked and downloaded as Core made it; a real replay is authorized by Core for the folder the person picks, before each generation and each download, and every tier is built from that snapshot, saved free of free text, each case confirmed for the file read (R02, R03, B6-R05)", { timeout: 300000 }, async t => {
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
      // The opened folder is called "out": nothing is guessed from it. The workbench planned this batch in one folder,
      // offered for the person to pick; until then the source is not verified and nothing is asked.
      let s = await h.shown();
      assert.deepEqual([s.out, s.planned, s.blockers, s.disabled, h.authAsked.length], ["", [out], null, true, 0]);
      assert.equal(s.source, "Source not verified: nothing is built, previewed or exported. Name the output folder first: the local Core checks only in the folder you name.");
      await h.click("#dos-share .ev-out-planned button");
      s = await h.settled();
      assert.deepEqual([s.out, s.auth, s.blockers, s.disabled], [out, "authorized", [], false]);
      assert.equal(s.source, "Materials match the registry · profile synthetic-tiles registered in research context 0.1 (synthetic)The local Core checked the whole batch and every record and authorized up to “Cases”");
      assert.equal(h.authAsked.length, 1, "asked once for this generation");
      const body = JSON.parse(h.authAsked[0].body), snap = await h.call(b => { const x = evSnapshot(b); return x.ok ? x.sha : null; }, batch);
      assert.deepEqual(body, { out, batchId: batch, sourceSha256: snap });
      // The fingerprint is the contract's, of the files as Core published them (batch file and records in runId order).
      const onDisk = JSON.parse(readFileSync(join(repo, out, "batches", batch + ".json"), "utf8"));
      const recs = readdirSync(join(repo, out, "records")).map(f => JSON.parse(readFileSync(join(repo, out, "records", f), "utf8"))).sort((a, b) => (a.runId < b.runId ? -1 : 1));
      assert.equal(snap, "sha256:" + createHash("sha256").update(JSON.stringify([onDisk, recs])).digest("hex"));
      // Every tier of the real replay: authorized, previewed and saved; each download asks Core again first.
      const runIds = recs.map(r => r.runId);
      assert.equal(runIds.length, 2);
      const label = recs[0].tutor.label;
      for (const tier of ["summary", "analysis"]) {
        await h.tier(tier);
        s = await h.settled();
        assert.deepEqual([s.auth, s.preview, s.blockers, s.disabled, s.note], ["authorized", true, [], false, "Registry match, batch authorization, field types and privacy scan all pass"]);
        const before = h.authAsked.length;
        const got = await h.save();
        assert.equal(h.authAsked.length, before + 1, tier + ": asked again right before the download");
        assert.equal(got.sha, s.sha, "the bytes saved are the bytes previewed");
        assert.equal(got.name, "evidence-" + tier + ".zip");
        const all = [...got.files.values()].join("\n");
        for (const x of [batch, out, rel, label, ...runIds, "mock-host", "systemPrompt", snap.slice(7), "evidence-authorization", "sourceSha256", onDisk.createdAt]) assert.ok(!all.includes(x), tier + " holds " + x);
        const m = JSON.parse(got.files.get("evidence-" + tier + "/manifest.json"));
        assert.deepEqual([m.schemaVersion, m.context.sha256, m.context.profile, m.source.registryMatch, m.source.batchAuthorization, m.source.ledger, m.source.authorizationIncluded, m.checks.privacy.hits],
          [3, CTX_SHA, "synthetic-tiles", true, "authorized-by-local-core", "checked-by-local-core", false, 0]);
        const sum = JSON.parse(got.files.get("evidence-" + tier + "/summary.json"));
        assert.deepEqual([sum.denominator.records, sum.denominator.planned, sum.checks], [2, onDisk.planned, { machine: "not-included", review: "not-included" }], "figures from the snapshot");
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
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview, s.blockers, s.why, s.cases.map(c => c.reviewed)], ["authorized", true, ["review"], "Open, read and confirm every conversation first.", [false, false]]);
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
      const rec = recs.find(r => r.runId === runIds[0]).attempts.at(-1).transcript.map(m => ({ role: m.role, text: m.text }));
      assert.deepEqual(c1.transcript, rec, "role and text of the last attempt, as Core published it");
      // The batch a case belongs to is Core's check of the ledger; the execution is not included.
      assert.deepEqual(c1.attribution, { batch: "checked-by-local-core", execution: "not-included" });
      assert.deepEqual(JSON.parse(got.files.get("evidence-case/manifest.json")).checks.review, { picked: 2, confirmed: 2, by: "hand", basis: "sha256-of-the-case-file-read" });
      assert.ok(![...got.files.values()].join("\n").includes(runIds[0]));
      // R03: a change of picks takes every confirmation away, and picking the same ones again does not bring it back.
      await h.click('#dos-share table.ev-cases tbody tr:nth-child(2) .ev-unpick');
      await h.call(id => { togglePick(st.dataset.runs.find(r => r.runId === id).batchId, id); render(); return true; }, runIds[1]);
      s = await h.settled();
      assert.deepEqual([s.cases.map(c => c.run), s.cases.map(c => c.reviewed), s.blockers, s.disabled], [runIds, [false, false], ["review"], true]);
      assert.equal(await h.save(), null);
      // Confirmed again; the files loaded again: gone again, and Core asked again for the new data.
      await h.confirm(1); await h.confirm(2);
      assert.deepEqual((await h.shown()).blockers, []);
      const asked = h.authAsked.length;
      await loadFolder(h, folderFiles(join(repo, out), "out"), "out");
      await h.open("premium/" + batch, "export");
      s = await h.settled();
      assert.deepEqual([s.auth, s.cases.map(c => c.reviewed), s.blockers], ["authorized", [false, false], ["review"]]);
      assert.ok(h.authAsked.length > asked);
      // Nothing scrolls sideways, in either language, with an authorized pack's preview and cases open.
      const found = await overflow(h, "premium/" + batch, "en");
      await h.eval("document.getElementById('lang-toggle').click(); true");
      await sleep(150);
      found.push(...await overflow(h, "premium/" + batch, "zh"));
      assert.deepEqual(found, []);
      await h.eval("document.getElementById('lang-toggle').click(); true");
      // One conversation's text changes in the page: the snapshot is no longer the ledger's, and Core refuses it.
      await h.confirm(1); await h.confirm(2);
      await h.call(id => { const r = st.dataset.runs.find(x => x.runId === id); r.attempts.at(-1).transcript.find(m => m.role === "tutor").text += " (edited)"; render(); return true; }, runIds[1]);
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.preview, s.files, s.cases, s.disabled], ["denied", "source_mismatch", false, [], [], true]);
      assert.equal(s.authText, "Source not verified: the local Core did not authorize it, the page's snapshot differs from the ledger (source_mismatch). Nothing is built, previewed or exported. Check again");
      assert.ok(!s.shareText.includes("(edited)"), "nothing of the text is shown");
      // The helper goes away: the download and the packs go with it; nothing falls back.
      await helper.wb.close();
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

// A checkout of its own for the helper: the reviewed synthetic materials copied in, and Core's modules (research
// context, authorization) linked from this repository's build, each only when asked for. Its runs/ holds the CLI's
// replays, so Core can authorize them there and nothing is written into this repository.
function tempCheckout(tag, { context = true, authorization = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "evidence-browser-" + tag + "-"));
  cpSync(join(repo, "examples/premium"), join(root, "examples/premium"), { recursive: true });
  mkdirSync(join(root, "docs"), { recursive: true });
  cpSync(join(repo, "docs/evaluation-spec.v0.1.schema.json"), join(root, "docs/evaluation-spec.v0.1.schema.json"));
  if (context) linkCore(root, "research-context.js");
  if (authorization) linkCore(root, "evidence-authorization.js");
  return root;
}
// Checks again by hand: the page's own button when it shows one, else what it does.
const recheck = async h => ((await h.eval("!!document.querySelector('#dos-share .ev-recheck')")) ? h.click("#dos-share .ev-recheck") : h.call(() => { evRecheck(); return true; }));
function linkCore(root, name) {
  const module = join(root, "dist/src/premium", name);
  mkdirSync(dirname(module), { recursive: true });
  writeFileSync(module, "export * from " + JSON.stringify(pathToFileURL(join(repo, "dist/src/premium", name)).href) + ";\n");
}

test("with the helper and Core (B6-R05, R01, R04): no folder, a bad or unknown one, a forged record, two copies, unregistered materials, a record changed on disk after the authorization, answers off the contract and an answer that never comes: nothing is built, previewed or saved", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const root = tempCheckout("b"), helper = await startHelper(root);
  try {
    const out = "runs/quick", batch = cliRun(join(root, out)), files = folderFiles(join(root, out), "quick");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await loadFolder(h, files, "quick");
      const runs = await h.call(b => st.dataset.runs.filter(r => r.batchId === b).map(r => r.runId).sort(), batch);
      await h.call((b, ids) => { for (const id of ids) togglePick(b, id); return true; }, batch, runs);
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context");
      // No folder named, then one that is not a safe path under runs/: not verified, and nothing is asked.
      let s = await h.shown();
      assert.deepEqual([s.blockers, s.disabled, s.planned, h.authAsked.length], [null, true, [], 0], "a CLI run: no workbench plan to offer");
      await h.out("runs/../" + out);
      s = await h.shown();
      assert.equal(s.source, "Source not verified: nothing is built, previewed or exported. The output folder is not a safe path under runs/.");
      assert.equal(s.outHint, "Not a safe path under runs/: each folder only letters, digits, dot, underscore and dash, not ending in a dot.");
      await h.out("D:\\example\\runs\\quick");
      assert.equal((await h.shown()).outHint, "Not a safe path under runs/: each folder only letters, digits, dot, underscore and dash, not ending in a dot.");
      assert.equal(h.authAsked.length, 0);
      // A folder Core does not find: refused (ledger_unverified), nothing built.
      await h.out("runs/elsewhere");
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.preview, s.files, s.disabled], ["denied", "ledger_unverified", false, [], true]);
      // The right one: authorized; the case pack is read and confirmed.
      await h.out(out);
      await h.tier("case");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers], ["authorized", ["review"]]);
      await h.confirm(1); await h.confirm(2);
      assert.deepEqual((await h.shown()).blockers, []);
      // A stale authorization: one record changed on disk after it was granted. The download asks again and is refused
      // (record_unverified); nothing is saved, and the confirmations and the authorization go.
      const recFile = join(root, out, "records", runs[0] + ".json"), original = readFileSync(recFile, "utf8");
      const forged = JSON.parse(original);
      forged.attempts.at(-1).transcript.find(m => m.role === "student").text += " (forged)";
      writeFileSync(recFile, JSON.stringify(forged) + "\n");
      assert.equal(await h.save(), null, "nothing saved");
      s = await h.shown();
      assert.deepEqual([s.auth, s.code, s.preview, s.cases, s.disabled], ["denied", "record_unverified", false, [], true]);
      assert.equal(await h.eval("evState().cancelled"), "denied");
      assert.equal(await h.eval("document.querySelector('#dos-share .ev-cancelled').textContent"), "Export cancelled: the local Core did not authorize it right before the download, and the confirmations are void. Look at the new preview, then export again.");
      // Put back and checked again by hand: authorized, but nothing confirmed before counts.
      writeFileSync(recFile, original);
      await h.click("#dos-share .ev-recheck");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers, s.cases.map(c => c.reviewed)], ["authorized", ["review"], [false, false]]);
      assert.equal(await h.eval("!!document.querySelector('#dos-share .ev-cancelled')"), false, "the note of the cancelled export goes once checked again");
      // A forged record in the page: legal materials, text Core never wrote. The registry matches; Core refuses it.
      await loadFolder(h, edited(files, (p, v) => {
        if (!p.includes("/records/") || v.card.lang !== "en") return false;
        const m = v.attempts.at(-1).transcript.find(x => x.role === "student" && !x.fixed);
        m.text = "write to " + LEAK.mail + " or call " + LEAK.phone;
      }), "quick");
      await h.open("premium/" + batch, "export");
      s = await h.settled();
      assert.deepEqual([s.registry, s.auth, s.code, s.preview, s.files, s.cases, s.boxes, s.disabled], [true, "denied", "source_mismatch", false, [], [], [], true]);
      for (const x of [LEAK.mail, LEAK.phone, "li.lei", "138123"]) assert.ok(!(await h.eval("document.body.textContent")).includes(x), "the page shows " + x);
      assert.equal(await h.save(), null);
      // A field off its type (the batch's status as free text with a private path): not the ledger's batch either.
      await loadFolder(h, edited(files, (p, v) => { if (!p.includes("/batches/")) return false; v.status = "stopped at " + LEAK.path; }), "quick");
      await h.open("premium/" + batch, "export");
      await h.tier("summary");
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.preview, s.disabled], ["denied", "source_mismatch", false, true]);
      assert.ok(!s.shareText.includes("private-notes"));
      // A material Core does not register: refused by the registry, and Core is not even asked.
      const before = h.authAsked.length;
      await loadFolder(h, edited(files, (p, v) => {
        if (p.includes("/batches/")) v.cards[0].contentHash = "sha256:" + "e".repeat(64);
        else if (p.includes("/records/")) v.card.contentHash = "sha256:" + "e".repeat(64);
        else return false;
      }), "quick");
      await h.open("premium/" + batch, "export");
      await sleep(400);
      s = await h.shown();
      assert.deepEqual([s.matched, s.preview, s.files, s.disabled, h.authAsked.length], [false, false, [], true, before]);
      assert.deepEqual(s.reasons, ["A batch case is not registered (id, version or content fingerprint differs).", "A record's case is not registered."]);
      // A record read from two folders: the page cannot say which copy is the batch's, so the source is not verified.
      await loadFolder(h, [...files, ...files.filter(f => f.path.includes("/records/")).map(f => ({ path: "copy/" + f.path, text: f.text }))], "two");
      await h.open("premium/" + batch, "export");
      s = await h.shown();
      assert.equal(s.source, "Source not verified: nothing is built, previewed or exported. This batch's files were read from more than one folder, or its records and batch file are not in one folder.");
      assert.equal(h.authAsked.length, before);
      // The files as Core wrote them: authorized again. Then answers off the contract, put in place of the helper's.
      await loadFolder(h, files, "quick");
      await h.open("premium/" + batch, "export");
      s = await h.settled();
      assert.equal(s.auth, "authorized");
      await h.eval(`globalThis.__realFetch = globalThis.__realFetch || globalThis.fetch; globalThis.fetch = async (u, o) => {
        const r = await __realFetch(u, o);
        if (!globalThis.__authEdit || !String(u).includes("/api/evidence-authorization")) return r;
        const e = globalThis.__authEdit(await r.text());
        return new Response(e.body, { status: e.status || 200, headers: { "content-type": "application/json" } });
      }; true`);
      const off = [
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), note: 'ok' }) })", "failed", "invalid"],
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), schemaVersion: 0.1 }) })", "failed", "invalid"],
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), sourceSha256: 'sha256:' + '0'.repeat(64) }) })", "failed", "invalid"],
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), profile: 'premium-private' }) })", "failed", "invalid"],
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), status: 'denied', code: 'source_mismatch' }) })", "failed", "invalid"],
        ["v => ({ body: JSON.stringify({ ...JSON.parse(v), maxTier: 'everything' }) })", "failed", "invalid"],
        ["v => ({ body: 'authorized' })", "failed", "invalid_json"],
        ["v => ({ status: 500, body: JSON.stringify({ error: 'boom', at: 'D:/example' }) })", "failed", "http_500"],
        ["v => ({ status: 400, body: JSON.stringify({ error: 'evidence_request' }) })", "failed", "evidence_request"],
        ["v => ({ status: 409, body: JSON.stringify({ error: 'evidence_missing' }) })", "failed", "evidence_missing"],
      ];
      for (const [edit, state, code] of off) {
        await h.eval("globalThis.__authEdit = " + edit + "; true");
        await recheck(h);
        s = await h.settled();
        assert.deepEqual([s.auth, s.code, s.preview, s.files, s.disabled], [state, code, false, [], true], edit);
        assert.ok(!s.shareText.includes("D:/example") && !s.shareText.includes("boom"), "the answer itself is never shown");
      }
      // A grant only up to the summary: the summary is built, the case pack is not.
      await h.eval("globalThis.__authEdit = v => ({ body: JSON.stringify({ ...JSON.parse(v), maxTier: 'summary' }) }); true");
      await h.tier("case");
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview, s.disabled], ["tier", false, true]);
      assert.match(s.authText, /^The local Core authorized only up to “Summary”: this tier is not built\./u);
      await h.tier("summary");
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview, s.blockers], ["authorized", true, []]);
      // An answer that never comes: aborted after the wait, and counted as a failure.
      await h.eval("globalThis.__authEdit = null; EV_AUTH_MS = 400; (() => { const f = globalThis.fetch; globalThis.fetch = (u, o) => (String(u).includes('/api/evidence-authorization') ? new Promise((_, no) => o.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError')))) : f(u, o)); })(); true");
      await h.tier("analysis");
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.preview, s.disabled], ["failed", "timeout", false, true]);
      assert.match(s.authText, /no answer within 30 seconds|no answer/u);
    });
  } finally {
    await helper.wb.close();
    rmSync(root, { recursive: true, force: true });
  }
});

// Holds the answers of one helper route (the research context or the authorization) while the export waits for it,
// makes a change meanwhile, then lets the answers through: what was saved, the bytes the plate showed when the button
// was pressed, and why the export stopped.
const HOLD = "globalThis.__realFetch = globalThis.__realFetch || globalThis.fetch; globalThis.__held = []; globalThis.fetch = (u, o) => (globalThis.__hold && String(u).includes(globalThis.__hold) ? new Promise(done => __held.push(() => done(__realFetch(u, o)))) : __realFetch(u, o)); true";
const CTX_ROUTE = "/api/research-context", AUTH_ROUTE = "/api/evidence-authorization";
async function race(h, change, route = CTX_ROUTE) {
  await h.settled("an authorization before the export");
  const before = await h.eval("evBuilt && evBuilt.b.ready ? evBuilt.b.sha256 : null");
  assert.ok(before, "a pack ready to save");
  await h.call(r => { globalThis.__hold = r; globalThis.__held = []; globalThis.__saved = []; globalThis.__keep = globalThis.saveFile; globalThis.saveFile = (data, name, type) => { globalThis.__saved.push({ data: Array.from(data), name, type }); }; return true; }, route);
  try {
    await h.click("#ev-export");
    await h.until("__held.length === 1", "the export to wait for " + route);
    const waiting = await h.eval("evSaving === true && document.getElementById('ev-export').disabled === true");
    await change();
    await h.eval("globalThis.__hold = null; __held.splice(0).forEach(go => go()); true");
    await h.until("evSaving === false", "the export to end");
    await sleep(150);
    const saved = await h.eval("__saved");
    return {
      waiting, before, n: saved.length, sha: saved.length ? P.sha256(Uint8Array.from(saved[0].data)) : null,
      why: await h.eval("evState().cancelled"), note: await h.eval("(document.querySelector('#dos-share .ev-cancelled') || {}).textContent || null"),
    };
  } finally { await h.eval("globalThis.__hold = null; (globalThis.__held || []).splice(0).forEach(go => go()); globalThis.saveFile = __keep; true"); }
}

test("with the helper and Core (R06, extended to B6-R05): whatever changes while the export waits for the research context or the authorization cancels it; an older answer never stands for a newer request; only the bytes shown, unchanged, are ever saved", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const root = tempCheckout("r"), helper = await startHelper(root);
  try {
    const out = "runs/quick", batch = cliRun(join(root, out)), files = folderFiles(join(root, out), "quick");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await loadFolder(h, files, "quick");
      const runs = await h.call(b => st.dataset.runs.filter(r => r.batchId === b).map(r => r.runId).sort(), batch);
      await h.call((b, ids) => { for (const id of ids) togglePick(b, id); return true; }, batch, runs);
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context");
      await h.out(out);
      await h.eval(HOLD);
      // Nothing changes: the bytes shown are the bytes saved, after each wait (the controls); each export asks Core again.
      let asked = h.authAsked.length;
      let r = await race(h, async () => {});
      assert.deepEqual([r.waiting, r.n, r.sha, r.why, r.note, h.authAsked.length], [true, 1, r.before, null, null, asked + 1]);
      r = await race(h, async () => {}, AUTH_ROUTE);
      assert.deepEqual([r.waiting, r.n, r.sha, r.why], [true, 1, r.before, null]);
      // The tier changes while it waits, for the context or for Core.
      r = await race(h, () => h.tier("analysis"));
      assert.deepEqual([r.n, r.why], [0, "view"]);
      assert.equal(r.note, "Export cancelled: the batch, chapter or tier changed while it waited. Look at the new preview, then export again.");
      await h.tier("summary");
      r = await race(h, () => h.tier("analysis"), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "view"]);
      // The case pack, both conversations read and confirmed; saved when nothing changes while Core is asked.
      await h.tier("case");
      await h.settled();
      await h.confirm(1); await h.confirm(2);
      r = await race(h, async () => {}, AUTH_ROUTE);
      assert.deepEqual([r.n, r.sha, r.why], [1, r.before, null]);
      // The picks change while Core is asked.
      r = await race(h, () => h.call((b, id) => { togglePick(b, id); render(); return true; }, batch, runs[1]), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "gen"]);
      assert.equal(r.note, "Export cancelled: the picks or the materials changed while it waited, which voids the confirmations. Look at the new preview, then export again.");
      await h.call((b, id) => { togglePick(b, id); render(); return true; }, batch, runs[1]);
      let s = await h.settled();
      assert.deepEqual(s.cases.map(c => c.reviewed), [false, false], "picking the same ones again restores no confirmation");
      await h.confirm(1); await h.confirm(2);
      // A confirmation taken back while Core is asked: cancelled, and every confirmation goes with the authorization.
      r = await race(h, () => h.click('#dos-share .ev-confirm-box[data-case="0"]'), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "confirm"]);
      s = await h.settled();
      assert.deepEqual([s.auth, s.cases.map(c => c.reviewed)], ["authorized", [false, false]]);
      await h.confirm(1); await h.confirm(2);
      // The output folder changes while Core is asked.
      r = await race(h, () => h.out("runs/elsewhere"), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "gen"]);
      s = await h.settled();
      assert.deepEqual([s.auth, s.code], ["denied", "ledger_unverified"]);
      await h.out(out);
      await h.settled();
      await h.confirm(1); await h.confirm(2);
      // A conversation's text changed in the page's data while it waits, with no reload, for the context or for Core:
      // the snapshot is not the one asked about.
      r = await race(h, () => h.call(id => { const m = st.dataset.runs.find(x => x.runId === id).attempts.at(-1).transcript.find(x => x.role === "tutor"); m.text += " (changed)"; return true; }, runs[0]), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "source"]);
      assert.equal(r.note, "Export cancelled: the batch's records, files or output folder changed while it waited. Look at the new preview, then export again.");
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.preview], ["denied", "source_mismatch", false], "and Core refuses the changed snapshot");
      await loadFolder(h, files, "quick");
      await h.open("premium/" + batch, "export");
      await h.tier("summary");
      r = await race(h, () => h.call(id => { const m = st.dataset.runs.find(x => x.runId === id).attempts.at(-1).transcript.find(x => x.role === "tutor"); m.text += " (changed)"; return true; }, runs[1]));
      assert.deepEqual([r.n, r.why], [0, "source"]);
      // The files loaded again while Core is asked, the same files: still a change.
      await loadFolder(h, files, "quick");
      await h.open("premium/" + batch, "export");
      r = await race(h, () => loadFolder(h, files, "quick"), AUTH_ROUTE);
      assert.deepEqual([r.n, r.why], [0, "data"]);
      // The helper lost while Core is asked: the context goes, nothing is saved.
      await h.open("premium/" + batch, "export");
      r = await race(h, () => h.eval("rcRevoke('helper_unreachable'); true"), AUTH_ROUTE);
      assert.equal(r.n, 0);
      assert.equal(await h.eval("st.rc.state + ':' + st.rc.error"), "failed:helper_unreachable");
      await h.click("#rc-read");
      await h.until("st.rc && st.rc.state === 'ok'", "the research context read again");
      // An older answer never stands for a newer request: two generations asked in turn, answered out of order.
      await h.settled();
      await h.eval("globalThis.__hold = '" + AUTH_ROUTE + "'; globalThis.__held = []; true");
      await h.tier("analysis");
      await h.until("__held.length === 1", "the analysis tier's request");
      await h.tier("summary");
      await h.until("__held.length === 2", "the summary tier's request");
      await h.eval("__held[1](); true");
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview, await h.eval("evState().tier")], ["authorized", true, "summary"]);
      const shown = s.sha;
      await h.eval("__held[0](); globalThis.__hold = null; true");
      await sleep(600);
      s = await h.shown();
      assert.deepEqual([s.auth, s.preview, s.sha, await h.eval("evState().auth.state")], ["authorized", true, shown, "authorized"], "the late answer changed nothing");
      // And the other way: the older answer first is void; the plate waits for its own.
      await h.eval("globalThis.__hold = '" + AUTH_ROUTE + "'; globalThis.__held = []; true");
      await h.tier("analysis");
      await h.until("__held.length === 1", "the analysis tier's request");
      await h.tier("summary");
      await h.until("__held.length === 2", "the summary tier's request");
      await h.eval("__held[0](); true");
      await sleep(600);
      s = await h.shown();
      assert.deepEqual([s.auth, s.preview], ["checking", false], "the analysis answer does not stand for the summary");
      await h.eval("__held[1](); globalThis.__hold = null; true");
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview], ["authorized", true]);
    });
  } finally {
    await helper.wb.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("with a helper whose Core is not built, then built without the authorization, then whole, then drifting: context_missing, evidence_missing and context_blocked take the old download and the packs with them; nothing falls back", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const root = mkdtempSync(join(tmpdir(), "evidence-browser-c-")), helper = await startHelper(root);
  try {
    const out = "runs/quick", batch = cliRun(join(root, out)), files = folderFiles(join(root, out), "quick");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await loadFolder(h, files, "quick");
      await h.open("premium/" + batch, "export");
      // No Core build under the helper's root: context_missing, and no registry to match.
      await h.until("st.rc && st.rc.state === 'failed'", "the helper's answer");
      assert.equal(await h.eval("st.rc.error"), "context_missing");
      assert.equal(await h.eval("document.querySelector('#dos-context .rc-state').textContent"), "No research context: Core is not built (context_missing)");
      assert.equal(await h.eval("document.getElementById('rc-download').disabled"), true);
      await h.out(out);
      let s = await h.shown();
      assert.deepEqual([s.matched, s.reasons, s.disabled, h.authAsked.length], [false, ["No valid research context has been read."], true, 0]);
      // The research context built (its module linked in) and its reviewed materials in place, but not the
      // authorization (a helper not upgraded): evidence_missing, and still nothing built.
      cpSync(join(repo, "examples/premium"), join(root, "examples/premium"), { recursive: true });
      mkdirSync(join(root, "docs"), { recursive: true });
      cpSync(join(repo, "docs/evaluation-spec.v0.1.schema.json"), join(root, "docs/evaluation-spec.v0.1.schema.json"));
      linkCore(root, "research-context.js");
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      assert.equal((await h.catchSave("#rc-download")).data, CTX_TEXT);
      s = await h.settled();
      assert.deepEqual([s.registry, s.auth, s.code, s.preview, s.files, s.disabled], [true, "failed", "evidence_missing", false, [], true]);
      assert.equal(s.authText, "Source not verified: the authorization check did not finish, Core has not built the authorization yet (evidence_missing). Nothing is built, previewed or exported. Check again");
      // Built: checked again by hand, authorized.
      linkCore(root, "evidence-authorization.js");
      await h.click("#dos-share .ev-recheck");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers, s.disabled], ["authorized", [], false]);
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
      s = await h.settled();
      assert.equal(s.disabled, false);
      appendFileSync(spec, " ");
      assert.equal(await h.save(), null, "the pack is not saved under a context that is gone");
      assert.equal(await h.eval("st.rc.error"), "context_blocked");
      assert.deepEqual([(await h.shown()).matched, (await h.shown()).disabled], [false, true]);
      // The authorization's module goes (Core rebuilt without it) with the context put back: evidence_missing again.
      cpSync(join(repo, "examples/premium/evaluation-spec.v0.1.json"), spec);
      rmSync(join(root, "dist/src/premium/evidence-authorization.js"));
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      s = await h.settled();
      assert.deepEqual([s.auth, s.code, s.disabled], ["failed", "evidence_missing", true]);
      // Core gone again: context_missing.
      rmSync(join(root, "dist"), { recursive: true, force: true });
      await h.click("#rc-read");
      await h.until("st.rc.state === 'failed' && st.rc.error === 'context_missing'", "context_missing again");
      assert.ok(h.asked.length >= 6, "each read asked the helper");
    });
  } finally {
    await helper.wb.close();
    rmSync(root, { recursive: true, force: true });
  }
});

// A research context that never answers, and whose answer can still be let through later: the page's fetch for the
// route ignores the abort (so only the page's own bounded wait can end it), counts the aborts, and keeps the real
// request to release after the page has given up.
const HANG = "globalThis.__realFetch = globalThis.__realFetch || globalThis.fetch; globalThis.__late = []; globalThis.__aborted = 0; globalThis.__hang = false; globalThis.fetch = (u, o) => { if (globalThis.__hang && String(u).includes('" + CTX_ROUTE + "')) { if (o && o.signal) o.signal.addEventListener('abort', () => { __aborted++; }); return new Promise(done => __late.push(() => done(__realFetch(u, { ...o, signal: undefined })))); } return __realFetch(u, o); }; true";
// What the page holds once a read was given up: no context, no authorization, no pack, no confirmation, nothing to
// export, and the read button working again.
const gaveUp = h => h.call(() => ({ state: st.rc.state, error: st.rc.error, value: st.rc.value === null, sha: st.rc.sha256, auth: evAuth().state, built: evBuilt === null,
  confirmed: evState().confirmed.size, seen: evState().seen.size, saving: evSaving, exportOff: document.getElementById("ev-export").disabled,
  readOn: !document.getElementById("rc-read").disabled, ctx: document.querySelector("#dos-context .rc-state").textContent }));
const GAVE_UP = { state: "failed", error: "timeout", value: true, sha: null, auth: "none", built: true, confirmed: 0, seen: 0, saving: false, exportOff: true, readOn: true,
  ctx: "No research context: the helper did not answer within 30 seconds; this read was cancelled (timeout)" };
// The late answer let through after the page gave up: read by nobody, nothing comes back.
async function lateAnswer(h) {
  const asked = h.authAsked.length;
  await h.eval("__hang = false; __late.splice(0).forEach(go => go()); true");
  await sleep(800);
  assert.deepEqual(await gaveUp(h), GAVE_UP, "the late answer is never read");
  assert.equal(h.authAsked.length, asked, "and nothing is asked because of it");
}

test("with the helper and Core: a research context that never answers is given up after a bounded wait, at the first read, before a generation and before a download; the context, authorization, preview and confirmations go, the page works again, and the late answer is never read", { timeout: 300000 }, async t => {
  if (!built()) { t.skip("needs npm run build"); return; }
  const root = tempCheckout("t"), helper = await startHelper(root);
  try {
    const out = "runs/quick", batch = cliRun(join(root, out)), files = folderFiles(join(root, out), "quick");
    await withPage({ url: helper.url, origin: helper.origin }, async h => {
      await h.eval(HANG);
      await h.eval("RC_MS = 600; true");
      await loadFolder(h, files, "quick");
      const runs = await h.call(b => st.dataset.runs.filter(r => r.batchId === b).map(r => r.runId).sort(), batch);
      await h.call((b, ids) => { for (const id of ids) togglePick(b, id); return true; }, batch, runs);
      // The first read: no answer. Given up after the wait, the request aborted; nothing built or asked.
      await h.eval("__hang = true; true");
      await h.open("premium/" + batch, "export");
      await h.until("st.rc && st.rc.state === 'loading'", "the first read");
      await h.until("st.rc.state !== 'loading'", "the first read to be given up", 40);
      assert.deepEqual(await gaveUp(h), GAVE_UP);
      assert.equal(await h.eval("__aborted"), 1, "the request is aborted");
      await h.out(out);
      let s = await h.shown();
      assert.deepEqual([s.matched, s.preview, s.disabled, h.authAsked.length], [false, false, true, 0]);
      await lateAnswer(h);
      // Read again by hand: the page works again.
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      await h.tier("case");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers], ["authorized", ["review"]]);
      await h.confirm(1); await h.confirm(2);
      assert.deepEqual((await h.shown()).blockers, []);
      // Before a generation (another tier asks again): the read never answers. The context goes, and with it the
      // authorization, the preview and both confirmations; no authorization is asked.
      const asked = h.authAsked.length;
      await h.eval("__aborted = 0; __hang = true; true");
      await h.tier("analysis");
      await h.until("st.rc.state === 'loading'", "the read before the generation");
      assert.equal(await h.eval("!!document.querySelector('#dos-share .ev-auth[data-state=\"checking\"]')"), true, "the plate waits for it");
      await h.until("st.rc.state !== 'loading'", "the read before the generation to be given up", 40);
      assert.deepEqual(await gaveUp(h), GAVE_UP);
      s = await h.shown();
      assert.deepEqual([s.matched, s.auth, s.preview, s.files.length, s.disabled, h.authAsked.length, await h.eval("__aborted")], [false, null, false, 0, true, asked, 1]);
      await lateAnswer(h);
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      s = await h.settled();
      assert.deepEqual([s.auth, s.preview], ["authorized", true]);
      await h.tier("case");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers, s.cases.map(c => c.reviewed)], ["authorized", ["review"], [false, false]], "no confirmation comes back");
      // Before a download: the export waits (button off), the read never answers; the export is cancelled, nothing is
      // saved, and everything goes with the context. The page works again.
      await h.confirm(1); await h.confirm(2);
      assert.deepEqual((await h.shown()).blockers, []);
      await h.eval("__aborted = 0; __hang = true; globalThis.__saved = []; globalThis.__keep = globalThis.saveFile; globalThis.saveFile = d => { __saved.push(d); }; true");
      try {
        const n = h.authAsked.length;
        await h.click("#ev-export");
        assert.equal(await h.eval("evSaving === true && document.getElementById('ev-export').disabled === true && st.rc.state === 'loading'"), true, "the export waits for the read");
        await h.until("evSaving === false", "the export to be given up", 40);
        assert.deepEqual(await gaveUp(h), GAVE_UP);
        assert.deepEqual([await h.eval("__saved.length"), await h.eval("evState().cancelled"), h.authAsked.length, await h.eval("__aborted")], [0, "context", n, 1]);
        assert.equal(await h.eval("document.querySelector('#dos-share .ev-cancelled').textContent"), "Export cancelled: the research context changed or could not be read while it waited. Look at the new preview, then export again.");
        await lateAnswer(h);
        assert.equal(await h.eval("__saved.length"), 0, "nothing saved by the late answer either");
      } finally { await h.eval("globalThis.saveFile = __keep; true"); }
      await h.click("#rc-read");
      await h.until("st.rc.state === 'ok'", "the context read again");
      s = await h.settled();
      assert.deepEqual([s.auth, s.blockers, s.cases.map(c => c.reviewed)], ["authorized", ["review"], [false, false]], "no confirmation comes back");
    });
  } finally {
    await helper.wb.close();
    rmSync(root, { recursive: true, force: true });
  }
});
