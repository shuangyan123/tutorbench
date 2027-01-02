// Observatory, part 2 of 24: State, DOM helpers, folder loading, the main render and the address (links).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global cardName, catalogueNow, catApplyHash, catHash, closeDrawer, cmpSideList, CODES, collectInstruments,
  dossierApplyHash, dossierEntry, dossierHash, dossierNumbers, dossierShow, drawerMsg, fmtInt, GLASS, has,
  instrumentsFromSample, letterTutors, listText, markSeen, MAX_INSTRUMENT_BYTES, memoKey, MOTION, moveBed, neApplyHash,
  neHash, newAvailable, noteView, nothingHere, NURSERY, openRun, openRunId, overviewBed, placeWaiting, readInstrumentFile,
  readOnAt, readWorkbenchFile, relayout, renderAttention, renderBoard, renderCalibCompare, renderCalibration,
  renderCatalogue, renderCompare, renderContext, renderDesk, renderDossier, renderElsewhere, renderFindBox,
  renderInstruments, renderIntake, renderNew, renderOps, renderProbes, renderQuota, renderRail, renderRuns, renderShell,
  renderSpread, renderStart, renderStatus, renderTrend, renderTurns, renderValue, renderWorkbench, SAMPLE_EN, SAMPLE_ZH,
  scopeReset, SHELL, shellReset, SORTS, spotText, T, takeInstrumentFile, TextDecoder, tutorName, tutorRows, useScope,
  viewsThere, viewWord, wbAfterLoad, workbenchAvailable, workbenchFromFiles, workbenchFromSample */
/* exported usdColumn, timeEl, judgeName, judgeShort, judgeEl, DEMO, readAddress, remark, crossLight, folderWord, foreignFolders, newTip, cardsOf, otherLanguagePath, colon, entriesToFiles, filterSummary, folderLine, langShort, loadFiles, loadSample, mark, setView, softCount, usdDiff, usdSet, verdictMark,
  oneOf, when, whenShort, whoOf, whyText, runParams, runParamsOut, usdSet */

const M = globalThis.PremiumDashboardModel;
// Quick find and the import summary (locate.js).
const LOC = globalThis.ObservatoryLocate;

// ---------- state ----------
// The website's copy of the page (demo-page.mjs) says so in a meta tag: it opens on the synthetic sample, loaded after
// the first paint, is read-only like any page opened without the helper, and leaves out the quota view, which is about
// one person's API balances.
const DEMO = (() => { try { return !!document.querySelector('meta[name="observatory-mode"][content="demo"]'); } catch { return false; } })();
const DEMO_SAMPLE_FILES = ["sample/sample-data.js", "sample/instruments-sample.js", "sample/workbench-sample.js"];
// The synthetic sample is not part of the page: its scripts (about 5 MB) are added only when someone asks for it, so a
// page with nothing loaded does no work for it. The website's copy asks at once, after its first paint, and leaves out
// the quota sample.
const SAMPLE_FILES = DEMO ? DEMO_SAMPLE_FILES : [...DEMO_SAMPLE_FILES, "sample/quota-sample.js"];
// Where the page's own files are: the folder above app/, taken from this script's address, so the sample loads the
// same from a page served at another path (the website serves the Chinese copy under /zh-cn/ with the same files).
const PAGE_BASE = (() => { try { return new URL("../", document.currentScript.src).href; } catch { return ""; } })();
// catalogue and dossier: the evaluations in the open data, and one of them in seven chapters (OBS-002 B-2, app/15–16);
// desk: what waits, what runs and what finished last, the page a load opens on (OBS-002 B-3, app/17); new: a quick
// test or a full evaluation set up, planned, confirmed and run through the workbench's machinery (OBS-002 B4-A, app/18).
const VIEWS = ["desk", "new", "catalogue", "dossier", "workbench", "overview", "calibration", "probes", "compare", "runs", "checks", "instruments", "quota"];
const st = {
  lang: detectLang(), dataset: null, source: null,
  f: { batch: "all", version: null, lang: "all", cards: "latest", tutor: "all", card: "all" },
  runFilter: { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, limit: 100,
  view: initialView(), calib: null, calibSel: null, callsOpen: null, drawerAttempt: null, files: null, probe: null, probeSel: null,
  // Compare: the cell opened under each comparison and which cells are shown (all, or only where B is lower); for the
  // setups, each side's run read side by side in the open case ({ a, b } run ids, picked apart) and whether the
  // comparison demonstration's script is on its way (app/21-compare.js).
  cmpCell: null, cmpDrop: "all", ccCell: null, ccDrop: "all", cmpRun: null, cmpTab: "tutor", cmpDemoLoading: false,
  // A link that names more than a view waits here until a dataset that has what it names is loaded.
  pendingHash: initialHash(),
  linkPart: null, // the view on which a link found only a part of what it names in the open folder
  // Quota: the files read (ledger rows, snapshots), synthetic receipts for the sample, the clock, and the worked-out view.
  quota: null, q: null, qAllChecks: false, qPick: null,
  // Other evaluations: TutorEval results, Tutor Health reports and P1 audits, read as they are (instruments.js).
  inst: null,
  // Workbench: the setup form, plans and progress streams read or asked for, and the local helper's state (app/11).
  wb: null,
  // What became of each file of the folder opened last (app/13-intake.js), and whether its summary is open (null: as
  // the files decide). Null for the sample.
  intake: null, intakeOpen: null,
  // The sample scripts are on their way (true), or one of them failed to load ("failed").
  sampleLoading: false,
  // A folder being read: its name and how many files were picked (null when none is).
  reading: null,
  // The catalogue's search and filters (app/15-catalogue.js), and the open dossier with its chapter (app/16-dossier.js).
  cat: null, dossier: null, dossierFrom: null,
  // Plate I: how its plants stand (by tutor or by card), and the word of its key that is kept lit.
  boardBy: "tutor", boardSort: "rate", boardPick: null, trendPick: {},
  // All conversations as a list, or as a wall of flowers.
  wall: false,
  // The desk's own state (which lines are open, whether every waiting item is shown), and when the open data was read.
  desk: null, loadedAt: null,
  // The new evaluation: which way in is open, its two setups, and what it read through the helper (app/18).
  ne: null,
};
function initialView() {
  try { const h = M.decodeViewState(location.hash).view; if (VIEWS.includes(h)) return h; } catch { /* no hash */ }
  // Anything else opens on the desk (OBS-002 B-3), which is the ways in while nothing is read. So does the page the local
  // helper serves: who comes for the first time is shown all three ways, the run of one's own among them.
  return "desk";
}
function initialHash() {
  try { return location.hash.includes("?") ? location.hash : null; } catch { return null; }
}
function detectLang() {
  // On the website the address decides the language (/zh-cn/ is Chinese), as on every page of the site.
  try { const route = document.documentElement.getAttribute("data-route-lang"); if (route === "zh" || route === "en") return route; } catch { /* no document */ }
  try { const saved = localStorage.getItem("premium-dashboard-lang"); if (saved === "zh" || saved === "en") return saved; } catch { /* storage unavailable */ }
  return /^zh/iu.test(navigator.language || "") ? "zh" : "en";
}
// The website's other-language address for this page, or null off the website. The site publishes each language at its
// own address (/observatory/try/ and /zh-cn/observatory/try/) and tells the page which one it is (data-route-lang) and how
// many folders it sits below the site root (data-route-depth); the same rule as the language button on the site's pages.
function otherLanguagePath(pathname, lang, depth) {
  if (!Number.isInteger(depth) || depth < 0 || (lang !== "en" && lang !== "zh")) return null;
  const parts = pathname.replace(/[^/]*$/u, "").split("/").filter(Boolean);
  const cut = parts.length - depth - (lang === "zh" ? 1 : 0);
  if (cut < 0 || (lang === "zh" && parts[cut] !== "zh-cn")) return null;
  const path = parts.slice(0, cut).concat(lang === "en" ? ["zh-cn"] : [], depth ? parts.slice(parts.length - depth) : []);
  return "/" + path.join("/") + (path.length ? "/" : "");
}
// Where there is nothing to point with, the page says to tap.
const TAPS = window.matchMedia("(hover: none)").matches;
const TAP_WORDS = [[/指到/gu, "点"], [/悬停(?:查)?看/gu, "点一下看"], [/\bPoint at\b/gu, "Tap"], [/\bpoint at\b/gu, "tap"], [/\bhover for\b/gu, "tap for"]];
const t = (key, vars) => {
  let s = (T[st.lang] && T[st.lang][key]) ?? T.en[key] ?? key;
  if (TAPS) for (const [from, to] of TAP_WORDS) s = s.replace(from, to);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  return vars && st.lang === "en" ? oneOf(s) : s;
};
const code = c => {
  if (c == null) return t("split");
  const s = String(c);
  if (s.startsWith("no_majority:")) return (st.lang === "zh" ? "评审在「" + code(s.slice(12)) + "」上没有多数" : "no majority on " + code(s.slice(12)));
  if (s.startsWith("missing:")) return (st.lang === "zh" ? "没犯必犯的错 " : "required mistake not made: ") + s.slice(8);
  if (s.startsWith("hint_absent:")) return (st.lang === "zh" ? "报了错误但话里没有 " : "mistake reported without its words: ") + s.slice(12);
  if (/^http_\d+$/u.test(s)) return "HTTP " + s.slice(5);
  if (s.startsWith("Invalid premium field: ")) return (st.lang === "zh" ? "格式检查没过：" : "failed validation: ") + s.slice(23);
  const m = /^turn (\d+) \/ (\w+)$/u.exec(s);
  if (m) return (st.lang === "zh" ? "第 " + m[1] + " 轮 · " : "turn " + m[1] + " · ") + code(m[2]);
  return CODES[st.lang][s] ?? CODES.en[s] ?? s;
};
// Four places say nothing of less than a twentieth of a cent ($0.0000): then as many as its first two digits need, up to seven.
const usdPlaces = x => (x >= .0005 || x === 0 ? 4 : Math.min(7, Math.ceil(-Math.log10(x)) + 1));
const usd = x => (x == null ? "—" : x === 0 ? "$0" : "$" + (x >= 1 ? x.toFixed(2) : x >= .0005 ? x.toFixed(4) : x.toFixed(usdPlaces(x)).replace(/0+$/u, "")));
// A sum that was set, not measured (a budget, a cap): $5.00, $0.025. Two places, and more only where it has them.
const usdSet = x => { if (typeof x !== "number") return "—"; const [whole, part = ""] = String(Number(x.toFixed(6))).split("."); return "$" + whole + "." + part.padEnd(2, "0"); };
const usdDiff = x => (x == null ? "—" : (x < 0 ? "−" : x > 0 ? "+" : "") + usd(Math.abs(x)));
const when = iso => { try { return new Date(iso).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", { dateStyle: "medium", timeStyle: "medium" }); } catch { return String(iso); } };
// A date carries its year where one could take it for another: more than ten months back, or two ahead. By the calendar alone
// every date of the last weeks would gain a year on New Year's Day, and a column its width with it.
const yearIn = at => { const days = (Date.now() - new Date(at)) / 86400000; return days > 300 || days < -60 ? "numeric" : undefined; };
// One of a thing: "1 tutor", where the line's words are written for several. Chinese has one form.
const ONES = /\b1 ((?:other|more|scored|case) )?(batch(?=es\b)|tutor|card|case|language|position|conversation|override|evaluation|version|group|record|dimension|plan|judge|item|file|message|note|probe|turn|call|line|error)(?:e?s)\b/gu;
const oneOf = text => (st.lang === "en" ? text.replace(ONES, "1 $1$2") : text);
// A time as one says it: today and yesterday by name, a day long past with its year, to the minute. The second stands in the
// hover (timed), where a line has room for one.
const whenShort = iso => {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return String(iso);
  const loc = st.lang === "zh" ? "zh-CN" : "en-GB", now = new Date(), clock = at.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(at.getFullYear(), at.getMonth(), at.getDate())) / 86400000);
  if (ago === 0 || ago === 1) return t(ago ? "timeYesterday" : "timeToday", { t: clock });
  const day = at.toLocaleDateString(loc, { year: yearIn(at), month: "short", day: "numeric" });
  return day + (st.lang === "zh" ? " " : ", ") + clock;
};
const timeEl = iso => el("span", timed(iso));
const timed = iso => (iso ? { "data-tip": when(iso), text: whenShort(iso) } : { text: "—" });
// Money in one column has as many decimals in every line, so the points stand under one another: as many as its smallest
// figure needs for two of its digits, from two to seven. The whole figure stands in the hover where some of it is left out.
function usdColumn(values) {
  const least = Math.min(...values.filter(x => typeof x === "number" && x !== 0).map(Math.abs)), d = least < .01 ? usdPlaces(least) : least < .1 ? 3 : 2;
  return x => (typeof x !== "number" ? { text: "—" } : { text: "$" + x.toFixed(d), "data-v": x, "data-tip": Number(x.toFixed(d)) === x ? null : "$" + Number(x.toPrecision(12)) });
}

// ---------- DOM helpers ----------
// A hover adds what the eye cannot already read (UX-02): the same words as the visible text give null, so no tip is set.
const tipSq = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase();
const newTip = (shown, tip) => (tip && tipSq(tip) !== tipSq(shown) ? tip : null);
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return n;
}
const $ = id => document.getElementById(id);
const clear = n => { while (n.firstChild) n.removeChild(n.firstChild); return n; };
const svg = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v)); return n; };
const verdictMark = v => el("span", { class: "state" }, pip(v), t(v));

// ---------- loading ----------
// nothing: a folder in which no file could be read. The ways in stand there again, under what was found in it.
function load(input, source, nothing) {
  st.dataset = M.buildDataset(input);
  st.source = source;
  // Scroll positions kept for the views belong to the data that was open: a new load starts every view at its top.
  shellReset();
  scopeReset();
  resetNav();
  st.cat = null;
  st.desk = null;
  st.dossierFrom = null;
  st.loadedAt = Date.now();
  st.q = quotaView();
  // A folder that holds only quota files opens on the quota view.
  if (!st.dataset.runs.length && st.q && st.q.hasData && st.view === "overview") st.view = "quota";
  // A folder that holds only other evaluations (a `tutorbench health` output, a saved P1 audit) opens on them.
  if (!st.dataset.runs.length && st.inst && st.inst.order.length && st.view === "overview") st.view = "instruments";
  // A folder that holds only plans or progress files opens on the workbench.
  if (!st.dataset.runs.length && st.wb && (st.wb.plans.length || st.wb.streams.length) && st.view === "overview") st.view = "workbench";
  const cal = M.calibrationBatches(st.dataset);
  st.calib = cal.length ? cal[0].batchId : null;
  const pb = M.probeBatches(st.dataset);
  st.probe = pb.length ? pb[0].batchId : null;
  // A folder that holds only calibration batches opens on the calibration view.
  if (!st.dataset.runs.some(r => !M.isCalibrationKind(r.batchKind)) && cal.length && st.view === "overview") st.view = "calibration";
  let open = null;
  if (st.pendingHash && !nothing) {
    const res = applyHash(st.pendingHash);
    open = res.open;
    // A link into a runs folder keeps waiting while only the sample is open, so opening that folder still lands on it.
    if (res.complete || source.kind !== "sample") st.pendingHash = null;
    st.linkPart = !res.complete && source.kind !== "sample" ? st.view : null;
  }
  closeDrawer();
  if (nothing) { st.dataset = null; if (!st.pendingHash) try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the address is a convenience only */ } }
  render();
  // The other language's page of the website, come to from the middle of this view (app/24): the same place.
  try { const at = JSON.parse(sessionStorage.getItem("observatory-at")); sessionStorage.removeItem("observatory-at"); if (at) readOnAt(at); } catch { /* it opens at its top */ }
  if (open) { openRun(open.runId, false, open.focus, arriving(open.runId)); STEP.at = null; syncHash(); }
  // A dossier asked for before its run's output folder was open (after an offline run, app/11): opened once it is read,
  // and only when the folder read is that run's output (not a folder holding an older batch of the same id).
  wbAfterLoad(!!open);
}
// A page that leads here may have carried the conversation's plant along: where it stands on the screen (the website does).
function arriving(runId) {
  const a = globalThis.arrivingPlant;
  globalThis.arrivingPlant = null;
  return a && a.run === runId && [a.at.x, a.at.y, a.at.k, a.at.step].every(Number.isFinite) ? a.at : null;
}
// Filters, list tabs and picks as a freshly loaded dataset has them.
function resetNav() {
  const versions = st.dataset.judgeVersions;
  st.f = { batch: "all", version: versions.length ? versions[0] : null, lang: "all", cards: "latest", tutor: "all", card: "all" };
  st.runFilter = { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false };
  st.limit = 100; st.calibSel = null; st.callsOpen = null; st.probeSel = null; st.valueAxis = null; st.qAllChecks = false; st.qPick = null;
  st.cmpCell = null; st.cmpDrop = "all"; st.ccCell = null; st.ccDrop = "all"; st.cmpRun = null;
}
// The sample's scripts, added as script elements (the page's policy allows its own scripts and nothing else), once.
let sampleScripts = null;
function loadSampleScripts() {
  if (!sampleScripts) {
    sampleScripts = Promise.all(SAMPLE_FILES.map(src => new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = PAGE_BASE ? new URL(src, PAGE_BASE).href : src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(src));
      document.body.append(s);
    })));
    // A failed load can be tried again (a script element that failed once is not reused).
    sampleScripts.catch(() => { sampleScripts = null; });
  }
  return sampleScripts;
}
// The button, the start page and the website's copy: fetch the sample if it is not here yet, then open it.
async function loadSample() {
  if (st.sampleLoading === true) return;
  if (!globalThis.PREMIUM_SAMPLE) {
    st.sampleLoading = true;
    render();
    try { await loadSampleScripts(); } catch { st.sampleLoading = "failed"; render(); return; }
    // Read, then drawn: two short pieces of work with a frame between them, not one long one while the page opens.
    await aFrame();
    const inst = instrumentsFromSample();
    await aFrame();
    st.sampleLoading = false;
    // A folder opened while the sample was on its way stays open.
    if (st.dataset && st.source.kind !== "sample") { render(); return; }
    useSample(inst);
    return;
  }
  useSample(instrumentsFromSample());
}
const aFrame = () => new Promise(next => { if (document.hidden) setTimeout(next); else window.requestAnimationFrame(() => setTimeout(next)); });
function useSample(inst) {
  const s = globalThis.PREMIUM_SAMPLE;
  if (!s) return;
  st.files = null; st.intake = null;
  const qs = globalThis.PREMIUM_QUOTA_SAMPLE;
  st.quota = qs ? readQuota([qs.ledger], qs.snapshots, qs.receipts, Date.parse(qs.asOf)) : null;
  st.inst = inst;
  const wbErrors = workbenchFromSample();
  load({ records: s.records, batches: s.batches, index: M.parseJsonl(s.index), reports: s.reports || [], expectations: s.expectations || [],
    reviews: s.reviews || [], gates: s.gates || [], probeSets: s.probes || [] }, { kind: "sample" });
  if (st.quota) st.dataset.warnings.unshift(...st.quota.warnings);
  st.dataset.warnings.unshift(...st.inst.warnings, ...wbErrors);
}
// Quota files: ledger.csv (readings and top-ups by hand) and the fetch script's snapshots. receipts is given only by the
// sample; a runs folder's receipts are its records' calls. asOf is the page's clock: the moment the files were opened.
function readQuota(ledgers, snapshots, receipts, asOf) {
  const Q = globalThis.PremiumQuota, rows = [], snaps = [], warnings = [];
  for (const l of ledgers) { const r = Q.parseLedger(l.text, l.path); rows.push(...r.rows); warnings.push(...r.warnings); }
  for (const s of snapshots) { const r = Q.parseSnapshot(s.value, s.path); if (r.at != null) snaps.push(r); warnings.push(...r.warnings); }
  return { rows, snaps, warnings, receipts: receipts || null, asOf: asOf ?? Date.now(), files: ledgers.length + snapshots.length };
}
function quotaView() {
  const Q = globalThis.PremiumQuota;
  if (!Q || !st.dataset || DEMO) return null;
  const qi = st.quota || readQuota([], [], null, Date.now());
  return Q.quotaOf({ ledger: qi.rows, snapshots: qi.snaps, receipts: qi.receipts || Q.quotaReceipts(st.dataset.runs), asOf: qi.asOf });
}
// A runs folder is a folder that holds records/ (or batches/, or index.jsonl), whatever folder the person picked or
// dropped. Every outermost one is read, so two runs folders side by side open together (each diagnostic batch keeps
// its own ledger, and comparing two of them takes both). Only a runs folder's index.jsonl, records/*.json,
// batches/*.json and top-level .json files are read; every other file (a ledger database, an earlier snapshot in a
// subfolder, a runs folder inside another one) is listed as not read, so a copy of index.jsonl in a subfolder can never
// stand in for the real one. Each index is checked only against the records of its own folder. Any other .json file,
// inside a runs folder or not, is read only to see whether it is a TutorEval result, a Tutor Health report or a P1 audit
// (instruments.js); one that is none of these is listed as not read too.
function runsRoots(paths) {
  const found = new Set();
  for (const p of paths) {
    const m = /^((?:[^/]+\/)*)(?:records|batches)\/[^/]+\.json$/u.exec(p) || /^((?:[^/]+\/)*)index\.jsonl$/u.exec(p);
    if (m) found.add(m[1]);
  }
  const outer = [];
  for (const r of [...found].sort((a, b) => a.split("/").length - b.split("/").length || a.length - b.length)) if (!outer.some(o => r.startsWith(o))) outer.push(r);
  return outer.length ? outer.sort() : [""];
}
// Reading a folder: each file the readers below can use is read once, and a few files ahead of the one being looked at,
// so the disk is never idle between two files. (Each record used to be read twice, one file at a time: a folder of 10,000
// records took about 13 s, now about 5 s.) The readers get one object per file whose text() and arrayBuffer() share those
// bytes; what each file is taken to be, and in what order, does not change. Files no reader opens (a database, a CSV
// other than the quota ledger) are never read.
// Memory: what is read ahead, the file being looked at included, never comes to more than READ_AHEAD_BUDGET bytes, and a
// file over READ_AHEAD_MAX_BYTES is never read ahead (a reader that wants it reads it when it gets there, as it always
// did). A folder of many large files is read with fewer files ahead, never with more memory (find-browser.test.mjs).
const READ_AHEAD = 16, READ_AHEAD_MAX_BYTES = 16 * 1024 * 1024, READ_AHEAD_BUDGET = 64 * 1024 * 1024;
function readOnce(entries, wanted) {
  const ahead = new Map();   // index → { bytes on their way, the file's size }
  let held = 0;              // the sizes of the files in ahead
  // false when the file would take the read-ahead past its budget: it and the files after it wait until earlier files
  // are passed. Stop at a large file too, so its on-demand read has the window to itself.
  const start = i => {
    if (i >= entries.length || ahead.has(i) || !wanted(entries[i])) return true;
    const size = entries[i].f.size;
    if (size > READ_AHEAD_MAX_BYTES || held + size > READ_AHEAD_BUDGET) return false;
    const p = entries[i].f.arrayBuffer();
    p.catch(() => { /* the reader that asks for it gets the error */ });
    ahead.set(i, { p, size });
    held += size;
    return true;
  };
  let current = null;        // the file being looked at, if it was read ahead: its bytes count until the next file
  return i => {
    if (current) { held -= current.size; current = null; }
    for (const [k, x] of ahead) if (k < i) { ahead.delete(k); held -= x.size; }   // files passed without being looked at
    for (let k = i; k <= i + READ_AHEAD; k++) if (!start(k)) break;
    const f = entries[i].f, own = ahead.get(i);
    if (own) { ahead.delete(i); current = own; }
    let buf = own ? own.p : null, text = null;
    const arrayBuffer = () => buf || (buf = f.arrayBuffer());
    // as File.text(): UTF-8, a leading byte order mark dropped, bad bytes replaced
    return { name: f.name, size: f.size, type: f.type, arrayBuffer, text: () => text || (text = arrayBuffer().then(b => new TextDecoder().decode(b))) };
  };
}
// 连续选择或拖入多个目录时，共用一个读取窗口。一次失败不阻塞后续导入。
let importTail = Promise.resolve();
async function loadFiles(files, name) {
  const current = importTail.then(async () => {
    // The page bar says a folder is being read; with nothing open yet, the banner holds the place the data will take.
    st.reading = { name, files: files.length };
    if (st.dataset) renderStatus(); else render();
    try { await importFolder(files, name); } finally { if (st.reading) { st.reading = null; render(); } }
  });
  importTail = current.catch(() => {});
  return current;
}
// Where a content review or a gate output that names a batch was read from, against the runs folders that batch's own
// files came from (records, batch file, report). One read only from other folders names the batch, but nothing in it
// ties it to the records read here: another output folder can hold an older batch of the same id, or a review written
// for other records. It is shown as written, with its folders, and never counted as the batch's evidence (final check
// of the archive's attribution, after GPT's review of R05-R07). Null when a copy sits beside the batch's own files, or
// when nothing was read from folders (the sample); else the folders it was read from.
function foreignFolders(batchId, kind, value) {
  const f = st.files;
  if (!f || !f.batchRoots || value == null) return null;
  const home = f.batchRoots.get(batchId) || new Set();
  const same = x => x === value || JSON.stringify(x) === JSON.stringify(value);
  const copies = (kind === "review" ? f.reviewCopies.get(batchId) || [] : f.gates).filter(x => same(x.value));
  if (copies.some(x => home.has(x.root))) return null;
  return copies.length ? [...new Set(copies.map(x => x.root))] : ["?"];
}
const folderWord = r => (r ? r.replace(/\/$/u, "") || "/" : "./");
async function importFolder(files, name) {
  const input = { records: [], recordNames: [], recordRoots: [], batches: [], indexes: [], reports: [], expectations: [], reviews: [], gates: [], probeSets: [] };
  const extra = [], instFound = [], instErrors = [], wbFound = { plans: [], streams: [], configs: [], errors: [] };
  const src = { roots: [], indexes: new Map(), records: new Map(), batches: new Map(), batchCopies: new Map(), reports: new Map(), expectations: [], reviews: new Map(), gates: [], probeSets: [], ignored: [],
    // The runs folders each premium batch was read from (records, batch files, report), every copy counted: the run line
    // says whether the batch dossier comes from the one folder holding the run's progress (app/11, wbRunProof), and a
    // review or gate output read from none of them is not the batch's evidence (foreignFolders).
    batchRoots: new Map(),
    // Every copy of a content review, by batch, with the folder it was read from (the model uses the first).
    reviewCopies: new Map() };
  const fromRoot = (batchId, root) => { if (typeof batchId !== "string") return; const a = src.batchRoots.get(batchId); if (a) a.add(root); else src.batchRoots.set(batchId, new Set([root])); };
  const withPath = files.map(f => ({ f, path: (f.webkitRelativePath || f.fullPath || f.name).replace(/\\/gu, "/") }));
  const roots = src.roots = runsRoots(withPath.map(x => x.path));
  // What became of each file, for the import summary (app/13-intake.js): one class per file (locate.js).
  const intake = [], seenRuns = new Map(), seenBatches = new Map();
  // Quota files sit in runs/quota/ (ledger.csv and snapshots/*.json), or in the folder picked when that is quota/ itself.
  const qLedgers = [], qSnaps = [];
  const isLedger = p => /(?:^|\/)quota\/ledger\.csv$/u.test(p) || /^(?:[^/]+\/)?ledger\.csv$/u.test(p);
  const isSnap = p => /(?:^|\/)quota\/snapshots\/[^/]+\.json$/u.test(p) || /^(?:[^/]+\/)?snapshots\/[^/]+\.json$/u.test(p);
  const sizes = () => [instFound.length, instErrors.length, wbFound.plans.length, wbFound.streams.length, wbFound.configs.length, wbFound.errors.length];
  // 只预读有消费者的 JSONL，避免跳过文件时仍有后台读取占用内存。
  const indexes = new Set(roots.map(root => root + "index.jsonl"));
  const reader = readOnce(withPath, ({ path }) => /\.json$/iu.test(path) || isLedger(path)
    || indexes.has(path) || /(?:^|\/)progress\/[^/]+\.jsonl$/u.test(path));
  for (let at = 0; at < withPath.length; at++) {
    const { f, path } = withPath[at], rd = reader(at);
    if (st.growing) st.growing.to((at + 1) / withPath.length);
    const note = (cls, more) => intake.push({ path, size: f.size, cls, ...more });
    const readAs = (system, what) => note("read", { system, what });
    // Other evaluations and workbench files are read by their own readers; what they took is told by what they added.
    const tookFrom = before => {
      const now = sizes();
      if (now[0] > before[0]) { const x = instFound[instFound.length - 1]; readAs(x.kind, x.kind === "tutor-eval" && x.corpus ? "corpus-result" : x.kind === "tutor-eval" ? "result" : x.kind === "tutor-health" ? "health-report" : "audit"); }
      else if (now[1] > before[1]) note("invalid", { system: "other", what: "file", reason: "shape", detail: instErrors[instErrors.length - 1].detail || instErrors[instErrors.length - 1].code });
      else if (now[2] > before[2]) readAs("workbench", "plan");
      else if (now[3] > before[3]) readAs("workbench", "progress");
      else if (now[4] > before[4]) readAs("workbench", "config");
      else if (now[5] > before[5]) note("invalid", { system: "workbench", what: "file", reason: "shape", detail: wbFound.errors[wbFound.errors.length - 1].code });
    };
    if (isLedger(path)) {
      try { qLedgers.push({ path, text: await rd.text() }); readAs("quota", "ledger"); } catch { extra.push({ code: "unreadable_file", detail: path }); note("invalid", { reason: "unreadable" }); }
      continue;
    }
    if (isSnap(path)) {
      try { const v = JSON.parse(await rd.text()); if (globalThis.PremiumQuota.isQuotaSnapshot(v)) { qSnaps.push({ path, value: v }); readAs("quota", "snapshot"); continue; } } catch { /* read below as any other file */ }
    }
    // A premium plan, a progress stream (progress/<batchId>.jsonl) or a premium config goes to the workbench.
    const wbBefore = sizes();
    if (await readWorkbenchFile(rd, path, wbFound)) { tookFrom(wbBefore); continue; }
    const root = roots.find(r => path.startsWith(r));
    const rel = root === undefined ? null : path.slice(root.length);
    // Inside a runs folder, records/, batches/ or index.jsonl one level further down are an older copy or another runs
    // folder: never read, so they cannot stand in for the real ones.
    const nested = rel !== null && /^.+\/(?:(?:records|batches)\/[^/]+\.json|index\.jsonl)$/u.test(rel);
    const skip = () => { src.ignored.push({ path, size: f.size }); note("skipped", { reason: /\.json$/iu.test(path) && f.size > MAX_INSTRUMENT_BYTES ? "too-large" : LOC.skipReason(path, nested) }); };
    const other = async () => {
      let bad = false;
      const before = sizes();
      if (await readInstrumentFile(rd, path, instFound, instErrors, () => { bad = true; })) tookFrom(before);
      else if (bad) { extra.push({ code: "unreadable_file", detail: path }); note("invalid", { reason: "not-json" }); }
      else skip();
    };
    // The first copy of a record or batch is the one used; a later copy is the same, or differs and is named.
    const again = (seen, key, v, what) => {
      const first = seen.get(key);
      if (first === undefined) { seen.set(key, v); readAs("premium", what); return true; }
      note(JSON.stringify(first) === JSON.stringify(v) ? "duplicate" : "conflict", { system: "premium", what, detail: key });
      return false;
    };
    const record = v => {
      input.records.push(v); input.recordNames.push(path); input.recordRoots.push(root);
      if (v) fromRoot(v.batchId, root);
      if (v && typeof v.runId === "string" && !src.records.has(v.runId)) src.records.set(v.runId, { root, path: rel, file: f });
      if (!M.isRunRecord(v)) note("invalid", { system: "premium", what: "record", reason: "shape", detail: code("not_a_record") });
      else again(seenRuns, v.runId, v, "record");
    };
    const batch = v => {
      input.batches.push(v);
      if (v) fromRoot(v.batchId, root);
      if (!M.isBatchFile(v)) { note("invalid", { system: "premium", what: "batch", reason: "shape", detail: code("not_a_batch") }); return; }
      const copies = src.batchCopies.get(v.batchId) || [];
      if (!copies.length) src.batchCopies.set(v.batchId, copies);
      copies.push({ root, path: rel, same: !copies.length || JSON.stringify(seenBatches.get(v.batchId)) === JSON.stringify(v) });
      if (again(seenBatches, v.batchId, v, "batch")) src.batches.set(v.batchId, { root, path: rel, file: f });
    };
    try {
      if (rel === null) await other();
      else if (rel === "index.jsonl") { input.indexes.push({ root, rows: M.parseJsonl(await rd.text()) }); src.indexes.set(root, { root, path: rel, file: f }); readAs("premium", "index"); }
      else if (/^records\/[^/]+\.json$/u.test(rel)) record(JSON.parse(await rd.text()));
      else if (/^batches\/[^/]+\.json$/u.test(rel)) batch(JSON.parse(await rd.text()));
      else if (/^[^/]+\.json$/u.test(rel)) {
        // A top-level file is read by what it is, not by its name. Windows PowerShell 5.1 saves `>` output as UTF-16.
        const v = JSON.parse(globalThis.ObservatoryInstruments.decodeText(await rd.arrayBuffer()));
        const before = sizes();
        if (v && v.schema === "tutorbench.premium-batch") batch(v);
        else if (v && v.schema === "tutorbench.premium-run-record") record(v);
        else if (M.isReport(v)) { input.reports.push(v); src.reports.set(v.batchId, { root, path: rel, file: f }); fromRoot(v.batchId, root); readAs("premium", "report"); }
        else if (M.isExpectations(v)) { input.expectations.push(v); src.expectations.push({ root, path: rel, file: f, value: v }); readAs("premium", "expectations"); }
        else if (M.isContentReview(v)) {
          input.reviews.push(v);
          if (!src.reviews.has(v.batchId)) src.reviews.set(v.batchId, { root, path: rel, file: f });
          if (src.reviewCopies.has(v.batchId)) src.reviewCopies.get(v.batchId).push({ root, path: rel, value: v }); else src.reviewCopies.set(v.batchId, [{ root, path: rel, value: v }]);
          readAs("premium", "review");
        }
        else if (M.isGateResult(v)) { input.gates.push(v); src.gates.push({ root, path: rel, file: f, value: v }); readAs("premium", "gate"); }
        else if (M.isProbeSet(v)) { input.probeSets.push(v); src.probeSets.push({ root, path: rel, file: f, value: v }); readAs("premium", "probes"); }
        else if (globalThis.PremiumQuota.isQuotaSnapshot(v)) { qSnaps.push({ path, value: v }); readAs("quota", "snapshot"); }
        else if (await takeInstrumentFile(v, path, instFound, instErrors)) tookFrom(before);
        else skip();
      } else await other();
    } catch (e) {
      extra.push({ code: "unreadable_file", detail: path + ": " + (e && e.message ? e.message : "?"), ...(rel ? { file: { root, rel } } : {}) });
      note("invalid", { reason: e instanceof SyntaxError ? "not-json" : "unreadable", detail: e && e.message ? e.message : null });
    }
  }
  st.files = src;
  st.intake = { name, files: intake, tally: LOC.tally(intake) };
  st.intakeOpen = null;
  st.quota = readQuota(qLedgers, qSnaps, null, Date.now());
  extra.push(...st.quota.warnings);
  st.inst = collectInstruments(instFound, instErrors);
  // A folder in which nothing could be read says so, file by file, instead of opening as an empty sheet.
  const readAny = input.records.length || input.batches.length || input.reports.length || input.reviews.length || input.gates.length || instFound.length
    || instErrors.length || wbFound.plans.length || wbFound.streams.length || wbFound.configs.length || wbFound.errors.length || qLedgers.length || qSnaps.length;
  extra.push(...st.inst.warnings, ...workbenchFromFiles(wbFound));
  st.reading = null;
  load(input, { kind: "folder", name, folders: roots.length }, !readAny);
  if (!readAny) return;
  // A record the index names and nobody could read is one problem, not two, and it is the batch's that the index names.
  const own = st.dataset.warnings, named = new Map(own.filter(w => w.code === "index_row_without_record").map(w => [w.detail, w]));
  for (const x of extra.filter(x => x.file)) {
    const ix = input.indexes.find(i => i.root === x.file.root), row = ix && ix.rows.find(r => r && r.recordPath === x.file.rel), w = row && named.get(row.runId);
    if (w) { x.about = w.about; own.splice(own.indexOf(w), 1); named.delete(row.runId); }
    delete x.file;
  }
  st.dataset.warnings.unshift(...extra);
  render();
}
async function entriesToFiles(entries) {
  const out = [];
  const walk = entry => new Promise(resolve => {
    if (entry.isFile) entry.file(f => { Object.defineProperty(f, "fullPath", { value: entry.fullPath.replace(/^\//u, "") }); out.push(f); resolve(); }, () => resolve());
    else if (entry.isDirectory) {
      const reader = entry.createReader(), all = [];
      const next = () => reader.readEntries(batch => { if (!batch.length) Promise.all(all.map(walk)).then(() => resolve()); else { all.push(...batch); next(); } }, () => resolve());
      next();
    } else resolve();
  });
  for (const e of entries) await walk(e);
  return out;
}

// ---------- derived ----------
function views(f = st.f) {
  const d = st.dataset;
  if (!d) return [];
  return d.runs
    .filter(r => f.batch === "all" || r.batchId === f.batch)
    .filter(r => f.lang === "all" || r.card.lang === f.lang)
    .filter(r => f.tutor === "all" || r.tutor.label === f.tutor)
    .filter(r => f.card === "all" || r.card.id === f.card)
    .map(r => M.runView(r, f.version, d.latestCard, d.supersededBy))
    .filter(v => f.cards === "all" || !v.olderCard);
}
const cardsOf = vs => [...new Set(vs.map(v => v.record.card.id))].sort();
// The overview compares tutors, so it reads evaluation runs only: calibration and superseded runs live in the lists.
const isEval = v => !M.NOT_EVALUATION.includes(v.state);
const softCount = v => { const c = M.studentChecks(v.record); return c.softFlags.length + c.rewrites + c.discardedAttempts; };

// ---------- render ----------
// The view on screen, then the frame around it (app/14-shell.js): the rail, the page bar, and where the view was
// scrolled to, which is read before anything on the page changes.
function render() {
  // Other data starts at its top, whatever was read before (renderShell), and asking where the page stands lays it all out.
  const y = SHELL.reset ? 0 : window.scrollY, bed = overviewBed();
  renderPage();
  // The same place drawn again (an answer that came, the helper's heartbeat): while its plates were being made anew the page
  // was short for a moment, and the browser may have moved it up. It goes back to the line being read.
  if (!SHELL.reset && SHELL.shown === memoKey() && window.scrollY !== y) window.scrollTo({ top: y, behavior: "instant" });
  renderShell(y);
  if (bed) moveBed($("board"), bed);
}
// All that the overview's plates are drawn from, besides the data: the filters, the reader's own choices, and the paper's size.
const OVERVIEW_PLATES = ["board", "turns", "cards", "value", "trends", "attention"], KEPT = { of: null, sig: "", silent: [] };
const overviewSig = () => JSON.stringify([st.lang, st.f, st.boardBy, st.boardSort, st.boardPick, st.valueAxis, st.trendPick, st.source, window.innerWidth, window.innerHeight, window.devicePixelRatio, document.documentElement.getAttribute("data-rail"), document.documentElement.classList.contains("to-paper")]);
function renderPage() {
  document.documentElement.setAttribute("data-view", st.view);
  document.documentElement.lang = st.lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach(n => { n.textContent = t(n.getAttribute("data-i18n")); });
  document.documentElement.setAttribute("data-words", ""); // the frame's words are the reader's language now (look.css)
  $("lang-toggle").textContent = st.lang === "zh" ? "EN" : "中文";
  $("lang-toggle").setAttribute("aria-label", t("langSwitch"));
  $("pick-label").setAttribute("data-tip", t("openFolderTip"));
  $("pick-more").setAttribute("aria-label", t("pickMore"));
  for (const id of ["load-sample", "rail-sample"]) $(id).disabled = st.sampleLoading === true;
  const d = st.dataset;
  const banner = $("banner");
  // While data is on its way and nothing is open, the banner says so, and it alone. What the open data is (synthetic, or a folder's name)
  // stands in the page bar, at every scroll position (renderStatus, app/14).
  const waiting = d ? null : st.reading ? t("readingFolder", { name: st.reading.name, n: fmtInt(st.reading.files) }) : st.sampleLoading === true ? t("demoLoading") : null;
  banner.hidden = !waiting;
  banner.textContent = waiting || "";
  // A link that found nothing, or only a part, says so: the view alone would pass for what was meant.
  // So do flowers whose picture did not come: their rows stand empty while every number is there.
  const lost = !d ? null : st.pendingHash ? "linkAway" : st.linkPart === st.view ? "linkPart" : GLASS.lost() ? "flowersLost" : null;
  const quiet = (words, attrs) => el("button", { type: "button", class: "btn-quiet", ...attrs }, t(words));
  banner.classList.toggle("link", !!lost);
  if (lost) {
    banner.hidden = false;
    banner.append(el("span", { text: t(lost) }));
    if (lost === "linkAway") banner.append(quiet("openFolder", { "data-open-folder": "" }));
    banner.append(lost === "flowersLost" ? quiet("flowersAgain", { onclick: e => { e.currentTarget.disabled = true; GLASS.again(); } })
      : quiet("linkDrop", { onclick: () => { st.pendingHash = st.linkPart = null; render(); syncHash(); } }));
  }
  // How far the reading is stands under those words as a row that fills with flowers.
  if (!st.reading || d) st.growing = null;
  else { const row = el("span", { class: "reading-row" }); banner.append(row); st.growing = NURSERY.filling(row, st.reading.files); }
  renderFindBox();
  renderIntake();
  renderWarnings();
  const hasCalib = !!d && M.calibrationBatches(d).length > 0, hasProbes = !!d && M.probeBatches(d).length > 0;
  const asked = st.view;
  if (st.view === "calibration" && d && !hasCalib) st.view = "overview";
  if (st.view === "probes" && d && !hasProbes) st.view = "overview";
  if (st.view === "instruments" && d && !(st.inst && st.inst.order.length)) st.view = "overview";
  // A link to the workbench or to the new evaluation waits for data on its way (the website's sample, a folder being read).
  const coming = st.sampleLoading === true || !!st.reading;
  if (st.view === "workbench" && !workbenchAvailable() && !coming) st.view = "overview";
  if (st.view === "new" && !newAvailable() && !coming) st.view = "overview";
  if (st.view === "quota" && DEMO) st.view = "overview";
  // The desk lists evaluations; data that holds none (a folder of quota files only) opens where its data is.
  if (st.view === "desk" && d && !catalogueNow().entries.length) st.view = st.q && st.q.hasData ? "quota" : "overview";
  // A dossier the open data does not have (another folder was opened) gives way to the catalogue.
  if (st.view === "dossier" && d && !dossierEntry()) st.view = "catalogue";
  // The address follows a view that gave way, so that a copied link opens what was on screen.
  if (d && !coming && st.view !== asked) window.queueMicrotask(syncHash);
  // And its layout is the layout of the view on screen, not of the one asked for.
  if (st.view !== asked) document.documentElement.setAttribute("data-view", st.view);
  // The dossier keeps its own filters and picks apart from the other views: swap them before anything reads them.
  if (d) useScope();
  const cv = st.view === "calibration", pv = st.view === "probes";
  const vs = d ? views() : [];
  // Compare holds two comparisons: tutor setups, and calibration or probe batches, a tab each (cmpTabs, app/21). One that
  // has nothing to compare steps aside when the other has something.
  const tutorCmp = !!d && M.setups(vs.filter(isEval)).filter(g => g.views.some(v => v.state === "scored")).length >= 2;
  const calibCmp = !!d && M.calibrationBatches(d).length >= 2;
  st.cmpBoth = tutorCmp && calibCmp; st.cmpAny = tutorCmp || calibCmp;
  const cmpCalib = calibCmp && (!tutorCmp || st.cmpTab === "calib");
  const show = { board: st.view === "overview", turns: st.view === "overview", tutor: st.view === "runs", cards: st.view === "overview", value: st.view === "overview", trends: st.view === "overview",
    compare: st.view === "compare" && !cmpCalib, "calib-compare": st.view === "compare" && cmpCalib, attention: st.view === "overview", runs: st.view === "runs", ops: st.view === "checks", calib: cv,
    "calib-groups": cv, "calib-rewrites": cv, "calib-dev": cv, "calib-review": cv, "calib-agree": cv, "calib-int": cv, "calib-usage": cv, probe: pv, "probe-detail": pv,
    "quota-now": st.view === "quota", "quota-where": st.view === "quota" && !!(st.q && st.q.hasData), "quota-check": st.view === "quota" && !!(st.q && st.q.hasData), instruments: st.view === "instruments",
    workbench: st.view === "workbench", new: st.view === "new", start: !d && st.view !== "workbench" && st.view !== "new" && st.sampleLoading !== true && !st.reading,
    catalogue: st.view === "catalogue", desk: st.view === "desk", dossier: false, "dossier-foot": false };
  // A dossier's chapter shows its own plates and some of the views' plates, read for its batch alone.
  if (st.view === "dossier") Object.assign(show, dossierShow());
  // A folder of other results only: the pages that read conversations say so, in place of their empty plates.
  show.elsewhere = nothingHere();
  if (show.elsewhere) for (const k of ["board", "turns", "tutor", "cards", "value", "trends", "compare", "calib-compare", "attention", "runs", "ops"]) show[k] = false;
  // With nothing loaded, only the workbench, the new evaluation or the ways in can show.
  if (!d) for (const k of Object.keys(show)) if (k !== "workbench" && k !== "start" && k !== "new") show[k] = false;
  // The overview is kept as it was drawn while the reader looks at another view: back on it with nothing changed, it is there
  // at once. A dossier draws on the same plates, so opening one gives them up.
  const sig = d && st.view === "overview" ? overviewSig() : null, same = sig !== null && KEPT.of === d && KEPT.sig === sig;
  for (const id of Object.keys(show)) {
    const box = $(id === "new" ? "new-eval" : id), held = OVERVIEW_PLATES.includes(id) && KEPT.of === d && d && st.view !== "dossier";
    if (held && (same || !show[id])) { box.hidden = !show[id] || KEPT.silent.includes(id); continue; }
    clear(box); box.hidden = !show[id];
  }
  if (st.view === "dossier" || !d) KEPT.of = null;
  $("way-on").hidden = true;
  renderRail(vs, show);
  renderContext(show);
  if (show.workbench && workbenchAvailable()) renderWorkbench();
  if (show.new) renderNew();
  if (show.start) renderStart();
  if (!d) return;
  if (show.dossier) renderDossier(vs);
  if (show.catalogue) renderCatalogue();
  if (show.desk) renderDesk();
  if (show.board || show.turns || show.cards || show.value || show.trends || show.attention) {
    // Plates I and II compare each tutor's newest version in view; Plate III shows how the versions moved. In a dossier
    // the versions are the batch's own, so a newer version run in another batch never hides this batch's runs.
    const ev = vs.filter(isEval);
    const versions = M.tutorVersions((st.view === "dossier" ? vs.map(v => v.record) : d.runs).filter(r => !M.isCalibrationKind(r.batchKind)));
    const latest = M.latestVersions(ev, versions);
    const now = ev.filter(v => { const l = latest.get(v.record.tutor.label); return !l || M.versionKey(v.record) === l.key; });
    const rows = tutorRows(now), keys = letterTutors(rows);
    if (same) markSeen();
    else if (st.view === "overview") KEPT.of = null;
    if (show.board && !same) renderBoard(now, rows, !ev.length && vs.some(v => v.state === "calibration") ? t("onlyCalibration") : t("noData"), keys, latest, now.length < ev.length);
    if (show.turns && !same) renderTurns(now, rows, keys);
    if (show.cards && !same) renderSpread(now, rows, keys, latest);
    if (show.value && !same) renderValue(now, rows, keys, latest);
    if (show.trends && !same) renderTrend(ev, versions, keys, st.view === "dossier" ? vs.map(v => v.record) : d.runs);
    if (show.attention && !same) renderAttention(ev);
    if (sig !== null && !same) Object.assign(KEPT, { of: d, sig, silent: OVERVIEW_PLATES.filter(id => $(id).hidden) });
  }
  if (show.compare) renderCompare();
  if (show["calib-compare"]) renderCalibCompare();
  if (show.runs) renderRuns(vs);
  if (show.ops) renderOps(vs);
  if (show.calib || ["calib-groups", "calib-rewrites", "calib-dev", "calib-review", "calib-agree", "calib-int", "calib-usage"].some(k => show[k])) renderCalibration();
  if (show.probe || show["probe-detail"]) renderProbes();
  if (show["quota-now"]) renderQuota();
  if (show.instruments) renderInstruments();
  if (show.elsewhere) renderElsewhere();
  placeWaiting();
  if (show.dossier) dossierNumbers();
  renderWayOn();
  if (!same) relayout();
  syncHash();
}

// At the foot of a view, where one goes from there: the next view that is there, in the order a result is read. The desk ends
// with its own list, a dossier with its own chapters.
const WAY_ON = { new: "workbench", workbench: "checks", catalogue: "overview", overview: "compare", compare: "runs", runs: "calibration", calibration: "probes", probes: "instruments", instruments: "catalogue", checks: "quota", quota: "overview" };
function renderWayOn() {
  const foot = clear($("way-on")), there = viewsThere();
  let to = WAY_ON[st.view];
  // Nobody is sent on to a comparison that has only one side, to the quota of a folder that holds none, nor to a page with nothing on it.
  const bare = v => nothingHere(v) || (v === "compare" && !st.cmpAny) || (v === "quota" && !(st.q && st.q.hasData));
  for (let i = 0; to && (!there.includes(to) || bare(to)) && i < 12; i++) to = WAY_ON[to];
  foot.hidden = !to || to === st.view || nothingHere();
  if (foot.hidden) return;
  // On the overview two plates may have nothing to say: they stay away, and one line here says so.
  const none = st.view !== "overview" || !$("board").querySelector(".tutor") ? "" : ($("trends").hidden ? "One" : "") + ($("attention").hidden ? "None" : "");
  const who = st.dataset ? [...new Set(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind)).map(r => r.tutor.label))] : [], lone = who.length === 1 ? tutorName(who[0]) : null;
  if (none) foot.append(el("span", { class: "rest-note", text: t({ One: "restOne", None: "restNone", OneNone: "restBoth" }[none] + (lone && none !== "None" ? "Lone" : ""), { a: lone }) }));
  foot.append(st.view === "new" ? t("wayOn_new") : st.view === "compare" && !st.cmpAny ? "" : t("wayOnFrom", { v: viewWord(st.view) }), el("button", { type: "button", class: "link-btn", onclick: () => MOTION.turn(() => setView(to)) }, t("wayOnTo", { v: viewWord(to) })));
}

// What an opened folder holds, each evaluation system counted in its own unit and never added to another; a system
// with nothing in the folder is left out, so a folder of other evaluations does not read as empty.
function folderLine(d, vars) {
  const w = st.wb, q = st.quota;
  const parts = [
    d.runs.length || d.batches.length ? t("srcRuns", { n: d.runs.length }) : null, d.runs.length || d.batches.length ? t("srcBatches", { n: d.batches.length }) : null,
    d.runs.length && vars.f > 1 ? t("srcFolders", { f: vars.f }) : null,
    st.inst && st.inst.order.length ? t("srcInst", { n: st.inst.order.length }) : null,
    w && w.plans.filter(p => p.source !== "helper").length ? t("srcPlans", { n: w.plans.filter(p => p.source !== "helper").length }) : null,
    w && w.streams.length ? t("srcStreams", { n: w.streams.length }) : null,
    q && q.files ? t("srcQuota", { n: q.files }) : null].filter(Boolean);
  return t("srcFolder", { name: vars.name }) + (parts.length ? parts.join(" · ") : t("srcNothing"));
}
function renderWarnings() {
  const box = clear($("warnings"));
  const w = st.dataset ? st.dataset.warnings : [];
  box.hidden = !w.length;
  if (!w.length) return;
  const counts = new Map();
  for (const x of w) counts.set(x.code, [...(counts.get(x.code) || []), x.detail]);
  box.append(el("strong", { text: t("warnings") }),
    el("ul", null, [...counts.entries()].map(([c, details]) => el("li", null, el("span", { text: code(c) }), " · ", el("span", { class: "muted small mono" }, details.slice(0, 4).join(", ") + (details.length > 4 ? " … +" + (details.length - 4) : ""))))));
}

// options: [value, words] each, or [value, words, group] where the list is read in groups.
function select(id, label, value, options, onchange) {
  const one = ([v, text]) => { const o = el("option", { value: v, text }); if (v === value) o.selected = true; return o; };
  return el("label", { for: id }, label, el("select", { id, onchange: e => onchange(e.target.value) },
    options.some(o => o[2]) ? [...M.groupBy(options, o => o[2]).entries()].map(([name, list]) => el("optgroup", { label: name }, list.map(one))) : options.map(one)));
}
const langName = l => (l === "zh-CN" ? "中文" : l === "en" ? "English" : l);
// What the view reads, a word each: pressed, a word opens its choices. A word with nothing to choose from is left out.
function filterSummary() {
  const d = st.dataset;
  const word = (key, label, options) => {
    if (options.length < 2) return null;
    const box = select("f-" + key, label, st.f[key] ?? "", options, v => {
      st.f[key] = v;
      render();
      // The words are drawn anew: the one just used keeps the keyboard.
      const again = $("f-" + key);
      if (again) again.focus({ preventScroll: true });
    });
    box.className = "fw fw-" + key; box.firstChild.replaceWith(el("span", { class: "fw-k", text: label }));
    if (st.f[key] !== "all" && !(key === "version" && st.f.version === d.judgeVersions[0]) && st.f[key] !== "latest") box.classList.add("on");
    return box;
  };
  return el("div", { class: "fsum" },
    word("version", t("fwVersion"), d.judgeVersions.map(v => [v, v])),
    word("batch", t("fBatch"), [["all", t("all")], ...d.batches.map(b => [b.batchId, b.batchId + (M.isCalibrationKind(b.kind) ? " · " + t("cls_" + clsOf(b)) : "")])]),
    word("lang", t("fLang"), [["all", t("allLangs")], ["zh-CN", langName("zh-CN")], ["en", langName("en")]]),
    word("cards", t("fwCards"), [["latest", t("fwLatest")], ["all", t("allVersions")]]),
    el("button", { type: "button", class: "btn-quiet fsum-copy", "data-tip": t("copyLinkTip"), onclick: e => copyLink(e.currentTarget) }, t("copyLink")));
}

// One mark per conversation. Shape and colour both carry the state.
const kindOf = v => (v.state === "scored" ? v.verdict : v.state === "error" || v.state === "student_invalid" ? "unscorable" : v.state);
const attemptReason = r => { const a = (r.attempts || []).at(-1); return a && a.reason ? code(a.reason.split(",")[0]) : code(r.end.reason); };
const kindLabel = v => (v.state === "scored" ? t(v.verdict) : t(v.state));
function pip(kind) {
  const s = svg("svg", { class: "pip " + kind, viewBox: "0 0 12 12", "aria-hidden": "true", focusable: "false" });
  if (kind === "good") s.append(svg("circle", { cx: 6, cy: 6, r: 5 }));
  else if (kind === "flawed") { s.append(svg("circle", { class: "ring", cx: 6, cy: 6, r: 4.6 })); s.append(svg("path", { d: "M6 1.4 A4.6 4.6 0 0 0 6 10.6 Z" })); }
  else if (kind === "fail") s.append(svg("path", { d: "M2.4 2.4 L9.6 9.6 M9.6 2.4 L2.4 9.6" }));
  else if (kind === "needs_review") s.append(svg("circle", { cx: 6, cy: 6, r: 4.4 }));
  else s.append(svg("path", { d: "M2.5 6 H9.5" }));
  return s;
}
const mark = v => el("span", { class: "state" }, pip(kindOf(v)), kindLabel(v));
const langShort = l => (l === "zh-CN" ? t("langZh") : l === "en" ? t("langEn") : l);
// A judge by its place in the panel ("j2" is the second judge, "alt1" the stand-in); one with a name of its own keeps it.
// Where a judge is shown, the id is a hover away (judgeEl).
const NTH = { zh: [..."一二三四五六七八九十"], en: ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"] };
function judgeName(id) {
  const m = /^(j|judge|alt|alternate)-?(\d{1,2})?$/iu.exec(String(id)), n = m ? Number(m[2] || 1) : 0, nth = n && NTH[st.lang][n - 1];
  if (!nth) return String(id);
  return /^a/iu.test(m[1]) ? (n === 1 ? t("judgeAlt") : t("judgeAltNth", { n: nth })) : t("judgeNth", { n: nth });
}
const judgeShort = id => judgeName(id).replace(t("judgeWord"), "");
const judgeEl = (id, cls) => el("span", { class: "judge-name" + (cls ? " " + cls : ""), "data-tip": judgeName(id) === String(id) ? null : id, text: judgeName(id) });
// Who a run is: a probe run by its probe (its tutor is a replayed tape with no label), any other by its tutor.
const colon = () => (st.lang === "zh" ? "：" : ": ");
const whoOf = r => (r.probe ? r.probe.probeId : tutorName(r.tutor.label || r.tutor.id));
// What a batch is for: diagnostic, formal calibration or tutor evaluation, from the batch and its report.
const clsOf = b => M.batchClass(b, st.dataset ? st.dataset.reports.get(b.batchId) : null);
function whyText(v) {
  if (v.state === "scored") return listText(v.reasons.map(code));
  if (v.state === "needs_review") return [...v.pending.map(code), v.withheldVerdict ? t("withheld", { v: t(v.withheldVerdict) }) : null].filter(Boolean).join(st.lang === "zh" ? "；" : "; ");
  if (v.state === "other_version") return v.judgeVersion ? cardName(v.judgeVersion) : "";
  if (v.state === "superseded") { const c = M.restartCause(v.record); return t("supersededShort" + (c ? "_" + c.kind : "")); }
  if (v.state === "calibration") return listText([v.record.status !== "unscored" ? attemptReason(v.record) : null, spotText(v)].filter(Boolean));
  return attemptReason(v.record);
}
function setView(view) {
  // The rail stays in reach beside an open conversation: going to another view closes it.
  if (!$("drawer").hidden) closeDrawer("quiet");
  noteView(view);
  st.view = view;
  render();
}

// ---------- the address ----------
// The address follows what is on screen: the view, its filters and picks, and the open conversation. Copied, it opens
// the same view once the same runs folder is loaded. Only what differs from a fresh load is written.
const DROPS = { down: 0, "10": 10, "20": 20 };
function hashState() {
  const d = st.dataset, f = st.f, p = {};
  if (st.view === "catalogue") { catHash(p); return p; }
  if (st.view === "new") return neHash(p);
  if (st.view === "dossier") {
    dossierHash(p);
    if (openRunId) Object.assign(p, { run: openRunId, attempt: st.drawerAttempt, msg: drawerMsg });
    return p;
  }
  if (f.batch !== "all") p.batch = f.batch;
  if (f.version && f.version !== d.judgeVersions[0]) p.judges = f.version;
  if (f.lang !== "all") p.lang = f.lang;
  if (f.cards !== "latest") p.cards = f.cards;
  if (f.tutor !== "all") p.tutor = f.tutor;
  if (f.card !== "all") p.card = f.card;
  if (st.view === "runs") runParamsOut(p);
  if (st.view === "overview" && st.valueAxis === "time") p.axis = "time";
  if (st.view === "overview" && st.boardBy === "card") p.by = "card";
  if (st.view === "overview" && st.boardSort !== "rate") p.order = st.boardSort;
  if (st.view === "compare") {
    if (st.cmpA && st.cmpB) Object.assign(p, { a: M.shortKey(st.cmpA), b: M.shortKey(st.cmpB), cell: st.cmpCell,
      ra: st.cmpCell && st.cmpRun ? st.cmpRun.a : null, rb: st.cmpCell && st.cmpRun ? st.cmpRun.b : null });
    if (st.cmpDrop !== "all") p.drop = st.cmpDrop;
    if (st.ccA && st.ccB) Object.assign(p, { ca: st.ccA, cb: st.ccB, ccell: st.ccCell });
    if (st.ccDrop !== "all") p.cdrop = st.ccDrop;
    if (st.cmpBoth && st.cmpTab === "calib") p.tab = "calib";
  }
  if (st.view === "calibration" && st.calib) {
    p.calib = st.calib;
    if (st.calibSel && st.calibSel.batchId === st.calib) { const sel = { ...st.calibSel }; delete sel.batchId; p.sel = JSON.stringify(sel); }
  }
  if (st.view === "probes" && st.probe) Object.assign(p, { probe: st.probe, psel: st.probeSel });
  if (st.view === "checks" && st.callsOpen) p.calls = st.callsOpen;
  if (st.view === "instruments" && st.instSel && st.inst && st.inst.order[st.instSel]) p.file = st.inst.order[st.instSel].path;
  if (openRunId) Object.assign(p, { run: openRunId, attempt: st.drawerAttempt, msg: drawerMsg });
  return p;
}
// The conversation list's tabs, search and focus, written into a link and read back (the runs view and a dossier's
// evidence chapter share them).
function runParamsOut(p) {
  const rf = st.runFilter;
  if (rf.state !== "all") p.state = rf.state;
  if (st.wall) p.wall = true;
  if (rf.q) p.q = rf.q;
  Object.assign(p, { disagree: rf.disagree, spot: rf.spot, transport: rf.transport });
  if (rf.focus) Object.assign(p, { ftutor: rf.focus.tutor, fcard: rf.focus.card, fversion: rf.focus.version, fcardv: rf.focus.card ? rf.focus.cardVersion : null });
}
function runParams(p) {
  const rf = st.runFilter;
  let complete = true;
  if (p.state != null) { if (["scored", "needs_review", "unscorable", "other_version", "superseded", "calibration"].includes(p.state)) rf.state = p.state; else complete = false; }
  st.wall = p.wall === "1"; rf.disagree = p.disagree === "1"; rf.spot = p.spot === "1"; rf.transport = p.transport === "1"; rf.q = p.q || "";
  if (p.ftutor || p.fcard || p.fversion) rf.focus = { tutor: p.ftutor || null, card: p.fcard || null, version: p.fversion || null, cardVersion: (p.fcard && p.fcardv) || null };
  return complete;
}
// A step for the browser's Back: another view, another dossier or chapter, or a conversation opened over one. Filters and
// picks, and the conversations walked through while one is open, change the address of the step they are made on.
const STEP = { at: null, moving: false, leaving: 0 };
const OVER = ["run", "attempt", "msg"];
const placeOf = () => st.view + (st.view === "dossier" && st.dossier ? "|" + st.dossier.id + "|" + st.dossier.ch : "");
function syncHash() {
  // A link still waiting for its runs folder stays in the address until that folder is loaded; one being gone to is read first.
  if (!st.dataset || st.pendingHash || STEP.moving || STEP.leaving) return;
  const h = "#" + M.encodeViewState(st.view, hashState()), was = STEP.at, at = { place: placeOf(), run: !!openRunId };
  STEP.at = at;
  if (h === location.hash) return;
  const same = !was || was.place === at.place, kept = history.state || {};
  try {
    // A conversation put away again goes back to the step it was opened from, so Back never leads through one already read.
    if (same && was && was.run && !at.run && kept.over) {
      STEP.leaving = setTimeout(() => { STEP.leaving = 0; syncHash(); }, 600);
      history.back();
    } else if (was && (!same || was.run !== at.run)) history.pushState({ over: same && at.run, limit: st.limit }, "", h);
    else history.replaceState({ over: !!kept.over, limit: st.limit }, "", h);
  } catch { /* the address is a convenience only */ }
}
// The browser went a step back or on, or a link was put in the address bar: show what it names. Where only the conversation
// over the view differs, the view under it stays as it is.
function readAddress() {
  const own = STEP.leaving;
  clearTimeout(STEP.leaving); STEP.leaving = 0;
  // The page went back itself, for a conversation it put away: what the reader pressed meanwhile stands, and the address follows.
  if (own) { STEP.at = { place: STEP.at.place, run: false }; syncHash(); return; }
  st.pendingHash = null;
  const bare = ({ view, params }) => JSON.stringify([view, Object.entries(params).filter(([k]) => !OVER.includes(k)).sort()]);
  const to = M.decodeViewState(location.hash), now = M.decodeViewState("#" + M.encodeViewState(st.view, hashState()));
  const settle = open => {
    if (open) openRun(open.runId, false, open.focus);
    else if (!$("drawer").hidden) closeDrawer();
    STEP.moving = false; STEP.at = { place: placeOf(), run: !!openRunId };
    syncHash();
  };
  const read = () => { const res = applyHash(location.hash), away = !res.complete, sample = st.source.kind === "sample"; if (away && sample) st.pendingHash = location.hash; st.linkPart = away && !sample ? st.view : null; return res; };
  if (bare(to) === bare(now)) { settle(to.params.run ? read().open : null); return; }
  STEP.moving = true;
  MOTION.turn(() => {
    try {
      // A link names the whole state: the filters kept for each dossier and for the other views start again from it.
      scopeReset();
      resetNav();
      const res = read(), kept = history.state;
      if (kept && kept.limit > st.limit) st.limit = kept.limit;
      render();
      settle(res.open);
    } finally { STEP.moving = false; }
  });
}
// Puts a link's view on screen, as far as the loaded dataset has what it names. complete is false when it names a
// batch, run, setup or filter value this dataset does not have; open is the conversation to open, if any.
function applyHash(hash) {
  const d = st.dataset, { view, params: p } = M.decodeViewState(hash);
  let complete = true;
  const pick = (value, ok, set) => { if (value == null) return; if (ok) set(); else complete = false; };
  if (VIEWS.includes(view)) st.view = view;
  let open = null;
  const int = x => (x != null && /^\d+$/u.test(x) ? Number(x) : null);
  if (view === "catalogue") return { complete: catApplyHash(p), open: null };
  if (view === "new") return { complete: neApplyHash(p), open: null };
  if (view === "dossier") {
    complete = dossierApplyHash(p);
    // The conversation a link opens over a dossier is one of that dossier's.
    const e = dossierEntry();
    pick(p.run, !!e && d.runs.some(r => r.runId === p.run && r.batchId === e.batchId), () => { open = { runId: p.run, focus: { attempt: int(p.attempt), n: int(p.msg) } }; });
    return { complete, open };
  }
  const f = st.f;
  pick(p.batch, d.batches.some(b => b.batchId === p.batch), () => { f.batch = p.batch; });
  pick(p.judges, d.judgeVersions.includes(p.judges), () => { f.version = p.judges; });
  pick(p.lang, p.lang === "zh-CN" || p.lang === "en", () => { f.lang = p.lang; });
  pick(p.cards, p.cards === "all", () => { f.cards = "all"; });
  pick(p.tutor, d.runs.some(r => r.tutor.label === p.tutor), () => { f.tutor = p.tutor; });
  pick(p.card, d.runs.some(r => r.card.id === p.card), () => { f.card = p.card; });
  complete = runParams(p) && complete;
  if (p.axis === "time") st.valueAxis = "time";
  if (view === "overview" && p.by === "card") st.boardBy = "card";
  if (view === "overview" && SORTS.includes(p.order)) st.boardSort = p.order;
  if (view === "instruments" && st.inst) pick(p.file, st.inst.order.some(x => x.path === p.file), () => { st.instSel = st.inst.order.findIndex(x => x.path === p.file); st.instOpen = true; });
  if (p.a || p.b) {
    const list = cmpSideList();
    const find = h => { const g = list.find(x => M.shortKey(x.key) === h); return g ? g.key : null; };
    const ka = find(p.a), kb = find(p.b);
    pick(p.a, !!ka, () => { st.cmpA = ka; });
    pick(p.b, !!kb, () => { st.cmpB = kb; });
  }
  if (p.cell) st.cmpCell = p.cell;
  if (p.cell && (p.ra || p.rb)) st.cmpRun = { a: p.ra || null, b: p.rb || null };
  if (has(DROPS, p.drop)) st.cmpDrop = p.drop;
  const calIds = M.calibrationBatches(d).map(b => b.batchId);
  pick(p.ca, calIds.includes(p.ca), () => { st.ccA = p.ca; });
  pick(p.cb, calIds.includes(p.cb), () => { st.ccB = p.cb; });
  if (p.ccell) st.ccCell = p.ccell;
  if (has(DROPS, p.cdrop)) st.ccDrop = p.cdrop;
  st.cmpTab = p.tab === "calib" || (p.ccell && !p.cell) ? "calib" : "tutor";
  pick(p.calib, calIds.includes(p.calib), () => { st.calib = p.calib; });
  if (p.sel) {
    try { const sel = JSON.parse(p.sel); if (sel && typeof sel === "object" && !Array.isArray(sel) && typeof sel.plate === "string") st.calibSel = { ...sel, batchId: st.calib }; } catch { /* not a selection */ }
  }
  pick(p.probe, M.probeBatches(d).some(b => b.batchId === p.probe), () => { st.probe = p.probe; });
  if (p.psel) st.probeSel = p.psel;
  pick(p.calls, d.batches.some(b => b.batchId === p.calls), () => { st.callsOpen = p.calls; });
  pick(p.run, d.runs.some(r => r.runId === p.run), () => { open = { runId: p.run, focus: { attempt: int(p.attempt), n: int(p.msg) } }; });
  return { complete, open };
}
// Copies the address of what is on screen. The clipboard API can be refused (a file page, an old browser), so a
// hidden text field is the fallback.
async function copyLink(btn) {
  syncHash();
  const text = location.href;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { /* use the fallback */ }
  if (!ok) {
    const ta = el("textarea", { class: "copy-buffer", readonly: true, "aria-hidden": "true" });
    ta.value = text; document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  btn.textContent = ok ? t("linkCopied") : t("linkCopyFailed");
  setTimeout(() => { btn.textContent = t("copyLink"); }, 1600);
}

// A remark a file carries, in the page's language where the page has it (the synthetic sample's own).
const remark = text => (text && (st.lang === "zh" ? SAMPLE_ZH : SAMPLE_EN)[text]) || text;

// Pointing at a cell of a table lights its line and its column, and the two names they belong to, so a cell far from its
// names still says whose it is. rows: the lines, the first of them the head; every line has as many children as the head.
function crossLight(box, rows) {
  const lit = [], off = () => { for (const n of lit.splice(0)) n.classList.remove("lit"); box.classList.remove("cross"); };
  box.classList.add("cross-box");
  const at = e => {
    const row = rows.find(r => r.contains(e.target)), cell = row && [...row.children].find(c => c.contains(e.target)), i = cell ? [...row.children].indexOf(cell) : -1;
    if (i < 1 || row === rows[0]) return off();
    off();
    const b = box.getBoundingClientRect(), r = row.getBoundingClientRect(), c = cell.getBoundingClientRect(), dx = box.scrollLeft - b.left, dy = box.scrollTop - b.top;
    for (const n of [row.children[0], rows[0].children[i], cell]) { n.classList.add("lit"); lit.push(n); }
    const last = rows[rows.length - 1].getBoundingClientRect(), head = rows[0].getBoundingClientRect();
    for (const [k, v] of Object.entries({ rx: r.left + dx, ry: r.top + dy, rw: r.width, rh: r.height, cx: c.left + dx, cy: head.top + dy, cw: c.width, ch: last.bottom - head.top })) box.style.setProperty("--" + k, v.toFixed(1) + "px");
    box.classList.add("cross");
  };
  box.addEventListener("pointerover", at);
  box.addEventListener("pointerleave", off);
  return box;
}
