// Observatory, part 14 of 24: The frame around the views (OBS-002 B-1, refined in B-1R): the rail of views in groups,
// the page bar with the view's name and the data that is open, the drawer that holds the rail on phones, back to the
// top, where each view was scrolled to, the page's own contents at the right edge, and Settings with the environment
// the page runs in. render() (app/02-core.js) draws the view, then calls renderShell with the scroll position read
// before anything on the page changed.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, AbortController, calm, catalogueNow, catEntry, chapterName, clear, code, CSS, DEMO, deskLight, deskWaiting,
  DOS, dossierEntry, dossierMemoKey, el, filterSummary, fmtInt, folderLine, GLASS, langName, M, MOTION, NURSERY,
  openDossier, quotaChip, RAIL_KEY, RAIL_QUERIES, railMode, relayout, render, sampleOn, setDeskLight, setView, spineMark,
  st, svg, systemWord, t, titleSpan, tryDeskLight, turnChapter, WB_TOKEN, WB_VIEWS, wbApi, wbCopy, wbGoOn, wbRunChip,
  workbenchAvailable */
/* exported BACKS, backUp, barSlip, nameCut, crossMark, keyOfView, railMark, viewWord, viewsThere, sortable, nextSort, sortHead, slideRows, topsOf, announce, readOnAt, readingAt, steady, latelyOpened, closeNav, envIssues, goWarnings, openSettings, renderContext, renderRail, renderRailFoot, renderShell, renderStatus, secRebuild, shellReset, slip, verAfterHello, verSync */

// ---------- the rail ----------
// The views, grouped by what a person is doing: running an evaluation, reading its results, checking the instruments
// behind them, and other evaluation systems read as they are. Only the views the open data has are listed, and nothing
// that is not built yet. With nothing open, the ways in (and the workbench, when the helper serves the page).
// The evaluations come first (OBS-002 B-2): the catalogue, and under it the chapters of the dossier that is open. The
// views after it read the whole folder, as before.
const RAIL_GROUPS = [[null, ["desk", "new"]], ["research", ["catalogue"]], ["run", ["workbench", "checks", "quota"]], ["results", ["overview", "compare", "runs"]], ["reliability", ["calibration", "probes"]],
  ["other", ["instruments"]]];
const VIEW_WORD = { start: "viewStart", desk: "viewDesk", new: "viewNew", catalogue: "viewCatalogue", workbench: "viewWorkbench", checks: "viewChecks", quota: "viewQuota", overview: "viewOverview", compare: "viewCompare",
  runs: "viewRuns", calibration: "viewCalibration", probes: "viewProbes", instruments: "viewInstruments" };
const viewWord = v => t(VIEW_WORD[v]), viewsThere = () => [...$("rail-list").querySelectorAll(".rail-item[data-view]")].map(b => b.dataset.view);
// One mark per view, drawn from the plates' own marks, in one thin stroke.
const RAIL_MARKS = {
  // the desk: a tray, papers waiting in it
  desk: [["path", { d: "M2.5 11.5h4.2l1.3 2h4l1.3-2h4.2M2.5 11.5v4.5h15v-4.5" }], ["path", { d: "M5 8.5h10M6.5 5.5h7" }]],
  // a new evaluation: a fresh sheet, a line being ruled on it
  new: [["path", { d: "M4.5 2.5h7.5l3.5 3.5v11.5h-11z" }], ["path", { d: "M12 2.5V6h3.5" }], ["path", { d: "M7 10h6.5M7 13h4" }], ["circle", { class: "fill", cx: 13.6, cy: 13, r: 1.1 }]],
  // the catalogue: a card index, one card drawn
  catalogue: [["path", { d: "M3 7.5h14v9H3z" }], ["path", { d: "M5 4.5h10M6.5 2.5h7M3 11h14" }], ["path", { d: "M8.5 13.5h3" }]],
  // the ways in: a contents page
  start: [["path", { d: "M3.5 5.5h1M7 5.5h9.5M3.5 10h1M7 10h9.5M3.5 14.5h1M7 14.5h6.5" }]],
  // a run under way: its track, done up to the marker
  workbench: [["path", { d: "M2.5 13.5h15M2.5 11v5M17.5 11v5" }], ["path", { d: "M2.5 13.5h8.5", "stroke-width": 2.6 }], ["path", { class: "fill", d: "M11 10.2L9 6.8h4z" }]],
  // the calls of a batch on one time line
  checks: [["path", { d: "M2.5 3.5v13" }], ["path", { d: "M5 5.5h5M8 9.5h8M5.5 13.5h3M11 13.5h5.5" }]],
  // the water line of what is left
  quota: [["path", { d: "M4.5 4v11a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5V4" }], ["path", { d: "M6.5 10.5h7", "stroke-dasharray": "2 1.7" }]],
  // a specimen: head, stem and two leaves
  overview: [["circle", { cx: 10, cy: 4.8, r: 2.3 }], ["path", { d: "M10 7.1v9.9M10 11.6c-1.7-.2-3.2-1.2-3.9-2.8M10 14.4c1.7-.2 3.2-1.2 3.9-2.8M7 17h6" }]],
  // two setups side by side
  compare: [["rect", { x: 2.5, y: 4.5, width: 15, height: 11, rx: 1.5 }], ["path", { d: "M10 4.5v11" }], ["circle", { class: "fill", cx: 6.25, cy: 10, r: 1.6 }],
    ["circle", { cx: 13.75, cy: 10, r: 1.6 }]],
  // a transcript: the tutor's lines, and the student's set in
  runs: [["path", { d: "M3 5h12M3 8.5h9M6.5 12h10.5M3 15.5h10" }]],
  // a reticle
  calibration: [["circle", { cx: 10, cy: 10, r: 5.2 }], ["path", { d: "M10 2v3.2M10 14.8V18M2 10h3.2M14.8 10H18" }], ["circle", { class: "fill", cx: 10, cy: 10, r: 1 }]],
  // a probe into a surface
  probes: [["path", { d: "M2.5 15.5h15M6 4.2l5.6 11.3M9.3 17.6c1.5-.9 3-.9 4.6 0" }], ["circle", { class: "fill", cx: 5.6, cy: 3.6, r: 1.5 }]],
  // a dial: another instrument, read on its own scale
  instruments: [["path", { d: "M3.5 14.5a6.5 6.5 0 0 1 13 0M10 8v1.4M5.4 9.9l1 1M14.6 9.9l-1 1M10 14.5l3.1-4.2M2.5 14.5h15" }], ["circle", { class: "fill", cx: 10, cy: 14.5, r: 1.2 }]],
};
function railMark(view) {
  const n = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true", focusable: "false" });
  for (const [tag, attrs] of RAIL_MARKS[view] || []) n.append(svg(tag, attrs));
  return n;
}
// The view the page shows: "start" for the ways in (nothing open, not the workbench, not on its way).
const shellView = () => (st.dataset || st.view === "workbench" || st.view === "new" || (DEMO && st.sampleLoading === true) ? st.view : "start");
function railGroups() {
  const d = st.dataset;
  if (!d) return DEMO && st.sampleLoading === true ? [] : [[null, ["start", ...(workbenchAvailable() ? ["new", "workbench"] : [])]]];
  const has = { desk: true, new: workbenchAvailable(), catalogue: true, workbench: workbenchAvailable(), checks: true, quota: !DEMO, overview: true, compare: true, runs: true,
    calibration: M.calibrationBatches(d).length > 0, probes: M.probeBatches(d).length > 0, instruments: !!st.inst && st.inst.order.length > 0 };
  return RAIL_GROUPS.map(([g, list]) => [g, list.filter(v => has[v])]).filter(([, list]) => list.length);
}
// Built again only when the list of views changes, so the button in focus stays the same button.
let railKey = null, railRuns = null;
function renderRail(vs) {
  const list = $("rail-list"), groups = railGroups(), open = st.dataset && st.view === "dossier" ? dossierEntry() : null;
  const key = JSON.stringify([groups, open ? open.id : null]);
  if (key !== railKey) {
    railKey = key;
    clear(list);
    for (const [g, views] of groups) {
      const box = el("div", { class: "rail-group", role: g ? "group" : null, "aria-labelledby": g ? "rail-g-" + g : null });
      if (g) box.append(el("p", { class: "rail-group-name", id: "rail-g-" + g }));
      for (const v of views) {
        box.append(el("button", { type: "button", class: "rail-item", "data-view": v, onclick: () => railGo(v) },
          railMark(v), el("span", { class: "label" }), el("span", { class: "n" }), el("kbd", { class: "rail-key", "aria-hidden": "true" })));
      }
      list.append(box);
    }
    // An open dossier's chapters stand under the views, so opening one moves none of them.
    if (open) list.append(railChapters(open));
  }
  // Inside a dossier the conversations in view are its own; the rail keeps the count of the view it names.
  if (vs && st.view !== "dossier") railRuns = vs.length;
  const current = shellView(), counts = { runs: vs ? railRuns : null, instruments: st.inst && st.inst.order.length ? st.inst.order.length : null,
    catalogue: st.dataset ? catalogueNow().entries.length : null, desk: st.dataset ? deskWaiting() : null };
  renderLately();
  for (const g of list.querySelectorAll(".rail-group-name")) g.textContent = t("railGroup_" + g.id.slice("rail-g-".length));
  for (const b of list.querySelectorAll(".rail-item")) {
    const v = b.getAttribute("data-view");
    if (v === current) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    b.classList.toggle("rail-parent", v === "catalogue" && current === "dossier");
    b.querySelector(".label").textContent = t(VIEW_WORD[v]);
    b.querySelector(".n").textContent = st.dataset && counts[v] != null ? railCount(counts[v]) : "";
    b.querySelector(".rail-key").textContent = keyOfView(v) || "";
  }
  for (const b of list.querySelectorAll(".rail-ch")) {
    const ch = b.getAttribute("data-ch");
    if (st.dossier && ch === st.dossier.ch) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    b.querySelector(".label").textContent = t("ch_" + ch);
  }
  const sub = list.querySelector(".rail-sub");
  if (sub && open) { sub.setAttribute("aria-label", t("dosChapters", { e: open.title })); const name = sub.querySelector(".rail-sub-name"); name.textContent = open.title; name.classList.toggle("mono", !open.named); }
  railTips();
}
// The open view's tab is one slip of paper that glides along the rail to the view (or the chapter) chosen next.
const TAB = { n: el("span", { class: "rail-mark", "aria-hidden": "true" }), at: null };
function placeTab(glide) {
  const list = $("rail-list"), cur = list.querySelector('.rail-ch[aria-current="page"]') || list.querySelector('.rail-item[aria-current="page"]');
  if (TAB.n.parentElement !== list) list.prepend(TAB.n);
  const a = list.getBoundingClientRect(), b = cur && cur.getBoundingClientRect(), was = TAB.at;
  TAB.n.hidden = !b || !b.width;
  if (TAB.n.hidden) { TAB.at = null; return; }
  const to = { left: b.left - a.left + "px", top: b.top - a.top + "px", width: b.width + "px", height: b.height + "px" };
  if (was && Object.keys(to).every(k => was[k] === to[k])) return;
  TAB.at = to;
  Object.assign(TAB.n.style, to);
  if (glide && was && smooth() && typeof TAB.n.animate === "function") TAB.n.animate([was, to], { duration: 340, easing: "cubic-bezier(.3, .75, .2, 1)" });
}
if (window.ResizeObserver) new window.ResizeObserver(() => placeTab(false)).observe($("rail-list"));
// The dossiers opened last, three of them under the views: the way back to one of them is one press from anywhere. Kept
// in this browser, by their ids alone; one the open data does not have is not listed.
const LATELY_KEY = "premium-dashboard-lately", LATELY_KEEP = 24, LATELY_SHOWN = 3;
const lately = (() => { try { const v = JSON.parse(localStorage.getItem(LATELY_KEY) || "[]"); return Array.isArray(v) ? v.filter(x => typeof x === "string").slice(0, LATELY_KEEP) : []; } catch { return []; } })();
function latelyOpened(id) {
  lately.splice(0, lately.length, id, ...lately.filter(x => x !== id).slice(0, LATELY_KEEP - 1));
  try { localStorage.setItem(LATELY_KEY, JSON.stringify(lately)); } catch { /* storage unavailable: kept for this page only */ }
}
function renderLately() {
  const box = clear($("rail-lately")), open = st.view === "dossier" && st.dossier ? st.dossier.id : null;
  const list = st.dataset ? lately.filter(id => id !== open).map(catEntry).filter(Boolean).slice(0, LATELY_SHOWN) : [];
  box.hidden = !list.length;
  if (!list.length) return;
  box.append(el("p", { class: "rail-group-name", id: "rail-g-lately", text: t("railLately") }), ...list.map(e =>
    el("button", { type: "button", class: "rail-book", "data-id": e.id, "aria-label": e.title + " · " + systemWord(e), onclick: () => { if (navIsOpen()) closeNav(true); MOTION.turn(() => openDossier(e.id)); } },
      spineMark(e.system), titleSpan(e))));
}
// The open dossier's seven chapters, under Evaluations: a second level, set in, numbered, smaller than the views. A
// chapter with nothing in the loaded files for it is listed all the same (it says what is missing), in fainter ink.
function railChapters(e) {
  const support = DOS.chapterSupport(e);
  return el("div", { class: "rail-sub", role: "group" },
    el("p", { class: "rail-sub-name mono", "aria-hidden": "true" }),
    ...support.map(({ ch, no, level }) => el("button", { type: "button", class: "rail-ch" + (level === "none" ? " empty" : ""), "data-ch": ch, onclick: () => railChapter(ch) },
      el("span", { class: "no", text: no }), el("span", { class: "label" }))));
}
function railChapter(ch) {
  const drawer = navIsOpen();
  if (drawer) closeNav(true);
  if (st.dossier && ch === st.dossier.ch) { toTop(); return; }
  turnChapter(ch, () => { if (drawer) $("view-title").focus({ preventScroll: true }); });
}
// A count of five digits or more is written short (12K, 1.23万) so the 216 px rail keeps each name on one line; the
// exact number is on the view itself.
function railCount(n) {
  if (n < 10000) return String(n);
  try { return new Intl.NumberFormat(st.lang === "zh" ? "zh-CN" : "en", st.lang === "zh" ? { notation: "compact", maximumSignificantDigits: 3 } : { notation: "compact", maximumFractionDigits: 0 }).format(n); } catch { return String(n); }
}
// Folded, the rail shows marks alone: each names its view on hover and focus (its name stays for screen readers). Full,
// the names are on screen, so no hover repeats them; in a low window a dossier's chapters are their numbers alone (index.html).
const RAIL_LOW = window.matchMedia("(max-height: 1139px)");
function railTips() {
  const form = document.documentElement.getAttribute("data-rail"), folded = form === "compact", low = form !== "drawer" && RAIL_LOW.matches;
  for (const b of document.querySelectorAll("#rail .rail-item, #rail .rail-tool, #rail .rail-ch")) {
    const word = b.querySelector(".label, .word"), no = b.querySelector(".no");
    if (word && (folded || (no && low))) b.setAttribute("data-tip", (no ? no.textContent + " · " : "") + word.textContent + (b.dataset.view && keyOfView(b.dataset.view) ? "　" + keyOfView(b.dataset.view) : "")); else b.removeAttribute("data-tip");
  }
}
try { RAIL_LOW.addEventListener("change", railTips); } catch { /* an old browser: told anew with the next view */ }
// A view chosen in the rail. The open view again: back to its top.
function railGo(view) {
  const drawer = navIsOpen();
  if (drawer) closeNav(true);
  if (view === shellView()) { toTop(); return; }
  MOTION.turn(() => {
    setView(view === "start" ? "desk" : view);
    const name = t(VIEW_WORD[shellView()]);
    announce(t(SHELL.restored ? "viewRestored" : "viewNow", { v: name }));
    if (drawer) $("view-title").focus({ preventScroll: true });
  });
}
$("rail-home").addEventListener("click", () => railGo(st.dataset ? "desk" : "start"));
function renderFold() {
  $("rail-home").setAttribute("aria-label", t("title")); $("rail-home").setAttribute("data-tip", t("title"));
  const folded = document.documentElement.getAttribute("data-rail") === "compact", b = $("rail-fold");
  b.querySelector(".word").textContent = t(folded ? "railUnfold" : "railFold");
  b.setAttribute("aria-expanded", folded ? "false" : "true");
  $("settings-open").querySelector(".word").textContent = t("settings");
  railTips();
}
// The rail's foot holds Settings and folding. The environment the page runs in is in Settings; what stops work (the
// helper lost, a Core this page cannot use) also marks Settings, the page bar and the workbench.
function renderRailFoot() {
  const issues = envIssues();
  $("settings-dot").hidden = !issues.length;
  $("settings-open").setAttribute("aria-label", t("settings") + (issues.length ? " · " + issues.join(" · ") : ""));
  if (!$("settings").hidden) renderSettings();
}

// ---------- the page bar ----------
const BASE_TITLE = document.title;
// Filters that narrow every view, as words; the ones the loaded data starts with are left out.
function activeFilters() {
  const d = st.dataset, f = st.f, out = [];
  // A dossier's batch is its scope, not a filter; the catalogue has its own search.
  if (st.view === "dossier" || st.view === "catalogue" || st.view === "desk" || st.view === "new") return out;
  if (f.version && d.judgeVersions.length && f.version !== d.judgeVersions[0]) out.push(t("fVersion") + " " + f.version);
  if (f.batch !== "all") out.push(t("fBatch") + " " + f.batch);
  if (f.lang !== "all") out.push(langName(f.lang));
  if (f.cards !== "latest") out.push(t("allVersions"));
  if (f.tutor !== "all") out.push(f.tutor);
  if (f.card !== "all") out.push(f.card);
  return out;
}
// The data that is open and its state, at every scroll position: what it is (synthetic or a folder), how much, whether
// filters narrow it, whether a link waits for other data, and how many kinds of problem were found reading it.
let statusRaw = "";
function renderStatus() {
  if (shutBar) shutBar(false);
  const box = el("p"), d = st.dataset;
  let short = null, kind = "none", text = t("statusNone");
  if (!d && (st.reading || st.sampleLoading === true)) text = null; // the page says it large (render, app/02)
  else if (st.reading) { kind = "loading"; text = t("readingFolder", { name: st.reading.name, n: fmtInt(st.reading.files) }); }
  else if (!d && st.sampleLoading === "failed") { kind = "failed"; text = t("statusFailed"); }
  else if (d) {
    const vars = { runs: d.runs.length, batches: d.batches.length, name: st.source.name || "", f: st.source.folders || 1 };
    kind = st.source.kind === "sample" ? "sample" : "folder";
    text = kind === "sample" ? t(st.source.demo === "compare" ? "sourceCompareDemo" : "sourceSample", vars) : folderLine(d, vars);
    // In the bar a word or two; pressed, the whole of it.
    short = kind === "sample" ? (st.source.demo === "compare" ? text.split(" · ")[0] : t("srcSample")) : vars.name ? (st.lang === "zh" ? "「" + vars.name + "」" : "“" + vars.name + "”") : text;
  }
  // The words are on screen; a hover gives them in full only when the bar has cut them (see fitStatus).
  if (short) {
    const src = el("button", { type: "button", class: "st-src " + kind, "aria-label": text }, el("span", { text: short }));
    barSlip(src, () => [el("p", { class: "slip-say", text: kind === "sample" ? t("srcSampleSay") : t("srcFolderSay", { name: st.source.name || "" }) }), el("p", { class: "slip-note", text: text.split(" · ").slice(1).join(" · ") || text }),
      ...(st.intake && !DEMO ? [el("button", { type: "button", class: "slip-item slip-line", onclick: () => { st.intakeOpen = true; render(); const n = $("intake"); if (n) n.scrollIntoView({ block: "nearest" }); } }, el("span", { text: t("findIntake") }))] : [])]);
    box.append(src);
  } else if (text) box.append(el("span", { class: "st-src " + kind }, el("span", { text })));
  // Most serious first: what stops work (the helper, Core), then reading problems. On a narrow bar the source line
  // gives way first, then the less serious chips.
  const env = envIssues();
  if (env.length) box.append(el("button", { type: "button", class: "st-chip trouble env", "data-tip": env.join("\n"), onclick: () => openSettings() }, t("statusEnv")));
  const run = wbRunChip();
  if (run) box.append(run);
  // A running replay planned at another commit than the checkout's now: said beside it, never acted on.
  const diff = verRunDiff();
  VER.diff = !!diff;
  if (diff) box.append(el("button", { type: "button", class: "st-chip stays ver-diff", "data-tip": verCap(t("verRunText", { a: diff.run.slice(0, 7), b: diff.now.slice(0, 7) })), onclick: () => openSettings() }, t("statusVerDiff")));
  const kinds = d ? new Set(d.warnings.map(w => w.code)).size : 0;
  if (kinds) box.append(el("button", { type: "button", class: "st-chip trouble", "data-tip": t("statusProblemsTip"), onclick: goWarnings }, t(kinds === 1 ? "statusProblem1" : "statusProblems", { n: kinds })));
  // A new evaluation and the workbench stand without a folder: an address that names one of them waits for nothing.
  if (st.pendingHash && !WB_VIEWS.has(M.decodeViewState(st.pendingHash).view)) box.append(el("span", { class: "st-chip", "data-tip": t("linkWaiting"), tabindex: "0" }, t("statusLink")));
  const quota = quotaChip();
  if (quota) box.append(quota);
  const filters = d ? activeFilters() : [];
  if (filters.length) box.append(el("button", { type: "button", class: "st-chip", "data-tip": t("statusFilteredTip", { f: filters.join(" · ") }), onclick: goFilters }, t("statusFiltered")));
  HEADS.data = text || "";
  // The same words as before stay as they stand: nothing to measure again.
  const raw = box.innerHTML;
  if (raw === statusRaw) return;
  statusRaw = raw;
  $("source").replaceChildren(...box.childNodes);
  barOne();
  if (!statusSize) { fitStatus(); return; }
  statusSize.disconnect(); statusSize.observe($("source")); // measured once more, when the page is laid out for the next frame
}
// The drawer's bar is one line (look.css) while there is no more to say than the data's name and how many quota
// reminders there are. So opening the sample or a folder does not push the page down; only the narrowest phones need the second for the reminder.
// "No data loaded" steps aside on a phone for a run or a fault (look.css).
const unsaid = src => src.classList.contains("none") && window.getComputedStyle(src).display === "none";
function barOne() {
  const n = $("source").children;
  document.documentElement.classList.toggle("bar-one", n.length < 2 || (n.length === 2 && unsaid(n[0])) || (n.length === 2 && n[1].classList.contains("quota") && window.innerWidth >= 360));
}
// A full bar: the source keeps a few words and the less serious chips step aside whole (never cut, never focusable
// while unseen); what they say is also at the top of the view. The most serious chip always stays.
function fitStatus() {
  const box = $("source"), src = box.querySelector(".st-src"), chips = [...box.querySelectorAll(".st-chip")];
  if (!src) return;
  barOne();
  for (const c of chips) { c.hidden = false; c.removeAttribute("data-say"); }
  src.classList.remove("mark");
  if (unsaid(src)) { if (box.scrollWidth > box.clientWidth + 1) document.documentElement.classList.remove("bar-one"); return; }
  const full = () => box.scrollWidth > box.clientWidth + 1 || src.clientWidth < 96;
  const quota = chips.find(c => c.classList.contains("quota"));
  const quiet = chips.filter(c => !c.classList.contains("trouble") && !c.classList.contains("stays"));
  // The quota's alert has four lengths: it says less before anything is hidden, and is itself the last to go.
  if (quota && full()) quota.setAttribute("data-say", "m");
  for (let i = quiet.length - 1; i >= 0 && full(); i--) quiet[i].hidden = true;
  if (quota && full()) quota.setAttribute("data-say", "s");
  if (quota && full() && chips.some(c => c !== quota && !c.hidden)) quota.hidden = true;
  // On a phone's one line the data's name is its mark before the quota's words go, and the quota its own mark and the number after that.
  const one = document.documentElement.classList.contains("bar-one") && !!quota;
  if (one && full()) { src.classList.add("mark"); if (box.scrollWidth > box.clientWidth) quota.setAttribute("data-say", "x"); }
  // Cut short, the source line keeps its full words as a hover; whole, it needs none.
  const words = src.firstChild, cut = !!words && words.scrollWidth > words.clientWidth + 1;
  if (cut) src.setAttribute("data-tip", words.textContent); else src.removeAttribute("data-tip");
  // Beside a long name on a phone the sample is its mark alone rather than half a word; a folder's name still says something cut.
  if (cut && !one && document.documentElement.classList.contains("bar-one")) src.classList.toggle("mark", src.classList.contains("sample") || words.clientWidth < 56);
}
const statusSize = window.ResizeObserver ? new window.ResizeObserver(() => fitStatus()) : null;
if (statusSize) statusSize.observe($("source"));
function goWarnings() {
  const w = $("warnings");
  if (w.hidden) return;
  w.scrollIntoView({ block: "start", behavior: smooth() ? "smooth" : "auto" });
  w.focus({ preventScroll: true });
}
function goFilters() {
  window.scrollTo({ top: 0, behavior: smooth() ? "smooth" : "auto" });
  const b = $("context").querySelector("select");
  if (b) b.focus({ preventScroll: true });
}
// Which filters the view reads, with the way to change them and to copy the link: in the page bar where the window is
// wide enough for it, else as the view's first line.
const CONTEXT_WIDE = "(min-width: 1760px)";
function placeContext() {
  let wide = false;
  try { wide = window.matchMedia(CONTEXT_WIDE).matches; } catch { /* an old browser: the line under the bar */ }
  const box = $("context"), home = $(wide ? "bar-context" : "notes");
  if (box.parentElement !== home) home.append(box);
  notesShown();
}
function notesShown() { const notes = $("notes"); notes.hidden = ![...notes.children].some(c => !c.hidden); }
try { window.matchMedia(CONTEXT_WIDE).addEventListener("change", placeContext); } catch { /* as above */ }
function renderContext(show) {
  placeContext();
  const box = clear($("context"));
  // Only where the view reads them: a dossier has its own batch, and the rest of the views no filters at all.
  box.hidden = !st.dataset || st.view === "dossier" || !(show.board || show.compare || show.runs || show.ops);
  if (!box.hidden) box.append(filterSummary());
}

// ---------- scrolling ----------
// Each view keeps where it was scrolled to, for as long as what it shows stays the same: the same data, filters, list
// search, batch picked and language. Coming back to it puts it there again; anything else starts at the top. The
// browser scrolls the document itself, so keys, find in page and the back button work as anywhere else.
const SHELL = { shown: null, name: "", memo: new Map(), sig: "", reset: false, loads: 0, restored: false, back: null };
// The page puts each view in its place itself. Left to the browser, Back would first scroll the view being left to the
// place of the address it goes back to, before the address is read, and that view would keep the wrong place.
try { window.history.scrollRestoration = "manual"; } catch { /* an old browser or a closed frame: the browser's own rule */ }
function shellReset() { SHELL.reset = true; SHELL.loads += 1; }
function scrollSig() {
  const rf = st.runFilter;
  return JSON.stringify([SHELL.loads, st.lang, st.f, rf.state, rf.q, rf.disagree, rf.spot, rf.transport, rf.focus, st.limit, st.calib, st.probe,
    st.view === "catalogue" ? st.cat : null]);
}
// Parts of a view redraw themselves without render() (the list's search, its tabs, "show more"): once the handlers have
// run, the signature catches up, so the place kept for the view matches what it last showed.
for (const type of ["click", "change", "keydown", "input"]) {
  document.addEventListener(type, () => setTimeout(() => { if (SHELL.shown && SHELL.shown === memoKey()) SHELL.sig = scrollSig(); }, 0));
}
// What the page is called in the browser's tab and history, on a printed sheet and as a saved PDF: the conversation that is
// open, or the tutor whose page it is, and else the view.
function nameThePage() {
  const open = !$("drawer").hidden ? $("drawer-title") : st.view === "runs" && !$("tutor").hidden ? $("tutor").querySelector(".tutor-name") : null;
  document.title = (open ? open.textContent + " · " : "") + SHELL.name + " · " + BASE_TITLE;
  HEADS.view = t("title") + " · " + (open ? open.textContent : SHELL.name);
}
// Where a place's scroll position is kept: per view, and per chapter of each dossier.
const memoKey = () => dossierMemoKey() || shellView();
const smooth = () => { try { return !window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
function renderShell(y) {
  const view = shellView(), place = memoKey(), dos = view === "dossier" ? dossierEntry() : null;
  // A dossier's page is its chapter; the dossier itself is named at the top of the chapter and in the tab's title.
  const name = dos ? chapterName(st.dossier.ch) : t(VIEW_WORD[view] || "title");
  SHELL.restored = false;
  // First all that is written, then all that is measured, so that the page is laid out once and not after every part.
  $("view-title").textContent = name;
  SHELL.name = name + (dos ? " · " + dos.title : "");
  nameThePage();
  $("rail").setAttribute("aria-label", t("navLabel"));
  $("nav-close").setAttribute("aria-label", t("navClose"));
  renderStatus();
  renderRailFoot();
  renderFold();
  // What the page has no notes for takes no room, and that before a kept place is measured against its height.
  notesShown();
  if (SHELL.reset) {
    const back = SHELL.back && SHELL.back.view === view ? SHELL.back.id : null;
    Object.assign(SHELL, { reset: false, back: null });
    SHELL.memo.clear();
    if (back && $(back)) wbGoOn(back, false, true); else window.scrollTo(0, 0);
  }
  else if (SHELL.shown && place !== SHELL.shown) {
    SHELL.memo.set(SHELL.shown, { y, sig: SHELL.sig });
    const kept = SHELL.memo.get(place);
    if (kept && kept.y > 0 && kept.sig === scrollSig()) { window.scrollTo(0, Math.min(kept.y, Math.max(0, document.documentElement.scrollHeight - window.innerHeight))); SHELL.restored = true; }
    else window.scrollTo(0, 0);
  }
  SHELL.shown = place;
  SHELL.sig = scrollSig();
  findTitle();
  secRebuild();
  placeTab(true);
  onScrollNow();
}
// Draws a part of the page again without moving the page. find names what was pressed (it may be made anew): it stays where it
// is on the screen, whatever opened or shut above it.
function steady(draw, find) {
  const at = () => { const n = find ? find() : null; return n ? n.getBoundingClientRect().top : null; };
  const main = $("main"), y = window.scrollY, was = at();
  main.style.minHeight = main.offsetHeight + "px";
  draw();
  main.style.minHeight = "";
  const now = at();
  window.scrollTo(0, was === null || now === null ? y : window.scrollY + now - was);
}
// On a phone what only backs an answer up stands shut under its title until that is pressed (look.css, .backs); on a wider page,
// and on paper, it is all there and the button is not. key: what it is remembered by, as long as the page is open.
const BACKS = new Set();
function backUp(key, head, rest) {
  const on = () => BACKS.has(key), title = head.querySelector("h2, h3"), say = () => {
    b.setAttribute("aria-expanded", String(on()));
    for (const n of [head, ...rest]) n.classList.toggle("backs-off", !on());
  };
  const b = el("button", { type: "button", class: "backs-b", "aria-label": title.firstChild.textContent.trim(), onclick: () => { if (on()) BACKS.delete(key); else BACKS.add(key); say(); relayout(); } });
  head.classList.add("backs"); head.append(b); say();
}
// The plate being read and how far into it, for the same place in the other language, whose plates have other heights.
function readingAt() {
  const under = $("bar").offsetHeight, list = secPlates(), i = list.findLastIndex(n => n.getBoundingClientRect().top <= under + 1);
  if (i < 0) return { y: window.scrollY };
  const box = list[i].getBoundingClientRect();
  return { i, into: (under - box.top) / Math.max(1, box.height) };
}
function readOnAt(at) {
  const n = at && Number.isInteger(at.i) ? secPlates()[at.i] : null, box = n && n.getBoundingClientRect();
  if (box) window.scrollTo(0, window.scrollY + box.top + at.into * box.height - $("bar").offsetHeight);
  else if (at && Number.isFinite(at.y)) window.scrollTo(0, at.y);
}
// A printed page is laid out at its own width: the plants find their places again on it, and once more on the screen after.
// The browser counts its sheets before it says so, on what stands there then. So the rows take the paper's width already when it
// is about to print, or rows as tall as the screen's would leave blank sheets at the end.
// The running heads of a printed page (look.css, "on paper") are written only then: on the root they would have every element
// of the page read its style again at each change of view.
const HEADS = { view: "", data: "" };
const toPaper = on => {
  if (on) for (const k of ["view", "data"]) document.documentElement.style.setProperty("--head-" + k, JSON.stringify(HEADS[k]));
  if (document.documentElement.classList.toggle("to-paper", on) || !on) { GLASS.press(on); relayout(); NURSERY.relay(); }
};
window.addEventListener("beforeprint", () => toPaper(true));
window.addEventListener("afterprint", () => toPaper(false));
// Firefox prints a copy of the page as it stands now, at the window's width: there the paper's own width stays, and the plants
// are set once more under the print rules.
const COPIES = Boolean(window.CSS && CSS.supports("-moz-appearance", "none"));
try { window.matchMedia("print").addEventListener("change", e => { if (COPIES) { if (e.matches) { relayout(); NURSERY.relay(); } return; } document.documentElement.classList.remove("to-paper"); GLASS.press(e.matches); relayout(); NURSERY.relay(); }); } catch { /* an old browser prints what the screen shows */ }
let scrollLast = 0;
// The view's name stands in the bar once the view's own large title has gone under it, not beside it.
let bigTitle = null;
function findTitle() {
  // A dossier's page is a chapter, which its large title does not name.
  const n = st.view === "dossier" ? null : [...$("main").querySelectorAll("h2")].find(x => x.getClientRects().length);
  bigTitle = n && Number.parseFloat(window.getComputedStyle(n).fontSize) >= 34 ? n : null;
}
function titleInBar() {
  const bar = $("bar"), up = !!bigTitle && bigTitle.isConnected && bigTitle.getBoundingClientRect().bottom > bar.offsetHeight;
  if (bar.classList.contains("untitled") === up) return;
  const status = $("source"), was = status.getBoundingClientRect().left;
  bar.classList.toggle("untitled", up);
  const by = was - status.getBoundingClientRect().left;
  if (by && smooth() && typeof status.animate === "function") status.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.3, .7, .2, 1)" });
}
// On a phone (the rail is a drawer) the bar is two lines high. Its second line steps back once one has read a little way
// down and returns at a short pull up, near the top, or when something on it is in use.
let barMark = 0;
function barLine(y) {
  const root = document.documentElement, less = root.classList.contains("bar-less"), used = $("source").contains(document.activeElement) || !!document.querySelector("#bar .slip:not([hidden])");
  barMark = less ? Math.max(barMark, y) : Math.min(barMark, y); // the point the page last turned at
  const next = y > 90 && !used && (less ? barMark - y < 14 : y - barMark > 24);
  if (next !== less) { root.classList.toggle("bar-less", next); barMark = y; }
}
function onScrollNow() {
  const y = window.scrollY;
  titleInBar();
  // Which way the page last went: a narrow window offers the way back to the top only on the way up (index.html, .totop).
  if (Math.abs(y - scrollLast) > 2) { $("totop").classList.toggle("back", y < scrollLast); scrollLast = y; }
  $("bar").classList.toggle("scrolled", y > 0);
  barLine(y);
  $("totop").classList.toggle("on", y > window.innerHeight * 1.2);
  secOnScroll(y);
}
let scrollFrame = 0;
window.addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = window.requestAnimationFrame(() => { scrollFrame = 0; onScrollNow(); });
}, { passive: true });
// Back to the top: a glide over a few screens, a jump from further down (or when motion is reduced). The view's name
// takes the focus, so the keyboard starts again from the top too.
function toTop() {
  window.scrollTo({ top: 0, behavior: smooth() && window.scrollY < window.innerHeight * 3 ? "smooth" : "auto" });
  $("view-title").focus({ preventScroll: true });
}
function announce(text) {
  const n = $("view-status");
  n.textContent = "";
  setTimeout(() => { n.textContent = text; }, 40);
}

// ---------- a slip of paper under a button ----------
// Opened by its button, shut by a press anywhere else, by Escape, or by choosing something on it. fill, when what stands on
// it is made anew each time (it then places the focus itself).
function slip(button, panel, fill) {
  const set = open => {
    if (panel.hidden === !open) return;
    panel.hidden = !open; button.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true); } else { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); }
  };
  const away = e => { if (!panel.contains(e.target) && !button.contains(e.target)) set(false); };
  const key = e => { if (e.key !== "Escape") return; e.stopPropagation(); const inside = panel.contains(document.activeElement); set(false); if (inside) button.focus(); };
  button.addEventListener("click", () => {
    const open = panel.hidden;
    set(open);
    if (!open) return;
    if (fill) { fill(); return; }
    const first = panel.querySelector("button, input, select");
    if (first) first.focus({ preventScroll: true });
  });
  return set;
}

// The page bar's own slip: what one of its short words stands for, under that word. lines makes what it says.
let shutBar = null;
function barSlip(button, lines) {
  const panel = $("bar-slip");
  button.setAttribute("aria-expanded", "false"); button.setAttribute("aria-controls", "bar-slip");
  const shut = slip(button, panel, () => {
    if (shutBar && shutBar !== shut) shutBar(false);
    shutBar = shut;
    clear(panel).append(...lines());
    const bar = $("bar").getBoundingClientRect(), at = button.getBoundingClientRect();
    panel.style.left = Math.max(12, Math.min(at.left - bar.left - 14, bar.width - panel.offsetWidth - 12)) + "px"; panel.style.top = at.bottom - bar.top + 9 + "px";
    const first = panel.querySelector("button"); if (first) first.focus({ preventScroll: true });
  });
  panel.onclick = e => { if (e.target.closest("button") && shutBar) shutBar(false); };
}

// ---------- the drawer (phones) ----------
let navReturn = null;
const navIsOpen = () => document.documentElement.classList.contains("nav-open");
const BEHIND_NAV = ["paper", "skip", "totop"];
function openNav() {
  if (document.documentElement.getAttribute("data-rail") !== "drawer" || navIsOpen()) return;
  navReturn = document.activeElement;
  document.documentElement.classList.add("nav-open");
  $("nav-scrim").hidden = false;
  $("nav-open").setAttribute("aria-expanded", "true");
  for (const id of BEHIND_NAV) $(id).inert = true;
  ($("rail").querySelector('.rail-item[aria-current="page"]') || $("nav-close")).focus();
}
// keep: the caller puts the focus somewhere itself.
function closeNav(keep) {
  if (!navIsOpen()) return;
  document.documentElement.classList.remove("nav-open");
  $("nav-scrim").hidden = true;
  $("nav-open").setAttribute("aria-expanded", "false");
  for (const id of BEHIND_NAV) $(id).inert = false;
  const back = navReturn && document.contains(navReturn) && navReturn !== document.body ? navReturn : $("nav-open");
  navReturn = null;
  if (!keep) back.focus();
  else if ($("rail").contains(document.activeElement)) $("nav-open").focus({ preventScroll: true });
}
// The rail's form follows the window (app/00-boot.js chose the first one).
function syncRail() {
  const mode = railMode();
  if (mode === document.documentElement.getAttribute("data-rail")) return;
  if (mode !== "drawer") closeNav(true);
  document.documentElement.setAttribute("data-rail", mode);
  renderFold();
  if (!$("settings").hidden) renderSettings();
}
for (const q of RAIL_QUERIES) {
  try { window.matchMedia(q).addEventListener("change", syncRail); } catch { /* an old browser: the first form stays */ }
}

// The person folds or unfolds the rail (the button, or Settings); the choice is kept in this browser.
function setRailForm(next) {
  try { localStorage.setItem(RAIL_KEY, next); } catch { /* storage unavailable: it holds for this page only */ }
  document.documentElement.setAttribute("data-rail", next);
  renderFold();
  // Plates that place their marks by measured width follow the new width.
  relayout();
  if (!$("settings").hidden) renderSettings();
}

// ---------- the page's contents, at the right edge (OBS-002 B-1R) ----------
// One dash per plate of the open view, built from the plates' own numbers and headings: never one per case or per
// conversation. Which plate is being read comes from an IntersectionObserver watching a one-pixel line where the eye
// rests, about a third down the window, so scrolling costs nothing here: no scroll handler reads the page. Plates that
// stand side by side are read together and marked together. Where the paper's margin is too narrow for the dashes they
// fold into one dot, which opens the list when pointed at or pressed. A click goes to the plate: a glide for a
// short way (unless motion is reduced), a jump for a long one, so a 13,000 px page is never animated across.
const SEC = { list: [], key: "", current: -1, band: [], atBottom: false, io: null, end: null, pin: null, frame: 0 };
const SEC_MIN = 2, SEC_EYE = 0.32;
function secPlates() {
  return [...document.querySelectorAll("#plates section.sec, #plates .plate-part")].filter(n => !n.closest("[hidden]") && n.getClientRects().length && (n.matches(".plate-part") || n.querySelector("h2") && !n.querySelector(".plate-part")));
}
function secLabel(n) {
  const no = n.querySelector(".plate-no"), h = n.querySelector(n.matches(".plate-part") ? "h3" : "h2");
  return { no: no ? no.dataset.no : "", kind: no ? no.dataset.kind || "" : "", name: h ? h.textContent.replace(/\s+/gu, " ").trim() : "" };
}
function secRebuild() {
  const nav = $("secnav"), list = $("secnav-list");
  const nodes = secPlates(), at = n => { const no = n.querySelector(".plate-no"); return Number(no ? no.dataset.no.split(".")[1] : 0) || 0; };
  // A chapter's plates in the order of their numbers, which is the order they are read in.
  if (st.view === "dossier") nodes.sort((a, b) => at(a) - at(b));
  const labels = nodes.map(secLabel), rows = nodes.map(n => Math.round(n.getBoundingClientRect().top + window.scrollY)), bar = $("bar").offsetHeight;
  const tall = document.documentElement.scrollHeight > window.innerHeight * 1.5;
  const key = JSON.stringify([labels, st.lang]);
  const same = key === SEC.key && nodes.length === SEC.list.length && nodes.every((n, i) => SEC.list[i].node === n);
  nav.setAttribute("aria-label", t("secNavLabel"));
  $("secnav-dot").setAttribute("aria-label", t("secNavLabel"));
  if (nodes.length < SEC_MIN || !tall) {
    nav.hidden = true;
    if (SEC.io) SEC.io.disconnect();
    SEC.list = []; SEC.key = ""; SEC.current = -1;
    return;
  }
  nav.hidden = false;
  if (same) return;
  SEC.key = key;
  SEC.list = nodes.map((node, i) => ({ node, row: rows[i], ...labels[i] }));
  SEC.band = nodes.map(() => false);
  SEC.current = -1;
  SEC.pin = null;
  clear(list);
  SEC.list.forEach((s, i) => {
    const name = [s.no ? t("plate", { n: s.no }) : "", s.name].filter(Boolean).join(" · ");
    list.append(el("li", null, el("button", { type: "button", "data-sec": String(i), "aria-label": name, onclick: () => secGo(i), onkeydown: secKeys },
      el("span", { class: "lab", "aria-hidden": "true" }, s.no ? el("span", { class: "no", text: s.no }) : null, el("span", { text: s.name })),
      el("span", { class: "dash", "aria-hidden": "true" }))));
  });
  secObserve(bar);
}
function secObserve(bar = $("bar").offsetHeight) {
  if (SEC.io) SEC.io.disconnect();
  if (!SEC.list.length) return;
  if (!window.IntersectionObserver) { secSet(0); return; }
  const line = Math.round(bar + (window.innerHeight - bar) * SEC_EYE), below = Math.max(0, window.innerHeight - line - 1);
  SEC.io = new window.IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.target === SEC.end) SEC.atBottom = e.isIntersecting;
      else { const i = SEC.list.findIndex(s => s.node === e.target); if (i >= 0) SEC.band[i] = e.isIntersecting; }
    }
    secPick();
  }, { rootMargin: "-" + line + "px 0px -" + below + "px 0px", threshold: 0 });
  for (const s of SEC.list) SEC.io.observe(s.node);
  // The page's end: once it is in sight the last plate counts as open, even one too short to reach the line.
  if (!SEC.end) { SEC.end = el("div", { class: "sec-end", "aria-hidden": "true" }); $("main").append(SEC.end); }
  SEC.io.observe(SEC.end);
}
function secPick() {
  if (SEC.pin) return;
  const first = SEC.band.indexOf(true);
  secSet(SEC.atBottom && window.scrollY > 0 ? SEC.list.length - 1 : first >= 0 ? first : SEC.current >= 0 && window.scrollY > 0 ? SEC.current : 0);
}
function secSet(i) {
  if (i === SEC.current) return;
  SEC.current = i;
  const open = SEC.list[i], beside = open ? SEC.list.filter(s => Math.abs(s.row - open.row) <= 8) : [];
  for (const b of $("secnav-list").querySelectorAll("button")) {
    if (beside.includes(SEC.list[Number(b.getAttribute("data-sec"))])) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  }
  // Under the dashes, upright as everything else: the number of the plate being read and its word.
  clear($("secnav-now")).append(...beside.map(s => el("span", null, el("b", { text: s.no }), s.kind ? el("span", { class: "sec-word", text: s.kind }) : null)));
}
// The dot of a narrow window: a press opens the list and leaves it open until a plate is chosen, Escape or a press elsewhere.
function secOpen(open) {
  $("secnav").classList.toggle("open", open);
  $("secnav-dot").setAttribute("aria-expanded", String(open));
}
$("secnav-dot").addEventListener("click", () => secOpen(!$("secnav").classList.contains("open")));
document.addEventListener("pointerdown", e => { if (!$("secnav").contains(e.target)) secOpen(false); });
// The mouse opens the list on its way to the dot, and the list then lies where the dot was. A press in that same moment and
// on that same spot was meant for the dot: it leaves the list open and goes nowhere. A press beside it is a choice. The moment
// counts from when the list stands on the screen: on a slow computer that is well after the mouse came, and nobody chooses
// from a list that is not there yet.
let secCame = null;
$("secnav-dot").addEventListener("pointerenter", e => {
  const came = secCame = e.pointerType === "mouse" && !$("secnav").classList.contains("open") ? { seen: Infinity, down: 0, x: e.clientX, y: e.clientY } : null;
  if (came) window.requestAnimationFrame(() => window.requestAnimationFrame(() => { came.seen = window.performance.now(); }));
});
$("secnav").addEventListener("pointerdown", e => { if (secCame) secCame.down = e.timeStamp; }, true);
$("secnav-list").addEventListener("click", e => {
  if (!e.detail || !secCame || secCame.down - secCame.seen > 450 || Math.abs(e.clientX - secCame.x) > 26 || Math.abs(e.clientY - secCame.y) > 40) return;
  e.preventDefault(); e.stopPropagation(); secOpen(true);
}, true);
$("secnav").addEventListener("keydown", e => { if (e.key === "Escape" && $("secnav").classList.contains("open")) { e.stopPropagation(); secOpen(false); $("secnav-dot").focus(); } });
// A plate chosen here stays marked while the page moves to it and while it rests there, even when the page ends before
// that plate reaches the line; the person's own scrolling hands the mark back to the line.
function secOnScroll(y) {
  const p = SEC.pin;
  if (!p) return;
  if (Math.abs(y - p.y) <= 2) { p.reached = true; return; }
  if (p.reached || window.performance.now() > p.until) { SEC.pin = null; secPick(); }
}
function secGo(i) {
  const s = SEC.list[i];
  if (!s) return;
  secOpen(false);
  const bar = $("bar").offsetHeight;
  const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  // Where the plate stands at rest: a view that has just come up may still be rising (look.css, .turning).
  let top = 0;
  for (let n = s.node; n; n = n.offsetParent) top += n.offsetTop;
  const y = Math.max(0, Math.min(max, Math.round(top - bar)));
  const far = Math.abs(y - window.scrollY) > window.innerHeight * 1.5;
  SEC.pin = { y, until: window.performance.now() + (far ? 120 : 1200), reached: Math.abs(y - window.scrollY) <= 2 };
  secSet(i);
  window.scrollTo({ top: y, behavior: far || !smooth() ? "auto" : "smooth" });
  // The plate takes the focus, so the keyboard and a screen reader carry on from there.
  if (!s.node.hasAttribute("tabindex")) s.node.setAttribute("tabindex", "-1");
  s.node.focus({ preventScroll: true });
}
// Up and down move between the dashes; Home and End go to the first and the last.
function secKeys(e) {
  const buttons = [...$("secnav-list").querySelectorAll("button")], i = buttons.indexOf(e.currentTarget);
  const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : null;
  if (to === null || !buttons[to]) return;
  e.preventDefault();
  buttons[to].focus();
}
// Plates the views redraw by themselves (the workbench follows a run) are picked up here; other changes go through
// render() and renderShell. The window's size moves the line under the bar.
if (window.MutationObserver) {
  new window.MutationObserver(records => {
    if (SEC.frame) return;
    const plateMoved = records.some(r => [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 && (n.matches("section.sec") || !!n.querySelector("section.sec"))));
    if (plateMoved) SEC.frame = window.requestAnimationFrame(() => { SEC.frame = 0; secRebuild(); });
  }).observe($("plates"), { childList: true, subtree: true });
}
// ---------- any table, by any of its columns ----------
// A heading pressed lays the lines in that column's order, the largest, latest or first letter on top; pressed again the
// other way round, a third time as they came. The lines slide to their new places, so the eye can follow one of them.
// What has no value stays last either way. A cell says what it is worth in data-v where its words do not (a date).
const SORTED = {};
const NOTHING = /^(?:[—·\s]*|n\/a)$/iu;
const worth = c => { if (!c) return null; const v = c.dataset.v !== undefined ? c.dataset.v : c.textContent.trim(); return NOTHING.test(v) ? null : v; };
const figure = v => { const m = /[-−]?\s*[$¥]?\s*\d[\d,]*(?:\.\d+)?/u.exec(v); return m ? Number(m[0].replace(/−/u, "-").replace(/[$¥,\s]/gu, "")) : null; };
function slideRows(rows, before) {
  if (calm()) return;
  for (const r of rows) {
    const was = before.get(r.dataset.run || r), now = r.getBoundingClientRect().top;
    if (was === undefined || Math.abs(was - now) < 1 || (now > window.innerHeight && was > window.innerHeight) || (now < -90 && was < -90)) continue;
    const by = Math.max(-window.innerHeight, Math.min(window.innerHeight, was - now));
    r.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 440, easing: "cubic-bezier(.3, .8, .25, 1)" });
  }
}
const topsOf = rows => new Map(rows.map(r => [r.dataset.run || r, r.getBoundingClientRect().top]));
// The heading as a button: how it stands is read from (say), a press goes to (press).
function sortHead(th, dir, press) {
  const b = el("button", { type: "button", class: "th-sort" }, ...th.childNodes);
  th.append(b);
  const say = d => { if (d) th.setAttribute("aria-sort", d > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort"); };
  say(dir);
  b.addEventListener("click", e => { e.stopPropagation(); press(); });
  return say;
}
const nextSort = (now, col, down) => (!now || now.col !== col ? { col, dir: down ? -1 : 1 } : now.dir === (down ? -1 : 1) ? { col, dir: -now.dir } : null);
// opt.units: what moves (table rows unless a line is more than one row); opt.cell: which cell a heading over several
// columns stands for; opt.whole: shows every line first when only some are on the page, and says whether it had to;
// opt.laid: told after the lines were laid anew, with the order or null for the one they came in.
function sortable(table, key, opt = {}) {
  const units = opt.units || (() => [...table.tBodies[0].rows]), came = units(), says = [];
  if (came.length < 2) return table;
  const rowOf = u => (u.tagName === "TR" ? u : u.rows[0]);
  let at = 0;
  const lay = how => {
    const now = how ? [...came] : came;
    if (how) {
      const h = says[how.col], vals = new Map(came.map(u => { const v = worth(rowOf(u).cells[h.cell]); return [u, v === null ? null : h.num ? figure(v) : v]; }));
      now.sort((a, b) => { const x = vals.get(a), y = vals.get(b); return x === null || y === null ? (x === null) - (y === null) : how.dir * (h.num ? x - y : String(x).localeCompare(String(y), st.lang === "zh" ? "zh-CN" : "en", { numeric: true })); });
    }
    const home = came[0].parentNode, rest = [...home.children].filter(n => !came.includes(n) && n.compareDocumentPosition(came[came.length - 1]) & Node.DOCUMENT_POSITION_PRECEDING);
    now.forEach(u => home.append(u)); rest.forEach(n => home.append(n));
    table.classList.toggle("sorted", !!how);
    says.forEach((x, i) => x.say && x.say(how && how.col === i ? how.dir : 0));
    if (opt.laid) opt.laid(how);
  };
  [...table.tHead.rows[0].cells].forEach((th, i) => {
    const cell = opt.cell && opt.cell[i] !== undefined ? opt.cell[i] : at;
    at += th.colSpan;
    const num = th.classList.contains("num") || (opt.cell && opt.cell[i] !== undefined), stamp = came.some(u => { const c = rowOf(u).cells[cell]; return c && c.dataset.v !== undefined && !/^-?[\d.]+$/u.test(c.dataset.v); });
    const h = { cell, num: num && !stamp };
    says.push(h);
    if (!th.textContent.trim() || (opt.not || []).includes(i)) return;
    h.say = sortHead(th, 0, () => {
      const how = SORTED[key] = nextSort(SORTED[key], i, num || stamp);
      if (how && opt.whole && opt.whole()) return;
      const before = topsOf(came);
      lay(how); slideRows(came, before);
    });
  });
  if (SORTED[key] && says[SORTED[key].col]) lay(SORTED[key]);
  return table;
}
// Names in one list often begin alike ("synthetic-prompt-08", "synthetic-prompt-09"): what they share steps back and the
// part that tells them apart stays in full ink. In the sample every name begins with "synthetic-": the bar and the number of
// every plate say so already, and it leaves the eye here. The words themselves are untouched, for reading aloud and for copying.
const NAMES = ".desk-who .mono, .cat-open .mono, .cat-open .named, .batch-name, .bc-toggle .mono, .qname, .srow > .card, .q-table th .mono, .cal-batch .mono, .cs-id, .inst-who, .cell-pick";
// A name of several parts ("production · prompt v17") is cut between two of them, any other after a hyphen or a stroke.
const nameCut = (a, b) => { const parts = [a, b].every(x => x.includes("· ")); let i = 0; while (i < a.length && a[i] === b[i]) i++; while (i > 0 && !(parts ? a.slice(i - 2, i) === "· " : /[-_/]/u.test(a[i - 1]))) i--; return i; };
function quietNames() {
  const names = [...$("plates").querySelectorAll(NAMES)].filter(n => n.children.length === (n.dataset.same === undefined ? 0 : 1) && n.textContent.length < 90);
  if (!names.some(n => n.dataset.same === undefined)) return;
  const all = [...new Set(names.map(n => n.textContent))].sort();
  const mark = sampleOn() ? "synthetic-" : "", cut = new Map(all.map((x, i) => [x, Math.max(i ? nameCut(x, all[i - 1]) : 0, i < all.length - 1 ? nameCut(x, all[i + 1]) : 0)]));
  for (const n of names) {
    const x = n.textContent, k = cut.get(x);
    if (n.dataset.same === String(k)) continue;
    n.dataset.same = String(k);
    const own = mark && x.startsWith(mark) && x.length > mark.length ? mark.length : 0, to = k >= 5 && k < x.length ? Math.max(k, own) : own;
    if (to) { clear(n).append(el("span", { class: "same" }, own ? el("span", { class: "same-mark", text: mark }) : null, x.slice(own, to)), x.slice(to)); } else { clear(n).append(el("span", { text: x })); }
  }
}
if (window.MutationObserver) {
  let due = 0;
  new window.MutationObserver(() => { if (!due) due = window.requestAnimationFrame(() => { due = 0; quietNames(); }); }).observe($("plates"), { childList: true, subtree: true });
}
// ---------- What goes on past the edge ----------
// A bed, a table or a row of filters that is wider than the page fades out at the side where more is waiting. On a touch
// screen the first of each kind also gives way by a finger's width when it comes into view, and settles back: it slides.
const SLIDES = { bed: ".field", table: ".scroll-x, .wb-calls-box, .wb-inv-box, .spread-box, .turn-box, table.dx-table tbody", picks: ".fsum, .picks, .cw-list, .tries, .tabs, .cat-spines" };
const slideSeen = new Set(), slideOn = new WeakSet();
function slideFade(n) {
  const over = n.scrollWidth - n.clientWidth, way = window.getComputedStyle(n).overflowX, on = over > 3 && (way === "auto" || way === "scroll");
  n.classList.toggle("slides", on);
  if (!on) return 0;
  n.style.setProperty("--past-l", Math.min(36, Math.max(0, n.scrollLeft)) + "px"); n.style.setProperty("--past-r", Math.min(36, Math.max(0, over - n.scrollLeft)) + "px");
  return over;
}
function slideHint(n, kind) {
  if (slideSeen.has(kind) || calm() || !window.matchMedia("(pointer: coarse)").matches || n.scrollLeft > 1 || slideFade(n) < 40) return;
  slideSeen.add(kind);
  const t0 = window.performance.now(), snap = n.style.scrollSnapType; let stop = false, at = n.scrollLeft;
  const end = () => { stop = true; n.style.scrollSnapType = snap; };
  n.style.scrollSnapType = "none"; n.addEventListener("pointerdown", end, { once: true }); n.addEventListener("touchstart", end, { once: true, passive: true });
  window.requestAnimationFrame(function step(now) {
    if (stop || !n.isConnected) return;
    if (Math.abs(n.scrollLeft - at) > 2) { end(); return; }     // moved by someone else: it is theirs
    const q = Math.min(1, Math.max(0, now - t0 - 260) / 1100); n.scrollLeft = at = Math.round(34 * Math.sin(Math.PI * q ** .72) ** 1.4);
    if (q < 1) window.requestAnimationFrame(step); else end();
  });
}
if (window.MutationObserver && window.ResizeObserver && window.IntersectionObserver) {
  const size = new window.ResizeObserver(es => { for (const e of es) slideFade(e.target.dataset.slide ? e.target : e.target.parentElement || e.target); });
  const seen = new window.IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { slideHint(e.target, e.target.dataset.slide); if (slideSeen.has(e.target.dataset.slide)) seen.unobserve(e.target); } }, { threshold: .75 });
  const look = () => {
    for (const [kind, which] of Object.entries(SLIDES)) for (const n of document.querySelectorAll(which)) {
      if (slideOn.has(n)) continue;
      slideOn.add(n); n.dataset.slide = kind; slideFade(n); size.observe(n); if (n.firstElementChild) size.observe(n.firstElementChild);
      n.addEventListener("scroll", () => slideFade(n), { passive: true }); if (!slideSeen.has(kind)) seen.observe(n);
    }
  };
  let due = 0; new window.MutationObserver(() => { if (!due) due = window.requestAnimationFrame(() => { due = 0; look(); }); }).observe(document.body, { childList: true, subtree: true });
}
let secResize = 0;
window.addEventListener("resize", () => { clearTimeout(secResize); secResize = setTimeout(() => { SEC.key = ""; secRebuild(); }, 150); });
// Plates that grow or shrink without being swapped (fonts arriving, a fold opened, a table filled) can make the page
// tall enough for the dashes, or too short for them; a bar of another height moves the line. Sizes only: never scroll.
if (window.ResizeObserver) {
  new window.ResizeObserver(() => {
    if (!SEC.frame) SEC.frame = window.requestAnimationFrame(() => { SEC.frame = 0; secRebuild(); });
  }).observe($("plates"));
  let barH = 0;
  new window.ResizeObserver(() => { const h = $("bar").offsetHeight; if (h !== barH) { barH = h; SEC.key = ""; secRebuild(); } }).observe($("bar"));
}

// ---------- Settings (OBS-002 B-1R) ----------
// Quiet when all is well, loud when something stops work. The environment lives here; what would stop a run (the
// helper lost, a Core without the plan or progress contract) also marks the Settings entry, the page bar and the top of
// the workbench, so it is never only in here.
function envFacts() {
  const w = st.wb, helper = w && w.helper, h = helper && helper.hello;
  const mode = WB_TOKEN ? (h ? "helper" : "helperWaiting") : DEMO ? "demo" : "file";
  const core = h ? [["cli", h.cli], ["plan", h.plan], ["progress", h.progress]] : null;
  return { mode, h, error: helper ? helper.error : null, core };
}
function envIssues() {
  const f = envFacts(), out = [];
  if (f.error) out.push(f.error === "helper_unreachable" ? t("envHelperGone") : t("envHelperLost", { c: code(f.error) }));
  const missing = f.core ? f.core.filter(([, ok]) => !ok).map(([k]) => t("envCoreNo_" + k)) : [];
  if (missing.length) out.push(t("envCoreIssue", { m: missing.join(st.lang === "zh" ? "、" : ", ") }));
  return out;
}
let settingsReturn = null;
const settingsCopy = { root: false, open: false };
function openSettings() {
  if (!$("settings").hidden) return;
  settingsReturn = document.activeElement;
  if (navIsOpen()) closeNav(true);
  $("settings").hidden = false;
  for (const id of ["app", "skip", "totop", "secnav"]) $(id).inert = true;
  $("settings-status").textContent = "";
  renderSettings();
  $("settings-close").focus();
  verMaybe();
}
function closeSettings() {
  if ($("settings").hidden) return;
  tryDeskLight(null);
  $("settings").hidden = true;
  for (const id of ["app", "skip", "totop", "secnav"]) $(id).inert = false;
  const back = settingsReturn && document.contains(settingsReturn) && settingsReturn !== document.body ? settingsReturn : $("settings-open");
  settingsReturn = null;
  back.focus({ preventScroll: true });
}
function renderSettings() {
  const body = $("settings-body"), f = envFacts(), h = f.h;
  const focused = document.activeElement && body.contains(document.activeElement) ? document.activeElement.getAttribute("data-k") : null;
  clear(body);
  $("settings-title").textContent = t("settings");
  $("settings-close").setAttribute("aria-label", t("settingsClose"));
  const seg = (name, label, options, value, onPick) => el("div", { class: "set-row" }, el("span", { class: "k", id: "set-" + name, text: label }),
    el("div", { class: "v" }, el("div", { class: "set-seg", role: "radiogroup", "aria-labelledby": "set-" + name },
      ...options.map(([v, text, disabled]) => el("label", { class: (v === value ? "on" : "") + (disabled ? " off" : "") },
        el("input", { type: "radio", name: "set-" + name, value: v, checked: v === value, disabled: !!disabled, "data-k": name + ":" + v, onchange: () => onPick(v) }), text)))));
  const form = document.documentElement.getAttribute("data-rail"), fixed = form === "drawer" || window.matchMedia(RAIL_QUERIES[1]).matches;
  const shown = el("section", { class: "set-group" }, el("h3", { text: t("settingsShow") }),
    seg("lang", t("settingsLang"), [["zh", "中文"], ["en", "English"]], st.lang, v => { if (v !== st.lang) $("lang-toggle").click(); }),
    seg("rail", t("settingsRail"), [["full", t("settingsRailFull"), fixed], ["compact", t("settingsRailCompact"), fixed]], form === "full" ? "full" : "compact", v => setRailForm(v)),
    fixed ? el("p", { class: "set-note", text: t("settingsRailFixed") }) : null,
    lights(),
    el("div", { class: "set-row" }, el("span", { class: "k", text: t("keysTitle") }), el("span", { class: "v" }, el("button", { type: "button", class: "link-btn", "data-k": "keys", onclick: () => { closeSettings(); openKeys(); } }, t("keysShow")))));
  // The light on the desk: five small windows. Pointed at, one lends the desk behind its light until the pointer goes.
  function lights() {
    const box = el("div", { class: "set-lights", role: "radiogroup", "aria-labelledby": "set-light", onpointerleave: () => tryDeskLight(null) }, ["auto", "morning", "day", "evening", "night"].map((v, i) =>
      el("label", { class: v === deskLight() ? "on" : null, onpointerenter: e => { if (e.pointerType !== "touch") tryDeskLight(v); } }, el("input", { type: "radio", name: "set-light", value: v, checked: v === deskLight(), "data-k": "light:" + v, onchange: () => { setDeskLight(v); renderSettings(); } }),
        el("i", { class: "set-window", "aria-hidden": "true", style: "--n:" + i }), el("span", { text: t("light_" + v) }))));
    return el("div", { class: "set-row lights" }, el("span", { class: "k", id: "set-light", text: t("settingsLight") }), el("div", { class: "v" }, box));
  }
  const row = (k, v, cls, tip) => el("div", { class: "set-row" }, el("span", { class: "k", text: k }),
    el("span", { class: "v" + (cls ? " " + cls : "") }, tip ? el("span", { class: "hint", "data-tip": tip, tabindex: "0", text: v }) : v));
  const helperText = !WB_TOKEN ? t(f.mode === "demo" ? "envHelperNoneDemo" : "envHelperNoneFile") : f.error ? t("envHelperLost", { c: code(f.error) }) : h ? t("envHelperOn", { a: location.host }) : t("envHelperWaiting");
  const coreText = f.core ? f.core.map(([k, ok]) => k + (ok ? " ✓" : " ✗")).join(" · ") : "";
  const coreBad = f.core && f.core.some(([, ok]) => !ok);
  // Without the helper the page cannot see the checkout: one line names what is missing instead of five rows saying so.
  const facts = h ? [row(t("envVersion"), h.version || t("envUnknown"), "mono"), verRow(h, !f.error),
    row("Node.js", [h.node, h.platform].filter(Boolean).join(" · "), "mono"), row(t("envRoot"), h.root || t("envUnknown"), "mono"),
    row(t("envCore"), coreText, coreBad ? "warn-v" : "mono")]
    : [row(f.mode === "helperWaiting" ? t("envNaWaiting") : t("envNaShort"), [t("envVersion"), t("envCommit"), t("envUpdate"), "Node.js", t("envRoot"), t("envCore")].join(" · "), "faint-v")];
  const env = el("section", { class: "set-group" }, el("h3", { text: t("settingsEnv") }),
    // what each way of opening may do, as the value's hover (the rule the helper keeps, or why the page is read-only)
    row(t("envMode"), t({ helper: "railModeHelper", helperWaiting: "railModeHelperWaiting", file: "railModeFile", demo: "railModeDemo" }[f.mode]), null,
      t({ helper: "wbModeHelperTip", helperWaiting: "wbModeHelperTip", file: "wbModeFileTip", demo: "wbModeDemoTip" }[f.mode])),
    row(t("envHelper"), helperText, f.error ? "warn-v" : null), ...facts,
    el("p", { class: "set-note", text: t(f.mode === "file" ? "railVersionFileTip" : f.mode === "demo" ? "railVersionDemoTip" : "wbVersionTip") }));
  const pre = el("pre", { class: "mono", id: "settings-diag" });
  const update = () => { pre.textContent = diagText(settingsCopy.root); };
  update();
  // One line to copy them; what they say waits folded under it.
  const copyBtn = el("button", { type: "button", class: "link-btn", "data-k": "copy", onclick: e => wbCopy(e.currentTarget, diagText(settingsCopy.root)) }, t("settingsCopy"));
  const diag = el("div", { class: "set-row set-copy" }, el("span", { class: "k", text: t("settingsDiag") }), el("div", { class: "v" }, copyBtn,
    el("details", { open: settingsCopy.open, ontoggle: e => { settingsCopy.open = e.currentTarget.open; } }, el("summary", { "data-k": "diag", text: t("settingsDiagSee") }),
      el("p", { class: "set-note", text: t("settingsDiagScope") }),
      h && h.root ? el("label", { class: "row" }, el("input", { type: "checkbox", checked: settingsCopy.root, "data-k": "root", onchange: e => { settingsCopy.root = e.target.checked; update(); } }), t("settingsDiagRoot")) : null, pre)));
  env.append(diag);
  body.append(shown, env);
  if (focused) { const n = body.querySelector('[data-k="' + focused + '"]'); if (n) n.focus(); }
}
// ---------- the keys, on one card ----------
let keysReturn = null;
const crossMark = () => { const s = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true" }); s.append(svg("path", { d: "M5.5 5.5l9 9M14.5 5.5l-9 9" })); return s; };
// Every view has a key: the row of figures from 1 on, and the two after 0 when there are more than ten.
const VIEW_KEYS = [..."1234567890-="], railViews = () => [...$("rail-list").querySelectorAll(".rail-item")].slice(0, VIEW_KEYS.length);
const keyOfView = v => VIEW_KEYS[railViews().findIndex(b => b.dataset.view === v)] || null;
function openKeys() {
  if (!$("keys").hidden) return;
  keysReturn = document.activeElement;
  const card = clear($("keys-card")), mac = /Mac|iP/u.test(navigator.platform || ""), kbd = (...ks) => el("span", { class: "keys-k" }, ks.map(k => el("kbd", { "data-key": KEY_NAMES[k] || k.toLowerCase(), text: k })));
  const part = (name, rows) => el("section", null, el("h3", { text: name }), el("dl", null, rows.map(([k, words]) => el("div", null, el("dt", null, k), el("dd", { text: words })))));
  card.append(el("header", { class: "over-head" }, el("h2", { id: "keys-title", text: t("keysTitle") }), el("button", { type: "button", class: "over-close", "aria-label": t("overClose"), onclick: closeKeys }, crossMark())), el("div", { class: "keys-cols" },
    part(t("keysGo"), railViews().map((b, i) => [kbd(VIEW_KEYS[i]), b.querySelector(".label").textContent])),
    el("div", null, part(t("keysAll"), [[kbd("/"), t("findLabel")], [kbd(mac ? "⌘" : "Ctrl", "K"), t("findLabel")], [kbd("?"), t("keysThis")], [kbd("Esc"), t("keysEsc")]]),
      part(t("keysDossier"), [[kbd("←", "→"), t("keysChapter")]]), part(t("keysRoom"), [[kbd("←", "→"), t("keysRun")]]), part(t("keysLists"), [[kbd("↑", "↓"), t("keysMove")], [kbd("↵"), t("keysOpen")]]))));
  $("keys").hidden = false;
  $("app").inert = true;
  $("keys-card").focus({ preventScroll: true });
}
function closeKeys() {
  if ($("keys").hidden) return;
  $("keys").hidden = true;
  $("app").inert = false;
  if (keysReturn && document.contains(keysReturn) && keysReturn !== document.body) keysReturn.focus({ preventScroll: true });
  keysReturn = null;
}
$("keys").addEventListener("pointerdown", e => { if (!$("keys-card").contains(e.target)) closeKeys(); });
// With Alt, Ctrl or ⌘ an arrow is the browser's own (Alt+← is Back): no plate takes it for a step along its row.
window.addEventListener("keydown", e => { if ((e.altKey || e.ctrlKey || e.metaKey) && /^(?:Arrow|Page|Home$|End$)/u.test(e.key)) e.stopImmediatePropagation(); }, true);
// The key that is pressed goes down on the card, too, and what it does follows a moment later.
const KEY_NAMES = { "⌘": "meta", Ctrl: "control", Esc: "escape", "↵": "enter", "←": "arrowleft", "→": "arrowright", "↑": "arrowup", "↓": "arrowdown" }, KEY_DOWN_MS = 150;
const cardKeys = key => [...$("keys-card").querySelectorAll("kbd")].filter(k => k.dataset.key === key.toLowerCase());
document.addEventListener("keyup", () => { for (const k of $("keys-card").querySelectorAll("kbd.down")) k.classList.remove("down"); });
document.addEventListener("keydown", e => {
  const open = !$("keys").hidden, down = open ? cardKeys(e.key) : [];
  for (const k of down) k.classList.add("down");
  if (open && (e.key === "Escape" || e.key === "?")) { e.preventDefault(); e.stopImmediatePropagation(); closeKeys(); return; }
  if (open && e.key === "Tab") { e.preventDefault(); $("keys-card").querySelector(".over-close").focus(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || !$("find").hidden || !$("settings").hidden || (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]"))) return;
  if (e.key === "?") { e.preventDefault(); openKeys(); return; }
  const b = VIEW_KEYS.includes(e.key) ? railViews()[VIEW_KEYS.indexOf(e.key)] : null;
  if (!b || e.repeat) return;
  e.preventDefault();
  const go = () => { closeKeys(); railGo(b.getAttribute("data-view")); };
  if (down.length && !calm()) window.setTimeout(go, KEY_DOWN_MS); else go();
}, true);

// ---------- Update status (beside the Git commit) ----------
// Whether this checkout is the newest version, as the helper's GET /api/version says (Codex, #488): currentCommit,
// branch, dirty, latestCommit (public main's newest), status, checkedAt (the helper's last look at public main) and
// runCommit (the commit the helper's running replay was planned at, null when none runs). The page only shows it.
// It asks when Settings opens (at most once in ten minutes, and again once the helper reports another commit), on Check
// for updates, once for each new run the page sees, and, while a replay runs, once when the helper's heartbeat reports
// another commit; never on a timer. runCommit is tied to one run (its plan, process and start): when that run ends its
// commit is dropped, and another run's is asked for, never carried over.
// A page opened as a file and the website's demo have no helper and never ask. Nothing is updated and no run is
// stopped: for a newer version the page gives the commands to run by hand, and none for any other status.
const VER_STATES = ["latest", "behind", "development", "different", "unknown"];
const VER_FRESH_MS = 10 * 60 * 1000;
const VER_STEPS = ["git pull --ff-only", "npm ci", "npm run build", "npm run observatory"];
// commit: the commit the helper reported when the page asked; wait: how long the page waits for an answer;
// diff: whether the page bar shows the running replay's version difference; runAsked: the run (verRunKey) the page
// knew when it last asked; runFor: the run the answer's runCommit belongs to (null: none, or not provably this one).
const VER = { busy: false, result: null, error: null, at: 0, commit: null, wait: 30000, diff: false, runAsked: null, runFor: null };
const verAllowed = () => !!WB_TOKEN && !DEMO && location.protocol === "http:";
const verSha = v => (typeof v === "string" && /^[0-9a-f]{40}$/iu.test(v) ? v.toLowerCase() : null);
// The answer as the page uses it: a status it does not know is "unknown", a commit that is not a full hash is none.
// "behind" stands only with both commits and a different newest: without them nothing proves a newer version, and
// the page never says there is one. "latest" stands only with both commits and the same one: anything less is
// "unknown", never "up to date".
function verRead(r) {
  const o = r && typeof r === "object" ? r : {};
  const out = { status: VER_STATES.includes(o.status) ? o.status : "unknown", currentCommit: verSha(o.currentCommit), latestCommit: verSha(o.latestCommit),
    branch: typeof o.branch === "string" && o.branch ? o.branch : null, dirty: typeof o.dirty === "boolean" ? o.dirty : null, runCommit: verSha(o.runCommit),
    checkedAt: typeof o.checkedAt === "string" && !Number.isNaN(Date.parse(o.checkedAt)) ? o.checkedAt : null };
  const both = !!(out.currentCommit && out.latestCommit);
  if ((out.status === "behind" && !(both && out.currentCommit !== out.latestCommit)) || (out.status === "latest" && !(both && out.currentCommit === out.latestCommit))) out.status = "unknown";
  return out;
}
// The answer, while the helper still reports the commit it was asked about (a git pull with the page open makes it old).
const verNow = h => (VER.result && h && VER.commit === (h.commit || null) ? VER.result : null);
const verCap = x => (st.lang === "zh" ? x : x.charAt(0).toUpperCase() + x.slice(1));
const verWhen = at => {
  const d = new Date(at), loc = st.lang === "zh" ? "zh-CN" : "en-GB";
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString(loc, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
// The helper's run as the page knows it: the workbench's own reading while it follows one, else the heartbeat's.
function verRunState() {
  const w = st.wb, hello = w && w.helper && w.helper.hello;
  return w && w.polling ? w.run : hello && hello.run;
}
// A running run's identity: its plan, process and start (null when nothing runs or the helper names none of them).
// The helper starts each run as a new process from a new plan, so two runs never share it.
function verRunKey(r) {
  return r && r.state === "running" && (r.planId || r.pid || r.startedAt) ? JSON.stringify([r.planId || null, r.pid || null, r.startedAt || null]) : null;
}
const verRunning = () => { const r = verRunState(); return !!(r && r.state === "running"); };
// The running replay's version difference: planned at one commit, the checkout now at another. Only for the run the
// answer's runCommit belongs to, and only while that run is the one running. Said, never acted on.
function verRunDiff() {
  const f = envFacts(), r = verNow(f.h);
  return r && VER.runFor && VER.runFor === verRunKey(verRunState()) && r.runCommit && r.currentCommit && r.runCommit !== r.currentCommit
    ? { run: r.runCommit, now: r.currentCommit } : null;
}
// After each heartbeat and each tick of a followed run. A run whose runCommit the page holds is over (or another runs
// in its place): its commit is dropped, from the page bar, Settings and the diagnostics. A run the page has not asked
// about yet: asked once, when first seen. Then the page bar and Settings follow the difference (shown or gone);
// nothing is drawn when nothing changed.
function verSync() {
  const key = verRunKey(verRunState()), f = envFacts();
  let dropped = false;
  if (VER.runFor && VER.runFor !== key) {
    VER.runFor = null;
    if (VER.result && VER.result.runCommit) { VER.result = { ...VER.result, runCommit: null }; dropped = true; }
  }
  if (key && key !== VER.runAsked && !VER.busy && verAllowed() && f.h && !f.error) { verCheck(); return; }
  const on = !!verRunDiff();
  if (on === VER.diff && !dropped) return;
  VER.diff = on;
  renderStatus();
  if (!$("settings").hidden) renderSettings();
}
async function verCheck() {
  if (!verAllowed() || VER.busy) return;
  const f = envFacts(), run = verRunKey(verRunState());
  VER.busy = true;
  VER.commit = f.h ? f.h.commit || null : null;
  VER.runAsked = run;
  verShow(false);
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), VER.wait);
  let result, error = null, runFor = null;
  try {
    result = verRead(await wbApi("GET", "/api/version", null, stop.signal));
    // runCommit is the run the helper had when it answered. It is the run the page knew before asking only if the
    // helper still runs that same run afterwards (a run that ended never comes back); otherwise it is not used, and
    // the run the page sees next is asked about on its own.
    if (result.runCommit) {
      let after = null;
      if (run) try { after = verRunKey(await wbApi("GET", "/api/run", null, stop.signal)); } catch { after = null; }
      if (run && after === run) runFor = run; else result.runCommit = null;
    }
  } catch (e) { result = verRead(null); error = stop.signal.aborted ? "timeout" : e.code || "helper_unreachable"; }
  clearTimeout(timer);
  Object.assign(VER, { busy: false, result, error, at: Date.now(), runFor });
  verShow(true);
  verSync();
}
// Settings open, the helper there and answering: ask unless a recent answer about this commit is at hand.
function verMaybe() {
  const f = envFacts();
  if ($("settings").hidden || !verAllowed() || !f.h || f.error || VER.busy) return;
  if (!verNow(f.h) || Date.now() - VER.at > VER_FRESH_MS) verCheck();
}
// The heartbeat's hello came back (app/11-workbench.js): the helper reached, or its commit changed. With Settings open
// the status is asked again; with a replay running, once, to see whether the run and the checkout now differ. A run
// the page has not seen before is asked about in verSync.
// before: the commit the helper reported before this hello (undefined when the page has just connected).
function verAfterHello(before) {
  const f = envFacts();
  if (verAllowed() && f.h && !f.error) {
    const open = !$("settings").hidden;
    if (before === undefined) { if (open) verMaybe(); }
    else if ((f.h.commit || null) !== before && (open || verRunning())) verCheck();
  }
  verSync();
}
// Redraws Settings (the focus stays on the same control); a finished check is also said to a screen reader.
function verShow(say) {
  if ($("settings").hidden) return;
  renderSettings();
  if (say) $("settings-status").textContent = t("envCommit") + " · " + [...$("settings-body").querySelectorAll(".ver-state, .ver-meta, .ver-run")].map(n => n.textContent).join(" · ");
}
// What a status means, on hover: for a development version, why (changes, another branch, a detached HEAD, or main
// ahead of public main); for "can't check", the reason the page has.
function verTip(state, r) {
  if (state === "checking" || state === "never") return null;
  if (state === "unknown" && VER.error) return VER.error === "not_found" || VER.error === "timeout" ? t("verWhy_" + VER.error) : t("verWhy_other", { c: VER.error });
  if (state === "development" && r) {
    const why = [r.dirty ? t("verDevDirty") : null, r.branch && r.branch !== "main" ? t("verDevBranch", { b: r.branch }) : null,
      !r.branch && r.currentCommit ? t("verDevDetached") : null].filter(Boolean);
    return (why.length ? verCap(why.join(st.lang === "zh" ? "；" : "; ")) + (st.lang === "zh" ? "。" : ". ") : t("verDevAhead")) + t("verDevNoSteps");
  }
  return t("verTip_" + state);
}
// The Git commit row: the commit (in full on hover) with Check for updates at the line's end; under it the status as a
// dot and a word (what it means on hover), when public main was last looked at and its newest commit; the running
// replay's version difference; for a newer version, the commands to copy.
function verRow(h, reachable) {
  const r = verNow(h), state = VER.busy ? "checking" : r ? r.status : "never", short = c => c.slice(0, 7), tip = verTip(state, r);
  const label = state === "checking" ? t("verChecking") : t("ver_" + state);
  const line = el("div", { class: "ver-line" },
    h.commit ? el("span", { class: "mono hint", "data-tip": h.commit, tabindex: "0", text: short(h.commit) }) : el("span", { text: t("railVersionNone") }),
    reachable ? el("button", { type: "button", class: "ver-check", "data-k": "update-check", "aria-disabled": VER.busy ? "true" : null, onclick: () => verCheck() }, t("verCheck")) : null);
  const status = el("div", { class: "ver-state", "data-state": state }, el("span", { class: "ver-dot", "aria-hidden": "true" }),
    tip ? el("span", { class: "hint", "data-tip": tip, tabindex: "0", text: label }) : el("span", { text: label }));
  const meta = r && !VER.busy ? el("div", { class: "ver-meta" }, t("verAt", { t: verWhen(r.checkedAt || VER.at) }),
    r.latestCommit && r.latestCommit !== r.currentCommit ? [" · " + t("verRemoteK") + " ", el("span", { class: "mono hint", "data-tip": r.latestCommit, tabindex: "0", text: short(r.latestCommit) })] : null) : null;
  const diff = !VER.busy ? verRunDiff() : null;
  const run = diff ? el("p", { class: "ver-run" }, el("strong", { text: t("verRunK") }), st.lang === "zh" ? "" : " ",
    t("verRunText", { a: short(diff.run), b: short(diff.now) })) : null;
  const steps = r && r.status === "behind" && !VER.busy ? el("div", { class: "ver-steps" }, el("span", { class: "ver-steps-k", text: t("verSteps") }),
    el("div", { class: "ver-cmd" }, el("code", { class: "mono", text: VER_STEPS.join("\n") }),
      el("button", { type: "button", class: "btn-quiet wb-copy", "data-k": "update-copy", onclick: e => wbCopy(e.currentTarget, VER_STEPS.join("\n")) }, t("wbCopy"))),
    el("p", { class: "set-note", text: t(verRunning() ? "verStepsNoteRun" : "verStepsNote") })) : null;
  return el("div", { class: "set-row" }, el("span", { class: "k", text: t("envCommit") }), el("div", { class: "v ver" }, line, status, meta, run, steps));
}
// The line in the diagnostics: what the last check said, in plain codes.
function verDiag(h) {
  if (!verAllowed()) return "not checked (no helper)";
  if (VER.busy) return "checking";
  const r = verNow(h);
  if (!r) return "not checked";
  return r.status + (r.branch ? " (branch " + r.branch + (r.dirty ? ", changes" : "") + ")" : r.dirty ? " (changes)" : "") +
    (r.latestCommit && r.status !== "latest" ? " (public main " + r.latestCommit + ")" : "") + (VER.error ? " (" + VER.error + ")" : "") +
    (r.runCommit ? " (run " + r.runCommit + ")" : "") + ", checked " + new Date(r.checkedAt || VER.at).toISOString();
}
// What "Copy diagnostics" copies, shown in full above the button: versions, modes and sizes, never a key, a token, a
// file's content or a folder's name. The checkout's path (which may hold a user name) only when ticked.
function diagText(withRoot) {
  const f = envFacts(), h = f.h, d = st.dataset;
  const lines = ["Observatory diagnostics", "time: " + new Date().toISOString(), "mode: " + f.mode,
    "helper: " + (!WB_TOKEN ? "none" : f.error ? "lost (" + f.error + ")" : h ? "connected" : "connecting"),
    "tutorbench: " + (h ? h.version || "unknown" : "not visible"), "commit: " + (h ? h.commit || "unknown" : "not visible"), "update: " + verDiag(h),
    "node: " + (h ? [h.node, h.platform].filter(Boolean).join(" ") : "not visible"),
    "core: " + (f.core ? f.core.map(([k, ok]) => k + " " + (ok ? "ok" : "missing")).join(", ") : "not visible"),
    "checkout: " + (h && h.root ? (withRoot ? h.root : "(not included)") : "not visible"),
    "data: " + (!d ? "none" : (st.source.kind === "sample" ? "synthetic sample" : "folder") + ", " + d.runs.length + " runs, " + d.batches.length + " batches, " +
      new Set(d.warnings.map(w => w.code)).size + " kinds of reading problem"),
    "language: " + st.lang, "window: " + window.innerWidth + "x" + window.innerHeight + " @" + (window.devicePixelRatio || 1) + ", rail " + document.documentElement.getAttribute("data-rail"),
    "browser: " + navigator.userAgent];
  return lines.join("\n");
}

// ---------- wiring ----------
$("nav-open").addEventListener("click", openNav);
$("nav-close").addEventListener("click", () => closeNav());
$("nav-scrim").addEventListener("click", () => closeNav());
$("rail-fold").addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-rail") === "compact" ? "full" : "compact";
  try { localStorage.setItem(RAIL_KEY, next); } catch { /* storage unavailable: it holds for this page only */ }
  setRailForm(next);
});
$("totop").addEventListener("click", toTop);
$("settings-open").addEventListener("click", openSettings);
$("settings-close").addEventListener("click", closeSettings);
$("settings").addEventListener("click", e => { if (e.target === $("settings")) closeSettings(); });
// The drawer's own ways in close it: the sample opens behind it, and a picked folder too.
$("rail-sample").addEventListener("click", () => closeNav(true));
$("pick-folder").addEventListener("change", () => closeNav(true));
// The page's links are views (#overview, #runs?…), so the skip link moves the focus itself instead of changing the address.
$("skip").addEventListener("click", e => { e.preventDefault(); $("main").focus(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("settings").hidden) { e.preventDefault(); closeSettings(); } else if (navIsOpen()) { e.preventDefault(); closeNav(); }
});
// Tab stays inside Settings while it is open.
$("settings").addEventListener("keydown", e => {
  if (e.key !== "Tab") return;
  const f = [...$("settings").querySelectorAll("button, input:not([disabled]), [tabindex='0']")].filter(n => n.getClientRects().length);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
});
