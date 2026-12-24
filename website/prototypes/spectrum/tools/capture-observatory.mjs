// What the Observatory page shows of the tool itself, taken from the synthetic sample:
//   tools/observatory-plate.json      Plate I as data: every specimen's outcome, help levels and conversation
//   assets/observatory/view-*.png     one picture of each view, in both languages, 2148 x 1432; turned into WebP by hand,
//                                     at that size and at half of it (view-*-1074.webp)
// Run after a change to the sample or to the tool's views, against a served website build:
//   node website/prototypes/spectrum/tools/capture-observatory.mjs http://localhost:8771/
/* global console, document, window, location, specimenData */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { PROTO } from "./site-kit.mjs";

const base = process.argv[2];
if (!base) throw new Error("usage: node capture-observatory.mjs <address of the served website build>");
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(require.resolve("playwright", { paths: [process.cwd(), "/usr/lib/node_modules", "/usr/local/lib/node_modules", "/opt/node-tools/node_modules"] }))); }

const VIEWS = ["overview", "calibration", "compare", "runs", "checks", "instruments", "workbench"];
const out = join(PROTO, "assets", "observatory");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [lang, path] of [["en", ""], ["zh", "zh-cn/"]]) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 2, locale: lang === "zh" ? "zh-CN" : "en-US", reducedMotion: "reduce" });
  await context.addInitScript(() => window.localStorage.setItem("teachometry-observatory-guide", "1"));   // without the first visit's pointer
  const page = await context.newPage();
  await page.goto(`${base}${path}observatory/try/#overview`);
  await page.waitForFunction(() => document.querySelector("#board .key"));
  if (lang === "en") {
    // the tool draws each specimen from a view of its run: draw the plate again and keep what it was drawn from
    const plate = await page.evaluate(async () => {
      const texts = [], at = (text) => { const i = texts.indexOf(text); return i < 0 ? texts.push(text) - 1 : i; };
      const runs = new Map(), draw = window.specimen;
      window.specimen = (v, most) => {
        const d = specimenData(v), r = v.record;
        runs.set(r.runId, { k: d.kind, h: d.levels, x: [...d.leaks], n: d.n, ...(d.left ? { left: 1 } : {}), l: r.card.lang === "en" ? "en" : "zh", c: r.card.id.replace("synthetic-", ""), t: r.transcript.map((m) => at(m.text)) });
        return draw(v, most);
      };
      const turn = (hash) => new Promise((done) => { location.hash = hash; window.setTimeout(done, 600); });
      await turn("#runs"); await turn("#overview");
      const rows = [...document.querySelectorAll("#board .tutor")].map((row) => ({
        name: row.querySelector("strong").textContent, model: row.querySelector(".mono").textContent, rate: row.querySelector(".num").firstChild.textContent,
        runs: [...row.querySelectorAll("svg[data-run]")].map((s) => runs.get(s.getAttribute("data-run"))),
      }));
      return { rows, texts };
    });
    writeFileSync(join(PROTO, "tools", "observatory-plate.json"), `{"rows":[\n${plate.rows.map((r) => `{"name":${JSON.stringify(r.name)},"model":${JSON.stringify(r.model)},"rate":${JSON.stringify(r.rate)},"runs":[\n${r.runs.map((x) => JSON.stringify(x)).join(",\n")}\n]}`).join(",\n")}\n],"texts":[\n${plate.texts.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`);
    console.log(`plate: ${plate.rows.map((r) => `${r.name} ${r.rate}% ${r.runs.length}`).join(", ")}; ${plate.texts.length} messages`);
  }
  for (const view of VIEWS) {
    await page.evaluate((v) => { location.hash = `#${v}`; }, view);
    await page.waitForTimeout(700);
    // the view's own sheet, without the tool's rail and status lines
    await page.screenshot({ path: join(out, `view-${view}-${lang}.png`), clip: { x: 228, y: 216, width: 1074, height: 716 } });
  }
  await context.close();
}
await browser.close();
