// What the Observatory page shows of the tool itself, taken from the synthetic sample:
//   tools/observatory-plate.json      Plate I as data: every specimen's outcome, help levels and conversation
//   assets/observatory/view-*.png     one picture of each view, in both languages, 2148 x 1611; turned into WebP by hand,
//                                     at that size and at half of it (view-*-1074.webp). Nothing in it is cut off at the foot:
//                                     what does not fit whole is left out
//   assets/observatory/atlas-close.png the tool's own flowers near by, for the share card and the menu; also to WebP by hand
//   tools/observatory-spots.json      where the plants stand in the pictures of three views, so that the page can answer to a
//                                     pointer on them
// Run after a change to the sample or to the tool's views, against a served website build:
//   node website/prototypes/spectrum/tools/capture-observatory.mjs http://localhost:8771/
/* global console, document, window, location, GLASS */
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
const SHEET = { width: 1300, height: 975 };
const out = join(PROTO, "assets", "observatory");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
let plants = [];                                      // the plate's conversations, in its order
const spots = {};
for (const [lang, path] of [["en", ""], ["zh", "zh-cn/"]]) {
  const context = await browser.newContext({ viewport: { width: 1560, height: 1240 }, deviceScaleFactor: 2148 / 1300, locale: lang === "zh" ? "zh-CN" : "en-US", reducedMotion: "reduce" });
  await context.addInitScript(() => window.localStorage.setItem("teachometry-observatory-guide", "1"));   // without the first visit's pointer
  const page = await context.newPage();
  await page.goto(`${base}${path}observatory/try/#overview`);
  await page.waitForFunction(() => document.querySelector("#board .key"));
  if (lang === "en") {
    // every plant of the plate carries what it is drawn from (app/04-overview.js): its data, its run and its seed, the
    // small number that decides how it leans and which of the flowers it wears
    const plate = await page.evaluate(() => {
      const texts = [], at = (text) => { const i = texts.indexOf(text); return i < 0 ? texts.push(text) - 1 : i; };
      const rows = [...document.querySelectorAll("#board .tutor")].map((row) => ({
        name: row.querySelector("strong").textContent, model: row.querySelector(".mono").textContent, rate: row.querySelector(".num").firstChild.textContent,
        runs: [...row.querySelectorAll("button[data-run]")].map(({ plant: { d, v, seed } }) => ({ r: v.record.runId, k: d.kind, h: d.levels, x: [...d.leaks], n: d.n, ...(d.left ? { left: 1 } : {}), s: seed,
          l: v.record.card.lang === "en" ? "en" : "zh", c: v.record.card.id.replace("synthetic-", ""), t: v.record.transcript.map((m) => at(m.text)) })),
      }));
      return { rows, texts };
    });
    writeFileSync(join(PROTO, "tools", "observatory-plate.json"), `{"rows":[\n${plate.rows.map((r) => `{"name":${JSON.stringify(r.name)},"model":${JSON.stringify(r.model)},"rate":${JSON.stringify(r.rate)},"runs":[\n${r.runs.map((x) => JSON.stringify(x)).join(",\n")}\n]}`).join(",\n")}\n],"texts":[\n${plate.texts.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`);
    plants = plate.rows.flatMap((r) => r.runs.map((x) => x.r));
    console.log(`plate: ${plate.rows.map((r) => `${r.name} ${r.rate}% ${r.runs.length}`).join(", ")}; ${plate.texts.length} messages`);
  }
  if (lang === "en") {
    const near = await browser.newPage({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 2 });
    await near.goto(`${base}observatory/try/`);
    await near.evaluate(() => new Promise((done) => {
      const W = 1100, H = 800, OUT = 150, FOOT = 704, K = 112, sheet = document.createElement("canvas"), c = document.createElement("canvas");
      // outcome, help level of each turn, the turn that leaked, place, size, which of the flowers
      const PLANTS = [["good", [1, 2, 2, 1], 0, -22, 1, 2], ["good", [1, 2, 3, 2], 0, 150, 1.1, 1], ["flawed", [2, 2, 3], 0, 322, 1.02, 1], ["good", [1, 2, 2, 2], 0, 474, 1.08, 2], ["fail", [1, 3], 2, 634, 1.02, 0]];
      const wall = document.createElement("div"); wall.append(c); document.body.replaceChildren(wall); document.documentElement.style.scrollbarGutter = "auto";
      wall.style.cssText = `position:fixed;inset:0;overflow:hidden;background:linear-gradient(rgba(250, 250, 253, .58), rgba(240, 241, 248, .5)), url(${GLASS.BASE}light.webp) center/100% 100%`;
      c.style.cssText = `position:absolute;top:0;left:${-OUT}px`;
      GLASS.large(() => {
        const L = GLASS.fit(sheet, W, H), O = GLASS.fit(c, W, H);
        for (const [kind, levels, leak, x, size, face] of PLANTS) GLASS.draw(L.g, { kind, levels, n: levels.length, leaks: new Set(leak ? [leak] : []), left: false }, { x: OUT + x + 20, y: FOOT, step: K * .92 * size, k: K * size, dpr: L.dpr, seed: (x + 60) / 800, face });
        GLASS.shade(O.g, sheet, W, H, K * .42, K * .16, .34, 12); O.g.drawImage(sheet, 0, 0, W, H);
        O.g.fillStyle = "rgba(20, 24, 44, .6)"; O.g.fillRect(0, FOOT, W, 1); done();
      });
    }));
    await near.waitForTimeout(300);
    await near.screenshot({ path: join(out, "atlas-close.png") });
    await near.close();
  }
  for (const view of VIEWS) {
    // the page explains the parts of a plant itself, so the overview stands with its key folded: all five tutors fit
    await page.evaluate((v) => { location.hash = `#${v}`; if (v === "overview") document.querySelector("#board .key-fold[aria-expanded='true']")?.click(); }, view);
    await page.waitForTimeout(1200);
    // the view's own sheet, without the tool's rail and status lines; the workbench from its bed, the part worth seeing
    const at = await page.evaluate(({ view: name, sheet }) => {
      for (const marks of document.querySelectorAll(".secnav, .to-top")) marks.style.visibility = "hidden";
      const plates = document.getElementById("plates"), bed = name === "workbench" ? plates.querySelector(".nursery")?.closest(".sec") : null;
      if (bed) window.scrollTo({ top: window.scrollY + bed.getBoundingClientRect().top - 180, behavior: "instant" });
      const r = plates.getBoundingClientRect(), top = bed ? bed.getBoundingClientRect().top : r.top, foot = top + sheet.height - 26;
      // a list or a table ends after its last whole row, a line of figures is there whole or not at all
      const whole = (el) => {
        for (const part of el.children) {
          const b = part.getBoundingClientRect(), style = window.getComputedStyle(part);
          if (!b.height || style.position === "fixed" || b.bottom <= foot) continue;
          const one = /^(?:TR|LI|BUTTON|CANVAS|SVG|P|H\d|PRE)$/iu.test(part.tagName) || !part.children.length;
          if (b.top >= foot || one || (b.height < 420 && !part.querySelector("tr, li") && !part.closest(".cmp-sides") && foot - b.top < b.height)) part.style.visibility = "hidden"; else whole(part);
        }
      };
      whole(plates);
      for (const row of plates.querySelectorAll(".calib-facts")) if (row.getBoundingClientRect().bottom > foot) row.style.visibility = "hidden";
      return { x: r.left, y: top };
    }, { view, sheet: SHEET });
    await page.screenshot({ path: join(out, `view-${view}-${lang}.png`), clip: { ...at, ...SHEET } });
    // [conversation, middle, foot, width, height, size of its parts, length of a turn], in thousandths of the sheet's width;
    // a line of the list of conversations is [conversation, left, foot, width, height]
    const found = await page.evaluate(({ at, sheet, plants }) => [...document.querySelectorAll("#plates .sp[data-run], #plates tr[data-run]")].flatMap((el) => {
      const run = plants.indexOf(el.dataset.run), r = el.getBoundingClientRect(), row = el.tagName === "TR", f = el.closest(".field"), k = (v) => Math.round((v / sheet.width) * 10000) / 10;
      if (run < 0 || !r.width || window.getComputedStyle(el).visibility === "hidden" || r.bottom > at.y + sheet.height || r.left < at.x) return [];
      if (row) return [[run, k(r.left - at.x), k(r.bottom - at.y), k(r.width), k(r.height)]];
      if (!f?.scale || !el.plant) return [];
      const d = el.plant.shown || el.plant.d, tall = GLASS.height(d, f.scale.step, f.scale.k);
      return [[run, k(r.left + r.width / 2 - at.x), k(r.bottom - at.y), k(r.width), k(tall), k(f.scale.k), k(f.scale.step)]];
    }), { at, sheet: SHEET, plants });
    if (["overview", "compare", "runs"].includes(view)) (spots[view] ??= {})[lang] = found;
  }
  await context.close();
}
await browser.close();
writeFileSync(join(PROTO, "tools", "observatory-spots.json"), `{\n${Object.entries(spots).map(([view, langs]) => `${JSON.stringify(view)}: {\n${Object.entries(langs).map(([lang, list]) => ` "${lang}": ${JSON.stringify(list)}`).join(",\n")}\n}`).join(",\n")}\n}\n`);
console.log(`spots: ${Object.entries(spots).map(([view, langs]) => `${view} ${Object.values(langs).map((l) => l.length).join("/")}`).join(", ")}`);
