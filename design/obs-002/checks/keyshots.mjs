// Key screens of the prototype for the founder (deviceScaleFactor 2). node keyshots.cjs <protoDir> <outDir> <lang>
/* global console, process, window, document, localStorage */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
// Playwright is not a dependency of this repository: install it anywhere Node can find it (here it comes with the
// cloud container); createRequire lets this ES module use Node's ordinary resolution, NODE_PATH included.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [dir, out, lang] = process.argv.slice(2);
const url = pathToFileURL(path.resolve(dir, "index.html")).href;
const ev = q => `ObsProtoData.state.evals.find(e => ${q}).id`;
const leakRun = `ObsProtoData.state.P.views.find(v => v.record.batchId === "synthetic-pilot-02" && v.state === "scored" && v.reasons.includes("leak")).record.runId`;
const DESK = [
  ["01-desk", "location.hash = '#/desk'"],
  ["02-new", "location.hash = '#/new'"],
  ["03-quick", "location.hash = '#/new/quick'"],
  ["04-full", "location.hash = '#/new/full'"],
  ["05-import-checked", "location.hash = '#/new/import'", "document.querySelector('.dropzone button.btn.primary').click()"],
  ["06-draft-spec", `location.hash = ObsProto.href(['e', ${ev("e.status === 'draft'")}, 'spec'])`],
  ["07-evaluations", "location.hash = '#/evals'"],
  ["08-I-findings", "location.hash = '#/e/synthetic-pilot-02/findings'"],
  ["09-II-spec", "location.hash = '#/e/synthetic-pilot-02/spec'"],
  ["10-III-diagnosis", "location.hash = '#/e/synthetic-pilot-02/diagnosis'"],
  ["11-IV-evidence", "location.hash = '#/e/synthetic-pilot-02/evidence'"],
  ["12-IV-transcript", `location.hash = ObsProto.href(['e', 'synthetic-pilot-02', 'evidence'], { run: ${leakRun} })`],
  ["13-V-reliability", "location.hash = '#/e/synthetic-pilot-02/reliability'"],
  ["14-VI-execution-workbench", "location.hash = '#/e/synthetic-workbench/execution'"],
  ["15-VI-execution-live-demo", "location.hash = '#/e/proto-live-demo/execution'"],
  ["16-VII-export", "location.hash = '#/e/synthetic-pilot-02/export'"],
  ["17-compare", "location.hash = '#/compare'"],
  ["18-health", `location.hash = ObsProto.href(['e', ${ev("e.kind === 'health'")}, 'findings'])`],
  ["19-tutoreval", `location.hash = ObsProto.href(['e', ${ev("e.kind === 'tutoreval'")}, 'findings'])`],
  ["20-calibration", `location.hash = ObsProto.href(['e', ${ev("e.kind === 'calibration'")}, 'findings'])`],
  ["21-library-criteria", "location.hash = '#/library/criteria'"],
  ["22-library-engine-capabilities", "location.hash = '#/library/engine'"],
  ["23-library-context-pack", "location.hash = '#/library/context'"],
  ["24-design-options", "location.hash = '#/design'"],
  ["25-sources", "location.hash = '#/sources'"],
  ["26-find", "location.hash = '#/e/synthetic-pilot-02/findings'", "ObsProto.openFind(); const i = document.getElementById('find-input'); i.value = (document.documentElement.lang === 'en' ? 'birch leak' : 'birch 泄露'); i.dispatchEvent(new Event('input'))"],
];
const PHONE = [["p1-desk", "location.hash = '#/desk'"], ["p2-findings", "location.hash = '#/e/synthetic-pilot-02/findings'"], ["p3-evidence", "location.hash = '#/e/synthetic-pilot-02/evidence'"],
  ["p4-rail-open", "location.hash = '#/e/synthetic-pilot-02/findings'", "document.querySelector('.menu-btn').click()"], ["p5-transcript", `location.hash = ObsProto.href(['e', 'synthetic-pilot-02', 'evidence'], { run: ${leakRun} })`]];
const TABLET = [["t1-findings-1024", "location.hash = '#/e/synthetic-pilot-02/findings'"], ["t2-evidence-768", "location.hash = '#/e/synthetic-pilot-02/evidence'"]];
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const errs = [];
  const run = async (list, w, hgt, sub, full) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2 });
    await ctx.addInitScript(l => { try { localStorage.setItem("obs002-lang", l); } catch { /* storage refused */ } }, lang);
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    await page.goto(url + "#/desk");
    await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
    fs.mkdirSync(path.join(out, sub), { recursive: true });
    for (const [name, nav, act] of list) {
      await page.evaluate(() => { const f = document.getElementById("find"); if (f && !f.hidden) window.ObsProto.closeFind(); document.documentElement.classList.remove("rail-open"); });
      await page.evaluate(js => new Function(js)(), nav);
      await page.waitForTimeout(250);
      if (act) { await page.evaluate(js => new Function(js)(), act); await page.waitForTimeout(250); }
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(80);
      const w2 = name === "t2-evidence-768" ? 768 : w;
      if (w2 !== w) { await page.setViewportSize({ width: 768, height: 1024 }); await page.waitForTimeout(200); }
      await page.screenshot({ path: path.join(out, sub, name + ".png"), fullPage: !!full });
    }
    await ctx.close();
  };
  await run(DESK, 1440, 900, "desktop-1440");
  await run(PHONE, 390, 844, "phone-390");
  await run(TABLET, 1024, 768, "tablet");
  await run([["08-I-findings-full", "location.hash = '#/e/synthetic-pilot-02/findings'"], ["01-desk-full", "location.hash = '#/desk'"]], 1440, 900, "full-page", true);
  console.log(lang, "errors", errs.length, errs.slice(0, 3).join(" | "));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
