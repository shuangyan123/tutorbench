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
//   - every Copy button hands over its text and says so in the language of the page;
//   - reading pages hold 200% text at 640 and 1280 px too, and a reload or the other language keeps the reader's place;
//   - on a phone held sideways six covers show their whole title on the first screen; a point of the knowledge map
//     reached with the keyboard stands clear of the line under the map;
//   - versions, file names and units never show in capitals; the home legend and the Archive's
//     unchosen shelves keep their contrast, and so do the labels on pill buttons; an open phone
//     menu holds the page still;
//   - filters in the address (Archive register and questions, docs) open the same list;
//   - on every kind of page, in both languages, no text has the colour of the ground it stands on;
//   - Chinese titles break between words, not inside one, at eight widths from 360 to 1920 px;
//   - without scripts the cover still shows its title, buttons and picture, the run page shows all
//     five ways to run, and no control that only a script could answer is left standing;
//   - choosing a word in the case library's sentence filters the list and the address, a Micro-Review
//     judgment opens its own reason only, and a mistyped address is offered the page it meant;
//   - each pair of glasses on the community cover answers a click where it lies;
//   - reading down puts the bar away and the first scroll up brings it back; a figure opens full screen, its
//     neighbours follow on the arrow keys and Escape puts it back; ← and → open the previous and the next page;
//     and a link to lines of code opens them in place in an Archive record;
//   - printed pages drop the screen's controls (bar, copy, "#", search, the Archive's side column).
// Scenarios cover 320/390/1024/1100/1440 px, English and /zh-cn/, and 200% text (every element's
// computed font size doubled).
//
// The checks are four independent parts, each in a browser of its own, and run side by side.
//
// Usage: node scripts/website-spectrum-hit-test.mjs [--dir website/dist]
// Browser: $CHROME_PATH, or google-chrome / chromium on PATH.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findBrowser, launchBrowser, openPage } from "./website-browser.mjs";
import { serve } from "./website-hit-test.mjs";

/* global NodeFilter, addEventListener, document, navigator, getComputedStyle, innerWidth, requestAnimationFrame, scrollTo, scrollY, location */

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
  const controls = [...bar.querySelectorAll(".wordmark, .nav a, [data-search-open], [data-menu-toggle], [data-lang-toggle]")].filter(visible);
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

/** Words laid over other words in one of these boxes, and words that run out of theirs or out of the window. */
export function wordsProbe(boxes) {
  const problems = [];
  let count = 0;
  for (const box of document.querySelectorAll(boxes)) {
    const edge = box.getBoundingClientRect();
    if (edge.width === 0) continue;
    count += 1;
    const lines = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.data.trim();
      if (text === "") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width < 3 || r.height < 3) continue;
        if (r.right > Math.min(edge.right, innerWidth) + 2 || r.left < Math.max(edge.left, 0) - 2) problems.push(`"${text.slice(0, 24)}" runs out of its column, to ${Math.round(r.right)}px`);
        // the letters themselves: a line's box is taller than they are
        const half = parseFloat(getComputedStyle(node.parentElement).fontSize) * 0.4, middle = (r.top + r.bottom) / 2;
        const over = lines.find((line) => line.node !== node && Math.min(line.right, r.right) - Math.max(line.left, r.left) > 4 && Math.min(line.bottom, middle + half) - Math.max(line.top, middle - half) > 3);
        if (over) problems.push(`"${text.slice(0, 24)}" stands on "${over.text.slice(0, 24)}"`);
        lines.push({ node, text, left: r.left, right: r.right, top: middle - half, bottom: middle + half });
      }
    }
  }
  return { count, problems: [...new Set(problems)].slice(0, 4) };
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
  // wait for the smooth scroll to stop: three still looks in a row, since a busy machine can hold one frame for 100 ms
  let last = -1;
  for (let i = 0, still = 0; i < 80 && still < 3; i += 1) {
    await new Promise((done) => setTimeout(done, 100));
    still = Math.abs(scrollY - last) < 0.5 ? still + 1 : 0;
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
  // a large title rises into its place as it comes into view: read where it stands once that is over
  let last = null;
  for (let i = 0; i < 30; i += 1) {
    await new Promise((done) => setTimeout(done, 200));
    const top = Math.round(el.getBoundingClientRect().top);
    if (top === last && el.getAnimations().length === 0) break;
    last = top;
  }
  return last;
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

/** Text that has (nearly) the colour of the solid ground it stands on: a black label on a black pill. Text over pictures, gradients and glass is left to the eye. */
export function sameColourProbe() {
  const rgba = (value) => (value.match(/[\d.]+/gu) ?? []).map(Number);
  const problems = new Set();
  let count = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || !el || el.closest("script, style, noscript, svg, .visually-hidden, .skip")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let ground;
    for (let n = el; n && !ground; n = n.parentElement) {
      if (n.querySelector(":scope > :is(img, picture, video, canvas)")) break;   // the line is laid over a picture
      const s = getComputedStyle(n);
      const [r, g, b, a = 1] = rgba(s.backgroundColor);
      if (s.backgroundImage !== "none" || (a > 0 && a < 0.99)) break;   // a picture, a gradient or a tint: not one flat colour
      if (a >= 0.99) ground = [r, g, b];
    }
    if (!ground) continue;
    count += 1;
    const [r, g, b, a = 1] = rgba(getComputedStyle(el).color);
    if (a > 0.5 && Math.max(Math.abs(r - ground[0]), Math.abs(g - ground[1]), Math.abs(b - ground[2])) < 24) problems.add(`"${node.data.trim().slice(0, 30)}" in <${el.tagName.toLowerCase()} class="${el.className}">`);
  }
  return { count, problems: [...problems].slice(0, 5) };
}

/** Chinese display lines (22px and up) that break inside a word: 「能帮／助学生」. */
export function wordBreakProbe() {
  const words = new Intl.Segmenter("zh", { granularity: "word" });
  const problems = [];
  let count = 0;
  for (const el of document.querySelectorAll("main :is(h1, h2, h3, h4), main .cf-q, main .ax-finding, main .jx-title, main .t")) {
    if (parseFloat(getComputedStyle(el).fontSize) < 22 || !el.checkVisibility()) continue;
    count += 1;
    const tops = [];
    let text = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.data.length; i += 1) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getClientRects()[0];
        text += node.data[i];
        tops.push(box ? box.top + box.height / 2 : null);
      }
    }
    const line = parseFloat(getComputedStyle(el).fontSize) * 0.7;
    for (const { segment, index, isWordLike } of words.segment(text)) {
      if (!isWordLike || !/^\p{Script=Han}{2,}$/u.test(segment)) continue;
      const at = tops.slice(index, index + segment.length).filter((top) => top !== null);
      if (at.length > 1 && Math.max(...at) - Math.min(...at) > line) problems.push(`「${text.slice(Math.max(0, index - 5), index + segment.length + 5).trim()}」 breaks inside ${segment}`);
    }
  }
  return { count, problems: problems.slice(0, 5) };
}

/** Which of the selectors show something on the screen (used with scripts switched off). */
export function shownProbe(selectors) {
  return selectors.filter((selector) => [...document.querySelectorAll(selector)].some((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && Number(getComputedStyle(el).opacity) > 0.5;
  }));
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

/** Keep the search's index back until the page is told to let it through, as a slow connection would. */
function holdSearchIndex() {
  const real = globalThis.fetch;
  const held = new Promise((release) => { globalThis.__releaseSearchIndex = () => { release(); return true; }; });
  globalThis.fetch = (address, options) => (/search-(?:en|zh)\.json/u.test(String(address)) ? held.then(() => real(address, options)) : real(address, options));
  return true;
}

/** Open the search sheet. */
async function openSearch() {
  document.querySelector("[data-search-open]").click();
  for (let i = 0; i < 50 && !document.querySelector("dialog.srch[open] input"); i += 1) await new Promise((done) => setTimeout(done, 50));
  return Boolean(document.querySelector("dialog.srch[open] input"));
}

/** Type words into the open search sheet; the addresses it lists for them, once it has said what it found. */
async function searchFor(words) {
  const input = document.querySelector("dialog.srch input"), status = document.querySelector(".srch-status"), before = status.textContent;
  input.value = words;
  input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
  for (let i = 0; i < 60; i += 1) {
    await new Promise((done) => setTimeout(done, 100));
    if (i > 2 && status.textContent !== before && !/Searching|正在搜索/u.test(status.textContent)) break;
  }
  return [...document.querySelectorAll(".srch-list a[data-hit]")].map((a) => a.getAttribute("href"));
}

/** Whether a word stands inside the window. */
function wordOnScreen(word) {
  const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const at = walker.currentNode.data.indexOf(word);
    if (at === -1) continue;
    const range = document.createRange();
    range.setStart(walker.currentNode, at);
    range.setEnd(walker.currentNode, at + word.length);
    const box = range.getBoundingClientRect();
    if (box.height > 0 && box.top >= 0 && box.bottom <= document.documentElement.clientHeight) return true;
  }
  return false;
}

/** Press every Copy button of the page: each must hand over some text and say so in the language of the page,
 *  then (with `back`) say its own words again. The faults, in words. */
async function pressCopies(back) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const faults = [], given = [];
  addEventListener("error", (event) => faults.push(event.message));
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { given.push(text); } } });
  const buttons = [...document.querySelectorAll("[data-copy], [data-copy-run], [data-copy-code], [data-copy-from], [data-copy-form]")];
  const done = document.documentElement.lang === "en" ? "Copied" : "已复制";
  const own = buttons.map((button) => button.innerHTML);
  buttons.forEach((button) => button.click());
  await wait(80);
  buttons.forEach((button) => { if (button.textContent.trim() !== done) faults.push(`says "${button.textContent.trim()}" after a press`); });
  if (given.length !== buttons.length || given.some((text) => !text.trim())) faults.push(`${buttons.length} buttons handed over ${given.filter((text) => text.trim()).length} texts`);
  if (back) {
    await wait(1900);
    buttons.forEach((button, i) => { if (button.innerHTML !== own[i]) faults.push(`says "${button.textContent.trim()}" when it has rested`); });
  }
  return { count: buttons.length, faults };
}

/** Wait for the search sheet to list results; the first result's address and the sheet's state. */
async function searchResults() {
  const dialog = document.querySelector("dialog.srch");
  for (let i = 0; i < 50; i += 1) {
    // What the search found, not the places the sheet offers before anything is typed.
    const first = dialog?.querySelector(".srch-list a[data-hit]");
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

/** Brings the first of these to the middle of the window; twice, because parts of a long page take their real height only near it. */
async function bringToMiddle(selector) {
  for (let i = 0; i < 2; i += 1) {
    [...document.querySelectorAll(selector)].find((x) => x.getBoundingClientRect().width > 0)?.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((done) => setTimeout(done, 200));
  }
}

export async function runSpectrumHitTest(directory, executable = findBrowser()) {
  let server, origin;
  const failures = [];
  const errors = [];
  let checks = 0;
  // Part: the bar and what it opens, the case library, search, reloads.
  const barAndLibrary = async ({ page, visit }) => {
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
        // on a phone it rises from the bottom: the link is pressed once it stands still
        await page.evaluate("Promise.all(document.querySelector('[data-menu]').getAnimations().map((a) => a.finished)).then(() => true)");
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
      const enter = async () => {
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      };
      const landed = await page.navigation(enter);
      checks += 1;
      if (landed !== found.href) failures.push(`search ${width}px ${path}: Enter opened ${landed}, expected ${found.href}`);
      // Enter pressed before the index is here waits for it; with nothing typed, or nothing found, it opens nothing.
      await visit(origin + path, 1);
      await page.call(holdSearchIndex);
      const again = await page.call(locate, "header.bar [data-search-open]", 0);
      await page.click(again.x, again.y);
      await page.settled();
      const stays = async (when) => {
        await enter();
        await new Promise((done) => setTimeout(done, 400));
        const at = await page.evaluate("document.querySelector('dialog.srch')?.open === true ? location.href : 'closed, ' + location.href");
        checks += 1;
        if (at !== origin + path) failures.push(`search ${width}px ${path}: Enter with ${when} went to ${at}`);
        return at === origin + path;
      };
      if (!(await stays("nothing typed"))) continue;
      await page.send("Input.insertText", { text: words });
      if (!(await stays("the index still on its way"))) continue;
      const late = await page.navigation(() => page.evaluate("globalThis.__releaseSearchIndex()"));
      checks += 1;
      if (late !== found.href) failures.push(`search ${width}px ${path}: Enter before the results opened ${late}, expected ${found.href}`);
      await visit(origin + path, 1);
      const third = await page.call(locate, "header.bar [data-search-open]", 0);
      await page.click(third.x, third.y);
      await page.settled();
      await page.send("Input.insertText", { text: "qzxvkj" });
      await stays("nothing found");
    }
    // Every Copy button copies and says so.
    for (const path of ["/", "/run/", "/docs/", "/data/", "/observatory/", "/issues/1/", "/data/cases/fraction-misconception-001/"]) {
      for (const url of [path, `/zh-cn${path === "/" ? "/" : path}`]) {
        await visit(origin + url, 1);
        const { count, faults } = await page.call(pressCopies, path === "/run/");
        checks += count;
        if (count === 0) failures.push(`copy ${url}: no Copy button`);
        for (const fault of new Set(faults)) failures.push(`copy ${url}: ${fault}`);
      }
    }
    // The search knows other forms of a word, a question written as a sentence, a word typed wrong and the other language's words; the page a question is about comes first.
    await page.viewport(1440, 900);
    for (const [path, asked, first] of [
      ["/", { license: "/docs/", socratic: "/blog/stop-answering-me-with-questions/", datasets: "/data/", "how do I run it": "/run/", misconseption: "/data/cases/" }, { "why is there no leaderboard": "/leaderboard/" }],
      ["/zh-cn/", { 许可证: "/zh-cn/docs/", 苏格拉底: "/zh-cn/blog/stop-answering-me-with-questions/", 怎么收费: "/zh-cn/work-with-us/", scaffolding: "/zh-cn/data/cases/" }, { 为什么没有排行榜: "/zh-cn/leaderboard/", 怎么接自己的模型: "/zh-cn/run/" }],
    ]) {
      await visit(origin + path, 1);
      await page.call(openSearch);
      for (const [words, wanted] of Object.entries({ ...asked, ...first })) {
        const listed = await page.call(searchFor, words);
        checks += 1;
        if (words in first && !listed[0]?.startsWith(wanted)) failures.push(`search ${path}: "${words}" does not open its list with ${wanted} (${listed[0] ?? "nothing"})`);
        else if (!listed.some((href) => href.startsWith(wanted))) failures.push(`search ${path}: "${words}" does not list ${wanted} (${listed.slice(0, 3).join(", ") || "nothing"})`);
      }
    }
    // A result found in a page's text opens at those words.
    await visit(`${origin}/`, 1);
    await page.call(openSearch);
    const deep = (await page.call(searchFor, "reliability")).find((href) => href.startsWith("/charter/#:~:text="));
    checks += 1;
    if (!deep) failures.push('search /: "reliability" has no result that opens at the word in the Charter');
    else {
      await page.navigation(() => page.evaluate(`document.querySelector('.srch-list a[href="${deep}"]').click()`));
      await new Promise((done) => setTimeout(done, 1200));
      const found = await page.call(wordOnScreen, "reliability");
      checks += 1;
      if (!found) failures.push(`search: ${deep} did not open at its words`);
    }
    // What a reader unfolded stays unfolded after a reload and in the other language.
    await visit(`${origin}/archive/research-001/`, 1);
    await page.evaluate("document.querySelectorAll('main details')[2].open = true");
    await page.navigation(() => page.evaluate("location.reload()"));
    await page.settled();
    const again = await page.evaluate("[...document.querySelectorAll('main details')].map((d) => Number(d.open)).join('')");
    checks += 1;
    if (!/^0010*$/u.test(again)) failures.push(`folds /archive/research-001/: after a reload the parts stand ${again}`);
    // Switching the language half way down opens the other edition at the same chapter, also where the two count their paragraphs differently.
    for (const [path, heading] of [["/zh-cn/charter/", "#accountability-title"], ["/charter/", "#openness-title"], ["/zh-cn/methodology/", "#knowledge"]]) {
      await visit(origin + path, 1);
      const before = await page.call(readTo, heading);
      if (before === null) { failures.push(`place ${path}: no ${heading}`); continue; }
      await page.navigation(() => page.evaluate("document.querySelector('[data-lang-toggle]').click()"));
      const after = await page.call(restingTop, heading);
      checks += 1;
      if (after === null || Math.abs(after - before) > 240) failures.push(`place ${path}: ${heading} was at ${before}px, in the other language at ${after}px`);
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
    for (const [path, heading] of [["/blog/arrogance-is-not-what-you-need/", "article.essay-text h2[id]:nth-of-type(3)"], ["/", "#after"], ["/issues/1/", "#results"], ["/zh-cn/charter/", "#global-title"]]) {
      await visit(origin + path, 1);
      const before = await page.call(readTo, heading);
      if (before === null) { failures.push(`reload ${path}: no ${heading}`); continue; }
      await page.navigation(() => page.send("Page.reload", {}));
      const after = await page.call(restingTop, heading);
      checks += 1;
      if (after === null || Math.abs(after - before) > 40) failures.push(`reload ${path}: ${heading} was at ${before}px, after the reload at ${after}px`);
    }
    // Version numbers, file names and units keep their case, even inside capitals labels.
    await page.viewport(1440, 900);
    for (const path of ["/run/", "/docs/", "/data/heatmap/", "/data/trials/", "/micro-review/", "/leaderboard/", "/archive/research-001/"]) {
      await visit(origin + path, 1);
      const problems = await page.call(capsProbe);
      checks += 1;
      problems.forEach((problem) => failures.push(`capitals ${path}: ${problem}`));
    }
  };
  // Part: the edges of the screen, the contents of the homepage, faint type.
  const edgesAndContents = async ({ page, visit }) => {
    // Nothing reaches past the screen's edge, on every kind of page.
    const kinds = ["/", "/about/", "/blog/", "/blog/arrogance-is-not-what-you-need/", "/methodology/", "/data/", "/data/cases/",
      "/data/cases/fraction-misconception-001/", "/data/heatmap/", "/data/trials/", "/leaderboard/", "/models/", "/run/", "/docs/",
      "/micro-review/", "/charter/", "/archive/", "/archive/all/", "/work-with-us/", "/contact/", "/404.html",
      "/archive/research-001/", "/archive/research-003/", "/archive/questions/", "/archive/principles/", "/issues/", "/issues/1/",
      "/zh-cn/", "/zh-cn/issues/", "/zh-cn/issues/1/", "/zh-cn/blog/minimal-cognitive-steps/", "/blog/just-tell-me-the-answer/", "/zh-cn/blog/stop-answering-me-with-questions/", "/zh-cn/methodology/", "/zh-cn/data/cases/", "/zh-cn/charter/", "/zh-cn/archive/",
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
    // A phone held sideways: the page's title is whole on the first screen, clear of the bar.
    for (const [width, height] of [[844, 390], [740, 360], [932, 430]]) {
      await page.viewport(width, height);
      for (const path of ["/methodology/", "/data/cases/", "/community/", "/data/trials/", "/archive/", "/work-with-us/"]) {
        for (const language of ["", "/zh-cn"]) {
          await visit(origin + language + path, 1);
          const [top, bottom, bar] = await page.evaluate("[document.querySelector('main h1').getBoundingClientRect().top, document.querySelector('main h1').getBoundingClientRect().bottom, document.querySelector('header.bar').getBoundingClientRect().bottom].map(Math.round)");
          checks += 1;
          if (top < bar - 1 || bottom > height) failures.push(`sideways ${width}x${height} ${language}${path}: the title stands at ${top} to ${bottom}px (the bar ends at ${bar}px)`);
        }
      }
    }
    // A point of the knowledge map reached with the keyboard is never under the line that explains it.
    await page.viewport(1366, 700);
    await visit(`${origin}/zh-cn/methodology/`, 1);
    const under = await page.evaluate(`(async () => {
      document.documentElement.style.scrollBehavior = "auto";
      const line = document.querySelector(".kg-say"), hidden = [];
      for (const point of document.querySelectorAll("button.kn")) {
        point.focus();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        if (getComputedStyle(line).visibility === "visible" && point.getBoundingClientRect().bottom > line.getBoundingClientRect().top && point.getBoundingClientRect().top < line.getBoundingClientRect().bottom) hidden.push(point.textContent.trim());
      }
      return hidden;
    })()`);
    checks += 1;
    if (under.length > 0) failures.push(`knowledge map: ${under.length} points stand under the line when the keyboard reaches them (${under[0]})`);
    // The homepage contents: a real click on each entry lands its section at the scroll padding.
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.viewport(width, height);
      for (const home of ["/", "/zh-cn/", "/issues/1/"]) {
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
    // Faint type still reads: the home legend's names (small text, 4.5:1) and the Archive's unchosen shelves (large, 3:1).
    // A dark pill's label stays light, also when the pill is a <button>, not a link (Micro-Review's only button once went black on black).
    await page.viewport(1440, 900);
    for (const [path, selector, minimum] of [["/micro-review/", ".cta-ink > span", 4.5], ["/zh-cn/micro-review/", ".cta-ink > span", 4.5], ["/404.html", ".cta > span", 4.5], ["/issues/1/", ".proof-scale li b", 4.5], ["/zh-cn/issues/1/", ".proof-scale li b", 4.5], ["/", ".who-col li a", 4.5], ["/zh-cn/", ".who-col li a", 4.5], ["/", ".key-slip li", 4.5], ["/zh-cn/", ".stop span", 4.5], ["/archive/", ".ax-idx button", 3], ["/zh-cn/archive/", ".ax-idx button", 3]]) {
      await visit(origin + path, 1);
      await page.evaluate("document.documentElement.classList.add('sec-all')");
      const { count, problems } = await page.call(contrastProbe, selector, minimum);
      checks += count;
      if (count === 0) failures.push(`contrast ${path}: nothing matches ${selector}`);
      problems.forEach((problem) => failures.push(`contrast ${path} ${selector}: ${problem}`));
    }
  };
  // Part: ink on its ground, Chinese titles, pages without scripts, an open menu, filters.
  const groundAndNoScripts = async ({ page, visit }) => {
    // No text in the colour of its own ground, on every kind of page.
    await page.viewport(1440, 900);
    for (const path of ["/", "/issues/", "/issues/1/", "/about/", "/archive/", "/archive/all/", "/archive/research-001/", "/blog/", "/blog/why-teaching-does-not-scale/", "/blog/just-tell-me-the-answer/", "/blog/stop-answering-me-with-questions/", "/charter/", "/community/", "/contact/", "/data/", "/data/cases/", "/data/cases/fraction-misconception-001/", "/data/heatmap/", "/data/trials/", "/docs/", "/leaderboard/", "/methodology/", "/micro-review/", "/models/", "/observatory/", "/run/", "/work-with-us/", "/404.html"]) {
      for (const language of path === "/404.html" ? [""] : ["", "/zh-cn"]) {
        await visit(origin + language + path, 1);
        await page.evaluate("document.documentElement.classList.add('sec-all')");
        const { problems } = await page.call(sameColourProbe);
        checks += 1;
        problems.forEach((problem) => failures.push(`same colour ${language}${path}: ${problem}`));
      }
    }
    // Chinese titles break between words, however wide the window is.
    for (const path of ["/", "/issues/", "/issues/1/", "/about/", "/archive/", "/archive/research-001/", "/blog/", "/blog/arrogance-is-not-what-you-need/", "/blog/just-tell-me-the-answer/", "/charter/", "/community/", "/contact/", "/data/", "/data/cases/fraction-misconception-001-zh-CN/", "/docs/", "/leaderboard/", "/methodology/", "/run/", "/work-with-us/"]) {
      await visit(origin + "/zh-cn" + path, 1);
      await page.evaluate("document.documentElement.classList.add('sec-all')");
      for (const width of [360, 390, 430, 600, 820, 1024, 1440, 1920]) {
        await page.viewport(width, 900);
        const { count, problems } = await page.call(wordBreakProbe);
        checks += 1;
        if (count === 0) failures.push(`word breaks ${path} at ${width}px: no title found`);
        problems.forEach((problem) => failures.push(`word breaks ${path} at ${width}px: ${problem}`));
      }
    }
    // Scripts off (blocked, or lost on the way): the page still opens, and offers nothing it cannot do.
    await page.viewport(1440, 900);
    await page.setJavaScriptEnabled(false);
    for (const [path, wanted] of [["/", ["#cover-title", ".k2 .cta-ink", ".k2-lens img", ".key-slip li", ".arch-say[data-say='3']", ".who-col[data-col='3'] li"]], ["/issues/1/", ["#cover-title", ".hero-copy .cta-ink", ".hero-copy .cta-line", ".seq-still"]], ["/issues/", ["h1", ".is-row img"]], ["/run/", ["h1", ...["quickstart", "health", "benchmark", "external-tutor", "advanced"].map((way) => `[data-run-panel="${way}"] pre`)]], ["/docs/", ["h1, h2", "[data-doc-entry]"]], ["/data/cases/", ["h1", "[data-case-item]"]], ["/contact/", ["#contact-email", ".ct-under a"]]]) {
      for (const language of ["", "/zh-cn"]) {
        await page.goto(origin + language + path);
        await new Promise((done) => setTimeout(done, 2200));   // the cover's opening animation; a page without scripts has no timers of its own
        const shown = await page.call(shownProbe, wanted);
        const idle = await page.call(shownProbe, ["[data-search-open]", "[data-menu-toggle]", "[data-lang-toggle]", "[data-copy]", "[data-copy-run]", "[data-copy-code]", "input[data-doc-search]", "[data-case-filter-toggle]", "#case-filters", ".hero-hint", "[data-key-turn]", ".dial", ".ask", ".cx-controls", "[data-case-draw]", ".shelf-nav", ".atlas-read"]);
        checks += 1;
        wanted.filter((selector) => !shown.includes(selector)).forEach((selector) => failures.push(`without scripts ${language}${path}: ${selector} does not show`));
        idle.forEach((selector) => failures.push(`without scripts ${language}${path}: ${selector} shows, and does nothing`));
      }
    }
    await page.setJavaScriptEnabled(true);
    // An open menu holds the page still on a phone: the wheel does not scroll what lies under it.
    await page.viewport(390, 800);
    for (const path of ["/about/", "/zh-cn/blog/"]) {
      await visit(origin + path, 1);
      await page.evaluate("new Promise((done) => setTimeout(done, 300)).then(() => scrollTo({ top: 640, behavior: 'instant' }))");
      // the bar steps aside on the way down: a reader scrolls up a little to reach the menu
      await page.evaluate("new Promise((done) => setTimeout(done, 300)).then(() => scrollTo({ top: 600, behavior: 'instant' })).then(() => new Promise((done) => setTimeout(done, 600)))");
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
      ["/zh-cn/data/cases/?q=%E6%95%B0%E5%AD%A6", "((shown) => shown.length > 0 && shown.every((card) => card.dataset.caseSubject === 'mathematics'))([...document.querySelectorAll('[data-case-item]')].filter((card) => !card.hidden))", "case search for a subject by its Chinese name"],
      ["/docs/?q=license", "((shown) => shown.length > 0 && shown.every((entry) => /licen[sc]/i.test(entry.dataset.docSearch)))([...document.querySelectorAll('[data-doc-entry]')].filter((entry) => !entry.hidden))", "docs search for another form of a word"],
      ["/docs/?category=benchmark-data&q=case", "document.querySelector('[data-doc-category=\"benchmark-data\"]').getAttribute('aria-pressed') === 'true' && document.getElementById('docs-search-input').value === 'case'", "docs category and search"],
    ]) {
      await visit(origin + url, 1);
      const kept = await page.evaluate(check);
      const address = await page.evaluate("location.search");
      checks += 1;
      if (!kept) failures.push(`address ${url}: the ${label} did not open as asked`);
      if (!address) failures.push(`address ${url}: the filters fell out of the address`);
    }
    // The phone's contents button follows the reader, and is written to only when the section changes: each write has the page styled again.
    await page.viewport(390, 844);
    await visit(origin + "/methodology/", 1);
    const written = await page.evaluate(`(async () => {
      const button = document.querySelector(".toc-btn"), frame = () => new Promise(requestAnimationFrame);
      scrollTo({ top: document.querySelector("article h2 ~ p").getBoundingClientRect().top + scrollY + 900, behavior: "instant" });
      for (let i = 0; i < 12; i += 1) await frame();
      if (!button || button.hidden) return "the button is not there";
      let writes = 0;
      new MutationObserver((records) => { writes += records.length; }).observe(button, { attributes: true, childList: true, characterData: true, subtree: true });
      for (let i = 0; i < 30; i += 1) { scrollBy({ top: 4, behavior: "instant" }); await frame(); }
      await frame();
      return writes > 4 ? writes + " writes in 30 frames of a scroll" : "";
    })()`);
    checks += 1;
    if (written) failures.push(`contents button 390px /methodology/: ${written}`);
    // Safari up to 16 breaks a text held together at no Chinese comma: there the script gives it marks, and changes no word.
    // Chrome does break there, so it is made to answer as that Safari would.
    for (const older of [false, true]) {
      const put = older ? await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `{
        const supports = CSS.supports.bind(CSS), height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
        CSS.supports = (...asked) => asked[1] === "auto-phrase" ? false : supports(...asked);
        Object.defineProperty(HTMLElement.prototype, "offsetHeight", { get() { return this.textContent === "一，一" ? 16 : height.get.call(this); } });
      }` }) : null;
      await visit(origin + "/zh-cn/leaderboard/", 1);
      const wrong = await page.evaluate(`(async () => {
        const came = new DOMParser().parseFromString(await (await fetch(location.href)).text(), "text/html"), words = (doc) => doc.querySelector("main").textContent.replace(/\\s+/g, "");
        const marks = document.querySelectorAll("main wbr").length - came.querySelectorAll("main wbr").length;
        const lone = [...document.querySelectorAll("main dd .zh")].filter((piece) => /^[，、。]$/.test(piece.textContent)).length;
        if (words(document) !== words(came)) return "its words changed";
        if (${older} && (marks < 20 || lone)) return marks + " marks, " + lone + " commas that may begin a line";
        return !${older} && marks ? "it was given " + marks + " marks it does not need" : "";
      })()`);
      if (put) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: put.identifier });
      checks += 1;
      if (wrong) failures.push(`line marks ${older ? "as Safari 16" : "as Chrome"} /zh-cn/leaderboard/: ${wrong}`);
    }
  };
  // Part: what a reader presses and what answers, and the printed page.
  const controls = async ({ page, visit, press }) => {
    // What a reader says, the page does: a word of the case library's sentence filters the list, a judgment in the
    // Micro-Review opens its own reason, and a missing page guesses the address that was meant.
    await page.viewport(1440, 900);
    for (const home of ["", "/zh-cn"]) {
      await visit(`${origin}${home}/data/cases/`, 1);
      await page.call(caseScope);   // brings the list into view and waits until it stays put
      const chosen = await press('[data-case-word="subject"]') && await press('#case-words-subject label:has(input[value="mathematics"])');
      const listed = await page.evaluate(`[...document.querySelectorAll("[data-case-item]")].filter((card) => !card.hidden).map((card) => card.dataset.caseSubject)`);
      const address = await page.evaluate("new URLSearchParams(location.search).get('subject')");
      checks += 1;
      if (!chosen || listed.length === 0 || listed.some((subject) => subject !== "mathematics") || address !== "mathematics") failures.push(`case sentence ${home}/data/cases/: choosing mathematics lists ${[...new Set(listed)].join(", ") || "nothing"} (address: ${address})`);
      await visit(`${origin}${home}/micro-review/`, 1);
      const judged = await press('.mr-opt:has(input[value="problem"]) label') && await press("[data-review-form] [type=submit]");
      const reasons = await page.evaluate(`[...document.querySelectorAll("[data-why]")].filter((reason) => reason.getClientRects().length > 0).map((reason) => reason.dataset.why)`);
      checks += 1;
      if (!judged || reasons.length !== 1 || reasons[0] !== "problem") failures.push(`micro-review ${home}: judging "problem" shows the reasons ${reasons.join(", ") || "(none)"}`);
      // the pencil goes under all the words of a mark, line by line, and the row of three knows what was said and leads back
      const strokes = await page.evaluate(`(() => {
        const talk = document.querySelector("[data-review]:not([hidden])"), lines = [...talk.querySelectorAll("[data-mark]")].filter((mark) => mark.getClientRects().length > 0)
          .map((mark) => new Set([...mark.getClientRects()].map((r) => Math.round(r.top / 8))).size).reduce((sum, n) => sum + n, 0);
        return { lines, inks: talk.querySelectorAll(".mr-ink").length, masks: new Set([...talk.querySelectorAll(".mr-pencil mask")].map((mask) => mask.id)).size, done: document.querySelectorAll("[data-student][data-done]").length };
      })()`);
      checks += 1;
      if (strokes.lines === 0 || strokes.inks !== strokes.lines || strokes.masks !== strokes.inks || strokes.done !== 1) failures.push(`micro-review ${home}: ${strokes.inks} strokes (${strokes.masks} masks) for ${strokes.lines} marked lines, ${strokes.done} students marked as judged`);
      const led = await press('[data-student="2"]') && await page.evaluate(`document.querySelector("[data-review]:not([hidden])").dataset.review`);
      const back = await press('[data-student="0"]') && await page.evaluate(`document.querySelector("[data-review]:not([hidden])").matches("[data-review=fractions][data-judged]")`);
      checks += 1;
      if (led !== "area" || !back) failures.push(`micro-review ${home}: the row of three students leads to ${led} and ${back ? "back" : "not back"}`);
      // the host answers a missing address with the 404 page; this server has no such rule, so the page is written there by hand
      await visit(`${origin}${home}/404.html`, 1);
      await page.evaluate(`fetch(location.pathname).then((r) => r.text()).then((html) => new Promise((done) => {
        history.replaceState(null, "", "${home}/metodology/");
        addEventListener("load", () => setTimeout(done, 400), { once: true });
        document.open(); document.write(html); document.close();
        setTimeout(done, 2500);
      }))`);
      const guesses = await page.evaluate(`[...document.querySelectorAll("[data-nf-read] a")].map((link) => new URL(link.href).pathname)`);
      checks += 1;
      if (!guesses.some((path) => path.endsWith("/methodology/"))) failures.push(`missing page ${home}/metodology/: guesses ${guesses.join(", ") || "nothing"}, not /methodology/`);
    }
    // Issue 2: the slip with the answers turns over and back, and the dial changes the reply and the learners together.
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.viewport(width, height);
      for (const home of ["/", "/zh-cn/"]) {
        await visit(origin + home, 1);
        const slip = () => page.evaluate(`(() => { const k = document.querySelector("[data-key]"), m = new DOMMatrix(getComputedStyle(k.querySelector(".key-slip")).transform); return [k.querySelector("[data-key-turn]").getAttribute("aria-pressed"), Math.round(m.a)].join(" "); })()`);
        const turns = [await slip()];
        for (let i = 0; i < 2; i += 1) { await press("[data-key-turn]"); await page.evaluate("new Promise((done) => setTimeout(done, 950))"); turns.push(await slip()); }
        checks += 1;
        if (turns.join(", ") !== "false -1, true 1, false -1") failures.push(`answers ${width}px ${home}: ${turns.join(", ")}`);
        const state = () => page.evaluate(`(() => { const seen = (s) => [...document.querySelectorAll(s)].map((e, i) => getComputedStyle(e).visibility === "visible" && e.getClientRects().length ? i : -1).filter((i) => i >= 0).join("+"); return [seen(".arch-say"), [...document.querySelectorAll("[data-col]")].findIndex((c) => c.hasAttribute("data-on")), document.querySelector("[data-dial] input:checked").value, document.querySelector("[data-arch-stage] img").src.match(/arch-(\\d)/)[1]].join(" "); })()`);
        const states = [await state()];
        for (const stop of [4, 1]) {
          if (!await press(`.dial .stop:nth-of-type(${stop})`)) failures.push(`dial ${width}px ${home}: no stop ${stop}`);
          const there = [stop - 1, stop - 1, stop - 1, stop - 1].join(" ");
          let now = await state();
          for (let i = 0; i < 40 && now !== there; i += 1) { await page.evaluate("new Promise((done) => setTimeout(done, 200))"); now = await state(); }   // the blocks take their way
          states.push(now);
        }
        checks += 1;
        if (states.join(", ") !== "1 1 1 1, 3 3 3 3, 0 0 0 0") failures.push(`dial ${width}px ${home}: ${states.join(", ")}`);
      }
    }
    // Community: each of the three pairs of glasses on the cover can be picked up where it lies; no text stands in the way.
    for (const [width, height] of [[390, 844], [820, 1080], [1440, 900]]) {
      await page.viewport(width, height);
      for (const path of ["/community/", "/zh-cn/community/"]) {
        await visit(origin + path, 1);
        for (const pair of [1, 2, 3]) {
          await press(`.gl-pairs button:nth-child(${pair})`);
          const worn = await page.evaluate("document.querySelector('[data-glasses]').getAttribute('data-worn')");
          checks += 1;
          if (worn !== String(pair - 1)) failures.push(`glasses ${width}px ${path}: a click on pair ${pair} picks up ${worn === null ? "nothing" : `pair ${Number(worn) + 1}`}`);
          await page.evaluate("document.querySelector('[data-gl-down]').click()");
        }
      }
    }
    // Reading aids: the bar steps aside on the way down, a figure opens full screen, the arrow keys turn the page.
    await page.viewport(1440, 900);
    const key = async (name, code) => {
      await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code: name, windowsVirtualKeyCode: code });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code });
    };
    const rest = (ms) => page.evaluate(`new Promise((done) => setTimeout(done, ${ms}))`);
    const travel = (by) => page.evaluate(`(async () => { document.documentElement.style.scrollBehavior = "auto"; for (let i = 0; i < 12; i += 1) { scrollBy(0, ${by}); await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 16))); } await new Promise((done) => setTimeout(done, 600)); return Math.round(document.querySelector(".bar").getBoundingClientRect().bottom); })()`);
    for (const [path, next, previous] of [["/blog/arrogance-is-not-what-you-need/", "/blog/why-learning-resources-fail-to-reach-learners/", "/blog/after-you-have-beaten-everyone/"], ["/zh-cn/data/cases/fraction-misconception-001/", undefined, undefined], ["/archive/research-003/", "/archive/research-004/", "/archive/research-001/"]]) {
      await visit(origin + path, 1);
      const away = await travel(110);
      const back = await travel(-6);
      checks += 2;
      if (away > 2) failures.push(`bar ${path}: still ${away}px tall after reading down`);
      if (back < 40) failures.push(`bar ${path}: not back after scrolling up (${back}px)`);
      const link = (kind) => page.evaluate(`new URL(document.querySelector('[data-turn="${kind}"], .essay-nav a.${kind}').href).pathname`);
      const expected = [next ?? await link("next"), previous ?? await link("prev")];
      const landed = [];
      for (const [name, code] of [["ArrowRight", 39], ["ArrowLeft", 37]]) {
        await visit(origin + path, 1);
        landed.push(new URL(await page.navigation(() => key(name, code))).pathname);
      }
      checks += 2;
      if (landed.join(" ") !== expected.join(" ")) failures.push(`arrow keys ${path}: opened ${landed.join(" and ")}, not ${expected.join(" and ")}`);
    }
    for (const home of ["", "/zh-cn"]) {
      // a page with one picture (no arrows to press), and the same page with a second one put beside it before the viewer reads
      // the page: no page of the site has several of them now, but the next one that has gets its arrows
      for (const several of [false, true]) {
        const path = "/methodology/" + (several ? " with two pictures" : "");
        const put = several ? await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `new MutationObserver((_, watch) => { const fig = document.querySelector("main .fig-plate"), after = fig && fig.nextSibling;
            if (after) { watch.disconnect(); fig.after(fig.cloneNode(true)); } }).observe(document, { childList: true, subtree: true });` }) : null;
        await visit(origin + home + "/methodology/", 1);
        if (put) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: put.identifier });
        const opened = await press("main figure img[data-view]");
        await rest(700);
        const sheet = () => page.evaluate(`(() => { const d = document.querySelector("dialog.vw"), i = d && d.querySelector("img"), r = i && i.getBoundingClientRect(); return { open: !!d && d.open, n: d ? d.querySelector(".vw-n").textContent : "", keys: !!d && !d.querySelector(".vw-keys").hidden, inside: !!r && r.width > 300 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; })()`);
        const first = await sheet();
        await key("ArrowRight", 39);
        await rest(500);
        const second = await sheet();
        await key("Escape", 27);
        await rest(600);
        const closed = await page.evaluate(`!document.querySelector("dialog[open]") && document.activeElement.className === "vw-open" && ![...document.querySelectorAll("main figure img")].some((i) => i.style.visibility === "hidden")`);
        checks += 4;
        if (!opened || !first.open || !first.inside) failures.push(`figure ${home}${path}: it did not open inside the window`);
        if (/ 1$/.test(first.n) === several || first.keys !== several) failures.push(`figure ${home}${path}: ${first.n || "nothing"}, arrows ${first.keys ? "shown" : "hidden"}`);
        if (several === (first.n === second.n) || !second.inside) failures.push(`figure ${home}${path}: → stayed on ${second.n || "nothing"}`);
        if (!closed) failures.push(`figure ${home}${path}: Escape did not put it back`);
      }
      await visit(`${origin}${home}/archive/research-001/`, 1);
      await page.evaluate(`document.querySelectorAll("main details").forEach((part) => { part.open = true; })`);
      await rest(900);   // the parts unfold
      const lines = await press(".ax-pins a.ax-pinned") ? (await rest(900), await page.evaluate(`document.querySelectorAll(".ax-code .row").length`)) : 0;
      checks += 1;
      if (!(lines > 0) || await page.evaluate("location.pathname") !== `${home}/archive/research-001/`) failures.push(`code ${home}/archive/research-001/: a pinned link did not open its lines in place`);
    }
    // What a pointer passes over never moves the page: every conversation takes the same room over the Observatory's rows (a
    // long one used to push them down, and the pointer was on another plant), and the views' names keep their places. On a
    // phone the plant that was touched stays under the finger.
    for (const [width, height] of [[390, 844], [820, 1080], [1024, 768], [1440, 900], [2560, 1300]]) {
      await page.viewport(width, height);
      for (const path of ["/observatory/", "/zh-cn/observatory/"]) {
        await visit(origin + path, 1);
        const moved = await page.evaluate(`(() => {
          const phone = innerWidth <= 760, plate = document.querySelector(".ob-plate1"), out = [], top = (el) => el.getBoundingClientRect().top;
          const plants = [...plate.querySelectorAll(".ob-field [data-run]")], row = top(plate) + scrollY;
          for (const plant of plants) {
            if (phone) plant.scrollIntoView({ block: "center", behavior: "instant" });
            const before = top(plant);
            plant.click();
            const talk = [...document.querySelectorAll(".ob-one .ob-big")].pop(), box = talk.parentNode.getBoundingClientRect();
            if (Math.abs(phone ? top(plant) - before : top(plate) + scrollY - row) > 1) out.push("plant " + plant.dataset.run + " moves the rows");
            if (talk.lastElementChild.getBoundingClientRect().bottom > box.bottom + 1) out.push("plant " + plant.dataset.run + ": its conversation runs out of its place");
          }
          const names = [...document.querySelectorAll("[data-views] h3")], at = names.map(top);
          if (!phone) for (const name of names) {
            name.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
            if (!name.closest("li").hasAttribute("data-on") || names.some((other, i) => Math.abs(top(other) - at[i]) > 1)) out.push("view " + name.innerText.trim() + " moves the names");
          }
          // The tutors' rows are one height, however long a conversation is; on a phone each is one line that slides.
          const fields = [...plate.querySelectorAll(".ob-field")], rows = fields.map((f) => f.closest("li").getBoundingClientRect().height);
          if (Math.max(...rows) - Math.min(...rows) > 1) out.push("rows of " + rows.map(Math.round).join(", ") + " px");
          if (phone && !fields.every((f) => new Set([...f.querySelectorAll("[data-run]")].map((b) => Math.round(b.getBoundingClientRect().bottom))).size === 1 && (f.scrollWidth <= f.clientWidth || getComputedStyle(f).overflowX === "auto"))) out.push("a tutor's plants take more than one line");
          if (phone && plants.some((b) => b.getBoundingClientRect().width < 39.5)) out.push("a plant is narrower than a fingertip");
          if (document.documentElement.scrollWidth > innerWidth) out.push("the page scrolls sideways");
          return plants.length ? out : ["no plants"];
        })()`);
        checks += 1;
        if (moved.length) failures.push(`observatory ${width}px ${path}: ${moved.length} moves, ${moved.slice(0, 3).join("; ")}`);
      }
    }
    // Pointing at a plant keeps the same card lit in the other rows; a press opens that conversation in the tool.
    for (const home of ["", "/zh-cn"]) {
      await visit(`${origin}${home}/observatory/`, 1);
      const plant = `.ob-field [data-run="30"]`, id = await page.evaluate(`JSON.parse(document.querySelector("[data-plate-data]").textContent).runs[30].r`);
      const lit = await page.evaluate(`(async () => {
        document.querySelector('${plant}').dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
        await new Promise((done) => setTimeout(done, 400));
        const rows = [...document.querySelectorAll(".ob-plate1 li")].filter((row) => row.querySelector("[data-run]:not(.other)")).length;
        return { rows, dim: document.querySelectorAll(".ob-field .other").length };
      })()`);
      checks += 2;
      if (!(lit.rows > 2 && lit.dim > 20)) failures.push(`observatory ${home}/observatory/: the same card is lit in ${lit.rows} rows, ${lit.dim} plants step back`);
      // This press leaves the page, so it waits for the next page to load: a question still open on the page being left is lost with it.
      await page.call(bringToMiddle, plant);
      const at = await page.call(locate, plant, 0);
      await page.navigation(() => page.click(at.x, at.y));
      const opened = await page.evaluate(`(async () => { for (let i = 0; i < 60 && document.getElementById("drawer")?.hidden !== false; i += 1) await new Promise((done) => setTimeout(done, 100)); return location.pathname + location.hash + " " + (document.getElementById("drawer")?.hidden === false); })()`);
      if (opened !== `${home}/observatory/try/#overview?run=${id} true`) failures.push(`observatory ${home}/observatory/: a press on a plant opened ${opened}`);
      // Pointing at a view's name turns to its sheet; a press on the sheet opens that view in the tool.
      await visit(`${origin}${home}/observatory/`, 1);
      await page.call(bringToMiddle, "[data-views] li:nth-child(3) h3");
      await page.evaluate(`document.querySelector("[data-views] li:nth-child(3) h3").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }))`);
      await rest(1600);
      const sheets = await page.evaluate(`[...document.querySelectorAll("[data-views] figure")].filter((f) => f.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && f.getBoundingClientRect().height > 100).length`);
      const middle = await page.evaluate(`(() => { const r = document.querySelector("[data-views] li[data-on] figure a").getBoundingClientRect(), x = r.left + r.width / 2, y = Math.max(r.top, 0) + Math.min(r.height, innerHeight) / 3; return { x, y, own: document.elementFromPoint(x, y)?.closest("li")?.querySelector("h3 a").hash }; })()`);
      await page.navigation(() => page.click(middle.x, middle.y));
      const view = await page.evaluate("location.pathname + location.hash");
      checks += 2;
      if (sheets !== 1 || middle.own !== "#compare") failures.push(`observatory ${home}/observatory/: ${sheets} sheets are open, the one under the pointer is ${middle.own}`);
      if (!view.startsWith(`${home}/observatory/try/#compare`)) failures.push(`observatory ${home}/observatory/: a press on the sheet opened ${view}`);
      // A plant on the overview's sheet says which conversation it is, and a press on it opens that one.
      await visit(`${origin}${home}/observatory/`, 1);
      await page.call(bringToMiddle, "[data-views] li:nth-child(1) figure");
      await rest(600);
      const spot = await page.evaluate(`(() => { const f = document.querySelector("[data-views] li:nth-child(1) figure").getBoundingClientRect(), lang = document.documentElement.dataset.lang === "zh" ? "zh" : "en", s = JSON.parse(document.querySelector("[data-spots]").textContent).overview[lang][30]; return { x: f.left + s[1] * f.width / 1000, y: f.top + (s[2] - 8) * f.width / 1000, id: JSON.parse(document.querySelector("[data-plate-data]").textContent).runs[s[0]].r }; })()`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: spot.x - 4, y: spot.y });
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: spot.x, y: spot.y });
      await rest(500);
      const slip = await page.evaluate(`document.querySelector(".ob-slip")?.textContent.trim() || ""`);
      await page.navigation(() => page.click(spot.x, spot.y));
      const own = await page.evaluate("location.pathname + location.hash");
      checks += 2;
      if (!slip) failures.push(`observatory ${home}/observatory/: a plant on the overview's sheet says nothing`);
      if (own !== `${home}/observatory/try/#overview?run=${spot.id}`) failures.push(`observatory ${home}/observatory/: a press on a plant of the sheet opened ${own}, not ${spot.id}`);
      // "Open the sample" carries the bed over; whatever happens on the way, the tool ends with all its rows drawn.
      await visit(`${origin}${home}/observatory/`, 1);
      await page.call(bringToMiddle, ".cx-actions .cta-ink");
      const open = await page.call(locate, ".cx-actions .cta-ink", 0);
      await page.navigation(() => page.click(open.x, open.y));
      const bed = await page.evaluate(`(async () => {
        const fields = () => [...document.querySelectorAll("#board .tutors .field")];
        const drawn = (f) => { const c = f.querySelector("canvas.glass-row"); if (!c || !c.width || f.away) return false; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) return true; return false; };
        for (let i = 0; i < 120 && !(fields().length && fields().every(drawn) && !document.querySelector(".arrive")); i += 1) await new Promise((done) => setTimeout(done, 100));
        return { hash: location.hash, rows: fields().length, drawn: fields().filter(drawn).length, left: document.querySelectorAll(".arrive").length };
      })()`);
      checks += 1;
      if (!(bed.hash.startsWith("#overview") && bed.rows === 5 && bed.drawn === 5 && !bed.left)) failures.push(`observatory ${home}/observatory/: "Open the sample" left ${JSON.stringify(bed)}`);
    }
    // The first visit's notes go on with the reader, also when the views change by the rail; the first can be put away too.
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.viewport(width, height);
      for (const home of ["", "/zh-cn"]) {
        await visit(`${origin}${home}/observatory/try/`, 1);
        await page.evaluate(`localStorage.removeItem("teachometry-observatory-guide")`);
        await visit(`${origin}${home}/observatory/try/?first`, 1);
        const told = await page.evaluate(`(async () => {
          const pause = (ms) => new Promise((done) => setTimeout(done, ms)), note = () => document.querySelector(".gd-note"), door = () => note()?.querySelector(".gd-no");
          const wait = async (ok) => { for (let i = 0; i < 40 && !ok(); i += 1) await pause(100); return ok(); };
          const go = (view) => document.querySelector('#rail-list .rail-item[data-view="' + view + '"]').click();
          if (!await wait(door)) return "no first note on the desk";
          await pause(300);
          const first = document.querySelector(".gd-ring").getBoundingClientRect();
          if (getComputedStyle(note()).visibility === "hidden" || first.width < 30 || first.bottom < 30) return "the first note points at nothing";
          go("runs"); if (!await wait(() => !note())) return "the first note stays over another view";
          go("overview"); if (!await wait(() => note() && document.querySelector(".gd-round"))) return "the overview has no note of its own";
          await pause(500);
          const ring = document.querySelector(".gd-ring").getBoundingClientRect();
          if (ring.left < 0 || ring.right > innerWidth || ring.top < 0 || ring.bottom > innerHeight) return "the plant it speaks of is out of sight";
          scrollTo(0, 1800); await pause(300); const y = scrollY;
          go("compare"); if (!await wait(() => !note() && document.documentElement.dataset.view === "compare")) return "the second note stays over another view";
          history.back(); if (!await wait(() => document.querySelector(".gd-round"))) return "no note back on the overview";
          await pause(700); if (Math.abs(scrollY - y) > 60) return "a note takes a reader who came Back from " + y + " to " + Math.round(scrollY);
          go("desk"); if (!await wait(door)) return "no note back on the desk";
          door().click(); await pause(300);
          return note() || !localStorage.getItem("teachometry-observatory-guide") ? "the first note cannot be put away" : "";
        })()`);
        // Opened, the plant has a note beside its reason: the reason unfolded, in words that fit its verdict, not covered.
        await page.evaluate(`localStorage.removeItem("teachometry-observatory-guide")`);
        await visit(`${origin}${home}/observatory/try/?plant#overview`, 1);
        const opened = await page.evaluate(`(async () => {
          const pause = (ms) => new Promise((done) => setTimeout(done, ms)), note = () => document.querySelector("#drawer .gd-note");
          const wait = async (ok) => { for (let i = 0; i < 40 && !ok(); i += 1) await pause(100); return ok(); };
          if (!await wait(() => document.querySelector(".gd-round"))) return "no note on the overview";
          await pause(500);
          const ring = document.querySelector(".gd-ring").getBoundingClientRect(), x = ring.x + ring.width / 2, y = ring.bottom - ring.height / 3;
          const plant = document.elementsFromPoint(x, y).find((n) => n.matches("#board button.sp.fail"));
          if (!plant) return "the ring is not around a plant that failed";
          plant.click();
          if (!await wait(note)) return "no note beside the reason of the plant";
          await pause(500);
          const why = document.querySelector("#drawer .room-side .evidence")?.getBoundingClientRect(), said = note().getBoundingClientRect();
          if (!why?.height) return "the note speaks of a reason that is folded away";
          if (!/This is why it failed|它不合格的原因/.test(note().textContent)) return "the note of a plant that failed says " + note().textContent;
          if (said.left < why.right && said.right > why.left && said.top < why.bottom && said.bottom > why.top) return "the note lies over the reason it speaks of";
          document.getElementById("drawer-close").click();
          return await wait(() => !document.querySelector(".gd-note")) ? "" : "the note stays when the conversation is closed";
        })()`);
        checks += 2;
        for (const wrong of [told, opened]) if (wrong) failures.push(`observatory ${width}px ${home}/observatory/try/: ${wrong}`);
      }
    }
    // The newest essay's first lines hold to the foot of the window and stay clear of its name; a note stays in its margin.
    for (const [width, height] of [[1280, 720], [1440, 900], [2560, 1300]]) {
      await page.viewport(width, height);
      for (const [path, boxes] of [["/blog/", ".jx-copy"], ["/zh-cn/blog/", ".jx-copy"], ["/blog/arrogance-is-not-what-you-need/", ".sn"], ["/zh-cn/blog/arrogance-is-not-what-you-need/", ".sn"]]) {
        await visit(origin + path, 1);
        const { count, problems } = await page.call(wordsProbe, boxes);
        checks += 1;
        if (count === 0) failures.push(`words ${width}px ${path}: no ${boxes}`);
        problems.forEach((problem) => failures.push(`words ${width}px ${path}: ${problem}`));
      }
    }
    // Print: the controls are for the screen only.
    await page.viewport(1440, 900);
    await page.send("Emulation.setEmulatedMedia", { media: "print" });
    for (const path of ["/blog/arrogance-is-not-what-you-need/", "/archive/research-001/", "/charter/", "/data/cases/fraction-misconception-001/"]) {
      await visit(origin + path, 1);
      const left = await page.call(printProbe);
      checks += 1;
      left.forEach((problem) => failures.push(`print ${path}: ${problem} still shows`));
    }
    await visit(origin + "/contact/", 1);
    checks += 1;
    if ((await page.call(shownProbe, ["#contact-email"])).length !== 1) failures.push("print /contact/: the address is missing from the paper");
    await page.send("Emulation.setEmulatedMedia", { media: "" });
  };
  // Each part has a browser of its own, so they run side by side: one after another they no longer fit in CI's five minutes.
  const run = async (part) => {
    let browser;
    try {
      browser = await launchBrowser(executable);
      const page = await openPage(browser);
      // Pin the browser language: a Chinese browser is sent from / to /zh-cn/ by design.
      const { userAgent } = await browser.send("Browser.getVersion");
      await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "en-US" });
      const visit = async (url, zoom) => {
        await page.goto(url);
        if (zoom !== 1) await page.call(scaleText, zoom);
        await page.settled();
      };
      // clicks the first of these on the page
      const press = async (selector) => {
        await page.call(bringToMiddle, selector);
        const point = await page.call(locate, selector, 0);
        if (!point) return false;
        await page.click(point.x, point.y);
        await page.settled();
        return true;
      };
      const started = Date.now();
      await part({ page, visit, press });
      if (browser.failure) throw browser.failure;
      console.log(`  ${part.name}: ${Math.round((Date.now() - started) / 1000)} s`);
    } catch (error) { errors.push(error); }
    finally {
      try { await browser?.close(); } catch (error) { errors.push(error); }
    }
  };
  try {
    server = await serve(directory);
    origin = `http://127.0.0.1:${server.address().port}`;
    await Promise.all([barAndLibrary, edgesAndContents, groundAndNoScripts, controls].map(run));
  } catch (error) { errors.push(error); }
  finally {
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
  if (errors.length) {
    failures.forEach((failure) => console.error(`  - ${failure}`));
    throw new AggregateError(errors, "Spectrum hit test or cleanup failed");
  }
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
