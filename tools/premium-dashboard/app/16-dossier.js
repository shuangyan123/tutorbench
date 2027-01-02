// Observatory, part 16 of 24: The research dossier (OBS-002 B-2). One evaluation in seven chapters, I Conclusion to
// VII Export, built from what its files hold and drawn mostly by the views that already exist (the tutors plate, the
// card spread, the conversation list, Run checks, the calibration and probe plates, the other evaluations' plates),
// read for this one evaluation only. The chapters are listed in the rail under Evaluations; the dashes at the right
// edge stay the plates of the chapter on screen.
//
// Scope: a dossier reads its own batch and nothing else. Filters, list tabs and picks are kept per dossier, apart from
// the views outside any dossier and from every other dossier, so nothing chosen in one shows up in another.
// A chapter with nothing to show says what is missing and why; it never fills in, guesses or scores.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, announce, calibPlate, calibRow, cardName, caseTalk, catalogueNow, catApplyHash, catDims, catEntry, catFigures,
  catWhen, closeDrawer, CLOTH, code, contextPlate, DOS, dossierCover, el, evalPlate, evidencePlate, evState, exportPack,
  findingsList, flowerMark, fmtInt, folderWord, foreignFolders, foundBlock, GLASS, headlineOf, healthPlate, hint, IN,
  isSpot, judgeAgreementBlock, langWord, latelyOpened, leafBed, M, MOTION, noteOpened, onlyUnjudged, p1Plate, plateHead,
  plateNo, purposeWord, render, replyList, resetNav, ruler, runParams, runParamsOut, scaleWord, setView, specPlate,
  spineMark, st, statusWord, studyPlate, systemWord, t, takeCover, techDetails, timeEl, titleSpan, tOr, tutorName, usd,
  wbClockOf, wbExecAttr, wbExecSaid, wbExecTip, wbState, whenShort, whenSpan, whyBlock, whyLine, whyShort */
/* exported gloss, placeWaiting, DOSSIER_SECS, chapterName, dossierEntry, dossierHash, dossierApplyHash, dossierMemoKey, dossierNumbers, dossierShow, goChapter, leaveDossier,
  openDossier, renderDossier, scopeReset, turnChapter, useScope */

// The existing plates a dossier can show. renderPage (app/02-core.js) draws each one only when its chapter shows it.
const DOSSIER_SECS = ["board", "turns", "tutor", "cards", "value", "trends", "attention", "runs", "ops", "calib", "calib-groups", "calib-rewrites", "calib-dev",
  "calib-review", "calib-agree", "calib-int", "calib-usage", "probe", "probe-detail"];
const NONE_BATCH = "\u0000";

// ---------- one scope per dossier ----------
// What the views read besides the data: filters, the list's tabs and search, picks. The views outside any dossier keep
// one set; each dossier keeps its own, made fresh from the dossier the first time it opens.
const NAV_KEYS = ["f", "runFilter", "limit", "calib", "calibSel", "probe", "probeSel", "callsOpen", "valueAxis", "qAllChecks"];
const SCOPE = { key: "views", saved: new Map() };
const scopeKeyNow = () => (st.view === "dossier" && st.dossier ? "d:" + st.dossier.id : "views");
const navSnapshot = () => Object.fromEntries(NAV_KEYS.map(k => [k, st[k]]));
const navRestore = o => { for (const k of NAV_KEYS) st[k] = o[k]; };
function dossierNav(e) {
  const runs = e && e.batchId ? st.dataset.runs.filter(r => r.batchId === e.batchId) : [];
  return {
    // The batch's own runs, under the judge configuration they used first, every card version and language: the
    // dossier is the batch as it ran, not the folder's newest cards.
    f: { batch: e && e.batchId ? e.batchId : NONE_BATCH, version: DOS.batchJudgeVersions(runs)[0] || null, lang: "all", cards: "all", tutor: "all", card: "all" },
    runFilter: { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, limit: 100,
    calib: e ? e.batchId : null, calibSel: null, probe: e ? e.batchId : null, probeSel: null, callsOpen: e ? e.batchId : null,
    valueAxis: null, qAllChecks: false,
  };
}
// Called before anything reads the filters: when the place on screen changed scope, the old scope's state is kept and
// the new one's put back (or made fresh).
function useScope() {
  const key = scopeKeyNow();
  if (key === SCOPE.key) return false;
  SCOPE.saved.set(SCOPE.key, navSnapshot());
  const kept = SCOPE.saved.get(key);
  if (kept) navRestore(kept);
  else if (key === "views") resetNav();
  else navRestore(dossierNav(dossierEntry()));
  SCOPE.key = key;
  return true;
}
// A new load, or a link that names the whole state: every kept scope is dropped.
function scopeReset() { SCOPE.saved.clear(); SCOPE.key = "views"; }
const dossierEntry = () => (st.dossier ? catEntry(st.dossier.id) : null);
// Leaves the dossier for another view, so what is set next is set on the views outside it.
function leaveDossier(view) {
  if (st.view !== "dossier" && st.view !== "catalogue") return;
  st.view = view || "desk";
  useScope();
}

// ---------- going there ----------
// from, when the dossier is opened from a run's line ({ from: "run", out, batchId }) or from an execution in the
// workbench's history ({ from: "exec", out, batchId, inv, i, said }): its head then says first that it is the batch's
// cumulative dossier and not that run's or that execution's result (N9-B).
function openDossier(id, ch, from) {
  const e = catEntry(id);
  if (!e) return;
  if (!$("drawer").hidden) closeDrawer();
  st.view = "dossier";
  st.dossier = { id: e.id, ch: DOS.CHAPTERS.includes(ch) ? ch : "conclusion" };
  st.dossierFrom = from ? { ...from, id: e.id } : null;
  latelyOpened(e.id); noteOpened("dossier", e.id);
  render();
  announce(t("dosOpened", { e: e.title, c: chapterName(st.dossier.ch) }));
  $("view-title").focus({ preventScroll: true });
}
function goChapter(ch) {
  if (!st.dossier || !DOS.CHAPTERS.includes(ch)) return;
  if (!$("drawer").hidden) closeDrawer();
  st.dossier.ch = ch;
  render();
  announce(t("viewNow", { v: chapterName(ch) }));
}
// The same as a leaf of the dossier turned from its spine: forward it swings away, back it comes down again.
function turnChapter(ch, after) {
  if (!st.dossier || !DOS.CHAPTERS.includes(ch) || ch === st.dossier.ch) return;
  MOTION.leaf(DOS.CHAPTERS.indexOf(ch) > DOS.CHAPTERS.indexOf(st.dossier.ch), () => { goChapter(ch); if (after) after(); });
}
// The arrow keys turn the chapters where nothing else on the page has a use for them.
document.addEventListener("keydown", e => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!by || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || st.view !== "dossier" || !st.dossier || !$("drawer").hidden || !$("find").hidden || !$("settings").hidden || !$("keys").hidden) return;
  const at = e.target.closest ? e.target.closest("input, textarea, select, [contenteditable], [role=slider], [role=tab], [role=radio], [role=dialog], .scroll-x[tabindex]") : null;
  const ch = at ? null : DOS.CHAPTERS[DOS.CHAPTERS.indexOf(st.dossier.ch) + by];
  if (ch) { e.preventDefault(); turnChapter(ch); }
});
const chapterName = ch => DOS.ROMAN[DOS.CHAPTERS.indexOf(ch)] + " · " + t("ch_" + ch);
// Each chapter of each dossier keeps its own scroll position (app/14-shell.js).
const dossierMemoKey = () => (st.view === "dossier" && st.dossier ? "dossier|" + st.dossier.id + "|" + st.dossier.ch : null);

// ---------- which plates each chapter shows ----------
// lead: plates made here; secs: existing plates, read for this batch. A calibration or probe plate is used only when
// the batch file is loaded and of that kind (those plates fall back to another batch otherwise).
function chapterPlan(e) {
  const ch = st.dossier.ch;
  // Chapter VII of any dossier ends with the research context pack, which belongs to the checkout, not to the batch.
  if (e.system !== "premium") return { lead: ch === "export" ? [instChapter, contextPlate] : [instChapter], secs: [] };
  const d = st.dataset, id = e.batchId, recs = e.has.records;
  const probe = recs && M.probeBatches(d).some(b => b.batchId === id);
  const calib = recs && !probe && M.calibrationBatches(d).some(b => b.batchId === id);
  const ops = e.has.batchFile;
  switch (ch) {
    // An unknown purpose gets no tutor board: its records are counted, not read as a tutor evaluation (R01).
    // I ends with the study record, imported here and checked by Core (B8-B on B8-A, P-5): the conclusion and the plants are
    // read first; II ends with Core's spec check; V adds the student calibration link and its boundary (P-6).
    case "conclusion": return { lead: [conclusionPlate], tail: [studyPlate], secs: !recs ? [] : probe ? ["probe"] : calib ? ["calib"] : e.purpose.cls === "unknown" ? [] : ["board"] };
    case "protocol": return { lead: [protocolPlate, specPlate], secs: [] };
    case "diagnostics": return { lead: recs ? [] : [emptyPlate], secs: !recs ? [] : probe ? ["probe-detail"] : calib ? ["calib-groups", "calib-rewrites", "calib-dev"] : ["turns", "cards", "value", "attention"] };
    case "evidence": return { lead: recs ? [] : [emptyPlate], secs: recs ? ["runs"] : [] };
    case "reliability": return { lead: [reliabilityPlate, calibPlate], secs: recs && (calib || probe) ? ["calib-review", "calib-agree", "calib-int"] : [] };
    case "execution": return { lead: [executionPlate], secs: [...(ops ? ["ops"] : []), ...(recs && (calib || probe) ? ["calib-usage"] : [])] };
    // VII: the packs to share by tier (OBS-002 B6-B), the full review pack for this computer as it was, the context pack.
    default: return { lead: [evidencePlate, exportPlate, contextPlate], secs: [] };
  }
}
// The show map for renderPage: the dossier's own containers, and the existing plates its chapter uses.
function dossierShow() {
  const e = dossierEntry(), out = { dossier: !!e, "dossier-foot": !!e };
  for (const id of DOSSIER_SECS) out[id] = false;
  if (!e) return out;
  for (const id of chapterPlan(e).secs) out[id] = true;
  return out;
}

// ---------- the page ----------
function renderDossier(vs) {
  const e = dossierEntry(), box = $("dossier");
  if (!e) return;
  box.append(dossierHead(e, vs));
  const plan = chapterPlan(e);
  for (const make of plan.lead) { const n = make(e, vs); if (n) box.append(n); }
  for (const make of plan.tail || []) { const n = make(e, vs); if (n) $("dossier-foot").append(n); }
  renderFoot(e, vs);
}
// The diagnostics have an order of their own (look.css): the turns first, then what waits for a reader. The page is written
// in that order too, or the Tab key and a screen reader would go I, III, IV, II in Safari and Firefox.
function placeWaiting() {
  const plate = $("attention"), before = $(st.view === "dossier" && st.dossier && st.dossier.ch === "diagnostics" && !plate.classList.contains("clear") ? "turns" : "trends");
  if (before.nextElementSibling !== plate) before.after(plate);
}
// Every plate of the chapter numbered by the chapter: III.1, III.2, … (the views' own numbers belong to the views).
function dossierNumbers() {
  if (!st.dossier) return;
  const no = DOS.ROMAN[DOS.CHAPTERS.indexOf(st.dossier.ch)];
  let k = 0;
  for (const s of document.querySelectorAll("#plates section.sec")) {
    if (s.hidden || s.closest("[hidden]")) continue;
    const n = s.querySelector(":scope > .plate-head .plate-no, :scope > .plate-part > .plate-no");
    if (n) n.replaceWith(plateNo(no + "." + ++k));
  }
}

// What the dossier comes to, in one sentence, with the count of every outcome under its flower; each count opens those
// conversations. Counted by the page's own rules (premiumConclusion); a dossier that gives no such count says so, or shows
// the figures its catalogue line has.
function headVerdict(e, vs) {
  const cal = e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
  if (e.system !== "premium" || cal) return el("dl", { class: "cat-figs dos-figs" }, catFigures(e).map(([v, k]) => el("div", null, el("dd", { class: "num", text: v }), el("dt", { text: k }))));
  const C = DOS.premiumConclusion(vs, M), a = C.all;
  if (!e.has.records || C.undecidable || e.purpose.cls === "unknown") return el("p", { class: "dc-undecidable" }, el("strong", { text: t("dcUndecidable") }), " ", t(!e.has.records ? "dcNoRecords" : C.undecidable ? "dcNoScored" : "dcPurposeUnknown", { n: a.total }));
  const kinds = [["good", a.good], ["flawed", a.flawed], ["fail", a.fail], ["needs_review", a.needsReview]], [first] = headReasons(vs);
  return el("div", { class: "dos-verdict" }, el("p", { class: "dos-said", text: a.scored === 1 ? t("dosSaidOne", { v: t(a.good ? "good" : a.flawed ? "flawed" : "fail").toLowerCase() }) : t("dosSaid", { s: a.scored, g: a.good, f: a.flawed, x: a.fail }) }),
    el("ul", { class: "dos-tally" }, kinds.filter(([kind, n]) => n || kind === "good").map(([kind, n]) => el("li", null,
      el("button", { type: "button", class: "dos-count " + kind, disabled: n ? null : "", onclick: evidenceOf({ q: "state:" + kind }) }, flowerMark(kind === "needs_review" ? "bud" : kind, "dos-flower", Math.round(Math.max(58, Math.min(92, window.innerWidth * .035)))), el("span", { class: "num", text: fmtInt(n) }), el("span", { class: "dos-count-k", text: t(kind === "needs_review" ? "legendPending" : kind) }))))),
    first ? el("p", { class: "dos-first" }, el("span", { class: "faint", text: t("dosFirstReason") }), code(first[0]), el("span", { class: "faint", text: t("dosReasonN", { n: first[1] }) }), " ", toEvidence(t("dcSee"), { q: "reason:" + first[0] })) : null);
}
// The dossier's header, the same on every chapter: what it is, its four dimensions, how much, and what limits it. The first
// chapter has it whole, with the cover and what the dossier comes to beside it; from the second on it is a running head of
// the same words (look.css, .slim).
function dossierHead(e, vs) {
  const runs = e.batchId ? st.dataset.runs.filter(r => r.batchId === e.batchId) : [];
  const versions = DOS.batchJudgeVersions(runs);
  const dims = catDims(e);
  const dl = el("dl", { class: "dos-dims" }, dims.map(x => el("div", { class: "dos-dim dim-" + x.key + (x.elig ? " elig-" + x.elig : "") },
    el("dt", null, hint(el("span", { text: t("dosDim_" + x.key) }), t("dimTip_" + x.key))),
    el("dd", { class: "dv" + (x.stopped ? " stopped" : "") + (x.value ? "" : " faint"), text: x.value ? (x.stopped ? "✕ " : "") + x.value : "—" }),
    x.earlier ? el("dd", { class: "dn small", text: t("dosEarlierStop", { s: code(x.earlier) }) }) : null,
    el("dd", { class: "dn small faint", text: x.note }))));
  const facts = [scaleWord(e) + (e.scale.planned != null && e.scale.planned !== e.scale.n ? " / " + fmtInt(e.scale.planned) + " " + t("dosPlanned") : ""),
    e.scale.superseded ? t("dosSuperseded", { n: e.scale.superseded }) : null,
    e.at ? whenShort(e.at) : null].filter(Boolean);
  const who = e.who.length ? el("span", null, el("span", { class: "faint", text: t("catWho") + " " }), e.who.map(tutorName).join(", ")) : null;
  const judges = versions.length > 1 ? el("label", { class: "dos-judges", for: "dos-judges" }, t("fVersion"),
    el("select", { id: "dos-judges", onchange: ev => { st.f.version = ev.target.value; render(); } },
      versions.map(v => { const o = el("option", { value: v, text: v }); if (v === st.f.version) o.selected = true; return o; }))) : null;
  const slim = st.dossier.ch !== DOS.CHAPTERS[0], cover = slim ? null : closedCover(e);
  // The dossier's seven chapters stick out at its side, a tab each; a press turns to that chapter.
  const book = cover ? el("div", { class: "dos-book" }, el("nav", { class: "dos-tabs", "aria-label": t("dosChapters", { e: e.title }) }, DOS.chapterSupport(e).map(({ ch, no, level }, i) =>
    el("button", { type: "button", class: "dos-tag" + (level === "none" ? " empty" : ""), "aria-current": i ? null : "true", onclick: () => turnChapter(ch) }, el("span", { class: "no", text: no }), t("ch_" + ch)))), cover) : null;
  const top = [
    el("div", { class: "dos-crumb" },
      el("button", { type: "button", class: "link-btn dos-back", onclick: () => { if (cover) takeCover(e.id, boardRect(cover)); st.view = "catalogue"; render(); } }, "← " + t("dosBack")),
      el("span", { class: "dos-kicker", text: [systemWord(e), purposeWord(e)].filter(Boolean).join(" · ") })),
    el("p", { class: "dos-title" }, slim ? spineMark(e.system) : null, e.title),
    e.purpose.text ? el("p", { class: "dos-purpose", text: "“" + e.purpose.text + "”" }) : null,
    e.path ? el("p", { class: "dos-path mono faint small", text: e.path }) : null];
  const rest = [dl, el("p", { class: "dos-facts small" }, el("span", { text: facts.join(" · ") }), who ? [" ", who] : null, judges), relationsLine(e), limitsList(dossierLimits(e))];
  if (slim) {
    const open = !!st.dosMore, more = el("div", { class: "dos-more", id: "dos-more", hidden: !open }, rest), items = dossierLimits(e).filter(x => x.level === "warn" && x.key !== "limSynthetic");
    const b = el("button", { type: "button", class: "btn-quiet dos-more-b", "aria-expanded": String(open), "aria-controls": "dos-more", onclick: () => { st.dosMore = more.hidden; more.hidden = !st.dosMore; b.setAttribute("aria-expanded", String(st.dosMore)); b.firstChild.textContent = t(st.dosMore ? "dosLess" : "dosMore"); } }, el("span", { text: t(open ? "dosLess" : "dosMore") }), el("i", { class: "bc-chev", "aria-hidden": "true" }));
    const el1 = dims.find(x => x.key === "elig");
    return el("header", { class: "dos-head slim" }, el("div", { class: "dos-page" }, top, el("p", { class: "dos-when" }, el("span", { text: e.at ? whenShort(e.at) : "" }), el("span", { class: "dos-elig", text: el1.value || "" })), b),
      // What must be read before any figure is never folded away; here it stands under the name (the full list is behind the press).
      items.length ? el("p", { class: "dos-warns", text: items.map(x => x.text).join(" ") }) : null, more);
  }
  return el("header", { class: "dos-head" }, el("div", { class: "dos-page" }, top, headVerdict(e, vs)), book, el("div", { class: "dos-rest" }, rest));
}
// The dossier lies closed on the paper: its board (board-*.webp, one unit high for the whole of it) with the same label.
function closedCover(e) {
  return el("div", { class: "dos-board", "aria-hidden": "true", style: "--board:url(" + GLASS.BASE + "board-" + (CLOTH[e.system] || "pearl") + ".webp)" }, dossierCover(e, "div").querySelector(".cs-label"),
    e.eligibility.value === "synthetic" ? el("span", { class: "dos-stamp", "data-tip": t("limSynthetic") }, el("b", { text: t("dosStamp") }), el("span", { text: t("dosStampNot") })) : null);
}
// The place its picture in the catalogue (cover-*.webp, 900 px wide, the board 845 px of it) would take over the same board.
function boardRect(board) {
  const r = board.getBoundingClientRect(), k = r.width / 845;
  return r.width ? { left: r.left - 27 * k, top: r.top - 94 * k, width: 900 * k } : null;
}
function relationsLine(e) {
  if (!e.relations.length) return null;
  return el("p", { class: "dos-rel small" }, e.relations.flatMap((r, i) => {
    const targets = r.targets.filter(id => catEntry(id));
    return [i ? el("span", { class: "faint", text: " · " }) : null, el("span", { class: "faint", text: t("rel_" + r.kind) + " " }),
      ...(targets.length ? targets.flatMap((id, j) => [j ? ", " : "", el("button", { type: "button", class: "link-btn", onclick: () => openDossier(id) }, titleSpan(catEntry(id)))])
        : [el("span", { class: "mono", text: r.value })]),
      !targets.length && r.kind !== "derived" && r.kind !== "source" ? el("span", { class: "faint", text: " (" + t("relNotLoaded") + ")" }) : null];
  }));
}
// The reading problems that concern a dossier, placed by the keys the readers wrote (dossier.js, warningsFor).
const dossierWarnings = e => DOS.warningsFor(e, st.dataset.warnings, e.batchId ? st.dataset.runs.filter(r => r.batchId === e.batchId) : []);
// Each problem once, in the page's words; a shared one with what it names (a card version, a tutor prompt).
const warningWords = (ws, withDetail) => [...new Set(ws.map(w => code(w.code) + (withDetail ? " " + w.detail : "")))].join(" · ");
function warningsLine(W) {
  const out = [W.own.length ? warningWords(W.own) : null, W.shared.length ? t("drWarningsShared", { l: warningWords(W.shared, true) }) : null];
  const n = W.unassigned.length;
  if (n) out.push(t(W.own.length || W.shared.length ? "drWarningsPlus" : n === 1 ? "drWarningsUnassignedOne" : "drWarningsUnassigned", { n }));
  return { state: W.own.length || W.shared.length ? "issue" : W.unassigned.length ? "unknown" : "done", text: out.filter(Boolean).join(st.lang === "zh" ? "；" : "; ") || t("drWarningsNone") };
}
// What limits what this dossier can say, in order of weight. Shown on every chapter, never folded away. share: the
// limits as a pack to share states them (app/20-evidence.js): without how the dossier was opened, and with folders
// counted but never named.
function dossierLimits(e, share) {
  const out = [];
  const add = (level, key, vars) => out.push({ level, key, text: t(key, vars), vars: vars || {} });
  const list = xs => (share ? t("evNoFolderNames") : xs.join(st.lang === "zh" ? "、" : ", "));
  // Opened from a run or an execution: the batch's cumulative dossier, not the result of one execution, whose own
  // records are listed only in the workbench's execution history (N9-B).
  const from = !share && st.dossierFrom && st.dossierFrom.id === e.id ? st.dossierFrom : null;
  // The execution's attribution is read when the dossier is drawn, never carried over from the workbench: here the page
  // asks the helper nothing, so a receipt is this page's snapshot with the time it was read (R01).
  if (from && from.from === "exec") add("warn", "limFromExec", { b: e.batchId, i: from.i || "—", id: String(from.inv || "").slice(0, 8), a: deExecSaid(from.inv) });
  else if (from) add("warn", "limFromRun", { b: e.batchId });
  if (e.eligibility.value === "synthetic") add("warn", "limSynthetic");
  if (e.eligibility.value === "excluded") add("warn", "limDiagnostic");
  if (e.eligibility.value === "p2-not-eligible") add("warn", "limP2No");
  if (e.status.stopped) add("warn", "limStopped", { s: statusWord(e) });
  if (e.system === "premium" && e.purpose.cls === "unknown") add("warn", "limPurpose_" + e.purpose.unknown, { k: e.purpose.unknown === "conflict" ? e.purpose.kinds.join(" / ") : e.purpose.kind });
  // Reading problems: this dossier's own and shared ones, and those no reader could place, which are never "none".
  const W = dossierWarnings(e), mine = new Set([...W.own, ...W.shared].map(w => w.code + " " + w.detail)).size;
  if (mine) add("warn", mine === 1 ? "limWarningsOne" : "limWarnings", { n: mine });
  if (W.unassigned.length) add("note", W.unassigned.length === 1 ? "limWarningsUnassignedOne" : "limWarningsUnassigned", { n: W.unassigned.length });
  if (e.system === "premium") {
    if (!e.has.batchFile) add("warn", e.has.records ? "limNoBatch" : "limNoRecords");
    else if (!e.has.records) add("warn", "limNoRecords");
    if (e.scale.planned != null && e.has.records && e.scale.n - e.scale.superseded < e.scale.planned) add("warn", "limShort", { n: e.scale.n - e.scale.superseded, p: e.scale.planned });
    const runs = st.dataset.runs.filter(r => r.batchId === e.batchId), versions = DOS.batchJudgeVersions(runs);
    if (versions.length > 1) add("note", "limJudges", { v: st.f.version || versions[0], n: versions.length });
    const roots = st.files && st.files.batchRoots ? st.files.batchRoots.get(e.batchId) : null;
    if (roots && roots.size > 1) add("warn", "limFolders", { n: roots.size, f: list([...roots].map(folderWord)) });
    const away = awayEvidence(e.batchId);
    if (away.n) add("warn", "limElsewhere", { n: away.n, f: list(away.folders.map(folderWord)) });
  }
  // Not knowing whether the records may stand as evidence is a limit to read before any figure, not a footnote.
  if (e.eligibility.value === "unknown") add("warn", "limEligUnknown");
  return out;
}
// The content review and gate outputs that name a batch but were read only from folders its own files are not in
// (foreignFolders, app/02): listed as written, never counted as its evidence.
function awayEvidence(batchId) {
  const d = st.dataset, review = d.reviews ? d.reviews.get(batchId) : null;
  const gates = (d.gates || []).filter(g => g.machineVerdicts && Object.prototype.hasOwnProperty.call(g.machineVerdicts, batchId));
  const reviewAway = review ? foreignFolders(batchId, "review", review) : null;
  const rows = gates.map(g => ({ g, away: foreignFolders(batchId, "gate", g) }));
  const all = [reviewAway, ...rows.map(x => x.away)].filter(Boolean);
  return { review, reviewAway, gates: rows, n: all.length, folders: [...new Set(all.flat())] };
}
const langsOf = xs => (xs && xs.length ? xs.map(langWord).join(st.lang === "zh" ? "、" : ", ") : null);
// Notes on how a plate checks what it shows: what they come to in one line, and all of them on a press. A limit on the
// figures is never put in here (dossierLimits). On paper they are all laid out.
function gloss(key, lead, items) {
  const d = el("details", { class: "gloss", open: GLOSS_OPEN.has(key) }, el("summary", null, el("span", { class: "gloss-lead", text: lead }), " ", el("span", { class: "gloss-more", text: t("glossMore", { n: items.length }) })), limitsList(items.map(text => ({ level: "note", text }))));
  d.addEventListener("toggle", () => { if (d.open) GLOSS_OPEN.add(key); else GLOSS_OPEN.delete(key); });
  return d;
}
const GLOSS_OPEN = new Set();
const limitsList = items => (items.length ? el("ul", { class: "dos-limits" }, items.map(x => el("li", { class: "lim-" + x.level + (x.key === "limSynthetic" ? " lim-stamp" : ""), text: x.text }))) : null);
// The paper's lower right corner lifts off the next chapter: its name and, where the records say it in a line, what it
// found. The whole corner turns the page; the way back stays small, at the left.
function renderFoot(e, vs) {
  const i = DOS.CHAPTERS.indexOf(st.dossier.ch), prev = DOS.CHAPTERS[i - 1], next = DOS.CHAPTERS[i + 1], gist = next ? chapterGist(next, e, vs) : null;
  $("dossier-foot").append(el("nav", { class: "dos-foot", "aria-label": t("dosChapters", { e: e.title }) },
    prev ? el("button", { type: "button", class: "dos-step prev", onclick: () => turnChapter(prev) }, "← ", el("span", { class: "dos-step-k", text: t("dosPrev") + " " }), chapterName(prev)) : el("span"),
    next ? el("button", { type: "button", class: "dos-step next", onclick: () => turnChapter(next) }, el("span", { class: "dos-curl", "aria-hidden": "true" }),
      el("span", { class: "dos-step-k", text: t("dosNext") + " " }), el("span", { class: "dos-step-t", text: chapterName(next) }), gist ? el("span", { class: "dos-step-g", text: gist }) : null) : onwardStep(e)));
}
// After the last chapter the corner turns to the next dossier of the catalogue, the one before this in time; behind the oldest
// it leads back to the catalogue.
function onwardStep(e) {
  const list = catalogueNow().entries, on = list[list.findIndex(x => x.id === e.id) + 1] || null;
  return el("button", { type: "button", class: "dos-step onward", onclick: () => { if (on) { openDossier(on.id, "conclusion"); return; } st.view = "catalogue"; render(); } }, el("span", { class: "dos-curl", "aria-hidden": "true" }),
    el("span", { class: "dos-step-k", text: t(on ? "dosOnward" : "dosOnwardLast") + " " }), el("span", { class: "dos-step-t", text: on ? cardName(on.title) : t("dosBack") }),
    on ? el("span", { class: "dos-step-g", text: [systemWord(on), purposeWord(on), on.at ? catWhen(on.at).replace(/[,\s]*\d\d:\d\d$/u, "") : null].filter(Boolean).join(" · ") }) : null);
}
// One line on what a chapter holds, from the same rows the chapter itself draws; nothing where no such line exists.
function chapterGist(ch, e, vs) {
  if (e.system !== "premium") return null;
  if (ch === "export") return t("dosGist_export");
  if (ch === "protocol") { const { rows, b, recs } = protocolRows(e, vs), n = rows.filter(r => differs(r[5], r[6])).length; return !b || !recs.length ? null : n ? t(n === 1 ? "dpLeadOne" : "dpLead", { n }) : t("dpLeadSame"); }
  if (!e.has.records) return null;
  if (ch === "evidence") return t("dosGist_evidence", { n: fmtInt(vs.length) });
  if (ch === "reliability") { const { rows } = reliabilityRows(e, vs); return t("dosGist_reliability", { n: rows.length, d: rows.filter(r => r[1] === "done" || r[1] === "self").length }); }
  if (ch === "execution") { const b = st.dataset.batches.find(x => x.batchId === e.batchId), bi = b ? M.batchInfo(b) : null; return bi && bi.planned != null && typeof bi.spentUsd === "number" ? t("dosGist_execution", { n: fmtInt(vs.length), p: fmtInt(bi.planned), u: usd(bi.spentUsd) }) : null; }
  if (ch !== "diagnostics" || e.purpose.cls === "unknown" || /^calibration/u.test(e.purpose.kind || "")) return null;
  const pending = vs.filter(v => v.state === "needs_review").length, spot = vs.filter(isSpot).length;
  return pending || spot ? t("dosGist_diagnostics", { n: pending, m: spot }) : t("nothingPending");
}

// ---------- the chapters' own plates ----------
const plate = (key, title, about) => {
  const sec = el("section", { class: "sec dos-plate", id: "dos-" + key, "aria-labelledby": "dos-" + key + "-title" });
  sec.append(plateHead("·", "dos-" + key + "-title", title, null, about || null));
  return sec;
};
const faintDash = () => el("span", { class: "faint", text: "—" });
const dosList = xs => (xs && xs.length ? xs.join(", ") : null);
function emptyPlate(e) {
  const sec = plate("empty", t("dosEmptyTitle"));
  sec.append(el("p", { class: "empty-note", text: t(e.has.batchFile ? "dosEmptyBatchOnly" : e.has.plan ? "dosEmptyPlanOnly" : "dosEmptyProgressOnly") }));
  return sec;
}

// I. What the batch's records support, how far they reach, and what they cannot say.
function conclusionPlate(e, vs) {
  const sec = plate("conclusion", t("dcTitle"), t("dcAbout"));
  if (!e.has.records) { sec.append(el("p", { class: "dc-undecidable" }, el("strong", { text: t("dcUndecidable") }), " ", t("dcNoRecords"))); return sec; }
  const C = DOS.premiumConclusion(vs, M), a = C.all;
  const cal = e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
  // The reach: what the counted runs cover. Each number is the records', under one judge configuration.
  sec.append(el("dl", { class: "dc-reach" },
    reach(t("dcTutors"), String(C.tutors.length)), reach(t("dcCards"), String(C.cards.length), dosList(C.cards)),
    reach(t("dcLangs"), C.langs.length ? langsOf(C.langs) : "—"), reach(t("dcRepeats"), C.repeats == null ? "—" : String(C.repeats)),
    // Of several judge configurations the one in use is picked over the plate, on the dossier's front: not said twice.
    C.judgeVersions.length > 1 ? null : reach(t("dcJudges"), st.f.version || "—")));
  if (cal) {
    sec.append(el("p", { class: "dc-lead", text: t("dcCalibration") }));
  } else if (e.purpose.cls === "unknown") {
    sec.append(el("p", { class: "dc-undecidable" }, el("strong", { text: t("dcUndecidable") }), " ", t("dcPurposeUnknown")));
  } else if (C.undecidable) {
    sec.append(el("p", { class: "dc-undecidable" }, el("strong", { text: t("dcUndecidable") }), " ", t("dcNoScored", { n: a.total })));
  }
  // What came out of the counted ones stands on the dossier's front, right above; here is only what the front does not say.
  // The denominator, whole: what counted and why the rest did not. Each line opens those very conversations.
  const ev = vs.filter(v => !M.NOT_EVALUATION.includes(v.state));
  const lines = [
    ["scored", a.scored, t("dcCounted")], ["needs_review", a.needsReview, t("dcNeedsReview")], ["unscorable", a.error + a.studentInvalid, t("dcUnscorable")],
    ["other_version", a.otherVersion, t("dcOtherVersion")], ["superseded", a.superseded, t("dcSuperseded")], ["calibration", a.calibration, t("dcCalibrationRuns")],
  ].filter(([, n], i) => n || i === 0);
  sec.append(el("div", { class: "dc-cols" },
    el("div", { class: "dc-block" }, el("h3", { text: t("dcDenominator", { n: a.total }) }),
      el("table", { class: "aligned dc-table" }, el("tbody", null, lines.map(([state, n, label]) => el("tr", null,
        el("th", { scope: "row", text: label }), el("td", { class: "num", text: fmtInt(n) }),
        el("td", null, n ? toEvidence(t("dcSee"), { state }) : null)))))),
    findingsBlock(ev),
    el("div", { class: "dc-block dc-not" }, el("h3", { text: t("dcNotTitle") }), limitsList([
      { level: "note", text: t("dcNotLearning") },
      { level: "note", text: t("dcOnlyBatch") },
      C.cards.length > new Set(C.cards.map(c => c.split("@")[0])).size ? { level: "warn", text: t("dcCardVersions") } : null,
    ].filter(Boolean)))));
  return sec;
}
// The whole line of such a table opens its conversations; the word comes up with the hand on it.
document.addEventListener("click", ev => {
  const tr = ev.target.closest && ev.target.closest("table.dc-table tr"), b = tr && !ev.target.closest("button, a") && tr.querySelector(".dc-go");
  if (b && !String(window.getSelection() || "")) b.click();
});
const reach = (k, v, tip) => el("div", null, el("dt", { text: k }), el("dd", { class: "num" }, tip ? hint(el("span", { text: v }), tip) : v));
// A way from a finding to the conversations behind it: the evidence chapter, its list narrowed to them.
function toEvidence(label, filter) { return el("button", { type: "button", class: "link-btn dc-go", onclick: evidenceOf(filter) }, label); }
const evidenceOf = filter => () => {
  Object.assign(st.runFilter, { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, filter);
  st.limit = 100;
  goChapter("evidence");
  // The narrowed list, not the dossier's header, is what was asked for: it comes to the top of the window (under the
  // bar) and takes the focus, so the keyboard and a screen reader carry on from the conversations.
  const list = $("runs");
  if (list && !list.hidden) {
    window.scrollTo(0, Math.max(0, Math.round(list.getBoundingClientRect().top + window.scrollY - $("bar").offsetHeight)));
    if (!list.hasAttribute("tabindex")) list.setAttribute("tabindex", "-1");
    list.focus({ preventScroll: true });
  }
};
// The findings the records state outright: the rule reasons of failed or flawed runs, split panels, runs waiting for a
// reviewer. Counted, never weighed; each opens its conversations.
function headReasons(vs) {
  const reasons = new Map();
  for (const v of vs) if (v.state === "scored" && v.verdict !== "good") for (const r of v.reasons) reasons.set(r, (reasons.get(r) || 0) + 1);
  return [...reasons].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function findingsBlock(ev) {
  const top = headReasons(ev).slice(0, 6);
  const split = ev.filter(v => v.disagreements.length).length;
  const rows = [
    ...top.map(([r, n]) => [code(r), n, { q: "reason:" + r }]),
    split ? [t("dcSplit"), split, { disagree: true }] : null,
  ].filter(Boolean);
  return el("div", { class: "dc-block" }, el("h3", { text: t("dcFindings") }),
    rows.length ? el("table", { class: "aligned dc-table" }, el("tbody", null, rows.map(([label, n, filter]) => el("tr", null,
      el("th", { scope: "row", text: label }), el("td", { class: "num", text: fmtInt(n) }), el("td", null, toEvidence(t("dcSee"), filter))))))
      : el("p", { class: "small muted", text: t("dcNoFindings") }),
    el("p", { class: "small faint", text: t("dcFindingsRule") }));
}

// II. The configuration the batch file planned beside what the records ran with. A difference is shown, never mended.
function protocolRows(e, vs) {
  const d = st.dataset, b = d.batches.find(x => x.batchId === e.batchId) || null, bi = b ? M.batchInfo(b) : null;
  const plans = st.wb ? st.wb.plans.filter(p => p.plan && p.plan.batchId === e.batchId) : [];
  const p = plans.length ? plans[plans.length - 1].plan : null;
  const recs = vs.map(v => v.record);
  const uniq = xs => [...new Set(xs.filter(x => x != null && x !== ""))];
  const model = x => (x ? [tutorName(x.label || x.id), x.pinnedVersion || x.requestedModel].filter(Boolean).join(" · ") : null);
  const cardsOf = list => uniq((list || []).map(c => c && c.id + "@" + c.version)), named = xs => dosList(xs.map(cardName));
  const modeText = m => (m ? (t("mode_" + m) === "mode_" + m ? m : t("mode_" + m)) : null);
  const rows = [
    // Each row: what is shown in each column, then what is compared (the same kind of value on both sides: a model's
    // pinned version against the version the provider reported, a judge configuration's version against the versions
    // the scorings name). Only a real difference in the compared values is marked.
    ["dpMode", modeText(p && p.mode), modeText(b && b.mode), null, "dpModeTip"],
    ["dpCards", named(cardsOf(p && p.cards)), named(cardsOf(b && b.cards)), named(uniq(recs.map(r => r.card.id + "@" + r.card.version))), null,
      cardsOf(b && b.cards), uniq(recs.map(r => r.card.id + "@" + r.card.version))],
    ["dpLangs", langsOf(p && p.languages), langsOf(b && b.languages), langsOf(uniq(recs.map(r => r.card.lang))), null, b && b.languages, uniq(recs.map(r => r.card.lang))],
    ["dpRepeats", p && p.repeats, b && b.repeats, recs.length ? Math.max(...recs.map(r => (r.repeat && Number.isInteger(r.repeat.index) ? r.repeat.index : 0))) : null, "dpRepeatsTip"],
    ["dpTutors", dosList((p && p.tutors || []).map(model)), dosList((b && b.tutors || []).map(model)),
      dosList(uniq(recs.map(r => [tutorName(r.tutor.label || r.tutor.id), r.tutor.resolvedModel || r.tutor.pinnedVersion].filter(Boolean).join(" · ")))), null,
      (b && b.tutors || []).map(x => x && (x.label || x.id)), uniq(recs.map(r => r.tutor.label || r.tutor.id))],
    ["dpStudent", p && p.student ? model(p.student) : null, b && b.student ? model(b.student) : null, dosList(uniq(recs.map(r => r.student && (r.student.resolvedModel || r.student.requestedModel)))), null,
      b && b.student ? [b.student.pinnedVersion || b.student.requestedModel] : null, uniq(recs.map(r => r.student && (r.student.resolvedModel || r.student.pinnedVersion || r.student.requestedModel)))],
    ["dpJudges", p && p.judges ? dosList(p.judges.map(model)) : null, b ? [b.judgeConfigVersion, dosList((b.judges || []).map(model))].filter(Boolean).join(" · ") || null : null,
      dosList(uniq(vs.map(v => v.judgeVersion))), null, b && b.judgeConfigVersion ? [b.judgeConfigVersion] : null, uniq(vs.map(v => v.judgeVersion))],
    ["dpRules", null, dosList(uniq((b && b.cards || []).map(c => c && c.rulesVersion))), dosList(uniq(recs.map(r => r.card.rulesVersion))), null,
      uniq((b && b.cards || []).map(c => c && c.rulesVersion)), uniq(recs.map(r => r.card.rulesVersion))],
    // The plan's budget and hard cap as Core wrote them (WB.budgetLine reads the same fields); its cost envelope is an
    // estimate for the positions still to run, so it stays on the workbench and is not set beside a spend here.
    ["dpBudget", p && p.budget && typeof p.budget.budgetUsd === "number" ? usd(p.budget.budgetUsd) + (typeof p.budget.hardCapUsd === "number" ? " · " + t("btCap") + " " + usd(p.budget.hardCapUsd) : "") : null,
      bi && typeof bi.budgetUsd === "number" ? usd(bi.budgetUsd) + (typeof bi.hardCapUsd === "number" ? " · " + t("btCap") + " " + usd(bi.hardCapUsd) : "") : null,
      bi && typeof bi.spentUsd === "number" ? usd(bi.spentUsd) + (bi.reconciled.length ? " · " + t("dpReconciled", { u: bi.reconciled.map(r => r.provider + " " + usd(r.actualUsd)).join(", ") }) : "") : null, "dpBudgetTip"],
    ["dpRuns", p && p.counts && Number.isSafeInteger(p.counts.jobs) ? p.counts.jobs : null, bi ? bi.planned : null, recs.length ? recs.length : null, null,
      bi && bi.planned != null ? [String(bi.planned)] : null, recs.length ? [String(recs.length - recs.filter(r => (d.supersededBy || {})[r.runId]).length)] : null],
    ["dpWhen", null, b && b.createdAt ? whenShort(b.createdAt) : null, recs.length ? whenSpan(...(all => [all[0], all.at(-1)])(recs.map(r => r.createdAt).sort())) : null],
  ];
  return { rows, p, b, recs, plans };
}
// A list breaks between its items, never inside a name.
const inWhole = (said, mark) => { const xs = said.split(/, |、/u), gap = said.includes(", ") ? ", " : "、"; return xs.flatMap((x, i) => (i < xs.length - 1 ? [el("span", { class: "whole", text: x + gap.trim() }), gap.slice(1)] : [el("span", { class: "whole" }, x, mark)])); };
const dpSet = xs => [...new Set((xs || []).filter(x => x != null && x !== ""))].map(String).sort();
const differs = (a, c) => { const x = dpSet(a), y = dpSet(c); return x.length > 0 && y.length > 0 && !(x.length === y.length && x.every((v, i) => v === y[i])); };
function protocolPlate(e, vs) {
  const sec = plate("protocol", t("dpTitle"), t("dpAbout")), { rows, p, b, recs, plans } = protocolRows(e, vs), uniq = dpSet;
  const cols = [p ? "dpColPlan" : null, "dpColBatch", "dpColRecords"].filter(Boolean);
  const cell = (v, col, diff) => el("td", { class: diff ? "dp-diff" : null, "data-col": t(col) }, v == null || v === "" ? faintDash() : el("span", null, ...inWhole(String(v), diff ? el("span", { class: "dp-mark", "data-tip": t("dpDiffers"), tabindex: "0", "aria-label": t("dpDiffers"), text: " ≠" }) : null)));
  // What differs stands first, large; what was carried out as planned is one sentence and, beside the tag, where there is
  // room, a table under it (a press folds it away, or on a narrow window lays it out): a value that is the same on every side is written once, across the columns.
  const line = ([k, pv, bv, rv, tip, bc, rc]) => {
    const th = el("th", { scope: "row", text: t(k) }), one = (!!bc && !!rc && !differs(bc, rc) && uniq(bc).length > 0 && uniq(rc).length > 0) || (bv != null && rv != null && String(bv) === String(rv));
    return el("tr", { class: one ? "dp-one" : null }, tip ? hint(th, t(tip)) : th, one ? el("td", { colspan: String(cols.length) }, el("span", null, ...inWhole(String(rv ?? bv))), p && pv != null && pv !== "" && String(pv) !== String(bv) && String(pv) !== String(rv) ? el("span", { class: "faint", text: " · " + t("dpInPlan", { v: pv }) }) : null)
      : [p ? cell(pv, "dpColPlan") : null, cell(bv, "dpColBatch"), cell(rv, "dpColRecords", differs(bc, rc))]);
  };
  const table = (list, cls) => el("div", { class: "scroll-x" }, el("table", { class: "aligned dp-table" + cls },
    el("thead", null, el("tr", null, el("th", { scope: "col", text: t("dpColItem") }), cols.map(c => el("th", { scope: "col", text: t(c) })))), el("tbody", null, list.map(line))));
  const other = rows.filter(r => differs(r[5], r[6])), rest = rows.filter(r => !other.includes(r)), same = rest.filter(r => r[5] && r[6] && uniq(r[5]).length && uniq(r[6]).length);
  const slipOf = routeSlip(e, vs, b, rows);
  if (slipOf) sec.append(slipOf);
  if (b && recs.length) sec.append(el("p", { class: "dc-lead dp-lead", text: other.length ? t(other.length === 1 ? "dpLeadOne" : "dpLead", { n: other.length }) : t("dpLeadSame") }));
  if (other.length) sec.append(table(other, " dp-other"));
  if (b && recs.length) sec.append(el("details", { class: "dp-rest", open: (st.dpOpen ?? window.innerWidth >= 1200) ? true : null }, el("summary", { onclick: e2 => { st.dpOpen = !e2.currentTarget.parentNode.open; } }, el("span", { text: t("dpRest", { n: same.length }) }), " ",
    el("span", { class: "faint", text: same.map(r => t(r[0])).join(st.lang === "zh" ? "、" : ", ") })), table(rest, "")));
  else sec.append(table(rest, ""));
  if (!b) sec.append(el("p", { class: "plate-warn", text: t("dpNoBatch") }));
  sec.append(el("p", { class: "small faint", text: t("dpRule") }));
  // Identifiers that change no reading: commit, tape, configuration hash, plan file.
  const tech = [b && b.gitCommit ? ["gitCommit", b.gitCommit] : null, b && b.tapeHash ? ["tapeHash", b.tapeHash] : null,
    p && p.configSha256 ? ["configSha256", p.configSha256] : null, plans.length ? [t("dpPlanFile"), plans[plans.length - 1].path] : null].filter(Boolean);
  if (tech.length) sec.append(techDetails("dos-protocol", el("dl", { class: "dp-tech" }, tech.map(([k, v]) => el("div", null, el("dt", { text: k }), el("dd", { class: "mono", text: v }))))));
  // The tag stands beside as many rows as the chapter has: a row more would be a gap below them.
  if (slipOf) slipOf.style.setProperty("--rows", String(sec.childElementCount - 1));
  return sec;
}

// What each conversation went through, on a tag tied to the chapter: the cards, the student, the tutors, the judges, and how
// many came out. Where the records differ from the batch file the station says so.
function routeSlip(e, vs, b, rows) {
  const recs = vs.map(v => v.record);
  if (!recs.length) return null;
  const uniq = xs => [...new Set(xs.filter(x => x != null && x !== ""))], off = k => { const r = rows.find(x => x[0] === k); return !!r && differs(r[5], r[6]); };
  const cards = uniq(recs.map(r => r.card.id)).map(cardName), langs = uniq(recs.map(r => r.card.lang)), tutors = uniq(recs.map(r => r.tutor.label || r.tutor.id)).map(tutorName), student = uniq(recs.map(r => r.student && (r.student.resolvedModel || r.student.requestedModel)));
  const judges = b && b.judges ? b.judges.length : 0, reps = Math.max(0, ...recs.map(r => (r.repeat && Number.isInteger(r.repeat.index) ? r.repeat.index : 0))), versions = uniq(vs.map(v => v.judgeVersion)), few = xs => xs.slice(0, 4).join(st.lang === "zh" ? "、" : ", ") + (xs.length > 4 ? " +" + (xs.length - 4) : "");
  const stops = [["dpCards", cards.length, few(cards)], ["rsTimes", null, t(reps > 1 ? "rsTimesN" : "rsTimes1", { l: langsOf(langs), n: reps })], ["dpStudent", null, few(student)], ["dpTutors", tutors.length, few(tutors)], ["dpJudges", judges || null, few(versions)], ["rsOut", recs.length, t("rsOutIs")]];
  return el("figure", { class: "route", "aria-label": t("rsTitle") }, el("figcaption", null, el("span", { text: t("rsTitle") }), el("b", { class: "mono", text: e.batchId })),
    el("ol", null, stops.filter(([, n, said]) => n != null || said).map(([k, n, said]) => el("li", { class: (off(k) ? "off" : "") + (k === "rsOut" ? " out" : "") }, el("span", { class: "rs-k", text: t(k) }), n == null ? null : el("b", { class: "num", text: fmtInt(n) }), el("span", { class: "rs-said", text: said }), off(k) ? el("em", { text: t("rsOff") }) : null))));
}

// V. Every check that bears on how far the result can be trusted, with whether it was done here. A check that was not
// run is named as not run, never as passed.
function reliabilityRows(e, vs) {
  const ev = vs.filter(v => !M.NOT_EVALUATION.includes(v.state) && v.state !== "other_version");
  const ja = M.judgeAgreement(vs), sum = M.disagreementSummary(ev);
  const invalid = vs.reduce((n, v) => n + v.judgeErrors.length, 0);
  const warns = warningsLine(dossierWarnings(e)), calib = calibRow(e);
  // A review or gate output read only from another folder is named with its folder and never counted as done here.
  const away = awayEvidence(e.batchId), review = away.review, list = xs => xs.map(folderWord).join(st.lang === "zh" ? "、" : ", ");
  const gateWord = g => [g.kind, g.scope, g.verdict].filter(Boolean).join(" ");
  const homeGates = away.gates.filter(x => !x.away), awayGates = away.gates.filter(x => x.away);
  const gateLine = [...homeGates.map(x => gateWord(x.g)), ...awayGates.map(x => t("drElsewhere", { w: gateWord(x.g), f: list(x.away) }))].join(" · ");
  const a = DOS.premiumConclusion(vs, M).all;
  const pairs = ja.pairs.filter(p => p.runs);
  const rows = [
    ["drAgreement", pairs.length ? "done" : "not", pairs.length ? t("drAgreementDone", { n: ja.runs, p: pairs.length }) : t("drAgreementNot")],
    ["drSplit", ev.length ? "done" : "not", ev.length ? t("drSplitLine", { r: sum.runsWith, n: sum.total }) : t("drNothing"), sum.runsWith ? { disagree: true } : null],
    ["drInvalid", vs.length ? "done" : "not", t("drInvalidLine", { n: invalid })],
    // Only a link Core checked for a held study record (B8-A, P-6, app/22); the same series or a prior batch is not one (R03).
    ["drCalib", calib[0], calib[1]],
    ["drProbe", e.relations.some(r => r.kind === "probe-set") ? "linked" : "not", e.relations.some(r => r.kind === "probe-set") ? t("drProbeSet", { v: e.relations.find(r => r.kind === "probe-set").value }) : t("drProbeNot")],
    ["drReview", review ? (away.reviewAway ? "elsewhere" : "done") : "not", review ? (away.reviewAway ? t("drElsewhere", { w: t("drReviewLine", { s: code(review.status) }), f: list(away.reviewAway) })
      : t("drReviewLine", { s: code(review.status) })) : t("drReviewNot")],
    ["drGate", homeGates.length ? "done" : awayGates.length ? "elsewhere" : "not", gateLine || t("drGateNot")],
    ["drCoverage", e.has.records ? "done" : "not", e.has.records ? t("drCoverageLine", { n: a.total, p: e.scale.planned ?? "—", s: a.scored, x: a.error + a.studentInvalid, sup: a.superseded }) : t("drNothing")],
    ["drWarnings", warns.state, warns.text],
  ];
  return { rows, ja, pairs };
}
function reliabilityPlate(e, vs) {
  const sec = plate("reliability", t("drTitle"), t("drAbout")), { rows, ja, pairs } = reliabilityRows(e, vs);
  // Laid out as an inspection sheet: what was done carries the stamp of its state, what was not has an empty ring.
  const did = rows.filter(r => ["done", "self", "linked"].includes(r[1])).length;
  sec.append(el("div", { class: "dr-sheet" }, el("p", { class: "dr-top" }, el("span", { class: "mono", text: e.title }), el("span", { text: t("drCount", { d: did, n: rows.length }) })), el("table", { class: "aligned dr-table" },
    el("thead", null, el("tr", null, ["drColCheck", "drColState", "drColWhat"].map(k => el("th", { scope: "col", text: t(k) })), el("th", { scope: "col" }, el("span", { class: "sr-only", text: t("drColGo") })))),
    el("tbody", null, rows.map(([k, state, what, filter]) => el("tr", { class: "dr-" + state },
      hint(el("th", { scope: "row", text: t(k) }), t(k + "Tip")),
      el("td", { class: "dt-status dr-state", text: t("drState_" + state) }),
      el("td", { class: "dr-what", text: what }),
      el("td", null, filter ? toEvidence(t("dcSee"), filter) : null)))))));
  sec.append(el("p", { class: "small faint", text: t("drRule") }));
  if (pairs.length) sec.append(judgeAgreementBlock(ja));
  return sec;
}

// VI. The batch file's account of the run is in Run checks below; plans and progress files, when loaded, are named here.
// An execution's attribution in the dossier: the word, and for a receipt the time this page read it. The page asks the
// helper nothing while the dossier is open, so it is never a check made now (R01).
function deExecSaid(id) {
  if (!id) return "—";
  const a = wbExecAttr(id);
  return wbExecSaid(a) + (a.r ? t("deExecAt", { t: wbClockOf(a.r.at) }) : "");
}
function executionPlate(e) {
  const w = st.wb, plans = w ? w.plans.map((p, i) => [p, i]).filter(([p]) => p.plan && p.plan.batchId === e.batchId) : [];
  const streams = w ? w.streams.map((s, i) => [s, i]).filter(([s]) => s.batchId === e.batchId) : [];
  const sec = plate("execution", t("deTitle"), t("deAbout"));
  const toWb = (key, i) => el("button", { type: "button", class: "link-btn", onclick: () => {
    const s = wbState();
    if (key === "plan") { s.planSel = i; s.streamSel = null; } else { s.streamSel = i; }
    leaveDossier("workbench");
    render();
  } }, t("deOpenWb"));
  const rows = [
    ["deBatch", e.has.batchFile ? t("deBatchYes") : t("deBatchNo")],
    ...plans.map(([p, i]) => ["dePlan", el("span", null, el("span", { class: "mono", text: p.path }), " ", toWb("plan", i))]),
    ...streams.map(([s, i]) => ["deProgress", el("span", null, el("span", { class: "mono", text: s.path }), " ", toWb("stream", i))]),
  ];
  if (!plans.length && !streams.length) rows.push(["deProgress", t("deNoProgress")]);
  // The batch's executions, each in the progress file that holds it, with what the helper's receipt says it committed
  // (N9-B): the levels batch, execution and task attempt stay apart here too, and this dossier stays the batch's.
  const execs = streams.flatMap(([s, i]) => (s.state || (s.state = globalThis.ObservatoryWorkbench.readProgress(s.text, s.batchId))).invocations.map((inv, k) => ({ s, i, inv, k })));
  const execRow = x => {
    const a = wbExecAttr(x.inv.id);
    return [t("deExecN", { n: x.k + 1 }), el("span", { class: "de-exec" },
      el("span", { class: "mono faint", "data-tip": x.inv.id, text: x.inv.id.slice(0, 8) }), " · ",
      el("span", { class: "wb-attr wb-attr-" + a.key, "data-tip": wbExecTip(a), text: deExecSaid(x.inv.id) }),
      streams.length > 1 ? el("span", { class: "faint mono small", text: " · " + x.s.path }) : null, " ",
      el("button", { type: "button", class: "link-btn de-exec-go", onclick: () => {
        const w = wbState();
        w.streamSel = x.i; w.execSel = x.inv.id;
        leaveDossier("workbench");
        render();
      } }, t("deOpenWb")))];
  };
  sec.append(el("dl", { class: "de-list" }, [...rows.map(([k, v]) => [t(k), v]), ...execs.map(execRow)].map(([k, v]) => el("div", null, el("dt", { text: k }), el("dd", null, v)))));
  if (execs.length) sec.append(el("p", { class: "small faint", text: t("deExecRule") }));
  sec.append(el("p", { class: "small faint", text: t("deRule") }));
  return sec;
}

// VII. What the review pack holds for this batch, read from what is loaded, and the button that makes it.
function exportPlate(e) {
  const sec = plate("export", t("dxTitle"), t("dxAbout"));
  const d = st.dataset, id = e.batchId;
  if (!e.has.records && !e.has.batchFile) { sec.append(el("p", { class: "empty-note", text: t("dxNothing") })); return sec; }
  const c = M.calibrationOf(d, id);
  const recs = d.runs.filter(r => r.batchId === id), sup = d.supersededBy || {};
  const yes = ok => el("td", { class: "dt-status " + (ok === "away" ? "dx-away" : ok ? "muted" : "faint"), text: ok === "away" ? t("dxInAway") : ok ? t("dxIn") : t("dxNotLoaded") });
  // A review or gate output read only from another folder goes in the pack as written, marked as not this batch's evidence.
  const away = awayEvidence(id), list = xs => xs.map(folderWord).join(st.lang === "zh" ? "、" : ", ");
  const awayGates = away.gates.filter(x => x.away), gatesAway = [...new Set(awayGates.flatMap(x => x.away))];
  const rows = [
    ["dxRecords", true, t("dxRecordsN", { n: recs.length, s: recs.filter(r => sup[r.runId]).length })],
    ["dxBatch", e.has.batchFile, null],
    ["dxReport", d.reports.has(id), null],
    ["dxExpect", !!c.expectations, null],
    ["dxReview", away.review ? (away.reviewAway ? "away" : true) : false, away.reviewAway ? t("dxAwayNote", { f: list(away.reviewAway) }) : null],
    ["dxGates", c.final.outputs.length ? (awayGates.length === c.final.outputs.length ? "away" : true) : false,
      c.final.outputs.length ? String(c.final.outputs.length) + (awayGates.length ? " · " + t("dxGatesAway", { n: awayGates.length, f: list(gatesAway) }) : "") : null],
    ["dxProbes", !!c.probeSet, c.probes ? null : t("dxNotProbe")],
    ["dxIndex", st.source.kind !== "sample" ? !!(st.files && st.files.indexes && st.files.indexes.size) : true, null],
    ["dxTables", true, t("dxTablesWhat")],
  ];
  sec.append(el("div", { class: "dx-folder" }, el("table", { class: "aligned dx-table" },
    el("thead", null, el("tr", null, ["dxColPart", "dxColState", "dxColNote"].map(k => el("th", { scope: "col", text: t(k) })))),
    el("tbody", null, rows.map(([k, ok, note]) => el("tr", { class: ok === "away" ? "dx-else" : ok ? "dx-lies" : "dx-gone" }, el("th", { scope: "row", text: t(k) }), yes(ok), el("td", { class: "small muted", text: note || "" }))))),
    // The folder's front, over the lower edge of what is in it: its label, and the button that takes a copy of it all.
    el("div", { class: "dx-front", style: "--board:url(" + GLASS.BASE + "board-" + (CLOTH[e.system] || "pearl") + ".webp)" }, el("div", { class: "dx-label" }, el("span", { class: "cs-kicker", text: t("dxPack") }), el("span", { class: "dx-id", text: e.title }),
      el("button", { type: "button", class: "btn-quiet", onclick: () => exportPack(id) }, t("exportPack") + " ↓")))));
  sec.append(limitsList([
    st.source.kind === "sample" ? { level: "warn", text: t("dxSynthetic") } : { level: "note", text: t("dxOriginal") },
    { level: "note", text: t("dxLocalOnly") }]));
  return sec;
}

// ---------- other evaluations: one file, seven chapters ----------
// The file's own plate is chapter III; the other chapters say what the file holds for each, in its own units.
function instChapter(e) {
  const inst = st.inst, x = inst.order.find(it => DOS.instrumentId(it) === e.id), n = inst.order.indexOf(x) + 1;
  const nums = new Map(inst.order.map((it, i) => [it, i + 1]));
  const ch = st.dossier.ch, row = inst.rows[n - 1];
  if (ch === "diagnostics") return x.kind === "tutor-health" ? healthPlate(x, n, nums) : x.kind === "tutor-eval" ? evalPlate(x, n, nums) : p1Plate(x, n);
  const sec = plate("inst-" + ch, tOr("di_" + ch + "_" + x.kind, t("di_" + ch)));
  const facts = (pairs) => el("dl", { class: "de-list" }, pairs.filter(p => p && p[1] != null && p[1] !== "").map(([k, v]) => el("div", null, el("dt", { text: k }), el("dd", null, v instanceof Node ? v : String(v)))));
  const see = el("button", { type: "button", class: "link-btn", onclick: () => goChapter("diagnostics") }, t("diSeePlate"));
  if (ch === "conclusion") {
    sec.append(el("p", { class: "dc-lead" }, el("span", { class: "state inst-head" }, ...headlineOf(row))), ruler(row));
    if (x.kind === "tutor-eval") sec.append(foundBlock(x, n) || "", whyBlock(x, n) || "", leafBed(x, n) || "");
    if (x.kind === "tutor-health" && IN.healthReading(x).overall !== "determined") sec.append(el("p", { class: "dc-undecidable" }, el("strong", { text: t("dcUndecidable") }), " ", t("diHealthPartial", { a: x.coverage.assessed ?? "?", t: x.coverage.total ?? "?" })));
    // Other runs of the same scenarios are one step away: did the change help?
    const side = x.kind === "tutor-eval" ? IN.sideGroups(st.inst.order).findIndex(g => g.runs.includes(x)) : -1;
    sec.append(el("p", { class: "di-ways" }, see, side >= 0 && side < 3 ? el("button", { type: "button", class: "link-btn", onclick: () => MOTION.turn(() => { setView("instruments"); $(side ? "inst-side-" + side : "inst-side").scrollIntoView({ block: "start" }); $("inst-side-t" + side).focus({ preventScroll: true }); }) }, t("sideSee", { n: IN.sideGroups(st.inst.order)[side].runs.length })) : null));
    sec.append(limitsList([{ level: "note", text: t("diOwnUnits_" + x.kind) }, { level: "note", text: t("diNoSum") }, x.kind !== "p1-audit" ? { level: "note", text: t("dcNotLearning") } : null].filter(Boolean)));
  } else if (ch === "protocol") {
    const tutor = x.kind === "tutor-eval" ? x.tutor : x.kind === "tutor-health" && x.evaluation ? x.evaluation.tutor : null;
    sec.append(facts([
      [t("instRun"), x.runId || null], [t("diDataset"), x.dataset && x.dataset.id ? x.dataset.id + (x.dataset.version ? "@" + x.dataset.version : "") : null],
      [t("diTutor"), tutor ? tutor.label : null], [t("diJudge"), x.judge ? x.judge.label : null], [t("diRunsPerCase"), x.runsPerCase || null],
      [t("hSuite"), x.suite && x.suite.id ? x.suite.id + "@" + x.suite.version : null], [t("hProfile"), x.profile && x.profile.id ? x.profile.id + "@" + x.profile.version : null],
      [t("hEvaluator"), x.evaluatorVersion || null], [t("hScoring"), x.scoringIdentity || null], [t("pVersion"), x.kind === "p1-audit" ? x.version : null],
      [t("instFile"), x.path]]));
    sec.append(el("p", { class: "small faint", text: t("diNoPlan") }));
  } else if (ch === "evidence") {
    if (x.kind === "tutor-health") { sec.append(el("p", { class: "small muted", text: t("diHealthEvidence") })); sec.append(findingsList(x, x.evaluation ? nums.get(x.evaluation) : null)); }
    else if (x.kind === "tutor-eval") sec.append(el("p", { class: "small muted", text: [t(x.cases.every(c => caseTalk(x, c)) ? "diEvalTalk" : "diEvalEvidence", { n: x.cases.filter(c => c.reply).length }), onlyUnjudged(x) ? whyLine(x.whys[0], x.caseRunCount) : null].filter(Boolean).join(st.lang === "zh" ? "" : " ") }), ...[replyList(x, n)].flat(), el("p", null, see));
    else sec.append(facts([[t("pTranscripts"), x.transcripts.published + " / " + x.transcripts.planned]]), el("p", { class: "small muted", text: t("diP1Evidence") }));
  } else if (ch === "reliability") {
    if (x.kind === "tutor-health") {
      const R = IN.healthReading(x);
      sec.append(facts([[t("hEvDims"), R.dimensions.assessed + " / " + R.dimensions.total], [t("hEvRecords"), R.records.present + " / " + R.records.expected],
        [t(onlyUnjudged(x.evaluation) ? "hEvOpen" : "hEvErrors"), R.errors ? R.errors.n + " / " + R.errors.of : "—"], [t("hEvUnresolved"), String(R.unresolved)]]));
    } else if (x.kind === "tutor-eval") {
      sec.append(whyBlock(x, n) || "", facts([[t(onlyUnjudged(x) ? "hEvOpen" : "diErrors"), x.counts.error + " / " + x.caseRunCount], [t("eCritical"), x.signals ? t("eSignal", { c: x.signals.critical.confirmed, a: x.signals.critical.absent, u: x.signals.critical.unavailable }) : null]]));
    } else {
      sec.append(facts([[t("pP2"), x.p2Eligible ? t("yes") : t("no")], [t("pVerdict"), x.verdict], [t("pPositions"), x.positions.attempted + " / " + x.positions.planned]]), el("p", null, see));
    }
    sec.append(facts([[t("drWarnings"), warningsLine(dossierWarnings(e)).text]]));
    sec.append(el("p", { class: "small faint", text: t("diNotRun_" + x.kind) }));
  } else if (ch === "execution") {
    sec.append(facts(x.kind === "p1-audit" ? [[t("pStop"), x.stopReason ? code(x.stopReason) : t("pStopNone")], [t("pLastCall"), x.ledger.lastCall ? timeEl(x.ledger.lastCall) : null],
      [t("pLedger"), x.ledger.usd == null ? null : "$" + x.ledger.usd], [t("diAttempts"), x.ledger.attempts]]
      : [[t("diStarted"), x.startedAt ? timeEl(x.startedAt) : x.evaluation && x.evaluation.startedAt ? timeEl(x.evaluation.startedAt) : null], [t("diFinished"), x.finishedAt ? timeEl(x.finishedAt) : null],
        [t("diCaseRuns"), x.kind === "tutor-eval" ? [x.caseRunCount, x.counts.error < x.caseRunCount ? t("instPassedOf", { p: x.counts.passed, n: x.caseRunCount }) : null, ...x.whys.map(w => whyShort(w, x.caseRunCount))].filter(Boolean).join(" · ") : x.coverage.caseRuns != null ? x.coverage.caseRuns + " / " + x.coverage.caseRunsExpected : null]]));
    sec.append(el("p", { class: "small faint", text: t("diNoLedger_" + x.kind) }));
  } else {
    sec.append(el("p", { class: "empty-note", text: t("diNoPack") }), facts([[t("instFile"), x.path]]));
  }
  return sec;
}

// ---------- the address ----------
function dossierHash(p) {
  const e = dossierEntry();
  if (!e) return;
  p.d = e.id;
  if (st.dossier.ch !== "conclusion") p.ch = st.dossier.ch;
  if (e.system !== "premium") return;
  const versions = DOS.batchJudgeVersions(st.dataset.runs.filter(r => r.batchId === e.batchId));
  if (st.f.version && st.f.version !== versions[0]) p.judges = st.f.version;
  if (st.dossier.ch === "evidence") runParamsOut(p);
  if (st.dossier.ch === "execution" && st.callsOpen && st.callsOpen !== e.batchId) p.calls = st.callsOpen;
  if (st.dossier.ch === "export" && evState().tier !== "summary") p.tier = evState().tier;
  // A pick on a calibration or probe plate, only where the chapter shows that plate.
  const shown = chapterPlan(e).secs;
  if (st.calibSel && st.calibSel.batchId === e.batchId && shown.some(x => x.startsWith("calib"))) { const sel = { ...st.calibSel }; delete sel.batchId; p.sel = JSON.stringify(sel); }
  if (st.probeSel && shown.some(x => x.startsWith("probe"))) p.psel = st.probeSel;
}
// A link to a dossier: the dossier, its chapter, and what the chapter had chosen. Returns false when the open data has
// no such dossier, or not everything the link names.
function dossierApplyHash(p) {
  const e = catEntry(p.d);
  if (!e) { st.view = "catalogue"; useScope(); catApplyHash({}); return false; }
  st.dossier = { id: e.id, ch: DOS.CHAPTERS.includes(p.ch) ? p.ch : "conclusion" };
  SCOPE.saved.delete("d:" + e.id);
  useScope();
  let complete = true;
  if (e.system !== "premium") return true;
  const versions = DOS.batchJudgeVersions(st.dataset.runs.filter(r => r.batchId === e.batchId));
  if (p.judges != null) { if (versions.includes(p.judges)) st.f.version = p.judges; else complete = false; }
  complete = runParams(p) && complete;
  if (p.calls && p.calls === e.batchId) st.callsOpen = p.calls;
  if (p.tier && globalThis.ObservatoryEvidence.TIERS.includes(p.tier)) evState().tier = p.tier;
  if (p.sel) { try { const sel = JSON.parse(p.sel); if (sel && typeof sel === "object" && !Array.isArray(sel) && typeof sel.plate === "string") st.calibSel = { ...sel, batchId: e.batchId }; } catch { /* not a selection */ } }
  if (p.psel) st.probeSel = p.psel;
  return complete;
}