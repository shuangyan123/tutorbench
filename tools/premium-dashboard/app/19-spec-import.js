// Observatory, part 19 of 20: New evaluation, the third way in (OBS-002 B5-B): a spec written elsewhere, often by an
// external AI with the founder, imported as JSON (a file, or pasted), shown as its question, models, cases, scoring
// contract and budget, checked by Core, corrected by a person in its own text, checked again, and compiled by Core
// into a premium config whose Core plan then goes through the B4 plan preview and the one confirmation (app/11, "one
// plan, one confirmation, one start").
//
// The page reads the text as JSON only to lay it out and to find a field in it; whether the spec holds is Core's to
// say (SPEC-IMPORT-INTERFACES.zh-CN.md, S1 check and S2 compile, through the helper). The page never checks, never
// changes the text by itself, never compiles, never starts a run, and nothing here (a pass included) is research
// evidence eligibility. Any change of the text, typed, pasted, a file read or cleared (going back to the same text
// included), makes the check, the warnings read, the compile and every confirmation stand for an earlier text.
//
// Until Codex's contract exists the helper has no spec interface: the page says so and stops at the preview. The
// prototype harness (spec-mock/serve.mjs) answers in Core's place from Node, and every such answer is marked mock: the
// page stamps it on each surface, and a plan made from a mock compile is shown but never confirmed or started.
// index.html loads app/00 to app/20 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DEMO, T, TextDecoder, clear, el, getComputedStyle, neConfirmPlate, neModes, neTouch, pip, render, st, svg, t, wbApi, wbBusy, wbConfirmed, wbErrorWord,
  wbFollow, wbGate, wbGateWord, wbHead, wbHoldRedraws, wbMoneyPlate, wbPlanPlate, wbProgressPlate, wbRequestPlan, wbSha, wbState, wbTakePlan, wbUsd */
/* exported renderSpec, renderSpecLive, spDropFile, spGate, spOwnsDrop, spRefresh */

// The largest spec the page reads: a spec describes a study's design, so it is small (the helper takes 1 MiB bodies).
const SP_MAX = 256 * 1024;
function spState() {
  if (!st.sp) {
    st.sp = { text: "", gen: 0, name: null, edited: false, view: "source", check: null, compile: null, plan: null, ack: null, late: null, error: null, fileError: null,
      unavailable: false, hit: null, timer: null };
  }
  return st.sp;
}

// ---------- the text: JSON read for layout, and the places of its fields ----------
// One pass over the text, as JSON: the value (or where it stops being JSON, as an offset), and for every JSON Pointer
// (RFC 6901) the offsets of its key and value. This lays the text out and finds a field Core named; it is not a check.
function spScan(text) {
  const at = new Map();
  let i = 0;
  const ws = () => { while (i < text.length && (text[i] === " " || text[i] === "\t" || text[i] === "\n" || text[i] === "\r")) i++; };
  const stop = () => { throw new RangeError(String(i)); };
  const str = () => {
    const s = i;
    i++;
    while (i < text.length && text[i] !== '"') { if (text[i] === "\\") i++; else if (text[i] < " ") stop(); i++; }
    if (text[i] !== '"') stop();
    i++;
    try { return JSON.parse(text.slice(s, i)); } catch { i = s; return stop(); }
  };
  const esc = k => String(k).replace(/~/gu, "~0").replace(/\//gu, "~1");
  const val = (p, keyAt) => {
    ws();
    const s = i, ch = text[i];
    let v;
    if (ch === "{") {
      i++; ws(); v = {};
      if (text[i] === "}") i++;
      else for (;;) {
        ws(); if (text[i] !== '"') stop();
        const ks = i, k = str();
        ws(); if (text[i] !== ":") stop();
        i++;
        v[k] = val(p + "/" + esc(k), ks);
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "}") { i++; break; }
        stop();
      }
    } else if (ch === "[") {
      i++; ws(); v = [];
      if (text[i] === "]") i++;
      else for (let n = 0; ; n++) {
        v.push(val(p + "/" + n, null));
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "]") { i++; break; }
        stop();
      }
    } else if (ch === '"') v = str();
    else if (text.startsWith("true", i)) { i += 4; v = true; }
    else if (text.startsWith("false", i)) { i += 5; v = false; }
    else if (text.startsWith("null", i)) { i += 4; v = null; }
    else {
      const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u.exec(text.slice(i, i + 400));
      if (!m) stop();
      i += m[0].length; v = Number(m[0]);
    }
    at.set(p, { ks: keyAt == null ? s : keyAt, vs: s, ve: i });
    return v;
  };
  try {
    const value = val("", null);
    ws();
    if (i < text.length) stop();
    return { ok: true, value, at };
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return { ok: false, offset: Number(e.message), at };
  }
}
// Line and column (1-based) of an offset.
function spLineCol(text, offset) {
  const before = text.slice(0, offset).split("\n");
  return { line: before.length, column: before[before.length - 1].length + 1 };
}
// The text's scan, worked out once per text.
function spRead() {
  const sp = spState();
  if (!sp.scan || sp.scan.text !== sp.text) sp.scan = { text: sp.text, ...(sp.text.trim() ? spScan(sp.text) : { ok: false, empty: true, at: new Map() }) };
  return sp.scan;
}
// Where a pointer Core named sits in the text now: the nearest field the text has, walking up the pointer.
function spPlace(path) {
  const sc = spRead();
  let p = path == null ? "" : String(path);
  for (;;) {
    const x = sc.at.get(p);
    if (x) return { ...x, path: p };
    if (!p) return null;
    p = p.slice(0, p.lastIndexOf("/"));
  }
}

// ---------- changes of the text ----------
// Every change, whatever it is, is a change: the check, the warnings read, the compile and the plan made from them
// stand for an earlier text, and every confirmation is withdrawn (wbTouch, through neTouch).
function spSetText(text, how, name) {
  const sp = spState();
  sp.text = text;
  sp.gen++;
  sp.ack = null;
  sp.late = null;
  sp.error = null;
  sp.fileError = null;
  // A file's name stays with its text once changed by hand, said as changed; clearing forgets it.
  if (how === "file") { sp.name = name; sp.edited = false; }
  else if (how === "clear") { sp.name = null; sp.edited = false; }
  else if (sp.name) sp.edited = true;
  neTouch();
}
function spTyped(e) {
  const sp = spState();
  spSetText(e.target.value, "typed");
  spGutter();
  // The title, the aside and the plates follow at once; the preview, which is longer, once typing pauses.
  spTitleNow();
  spMeta();
  spAside();
  renderSpecLive();
  clearTimeout(sp.timer);
  sp.timer = setTimeout(spPreview, 160);
}
async function spReadFile(file) {
  const sp = spState();
  if (!file) return;
  if (file.size > SP_MAX) { sp.fileError = t("spFileTooLarge", { n: Math.round(file.size / 1024), m: SP_MAX / 1024 }); spRedraw(); return; }
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()); } catch { sp.fileError = t("spFileNotText", { f: file.name }); spRedraw(); return; }
  spSetText(text, "file", file.name);
  sp.view = spRead().ok ? "preview" : "source";
  spRedraw();
}
// A file dropped on the page while this way in is open is read as a spec, not as a runs folder (app/20).
const spOwnsDrop = () => st.view === "new" && !!st.ne && st.ne.mode === "import";
function spDropFile(files) {
  if (files.length !== 1) { spState().fileError = t("spDropOne"); spRedraw(); return; }
  spReadFile(files[0]);
}

// ---------- Core's answers ----------
// The check of the text now, or null; a check of an earlier text is stale (kept to show what it said, never used).
const spCheckNow = () => { const sp = spState(); return sp.check && sp.check.gen === sp.gen ? sp.check : null; };
const spCompileNow = () => { const sp = spState(); return sp.compile && sp.compile.gen === sp.gen ? sp.compile : null; };
const spCount = (ans, sev) => (ans && Array.isArray(ans.findings) ? ans.findings.filter(f => f.severity === sev).length : 0);
// Why the check of the text now cannot be compiled, or null when it can: no check, a block, Core not the checker (a
// mock is shown and may be tried, as such), another text than the page sent, warnings not read.
function spCompileHold() {
  const sp = spState(), c = spCheckNow();
  if (!c) return sp.check ? "stale" : "unchecked";
  if (c.ans.status === "block" || spCount(c.ans, "block") > 0) return "blocked";
  if (c.ans.compilable === false) return "not_compilable";
  if (c.ans.coreVerified !== true && c.ans.mock !== true) return "not_core";
  if (!c.pageSha || c.ans.specSha256 !== c.pageSha) return "other_text";
  if (spCount(c.ans, "warn") > 0 && !(sp.ack && sp.ack.checkId === c.ans.checkId)) return "warnings";
  return null;
}
// Asks Core (through the helper) to check the text as it is at the press; an answer to an earlier text is dropped.
async function spAskCheck() {
  const sp = spState(), text = sp.text, gen = sp.gen;
  sp.error = null; sp.late = null;
  const pageSha = await wbSha(text);
  if (sp.gen !== gen) { sp.late = "check"; return; }
  let ans;
  try { ans = await wbApi("POST", "/api/spec/check", { text }); } catch (e) {
    if (sp.gen !== gen) { sp.late = "check"; return; }
    if (e.status === 404) sp.unavailable = true;
    else sp.error = { from: "check", code: e.code || "helper_unreachable", detail: e.detail || null };
    return;
  }
  if (sp.gen !== gen) { sp.late = "check"; return; }
  sp.unavailable = false;
  sp.check = { gen, pageSha, ans, at: Date.now() };
}
// Compile, then plan: Core writes the config the spec compiles to (S2) and names the plan options; the page asks Core
// for the plan of exactly those, as the B4 entries do, and holds the plan to the compiled config's fingerprint.
async function spCompileAndPlan(opts) {
  const sp = spState(), w = wbState(), c = spCheckNow();
  if (!c || spCompileHold()) return;
  const gen = sp.gen, formGen = w.formGen;
  sp.error = null; sp.late = null;
  // The helper drops its plan the moment Core writes a config; so does this page.
  w.issued = null;
  let ans;
  try { ans = await wbApi("POST", "/api/spec/compile", { checkId: c.ans.checkId, specSha256: c.ans.specSha256 }); } catch (e) {
    if (sp.gen !== gen) { sp.late = "compile"; return; }
    if (e.status === 404 && e.code === "not_found") sp.unavailable = true;
    else sp.error = { from: "compile", code: e.code || "helper_unreachable", detail: e.detail || null };
    return;
  }
  if (sp.gen !== gen || w.formGen !== formGen) { sp.late = "compile"; return; }
  // An answer for another text or check than this one is not this spec's compile.
  if (ans.specSha256 !== c.ans.specSha256 || (ans.checkId && ans.checkId !== c.ans.checkId) || !ans.config || !ans.plan || !Array.isArray(ans.plan.options)) {
    sp.error = { from: "compile", code: "spec_compile_other", detail: null };
    return;
  }
  sp.compile = { gen, check: c, ans };
  const options = ans.plan.options.map(x => [String(x[0]), x[1] == null ? "" : String(x[1])]);
  const snap = { gen: formGen, target: ans.plan.target || "run", options: options.map(([k, v]) => [k, k === "config" ? "\u0000config" : v]), config: null, configPath: ans.config.path };
  const got = await wbRequestPlan(snap);
  if (!got) { if (sp.gen !== gen) sp.late = "compile"; return; }
  w.errorFrom = "ne";
  const n = w.plans.filter(p => p.spec).length + 1;
  const entry = wbTakePlan(got, t("spPlanFrom", { n }), {
    from: "new-import",
    expect: { configSha: ans.config.configSha256 || null, cards: Array.isArray(ans.cards) && ans.cards.length ? ans.cards : null, needCards: false },
    ne: { fp: "spec#" + gen, mode: "import", text: null, wrote: true, configPath: ans.config.path, found: false },
    spec: { gen, specSha256: c.ans.specSha256, checkId: c.ans.checkId, compileId: ans.compileId || null, mock: ans.mock === true || c.ans.mock === true,
      status: c.ans.status, warns: spCount(c.ans, "warn"), configPath: ans.config.path, configSha: ans.config.configSha256 || null, title: spTitle() },
  });
  if (!entry) return;
  if (!w.error) w.errorFrom = null;
  w.planSel = w.plans.length - 1;
  w.streamSel = null;
  sp.plan = entry;
  if (!(opts && opts.stay)) setTimeout(() => { const h = $("wb-2-title"); if (h && st.view === "new") { h.scrollIntoView({ block: "start" }); h.focus({ preventScroll: true }); } }, 0);
}
// The gate of the workbench's rule for a plan made from an imported spec (app/11, wbGate): a plan of a mock compile
// is never confirmed; a plan of an earlier text stands for that text, not this one.
function spGate(entry) {
  if (!entry || !entry.spec) return null;
  if (entry.spec.mock) return "spec_mock";
  if (entry.spec.gen !== spState().gen) return "spec_changed";
  return null;
}
// The plan this view shows: the one made from the last compile, current while the text and form are the same.
function spPlanFor() {
  const sp = spState(), w = wbState(), e = sp.plan;
  if (!e || !w.plans.includes(e)) return null;
  return { entry: e, current: e.spec.gen === sp.gen && e.gen === w.formGen, how: "made" };
}
// The form as the run request names it: the compiled plan options, while the compile is the text's own.
function spFormNow() {
  const cmp = spCompileNow(), e = spState().plan;
  if (!cmp || !e || e.spec.compileId !== (cmp.ans.compileId || null)) return null;
  return { target: e.form.target, options: e.form.options };
}
// The workbench's busy rule (one helper call at a time); its redraw after the call is spRefresh's (app/18, neRefresh).
function spBusy(kind, fn) {
  const w = wbState();
  wbBusy(kind, async () => {
    try { await fn(); } catch (e) { w.errorFrom = "ne"; throw e; }
  });
}
// Everything drawn from Core's answers, again: the marks in the text and the preview, the aside, plates II to V.
function spRefresh() {
  if (!$("sp-sum")) return;
  spTitleNow();
  spMeta();
  spPreview();
  spGutter();
  spAside();
  renderSpecLive();
}

// ---------- the view ----------
// Plate I: where the spec comes from, the spec as its question, models, cases, scoring contract and budget (or its
// text), and beside it Core's check. Plates II to V are the B4 plates of the plan made from the compile.
function renderSpec(box) {
  const sp = spState();
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }), neModes(), spPlateOne(sp), el("div", { id: "ne-live", class: "wb-live" }));
  wbHoldRedraws(box);
  spPreview();
  spGutter();
  spAside();
  renderSpecLive();
}
// The whole view drawn again, keeping the editor's caret and the page's place.
function spRedraw() {
  if (st.view !== "new" || !$("new-eval")) return;
  const a = document.activeElement, id = a && a.id && $("new-eval").contains(a) ? a.id : null;
  const sel = a && a.id === "sp-text" ? [a.selectionStart, a.selectionEnd, a.scrollTop] : null;
  const y = window.scrollY;
  render();
  const n = id && $(id);
  if (n) {
    n.focus({ preventScroll: true });
    if (sel) { n.setSelectionRange(sel[0], sel[1]); n.scrollTop = sel[2]; }
  }
  window.scrollTo(0, y);
}
const spTitle = () => { const sc = spRead(); return sc.ok && sc.value && typeof sc.value.title === "string" && sc.value.title.trim() ? sc.value.title.trim() : null; };
const spHeading = () => spTitle() || (spState().text.trim() ? t("spUntitled") : t("spNoSpec"));
function spTitleNow() { const h = $("ne-1-title"); if (h) h.textContent = spHeading(); }
function spPlateOne(sp) {
  const sec = el("section", { class: "sec wb-plate ne-plate sp-plate", id: "ne-1", "aria-labelledby": "ne-1-title" });
  sec.append(wbHead(1, "spKind", spHeading()));
  sec.querySelector("h2").id = "ne-1-title";
  const main = el("div", { class: "sp-main" }, spSourceBar(sp),
    el("div", { id: "sp-preview", class: "sp-preview", hidden: sp.view !== "preview" }),
    el("div", { id: "sp-source", class: "sp-source", hidden: sp.view !== "source" }, spEditor(sp)));
  sec.append(el("div", { class: "ne-setup sp-setup" }, main, el("aside", { class: "ne-sum sp-sum", id: "sp-sum", "aria-labelledby": "sp-sum-h" })));
  return sec;
}
// Where the spec comes from (a file, pasted or typed), and the switch between its preview and its text.
function spSourceBar(sp) {
  const input = el("input", { type: "file", id: "sp-file", accept: ".json,application/json", class: "sr-only", tabindex: "-1",
    onchange: e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; spReadFile(f); } });
  const pick = el("button", { type: "button", class: "btn-quiet sp-pick", onclick: () => input.click() }, t("spPickFile"));
  const tabs = el("div", { class: "sp-tabs", role: "group", "aria-label": t("spViews") }, ...["preview", "source"].map(v => el("button", {
    type: "button", class: "sp-tab", "data-view": v, "aria-pressed": sp.view === v ? "true" : "false", disabled: v === "preview" && !sp.text.trim(),
    onclick: () => spShow(v) }, t("spView_" + v))));
  const clearBtn = sp.text ? el("button", { type: "button", class: "btn-quiet sp-clear", onclick: () => { spSetText("", "clear"); sp.view = "source"; spRedraw(); } }, t("spClear")) : null;
  return el("div", { class: "sp-bar" }, el("div", { class: "sp-from" }, pick, input, el("span", { class: "sp-meta", id: "sp-meta" }, ...spMetaKids(sp)), clearBtn), tabs,
    sp.fileError ? el("p", { class: "small wb-err sp-file-err", role: "status", text: sp.fileError }) : null);
}
// The file's name (or pasted), its size, and whether it was changed by hand since it was read.
function spMetaKids(sp) {
  if (!sp.text) return [el("span", { class: "faint", text: t("spDropHint") })];
  const bytes = new TextEncoder().encode(sp.text).length.toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB");
  return [sp.name ? el("span", { class: "mono sp-name", text: sp.name }) : el("span", { class: "sp-name", text: t("spPasted") }),
    el("span", { class: "faint", text: t("spBytes", { n: bytes }) + (sp.name && sp.edited ? " · " + t("spEdited") : "") })];
}
function spMeta() { const m = $("sp-meta"); if (m) clear(m).append(...spMetaKids(spState())); }
function spShow(v) {
  const sp = spState();
  if (sp.view === v) return;
  sp.view = v;
  for (const b of document.querySelectorAll(".sp-tab")) b.setAttribute("aria-pressed", b.dataset.view === v ? "true" : "false");
  $("sp-preview").hidden = v !== "preview";
  $("sp-source").hidden = v !== "source";
  if (v === "preview") spPreview();
}
// The text, with line numbers and the lines Core named: the one place the spec is changed, by the person.
function spEditor(sp) {
  const ta = el("textarea", { id: "sp-text", class: "sp-text mono", spellcheck: "false", autocomplete: "off", autocapitalize: "off", wrap: "off", rows: "24",
    "aria-label": t("spTextLabel"), placeholder: t("spTextHint"), oninput: spTyped,
    onscroll: e => { const g = $("sp-gutter"); if (g) g.scrollTop = e.target.scrollTop; },
    onkeydown: e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); const b = $("sp-check"); if (b && !b.disabled) b.click(); } } });
  ta.value = sp.text;
  return el("div", { class: "sp-editor" }, el("pre", { id: "sp-gutter", class: "sp-gutter mono", "aria-hidden": "true" }), ta);
}
// Line numbers, and a mark on each line where Core put a finding (hollow when that check is of an earlier text).
function spGutter() {
  const g = $("sp-gutter"), sp = spState();
  if (!g) return;
  const lines = sp.text.split("\n").length;
  const marks = new Map();
  const c = sp.check;
  if (c && sp.text.trim()) {
    for (const f of c.ans.findings || []) {
      if (f.severity === "pass") continue;
      const line = f.line || (spPlace(f.path) ? spLineCol(sp.text, spPlace(f.path).ks).line : null);
      if (line && (!marks.has(line) || f.severity === "block")) marks.set(line, f.severity);
    }
  }
  const stale = !spCheckNow();
  clear(g);
  for (let i = 1; i <= Math.max(lines, 1); i++) {
    const s = marks.get(i);
    g.append(el("span", { class: "sp-ln" + (s ? " sp-ln-" + s + (stale ? " stale" : "") : "") }, String(i)), "\n");
  }
  const ta = $("sp-text");
  if (ta) g.scrollTop = ta.scrollTop;
}

// ---------- the preview ----------
// The spec laid out as the B4 setup is: what it asks, which models, which cases, under which scoring contract and
// budget, and how it would run. Each line carries the field it shows (data-path), so a finding of Core's lands on
// it. Fields the page does not lay out are listed as they are written, under "Other fields". Nothing here is checked.
const SP_SECTIONS = ["question", "models", "cases", "scoring", "budget", "execution"];
const spModel = m => (m && typeof m === "object" ? [m.id || "?", [m.label, (m.provider || "?") + "/" + (m.model || "?") + " @" + (m.version == null ? "—" : m.version)].filter(Boolean).join(" · ")] : [String(m), ""]);
const spJson = v => (typeof v === "string" ? v : JSON.stringify(v));
function spRows(s) {
  const o = (x, k) => (x && typeof x === "object" && !Array.isArray(x) ? x[k] : undefined);
  const list = v => (Array.isArray(v) ? v : []);
  const m = o(s, "models"), c = o(s, "cases"), sc = o(s, "scoring"), b = o(s, "budget"), x = o(s, "execution");
  const price = p => (p && typeof p === "object" ? [p.version || "—", t("spPriceRates", { i: p.inputUsdPerMillion ?? "—", o: p.outputUsdPerMillion ?? "—" })].join(" · ") : spJson(p));
  const T = list(o(m, "tutors")).length, C = Array.isArray(o(c, "ids")) ? o(c, "ids").length : null, L = list(o(c, "languages")).length, R = o(c, "repeats");
  const usd = v => (typeof v === "number" ? wbUsd(v) : v === undefined ? undefined : spJson(v));
  return {
    question: [["title", "/title", o(s, "title")], ["question", "/question", o(s, "question")],
      ["claims", "/claims", Array.isArray(o(s, "claims")) ? o(s, "claims").map((v, i) => ["/claims/" + i, spJson(v)]) : o(s, "claims")],
      ["drafter", "/drafter", o(s, "drafter") && typeof o(s, "drafter") === "object" ? [o(o(s, "drafter"), "kind"), o(o(s, "drafter"), "name")].filter(Boolean).join(" · ") : o(s, "drafter")]],
    models: [["tutors", "/models/tutors", Array.isArray(o(m, "tutors")) ? o(m, "tutors").map((v, i) => ["/models/tutors/" + i, ...spModel(v)]) : o(m, "tutors")],
      ["student", "/models/student", o(m, "student") === undefined ? undefined : [["/models/student", ...spModel(o(m, "student"))]]],
      ["judges", "/models/judges", Array.isArray(o(m, "judges")) ? o(m, "judges").map((v, i) => ["/models/judges/" + i, ...spModel(v)]) : o(m, "judges")],
      ["alternates", "/models/alternates", Array.isArray(o(m, "alternates")) ? o(m, "alternates").map((v, i) => ["/models/alternates/" + i, ...spModel(v)]) : o(m, "alternates")]],
    cases: [["folder", "/cases/folder", o(c, "folder")],
      ["ids", "/cases/ids", Array.isArray(o(c, "ids")) ? o(c, "ids").map((v, i) => ["/cases/ids/" + i, spJson(v)]) : o(c, "ids") === undefined && c ? t("spAllCards") : o(c, "ids")],
      ["languages", "/cases/languages", Array.isArray(o(c, "languages")) ? o(c, "languages").map((v, i) => ["/cases/languages/" + i, v === "en" ? "English" : v === "zh-CN" ? "中文" : spJson(v)]) : o(c, "languages")],
      ["repeats", "/cases/repeats", o(c, "repeats") === undefined ? undefined : spJson(o(c, "repeats"))],
      ["size", null, c ? (C != null && Number.isSafeInteger(R) ? t("spSize", { t: T, c: C, l: L, r: R, n: T * C * L * R }) : t("spSizeOpen", { t: T, l: L, r: Number.isSafeInteger(R) ? R : "?" })) : undefined]],
    scoring: [["contract", "/scoring/contract", o(sc, "contract")], ["rubric", "/scoring/rubric", o(sc, "rubric") === "fixture" ? t("spRubricFixture") : o(sc, "rubric")],
      ["rules", "/scoring/rulesVersion", o(sc, "rulesVersion")]],
    budget: [["usd", "/budget/usd", usd(o(b, "usd"))], ["reserve", "/budget/reserveUsd", usd(o(b, "reserveUsd"))], ["hardCap", "/budget/hardCapUsd", usd(o(b, "hardCapUsd"))],
      ["prices", "/budget/prices", o(b, "prices") === undefined ? undefined : price(o(b, "prices"))]],
    execution: [["mode", "/execution/mode", o(x, "mode") === "offline_replay" ? t("wbMode_offline_replay") : o(x, "mode")], ["tape", "/execution/tape", o(x, "tape")],
      ["out", "/execution/out", o(x, "out")], ["batchId", "/execution/batchId", o(x, "batchId")]],
  };
}
// Paths the preview shows (each covers its whole subtree): every other field is listed under Other fields.
function spOthers(s, rows) {
  const covered = new Set(["/schema", "/schemaVersion"]);
  for (const k of SP_SECTIONS) for (const [, p, v] of rows[k]) if (p && v !== undefined) covered.add(p);
  const out = [];
  const esc = k => String(k).replace(/~/gu, "~0").replace(/\//gu, "~1");
  const walk = (v, p, depth) => {
    if (covered.has(p)) return;
    const section = depth === 1 && SP_SECTIONS.includes(p.slice(1)) && v && typeof v === "object" && !Array.isArray(v);
    if (!p || section || (p === "/models" && v && typeof v === "object")) { for (const [k, x] of Object.entries(v || {})) walk(x, p + "/" + esc(k), depth + 1); return; }
    out.push([p, v]);
  };
  if (s && typeof s === "object" && !Array.isArray(s)) walk(s, "", 0);
  return out;
}
function spPreview() {
  const box = $("sp-preview"), sp = spState();
  if (!box) return;
  clearTimeout(sp.timer);
  const sc = spRead();
  clear(box);
  if (sc.empty) { box.append(el("p", { class: "small faint", text: t("spPreviewEmpty") })); return; }
  if (!sc.ok) {
    const lc = spLineCol(sp.text, sc.offset);
    box.append(el("div", { class: "wb-stale sp-notjson", role: "status" }, el("strong", { text: t("spNotJson", lc) }), el("span", { text: t("spNotJsonLine") }),
      el("button", { type: "button", class: "btn-quiet", onclick: () => spGoSource(sc.offset, sc.offset) }, t("spToText"))));
    spFindingsOn(box);
    return;
  }
  const s = sc.value;
  if (!s || typeof s !== "object" || Array.isArray(s)) { box.append(el("p", { class: "small", text: t("spNotObject") })); spFindingsOn(box); return; }
  const rows = spRows(s);
  const form = el("div", { class: "ne-form sp-form" });
  form.append(el("p", { class: "sp-schema small faint", "data-path": "" }, el("span", { class: "mono", text: [spJson(s.schema ?? "—"), spJson(s.schemaVersion ?? "—")].join(" · ") }), " ",
    el("span", { text: t("spPageRead") })));
  for (const k of SP_SECTIONS) {
    form.append(el("h3", { class: "ne-sub ne-group sp-group", "data-path": "/" + k, id: "sp-g-" + k }, t("spGroup_" + k)));
    for (const [key, path, v] of rows[k]) {
      if (v === undefined) continue;
      form.append(spRow(key, path, v));
    }
  }
  const others = spOthers(s, rows);
  if (others.length) {
    form.append(el("h3", { class: "ne-sub ne-group sp-group", id: "sp-g-other" }, t("spGroup_other")));
    for (const [p, v] of others) form.append(spRow("other", p, spJson(v), p));
    form.append(el("p", { class: "ne-note small sp-other-note", text: t("spOtherNote") }));
  }
  box.append(form);
  spFindingsOn(box);
}
// One line of the preview: its name, its value(s) (a list item carries its own path), and its path to the text.
function spRow(key, path, v, label) {
  const plain = key === "claims" || key === "languages";
  const vals = Array.isArray(v) ? v.map(([p, a, b]) => el("div", { class: "sp-item", "data-path": p }, el("span", { class: plain ? null : "mono", text: a }), b ? el("span", { class: "faint", text: b }) : null))
    : [el("div", { class: "sp-item" + (path ? "" : " sp-own"), text: v === null ? "null" : String(v) })];
  return el("div", { class: "ne-row sp-row", "data-path": path || null },
    el("span", { class: "ne-k" + (path ? "" : " hint"), text: label || t("spK_" + key), "data-tip": path ? null : t("spSizeTip"), tabindex: path ? null : "0" }),
    el("div", { class: "ne-v" }, ...vals),
    path ? el("button", { type: "button", class: "btn-quiet sp-path mono", "aria-label": t("spPathTip") + " " + path, onclick: () => spGoPath(path) }, path) : null);
}
// Core's findings put on the lines they name (the closest line or group the preview has for the path), worst first.
function spFindingsOn(box) {
  const c = spState().check;
  for (const n of box.querySelectorAll(".sp-on")) n.remove();
  for (const n of box.querySelectorAll("[data-sev]")) n.removeAttribute("data-sev");
  if (!c) return;
  const stale = !spCheckNow();
  for (const f of c.ans.findings || []) {
    if (f.severity === "pass" && !/^\/[^/]+$/u.test(f.path || "")) continue;
    const host = spHost(box, f.path);
    if (!host) continue;
    const sev = host.getAttribute("data-sev");
    if (!sev || f.severity === "block" || (f.severity === "warn" && sev === "pass")) host.setAttribute("data-sev", f.severity);
    if (stale) host.classList.add("sp-stale-mark"); else host.classList.remove("sp-stale-mark");
    if (f.severity === "pass") continue;
    const line = el("p", { class: "sp-on sp-on-" + f.severity + (stale ? " stale" : "") }, spMark(f.severity), el("span", { text: spWord(f) }));
    const target = host.classList.contains("sp-row") ? host.querySelector(".ne-v") : host;
    if (host.classList.contains("sp-group")) host.after(line); else target.append(line);
  }
  // A line whose item Core marked carries the mark at its edge too, so a long preview can be scanned down its margin.
  for (const row of box.querySelectorAll(".sp-row")) {
    const sev = row.querySelector('.sp-item[data-sev="block"]') ? "block" : row.querySelector('.sp-item[data-sev="warn"]') ? "warn" : null;
    if (sev && row.getAttribute("data-sev") !== "block") row.setAttribute("data-sev", sev);
  }
  // A group's heading carries the worst mark of its lines: its ✓ only where nothing under it was warned or blocked.
  for (const g of box.querySelectorAll(".sp-group")) {
    const marks = [];
    for (let n = g.nextElementSibling; n && !n.classList.contains("sp-group"); n = n.nextElementSibling) {
      if (n.getAttribute("data-sev")) marks.push(n.getAttribute("data-sev"));
      if (n.classList.contains("sp-on")) marks.push(n.classList.contains("sp-on-block") ? "block" : "warn");
    }
    const worst = marks.includes("block") ? "block" : marks.includes("warn") ? "warn" : null;
    if (worst && g.getAttribute("data-sev") !== "block") g.setAttribute("data-sev", worst);
  }
}
function spHost(box, path) {
  let p = path == null ? "" : String(path);
  for (;;) {
    const n = [...box.querySelectorAll("[data-path]")].find(x => x.getAttribute("data-path") === p);
    if (n) return n;
    if (!p) return null;
    p = p.slice(0, p.lastIndexOf("/"));
  }
}

// ---------- finding a field ----------
// In the preview: the line, brought into view and marked. In the text: the field selected, the editor scrolled to it.
function spLocate(f) {
  const sp = spState();
  sp.hit = f.path;
  if (sp.view === "preview" && spRead().ok) {
    const n = spHost($("sp-preview"), f.path);
    if (n) {
      for (const x of document.querySelectorAll(".sp-hit")) x.classList.remove("sp-hit");
      n.classList.add("sp-hit");
      n.scrollIntoView({ block: "center" });
      n.setAttribute("tabindex", "-1");
      n.focus({ preventScroll: true });
      return;
    }
  }
  spGoPath(f.path, f);
}
function spGoPath(path, f) {
  const sp = spState(), x = spPlace(path);
  if (x) return spGoSource(x.ks, x.ve);
  // A place Core gave by line and column (a text that is not JSON has no fields).
  if (f && f.line) {
    const lines = sp.text.split("\n"), off = lines.slice(0, f.line - 1).reduce((a, l) => a + l.length + 1, 0) + Math.max(0, (f.column || 1) - 1);
    return spGoSource(Math.min(off, sp.text.length), Math.min(off + 1, sp.text.length));
  }
  spGoSource(0, 0);
}
function spGoSource(from, to) {
  spShow("source");
  const ta = $("sp-text");
  if (!ta) return;
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(from, to);
  const line = spLineCol(spState().text, from).line, lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
  ta.scrollTop = Math.max(0, (line - 4) * lh);
  const g = $("sp-gutter");
  if (g) g.scrollTop = ta.scrollTop;
  const top = ta.getBoundingClientRect().top;
  if (top < 80 || top > window.innerHeight - 120) ta.scrollIntoView({ block: "center" });
}

// ---------- the aside: Core's check ----------
const spMark = sev => {
  if (sev === "block") return pip("fail");
  if (sev === "pass") return pip("good");
  const s = svg("svg", { class: "pip sp-warn-pip", viewBox: "0 0 12 12", "aria-hidden": "true", focusable: "false" });
  s.append(svg("path", { d: "M6 1.2 L10.8 6 L6 10.8 L1.2 6 Z" }));
  return s;
};
// A finding in the page's words where the page knows its code, else Core's own words; Core's own words and code on hover.
function spWord(f) {
  const key = "spCode_" + String(f.code || "").replace(/[^a-zA-Z0-9]/gu, "_");
  const p = { ...(f.params || {}), path: f.path || "/" };
  return T.en[key] !== undefined ? t(key, p) : f.message || String(f.code || "?");
}
function spAside() {
  const box = $("sp-sum");
  if (!box) return;
  const sp = spState(), w = wbState(), c = sp.check, now = spCheckNow();
  clear(box);
  box.append(el("h3", { class: "ne-sub", id: "sp-sum-h", text: t("spCheckTitle") }));
  const mock = !!(c && c.ans.mock) || !!(sp.compile && sp.compile.ans.mock);
  if (mock) box.append(el("p", { class: "sp-mock", role: "note" }, el("strong", { text: t("spMockStamp") }), " ", t("spMockLine")));
  // Where nothing can be checked here: no helper (a file, the website), or a helper without the spec interface yet.
  if (!w.helper) { box.append(el("p", { class: "small", text: DEMO ? t("spNoHelperDemo") : t("spNoHelperFile") })); spAsideFoot(box); return; }
  const facts = [];
  if (now) {
    const n = { b: spCount(now.ans, "block"), w: spCount(now.ans, "warn"), p: spCount(now.ans, "pass") };
    facts.push([t("spStatus"), el("span", { class: "sp-status sp-status-" + (now.ans.status || "unknown") }, spMark(now.ans.status === "pass" ? "pass" : now.ans.status === "warn" ? "warn" : "block"),
      " " + t("spStatus_" + (["pass", "warn", "block"].includes(now.ans.status) ? now.ans.status : "unknown")))]);
    facts.push([t("spCounts"), t("spCountsV", n)]);
    const same = now.pageSha && now.ans.specSha256 === now.pageSha;
    facts.push([t("spSha"), el("span", { class: "mono", "data-tip": now.ans.specSha256 || null }, String(now.ans.specSha256 || "—").replace(/^sha256:/u, "").slice(0, 12)),
      same ? null : el("span", { class: "wb-err small", text: " " + t("spShaOther") })]);
    facts.push([t("spCheckedAt"), new Date(now.at).toLocaleTimeString(st.lang === "zh" ? "zh-CN" : "en-GB") + (now.ans.mock ? " · " + t("spMockShort") : now.ans.coreVerified === true ? " · Core" : " · " + t("spNotCore"))]);
  }
  if (facts.length) box.append(el("dl", { class: "ne-facts" }, ...facts.flatMap(([k, ...v]) => [el("dt", { text: k }), el("dd", null, ...v.filter(Boolean))])));
  if (sp.unavailable) box.append(el("p", { class: "small sp-unavailable", role: "status", text: t("spUnavailable") }));
  else if (!c) box.append(el("p", { class: "small faint", text: sp.text.trim() ? t("spUnchecked") : t("spNothing") }));
  else if (!now) box.append(el("div", { class: "wb-stale sp-stale", role: "status" }, el("strong", { text: t("spStaleTitle") }), el("span", { text: t("spStale") })));
  if (c) box.append(spFindingList(c, !now));
  if (sp.late) box.append(el("p", { class: "small faint wb-dropped", text: t("spLate_" + sp.late) }));
  if (sp.error) box.append(el("p", { class: "small wb-err sp-err", role: "status", text: t("spErrIn_" + sp.error.from, { w: spErrWord(sp.error.code) }) + (sp.error.detail ? " · " + sp.error.detail : "") }));
  // The plan request after a compile: its refusal, or its answer dropped because the text or form changed meanwhile.
  if (w.error && w.errorFrom === "ne" && !w.busy) box.append(el("p", { class: "small wb-err sp-err", role: "status", text: wbErrorWord(w.error) + (w.errorDetail ? " · " + w.errorDetail : "") }));
  if (w.dropped && !w.busy) box.append(el("p", { class: "small faint wb-dropped", text: t("wbLateDropped") }));
  // The warnings, read: one tick for all of them, for this check only.
  const hold = spCompileHold();
  if (now && spCount(now.ans, "warn") > 0 && !spCount(now.ans, "block") && hold !== "other_text" && hold !== "not_core" && hold !== "not_compilable") {
    const id = "sp-ack";
    box.append(el("label", { class: "sp-ack small", for: id }, el("input", { type: "checkbox", id, checked: !!(sp.ack && sp.ack.checkId === now.ans.checkId),
      onchange: e => { sp.ack = e.target.checked ? { checkId: now.ans.checkId } : null; spAside(); } }), t("spAck", { n: spCount(now.ans, "warn") })));
  }
  const row = el("div", { class: "wb-actions" });
  const busy = !!w.busy, ready = !sp.unavailable;
  row.append(el("button", { type: "button", class: now ? "btn-quiet" : "btn-primary", id: "sp-check", disabled: busy || !sp.text.trim(),
    onclick: () => spBusy("spec-check", spAskCheck) }, w.busy === "spec-check" ? t("spChecking") : c ? t("spCheckAgain") : t("spCheck")));
  if (ready) row.append(el("button", { type: "button", class: now ? "btn-primary" : "btn-quiet", id: "sp-compile", disabled: busy || !!hold,
    onclick: () => spBusy("plan", spCompileAndPlan) }, w.busy === "plan" ? t("wbPlanning") : t(c && (c.ans.mock || (sp.compile && sp.compile.ans.mock)) ? "spCompileMock" : "spCompile")));
  box.append(row);
  if (hold && now) box.append(el("p", { class: "small faint sp-hold", text: t("spHold_" + hold) }));
  if (sp.text.trim()) box.append(el("p", { class: "small faint sp-keys", text: t("spKeys") }));
  spAsideFoot(box);
}
// What never changes, whatever Core says: no evidence eligibility from a spec, no permission to run.
function spAsideFoot(box) {
  box.append(el("dl", { class: "ne-facts sp-fixed" }, el("dt", { text: t("neEligibility") }), el("dd", { text: t("spElig") }),
    el("dt", { text: t("neRunMode") }), el("dd", { text: t("spRunNote") })));
}
const spErrWord = c => (/^(spec_[a-z_]+|too_large|config_exists)$/u.test(c) ? t("spErr_" + c) : wbErrorWord(c));
function spFindingList(c, stale) {
  const groups = ["block", "warn", "pass"].map(sev => [sev, (c.ans.findings || []).filter(f => f.severity === sev)]).filter(([, l]) => l.length);
  const box = el("div", { class: "sp-findings" + (stale ? " stale" : "") });
  for (const [sev, list] of groups) {
    const items = el("ul", { class: "sp-list" }, ...list.map(f => el("li", { class: "sp-f sp-f-" + sev },
      el("button", { type: "button", class: "sp-f-go", onclick: () => spLocate(f) }, spMark(sev),
        el("span", { class: "sp-f-w", text: spWord(f) }),
        el("span", { class: "sp-f-at mono", text: f.path || (f.line ? t("spLine", { l: f.line, c: f.column || 1 }) : "/"), "data-tip": [f.code, f.message].filter(Boolean).join(" · ") || null })))));
    const head = t("spGroupN_" + sev, { n: list.length });
    if (sev === "pass") box.append(el("details", { class: "sp-pass" }, el("summary", { text: head }), items));
    else box.append(el("h4", { class: "ne-sum-k sp-k-" + sev, text: head }), items);
  }
  if (!groups.length) box.append(el("p", { class: "small faint", text: t("spNoFindings") }));
  return box;
}

// ---------- plates II to V: the B4 plan, money, confirmation and run of the compiled spec ----------
function renderSpecLive() {
  const live = $("ne-live");
  if (!live) return;
  const sp = spState(), w = wbState(), found = spPlanFor();
  const entry = found ? found.entry : null, plan = entry ? entry.plan : null;
  if (entry) { w.planSel = w.plans.indexOf(entry); w.streamSel = null; }
  wbFollow(plan);
  const hold = spHoldWord(found);
  const replan = () => spCompileAndPlan();
  const resumePlan = () => spCompileAndPlan({ stay: true });
  const kids = [wbPlanPlate(entry, { pick: false, note: spPlanNote(found), empty: spEmptyPlan(), replan, resumePlan, hold })];
  if (plan) {
    const money = wbMoneyPlate(plan);
    if (!found.current) money.classList.add("ne-old");
    kids.push(money, neConfirmPlate({ mode: "import", config: null }, found, { cfg: null, items: [spLineage(entry)], stale: t("spHoldStale") }),
      wbProgressPlate(plan, { n: 5, hold, entry, form: spFormNow, replan, resumePlan, confirmHere: false }));
  }
  clear(live).append(...kids);
  if (!found || !found.current) { const p2 = $("wb-2"); if (p2 && plan) p2.classList.add("ne-old"); }
  if (sp.plan && !found) sp.plan = null;
}
function spHoldWord(found) {
  if (!found) return t("spHoldNoPlan");
  if (!found.current) return t("spHoldStale");
  const gate = wbGate(found.entry);
  if (gate === "file") return null;
  if (gate) return wbGateWord(found.entry, gate);
  return wbConfirmed(found.entry) ? null : t("neHoldConfirm");
}
function spEmptyPlan() {
  const w = wbState();
  return !w.helper ? (DEMO ? t("spEmptyDemo") : t("spEmptyFile")) : t("spEmptyHelper");
}
// Plate II's note: which spec, check and compile this plan comes from, and whether the text is still that one.
function spPlanNote(found) {
  if (!found) return null;
  const s = found.entry.spec;
  const from = el("p", { class: "ne-found small sp-from-note" }, t("spPlanNote", { s: String(s.specSha256).replace(/^sha256:/u, "").slice(0, 12), c: s.configPath }),
    s.mock ? el("strong", { class: "sp-mock-inline", text: " " + t("spMockStamp") }) : null);
  if (found.current) return from;
  return el("div", { class: "wb-stale ne-stale", role: "status" }, el("strong", { text: t("spStaleTitle") }), el("span", { text: t("spPlanStale") }));
}
// Plate IV's extra line: where the plan comes from, to tick like the others.
function spLineage(entry) {
  const s = entry.spec;
  const sha = x => String(x || "—").replace(/^sha256:/u, "").slice(0, 12);
  return ["source", t("spRevSource"), [t("spRevSourceV", { s: sha(s.specSha256), who: t(s.mock ? "spWho_mock" : "spWho_core"), st: t("spStatus_" + s.status), w: s.warns }),
    t("spRevCompiled", { c: s.configPath, h: sha(s.configSha) }) + (s.mock ? " · " + t("spMockStamp") : "")], s.mock ? "bad" : null];
}
