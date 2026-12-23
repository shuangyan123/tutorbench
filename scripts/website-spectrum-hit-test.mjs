#!/usr/bin/env node
// Real-browser hit test for the published Spectrum site (website/dist after `npm run website:build`).
//
// It serves the built site and drives a local Chrome/Chromium through the DevTools protocol
// (scripts/website-browser.mjs) to check that:
//   - every visible control in the top bar (wordmark, section links, Menu, language, Run) owns the
//     points inside its own box, and the bar stays inside the viewport;
//   - no page scrolls sideways, at 320 px and at 200% text;
//   - the Menu button opens the site menu where the section links are hidden, and real clicks on
//     menu and bar links open their own destination;
//   - the language toggle opens the other language's URL;
//   - on every kind of page, at 320/390/768/1024 px, no element reaches past the edge of the screen
//     unless it sits in a box that scrolls or clips it (a grid without minmax(0, 1fr) once made a
//     whole phone page 620 px wide);
//   - each entry of the homepage contents lands its section just under the bar, at the page's
//     scroll-padding (the sections are laid out lazily, so a jump used to land kilopixels off);
//   - the case library opens on the page's own language, and one click shows every case;
//   - the bar's search button opens the search, typed words list pages, and Enter opens the first;
//   - reading pages hold 200% text at 640 and 1280 px too, and a reload keeps the reader's place;
//   - versions, file names and units never show in capitals; the home legend and the Archive's
//     unchosen shelves keep their contrast, and so do the labels on pill buttons; an open phone
//     menu holds the page still;
//   - filters in the address (Archive register and questions, docs) open the same list;
//   - printed pages drop the screen's controls (bar, copy, "#", search, the Archive's side column).
// Scenarios cover 320/390/1024/1100/1440 px, English and /zh-cn/, and 200% text (every element's
// computed font size doubled).
//
// Usage: node scripts/website-spectrum-hit-test.mjs [--dir website/dist]
// Browser: $CHROME_PATH, or google-chrome / chromium on PATH.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findBrowser, launchBrowser, openPage } from "./website-browser.mjs";
import { serve } from "./website-hit-test.mjs";

/* global document, getComputedStyle, innerWidth, requestAnimationFrame, scrollTo, scrollY, location */

function scaleText(factor) {
  const all = [...document.querySelectorAll("body, body *")];
  const sizes = all.map((el) => parseFloat(getComputedStyle(el).fontSize));
  all.forEach((el, i) => el.style.setProperty("font-size", `${sizes[i] * factor}px`, "important"));
  return true;
}

export function barProbe() {
  const pointsOf = (r) => [["center", r.left + r.width / 2, r.top + r.height / 2], ["left", r.left + 4, r.top + r.height / 2], ["right", r.right - 4, r.top + r.height / 2], ["top", r.left + r.width / 2, r.top + 3], ["bottom", r.left + r.width / 2, r.bottom - 3]];
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden") return false;
    }
    return true;
  };
  const bar = document.querySelector("header.bar");
  if (!bar) return { count: 0, problems: ["bar missing"] };
  const controls = [...bar.querySelectorAll(".wordmark, .nav a, [data-search-open], [data-menu-toggle], [data-lang-toggle], .run-btn")].filter(visible);
  const problems = [];
  for (const el of controls) {
    for (const [name, x, y] of pointsOf(el.getBoundingClientRect())) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === el || el.contains(hit))) problems.push(`${el.getAttribute("href") || el.className} @${name} -> ${hit ? (hit.closest("a, button") || hit).outerHTML.slice(0, 60) : "nothing"}`);
    }
  }
  const viewport = document.documentElement.clientWidth;
  for (const el of [bar, ...controls]) {
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > viewport + 1) problems.push(`bar overflow: ${el.className || el.tagName}`);
  }
  if (!controls.some((el) => el.matches(".nav a")) && !controls.some((el) => el.matches("[data-menu-toggle]"))) {
    problems.push("neither section links nor the Menu button are visible");
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) problems.push(`page scrolls sideways by ${document.documentElement.scrollWidth - innerWidth}px`);
  return { count: controls.length, problems };
}

export function overflowProbe() {
  // the home page lays its sections out only near the screen; lay them all out to measure them
  document.documentElement.classList.add("sec-all");
  const width = document.documentElement.clientWidth;
  const shown = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // inside a box that scrolls or clips it, or a piece of a turning 3D object (the Archive's card ring)
  const held = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (/(auto|scroll|hidden|clip)/u.test(s.overflowX) || s.transformStyle === "preserve-3d") return true;
    }
    return false;
  };
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.classList.length ? `.${[...el.classList].slice(0, 2).join(".")}` : ""}`;
  const problems = [];
  if (document.documentElement.scrollWidth > width + 1) problems.push(`page scrolls sideways by ${document.documentElement.scrollWidth - width}px`);
  let count = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (!shown(el) || getComputedStyle(el).position === "fixed") continue;
    count += 1;
    const r = el.getBoundingClientRect();
    if ((r.right > width + 1 || r.left < -1) && !held(el)) problems.push(`${name(el)} spans ${Math.round(r.left)}–${Math.round(r.right)}px`);
  }
  return { count, problems: [...new Set(problems)].slice(0, 6) };
}

/** The homepage contents' links, each with its target and the point to click. */
function contentsLinks() {
  return [...document.querySelectorAll(".toc a[href^='#']")].map((a) => a.getAttribute("href").slice(1));
}

async function landAnchor(id) {
  // bring the link into view and wait until it stays put: just after load the site puts a reader who
  // has not scrolled yet back at their place, and a script's scroll does not count as scrolling, so a
  // click measured too early would miss the link
  const a = document.querySelector(`.toc a[href='#${id}']`);
  for (let tries = 0, last = null; tries < 30; tries += 1) {
    scrollTo({ top: 0, behavior: "instant" });
    a.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((done) => setTimeout(done, 120));
    const top = Math.round(a.getBoundingClientRect().top);
    if (top === last) break;
    last = top;
  }
  const r = a.getBoundingClientRect();
  return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
}

async function anchorPlace(id) {
  // wait for the smooth scroll to stop
  let last = -1;
  for (let i = 0; i < 60; i += 1) {
    await new Promise((done) => setTimeout(done, 100));
    if (Math.abs(scrollY - last) < 0.5) break;
    last = scrollY;
  }
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const target = document.getElementById(id);
  return { top: target ? Math.round(target.getBoundingClientRect().top) : null, pad: Math.round(pad), hash: location.hash };
}

/** Scroll a heading to 100 px under the top once the page has stopped moving; where it sits. */
async function readTo(selector) {
  await new Promise((done) => setTimeout(done, 300));
  const el = document.querySelector(selector);
  if (!el) return null;
  scrollTo({ top: Math.round(el.getBoundingClientRect().top + scrollY - 100), behavior: "instant" });
  await new Promise((done) => setTimeout(done, 200));
  return Math.round(el.getBoundingClientRect().top);
}

/** Where a heading sits once the page has stopped moving. */
async function restingTop(selector) {
  let last = null;
  for (let i = 0; i < 30; i += 1) {
    await new Promise((done) => setTimeout(done, 150));
    const el = document.querySelector(selector);
    const top = el ? Math.round(el.getBoundingClientRect().top) : null;
    if (top === last) break;
    last = top;
  }
  return last;
}

/** Version numbers, file names and units shown in capitals (they read wrong: "V0.4", "MANIFEST.JSON", "MS"). */
export function capsProbe() {
  const literal = /\bv\d+(?:\.\d+)+\b|\b[\w-]+\.(?:json|jsonl|ts|mjs|js|md|yaml|yml|csv|py)\b|\b\d+(?:\.\d+)?\s?(?:ms|px|kB|MB)\b/u;
  const problems = [];
  const walker = document.createTreeWalker(document.body, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    const parent = node.parentElement;
    if (!parent || !literal.test(text)) continue;
    const s = getComputedStyle(parent);
    if (s.display === "none" || s.visibility === "hidden") continue;
    if (s.textTransform === "uppercase" || s.fontVariantCaps === "all-small-caps" || s.fontVariantCaps === "all-petite-caps") {
      problems.push(`"${text.trim().slice(0, 40)}" in ${parent.tagName.toLowerCase()}.${[...parent.classList].join(".")} is ${s.textTransform === "uppercase" ? "uppercase" : s.fontVariantCaps}`);
    }
  }
  return [...new Set(problems)].slice(0, 6);
}

/** WCAG contrast of each matched element's text against the page, counting the opacity of the element and its ancestors. */
export function contrastProbe(selector, minimum) {
  const rgba = (value) => (value.match(/[\d.]+/gu) ?? []).map(Number);
  const luminance = ([r, g, b]) => {
    const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const page = rgba(getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().replace(/^#(..)(..)(..)$/u, (_, r, g, b) => `${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)}`));
  const problems = [];
  let count = 0;
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || !(el.textContent ?? "").trim()) continue;
    let alpha = 1;
    let ground = page;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      alpha *= Number(s.opacity);
      const bg = rgba(s.backgroundColor);
      if (n !== el && bg.length >= 3 && (bg[3] ?? 1) >= 0.99 && ground === page) ground = bg.slice(0, 3);
    }
    const [cr, cg, cb, ca = 1] = rgba(getComputedStyle(el).color);
    const a = ca * alpha;
    const shown = [cr, cg, cb].map((c, i) => c * a + ground[i] * (1 - a));
    const [hi, lo] = [luminance(shown), luminance(ground)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    count += 1;
    if (ratio < minimum) problems.push(`"${el.textContent.trim().slice(0, 30)}" at ${ratio.toFixed(2)}:1`);
  }
  return { count, problems: problems.slice(0, 6) };
}

/** What a printed page keeps: controls that only work on screen should be gone. */
export function printProbe() {
  const shown = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };
  const screenOnly = "header.bar, .cite-copy, .h-link, [data-search-open], [data-copy-code], .ax-deep-side, .ax-all, .essay-share, [data-menu-toggle]";
  return [...document.querySelectorAll(screenOnly)].filter((el) => shown(el) && !el.closest("[hidden]")).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`).slice(0, 6);
}

/** The case library's cards on the current page, their languages, how many match, and its scope switch. */
async function caseScope() {
  // bring the switch into view and wait until it stays put (after load the site puts a reader who
  // has not scrolled yet back at their place, which a script's scroll does not count as scrolling)
  const switcherEl = document.querySelector("[data-case-scope-switch]");
  for (let tries = 0, last = null; switcherEl && tries < 30; tries += 1) {
    switcherEl.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((done) => setTimeout(done, 150));
    const top = Math.round(switcherEl.getBoundingClientRect().top);
    if (top === last) break;
    last = top;
  }
  const cards = [...document.querySelectorAll("[data-case-item]")].filter((card) => !card.hidden && card.getBoundingClientRect().height > 0);
  const switcher = document.querySelector("[data-case-scope-switch]");
  const r = switcher && !switcher.closest("[hidden]") ? switcher.getBoundingClientRect() : null;
  const counted = (document.getElementById("case-result-count")?.textContent ?? "").match(/\d+/gu) ?? [];
  return {
    total: document.querySelectorAll("[data-case-item]").length,
    matched: Number(counted[counted.length - 1] ?? -1),
    locales: [...new Set(cards.map((card) => card.getAttribute("data-case-locale")))],
    switcher: r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null,
  };
}

/** Wait for the search sheet to list results; the first result's address and the sheet's state. */
async function searchResults() {
  const dialog = document.querySelector("dialog.srch");
  for (let i = 0; i < 50; i += 1) {
    const first = dialog?.querySelector(".srch-list a");
    if (first) return { open: dialog.open, count: dialog.querySelectorAll(".srch-list a").length, href: first.href };
    await new Promise((done) => setTimeout(done, 100));
  }
  return { open: Boolean(dialog?.open), count: 0, href: null };
}

async function openMenu() {
  const button = document.querySelector("[data-menu-toggle]");
  const menu = document.querySelector("[data-menu]");
  if (!button || !menu) return { problem: "menu missing" };
  const r = button.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, visible: r.width > 0 && getComputedStyle(button).display !== "none" };
}

async function locate(selector, index) {
  const el = [...document.querySelectorAll(selector)].filter((x) => x.getBoundingClientRect().width > 0)[index];
  if (!el) return null;
  // The site menu scrolls on short phone screens; a visitor scrolls to a lower link before tapping it.
  el.scrollIntoView({ block: "nearest" });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const r = el.getBoundingClientRect();
  return { href: el.href, x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export async function runSpectrumHitTest(directory, executable = findBrowser()) {
  let browser, server;
  const failures = [];
  const errors = [];
  let checks = 0;
  try {
    server = await serve(directory);
    browser = await launchBrowser(executable);
    const origin = `http://127.0.0.1:${server.address().port}`;
    const page = await openPage(browser);
    // Pin the browser language: a Chinese browser is sent from / to /zh-cn/ by design.
    const { userAgent } = await browser.send("Browser.getVersion");
    await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "en-US" });
    const visit = async (url, zoom) => {
      await page.goto(url);
      if (zoom !== 1) await page.call(scaleText, zoom);
      await page.settled();
    };
    for (const width of [320, 390, 1024, 1100, 1440]) {
      await page.viewport(width, 800);
      for (const path of ["/", "/methodology/", "/data/cases/", "/blog/", "/zh-cn/", "/zh-cn/blog/"]) {
        for (const zoom of [1, 2]) {
          await visit(origin + path, zoom);
          const { count, problems } = await page.call(barProbe);
          checks += count;
          problems.forEach((problem) => failures.push(`bar ${width}px ${path} x${zoom}: ${problem}`));
        }
      }
    }
    // Menu: opens, and its page links (not in-page anchors) open their own destination.
    for (const [width, path] of [[390, "/about/"], [1024, "/zh-cn/about/"]]) {
      await page.viewport(width, 800);
      await visit(origin + path, 1);
      const links = await page.evaluate("[...document.querySelectorAll('[data-menu] a')].filter((a) => !a.hash && a.origin === location.origin).length");
      for (let index = 0; index < links; index += 1) {
        await visit(origin + path, 1);
        const button = await page.call(openMenu);
        if (!button.visible) { failures.push(`menu ${width}px ${path}: Menu button hidden`); break; }
        await page.click(button.x, button.y);
        await page.settled();
        const shown = await page.evaluate("!document.querySelector('[data-menu]').hidden");
        if (!shown) { failures.push(`menu ${width}px ${path}: menu did not open`); break; }
        const target = await page.call(locate, "[data-menu] a:not([href*='#']):not([href^='http'])", index);
        if (!target) continue;
        const landed = await page.navigation(() => page.click(target.x, target.y));
        checks += 1;
        if (landed !== target.href) failures.push(`menu ${width}px ${path}: ${target.href} opened ${landed}`);
      }
    }
    // Bar section links on a section page and the language toggle.
    await page.viewport(1440, 800);
    await visit(origin + "/blog/", 1);
    const nav = await page.evaluate("document.querySelectorAll('header.bar .nav a').length");
    for (let index = 0; index < nav; index += 1) {
      await visit(origin + "/blog/", 1);
      const target = await page.call(locate, "header.bar .nav a", index);
      const landed = await page.navigation(() => page.click(target.x, target.y));
      checks += 1;
      if (landed.split("#")[0] !== target.href.split("#")[0]) failures.push(`bar link ${target.href} opened ${landed}`);
    }
    for (const [from, to] of [["/about/", "/zh-cn/about/"], ["/zh-cn/about/", "/about/"]]) {
      await visit(origin + from, 1);
      const toggle = await page.call(locate, "[data-lang-toggle]", 0);
      const landed = await page.navigation(() => page.click(toggle.x, toggle.y));
      checks += 1;
      if (landed !== origin + to) failures.push(`language toggle on ${from} opened ${landed}`);
    }
    // Nothing reaches past the screen's edge, on every kind of page.
    const kinds = ["/", "/about/", "/blog/", "/blog/arrogance-is-not-what-you-need/", "/methodology/", "/data/", "/data/cases/",
      "/data/cases/fraction-misconception-001/", "/data/heatmap/", "/data/trials/", "/leaderboard/", "/models/", "/run/", "/docs/",
      "/micro-review/", "/charter/", "/archive/", "/archive/all/", "/work-with-us/", "/contact/", "/404.html",
      "/archive/research-001/", "/archive/research-003/", "/archive/questions/", "/archive/principles/",
      "/zh-cn/", "/zh-cn/blog/minimal-cognitive-steps/", "/zh-cn/methodology/", "/zh-cn/data/cases/", "/zh-cn/charter/", "/zh-cn/archive/",
      "/zh-cn/archive/research-001/"];
    for (const width of [320, 390, 768, 1024]) {
      await page.viewport(width, 800);
      for (const path of kinds) {
        await visit(origin + path, 1);
        const { count, problems } = await page.call(overflowProbe);
        checks += count > 0 ? 1 : 0;
        problems.forEach((problem) => failures.push(`overflow ${width}px ${path}: ${problem}`));
      }
    }
    // The homepage contents: a real click on each entry lands its section at the scroll padding.
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.viewport(width, height);
      for (const home of ["/", "/zh-cn/"]) {
        await visit(origin + home, 1);
        for (const id of await page.call(contentsLinks)) {
          const point = await page.call(landAnchor, id);
          await page.click(point.x, point.y);
          const { top, pad, hash } = await page.call(anchorPlace, id);
          checks += 1;
          if (hash !== `#${id}` || top === null || Math.abs(top - pad) > 4) failures.push(`contents ${width}px ${home}#${id}: section top at ${top}px, expected ${pad}px (hash ${hash})`);
        }
      }
    }
    // The case library: the page's own language first, every case one click away.
    await page.viewport(1440, 900);
    for (const [path, locale] of [["/data/cases/", "en"], ["/zh-cn/data/cases/", "zh-CN"]]) {
      await visit(origin + path, 1);
      const first = await page.call(caseScope);
      checks += 1;
      if (first.locales.length !== 1 || first.locales[0] !== locale || first.matched * 2 !== first.total) failures.push(`case library ${path}: opened on ${first.locales.join(", ") || "no cards"} (${first.matched} of ${first.total}), expected ${locale} only`);
      if (!first.switcher) { failures.push(`case library ${path}: no "show all" switch`); continue; }
      await page.click(first.switcher.x, first.switcher.y);
      await page.settled();
      const all = await page.call(caseScope);
      checks += 1;
      if (all.matched !== all.total || all.locales.length !== 2) failures.push(`case library ${path}: "show all" matches ${all.matched} of ${all.total} (${all.locales.join(", ")})`);
    }
    // Search: a real click on the bar's button, typed words, Enter opens the first result.
    for (const [width, path, words] of [[1440, "/blog/", "misconception"], [390, "/zh-cn/", "教学质量"]]) {
      await page.viewport(width, 800);
      await visit(origin + path, 1);
      const button = await page.call(locate, "header.bar [data-search-open]", 0);
      if (!button) { failures.push(`search ${width}px ${path}: no search button`); continue; }
      await page.click(button.x, button.y);
      await page.settled();
      const focused = await page.evaluate("document.querySelector('dialog.srch')?.open === true && document.activeElement === document.querySelector('dialog.srch input')");
      checks += 1;
      if (!focused) { failures.push(`search ${width}px ${path}: the button did not open the search with the cursor in its box`); continue; }
      await page.send("Input.insertText", { text: words });
      const found = await page.call(searchResults);
      checks += 1;
      if (!found.href) { failures.push(`search ${width}px ${path}: "${words}" listed nothing`); continue; }
      const landed = await page.navigation(async () => {
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      });
      checks += 1;
      if (landed !== found.href) failures.push(`search ${width}px ${path}: Enter opened ${landed}, expected ${found.href}`);
    }
    // 200% text on reading pages, at a narrow laptop and a wide screen (the 320 px pass above covers phones).
    for (const width of [640, 1280]) {
      await page.viewport(width, 800);
      for (const path of ["/", "/blog/arrogance-is-not-what-you-need/", "/methodology/", "/charter/", "/archive/research-001/", "/zh-cn/archive/research-001/", "/zh-cn/charter/"]) {
        await visit(origin + path, 2);
        const { count, problems } = await page.call(overflowProbe);
        checks += count > 0 ? 1 : 0;
        problems.forEach((problem) => failures.push(`200% text ${width}px ${path}: ${problem}`));
      }
    }
    // A reload keeps the reader where they were (it used to jump back to the top).
    await page.viewport(1440, 900);
    for (const [path, heading] of [["/blog/arrogance-is-not-what-you-need/", "article.essay-text h2[id]:nth-of-type(3)"], ["/", "#results"], ["/zh-cn/charter/", "#global-title"]]) {
      await visit(origin + path, 1);
      const before = await page.call(readTo, heading);
      if (before === null) { failures.push(`reload ${path}: no ${heading}`); continue; }
      await page.navigation(() => page.send("Page.reload", {}));
      const after = await page.call(restingTop, heading);
      checks += 1;
      if (after === null || Math.abs(after - before) > 40) failures.push(`reload ${path}: ${heading} was at ${before}px, after the reload at ${after}px`);
    }
    // Version numbers, file names and units keep their case, even inside capitals labels.
    for (const path of ["/run/", "/docs/", "/data/heatmap/", "/data/trials/", "/micro-review/", "/leaderboard/", "/archive/research-001/"]) {
      await visit(origin + path, 1);
      const problems = await page.call(capsProbe);
      checks += 1;
      problems.forEach((problem) => failures.push(`capitals ${path}: ${problem}`));
    }
    // Faint type still reads: the home legend's names (small text, 4.5:1) and the Archive's unchosen shelves (large, 3:1).
    // A dark pill's label stays light, also when the pill is a <button>, not a link (Micro-Review's only button once went black on black).
    for (const [path, selector, minimum] of [["/micro-review/", ".cta-ink > span", 4.5], ["/zh-cn/micro-review/", ".cta-ink > span", 4.5], ["/404.html", ".cta > span", 4.5], ["/", ".proof-scale li b", 4.5], ["/zh-cn/", ".proof-scale li b", 4.5], ["/archive/", ".ax-idx button", 3], ["/zh-cn/archive/", ".ax-idx button", 3]]) {
      await visit(origin + path, 1);
      await page.evaluate("document.documentElement.classList.add('sec-all')");
      const { count, problems } = await page.call(contrastProbe, selector, minimum);
      checks += count;
      if (count === 0) failures.push(`contrast ${path}: nothing matches ${selector}`);
      problems.forEach((problem) => failures.push(`contrast ${path} ${selector}: ${problem}`));
    }
    // An open menu holds the page still on a phone: the wheel does not scroll what lies under it.
    await page.viewport(390, 800);
    for (const path of ["/about/", "/zh-cn/blog/"]) {
      await visit(origin + path, 1);
      await page.evaluate("new Promise((done) => setTimeout(done, 300)).then(() => scrollTo({ top: 600, behavior: 'instant' }))");
      const button = await page.call(openMenu);
      await page.click(button.x, button.y);
      await page.settled();
      const before = await page.evaluate("Math.round(scrollY)");
      await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 195, y: 700, deltaX: 0, deltaY: 600 });
      await page.evaluate("new Promise((done) => setTimeout(done, 400))");
      const after = await page.evaluate("Math.round(scrollY)");
      checks += 1;
      if (after !== before) failures.push(`menu ${path}: the page scrolled from ${before}px to ${after}px under the open menu`);
    }
    // Filters live in the address: a shared link opens the same list.
    await page.viewport(1440, 900);
    for (const [url, check, label] of [
      ["/archive/all/?type=question&order=date", "document.getElementById('ax-type').value === 'question' && document.getElementById('ax-order').value === 'date' && [...document.querySelectorAll('.b-reg tr[data-type]')].filter((r) => !r.hidden).every((r) => r.dataset.type === 'question')", "register type and order"],
      ["/archive/questions/?shelf=learn", "document.querySelector('.ax-filter button[data-shelf=\"learn\"]').getAttribute('aria-pressed') === 'true' && [...document.querySelectorAll('.ax-q')].filter((q) => !q.hidden).every((q) => (' ' + q.dataset.shelves + ' ').includes(' learn '))", "question shelf"],
      ["/docs/?category=benchmark-data&q=case", "document.querySelector('[data-doc-category=\"benchmark-data\"]').getAttribute('aria-pressed') === 'true' && document.getElementById('docs-search-input').value === 'case'", "docs category and search"],
    ]) {
      await visit(origin + url, 1);
      const kept = await page.evaluate(check);
      const address = await page.evaluate("location.search");
      checks += 1;
      if (!kept) failures.push(`address ${url}: the ${label} did not open as asked`);
      if (!address) failures.push(`address ${url}: the filters fell out of the address`);
    }
    // Print: the controls are for the screen only.
    await page.send("Emulation.setEmulatedMedia", { media: "print" });
    for (const path of ["/blog/arrogance-is-not-what-you-need/", "/archive/research-001/", "/charter/", "/data/cases/fraction-misconception-001/"]) {
      await visit(origin + path, 1);
      const left = await page.call(printProbe);
      checks += 1;
      left.forEach((problem) => failures.push(`print ${path}: ${problem} still shows`));
    }
    await page.send("Emulation.setEmulatedMedia", { media: "" });
    if (browser.failure) throw browser.failure;
  } catch (error) { errors.push(error); }
  finally {
    try { await browser?.close(); } catch (error) { errors.push(error); }
    if (server) {
      server.closeAllConnections();
      try {
        await new Promise((done, fail) => {
          const timer = setTimeout(() => fail(new Error("Preview server cleanup timed out")), 2000);
          server.close((error) => { clearTimeout(timer); if (error) fail(error); else done(); });
        });
      } catch (error) { errors.push(error); }
    }
  }
  if (errors.length) throw new AggregateError(errors, "Spectrum hit test or cleanup failed");
  if (failures.length > 0) {
    console.error(`Spectrum hit test failed (${failures.length}):`);
    failures.forEach((failure) => console.error(`  - ${failure}`));
    throw new Error(`Spectrum hit test failed (${failures.length})`);
  }
  console.log(`Spectrum hit test passed: ${checks} controls and clicks checked.`);
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dirFlag = args.indexOf("--dir");
  try {
    if (dirFlag >= 0 && (!args[dirFlag + 1] || args[dirFlag + 1].startsWith("--"))) throw new Error("--dir requires a directory");
    await runSpectrumHitTest(resolve(dirFlag >= 0 ? args[dirFlag + 1] : "website/dist"));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    setTimeout(() => process.exit(1), 1000).unref();
  }
}
