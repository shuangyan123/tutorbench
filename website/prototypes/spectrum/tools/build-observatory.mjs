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
// The pictures (assets/observatory/) are the tool's own drawings of the synthetic sample, shot from the local page:
//   node website/prototypes/spectrum/tools/build-observatory.mjs --capture
// usage (from the repo root, after `npm run build`):
//   node website/prototypes/spectrum/tools/build-observatory.mjs [--check]
/* global console, document, localStorage */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { PROTO, REPO, esc, Z, bi, biE, biPE, frame, fromRepo } from "./site-kit.mjs";

const { OBSERVATORY: C, OBSERVATORY_README } = await fromRepo("dist/src/site/pages/observatory.js");
const { pageHtml, withoutSampleScripts } = await fromRepo("tools/premium-dashboard/demo-page.mjs");
const TOOL = join(REPO, "tools", "premium-dashboard");

const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
const OUT_ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>`;
const CHECK = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>`;
const BACK = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>`;
/** a heading in two lines, the second in the section's ink (in Chinese the two run on) */
const head2 = (lead, accent) => bi(`${esc(lead)}<br><em>${esc(accent)}</em>`, `${esc(Z(lead))}<wbr><em>${esc(Z(accent))}</em>`);
/** the pictures' sizes at 1x (the -2x files are twice that); the atlas comes in each language, the specimen has no words */
const PICTURE = { atlas: [986, 914], specimen: [121, 361] };
const picture = (name, alt, cls, lazy) => ["en", "zh"].map((lang) => {
  const file = `../assets/observatory/${name}-${lang}`;
  const text = lang === "en" ? alt : Z(alt);
  const [w, h] = PICTURE[name];
  return `<img class="${lang}${cls ? ` ${cls}` : ""}"${lang === "zh" ? ' lang="zh-CN"' : ""} src="${file}.webp" srcset="${file}.webp 1x, ${file}-2x.webp 2x" width="${w}" height="${h}" alt="${esc(text)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}>`;
}).join("");

/* ------------------------------------------------------------------ the page about it */

function aboutPage() {
  const h = C.hero;
  const body = `<main id="main" class="ob">
  <header class="essay-head ob-head">
    <div class="wrap ob-head-grid">
      <div class="ob-head-text">
        <p class="essay-meta kicker"><span class="issue">${biE(h.kicker)}</span><span class="rule" aria-hidden="true"></span><span class="nocase">${biE(h.meta)}</span></p>
        <h1 class="essay-title" id="observatory-title">${bi(`${esc(h.titleLead)} <em>${esc(h.titleAccent)}</em>`, `${esc(Z(h.titleLead))}<wbr><em>${esc(Z(h.titleAccent))}</em>`)}</h1>
        ${biPE("p", "ob-lede", h.lede)}
        <p class="cx-actions"><a class="cta cta-ink" href="try/index.html">${biE(h.primary)} ${ARROW}</a><a class="cta cta-line" href="#local">${biE(h.secondary)}</a></p>
      </div>
      <figure class="ob-plate">
        <div class="ob-sheet">${picture("atlas", h.alt)}</div>
        <figcaption class="kicker"><b>${biE(h.plate)}</b> · ${biE(h.caption)}</figcaption>
      </figure>
    </div>
  </header>

  <section class="wrap ob-sec ob-read" id="read" aria-labelledby="read-title">
    <div class="ob-sec-l">
      <p class="kicker">${biE(C.read.kicker)}</p>
      <h2 id="read-title" class="jx-h2">${head2(C.read.titleLead, C.read.titleAccent)}</h2>
      ${biPE("p", "jx-p", C.read.intro)}
    </div>
    <figure class="ob-key">
      <div class="ob-sheet ob-key-sheet">
        <img class="ob-specimen" src="../assets/observatory/specimen.webp" srcset="../assets/observatory/specimen.webp 1x, ../assets/observatory/specimen-2x.webp 2x" width="${PICTURE.specimen[0]}" height="${PICTURE.specimen[1]}" alt="${esc(C.read.alt)}" data-alt-en="${esc(C.read.alt)}" data-alt-zh="${esc(Z(C.read.alt))}" loading="lazy" decoding="async">
        <dl class="ob-parts">${C.read.parts.map(([term, text], i) => `<div${i === 3 ? ' class="ob-red"' : ""}><dt>${biE(term)}</dt><dd>${biE(text)}</dd></div>`).join("")}</dl>
      </div>
    </figure>
  </section>

  <section class="wrap ob-sec ob-views" id="views" aria-labelledby="views-title">
    <div class="ob-sec-l">
      <p class="kicker">${biE(C.views.kicker)}</p>
      <h2 id="views-title" class="jx-h2">${head2(C.views.titleLead, C.views.titleAccent)}</h2>
      <p class="ob-readme"><a class="text-link" href="${esc(OBSERVATORY_README)}" rel="noreferrer">${biE(C.local.readme)} ${OUT_ARROW}</a></p>
    </div>
    <ol class="ob-view-list">${C.views.items.map(([name, text], i) => `<li><span class="ob-no">${String(i + 1).padStart(2, "0")}</span><b>${biE(name)}</b><span class="ob-view-text">${biE(text)}</span></li>`).join("")}</ol>
  </section>

  <section class="ob-band" aria-labelledby="private-title">
    <div class="wrap ob-private">
      <p class="kicker">${biE(C.privacy.kicker)}</p>
      <h2 id="private-title" class="ob-statement">${head2(C.privacy.titleLead, C.privacy.titleAccent)}</h2>
      ${biPE("p", "jx-p", C.privacy.text)}
      <p class="ob-policy"><span class="kicker">${biE(C.privacy.policy)}</span><code>connect-src 'none'</code></p>
    </div>
  </section>

  <section class="wrap ob-sec ob-local" id="local" aria-labelledby="local-title">
    <div class="ob-sec-l">
      <p class="kicker">${biE(C.local.kicker)}</p>
      <h2 id="local-title" class="jx-h2">${head2(C.local.titleLead, C.local.titleAccent)}</h2>
      ${biPE("p", "jx-p", C.local.intro)}
    </div>
    <div class="ob-local-body">
      <div class="term">
        <div class="term-bar"><span></span><span></span><span></span><p>tutorbench · observatory</p></div>
<pre tabindex="0"><code>${C.local.steps.map(([comment, lines]) => `<span class="c">${biE(comment)}</span>\n${lines.map(esc).join("\n")}`).join("\n\n")}</code></pre>
      </div>
      <ul class="ob-facts">${C.local.facts.map((fact) => `<li>${CHECK}<span>${biE(fact)}</span></li>`).join("")}</ul>
      ${biPE("p", "ob-note", C.local.note)}
    </div>
  </section>

  <section class="wrap ob-sec ob-limits" aria-labelledby="limits-title">
    <div class="ob-sec-l">
      <p class="kicker">${biE(C.limits.kicker)}</p>
      <h2 id="limits-title" class="jx-h2">${biE(C.limits.title)}</h2>
    </div>
    <ul class="ob-limit-list">${C.limits.items.map((item) => `<li>${biE(item)}</li>`).join("")}</ul>
  </section>

  <nav class="wrap ob-sec ob-next" aria-labelledby="next-title">
    <div class="ob-sec-l"><p class="kicker">${biE(C.next.kicker)}</p><h2 id="next-title" class="jx-h2">${biE(C.next.title)}</h2></div>
    <ul>${C.next.links.map(([name, route, text]) => `<li><a href="../${route.slice(1)}index.html"><b>${biE(name)}</b>${biE(text)}${ARROW}</a></li>`).join("")}</ul>
  </nav>
</main>`;
  return frame({ prefix: "../", title: C.title, titleZh: Z(C.title), description: C.description, body, current: "observatory", css: ["journal.css", "observatory.css"] });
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
   out (the site is light only). The language button goes to the other language's address (app/21-wiring.js). The bar
   has a fixed height above the tool's frame, so the tool's rail, as tall as the window less the bar, fits it at the top
   of the page and nothing moves when the scripts run. */
:root { --site-h: 52px; }
.site-bar { box-sizing: border-box; height: var(--site-h); max-width: var(--shell-max); margin: 0 auto; padding: 0 max(22px, env(safe-area-inset-right, 0px)) 0 max(22px, env(safe-area-inset-left, 0px)); display: flex; gap: 8px 24px; align-items: center; justify-content: space-between; }
.site-bar img { display: block; width: auto; height: 22px; }
.site-back { display: inline-flex; gap: 8px; align-items: center; color: var(--ink-2); text-decoration: none; font-size: 13.5px; white-space: nowrap; }
.site-back:hover { color: var(--ink); }
.site-back svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.site-bar + .shell .rail { height: calc(100vh - var(--site-h)); height: calc(100dvh - var(--site-h)); }
.site-bar + .shell .sheet { min-height: calc(100vh - var(--site-h)); }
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
${LANGUAGE_SCRIPT}`);
  // light only
  const style = /<style>([\s\S]*?)<\/style>/u.exec(html);
  let css = dropBlock(dropBlock(style[1], "@media (prefers-color-scheme: dark)"), ':root[data-theme="dark"]');
  if (/prefers-color-scheme|data-theme="dark"/u.test(css)) throw new Error("the tool's page has another dark theme block");
  css = css.replace("  color-scheme: light;\n", "  color-scheme: only light;\n") + SITE_BAR_CSS;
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
  return html;
}

/* ------------------------------------------------------------------ pictures */

async function capture() {
  const require = createRequire(import.meta.url);
  let chromium;
  try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(require.resolve("playwright", { paths: [process.cwd(), "/usr/lib/node_modules", "/usr/local/lib/node_modules"] }))); }
  const sharp = await import("sharp").catch(() => null);
  const out = join(PROTO, "assets", "observatory");
  mkdirSync(out, { recursive: true });
  const shots = [];
  const browser = await chromium.launch();
  for (const lang of ["en", "zh"]) for (const scale of [1, 2]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: scale });
    await context.addInitScript((l) => { try { localStorage.setItem("premium-dashboard-lang", l); } catch { /* none */ } }, lang);
    const page = await context.newPage();
    await page.goto(`${pathToFileURL(join(TOOL, "index.html")).href}#overview`);
    // the sample is fetched only when asked for, as a person would ask
    await page.click("#load-sample");
    await page.waitForFunction(() => document.querySelector("#board .key"));
    // Plate I without its notes on mixed setups, inside the sheet's frame lines
    await page.addStyleTag({ content: "#board .plate-warn, #board .warns, #board [class*='warn'] { display: none !important; }" });
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    const box = await (await page.$("#board")).boundingBox();
    const suffix = scale === 2 ? "-2x" : "";
    shots.push([`atlas-${lang}${suffix}`, await page.screenshot({ fullPage: true, clip: { x: box.x + 10, y: box.y + 10, width: box.width - 20, height: box.height - 10 } })]);
    if (lang === "en") {
      // the key's specimen at four times its size (the drawing is vector; its lines keep their width)
      await page.addStyleTag({ content: ".key-sp { width: 120px !important; height: 360px !important; border-bottom: 0 !important; }" });
      await page.waitForTimeout(200);
      const png = await (await page.$(".key-sp")).screenshot();
      shots.push([`specimen${suffix}`, png]);
    }
    await context.close();
  }
  await browser.close();
  for (const [name, png] of shots) {
    const file = join(out, `${name}.webp`);
    if (sharp) await sharp.default(png).webp({ lossless: true, effort: 6 }).toFile(file);
    else { writeFileSync(join(out, `${name}.png`), png); console.log(`wrote ${name}.png: convert it to lossless WebP (${file})`); }
  }
}

const pages = { "observatory/index.html": aboutPage(), "observatory/try/index.html": toolPage() };
if (process.argv.includes("--check")) {
  // compare the committed pages with what this script writes (the tool's index.html and the copy included); change nothing
  const stale = Object.entries(pages).filter(([rel, html]) => { try { return readFileSync(join(PROTO, rel), "utf8") !== html; } catch { return true; } }).map(([rel]) => rel);
  if (stale.length) { console.error(`out of date: ${stale.join(", ")}; run node website/prototypes/spectrum/tools/build-observatory.mjs`); process.exit(1); }
  console.log("Observatory pages up to date");
} else {
  if (process.argv.includes("--capture")) await capture();
  for (const [rel, html] of Object.entries(pages)) { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); }
}
