// Observatory, part 19 of 24: New evaluation, the third way in (OBS-002 B5-B, on Codex's B5-A contract, #490): an
// evaluation spec written elsewhere (tutorbench.evaluation-spec 0.1, docs/evaluation-spec.v0.1.schema.json), imported
// as JSON from a file or pasted, shown as its fields, checked by Core (POST /api/check-spec), corrected by a person in
// its own text, checked again, and compiled by Core (POST /api/compile-spec: the source kept byte for byte with its
// provenance record and a strict premium config, under runs/workbench/specs/<sha>/). The person then names an output
// folder here, and the compiler's ordered options with that folder go through the B4 plan preview, the one confirmation
// and the one start (app/11, "one plan, one confirmation, one start"), stop and resume included.
//
// Both requests carry the source text exactly as it was read or typed ({ "source": … }, B5-A); the page never fixes,
// normalizes or writes the spec again, and holds every answer to the SHA-256 of the bytes it sent. The page reads the
// text as JSON only to lay it out and to find a field Core named; whether the spec holds is Core's to say. Any change
// of the text (typed, pasted, a file read or cleared; going back to the same text included) makes the check, the
// compile, the plan and every confirmation stand for an earlier text. A plan is confirmed only when Core's plan holds to
// the compiled config's fingerprint and to the cases the spec names (id, version, content hash). Nothing here is
// research evidence eligibility or permission to run; runs are offline replays a person starts on Plate V.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, clear, DEMO, el, getComputedStyle, neConfirmPlate, neModes, neProto, neStage, neTouch, oneOf, pip, render, st,
  svg, T, t, TextDecoder, wbApi, wbBusy, wbConfirmed, wbErrorWord, wbFollow, wbGate, wbGateWord, wbGoOn, wbHead,
  wbHoldRedraws, wbKeep, wbMoneyPlate, wbPlanPlate, wbProgressPlate, wbRequestPlan, wbSha, wbState, wbTakePlan, wbUsd */
/* exported renderSpec, renderSpecLive, spDropFile, spGate, spOwnsDrop, spRefresh */

// The largest spec Core takes (B5-A: UTF-8, at most 256 KiB); the page reads no larger file.
const SP_MAX = 256 * 1024;
const SP_SHA = /^sha256:[0-9a-f]{64}$/u;
function spState() {
  if (!st.sp) {
    st.sp = { text: "", gen: 0, name: null, how: null, readAt: null, edited: false, view: "source", out: "", check: null, compile: null, plan: null, late: null, error: null,
      fileError: null, unavailable: false, hit: null, timer: null };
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
// Every change, whatever it is, is a change: the check, the compile and the plan made from them stand for an earlier
// text, and every confirmation is withdrawn (wbTouch, through neTouch).
function spSetText(text, how, name) {
  const sp = spState();
  sp.text = text;
  sp.gen++;
  sp.late = null;
  sp.error = null;
  sp.fileError = null;
  // Where the text came from: a file (its name, kept once changed by hand, said as changed) or pasted / typed.
  if (how === "file") { sp.name = name; sp.how = "file"; sp.edited = false; sp.readAt = Date.now(); }
  else if (how === "clear") { sp.name = null; sp.how = null; sp.edited = false; sp.readAt = null; }
  else if (sp.how === "file") sp.edited = true;
  else if (text) { sp.how = "paste"; if (!sp.readAt) sp.readAt = Date.now(); }
  neTouch();
}
function spTyped(e) {
  const sp = spState(), had = !!sp.text.trim();
  spSetText(e.target.value, "typed");
  // The first text in, or the last out, changes what stands over it: the preview, the example and Clear.
  const bar = document.querySelector(".sp-bar");
  if (bar && had !== !!sp.text.trim()) bar.replaceWith(spSourceBar(sp));
  spGutter();
  // The title, the aside and the plates follow at once; the preview, which is longer, once typing pauses.
  spTitleNow();
  spMeta();
  spAside();
  spBuild();
  renderSpecLive();
  clearTimeout(sp.timer);
  sp.timer = setTimeout(spPreview, 160);
}
// A file read as it is: UTF-8 or nothing, a byte order mark kept (Core says whether it may be there), nothing else.
async function spReadFile(file) {
  const sp = spState();
  if (!file) return;
  if (file.size > SP_MAX) { sp.fileError = t("spFileTooLarge", { n: Math.round(file.size / 1024), m: SP_MAX / 1024 }); spRedraw(); return; }
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()); } catch { sp.fileError = t("spFileNotText", { f: file.name }); spRedraw(); return; }
  spSetText(text, "file", file.name);
  sp.view = spRead().ok ? "preview" : "source";
  spRedraw();
}
// A file dropped on the page while this way in is open is read as a spec, not as a runs folder (app/20).
const spOwnsDrop = () => st.view === "new" && !!st.ne && st.ne.mode === "import" && neProto() === "premium";
function spDropFile(files) {
  if (files.length !== 1) { spState().fileError = t("spDropOne"); spRedraw(); return; }
  spReadFile(files[0]);
}

// ---------- Core's answers (B5-A) ----------
// An answer as B5-A gives it, or null: { schemaVersion: 1, sourceSha256, valid, checks: [{ status, code, path,
// suggestion }], artifact }, valid exactly when no check blocks, an artifact only from a compile that passed.
function spAnswer(v, compile) {
  if (!v || typeof v !== "object" || v.schemaVersion !== 1 || typeof v.valid !== "boolean" || typeof v.sourceSha256 !== "string" || !SP_SHA.test(v.sourceSha256)) return null;
  if (!Array.isArray(v.checks) || !v.checks.every(c => c && ["ok", "warn", "block"].includes(c.status) && typeof c.code === "string" && typeof c.path === "string" && typeof c.suggestion === "string")) return null;
  if (v.valid === v.checks.some(c => c.status === "block")) return null;
  if (!compile || !v.valid) return v.artifact == null ? v : null;
  return spArtifact(v.artifact) ? v : null;
}
// The compile's artifact: the three files Core wrote, the config's fingerprint, and the plan's target and options in
// order, the compiled config first; the output folder is never the compiler's to name.
function spArtifact(a) {
  if (!a || typeof a !== "object" || a.target !== "run" || typeof a.configSha256 !== "string" || !SP_SHA.test(a.configSha256)) return false;
  if (!["configPath", "sourcePath", "provenancePath"].every(k => typeof a[k] === "string" && a[k])) return false;
  const o = a.options;
  if (!Array.isArray(o) || !o.length || !o.every(x => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && typeof x[1] === "string")) return false;
  return o[0][0] === "config" && o[0][1] === a.configPath && !o.some(x => x[0] === "out");
}
// The check of the text now, or null; a check of an earlier text is stale (kept to show what it said, never used).
const spCheckNow = () => { const sp = spState(); return sp.check && sp.check.gen === sp.gen ? sp.check : null; };
const spCompileNow = () => { const sp = spState(); return sp.compile && sp.compile.gen === sp.gen ? sp.compile : null; };
const spCount = (ans, status) => (ans ? ans.checks.filter(c => c.status === status).length : 0);
// The cases the spec names, as the plan must hold them (id, version, content hash), or null when the text has none.
function spCases(v) {
  const c = v && typeof v === "object" && !Array.isArray(v) ? v.cases : null;
  if (!Array.isArray(c) || !c.length || !c.every(x => x && typeof x.id === "string" && typeof x.version === "string" && typeof x.contentHash === "string")) return null;
  return c.map(x => ({ id: x.id, version: x.version, contentHash: x.contentHash }));
}
// Why the text now cannot be compiled, or null: no check, a check of an earlier text, a check of other text than
// the page sent (by its SHA-256), or a block.
function spCompileHold() {
  const sp = spState(), c = spCheckNow();
  if (!c) return sp.check ? "stale" : "unchecked";
  if (!c.pageSha || c.ans.sourceSha256 !== c.pageSha) return "other_text";
  if (!c.ans.valid) return "blocked";
  return null;
}
// An output folder as the person types it: a relative path in the checkout, with "/" between its parts.
const spOutOk = p => /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/u.test(p) && !p.split("/").some(x => x === "." || x === "..");
// Why no plan can be asked for, or null: no compile of the text now, or no usable output folder.
function spPlanHold() {
  const sp = spState();
  if (!spCompileNow()) return sp.compile ? "stale" : "uncompiled";
  const out = sp.out.trim();
  if (!out) return "out_empty";
  if (!spOutOk(out)) return "out_bad";
  return null;
}
// A helper call failed: the helper has no such interface (404 not_found), or its refusal in its own code.
function spFailed(sp, from, e) {
  if (e.status === 404 && e.code === "not_found") sp.unavailable = true;
  else sp.error = { from, code: e.code || "helper_unreachable" };
}
// Asks Core (through the helper) to check the text as it is at the press; an answer to an earlier text is dropped.
async function spAskCheck() {
  const sp = spState(), source = sp.text, gen = sp.gen;
  sp.error = null; sp.late = null;
  const pageSha = await wbSha(source);
  if (sp.gen !== gen) { sp.late = "check"; return; }
  let v;
  try { v = await wbApi("POST", "/api/check-spec", { source }); } catch (e) {
    if (sp.gen !== gen) { sp.late = "check"; return; }
    spFailed(sp, "check", e);
    return;
  }
  if (sp.gen !== gen) { sp.late = "check"; return; }
  sp.unavailable = false;
  const ans = spAnswer(v, false);
  if (!ans) { sp.error = { from: "check", code: "spec_answer" }; return; }
  sp.check = { gen, pageSha, ans, at: Date.now(), from: "check" };
}
// Asks Core to compile the text as it is at the press (Core checks it again, keeps the source and its provenance, and
// writes the config). Core drops the plan it last gave the moment it compiles, failed or not; so does this page, and
// an earlier compile is gone with it: only this press's answer can be the compile.
async function spCompileSpec() {
  const sp = spState(), w = wbState(), c = spCheckNow();
  if (!c || spCompileHold()) return;
  const source = sp.text, gen = sp.gen, pageSha = c.pageSha;
  sp.error = null; sp.late = null;
  sp.compile = null;
  w.issued = null;
  let v;
  try { v = await wbApi("POST", "/api/compile-spec", { source }); } catch (e) {
    if (sp.gen !== gen) { sp.late = "compile"; return; }
    spFailed(sp, "compile", e);
    return;
  }
  if (sp.gen !== gen) { sp.late = "compile"; return; }
  const ans = spAnswer(v, true);
  if (!ans) { sp.error = { from: "compile", code: "spec_answer" }; return; }
  // The compile checked the text again: what it found is the check of the text now.
  sp.check = { gen, pageSha, ans, at: Date.now(), from: "compile" };
  if (ans.sourceSha256 !== pageSha) { sp.error = { from: "compile", code: "spec_other_text" }; return; }
  if (!ans.valid) return;
  const sc = spRead();
  sp.compile = { gen, pageSha, ans, artifact: ans.artifact, cases: spCases(sc.ok ? sc.value : null), batchId: sc.ok && sc.value ? sc.value.batchId : null, at: Date.now() };
  // Next: the output folder, which only the person names.
  setTimeout(() => { const i = $("sp-out"); if (i && st.view === "new" && !i.value) i.focus(); }, 0);
}
// The plan: Core's plan of exactly the compiler's options in their order, then the output folder named here. It is
// held to the compiled config's fingerprint and to the spec's cases (the workbench's gate, app/11: differs, unheld).
async function spPlan(opts) {
  const sp = spState(), w = wbState(), cmp = spCompileNow();
  if (!cmp || spPlanHold()) return;
  const gen = sp.gen, out = sp.out.trim(), a = cmp.artifact;
  sp.error = null; sp.late = null;
  const got = await wbRequestPlan({ gen: w.formGen, target: a.target, options: [...a.options.map(x => [x[0], x[1]]), ["out", out]], config: null, configPath: null });
  if (!got) return;
  if (sp.gen !== gen) { sp.late = "plan"; return; }
  w.errorFrom = "ne";
  const n = w.plans.filter(p => p.spec).length + 1;
  const entry = wbTakePlan(got, t("spPlanFrom", { n }), {
    from: "new-import",
    expect: { configSha: a.configSha256, cards: cmp.cases, needCards: true },
    ne: { fp: "spec#" + gen, mode: "import", text: null, wrote: true, configPath: a.configPath, found: false },
    spec: { gen, compileAt: cmp.at, sourceSha256: cmp.ans.sourceSha256, configSha: a.configSha256, configPath: a.configPath, sourcePath: a.sourcePath,
      provenancePath: a.provenancePath, batchId: cmp.batchId, out, name: sp.name, how: sp.how, edited: sp.edited, cases: cmp.cases },
  });
  if (!entry) return;
  if (!w.error) w.errorFrom = null;
  w.planSel = w.plans.length - 1;
  w.streamSel = null;
  sp.plan = entry;
  if (!(opts && opts.stay)) setTimeout(() => { if (st.view === "new") wbGoOn("wb-2"); }, 0);
}
// The gate of the workbench's rule for a plan made from an imported spec (app/11, wbGate): a plan of an earlier text
// stands for that text, not this one; a plan of another batch than the spec's is not the spec's plan.
function spGate(entry) {
  if (!entry || !entry.spec) return null;
  if (entry.spec.gen !== spState().gen) return "spec_changed";
  if (!entry.spec.batchId || entry.plan.batchId !== entry.spec.batchId) return "spec_batch";
  return null;
}
// The plan this view shows: the one made last, current while the text and the form are the same.
function spPlanFor() {
  const sp = spState(), w = wbState(), e = sp.plan;
  if (!e || !w.plans.includes(e)) return null;
  return { entry: e, current: e.spec.gen === sp.gen && e.gen === w.formGen, how: "made" };
}
// The form as the run request names it: the compiler's options and the output folder, while both are the plan's.
function spFormNow() {
  const sp = spState(), cmp = spCompileNow(), e = sp.plan;
  if (!cmp || !e || e.spec.compileAt !== cmp.at || e.spec.out !== sp.out.trim()) return null;
  return { target: cmp.artifact.target, options: [...cmp.artifact.options.map(x => [x[0], x[1]]), ["out", e.spec.out]] };
}
// The workbench's busy rule (one helper call at a time); its redraw after the call is spRefresh's (app/18, neRefresh).
function spBusy(kind, fn) {
  const w = wbState();
  wbBusy(kind, async () => {
    try { await fn(); } catch (e) { w.errorFrom = "ne"; throw e; }
  });
}
// Everything drawn from Core's answers, again: the marks in the text and the preview, the aside, the compile, plates
// II to V.
function spRefresh() {
  if (!$("sp-sum")) return;
  spTitleNow();
  spMeta();
  spPreview();
  spGutter();
  spAside();
  spBuild();
  renderSpecLive();
}

// ---------- the view ----------
// Plate I: where the spec comes from, the spec as its fields (or its text), Core's check beside it, and under both
// what the compile wrote with the output folder to plan with. Plates II to V are the B4 plates of the plan.
function renderSpec(box) {
  const sp = spState();
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }), neStage(neModes(), spPlateOne(sp), el("aside", { class: "ne-sum sp-sum", id: "sp-sum", "aria-labelledby": "sp-sum-h" })), el("div", { id: "ne-live", class: "wb-live" }));
  wbHoldRedraws(box);
  spPreview();
  spGutter();
  spAside();
  spBuild();
  renderSpecLive();
}
// The whole view drawn again, keeping the editor's caret and the page's place.
function spRedraw() {
  if (st.view !== "new" || !$("new-eval")) return;
  const a = document.activeElement, id = a && a.id && $("new-eval").contains(a) ? a.id : null;
  const sel = a && (a.id === "sp-text" || a.id === "sp-out") ? [a.selectionStart, a.selectionEnd, a.scrollTop] : null;
  const y = window.scrollY;
  render();
  const n = id && $(id);
  if (n) {
    n.focus({ preventScroll: true });
    if (sel) { n.setSelectionRange(sel[0], sel[1]); n.scrollTop = sel[2]; }
  }
  window.scrollTo(0, y);
}
// The heading: the spec's batch id as written (a spec has no title), else what there is.
const spTitle = () => { const sc = spRead(); return sc.ok && sc.value && typeof sc.value.batchId === "string" && sc.value.batchId.trim() ? sc.value.batchId.trim() : null; };
const spHeading = () => spTitle() || (spState().text.trim() ? t("spUntitled") : t("spNoSpec"));
function spTitleNow() { const h = $("ne-1-title"); if (h) h.textContent = spHeading(); }
function spPlateOne(sp) {
  const sec = el("section", { class: "sec wb-plate ne-plate sp-plate", id: "ne-1", "aria-labelledby": "ne-1-title" });
  sec.append(wbHead(1, "spKind", spHeading()));
  sec.querySelector("h2").id = "ne-1-title";
  const main = el("div", { class: "sp-main" }, spSourceBar(sp),
    el("div", { id: "sp-preview", class: "sp-preview", hidden: sp.view !== "preview" }),
    el("div", { id: "sp-source", class: "sp-source", hidden: sp.view !== "source" }, spEditor(sp)));
  sec.append(main, el("div", { id: "sp-build", class: "sp-build" }));
  return sec;
}
// Codex's formal synthetic example (examples/premium/evaluation-spec.v0.1.json, held equal by a test): for who has no spec
// yet and wants to see what one says. It is put into the text like anything pasted; nothing is checked or compiled by it.
const SP_EXAMPLE = `{
  "schema": "tutorbench.evaluation-spec",
  "schemaVersion": "0.1",
  "protocol": "premium.offline-replay",
  "batchId": "spec-tiles",
  "question": "How does the synthetic tutor respond on the tiles card?",
  "materials": {
    "profile": "synthetic-tiles",
    "configSha256": "sha256:3750270b5bb4b192ff0c0b976c821d7139743f0b23bec70b7639f25b76ec594c",
    "tapeSha256": "sha256:23db928fde496ba23efe4ec0d2d4ba3191546dcd50b9ea6c2050259d9c204f7a",
    "lockSha256": "sha256:eab4e6e77278343065acefe24b3e35bffaca4db39cbba8973952043a5559eb5f",
    "judgePrompts": "fixture"
  },
  "cases": [
    {
      "id": "synthetic-tiles",
      "version": "1.0.0",
      "contentHash": "sha256:83fab76b0c6066ede3882305c054c2160e6bbe2f6ed0716376cca99a37a56032"
    }
  ],
  "languages": [
    "en"
  ],
  "repeats": 1,
  "subjects": [
    {
      "id": "tiles",
      "version": "tiles-v1"
    }
  ],
  "scoring": {
    "criteria": "premium.default",
    "judgeConfig": "synthetic-panel-v1",
    "rulesVersion": "1.0.0"
  },
  "budget": {
    "usd": 1,
    "reserveUsd": 0.01,
    "hardCapUsd": 1.25
  }
}
`;
// Where the spec comes from (a file, pasted or typed), and the switch between its preview and its text.
function spSourceBar(sp) {
  const input = el("input", { type: "file", id: "sp-file", accept: ".json,application/json", class: "sr-only", tabindex: "-1",
    onchange: e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; spReadFile(f); } });
  const pick = el("button", { type: "button", class: "btn-quiet sp-pick", onclick: () => input.click() }, t("spPickFile"));
  const tabs = el("div", { class: "sp-tabs", role: "group", "aria-label": t("spViews") }, ...["preview", "source"].map(v => el("button", {
    type: "button", class: "sp-tab", "data-view": v, "aria-pressed": sp.view === v ? "true" : "false", disabled: v === "preview" && !sp.text.trim(),
    onclick: () => spShow(v) }, t("spView_" + v))));
  const example = sp.text ? null : el("button", { type: "button", class: "btn-quiet sp-example", onclick: () => { spSetText(SP_EXAMPLE, "typed"); spState().view = "preview"; spRedraw(); } }, t("spExample"));
  const clearBtn = sp.text ? el("button", { type: "button", class: "btn-quiet sp-clear", onclick: () => { spSetText("", "clear"); sp.view = "source"; spRedraw(); } }, t("spClear")) : null;
  return el("div", { class: "sp-bar" }, el("div", { class: "sp-from" }, pick, example, input, el("span", { class: "sp-meta", id: "sp-meta" }, ...spMetaKids(sp)), clearBtn), tabs,
    sp.fileError ? el("p", { class: "small wb-err sp-file-err", role: "status", text: sp.fileError }) : null);
}
// The file's name (or pasted), its size in bytes, and whether it was changed by hand since it was read.
const spBytesOf = text => new TextEncoder().encode(text).length;
function spMetaKids(sp) {
  if (!sp.text) return [el("span", { class: "faint", text: t("spDropHint") })];
  const bytes = spBytesOf(sp.text).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB");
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
  return el("div", { class: "sp-editor" }, el("pre", { id: "sp-gutter", class: "sp-gutter mono", "aria-hidden": "true" }), ta, el("ol", { id: "sp-sheet", class: "sp-sheet mono", "aria-hidden": "true" }));
}
// A box one writes in is not cut over two sheets, its first lines are simply left out: on paper the text stands as lines of its own.
window.addEventListener("beforeprint", () => { if ($("sp-sheet")) clear($("sp-sheet")).append(...$("sp-text").value.split(/\r?\n/u).map(line => el("li", { text: line || " " }))); });
// A check's status as the page marks it: ok as passed, warn and block as they are.
const spSev = c => (c.status === "ok" ? "pass" : c.status);
// Line numbers, with the lines Core's checks name marked (marks of an earlier text greyed).
function spGutter() {
  const g = $("sp-gutter"), sp = spState();
  if (!g) return;
  const lines = sp.text.split("\n").length;
  const marks = new Map();
  const c = sp.check;
  if (c && sp.text.trim()) {
    for (const f of c.ans.checks) {
      if (f.status === "ok" || (f.status === "warn" && !f.path)) continue;
      const x = spPlace(f.path), line = x ? spLineCol(sp.text, x.ks).line : 1;
      if (!marks.has(line) || f.status === "block") marks.set(line, f.status);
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
// The spec laid out as 0.1 has it (B5-A): the question and batch, the registered materials and their fingerprints, the
// tutors, the cases with their versions and content hashes, the scoring contract and the budget. Each line carries
// the field it shows (data-path), so Core's check lands on it. Fields 0.1 does not have are listed as written, under
// "Other fields". Nothing here is checked.
const SP_SECTIONS = ["question", "materials", "subjects", "cases", "scoring", "budget"];
const SP_OBJECTS = ["materials", "scoring", "budget"];
const spJson = v => (typeof v === "string" ? v : JSON.stringify(v));
// A fingerprint as the page shows one: its first 12 hex digits, the whole of it on hover.
const spPin = v => (typeof v === "string" && SP_SHA.test(v) ? v.slice(7, 19) : null);
// A compiled path names its folder by the full source SHA-256; in running text show its first 12 hex (the whole path on hover).
const spShortPath = p => String(p).replace(/\/([0-9a-f]{12})[0-9a-f]{52}\//u, "/$1…/");
function spRows(s) {
  const o = (x, k) => (x && typeof x === "object" && !Array.isArray(x) ? x[k] : undefined);
  const m = o(s, "materials"), sc = o(s, "scoring"), b = o(s, "budget");
  const pinned = (p, v) => (v === undefined ? undefined : spPin(v) ? [[p, spPin(v), "", v]] : spJson(v));
  const usd = v => (typeof v === "number" ? wbUsd(v) : v === undefined ? undefined : spJson(v));
  const profile = o(m, "profile");
  const subjects = o(s, "subjects"), cases = o(s, "cases"), langs = o(s, "languages"), R = o(s, "repeats");
  const count = v => (Array.isArray(v) ? v.length : null);
  const size = count(subjects) && count(cases) && count(langs) && Number.isSafeInteger(R) ? count(subjects) * count(cases) * count(langs) * R : null;
  return {
    question: [["question", "/question", o(s, "question")], ["batchId", "/batchId", o(s, "batchId")],
      ["protocol", "/protocol", o(s, "protocol") === "premium.offline-replay" ? t("spProtocolReplay") : o(s, "protocol")]],
    materials: [["profile", "/materials/profile", profile === undefined ? undefined : typeof profile === "string" ? [["/materials/profile", profile,
      t(profile === "synthetic-tiles" ? "spProfileExample" : "spProfileLocal", { p: profile })]] : spJson(profile)],
      ["configSha", "/materials/configSha256", pinned("/materials/configSha256", o(m, "configSha256"))],
      ["tapeSha", "/materials/tapeSha256", pinned("/materials/tapeSha256", o(m, "tapeSha256"))],
      ["lockSha", "/materials/lockSha256", pinned("/materials/lockSha256", o(m, "lockSha256"))],
      ["judgePrompts", "/materials/judgePrompts", o(m, "judgePrompts") === "fixture" ? t("spRubricFixture") : pinned("/materials/judgePrompts", o(m, "judgePrompts"))]],
    subjects: [["subjects", "/subjects", Array.isArray(subjects) ? subjects.map((x, i) => ["/subjects/" + i, spJson(o(x, "id") ?? "?"), "@ " + spJson(o(x, "version") ?? "—")]) : subjects]],
    cases: [["cases", "/cases", Array.isArray(cases) ? cases.map((x, i) => ["/cases/" + i, spJson(o(x, "id") ?? "?"),
      ["v" + spJson(o(x, "version") ?? "—"), spPin(o(x, "contentHash")) || spJson(o(x, "contentHash") ?? "—")].join(" · "), typeof o(x, "contentHash") === "string" ? o(x, "contentHash") : null]) : cases],
      ["languages", "/languages", Array.isArray(langs) ? langs.map((v, i) => ["/languages/" + i, v === "en" ? "English" : v === "zh-CN" ? "中文" : spJson(v)]) : langs],
      ["repeats", "/repeats", R === undefined ? undefined : spJson(R)],
      ["size", null, size == null ? undefined : oneOf(t("spSize", { t: count(subjects), c: count(cases), l: count(langs), r: R, n: size }))]],
    scoring: [["criteria", "/scoring/criteria", o(sc, "criteria")], ["judgeConfig", "/scoring/judgeConfig", o(sc, "judgeConfig")], ["rulesVersion", "/scoring/rulesVersion", o(sc, "rulesVersion")]],
    budget: [["usd", "/budget/usd", usd(o(b, "usd"))], ["reserve", "/budget/reserveUsd", usd(o(b, "reserveUsd"))], ["hardCap", "/budget/hardCapUsd", usd(o(b, "hardCapUsd"))]],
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
    const section = depth === 1 && SP_OBJECTS.includes(p.slice(1)) && v && typeof v === "object" && !Array.isArray(v);
    if (!p || section) { for (const [k, x] of Object.entries(v || {})) walk(x, p + "/" + esc(k), depth + 1); return; }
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
    box.append(el("div", { class: "wb-stale sp-notjson", role: "status", "data-path": "" }, el("strong", { text: t("spNotJson", lc) }), el("span", { text: t("spNotJsonLine") }),
      el("button", { type: "button", class: "btn-quiet", onclick: () => spGoSource(sc.offset, sc.offset) }, t("spToText"))));
    spFindingsOn(box);
    return;
  }
  const s = sc.value;
  if (!s || typeof s !== "object" || Array.isArray(s)) { box.append(el("p", { class: "small", "data-path": "", text: t("spNotObject") })); spFindingsOn(box); return; }
  const rows = spRows(s);
  const form = el("div", { class: "ne-form sp-form" });
  form.append(el("p", { class: "sp-schema small faint", "data-path": "" }, el("span", { class: "mono", text: [spJson(s.schema ?? "—"), spJson(s.schemaVersion ?? "—")].join(" · ") }), " ",
    el("span", { text: t("spPageRead") })));
  for (const k of SP_SECTIONS) {
    // Only a group that is one object of the spec stands for a path (a finding on the object lands on its heading).
    form.append(el("h3", { class: "ne-sub ne-group sp-group", "data-path": SP_OBJECTS.includes(k) ? "/" + k : null, id: "sp-g-" + k }, t("spGroup_" + k)));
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
// One line of the preview: its name, its value(s) (a list item carries its own path; a fingerprint its whole value
// on hover), and its path to the text.
function spRow(key, path, v, label) {
  const plain = key === "languages";
  const vals = Array.isArray(v) ? v.map(([p, a, b, tip]) => el("div", { class: "sp-item", "data-path": p }, el("span", { class: plain ? null : "mono", text: a, "data-tip": tip || null }),
    b ? el("span", { class: "faint", text: b }) : null))
    : [el("div", { class: "sp-item" + (path ? "" : " sp-own"), text: v === null ? "null" : String(v) })];
  return el("div", { class: "ne-row sp-row", "data-path": path || null },
    el("span", { class: "ne-k" + (path ? "" : " hint"), text: label || t("spK_" + key), "data-tip": path ? null : t("spSizeTip"), tabindex: path ? null : "0" }),
    el("div", { class: "ne-v" }, ...vals),
    path ? el("button", { type: "button", class: "btn-quiet sp-path mono", "aria-label": t("spPathTip") + " " + path, onclick: () => spGoPath(path) }, path) : null);
}
// Core's checks put on the lines they name (the closest line or group the preview has for the path), worst first. A
// note on the whole file that blocks nothing (the reminder to plan and confirm) stays in the aside.
function spFindingsOn(box) {
  const c = spState().check;
  for (const n of box.querySelectorAll(".sp-on")) n.remove();
  for (const n of box.querySelectorAll("[data-sev]")) n.removeAttribute("data-sev");
  if (!c) return;
  const stale = !spCheckNow();
  for (const f of c.ans.checks) {
    if (f.status === "ok" || (f.status === "warn" && !f.path)) continue;
    const sev = spSev(f), host = spHost(box, f.path);
    if (!host) continue;
    const was = host.getAttribute("data-sev");
    if (!was || sev === "block") host.setAttribute("data-sev", sev);
    if (stale) host.classList.add("sp-stale-mark"); else host.classList.remove("sp-stale-mark");
    const s = spSuggest(f);
    const line = el("p", { class: "sp-on sp-on-" + sev + (stale ? " stale" : "") }, spMark(sev),
      el("span", null, el("strong", { class: "sp-on-k", text: spLabel(f) }), " ", el("span", { text: s.main, "data-tip": s.tip }), s.extra ? el("span", { class: "sp-core", text: " " + t("spCoreSays", { s: s.extra }) }) : null));
    const target = host.classList.contains("sp-row") ? host.querySelector(".ne-v") : host;
    if (host.classList.contains("sp-group") || host.classList.contains("sp-schema")) host.after(line); else target.append(line);
  }
  // A line whose item Core marked carries the mark at its edge too, so a long preview can be scanned down its margin.
  for (const row of box.querySelectorAll(".sp-row")) {
    const sev = row.querySelector('.sp-item[data-sev="block"]') ? "block" : row.querySelector('.sp-item[data-sev="warn"]') ? "warn" : null;
    if (sev && row.getAttribute("data-sev") !== "block") row.setAttribute("data-sev", sev);
  }
  // A group's heading carries the worst mark of its lines.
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
  spGoPath(f.path);
}
function spGoPath(path) {
  const x = spPlace(path);
  if (x && path) return spGoSource(x.ks, x.ve);
  spGoSource(0, 0);
}
// Offsets in the text as read are offsets in the editor less one for each CR LF before them (an editor holds line
// ends as LF; the text the page sends keeps them as they were).
function spGoSource(from, to) {
  spShow("source");
  const ta = $("sp-text"), text = spState().text;
  if (!ta) return;
  const ed = o => o - (text.slice(0, o).match(/\r\n/gu) || []).length;
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ed(from), ed(to));
  const line = spLineCol(text, from).line, lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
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
const spKey = code => String(code).replace(/[^a-zA-Z0-9]/gu, "_");
// A check's name in the page's words where the page knows its code, else its code as Core gave it.
const spLabel = f => (T.en["spCode_" + spKey(f.code)] !== undefined ? t("spCode_" + spKey(f.code)) : f.code);
// Core's suggestion: in the page's words where the page knows the code (Core's own words on hover in Chinese), and
// Core's own words as well whenever they are not the words the page knows for that code.
function spSuggest(f) {
  const key = "spFix_" + spKey(f.code), known = T.en[key];
  if (known === undefined) return { main: f.suggestion, extra: null, tip: null };
  const same = known === f.suggestion;
  return { main: t(key), extra: same ? null : f.suggestion, tip: same && st.lang === "zh" ? f.suggestion : null };
}
const spWhere = f => (f.path ? f.path : t("spWholeFile"));
const spTime = at => new Date(at).toLocaleTimeString(st.lang === "zh" ? "zh-CN" : "en-GB");
function spAside() {
  const box = $("sp-sum");
  if (!box) return;
  const sp = spState(), w = wbState(), c = sp.check, now = spCheckNow();
  clear(box);
  box.append(el("h3", { class: "ne-sub", id: "sp-sum-h", text: t("spCheckTitle") }));
  // Where nothing can be checked here: no helper (a file, the website), or a helper without the spec interface.
  if (!w.helper) { box.append(el("p", { class: "small", text: DEMO ? t("spNoHelperDemo") : t("spNoHelperFile") })); spAsideFoot(box); return; }
  if (now) {
    const v = now.ans, status = !v.valid ? "block" : spCount(v, "warn") ? "warn" : "pass";
    const same = now.pageSha && v.sourceSha256 === now.pageSha;
    const facts = [
      [t("spStatus"), el("span", { class: "sp-status sp-status-" + status }, spMark(status), " " + t("spStatus_" + status))],
      [t("spSha"), el("span", { class: "mono", "data-tip": v.sourceSha256 }, spPin(v.sourceSha256)), el("span", { class: same ? "small faint" : "wb-err small", text: " " + t(same ? "spShaSame" : "spShaOther") })],
      [t("spCheckedAt"), spTime(now.at) + " · " + t(now.from === "compile" ? "spByCompile" : "spByCheck")],
    ];
    box.append(el("dl", { class: "ne-facts" }, ...facts.flatMap(([k, ...x]) => [el("dt", { text: k }), el("dd", null, ...x.filter(Boolean))])));
  }
  if (sp.unavailable) box.append(el("p", { class: "small sp-unavailable", role: "status", text: t("spUnavailable") }));
  else if (!c) box.append(el("p", { class: "small faint", text: sp.text.trim() ? t("spUnchecked") : t("spNothing") }));
  else if (!now) box.append(el("div", { class: "wb-stale sp-stale", role: "status" }, el("strong", { text: t("spStaleTitle") }), el("span", { text: t("spStale") })));
  if (c) box.append(spFindingList(c, !now));
  if (now && !now.ans.valid) box.append(el("p", { class: "small faint sp-first", text: t("spFirstBlock") }));
  if (sp.late) box.append(el("p", { class: "small faint wb-dropped", text: t("spLate_" + sp.late) }));
  if (sp.error) box.append(el("p", { class: "small wb-err sp-err", role: "status", text: t("spErrIn_" + sp.error.from, { w: spErrWord(sp.error.code) }) }));
  const row = el("div", { class: "wb-actions" });
  const busy = !!w.busy, hold = spCompileHold();
  row.append(el("button", { type: "button", class: now ? "btn-quiet" : "btn-primary", id: "sp-check", disabled: busy || !sp.text.trim(),
    onclick: () => spBusy("spec-check", spAskCheck) }, w.busy === "spec-check" ? t("spChecking") : c ? t("spCheckAgain") : t("spCheck")));
  if (!sp.unavailable) row.append(el("button", { type: "button", class: now && !hold && !spCompileNow() ? "btn-primary" : "btn-quiet", id: "sp-compile", disabled: busy || !!hold,
    onclick: () => spBusy("spec-compile", spCompileSpec) }, w.busy === "spec-compile" ? t("spCompiling") : spCompileNow() ? t("spCompileAgain") : t("spCompile")));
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
const spErrWord = c => (/^(spec_[a-z_]+|too_large|json)$/u.test(c) ? t("spErr_" + c) : wbErrorWord(c));
function spFindingList(c, stale) {
  const groups = ["block", "warn", "ok"].map(s => [s, c.ans.checks.filter(f => f.status === s)]).filter(([, l]) => l.length);
  const box = el("div", { class: "sp-findings" + (stale ? " stale" : "") });
  for (const [status, list] of groups) {
    const sev = status === "ok" ? "pass" : status;
    box.append(el("h4", { class: "ne-sum-k sp-k-" + sev, text: t("spGroupN_" + sev, { n: list.length }) }), el("ul", { class: "sp-list" }, ...list.map(f => {
      const s = spSuggest(f);
      return el("li", { class: "sp-f sp-f-" + sev },
        el("button", { type: "button", class: "sp-f-go", onclick: () => spLocate(f) }, spMark(sev),
          el("span", { class: "sp-f-w", text: spLabel(f) }),
          el("span", { class: "sp-f-at mono", text: spWhere(f) })),
        el("p", { class: "sp-f-fix small", "data-tip": s.tip }, s.main),
        s.extra ? el("p", { class: "sp-f-fix sp-core small", text: t("spCoreSays", { s: s.extra }) }) : null);
    })));
  }
  if (!groups.length) box.append(el("p", { class: "small faint", text: t("spNoFindings") }));
  return box;
}

// ---------- under it: what the compile wrote, and the output folder ----------
// After a compile of the text now: the source as kept (its path and fingerprint), the provenance record, the config
// and its fingerprint, the options in Core's order; then the output folder, which the person names here (a spec never
// names one), and the plan.
function spBuild() {
  const box = $("sp-build"), sp = spState(), w = wbState();
  if (!box) return;
  clear(box);
  if (!w.helper || sp.unavailable) { box.hidden = true; return; }
  box.hidden = false;
  const cmp = spCompileNow();
  box.append(el("h3", { class: "ne-sub ne-group", id: "sp-build-h", text: t("spBuildTitle") }));
  if (!cmp) {
    box.append(el("p", { class: "small faint", text: sp.compile ? t("spBuildStale") : t("spBuildNone") }));
    return;
  }
  const a = cmp.artifact, dir = a.configPath.replace(/[^/]*$/u, "");
  const file = (p, tip) => el("span", null, el("span", { class: "mono", text: p.startsWith(dir) ? p.slice(dir.length) : p, "data-tip": p }), tip ? el("span", { class: "faint", text: " · " + tip }) : null);
  const rows = [
    [t("spBuildDir"), el("span", { class: "mono sp-dir", text: dir })],
    [t("spBuildSource"), file(a.sourcePath, t("spBuildSourceV", { s: spPin(cmp.ans.sourceSha256), n: spBytesOf(sp.text).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB") }))],
    [t("spBuildProv"), file(a.provenancePath, t("spBuildProvV"))],
    [t("spBuildConfig"), file(a.configPath, null), el("span", { class: "faint" }, " · ", el("span", { class: "mono", "data-tip": a.configSha256, text: spPin(a.configSha256) }))],
  ];
  box.append(el("dl", { class: "ne-facts sp-built" }, ...rows.flatMap(([k, ...v]) => [el("dt", { text: k }), el("dd", null, ...v)])));
  // The options in Core's order, and the one the person adds.
  const out = sp.out.trim();
  const opts = el("ol", { class: "sp-opts mono", "aria-label": t("spOptsLabel") }, ...a.options.map(([k, v]) => el("li", null, el("span", { class: "sp-opt-k", text: "--" + k }), " ",
    el("span", { text: k === "config" ? v.slice(dir.length) : v, "data-tip": k === "config" ? v : null }))),
    el("li", { class: "sp-opt-own" }, el("span", { class: "sp-opt-k", text: "--out" }), " ", el("span", { text: out || "…" }), el("span", { class: "faint sp-opt-who", text: " " + t("spOptOwn") })));
  box.append(el("div", { class: "sp-opts-box" }, el("p", { class: "small faint", text: t("spOptsNote", { t: a.target }) }), opts));
  // The output folder: typed here; a change withdraws every confirmation (the form changed).
  const input = el("input", { type: "text", id: "sp-out", class: "mono sp-out", spellcheck: "false", autocomplete: "off", value: sp.out, placeholder: "runs/…", "aria-describedby": "sp-out-note",
    oninput: e => { sp.out = e.target.value; neTouch(); spBuildHold(); renderSpecLive(); } });
  const hint = cmp.batchId && spOutOk("runs/" + cmp.batchId) && out !== "runs/" + cmp.batchId ? el("button", { type: "button", class: "btn-quiet sp-out-hint",
    onclick: () => { sp.out = "runs/" + cmp.batchId; neTouch(); spBuild(); renderSpecLive(); const i = $("sp-out"); if (i) i.focus(); } }, t("spOutUse", { p: "runs/" + cmp.batchId })) : null;
  const hold = spPlanHold();
  box.append(el("div", { class: "sp-out-row" }, el("label", { for: "sp-out", class: "ne-k", text: t("spOut") }), el("div", { class: "sp-out-field" }, input, hint),
    el("p", { id: "sp-out-note", class: "small faint", text: t("spOutNote") })),
  el("div", { class: "wb-actions" }, el("button", { type: "button", class: "btn-primary", id: "sp-plan", disabled: !!w.busy || !!hold, onclick: () => spBusy("plan", spPlan) },
    w.busy === "plan" ? t("wbPlanning") : t("spPlan")), el("span", { class: "small faint sp-plan-hold", id: "sp-plan-hold", text: hold ? t("spPlanHold_" + hold) : "" })));
}
// The plan button and its reason, after a key in the output folder (the field keeps its focus).
function spBuildHold() {
  const b = $("sp-plan"), n = $("sp-plan-hold"), hold = spPlanHold();
  if (b) b.disabled = !!wbState().busy || !!hold;
  if (n) n.textContent = hold ? t("spPlanHold_" + hold) : "";
  const own = document.querySelector(".sp-opt-own > span:nth-child(2)");
  if (own) own.textContent = spState().out.trim() || "…";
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
  const replan = () => spPlan();
  const resumePlan = () => spPlan({ stay: true });
  const kids = [wbPlanPlate(entry, { pick: false, note: spPlanNote(found), empty: spEmptyPlan(), replan, resumePlan, hold })];
  if (plan) {
    const money = wbMoneyPlate(plan);
    if (!found.current) money.classList.add("ne-old");
    kids.push(money, neConfirmPlate({ mode: "import", config: null }, found, { cfg: null, items: [spLineage(entry)], stale: t("spHoldStale") }),
      wbProgressPlate(plan, { n: 5, hold, entry, form: spFormNow, replan, resumePlan, confirmHere: false }));
  }
  wbKeep(live, () => clear(live).append(...kids));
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
// Plate II's note: which spec and compiled config this plan comes from, and whether the text is still that one.
function spPlanNote(found) {
  if (!found) return null;
  const s = found.entry.spec;
  const from = el("p", { class: "ne-found small sp-from-note" }, t("spPlanNote", { s: spPin(s.sourceSha256), c: spShortPath(s.configPath), o: s.out }));
  if (found.current) return from;
  return el("div", { class: "wb-stale ne-stale", role: "status" }, el("strong", { text: t("spStaleTitle") }), el("span", { text: t("spPlanStale") }));
}
// Plate IV's extra line: where the plan comes from, to tick like the others: the spec as read (its fingerprint, where
// it came from), the config Core compiled from it (and its fingerprint), and the cases it names.
function spLineage(entry) {
  const s = entry.spec;
  const from = s.how === "file" ? t(s.edited ? "spFromFileEdited" : "spFromFile", { f: s.name }) : t("spFromPaste");
  const cases = (s.cases || []).map(c => c.id + "@" + c.version + " #" + String(c.contentHash).slice(7, 15)).join(", ") || "—";
  return ["source", t("spRevSource"), [t("spRevSourceV", { s: spPin(s.sourceSha256), f: from }), t("spRevCompiled", { c: spShortPath(s.configPath), h: spPin(s.configSha) }),
    t("spRevCases", { c: cases })], null];
}
