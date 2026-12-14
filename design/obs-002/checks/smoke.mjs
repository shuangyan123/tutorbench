// Smoke test of the OBS-002 prototype: every route in both languages; console errors and missing words.
/* global console, process, window, document, location */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
// Playwright is not a dependency of this repository: install it anywhere Node can find it (here it comes with the
// cloud container); createRequire lets this ES module use Node's ordinary resolution, NODE_PATH included.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const url = pathToFileURL(path.resolve(process.argv[2], "index.html")).href;
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") errors.push("console." + m.type() + ": " + m.text()); });
  await page.goto(url + "#/desk");
  await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
  const routes = await page.evaluate(() => {
    const D = window.ObsProtoData, O = window.ObsProto, out = ["#/desk", "#/new", "#/new/quick", "#/new/full", "#/new/import", "#/evals", "#/compare", "#/sources", "#/design"];
    for (const t of ["cases", "criteria", "protocols", "engine", "context"]) out.push("#/library/" + t);
    for (const e of D.state.evals) for (const c of O.CHAPTERS) out.push(O.href(["e", e.id, c]));
    const v = D.state.P.views.find(x => x.state === "scored" && x.reasons.includes("leak"));
    out.push(O.href(["e", v.record.batchId, "evidence"], { run: v.record.runId }));
    out.push(O.href(["e", "synthetic-pilot-02", "diagnosis"], { reason: "leak" }));
    out.push(O.href(["e", "synthetic-pilot-02", "evidence"], { state: "needs_review" }));
    return out;
  });
  for (const lang of ["zh", "en"]) {
    await page.evaluate(l => window.ObsProto.setLang(l), lang);
    for (const r of routes) {
      await page.evaluate(h => { location.hash = h; }, r);
      await page.waitForTimeout(15);
      const ok = await page.evaluate(() => !!document.querySelector("main h1"));
      if (!ok) errors.push("no h1 on " + r + " (" + lang + ")");
    }
    // compare types
    await page.evaluate(() => { location.hash = "#/compare"; });
    for (const k of ["model", "version", "strategy"]) {
      await page.evaluate(k => { window.ObsProto.st.cmp.type = k; window.ObsProto.render(); }, k);
    }
  }
  const missing = await page.evaluate(() => [...window.ObsProto.missing]);
  // words present in one language only
  const oneLang = await page.evaluate(() => { const W = window.ObsProtoWords; return Object.keys(W.zh).filter(k => !(k in W.en)).concat(Object.keys(W.en).filter(k => !(k in W.zh))); });
  const dupes = await page.evaluate(() => { const ks = window.ObsProtoWords.keys, seen = new Set(), d = []; for (const k of ks) { if (seen.has(k)) d.push(k); seen.add(k); } return d; });
  console.log("routes", routes.length, "× 2 languages");
  console.log("errors", errors.length); for (const e of errors.slice(0, 30)) console.log("  " + e);
  console.log("missing words", missing.length, missing.join(", "));
  console.log("one-language words", oneLang.join(", ") || "none");
  console.log("duplicate keys", dupes.join(", ") || "none");
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
