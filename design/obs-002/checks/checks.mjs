// Layout stability, load timing, keyboard paths and a structural accessibility pass.
// node checks.cjs <protoDir> <outJson>
/* global console, process, window, document, location, localStorage, getComputedStyle, innerHeight, performance, PerformanceObserver */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
// Playwright is not a dependency of this repository: install it anywhere Node can find it (here it comes with the
// cloud container); createRequire lets this ES module use Node's ordinary resolution, NODE_PATH included.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [dir, outJson] = process.argv.slice(2);
const url = pathToFileURL(path.resolve(dir, "index.html")).href;
const CLS_INIT = () => {
  window.__cls = 0; window.__shifts = [];
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__cls += e.value;
        window.__shifts.push({ v: +e.value.toFixed(4), t: Math.round(e.startTime), src: (e.sources || []).map(s => s.node ? (s.node.className || s.node.nodeName || "").toString().slice(0, 40) : "?").slice(0, 3) });
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch (err) { window.__clsErr = String(err); }
};
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const out = { load: [], routes: [], keyboard: {}, a11y: {} };
  // ---- 1. loading: CLS + timings, desktop and phone, cold deep links ----
  const loads = ["#/desk", "#/e/synthetic-pilot-02/findings", "#/e/synthetic-pilot-02/evidence", "#/evals", "#/new/full", "#/library/engine"];
  for (const [w, hgt, label] of [[1440, 900, "desktop"], [390, 844, "phone"]]) {
    for (const lang of ["zh", "en"]) for (const hash of loads) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt } });
      await ctx.addInitScript(l => { try { localStorage.setItem("obs002-lang", l); } catch { /* storage refused */ } }, lang);
      await ctx.addInitScript(CLS_INIT);
      const page = await ctx.newPage();
      const t0 = Date.now();
      await page.goto(url + hash);
      await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
      const readyMs = Date.now() - t0;
      await page.waitForTimeout(1200);
      const r = await page.evaluate(() => ({ cls: +window.__cls.toFixed(4), shifts: window.__shifts.slice(0, 4), fcp: Math.round((performance.getEntriesByName("first-contentful-paint")[0] || {}).startTime || 0), err: window.__clsErr || null, h1: document.querySelectorAll("main h1").length }));
      out.load.push({ view: label, lang, hash, readyMs, ...r });
      await ctx.close();
    }
  }
  // ---- 2. route changes after load (programmatic, so no input exemption) ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(CLS_INIT);
    await ctx.addInitScript(() => { try { localStorage.setItem("obs002-lang", "zh"); } catch { /* storage refused */ } });
    const page = await ctx.newPage();
    await page.goto(url + "#/desk");
    await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    const seq = ["#/evals", "#/e/synthetic-pilot-02/findings", "#/e/synthetic-pilot-02/diagnosis", "#/e/synthetic-pilot-02/evidence", "#/e/synthetic-pilot-02/reliability", "#/e/synthetic-pilot-02/execution", "#/e/synthetic-pilot-02/export", "#/compare", "#/library/criteria", "#/new/import", "#/desk"];
    for (const hsh of seq) {
      await page.evaluate(() => { window.__cls = 0; window.__shifts = []; });
      await page.evaluate(h => { location.hash = h; }, hsh);
      await page.waitForTimeout(700);
      out.routes.push({ hash: hsh, ...(await page.evaluate(() => ({ cls: +window.__cls.toFixed(4), shifts: window.__shifts.slice(0, 3) }))) });
    }
    await ctx.close();
  }
  // ---- 3. keyboard ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem("obs002-lang", "zh"); } catch { /* storage refused */ } });
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.goto(url + "#/e/synthetic-pilot-02/findings");
    await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const K = out.keyboard;
    const active = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.tagName + (a.id ? "#" + a.id : "") + (a.className && typeof a.className === "string" ? "." + a.className.split(" ")[0] : "") + " " + (a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 30)) : null; });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("Tab");
    K.firstTab = await active();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    K.afterSkip = await active();
    // Find: / opens it, typing filters, ArrowDown + Enter opens, Esc closes and returns focus
    await page.evaluate(() => document.body.focus());
    await page.keyboard.press("/");
    await page.waitForTimeout(150);
    K.findOpen = await page.evaluate(() => { const d = document.getElementById("find"); return { open: d.open || d.classList.contains("on") || getComputedStyle(d).display !== "none", role: d.getAttribute("role") || d.tagName, modal: d.getAttribute("aria-modal"), label: d.getAttribute("aria-label") || d.getAttribute("aria-labelledby"), focus: document.activeElement && document.activeElement.id }; });
    await page.keyboard.type("leak");
    await page.waitForTimeout(200);
    K.findResults = await page.evaluate(() => document.querySelectorAll("#find-results [role=option], #find-results a, #find-results li").length);
    await page.keyboard.press("ArrowDown"); await page.waitForTimeout(80);
    K.findSelected = await page.evaluate(() => { const s = document.querySelector("#find-results [aria-selected=true]"); const i = document.getElementById("find-input"); return s ? { text: s.textContent.trim().slice(0, 50), activedescendant: i.getAttribute("aria-activedescendant") === s.id, expanded: i.getAttribute("aria-expanded") } : null; });
    await page.keyboard.press("Escape"); await page.waitForTimeout(120);
    K.findClosedFocus = await active();
    // Evidence list: focus the first row, ArrowDown x30 moves through windowed rows, Enter opens
    await page.evaluate(() => { location.hash = "#/e/synthetic-pilot-02/evidence"; });
    await page.waitForTimeout(300);
    await page.focus("a.vrow");
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(120);
    K.vlistAfter30 = await page.evaluate(() => { const a = document.activeElement; return a && a.dataset ? { i: a.dataset.i, posinset: a.getAttribute("aria-posinset"), setsize: a.getAttribute("aria-setsize"), inView: a.getBoundingClientRect().top > 0 && a.getBoundingClientRect().bottom < innerHeight } : null; });
    await page.keyboard.press("Enter"); await page.waitForTimeout(250);
    K.vlistEnter = await page.evaluate(() => decodeURIComponent(location.hash).replace(/run-[0-9a-f]{12}[0-9a-f]+/, "run-…"));
    await page.keyboard.press("j"); await page.waitForTimeout(200);
    K.jNext = await page.evaluate(() => decodeURIComponent(location.hash).replace(/run-[0-9a-f]{12}[0-9a-f]+/, "run-…"));
    // Back to top by keyboard: Tab to it when shown
    await page.evaluate(() => { location.hash = "#/e/synthetic-pilot-02/findings"; });
    await page.waitForTimeout(250);
    await page.evaluate(() => window.scrollTo(0, 3000)); await page.waitForTimeout(250);
    K.toTopShown = await page.evaluate(() => document.getElementById("totop").classList.contains("on"));
    await page.focus("#totop"); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
    K.toTop = await page.evaluate(() => ({ y: window.scrollY, focus: document.activeElement.tagName }));
    K.errors = errs;
    // ---- 4. structural accessibility pass over every route ----
    const routes = await page.evaluate(() => { const D = window.ObsProtoData, O = window.ObsProto, outR = ["#/desk", "#/new", "#/new/quick", "#/new/full", "#/new/import", "#/evals", "#/compare", "#/sources", "#/design"]; for (const tt of ["cases", "criteria", "protocols", "engine", "context"]) outR.push("#/library/" + tt); for (const e of D.state.evals.slice(0, 12)) for (const c of O.CHAPTERS) outR.push(O.href(["e", e.id, c])); return outR; });
    const issues = {};
    for (const r of routes) {
      await page.evaluate(h => { location.hash = h; }, r);
      await page.waitForTimeout(40);
      const found = await page.evaluate(() => {
        const bad = [];
        const name = el => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") && (document.getElementById(el.getAttribute("aria-labelledby")) || {}).textContent || el.textContent || el.getAttribute("title") || "").trim();
        for (const el of document.querySelectorAll("button, a[href], [role=button]")) { if (el.closest("[aria-hidden=true]") || el.offsetParent === null) continue; if (!name(el) && !el.querySelector("img[alt]:not([alt=''])")) bad.push("no name: " + el.outerHTML.slice(0, 80)); }
        for (const el of document.querySelectorAll("input, select, textarea")) { if (el.type === "hidden" || el.offsetParent === null) continue; const lab = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label") || (el.id && document.querySelector("label[for='" + el.id + "']")); if (!lab) bad.push("unlabelled control: " + el.outerHTML.slice(0, 80)); }
        for (const el of document.querySelectorAll("svg")) { if (el.closest("[aria-hidden=true]")) continue; if (!el.getAttribute("aria-hidden") && !el.getAttribute("role") && !el.getAttribute("aria-label") && !el.querySelector("title")) bad.push("svg without role/label/aria-hidden"); }
        if (document.querySelectorAll("main h1").length !== 1) bad.push("h1 count " + document.querySelectorAll("main h1").length);
        const ids = [...document.querySelectorAll("[id]")].map(e => e.id), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
        if (dup.length) bad.push("duplicate id " + [...new Set(dup)].join(","));
        const hs = [...document.querySelectorAll("main h1, main h2, main h3, main h4")].map(x => +x.tagName[1]); for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) { bad.push("heading jump h" + hs[i - 1] + "→h" + hs[i]); break; }
        return bad;
      });
      for (const f of found) { const k = f.replace(/<[^>]*>.*$/, m => m.slice(0, 60)); (issues[k] = issues[k] || []).push(r); }
    }
    out.a11y.routes = routes.length;
    out.a11y.issues = Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { n: v.length, first: v.slice(0, 3) }]));
    out.a11y.landmarks = await page.evaluate(() => ({ nav: [...document.querySelectorAll("nav, [role=navigation]")].map(n => n.getAttribute("aria-label")), main: document.querySelectorAll("main").length, lang: document.documentElement.lang, skip: !!document.querySelector("a.skip") }));
    await ctx.close();
  }
  fs.writeFileSync(outJson, JSON.stringify(out, null, 1));
  const maxLoad = Math.max(...out.load.map(x => x.cls)), maxRoute = Math.max(...out.routes.map(x => x.cls));
  console.log("load CLS max", maxLoad, "route CLS max", maxRoute);
  for (const x of out.load) if (x.cls > 0) console.log("  load", x.view, x.lang, x.hash, x.cls, JSON.stringify(x.shifts));
  for (const x of out.routes) if (x.cls > 0) console.log("  route", x.hash, x.cls, JSON.stringify(x.shifts));
  console.log("ready ms (desktop zh desk):", out.load[0].readyMs, "fcp", out.load[0].fcp);
  console.log("keyboard", JSON.stringify(out.keyboard, null, 0));
  console.log("a11y", JSON.stringify(out.a11y, null, 0).slice(0, 3000));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
