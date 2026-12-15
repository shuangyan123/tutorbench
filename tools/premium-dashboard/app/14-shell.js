// Observatory, part 14 of 15: The frame around the views (OBS-002 B-1): the rail of views in groups, the page bar with
// the view's name and the data that is open, the drawer that holds the rail on phones, back to the top, and where each
// view was scrolled to. render() (app/02-core.js) draws the view, then calls renderShell with the scroll position read
// before anything on the page changed.
// index.html loads app/00 to app/15 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DEMO, M, RAIL_KEY, WB_TOKEN, clear, el, filterSummary, fmtInt, folderLine, hint, langName, railMode, relayout, setView, st, svg, t,
  workbenchAvailable */
/* exported closeNav, renderContext, renderRail, renderRailFoot, renderShell, renderStatus, shellReset */

// ---------- the rail ----------
// The views, grouped by what a person is doing: running an evaluation, reading its results, checking the instruments
// behind them, and other evaluation systems read as they are. Only the views the open data has are listed, and nothing
// that is not built yet. With nothing open, the ways in (and the workbench, when the helper serves the page).
const RAIL_GROUPS = [["run", ["workbench", "checks", "quota"]], ["results", ["overview", "compare", "runs"]], ["reliability", ["calibration", "probes"]],
  ["other", ["instruments"]]];
const VIEW_WORD = { start: "viewStart", workbench: "viewWorkbench", checks: "viewChecks", quota: "viewQuota", overview: "viewOverview", compare: "viewCompare",
  runs: "viewRuns", calibration: "viewCalibration", probes: "viewProbes", instruments: "viewInstruments" };
// One mark per view, drawn from the plates' own marks, in one thin stroke.
const RAIL_MARKS = {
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
const shellView = () => (st.dataset || st.view === "workbench" || (DEMO && st.sampleLoading === true) ? st.view : "start");
function railGroups() {
  const d = st.dataset;
  if (!d) return DEMO && st.sampleLoading === true ? [] : [[null, ["start", ...(workbenchAvailable() ? ["workbench"] : [])]]];
  const has = { workbench: workbenchAvailable(), checks: true, quota: !DEMO, overview: true, compare: true, runs: true,
    calibration: M.calibrationBatches(d).length > 0, probes: M.probeBatches(d).length > 0, instruments: !!st.inst && st.inst.order.length > 0 };
  return RAIL_GROUPS.map(([g, list]) => [g, list.filter(v => has[v])]).filter(([, list]) => list.length);
}
// Built again only when the list of views changes, so the button in focus stays the same button.
let railKey = null;
function renderRail(vs) {
  const list = $("rail-list"), groups = railGroups(), key = JSON.stringify(groups);
  if (key !== railKey) {
    railKey = key;
    clear(list);
    for (const [g, views] of groups) {
      const box = el("div", { class: "rail-group", role: g ? "group" : null, "aria-labelledby": g ? "rail-g-" + g : null });
      if (g) box.append(el("p", { class: "rail-group-name", id: "rail-g-" + g }));
      for (const v of views) box.append(el("button", { type: "button", class: "rail-item", "data-view": v, onclick: () => railGo(v) },
        railMark(v), el("span", { class: "label" }), el("span", { class: "n" })));
      list.append(box);
    }
  }
  const current = shellView(), counts = { runs: vs ? vs.length : null, instruments: st.inst && st.inst.order.length ? st.inst.order.length : null };
  for (const g of list.querySelectorAll(".rail-group-name")) g.textContent = t("railGroup_" + g.id.slice("rail-g-".length));
  for (const b of list.querySelectorAll(".rail-item")) {
    const v = b.getAttribute("data-view");
    if (v === current) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    b.querySelector(".label").textContent = t(VIEW_WORD[v]);
    b.querySelector(".n").textContent = st.dataset && counts[v] != null ? String(counts[v]) : "";
  }
}
// A view chosen in the rail. The open view again: back to its top.
function railGo(view) {
  const drawer = navIsOpen();
  if (drawer) closeNav(true);
  if (view === shellView()) { toTop(); return; }
  setView(view === "start" ? "overview" : view);
  const name = t(VIEW_WORD[shellView()]);
  announce(t(SHELL.restored ? "viewRestored" : "viewNow", { v: name }));
  if (drawer) $("view-title").focus({ preventScroll: true });
}
function renderFold() {
  const folded = document.documentElement.getAttribute("data-rail") === "compact", b = $("rail-fold");
  b.querySelector(".word").textContent = t(folded ? "railUnfold" : "railFold");
  b.setAttribute("aria-expanded", folded ? "false" : "true");
  if (folded) b.setAttribute("data-tip", t("railUnfold")); else b.removeAttribute("data-tip");
}
// Where the page runs, and the version of the checkout behind it when the page can know it (the helper says so; a file
// page cannot, and says that rather than guess).
function renderRailFoot() {
  const box = clear($("rail-mode")), w = st.wb, h = w && w.helper && w.helper.hello;
  let mode, version = null, about;
  if (WB_TOKEN) {
    mode = t(h ? "railModeHelper" : "railModeHelperWaiting");
    if (h) version = [h.version ? "tutorbench " + h.version : null, h.commit ? h.commit.slice(0, 7) : null].filter(Boolean).join(" · ") || t("railVersionNone");
    about = h && h.commit ? t("wbVersionTip") + "\n" + h.commit : t("wbModeHelperTip");
  } else if (DEMO) { mode = t("railModeDemo"); about = t("railVersionDemoTip"); }
  else { mode = t("railModeFile"); version = t("railVersionFile"); about = t("railVersionFileTip"); }
  box.append(hint(el("span", { text: mode }), about), version ? el("span", { class: WB_TOKEN ? "ver mono" : "ver", text: version }) : null);
}

// ---------- the page bar ----------
const BASE_TITLE = document.title;
// Filters that narrow every view, as words; the ones the loaded data starts with are left out.
function activeFilters() {
  const d = st.dataset, f = st.f, out = [];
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
function renderStatus() {
  const box = clear($("source")), d = st.dataset;
  let kind = "none", text = t("statusNone");
  if (st.reading) { kind = "loading"; text = t("readingFolder", { name: st.reading.name, n: fmtInt(st.reading.files) }); }
  else if (!d && st.sampleLoading === true) { kind = "loading"; text = t("demoLoading"); }
  else if (!d && st.sampleLoading === "failed") { kind = "failed"; text = t("statusFailed"); }
  else if (d) {
    const vars = { runs: d.runs.length, batches: d.batches.length, name: st.source.name || "", f: st.source.folders || 1 };
    kind = st.source.kind === "sample" ? "sample" : "folder";
    text = kind === "sample" ? t("sourceSample", vars) : folderLine(d, vars);
  }
  box.append(el("span", { class: "st-src " + kind, "data-tip": text }, el("span", { text })));
  // Most serious first: on a narrow bar the source line gives way first, then the last chip.
  const kinds = d ? new Set(d.warnings.map(w => w.code)).size : 0;
  if (kinds) box.append(el("button", { type: "button", class: "st-chip trouble", "data-tip": t("statusProblemsTip"), onclick: goWarnings }, t(kinds === 1 ? "statusProblem1" : "statusProblems", { n: kinds })));
  if (st.pendingHash) box.append(el("span", { class: "st-chip", "data-tip": t("linkWaiting"), tabindex: "0" }, t("statusLink")));
  const filters = d ? activeFilters() : [];
  if (filters.length) box.append(el("button", { type: "button", class: "st-chip", "data-tip": t("statusFilteredTip", { f: filters.join(" · ") }), onclick: goFilters }, t("statusFiltered")));
  fitStatus();
}
// A full bar: the source keeps a few words and the less serious chips step aside whole (never cut, never focusable
// while unseen); what they say is also at the top of the view. The most serious chip always stays.
function fitStatus() {
  const box = $("source"), src = box.querySelector(".st-src"), chips = [...box.querySelectorAll(".st-chip")];
  for (const c of chips) c.hidden = false;
  for (let i = chips.length - 1; i > 0 && (box.scrollWidth > box.clientWidth + 1 || src.clientWidth < 96); i--) chips[i].hidden = true;
}
if (window.ResizeObserver) new window.ResizeObserver(() => fitStatus()).observe($("source"));
function goWarnings() {
  const w = $("warnings");
  if (w.hidden) return;
  w.scrollIntoView({ block: "start", behavior: smooth() ? "smooth" : "auto" });
  w.focus({ preventScroll: true });
}
function goFilters() {
  window.scrollTo({ top: 0, behavior: smooth() ? "smooth" : "auto" });
  const b = $("context").querySelector("button[aria-expanded]");
  if (b) b.focus({ preventScroll: true });
}
// The line under the bar that says which filters the view reads, with the way to change them and to copy the link.
function renderContext(show) {
  const box = clear($("context"));
  box.hidden = !st.dataset || !!show.workbench;
  if (!box.hidden) box.append(filterSummary());
}

// ---------- scrolling ----------
// Each view keeps where it was scrolled to, for as long as what it shows stays the same: the same data, filters, list
// search, batch picked and language. Coming back to it puts it there again; anything else starts at the top. The
// browser scrolls the document itself, so keys, find in page and the back button work as anywhere else.
const SHELL = { shown: null, memo: new Map(), sig: "", reset: false, loads: 0, restored: false };
// The page puts each view in its place itself. Left to the browser, Back would first scroll the view being left to the
// place of the address it goes back to, before the address is read, and that view would keep the wrong place.
try { window.history.scrollRestoration = "manual"; } catch { /* an old browser or a closed frame: the browser's own rule */ }
function shellReset() { SHELL.reset = true; SHELL.loads += 1; }
function scrollSig() {
  const rf = st.runFilter;
  return JSON.stringify([SHELL.loads, st.lang, st.f, rf.state, rf.q, rf.disagree, rf.spot, rf.transport, rf.focus, st.limit, st.calib, st.probe, st.showFilters]);
}
// Parts of a view redraw themselves without render() (the list's search, its tabs, "show more"): once the handlers have
// run, the signature catches up, so the place kept for the view matches what it last showed.
for (const type of ["click", "change", "keydown", "input"]) {
  document.addEventListener(type, () => setTimeout(() => { if (SHELL.shown && SHELL.shown === shellView()) SHELL.sig = scrollSig(); }, 0));
}
const smooth = () => { try { return !window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
function renderShell(y) {
  const view = shellView(), name = t(VIEW_WORD[view] || "title");
  SHELL.restored = false;
  if (SHELL.reset) { SHELL.reset = false; SHELL.memo.clear(); window.scrollTo(0, 0); }
  else if (SHELL.shown && view !== SHELL.shown) {
    SHELL.memo.set(SHELL.shown, { y, sig: SHELL.sig });
    const kept = SHELL.memo.get(view), max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (kept && kept.y > 0 && kept.sig === scrollSig()) { window.scrollTo(0, Math.min(kept.y, max)); SHELL.restored = true; }
    else window.scrollTo(0, 0);
  }
  SHELL.shown = view;
  SHELL.sig = scrollSig();
  $("view-title").textContent = name;
  document.title = name + " · " + BASE_TITLE;
  $("rail").setAttribute("aria-label", t("navLabel"));
  $("nav-close").setAttribute("aria-label", t("navClose"));
  renderStatus();
  renderRailFoot();
  renderFold();
  const notes = $("notes");
  notes.hidden = ![...notes.children].some(c => !c.hidden);
  onScrollNow();
}
function onScrollNow() {
  const y = window.scrollY;
  $("bar").classList.toggle("scrolled", y > 0);
  $("totop").classList.toggle("on", y > window.innerHeight * 1.2);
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
}
for (const q of ["(max-width: 719px)", "(max-width: 1023px)", "(max-width: 1279px)"]) {
  try { window.matchMedia(q).addEventListener("change", syncRail); } catch { /* an old browser: the first form stays */ }
}

// ---------- wiring ----------
$("nav-open").addEventListener("click", openNav);
$("nav-close").addEventListener("click", () => closeNav());
$("nav-scrim").addEventListener("click", () => closeNav());
$("rail-fold").addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-rail") === "compact" ? "full" : "compact";
  try { localStorage.setItem(RAIL_KEY, next); } catch { /* storage unavailable: it holds for this page only */ }
  document.documentElement.setAttribute("data-rail", next);
  renderFold();
  // Plates that place their marks by measured width follow the new width.
  relayout();
});
$("totop").addEventListener("click", toTop);
// The drawer's own ways in close it: the sample opens behind it, and a picked folder too.
$("rail-sample").addEventListener("click", () => closeNav(true));
$("pick-folder").addEventListener("change", () => closeNav(true));
// The page's links are views (#overview, #runs?…), so the skip link moves the focus itself instead of changing the address.
$("skip").addEventListener("click", e => { e.preventDefault(); $("main").focus(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && navIsOpen()) { e.preventDefault(); closeNav(); } });
