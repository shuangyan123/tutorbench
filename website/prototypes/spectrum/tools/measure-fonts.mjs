/* global console, process, URL, document, window, performance, setTimeout, getComputedStyle, Node, NodeFilter, Event, KeyboardEvent */
// Which Chinese characters each published page shows, in which face and at which weight, asked of the browser itself.
// tools/build-fonts.py --pages cuts the pages' own font files from it (see "Fonts and speed" in the README).
//
//   npm run website:build
//   node website/prototypes/spectrum/tools/measure-fonts.mjs website/dist /tmp/font-usage.json
//   python3 website/prototypes/spectrum/tools/build-fonts.py --pages /tmp/font-usage.json
//
// A page is read as it opens and again after every button, tab and choice on it has been used, on a wide and on a
// narrow window: a sentence that only shows after a press is in the page's files too. Whatever is missed all the same
// comes from the shards of the whole face, as it does for a character added later.
import { createServer } from "node:http";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize, resolve } from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(require.resolve("playwright", { paths: [process.cwd(), "/usr/lib/node_modules", "/usr/local/lib/node_modules", "/opt/node22/lib/node_modules"] }))); }

const [site, out] = process.argv.slice(2);
if (!site || !out) throw new Error("Usage: node measure-fonts.mjs <built site> <usage.json>");
const root = resolve(site);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/\/$/u, "/index.html");
  try {
    const body = readFileSync(join(root, path));
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}/`;

// the faces of the whole site, as fonts.css lists them: only the shards of the Chinese ones are measured
const faces = [...readFileSync(join(root, "fonts.css"), "utf8").matchAll(/@font-face\s*\{([^}]*)\}/gu)].map(([, rule]) => ({
  family: /font-family:\s*"([^"]+)"/u.exec(rule)[1],
  shard: /\/(?:noto-(?:serif|sans)-sc|zhuque-fangsong)(?:-\d\d)?\.woff2/u.test(rule),
  ranges: /unicode-range:([^;}]+)/u.exec(rule)[1].split(",").map((range) => range.trim().slice(2).split("-").map((code) => Number.parseInt(code, 16))).map(([from, to = from]) => [from, to]),
}));

/** Runs in the page: window.fontUse() reads every text of the page, window.fontPress(i) uses its i-th control. */
function install(faces) {
  const use = {}, stacks = new Map();
  const faceFor = (families, code) => {
    for (const family of families) {
      const face = faces.find((entry) => entry.family === family && entry.ranges.some(([from, to]) => code >= from && code <= to));
      if (face) return face;
    }
    return null;
  };
  const put = (text, style) => {
    let stack = stacks.get(style.fontFamily);
    if (!stack) stacks.set(style.fontFamily, stack = { families: style.fontFamily.split(",").map((name) => name.trim().replace(/["']/gu, "")), got: new Map() });
    for (const char of text) {
      const code = char.codePointAt(0);
      if (code < 128) continue;
      if (!stack.got.has(code)) stack.got.set(code, faceFor(stack.families, code));
      const face = stack.got.get(code);
      if (face?.shard) (use[`${face.family}|${style.fontWeight}`] ??= new Set()).add(char);
      // a line whose stack names no Chinese face of the site is set in the reader's own font
      else if (!face && code >= 0x2e80) (use["|0"] ??= new Set()).add(char);
    }
  };
  window.fontUse = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.data.trim() && !/^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/u.test(node.parentElement.tagName)) put(node.data, getComputedStyle(node.parentElement));
        continue;
      }
      for (const part of ["::before", "::after", "::marker"]) {
        const style = getComputedStyle(node, part);
        if (style.content !== "none" && style.content !== "normal") put(style.content.replace(/url\([^)]*\)/gu, ""), style);
      }
      if (node.placeholder) put(node.placeholder, getComputedStyle(node));
    }
    return Object.fromEntries(Object.entries(use).map(([key, chars]) => [key, [...chars].sort().join("")]));
  };
  // everything a reader can press without leaving the page (the language switch and links leave it)
  const controls = [...document.querySelectorAll("button:not(.lang), summary, [role=tab], [role=option], [role=switch], input[type=radio], input[type=checkbox], select, [role=slider]")];
  window.fontPress = async (from) => {
    const until = performance.now() + 4000;
    let index = from;
    for (; index < controls.length && performance.now() < until; index += 1) {
      const control = controls[index];
      if (control.tagName === "SELECT") {
        for (const option of [...control.options].slice(0, 12)) { control.value = option.value; control.dispatchEvent(new Event("change", { bubbles: true })); window.fontUse(); }
      } else if (control.matches("[role=slider]")) {
        for (let step = 0; step < 24; step += 1) { control.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); window.fontUse(); }
      } else control.click();
      await new Promise((done) => setTimeout(done, 20));
      window.fontUse();
    }
    return index < controls.length ? index : -1;
  };
}

const pages = readdirSync(root, { recursive: true }).map((file) => String(file).replaceAll("\\", "/"))
  .filter((file) => /(?:^|\/)index\.html$/u.test(file) && !/observatory\/try\/|^spectrum\//u.test(file) && readFileSync(join(root, file), "utf8").includes("data-fonts")).sort();
const jobs = pages.flatMap((file) => [[1440, 900], [390, 844]].map((size) => [file, size]));
const usage = {};
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
await Promise.all(Array.from({ length: 8 }, async () => {
  while (jobs.length > 0) {
    const [file, [width, height]] = jobs.shift();
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", locale: file.startsWith("zh-cn/") ? "zh-CN" : "en-US" });
    const page = await context.newPage();
    // pictures and films say nothing about type; and nothing pressed may take the page away
    let open = false;
    await page.route("**/*", (route) => {
      const request = route.request();
      return /\.(?:webp|jpe?g|png|mp4|ivf|woff2)(?:\?|$)/u.test(request.url()) || (open && request.isNavigationRequest()) ? route.abort() : route.continue();
    });
    page.on("dialog", (dialog) => dialog.dismiss());
    await page.goto(origin + file.replace(/index\.html$/u, ""), { waitUntil: "load" });
    open = true;
    await page.waitForTimeout(150);
    await page.evaluate(install, faces);
    await page.evaluate(() => window.fontUse());
    for (let at = 0; at >= 0;) at = await page.evaluate((from) => window.fontPress(from), at);
    const found = await page.evaluate(() => window.fontUse());
    const kept = usage[file] ??= {};
    for (const [key, chars] of Object.entries(found)) kept[key] = [...new Set((kept[key] ?? "") + chars)].sort().join("");
    await context.close();
  }
}));
await browser.close();
server.close();
writeFileSync(out, `${JSON.stringify(Object.fromEntries(Object.entries(usage).sort(([a], [b]) => (a < b ? -1 : 1))))}\n`);
console.log(`${pages.length} pages measured`);
