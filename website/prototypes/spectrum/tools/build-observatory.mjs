// Builds the Observatory pages of the Spectrum site, in English and 简体中文 on one page each:
//   observatory/index.html      what the Observatory is, how to read it, and how to run it locally
//   observatory/try/index.html  the Observatory itself (tools/premium-dashboard/index.html) in demo mode
// The copy is OBSERVATORY in src/site/pages/observatory.ts; every English string is looked up in the live
// SITE_ZH_CN_COPY, so a string without its Chinese fails the build.
//
// The tool page is the tool's own index.html, changed only where the site needs it: the site's head (title,
// description, noindex), its language rule (one address per language), a slim bar back to the site, Chinese and
// English for the few words the page shows before its scripts run, and no dark theme (the site is light only). It
// switches the tool to demo mode, so it opens on the synthetic sample, read-only. Its scripts and samples are not
// copied here: the website build copies them from tools/premium-dashboard (src/cli/website-build.ts), and the site's
// security policy for this page allows no connection at all (src/cli/security-policy.ts).
//
// The pictures (assets/observatory/) are the tool's own drawings of the synthetic sample, shot from the published page:
//   node website/prototypes/spectrum/tools/capture-observatory.mjs <address of the served website build>
// usage (from the repo root, after `npm run build`):
//   node website/prototypes/spectrum/tools/build-observatory.mjs [--check]
/* global console, URL */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import vm from "node:vm";
import { PROTO, REPO, esc, Z, bi, biE, biP, biPE, frame, fromRepo, ops } from "./site-kit.mjs";

const { OBSERVATORY: C, OBSERVATORY_README } = await fromRepo("dist/src/site/pages/observatory.js");
const { pageHtml, withoutSampleScripts } = await fromRepo("tools/premium-dashboard/demo-page.mjs");
const TOOL = join(REPO, "tools", "premium-dashboard");

const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
const OUT_ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>`;
const BACK = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>`;
/** a heading in two lines, the second in the section's ink (in Chinese the two run on) */
const head2 = (lead, accent) => bi(`${esc(lead)}<br>${esc(accent)}`, `${esc(Z(lead))}<wbr>${esc(Z(accent))}`);

/* ---- Plate I: every conversation of the synthetic sample. observatory.js draws the plants with the tool's own
   script and flowers (tools/premium-dashboard/look/glass.js); the line drawings here stand in for them where scripts are
   off or the flowers cannot be loaded. The data is captured by tools/capture-observatory.mjs. */
const PLATE = JSON.parse(readFileSync(join(PROTO, "tools", "observatory-plate.json"), "utf8"));
const KIND = { good: ["Good", "好"], flawed: ["Flawed", "有问题"], fail: ["Fail", "不合格"], needs_review: ["Needs a person", "还要人来看"] };
const CARD = { fractions: ["Comparing fractions", "比较分数"], loops: ["A loop that starts at 0", "从 0 数起的循环"], shadows: ["Long evening shadows", "傍晚的影子"], tiles: ["The next tile", "下一块砖"] };
// The rows show a long conversation with its middle left out, by the tool's own rule (GLASS.fold in look/glass.js), and no
// more turns than most of them have, so that all rows are one height; observatory.js folds the drawn plants the same way.
const SHOWN = 4;
const GLASS = vm.runInNewContext(`${readFileSync(join(TOOL, "look", "glass.js"), "utf8")}\n;GLASS`, { window: { Image: class {}, addEventListener: () => {} }, document: {}, URL });
const folded = (d) => { const f = GLASS.fold({ n: d.n, levels: d.h, leaks: new Set(d.x) }, SHOWN); return { ...d, n: f.n, h: f.levels, x: [...f.leaks], cuts: f.cuts ?? [] }; };
const STEP = 46 / 15;                         // one turn of a line drawing
const r1 = (v) => String(Math.round(v * 10) / 10);
/** one specimen, 20 wide, its foot at 60 and its box cut to it; where turns are left out the stem has a gap between two strokes */
function plant(d) {
  const top = 60 - d.n * STEP, cy = top - 4.6 - (d.left ? 3.4 : 0), k = 3.1;
  const leaf = (i) => { const y = 60 - (i + 0.5) * STEP, level = d.h ? d.h[i] : null, len = level === null ? 1.6 : 1.4 + level * 2.5; return `M10 ${r1(y)}l${r1(i % 2 ? -len : len)} ${r1(-len * 0.45)}`; };
  const all = Array.from({ length: d.n }, (_, i) => i), red = all.filter((i) => d.x.includes(i + 1)), cut = (d.cuts ?? []).map((i) => 60 - i * STEP);
  const head = { good: `<circle cx="10" cy="${r1(cy)}" r="4"/>`, flawed: `<circle class="o" cx="10" cy="${r1(cy)}" r="3.6"/><path d="M10 ${r1(cy - 3.6)}a3.6 3.6 0 0 0 0 7.2z"/>`, fail: `<path class="x" d="M${10 - k} ${r1(cy - k)}l${2 * k} ${2 * k}m0 ${-2 * k}l${-2 * k} ${2 * k}"/>`, needs_review: `<circle class="d" cx="10" cy="${r1(cy)}" r="3.7"/>` }[d.k];
  return `<svg class="line" viewBox="0 ${r1(top - 12.6)} 20 ${r1(72.6 - top)}" aria-hidden="true"><path d="M10 60V${cut.map((y) => `${r1(y + 0.6)}m-1.4 .3l2.8 -.6M10 ${r1(y - 0.6)}m-1.4 .3l2.8 -.6M10 ${r1(y - 0.6)}V`).join("")}${r1(top)}${all.filter((i) => !red.includes(i)).map(leaf).join("")}"/>${red.length ? `<path class="x" d="${red.map(leaf).join("")}"/>` : ""}${head}</svg>`;
}
// how tall a plant stands, in units of --k, the size of its parts (observatory.css): two thirds of a unit a turn, as in the
// tool (glassFields in app/04-overview.js), and the flower
const tall = (d) => r1(d.n * 0.66 + (d.left ? 0.4 : 1.45));
// where the plants stand in the pictures of the views, so that they can be pointed at there (observatory.js)
const SPOTS = JSON.parse(readFileSync(join(PROTO, "tools", "observatory-spots.json"), "utf8"));
const RUNS = PLATE.rows.flatMap((row) => row.runs.map((d) => ({ ...d, who: row.name })));
const WAITING = RUNS.filter((d) => d.k === "needs_review");
// the conversation the page opens on, one in each language: the student asks to be told, and is
const START = ["en", "zh"].map((lang) => RUNS.findIndex((d) => d.l === lang && d.c === "loops" && d.x.length && d.n === 2));
if (START.includes(-1)) throw new Error("the sample no longer holds the conversation the page opens on");
const plateRows = () => {
  let at = -1;
  return PLATE.rows.map((row) => `<li><p><b>${esc(row.rate)}<small>%</small></b><span>${esc(row.name.replace(" (synthetic)", ""))}</span></p><div class="ob-field" role="group" style="--n:${row.runs.filter((d) => d.k !== "needs_review").length};--w:${row.runs.filter((d) => d.k === "needs_review").length}" aria-label="${esc(row.name)}">${row.runs.map((d) => { at += 1; return `<button type="button" class="${d.k}" style="--t:${tall(folded(d))}" data-run="${at}" tabindex="-1" aria-label="${KIND[d.k][0]}, ${esc(CARD[d.c][0])}, ${d.n} turns" data-aria-label-en="${KIND[d.k][0]}, ${esc(CARD[d.c][0])}, ${d.n} turns" data-aria-label-zh="${KIND[d.k][1]}，${esc(CARD[d.c][1])}，${d.n} 轮">${plant(folded(d))}</button>`; }).join("")}</div></li>`).join("\n          ");
};

// the four ways a flower can stand, each with its word: in the key, and under the plate, where a word lights its plants
const headOf = (kind, [en, zh]) => `<canvas data-head="${kind}" aria-hidden="true"></canvas>${bi(esc(en), esc(zh))}`;
const HEADS = `<span class="ob-heads">${Object.entries(KIND).map(([kind, words]) => `<span>${headOf(kind, words)}</span>`).join("")}</span>`;
const HEAD_KEYS = `<span class="ob-heads" role="group" aria-label="Light the plants that ended this way" data-aria-label-en="Light the plants that ended this way" data-aria-label-zh="只点亮这一种结局的花">${Object.entries(KIND).map(([kind, words]) => `<button type="button" data-kind="${kind}" aria-pressed="false">${headOf(kind, words)}<small>${RUNS.filter((d) => d.k === kind).length}</small></button>`).join("")}</span>`;
// a waiting conversation, in one line: its card, its tutor and how long it is
const about = (d, i) => `${CARD[d.c][i]} · ${d.who.replace(" (synthetic)", "")} · ${d.n} ${i ? "轮" : d.n === 1 ? "turn" : "turns"}`;

// a window of card, a folder that goes down into it, and the window's front over both (render/windowbox.py)
const windowPicture = (name, more = "") => `<img class="ob-pane${more}" src="../assets/observatory/${name}-900.webp" srcset="../assets/observatory/${name}-900.webp 900w, ../assets/observatory/${name}.webp 1700w" sizes="(max-width: 960px) 92vw, 46vw" width="1700" height="1700" alt="" loading="lazy" decoding="async">`;

const VIEW = ["overview", "calibration", "compare", "runs", "checks", "instruments", "workbench"];
// the wide column of the views (observatory.css .ob-view-list); the whole width on a phone
const VIEW_SIZES = "(max-width: 760px) 185vw, (max-width: 1499px) 62vw, 50vw";
// On a phone a card shows only the part of its sheet that says most, large enough to read: how many times the card's width
// the sheet is, and the point of the sheet (in parts of its width and height) that lies in the card's corner.
const CORNER = { overview: [2.3, 0.215, 0.405], calibration: [2.15, 0.02, 0.25], compare: [2.1, 0.02, 0.24], runs: [2.6, 0.6, 0.35], checks: [2, 0.025, 0.14], instruments: [2.6, 0.015, 0.18], workbench: [2.1, 0.02, 0.322] };
const partOf = (key) => { const [zoom, x, y] = CORNER[key]; return `--zoom:${Math.round(zoom * 100)}%;--x:${-Math.round(x * zoom * 1000) / 10}%;--y:${-Math.round((y * zoom * 0.75) / 0.92 * 1000) / 10}%`; };
const viewPicture = (key, name) => ["en", "zh"].map((lang) => `<img class="${lang}"${lang === "zh" ? ' lang="zh-CN"' : ""} src="../assets/observatory/view-${key}-${lang}.webp" srcset="../assets/observatory/view-${key}-${lang}-1074.webp 1074w, ../assets/observatory/view-${key}-${lang}.webp 2148w" sizes="${VIEW_SIZES}" width="2148" height="1611" alt="${esc(lang === "en" ? `The view “${name}”, opened on the synthetic sample.` : `「${Z(name)}」视图，打开的是合成示例。`)}" loading="lazy" decoding="async">`).join("");

// a step of "on your computer" that the reader has done: the page keeps it, in this browser only (observatory.js)
let steps = 0;
const stepDone = () => { steps += 1; return `<button type="button" class="ob-done" data-step="${steps}" aria-pressed="false" aria-label="Step ${steps} is done" data-aria-label-en="Step ${steps} is done" data-aria-label-zh="第 ${steps} 步做完了">${bi("Done", "做完了")}</button>`; };

/* ------------------------------------------------------------------ the page about it */

function aboutPage() {
  const h = C.hero;
  const PART = ["head", "stem", "leaf", "red"];
  // the specimen of the key: a stem of seven turns, a red leaf at the third, a dry head (in the line drawing, a cross)
  const key = { k: "fail", h: [1, 2, 3, 2, 1, 1, 0], x: [3], n: 7 }, gap = 46 / 7, turnY = (i) => 60 - (i + 0.5) * gap;
  const keyLeaf = (i) => { const len = 1.4 + key.h[i] * 2.5; return `M10 ${r1(turnY(i))}l${r1(i % 2 ? -len : len)} ${r1(-len * 0.45)}`; };
  const drawing = `<canvas class="ob-plant" data-key-plant='${JSON.stringify({ ...key, s: 0.62 })}' aria-hidden="true"></canvas><svg class="ob-drawing line" viewBox="-2 1 24 61" role="img" aria-label="${esc(C.read.alt)}" data-aria-label-en="${esc(C.read.alt)}" data-aria-label-zh="${esc(Z(C.read.alt))}">
        <path class="ground" d="M-2 60h24"/>
        <g data-part="stem"><path d="M10 60V14"/>${key.h.map((_, i) => `<circle cx="10" cy="${r1(turnY(i))}" r=".55"/>`).join("")}</g>
        <g data-part="leaf"><path d="${key.h.map((_, i) => (i === 2 ? "" : keyLeaf(i))).join("")}"/></g>
        <g data-part="red" class="x"><path d="${keyLeaf(2)}"/></g>
        <g data-part="head" class="x"><path d="M6.9 6.3l6.2 6.2m0-6.2l-6.2 6.2"/></g>
      </svg>`;
  const body = `<main id="main" class="ob">
  <header class="ob-open" data-plate>
    <div class="wrap ob-open-g" style="--rows:${PLATE.rows.length};--most:${Math.max(...PLATE.rows.map((row) => row.runs.length + (row.runs.some((d) => d.k === "needs_review") ? 0.6 : 0)))};--tall:${Math.max(...RUNS.map((d) => tall(folded(d))))}">
      <div class="ob-open-t">
        <h1 class="ob-title zh-keep" id="observatory-title">${bi(`${esc(h.titleLead)}<br>${esc(h.titleAccent)}`, `${esc(Z(h.titleLead))}<br>${esc(Z(h.titleAccent))}`)}</h1>
        ${biPE("p", "ob-lede", h.lede)}
        <p class="cx-actions"><a class="cta cta-ink" href="try/index.html#overview">${biE(h.primary)} ${ARROW}</a><a class="text-link" href="#local">${biE(h.secondary)}</a></p>
        <i class="ob-float" aria-hidden="true"></i>
      </div>
      <div class="ob-one" data-one aria-live="polite">${START.map((n, i) => `<div class="${["en", "zh"][i]} ob-big" data-run="${n}"${i ? ' lang="zh-CN"' : ""}><div class="ob-stand">${plant(RUNS[n])}</div><div><p class="ob-who"><b>${KIND[RUNS[n].k][i]}</b> ${esc(CARD[RUNS[n].c][i])}</p><ol>${RUNS[n].t.map((t, k) => `<li${k % 2 ? ' class="tutor"' : ""}>${esc(PLATE.texts[t])}</li>`).join("")}</ol></div></div>`).join("")}</div>
      <figure class="ob-plate1">
        <p class="ob-cols"><span>${bi("Passed", "通过率")}</span><span>${bi("Tutor", "导师")}</span><span>${bi("One flower is one conversation", "一株花是一段对话")}</span></p>
        <ol>
          ${plateRows()}
        </ol>
        <figcaption>${HEAD_KEYS}<span>${bi(`${esc(h.caption)} The number at a gap counts all the turns of a long conversation. `, `${esc(Z(h.caption))}长对话收起了中间几轮，缺口旁的数字是总轮数。`)}<span class="by-mouse">${bi("Point at a plant to hear its conversation; press it to read the whole.", "指到一株，看它是哪一段对话；点开读完整段。")}</span><span class="by-hand">${bi("Touch a plant to hear its conversation.", "点一株，看它是哪一段对话。")}</span></span></figcaption>
      </figure>
    </div>
    <script type="application/json" data-plate-data>${JSON.stringify({ kind: KIND, card: CARD, texts: PLATE.texts, runs: RUNS.map((d) => ({ r: d.r, k: d.k, h: d.h, x: d.x, n: d.n, ...(d.left ? { left: 1 } : {}), s: d.s, c: d.c, l: d.l, w: d.who, t: d.t })) }).replaceAll("<", "\\u003c")}</script>
  </header>

  <section class="ob-read" id="read" aria-labelledby="read-title" data-key>
    <div class="wrap ob-read-g">
      <svg class="ob-lines" aria-hidden="true"></svg>
      <div class="ob-read-d">${drawing}</div>
      <div>
        <h2 id="read-title" class="jx-h2 zh-keep">${head2(C.read.titleLead, C.read.titleAccent)}</h2>
        ${biPE("p", "jx-p", C.read.intro)}
        <dl class="ob-parts">${C.read.parts.map(([term, text], i) => `<div data-for="${PART[i]}"${i === 3 ? ' class="ob-red"' : ""}><dt>${biE(term)}</dt><dd>${biE(text)}${i ? "" : HEADS}</dd></div>`).join("")}</dl>
      </div>
    </div>
  </section>

  <section class="ob-views" id="views" aria-labelledby="views-title">
    <div class="wrap">
      <h2 id="views-title" class="jx-h2 zh-keep">${head2(C.views.titleLead, C.views.titleAccent)}</h2>
      <ol class="ob-view-list" data-views>${C.views.items.map(([name, text, ask], i) => `<li${i ? "" : " data-on"} style="--i:${i}"><span class="ob-nth" aria-hidden="true">${i + 1} / ${VIEW.length}</span><h3><a href="try/index.html#${VIEW[i]}">${biE(name)}</a></h3>${biPE("p", "ob-ask", ask)}${biPE("p", "ob-says", text)}<figure style="${partOf(VIEW[i])}"><a href="try/index.html#${VIEW[i]}" tabindex="-1">${viewPicture(VIEW[i], name)}<span class="ob-enter" aria-hidden="true">${bi("Open this view", "打开这个视图")} ${ARROW}</span></a></figure></li>`).join("\n      ")}</ol>
      <script type="application/json" data-spots>${JSON.stringify(SPOTS)}</script>
      <p class="ob-readme"><a class="text-link" href="${esc(OBSERVATORY_README)}" rel="noreferrer">${biE(C.local.readme)} ${OUT_ARROW}</a></p>
    </div>
  </section>

  <section class="wrap ob-private" aria-labelledby="private-title">
    <div>
      <h2 id="private-title" class="ob-statement zh-keep">${bi(`${esc(C.privacy.titleLead)}<br>${esc(C.privacy.titleAccent)}`, `${esc(Z(C.privacy.titleLead))}<br>${esc(Z(C.privacy.titleAccent))}`)}</h2>
      ${biPE("p", "jx-p", C.privacy.text)}
      <p class="ob-policy">${biE(C.privacy.policy)}<code>connect-src 'none'</code></p>
    </div>
    <div class="ob-window" data-window aria-hidden="true">${windowPicture("window")}<canvas></canvas>${windowPicture("window-folder", " ob-folder")}<canvas></canvas>${windowPicture("window-front")}</div>
  </section>

  <section class="wrap ob-local" id="local" aria-labelledby="local-title">
    <div class="ob-local-t">
      <h2 id="local-title" class="jx-h2 zh-keep">${head2(C.local.titleLead, C.local.titleAccent)}</h2>
      ${biPE("p", "jx-p", C.local.intro)}
      <ul class="ob-facts">${C.local.facts.map((fact) => `<li>${biE(fact)}</li>`).join("")}</ul>
    </div>
    <div>
      ${ops("ob", C.local.steps.map(([comment, lines]) => [bi(esc(comment.replace(/^# \d+\. /u, "")), esc(Z(comment).replace(/^# \d+\. ?/u, ""))), lines])).replace(/<\/button><\/li>/gu, () => `</button>${stepDone()}</li>`).replace(/(github\.com\/)([\w-]+\/)(?=[\w.-]+\.git)/gu, "$1<wbr>$2<wbr>")}
      <p class="ob-kept" data-kept aria-live="polite" hidden></p>
      ${biPE("p", "ob-note", C.local.note)}
    </div>
  </section>

  <div class="wrap"><div class="ob-page">
    <section class="ob-limits" aria-labelledby="limits-title">
      <div class="ob-press" aria-hidden="true"><canvas data-dry></canvas><i class="ob-strip"></i><i class="ob-strip"></i></div>
      <div class="ob-label">
        <h2 id="limits-title" class="jx-h2 zh-keep">${biE(C.limits.title)}</h2>
        <ul>${C.limits.items.map((item) => `<li>${biE(item)}</li>`).join("")}</ul>
      </div>
    </section>
    <section class="ob-end" aria-labelledby="ob-end-title">
      <div class="ob-wait" role="group" aria-label="The conversations that wait" data-aria-label-en="The conversations that wait" data-aria-label-zh="还在等的对话">${WAITING.map((d) => `<a href="try/index.html#overview?run=${encodeURIComponent(d.r)}" data-run="${RUNS.indexOf(d)}" aria-label="${esc(about(d, 0))}" data-aria-label-en="${esc(about(d, 0))}" data-aria-label-zh="${esc(about(d, 1))}">${plant(folded(d))}</a>`).join("")}</div>
      <p class="ob-wait-say" data-wait-say><span class="by-mouse">${bi("Point at one to see which conversation it is, and press it to read.", "指到一株，看它是哪一段对话；点开就能读。")}</span><span class="by-hand">${bi("Touch one to see which conversation it is.", "点一株，看它是哪一段对话。")}</span></p>
      <h2 id="ob-end-title" class="zh-keep">${bi(`${["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][WAITING.length] ?? WAITING.length} of these conversations still need a person.`, `这里还有&nbsp;${WAITING.length}&nbsp;段对话，<wbr>要等人来看。`)}</h2>
      <div>${biP("p", "", "The files cannot settle them. Someone has to read what was said and judge it. Try it on a reply of ours.", "文件判不了，得有人把话读完，再下判断。先拿我们的一段回复试试。")}
      <p><a class="cta cta-ink" href="../micro-review/index.html">${bi("Judge a reply", "判断一段回复")} ${ARROW}</a></p></div>
    </section>
  </div></div>
</main>`;
  return frame({ prefix: "../", title: C.title, titleZh: Z(C.title), description: C.description, body, current: "observatory", css: ["journal.css", "observatory.css"], scripts: ["observatory/try/look/glass.js", "observatory.js"] });
}

/* ------------------------------------------------------------------ the tool itself */

/** The words the tool shows before its scripts run, in both languages, from its own word list (app/01-words.js). */
function toolWords() {
  const context = {};
  return vm.runInNewContext(`${readFileSync(join(TOOL, "app", "01-words.js"), "utf8")}\n;T`, context);
}

/** Removes a CSS block that starts at `start` (its braces balanced), or fails if it is not there. */
function dropBlock(css, start) {
  const at = css.indexOf(start);
  if (at < 0) throw new Error(`the tool's page has no block ${start}`);
  let depth = 0;
  for (let i = css.indexOf("{", at); i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}" && (depth -= 1) === 0) return css.slice(0, at) + css.slice(i + 1).replace(/^\n/u, "");
  }
  throw new Error(`unbalanced block ${start}`);
}

const SITE_BAR_CSS = `
/* The site's page around the tool (build-observatory.mjs): a slim bar back to Teachometry, and the tool's dark theme left
   out (the site is light only). The language button goes to the other language's address (app/24-wiring.js). The bar
   has a fixed height above the tool's frame, so the tool's rail, as tall as the window less the bar, fits it at the top
   of the page and nothing moves when the scripts run. */
:root { --site-h: 52px; }
.site-bar { box-sizing: border-box; height: var(--site-h); max-width: var(--shell-max); margin: 0 auto; padding: 0 max(22px, env(safe-area-inset-right, 0px)) 0 max(22px, env(safe-area-inset-left, 0px)); display: flex; gap: 8px 24px; align-items: center; justify-content: space-between; }
.site-bar img { display: block; width: auto; height: 22px; } @media (forced-colors: active) { .site-bar img { forced-color-adjust: none; background: #e8ecf6; } }
/* The links of the bar can be pressed over its whole height; the tool under it does not say the name again. */
.site-bar a { position: relative; } .site-bar a::after { content: ""; position: absolute; inset: calc((100% - var(--site-h)) / 2) -10px; }
.site-bar + .shell .rail-head .kicker { display: none; }
.site-back { display: inline-flex; gap: 8px; align-items: center; color: var(--ink-2); text-decoration: none; font-size: 13.5px; white-space: nowrap; }
.site-back:hover { color: var(--ink); }
.site-back svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.site-bar + .shell .rail { height: calc(100vh - var(--site-h)); height: calc(100dvh - var(--site-h)); }
.site-bar + .shell .sheet { min-height: calc(100vh - var(--site-h)); }
/* the first visit's three notes (observatory-guide.js): slips of paper, like the tool's own */
.gd-note { position: fixed; z-index: 90; box-sizing: border-box; width: min(300px, calc(100vw - 24px)); padding: 17px 20px 13px; background: #fff; color: var(--ink); box-shadow: 0 0 0 1px rgba(30, 34, 60, .08), 0 2px 3px rgba(30, 34, 60, .10), 0 26px 44px -18px rgba(30, 34, 60, .45); }
.gd-note p { margin: 0 0 9px; font-size: 15px; line-height: 1.55; color: var(--ink-2); }
.gd-note b { display: block; margin-bottom: 3px; font: 400 21px/1.25 var(--display); color: var(--ink); }
.gd-note button { border: 0; border-bottom: 1px solid var(--rule-strong); border-radius: 0; background: none; padding: 4px 0 2px; color: var(--ink); font: inherit; font-size: 14.5px; cursor: pointer; }
.gd-note .gd-no { margin-left: 22px; color: var(--ink-2); }
.gd-note button:hover { background: none; border-bottom-color: var(--ink); }
.gd-note button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.gd-lead { position: fixed; z-index: 89; width: 1px; background: var(--ink); }
.gd-ring { position: fixed; z-index: 89; box-sizing: border-box; border: 1px solid var(--ink); border-radius: 4px; pointer-events: none; }
.gd-round { border-radius: 99px; animation: gd-pulse 1.8s ease-out infinite; }
@keyframes gd-pulse { from { box-shadow: 0 0 0 0 rgba(58, 70, 160, .4); } to { box-shadow: 0 0 0 14px rgba(58, 70, 160, 0); } }
@media (prefers-reduced-motion: reduce) { .gd-round { animation: none; } }
@media print { .gd-note, .gd-lead, .gd-ring { display: none; } }
@media print { .site-bar { display: none; } }
@media (max-width: 380px) { .site-bar img { height: 18px; } .site-back { font-size: 12.5px; } }
`;

// the site's language rule, as in every page's head: a reader who reads Chinese (their choice on the site, or their
// browser) and lands on the English address goes to the Chinese one, keeping the view in the #hash
const LANGUAGE_SCRIPT = `<script>
  (function () {
    var root = document.documentElement;
    if (root.getAttribute("data-route-lang") !== "en") return;
    var saved = null;
    try { saved = window.localStorage.getItem("teachometry-lang"); } catch (e) { /* storage is optional */ }
    var q = new URLSearchParams(location.search).get("lang");
    var browser = ((navigator.languages && navigator.languages[0]) || navigator.language || "").toLowerCase();
    var wantZh = q ? q.indexOf("zh") === 0 : saved ? saved === "zh" : browser.indexOf("zh") === 0;
    var depth = parseInt(root.getAttribute("data-route-depth") || "", 10);
    if (!wantZh || isNaN(depth)) return;
    var parts = location.pathname.replace(/[^/]*$/, "").split("/").filter(Boolean);
    var cut = parts.length - depth;
    if (cut < 0) return;
    var path = parts.slice(0, cut).concat(["zh-cn"], depth ? parts.slice(cut) : []);
    location.replace(location.origin + "/" + path.join("/") + "/" + location.search + location.hash);
  })();
</script>`;

/* A plant or a view that was pressed on the Observatory's page comes along (observatory.js, "into the tool"): the tool's page
   opens on the same paper with the same picture in the same place, and the paper lifts once the tool has drawn its own. */
const ARRIVAL_CSS = `
.arrive { position: fixed; inset: 0; z-index: 55; overflow: hidden; background: #f9fafd; transition: opacity .34s ease-out; pointer-events: none; }
.arrive.gone { opacity: 0; }
.arrive img { position: absolute; display: block; transition: opacity .16s; }
.arrive.rows { z-index: 56; background: none; }
.arrive.rows img { transform-origin: 0 0; }
.arrive-say { position: absolute; margin: 0; color: var(--ink-2); animation: arrive-say .5s both; } @keyframes arrive-say { from { opacity: 0; } }
`;
const ARRIVAL_SCRIPT = `<script>
  (function () {
    var KEY = "teachometry-arrival", a = null;
    try { a = JSON.parse(window.sessionStorage.getItem(KEY)); window.sessionStorage.removeItem(KEY); } catch (e) { /* storage is optional */ }
    if (!a || Date.now() - a.t > 9000) return;
    var since = Date.now(), open = 0, told = false, paper = sheet("arrive"), rows = a.rows && sheet("arrive rows"), pictures = (a.rows || [a]).map(show);
    function sheet(name) { var n = document.createElement("div"); n.className = name; n.setAttribute("aria-hidden", "true"); document.body.appendChild(n); return n; }
    function show(p) {
      var picture = new Image(); picture.alt = "";
      picture.style.cssText = "left:" + p.x + "px;top:" + p.y + "px;width:" + p.w + "px;height:" + p.h + "px";
      picture.src = p.src; (rows || paper).appendChild(picture); return picture;
    }
    function lift(n) { n.classList.add("gone"); window.setTimeout(function () { n.remove(); }, 420); }
    if (a.run) window.arrivingPlant = { run: a.run, at: a.at };
    if (rows) window.arrivingBed = true;   // Plate I keeps its rows empty until these have come to their places (app/04)
    // where the first and the last plant of each of the tool's rows stand; nothing until all are laid out
    function places() {
      var fields = Array.prototype.slice.call(document.querySelectorAll("#board .tutors .field"));
      if (!fields.length || !GLASS.isReady() || fields.some(function (f) { return !f.places || !f.places.length; })) return null;
      return fields.map(function (f) {
        var one = f.places[0].b.getBoundingClientRect(), last = f.places[f.places.length - 1].b.getBoundingClientRect();
        return { n: f.places.length, a: one.left + one.width / 2, b: last.left + last.width / 2, foot: one.bottom };
      });
    }
    function drawn() {
      try {
        if (rows) return places();
        if (!a.run) return !!st.dataset && !document.hidden;
      } catch (e) { return false; }
      var room = document.getElementById("drawer");
      if (room && !room.hidden) open = open || Date.now();
      return open && (document.querySelector("canvas.flight") || Date.now() - open > 700);
    }
    // Each row of the bed goes to its own tutor; there the tool's plants take its place. The two pages show the same
    // conversations in the same order, so one size and one shift bring every plant to its place.
    function fits(to) { return !!to && to.length === a.rows.length && to.every(function (r, i) { return r.n === a.rows[i].n; }); }
    function home(to) {
      var same = fits(to), t0 = window.performance.now(), LONG = 640;
      function settle() {
        window.arrivingBed = null;
        try { document.querySelectorAll("#board .tutors .field").forEach(function (f) { f.away = false; if (f.places) paintField(f, 1); }); } catch (e) { /* the tool draws them itself */ }
        lift(rows);
      }
      lift(paper);
      if (!same) { settle(); return; }
      window.requestAnimationFrame(function step(now) {
        var done = true; var fresh = places(); if (fits(fresh)) to = fresh;   // the tool may still be scrolling to its first note
        a.rows.forEach(function (r, i) {
          var u = Math.max(0, Math.min(1, (now - t0 - i * 45) / LONG)), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2, size = r.b > r.a ? (to[i].b - to[i].a) / (r.b - r.a) : 1, s = 1 + (size - 1) * e;
          if (u < 1) done = false;
          pictures[i].style.transform = "translate(" + ((to[i].a - (r.a - r.x) * size - r.x) * e) + "px," + ((to[i].foot - (r.foot - r.y) * size - r.y) * e) + "px) scale(" + s + ")";
        });
        if (done) settle(); else window.requestAnimationFrame(step);
      });
    }
    // On a slow line the paper says what the page under it says, in the same place, unless a plant lies there.
    function tell() {
      var from = document.getElementById("banner");
      if (told || !from || from.hidden || Date.now() - since < 1200) return;
      told = true;
      var p = document.createElement("p"), r = from.getBoundingClientRect(), look = window.getComputedStyle(from);
      if (pictures.some(function (x) { var b = x.getBoundingClientRect(); return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; })) return;
      p.className = "arrive-say"; p.textContent = from.textContent;
      p.style.cssText = "left:" + r.left + "px;top:" + (r.top + parseFloat(look.paddingTop)) + "px;width:" + r.width + "px;font:" + look.font + ";letter-spacing:" + look.letterSpacing;
      paper.appendChild(p);
    }
    (function wait() {
      var at = drawn();
      if (!at) tell();
      if (!at && Date.now() - since < 9000) { window.requestAnimationFrame(wait); return; }
      if (rows) { home(at); return; }
      if (a.run) pictures[0].remove(); else pictures[0].style.opacity = "0";   // the tool's own plant has taken its place, over the paper
      window.setTimeout(function () { lift(paper); }, a.run ? 220 : 150);
    })();
  })();
</script>`;

function toolPage() {
  const T = toolWords();
  let html = withoutSampleScripts(pageHtml());
  const swap = (from, to) => {
    if (!html.includes(from)) throw new Error(`the tool's page has changed: ${from.slice(0, 80)}`);
    html = html.replace(from, to);
  };
  swap('<html lang="zh-CN">', '<html lang="en" data-lang="en">');
  html = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">\n/u, "");
  swap('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="observatory-mode" content="demo">');
  swap("<title>TutorBench Observatory</title>", `<title>${esc(C.tool.title)}</title>
<meta name="description" content="${esc(C.tool.description)}">
<meta name="robots" content="noindex">
<link rel="icon" href="../../assets/logo/favicon.svg" type="image/svg+xml">
<link rel="icon" href="../../assets/logo/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="../../assets/logo/apple-touch-icon.png">
<link rel="expect" href="#app" blocking="render">
${LANGUAGE_SCRIPT}`);
  // light only
  const style = /<style>([\s\S]*?)<\/style>/u.exec(html);
  let css = dropBlock(dropBlock(style[1], "@media (prefers-color-scheme: dark)"), ':root[data-theme="dark"]');
  if (/prefers-color-scheme|data-theme="dark"/u.test(css)) throw new Error("the tool's page has another dark theme block");
  css = css.replace("  color-scheme: light;\n", "  color-scheme: only light;\n") + SITE_BAR_CSS + ARRIVAL_CSS;
  html = html.replace(style[0], () => `<style>${css}</style>`);
  // what the page shows before its scripts run, in the page's language (the scripts then set the same words)
  html = html.replace(/(<(\w+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2>)/gu, (match, open, _tag, key, close) => {
    const en = T.en[key];
    const zh = T.zh[key];
    if (en === undefined || zh === undefined) throw new Error(`the tool has no words for ${key}`);
    return `${open}${bi(esc(en), esc(zh))}${close}`;
  });
  for (const [label, zh] of [["Language", "语言"], ["Views", "视图"]]) {
    swap(`aria-label="${label}"`, `aria-label="${label}" data-aria-label-en="${label}" data-aria-label-zh="${zh}"`);
  }
  // after the tool's skip link, so that stays the first stop of the Tab key
  swap('<div class="shell" id="app">\n', `<header class="site-bar">
  <a href="../../index.html"><img src="../../assets/logo/teachometry-wordmark.svg" alt="Teachometry" width="460" height="106"></a>
  <a class="site-back" href="../index.html">${BACK}${biE(C.tool.back)}</a>
</header>
<div class="shell" id="app">
`);
  swap("<body>\n", `<body>\n${ARRIVAL_SCRIPT}\n`);
  swap("</body>", '<script src="../../observatory-guide.js"></script>\n</body>');
  // The page names every script up front, the sample it opens on last. A browser that meets a security policy in a meta
  // tag no longer looks ahead for scripts, so without this about forty of them would come one after the other: seconds
  // of empty paper on a first visit.
  const scripts = [...html.matchAll(/<script src="([^"]+)"/gu)].map(([, src]) => `<link rel="preload" as="script" href="${src}">`);
  const samples = /const DEMO_SAMPLE_FILES = (\[[^\]]+\]);/u.exec(readFileSync(join(TOOL, "app", "02-core.js"), "utf8"));
  if (!samples) throw new Error("the tool no longer names the samples of its demonstration (app/02-core.js)");
  scripts.push(...JSON.parse(samples[1]).map((src) => `<link rel="preload" as="script" fetchpriority="low" href="${src}">`));
  swap(LANGUAGE_SCRIPT, `${scripts.join("\n")}\n${LANGUAGE_SCRIPT}`);
  return html;
}

/* ------------------------------------------------------------------ pictures */

const pages = { "observatory/index.html": aboutPage(), "observatory/try/index.html": toolPage() };
if (process.argv.includes("--check")) {
  // compare the committed pages with what this script writes (the tool's index.html and the copy included); change nothing
  const stale = Object.entries(pages).filter(([rel, html]) => { try { return readFileSync(join(PROTO, rel), "utf8") !== html; } catch { return true; } }).map(([rel]) => rel);
  if (stale.length) { console.error(`out of date: ${stale.join(", ")}; run node website/prototypes/spectrum/tools/build-observatory.mjs`); process.exit(1); }
  console.log("Observatory pages up to date");
} else {
  for (const [rel, html] of Object.entries(pages)) { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); }
}
