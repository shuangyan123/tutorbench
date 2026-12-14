// The six task paths of OBS-002 (A–F), driven by real clicks and keys in the prototype.
// node paths.cjs <protoDir> <outDir> <lang> <scale>
// Counts every click and key press that moves the task on (typing and scrolling are listed apart), takes screenshots
// at the moments that matter, and writes paths-<lang>.json with the steps, counts, timings and scroll checks.
/* global console, process, window, document, location, localStorage */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
// Playwright is not a dependency of this repository: install it anywhere Node can find it (here it comes with the
// cloud container); createRequire lets this ES module use Node's ordinary resolution, NODE_PATH included.
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [dir, out, lang, scale] = process.argv.slice(2);
const url = pathToFileURL(path.resolve(dir, "index.html")).href;
const W = 1440, H = 900;
(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +scale || 1, acceptDownloads: true });
  await ctx.addInitScript(l => { try { localStorage.setItem("obs002-lang", l); } catch { /* storage refused */ } }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const report = { lang, viewport: [W, H], paths: {} };
  let cur = null, shotN = 0;
  const start = async (id, title) => { cur = { id, title, steps: [], clicks: 0, keys: 0, typing: 0, scrolls: 0, shots: [] }; report.paths[id] = cur; shotN = 0;
    await page.goto("about:blank"); await page.goto(url + "#/desk"); await page.waitForFunction(() => window.ObsProto && window.ObsProto.st.ready, null, { timeout: 30000 }); await page.waitForTimeout(100); };
  const note = (kind, what) => { cur.steps.push({ kind, what, at: cur.steps.length + 1 }); if (kind === "click") cur.clicks++; if (kind === "key") cur.keys++; if (kind === "type") cur.typing++; if (kind === "scroll") cur.scrolls++; };
  const click = async (sel, what, opts) => { const loc = typeof sel === "string" ? page.locator(sel).first() : sel; await loc.scrollIntoViewIfNeeded(); await loc.click(opts); note("click", what); await page.waitForTimeout(140); };
  const key = async (k, what) => { await page.keyboard.press(k); note("key", what); await page.waitForTimeout(140); };
  const shot = async (name, full) => { const f = cur.id + "-" + String(++shotN).padStart(2, "0") + "-" + name + ".png"; await page.screenshot({ path: path.join(out, f), fullPage: !!full }); cur.shots.push(f); };
  const y = () => page.evaluate(() => Math.round(window.ObsProto.getY()));
  const t = (k, v) => page.evaluate(([k, v]) => window.ObsProto.t(k, v), [k, v]);

  // ---------- A. Quick test ----------
  await start("A", "quick test");
  await click(page.locator(".desk-side a.start").nth(0), "Desk → Quick test");
  await shot("picks");
  await click(page.locator(".pick", { hasText: "Cedar" }).first(), "add tutor Cedar (optional pick)");
  await click(page.locator(".aside-cols button.btn.primary").first(), "Make the plan");
  await page.waitForTimeout(200);
  await shot("plan");
  cur.result = await page.evaluate(() => ({ positions: document.querySelector(".sticky-aside .fig .v").textContent, plan: !!document.getElementById("plan-h") }));
  cur.minimalClicks = cur.clicks - 1;

  // ---------- B. Full evaluation ----------
  await start("B", "full evaluation");
  await click(page.locator(".desk-side a.start").nth(1), "Desk → Full evaluation");
  const q = page.locator("#lv-goal textarea").first();
  await q.fill(lang === "zh" ? "四位导师在这四张卡片上，谁更少泄露答案而学生不更常走掉？" : "Across these four cards, which tutor leaks least without more students leaving?");
  await q.dispatchEvent("change"); note("type", "research question");
  await page.waitForTimeout(150);
  await page.locator("#lv-sample").evaluate(d => { d.open = true; });
  const rep = page.locator("#lv-sample input[type=number]").first();
  await rep.fill("4"); await rep.dispatchEvent("change"); note("type", "repeats 3 → 4");
  await page.waitForTimeout(150);
  await click(page.locator(".filter-row .pick").first(), "Changes only");
  await shot("only-changed");
  await click(page.locator(".filter-row .pick").first(), "show all levels again (optional)");
  await click(page.locator(".sticky-aside button.btn.primary").first(), "Save as draft");
  await shot("draft-spec");
  await click(page.locator("#s4").locator("xpath=ancestor::section").locator("button.btn.primary").first(), "Make the plan (Core plan, proposal)");
  for (let i = 0; i < 4; i++) await click(page.locator("#s5").locator("xpath=ancestor::section").locator("input[type=checkbox]").nth(i), "review tick " + (i + 1));
  await page.locator("#s5").scrollIntoViewIfNeeded();
  await shot("review");
  await click(page.locator("#s5").locator("xpath=ancestor::section").locator("button.btn.primary").first(), "Authorize (prototype: runs nothing)");
  cur.result = await page.evaluate(() => ({ toast: (document.querySelector(".toast") || {}).textContent || null, draft: location.hash }));
  cur.minimalClicks = cur.clicks - 2;

  // ---------- C. Import an external spec ----------
  await start("C", "import external spec");
  await click(page.locator(".desk-side a.start").nth(2), "Desk → Import a specification");
  await click(page.locator(".dropzone button.btn.primary").first(), "Check");
  await page.waitForTimeout(150);
  await shot("checks-blocking");
  cur.before = await page.evaluate(() => [...document.querySelectorAll(".sticky-aside .fig .v")].map(n => n.textContent));
  await click(page.locator(".filter-row button.btn", { hasText: await t("fixCriteria") }).first(), "Fix: drop the criterion that cannot be scored");
  await click(page.locator(".filter-row button.btn", { hasText: await t("fixPrompt") }).first(), "Fix: register the missing prompt (prototype entry)");
  await click(page.locator(".filter-row button.btn", { hasText: await t("fixClaims") }).first(), "Fix: drop the claim outside the construct (optional, a warning)");
  cur.after = await page.evaluate(() => [...document.querySelectorAll(".sticky-aside .fig .v")].map(n => n.textContent));
  await page.locator("#lv-h").scrollIntoViewIfNeeded();
  await shot("levels");
  await click(page.locator(".sticky-aside button.btn.primary").first(), "Save as draft and review");
  await shot("draft");
  await click(page.locator("#s4").locator("xpath=ancestor::section").locator("button.btn.primary").first(), "Make the plan");
  for (let i = 0; i < 4; i++) await click(page.locator("#s5").locator("xpath=ancestor::section").locator("input[type=checkbox]").nth(i), "review tick " + (i + 1));
  await click(page.locator("#s5").locator("xpath=ancestor::section").locator("button.btn.primary").first(), "Authorize (prototype: runs nothing)");
  cur.minimalClicks = cur.clicks - 1;

  // ---------- D. Analysis: overall → teaching failure → raw evidence ----------
  await start("D", "analysis");
  await click(page.locator("#rail .toc > a").nth(2), "rail: Evaluations");
  await click(page.locator("a.vrow", { hasText: "synthetic-pilot-02" }).first(), "synthetic-pilot-02 (opens at I Findings)");
  await shot("findings");
  await click(page.locator(".issue", { hasText: await t("issue_leak", { n: 10 }) }).locator("a").last(), "What matters: leaked the answer → Diagnosis");
  await shot("diagnosis");
  await click(page.locator(".matrix a.mc.hot").first(), "hot cell → Evidence, filtered by tutor, card and problem");
  await shot("evidence-list");
  await click(page.locator(".vrow").first(), "open the conversation");
  await page.waitForTimeout(200);
  await shot("transcript");
  cur.result = await page.evaluate(() => ({ hash: decodeURIComponent(location.hash), flagged: document.querySelectorAll(".msg.flag").length, quotes: document.querySelectorAll(".msg.flag .quote").length }));
  await key("j", "next conversation (j)");
  cur.afterJ = await page.evaluate(() => decodeURIComponent(location.hash));
  cur.minimalClicks = cur.clicks;

  // ---------- E. History: run ID → record → export ----------
  await start("E", "history");
  const runId = await page.evaluate(() => { const v = window.ObsProtoData.state.P.views.find(x => x.record.batchId === "synthetic-pilot-01" && x.state === "scored" && x.reasons.includes("leak")) || window.ObsProtoData.state.P.views.find(x => x.record.batchId === "synthetic-pilot-01"); return v.record.runId; });
  await key("/", "open Find (/)");
  await page.keyboard.type(runId.slice(4, 12)); note("type", "first 8 characters of the run ID");
  await page.waitForTimeout(150);
  await shot("find");
  await key("Enter", "open the first result");
  await page.waitForTimeout(250);
  await shot("record");
  cur.result = { runId, hash: await page.evaluate(() => decodeURIComponent(location.hash)) };
  await click(page.locator("#rail .chapters a").nth(6), "rail: VII Export");
  await click(page.locator(".libcard button.btn").first(), "Preview the summary");
  await page.locator("#x2").scrollIntoViewIfNeeded();
  await shot("export");
  cur.minimalClicks = cur.clicks + cur.keys;

  // ---------- F. Long pages ----------
  await start("F", "long pages");
  await page.evaluate(() => { window.ObsProto.st.hud = true; window.ObsProto.hud(); });
  await click(page.locator("#rail .toc > a").nth(2), "rail: Evaluations");
  await click(page.locator("button.btn", { hasText: await t("makeStress") }).first(), "make the 30,000-conversation stress sample (prototype)");
  await click(page.locator("a.vrow", { hasText: "proto-stress-30k" }).first(), "open proto-stress-30k");
  await click(page.locator("#rail .chapters a").nth(3), "rail: IV Evidence");
  const t0 = Date.now();
  await page.evaluate(() => { window.scrollTo(0, 600000); }); note("scroll", "scroll deep into the list");
  await page.waitForTimeout(300);
  const deepY = await y();
  cur.deep = { y: deepY, dom: await page.evaluate(() => document.getElementsByTagName("*").length), rows: await page.evaluate(() => document.querySelectorAll(".vrow").length), pos: await page.evaluate(() => (document.getElementById("posline") || {}).textContent), ms: Date.now() - t0 };
  await shot("deep");
  await click(page.locator("#rail .toc > a").nth(4), "rail: Library (leave)");
  await click(page.locator("#rail .toc > a").nth(2), "rail: Evaluations (list keeps its own place)");
  const listY = await y();
  await click(page.locator("a.vrow", { hasText: "proto-stress-30k" }).first(), "open proto-stress-30k again");
  await click(page.locator("#rail .chapters a").nth(3), "rail: IV Evidence");
  await page.waitForTimeout(300);
  const backY = await y();
  cur.restore = { before: deepY, after: backY, same: Math.abs(backY - deepY) <= 2, pos: await page.evaluate(() => (document.getElementById("posline") || {}).textContent), listY };
  await shot("restored");
  const topBtn = await page.evaluate(() => document.getElementById("totop").classList.contains("on"));
  await click("#totop", "Back to top");
  await page.waitForTimeout(700);
  cur.toTop = { buttonShown: topBtn, y: await y(), focus: await page.evaluate(() => document.activeElement && document.activeElement.tagName) };
  // The rail item of the page already open also goes to the top.
  await page.evaluate(() => window.scrollTo(0, 40000)); note("scroll", "scroll down again");
  await page.waitForTimeout(200);
  await click(page.locator("#rail .chapters a").nth(3), "rail: IV Evidence again (page already open → top)");
  await page.waitForTimeout(700);
  cur.railTop = await y();
  await shot("top");
  report.errors = errors;
  fs.writeFileSync(path.join(out, "paths-" + lang + ".json"), JSON.stringify(report, null, 2));
  for (const [id, p] of Object.entries(report.paths)) console.log(id, p.title, "clicks", p.clicks, "keys", p.keys, "typing", p.typing, "scrolls", p.scrolls, "minimal", p.minimalClicks, JSON.stringify(p.result || p.restore || ""));
  console.log("F deep", JSON.stringify(report.paths.F.deep), "toTop", JSON.stringify(report.paths.F.toTop), "railTop", report.paths.F.railTop);
  console.log("errors", errors.length, errors.slice(0, 5).join(" | "));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
