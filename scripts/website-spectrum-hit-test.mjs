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
//   - the bar's search button opens the search, typed words list pages, and Enter opens the first.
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
  scrollTo({ top: 0, behavior: "instant" });
  const a = document.querySelector(`.toc a[href='#${id}']`);
  a.scrollIntoView({ block: "center", behavior: "instant" });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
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
      "/zh-cn/", "/zh-cn/blog/minimal-cognitive-steps/", "/zh-cn/methodology/", "/zh-cn/data/cases/", "/zh-cn/charter/", "/zh-cn/archive/"];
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
