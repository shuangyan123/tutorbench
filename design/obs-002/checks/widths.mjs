// Width checks: horizontal overflow and screenshots at six widths. node widths.cjs <protoDir> <outDir> <lang>
/* global console, process, window, document, location, localStorage, getComputedStyle */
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
const SIZES = [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [320, 640]];
const ROUTES = {
  desk: "#/desk", newp: "#/new", quick: "#/new/quick", full: "#/new/full", imp: "#/new/import|document.querySelector('.dropzone button.btn.primary').click()",
  evals: "#/evals", findings: "#/e/synthetic-pilot-02/findings", spec: "#/e/synthetic-pilot-02/spec", diag: "#/e/synthetic-pilot-02/diagnosis",
  evid: "#/e/synthetic-pilot-02/evidence", rel: "#/e/synthetic-pilot-02/reliability", exec: "#/e/synthetic-pilot-02/execution", exp: "#/e/synthetic-pilot-02/export",
  compare: "#/compare", engine: "#/library/engine", criteria: "#/library/criteria", sources: "#/sources", design: "#/design",
};
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const report = [];
  for (const [w, hgt] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1 });
    await ctx.addInitScript(l => { try { localStorage.setItem("obs002-lang", l); } catch { /* storage refused */ } }, lang);
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto(url + "#/desk");
    await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 });
    for (const [name, route] of Object.entries(ROUTES)) {
      const [hash, act] = route.split("|");
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForTimeout(120);
      if (act) { await page.evaluate(a => new Function(a)(), act); await page.waitForTimeout(150); }
      const r = await page.evaluate(() => {
        const de = document.documentElement, vw = de.clientWidth;
        const over = [];
        for (const el of document.querySelectorAll("main *, .pagebar *, .rail *")) {
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height) continue;
          if (b.right > vw + 1 || b.left < -1) {
            // skip things inside a scroller that scrolls them on purpose
            let p = el.parentElement, scrolled = false;
            while (p && p !== document.body) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX) && p.getBoundingClientRect().right <= vw + 1) { scrolled = true; break; } p = p.parentElement; }
            if (!scrolled) over.push((el.className && el.className.baseVal == null ? "." + String(el.className).split(" ")[0] : el.tagName.toLowerCase()) + " " + Math.round(b.left) + "→" + Math.round(b.right));
          }
        }
        const rail = document.getElementById("rail"), rs = getComputedStyle(rail);
        return { sw: de.scrollWidth, vw, hscroll: de.scrollWidth > vw + 1, over: [...new Set(over)].slice(0, 6), rail: rs.display === "none" ? "hidden" : Math.round(rail.getBoundingClientRect().width), h: de.scrollHeight };
      });
      report.push({ w, name, ...r });
      if (["desk", "findings", "evid", "full", "imp", "compare", "engine", "exec", "design"].includes(name)) await page.screenshot({ path: path.join(out, lang + "-" + w + "-" + name + ".png") });
    }
    if (errs.length) report.push({ w, errors: errs });
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, "widths-" + lang + ".json"), JSON.stringify(report, null, 1));
  for (const r of report) if (r.hscroll || (r.over && r.over.length) || r.errors) console.log(JSON.stringify(r));
  console.log("checked", report.length, "page × width; problems above (if any)");
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
