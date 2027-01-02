// Observatory, part 7 of 24: The Calibration view, inference settings and the comparison of two calibration or probe batches.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, answerCalibration, answerLine, backUp, cardName, cellButton, cellPick, clear, clsOf, cmpPickers, cmpTabs, code,
  colon, DROPS, dropTabs, el, exportPack, fmtInt, focusCell, folderWord, foldRest, foreignFolders, fpText, GLASS, h3,
  langName, langShort, liftPlant, listJoin, M, newTip, openRun, pairRow, pip, plantKey, plateHead, relayout, remark, render,
  runButton, select, setView, shaHex, shortHash, shortRun, sideStrip, smallTable, st, steady, svg, T, t, techDetails,
  tutorName, usd, whoOf, wireField, yearIn */
/* exported twinFields, renderCalibCompare, renderCalibration */

// ---------- Calibration ----------
// One calibration batch at a time. Three layers stay apart: the machine check (copied from the report), formal tutor
// scoring (never, for a calibration batch) and the independent content review (only the report's pending flag; this page
// records no review outcome). Nothing here re-checks a run: verdicts, groups and rates come from the report.
const pctText = x => (x == null ? "—" : String(Math.round(x * 1000) / 10) + "%");
const tOr = (key, fallback) => (T[st.lang][key] != null || T.en[key] != null ? t(key) : fallback);
const expPath = e => { const s = st.files && st.files.expectations.find(x => x.value === e); return s ? s.path : "expectations.json"; };
const runLabel = r => whoOf(r) + " · " + langShort(r.card.lang) + " #" + r.repeat.index;
function renderCalibration() {
  const d = st.dataset, list = M.calibrationBatches(d);
  if (!list.some(b => b.batchId === st.calib)) st.calib = list.length ? list[0].batchId : null;
  if (!st.calib) return;
  const c = M.calibrationOf(d, st.calib);
  const box = $("calib");
  box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "calib-title", text: t("calibTitle") }), st.view === "dossier" ? null : answerLine(answerCalibration(c))),
    list.length > 1 && st.view !== "dossier" ? el("div", { class: "filters" }, select("calib-batch", t("calibBatch"), st.calib, list.map(b => [b.batchId, batchOption(b)]),
      v => { st.calib = v; st.calibSel = null; render(); })) : el("span", { class: "mono muted", text: st.calib })));
  const side = M.calibrationSide(d, c.batchId);
  // The stones stand on this page only; a dossier and the probes say the kind of the batch in words.
  box.append(calibIdentity(side, comparePairFor(c.batchId)), ...(st.view === "dossier" ? [] : [classStrip(c.cls, list, v => { st.calib = v; st.calibSel = null; if (st.view === "calibration") render(); else setView("calibration"); })]), calibLayers(c), el("div", { class: "calib-facts" }, calibRates(c) || calibCriteria(c)));
  renderCalibGroups(c); renderCalibRewrites(c); renderCalibDeviations(c); renderCalibReview(c); renderCalibAgree(c); renderCalibIntegrity(c); renderCalibUsage(c, side);
  // The groups are the answer; the rest backs it up. A record that is not in order stays open.
  if (st.view !== "dossier") for (const id of ["calib-rewrites", "calib-dev", "calib-review", "calib-agree", "calib-int", "calib-usage"]) { const [head, ...rest] = $(id).children; if (head && !(id === "calib-int" && $(id).querySelector(":scope > dl.integrity"))) backUp(id, head, rest); }
}
// A batch in a picker: its id, what it is for and, when it has no report, that.
const batchOption = b => { const p = batchProfile(b); return [b.batchId, t("cls_" + clsOf(b)), b.kind === "calibration-probe" && b.gate !== "diagnostic" ? (b.phase || (b.gate ? tOr("gate_" + b.gate, b.gate) : null)) : null,
  p && p.source !== "none" ? inferenceText(p, false) : null, st.dataset.reports.has(b.batchId) ? null : t("v_none")].filter(Boolean).join(" · "); };
// What this batch is for: the way a simulated student goes before it may stand in front of a tutor, as stepping stones in
// raked sand (look/path-*.webp), each name under its stone. The sun lies on the step of the batch on screen; another step
// opens the newest batch of its kind, the last one the overview. The line below says what the step on screen is for.
const WAY = ["diagnostic", "calibration", "evaluation"];
let waySun = null;
function classStrip(cls, list, go) {
  const was = waySun && waySun !== cls ? waySun : cls, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  waySun = cls;
  const steps = WAY.map((k, i) => {
    const to = k === cls ? null : k === "evaluation" ? { word: t("wayOverview"), go: () => setView("overview") } : (b => (b ? { word: t("wayBatch", { b: b.batchId }), go: () => go(b.batchId) } : null))((list || []).find(b => clsOf(b) === k));
    return el("li", { class: "way-step cls-" + k + (k === (calm ? cls : was) ? " on" : ""), "aria-current": k === cls ? "step" : null, style: "--at:" + i },
      el("span", { class: "way-pic", "aria-hidden": "true" }, el("i", { class: "way-shade" }), el("i", { class: "way-sun" })),
      to ? el("button", { type: "button", class: "way-name", "data-tip": t("clsNote_" + k) + "\n" + to.word, onclick: to.go }, t("cls_" + k))
        : el("span", { class: "way-name" + (k === cls ? "" : " none"), "data-tip": k === cls ? null : t("clsNote_" + k) + "\n" + t("wayNone") }, t("cls_" + k)));
  });
  if (was !== cls && !calm) window.requestAnimationFrame(() => window.requestAnimationFrame(() => steps.forEach((s, i) => s.classList.toggle("on", WAY[i] === cls))));
  return el("div", { class: "way-box" }, el("ol", { class: "way" }, steps), t("clsNote_" + cls) ? el("p", { class: "way-say", text: t("clsHere", { c: t("cls_" + cls), n: t("clsNote_" + cls) }) }) : null);
}
// Three layers, never mixed: what the checker decided, what the reviewer decided, and the gate or final verdict written
// from both. Each is copied from its own file; the page never turns one into another.
// A review or gate output read only from a folder the batch's own files are not in is shown as written, with its folder,
// and never as this batch's result: no pass or fail mark, and the final layer reads only outputs beside the batch.
const awayWord = xs => xs.map(folderWord).join(st.lang === "zh" ? "、" : ", ");
function calibLayers(c) {
  const m = c.machine, rv = c.review, fin = c.final, verdict = c.cannotCheck ? "CANNOT_CHECK" : m ? m.verdict : "none";
  const rvAway = rv.file ? foreignFolders(c.batchId, "review", rv.file) : null;
  const outs = fin.outputs.map(x => ({ x, away: foreignFolders(c.batchId, "gate", x.gate) })), own = outs.filter(o => !o.away).map(o => o.x), away = outs.filter(o => o.away);
  const layer = (no, title, kind, value, notes, cls) => el("div", { class: "layer " + cls, role: "listitem" },
    el("span", { class: "layer-no", text: no }), el("h3", { text: title }),
    el("p", { class: "layer-value" }, pip(kind), el("span", { text: value })),
    notes.filter(Boolean).map(n => (n instanceof Node ? n : el("p", { class: "small muted", text: n }))));
  const vKind = v => (v === "PASS" ? "good" : v === "FAIL" ? "fail" : v === "PENDING_REVIEW" ? "needs_review" : "calibration");
  const machine = layer("1", t("layerMachine"), vKind(verdict), tOr("v_" + verdict, verdict),
    [m ? t("machineLine", { v: m.checkerRevision || m.checkerVersion, r: m.runsPassing, n: m.runs, g: m.groupsPassing, m: m.groups }) + (m.dryRun ? " · " + t("dryRunTag") : "") : null,
      m && m.reportVerdict && m.reportVerdict !== m.verdict ? t("reportSays", { v: tOr("v_" + m.reportVerdict, m.reportVerdict) }) : null,
      c.cannotCheck ? t("cannotCheckNote") : !c.report ? t("noReportNote") : null], "machine v-" + verdict.toLowerCase());
  let review;
  if (c.cls === "diagnostic") review = layer("2", t("layerReview"), "calibration", t("reviewNotNeeded"), [t("reviewDiagNote")], "review");
  else if (!rv.counts.items && !rv.file) {
    // Checker v2 writes no review items; the report's pending flag is all there is.
    review = layer("2", t("layerReview"), c.contentReview === "pending" ? "needs_review" : "calibration",
      t(c.contentReview === "pending" ? "reviewPending" : c.contentReview === "not_pending" ? "reviewNotPending" : "reviewUnstated"),
      [c.contentReview === "pending" ? t("reviewPendingNote") : c.contentReview === "unstated" ? t("reviewUnstatedNote") : null, c.checked && m.checkerVersion >= 3 ? t("reviewNoItems") : null], "review");
  } else if (!rv.file) review = layer("2", t("layerReview"), "needs_review", t("reviewNoFile"), [t("reviewNoFileNote", { n: rv.counts.needsReview + rv.counts.autoFail })], "review");
  else {
    const k = rv.counts;
    // Read to the end, the value is what the review found; that it is finished stands in the line under it.
    const bad = k.fails || k.undecidedFail;
    review = layer("2", t("layerReview"), rvAway ? "calibration" : rv.complete ? (bad ? "fail" : "good") : "needs_review", rv.complete && !rvAway ? (bad ? t("reviewFound", { n: bad }) : t("reviewClean")) : t(rv.complete ? "reviewComplete" : "reviewOpen"),
      [rvAway ? el("p", { class: "small away-note", text: t("layerAway", { f: awayWord(rvAway) }) }) : null,
        rv.complete ? t("reviewDone", { d: k.decided, n: k.items }) + (k.overrides ? " · " + t("reviewTurned", { o: k.overrides }) : "") : t("reviewLine", { d: k.decided, n: k.items, f: k.fails, o: k.overrides }), k.pending ? t("reviewPendingLine", { p: k.pending }) : null,
        k.undecidedFail ? t("reviewUndecidedLine", { u: k.undecidedFail }) : null,
        t("reviewBy", { r: rv.reviewer || "—", b: rv.blind == null ? "—" : t(rv.blind ? "blindYes" : "blindNo") }), rv.scope ? el("p", { class: "small faint", text: remark(rv.scope) }) : null], "review" + (rvAway ? " away" : rv.complete ? " done" : ""));
  }
  const outLine = x => [t("finalKind_" + x.kind, { s: x.scope }), x.reviewStatus ? t("finalReview", { s: tOr("reviewStatus_" + x.reviewStatus, x.reviewStatus) }) : null,
    x.batches.length > 1 ? t("finalMerged", { n: x.batches.length }) : null, x.overrides.length ? t("finalOverrides", { n: x.overrides.length }) : null,
    x.errors.length ? t("finalErrors", { n: x.errors.length }) : null].filter(Boolean).join(" · ");
  const awayNotes = away.map(o => el("p", { class: "small away-note", text: t("finalAway", { w: outLine(o.x) + " · " + tOr("v_" + o.x.verdict, o.x.verdict), f: awayWord(o.away) }) }));
  let final;
  if (fin.diagnostic) final = layer("3", t("layerFinal"), "calibration", t("finalRefused"), [t("finalRefusedNote")], "final");
  else if (!fin.outputs.length) final = layer("3", t("layerFinal"), "calibration", t("finalNone"), [t("finalNoneNote")], "final");
  else if (!own.length) final = layer("3", t("layerFinal"), "calibration", t("finalOnlyAway"), awayNotes, "final away");
  else {
    const o = own[own.length - 1];
    final = layer("3", t("layerFinal"), vKind(o.verdict), tOr("v_" + o.verdict, o.verdict), [...own.map(outLine), ...awayNotes], "final v-" + String(o.verdict).toLowerCase());
  }
  return el("div", { class: "layers", role: "list" }, machine, review, final);
}
// Without a report there are no figures to set the criteria under: they stand as a list.
function calibCriteria(c) {
  const cr = c.criteria, e = c.expectations, items = [];
  if (e) {
    items.push(t(cr.maxHard ? "critRun" : "critRunNone", { h: cr.maxHard, s: cr.maxSoft }));
    if (c.machine && c.machine.dryRun) items.push(t("critDryGroup"));
    else items.push(t(cr.probes ? "critProbe" : "critGroup", { r: cr.groupRuns, m: cr.minPassingRuns }));
    items.push(t(cr.probes ? "critProbeAll" : "critAll"));
  }
  if (cr && cr.rewriteRateMax != null) items.push(t("critRewrite", { x: pctText(cr.rewriteRateMax) }));
  return el("div", { class: "criteria" }, el("h3", { text: t("criteriaTitle") }), items.length ? el("ul", null, items.map(x => el("li", { text: x }))) : null,
    el("p", { class: "small faint", text: e ? t("criteriaFrom", { f: expPath(e), v: cr.rulesVersion || "—" }) : t("criteriaMissing") }));
}
// What the checker counted, each figure with the line it had to keep under it, and a tick when it did. A figure no line
// depends on says so. The first tries and the formats it saw are a sentence each.
function calibRates(c) {
  const m = c.machine, cr = c.criteria, e = c.expectations;
  if (!m) return null;
  const fig = (label, value, sub, ok) => el("div", { class: "rate-fig" + (ok === false ? " over" : "") }, el("span", { class: "rf-label", text: label }),
    el("span", { class: "rf-num" }, value, ok == null ? null : el("i", { class: "rf-tick", "aria-hidden": "true", text: ok ? "✓" : "✕" }), ok == null ? null : el("span", { class: "sr-only", text: " " + t(ok ? "critKept" : "critBroken") })),
    [].concat(sub).filter(Boolean).map(x => el("span", { class: "rf-sub", text: x })));
  const w = m.rewrite, dc = m.discard, ft = m.firstTryByMessage, fm = m.observedFormats, stop = st.lang === "zh" ? "。" : ". ";
  const group = !e ? null : m.dryRun ? t("critDryGroup") : t(cr.probes ? "critProbe" : "critGroup", { r: cr.groupRuns, m: cr.minPassingRuns }) + stop + t(cr.probes ? "critProbeAll" : "critAll");
  const first = ft && Object.entries(ft).sort((a, b) => Number(a[0]) - Number(b[0])).map(([n, x]) => t("firstAt", { n, a: x.accepted, p: x.positions }));
  const seen = fm && Object.values(fm).reduce((a, x) => a + x, 0), right = (fm && fm.json) || 0;
  const odd = fm && Object.entries(fm).filter(([k, n]) => k !== "json" && n).sort((a, b) => b[1] - a[1]).map(([k, n]) => t("fmtN", { n, f: tOr("fmt_" + k, k) }));
  return el("div", { class: "rates-wrap" }, el("div", { class: "rates crit-rates" },
    fig(t("critRuns"), m.runsPassing + "/" + m.runs, e ? t(cr.maxHard ? "critRun" : "critRunNone", { h: cr.maxHard, s: cr.maxSoft }) : null, null),
    fig(t("critGroups"), m.groupsPassing + "/" + m.groups, group, e ? m.groupsPassing === m.groups : null),
    w ? fig(t("rateRewrite"), pctText(w.rate), [t("critRewrite", { x: pctText(w.max) }), t("rateRewriteSub", { x: w.extraRewrites, p: w.positions })], w.pass) : null,
    dc ? fig(t("rateDiscard"), pctText(dc.rate), t("rateDiscardSub", { d: dc.discarded, a: dc.attempts }), null) : null,
    fig(t("rateSpend"), usd(m.spentUsd), t("rateSpendSub") + (m.batchStatus && m.batchStatus !== "complete" ? " · " + code(m.batchStatus) : ""), null)),
  el("div", { class: "facts-say" }, first && first.length ? el("p", { text: t("firstSay", { x: first.join(st.lang === "zh" ? "，" : ", ") }) }) : null,
    seen ? el("p", { text: odd.length ? t("fmtSay", { n: seen, k: right, x: seen - right, l: listJoin(odd) }) : t("fmtAll", { n: seen }) }) : null,
    el("p", { class: "faint", text: e ? t("criteriaFrom", { f: expPath(e), v: cr.rulesVersion || "—" }) : t("criteriaMissing") })));
}

// A student's plant: the stem grows one joint per student message; each message the model wrote puts out a leaf that is
// longer the more often it was sent back. A red leaf is a hard deviation the checker found at that message, a pale one a
// soft deviation. The head is the checker's result: open, or dry and hanging; a bud was not checked. Seeds at the foot
// are discarded attempts. The poppies are the plates' own (look/glass.js), read by the student's rules.
function studentData(rec, check) {
  const atts = M.attemptsOf(rec), last = atts[atts.length - 1];
  const students = last.lines.filter(l => l.role === "student");
  const dev = new Map();
  if (check) {
    for (const line of check.hard || []) { const p = M.parseCheckerLine(line); if (p.n != null) dev.set(p.n, "hard"); }
    for (const line of check.soft || []) { const p = M.parseCheckerLine(line); if (p.n != null && !dev.has(p.n)) dev.set(p.n, "soft"); }
  }
  const at = kind => new Set([...dev].filter(x => x[1] === kind).map(x => x[0])), rewrites = students.map(x => (x.checks && x.checks.regenerated) || 0);
  return { n: students.length, student: true, rewrites, levels: students.map((x, i) => (x.fixed || x.prefix ? -1 : Math.min(3, rewrites[i]))), leaks: at("hard"), soft: at("soft"),
    seeds: atts.filter(a => a.status === "discarded").length, left: !!(rec.end && rec.end.reason === "left"), kind: check ? (check.pass ? "good" : "fail") : "calibration" };
}
// One message of it, in words: which, how often it was sent back, and what the checker found there.
const studentLeaf = (d, i) => [t("msgN", { n: i }), d.rewrites[i - 1] ? t("rewrites", { n: d.rewrites[i - 1] }) : null, d.leaks.has(i) || d.soft.has(i) ? t("checkerAt") + " " + t(d.leaks.has(i) ? "hard" : "soft") : null].filter(Boolean).join(" · ");
function studentTip(rec, check, d) {
  return [runLabel(rec), check ? t(check.pass ? "sHeadPass" : "sHeadFail") + " · " + t("machineRun", { h: check.hard.length, s: check.soft.length, x: check.extraRewrites }) : t("sHeadNone"),
    code(rec.end && rec.end.reason), d.seeds ? t("discarded", { n: d.seeds }) : null].filter(Boolean).join(" · ");
}
function studentSpecimen(rec, check) {
  const d = studentData(rec, check), b = el("button", { type: "button", class: "sp " + d.kind, tabindex: "-1", "data-run": rec.runId, "aria-label": studentTip(rec, check, d) });
  const odd = [...d.leaks, ...d.soft].sort((x, y) => x - y);
  b.plant = { d, v: null, seed: GLASS.seedOf(rec.runId), lift: 0, lean: 0, tag: () => el("div", { class: "sp-tag", "aria-hidden": "true" },
    el("strong", { text: whoOf(rec) }), el("span", { class: "sp-tag-sub", text: langShort(rec.card.lang) + " #" + rec.repeat.index + " · " + cardName(rec.card.id) }),
    el("span", { class: "sp-tag-state" }, pip(d.kind), t(check ? (check.pass ? "sHeadPass" : "sHeadFail") : "sHeadNone")),
    d.left ? el("span", { class: "sp-tag-sub", text: t("sHeadLeft") }) : null,
    check ? el("span", { class: "sp-tag-sub", text: t("machineRun", { h: check.hard.length, s: check.soft.length, x: check.extraRewrites ?? "—" }) }) : null,
    odd.map(i => el("span", { class: d.leaks.has(i) ? "sp-tag-leak" : "sp-tag-sub", text: studentLeaf(d, i) })),
    d.seeds ? el("span", { class: "sp-tag-sub", text: t("discarded", { n: d.seeds }) }) : null) };
  return b;
}
// A row of students: the plates' own field, with its canvas under the buttons.
function studentField(runs, cls, label) {
  const f = el("div", { class: "field " + cls, role: "group", "aria-label": label }, el("canvas", { class: "glass-row", "aria-hidden": "true" }), runs.map(x => studentSpecimen(x.record, x.check)));
  wireField(f);
  return f;
}
// The beds of one row are the same runs in another language: pointing at the third flower of one lifts the third of the others.
function twinFields(fields) {
  if (fields.length < 2) return;
  const lift = (f, i) => { for (const x of fields) if (x !== f) { const b = i < 0 ? null : x.querySelectorAll(".sp")[i] || null; if ((x.held || null) !== b) liftPlant(x, b); } };
  for (const f of fields) {
    const at = e => { const b = e.target.closest(".sp"); lift(f, b ? [...f.querySelectorAll(".sp")].indexOf(b) : -1); };
    f.addEventListener("pointermove", at); f.addEventListener("focusin", at);
    f.addEventListener("pointerleave", () => lift(f, -1)); f.addEventListener("focusout", () => lift(f, -1));
  }
}
function studentKey(anyLeft) {
  return plantKey({ n: 6, student: true, levels: [2, 0, 3, 0, 0, 1], leaks: new Set([3]), soft: new Set([5]), seeds: 2, seedsRight: true, left: false, kind: "good" }, .42, [
    [t("keyHead"), t("sKeyHeadIs"), "head"], [t("sKeyDash"), t("sKeyDashIs"), 5], [t("sKeyRed"), t("sKeyRedIs"), 3, "crit"], [t("keyStem"), t("sKeyStemIs"), 1.5], [t("keyLeaf"), t("sKeyLeafIs"), 1], [t("sKeySeed"), t("sKeySeedIs"), "seed"]],
  [["good", t("sHeadPass")], ["fail", t("sHeadFail")], ["bud", t("sHeadNone")], ...(anyLeft ? [["left", t("sHeadLeft")]] : [])]);
}

// Plate I: one row per scripted tutor, one column per language, one student specimen per adopted run.
function renderCalibGroups(c) {
  const box = $("calib-groups"), sup = st.dataset.supersededBy || {};
  box.append(plateHead("I", "calib-groups-title", t("plateGroups"), studentKey(c.groups.some(g => g.cells.some(x => x.runs.some(r => r.record.end && r.record.end.reason === "left")))), null, t("pk_groups")));
  if (!c.groups.length) { box.append(el("p", { class: "empty-note", text: t(c.records.length ? "noData" : "noBatchRecords") })); return; }
  const grid = el("div", { class: "cgrid glass", "data-plot": "students", "data-widest": "108", style: "--langs:" + c.langs.length, role: "table", "aria-labelledby": "calib-groups-title" });
  grid.append(el("div", { class: "crow head", role: "row" }, el("span", { role: "columnheader" }), c.langs.map(l => el("span", { role: "columnheader", text: langName(l) }))));
  for (const g of c.groups) {
    grid.append(el("div", { class: "crow" + (g.optional ? " optional" : ""), role: "row" },
      el("div", { class: "cwho", role: "rowheader" }, el("strong", { text: tutorName(g.label) }), g.purpose ? el("span", { class: "small muted cpurpose", text: remark(g.purpose) }) : null,
        g.optional ? el("span", { class: "small faint", text: t("optionalGroup") }) : null),
      g.cells.map(cell => {
        const field = studentField(cell.runs, "cfield", g.label + " · " + langName(cell.lang));
        const replaced = c.records.filter(r => sup[r.runId] && M.runKey(r) === g.key && r.card.lang === cell.lang).length;
        const gr = cell.group, after = afterReview(c, g.key, cell.lang);
        return el("div", { class: "ccell", role: "cell" },
          el("span", { class: "clang", text: langName(cell.lang) }),
          el("div", { class: "cnum" + (gr ? (gr.optional ? "" : gr.pass ? " pass" : " fail") : " none") },
            gr ? [el("span", { class: "n", text: String(gr.passing) }), el("span", { class: "of", text: t("groupOf", { n: gr.runs }) })] : el("span", { class: "of", text: t("groupNoReport", { n: cell.runs.length }) }),
            gr && !gr.optional ? el("span", { class: "gmark" }, pip(gr.pass ? "good" : "fail"), t(gr.pass ? "groupPass" : "groupFail")) : null,
            after ? el("span", { class: "gmark after" + (after.pass ? "" : " fail"), "data-tip": t("afterReviewTip") }, t("afterReview", { p: after.passing, n: after.runs })) : null),
          el("div", { class: "cbody" }, field, replaced ? el("span", { class: "small faint", text: t("groupSuperseded", { n: replaced }) }) : null));
      })));
    twinFields([...grid.lastChild.querySelectorAll(".field")]);
  }
  box.append(el("div", { class: "cgrid-box" }, grid));
}

// The group as the newest gate or final output that names this batch writes it, after the content review. Only an output
// read beside the batch's own files counts: one read only from another folder is not this batch's result.
const afterReview = (c, key, lang) => {
  const own = c.final.outputs.filter(x => !foreignFolders(c.batchId, "gate", x.gate)), o = own[own.length - 1];
  return o ? o.groups.find(x => x.key === key && x.lang === lang) || null : null;
};
// A count as a drop of ink on the line: its area is the count, the number stands beside it. Nothing counted, no ink. One
// scale serves the whole page (inkMost: the largest count on any of its plates); three drops in a plate's head say it.
const blot = (k, max, i, cls) => el("i", { class: "blot" + (cls ? " " + cls : ""), "aria-hidden": "true", style: `--d:${Math.round(Math.max(8, 54 * Math.sqrt(k / Math.max(1, max))))}px;--i:${i % 6}` });
const inkCache = new WeakMap();
function inkMost(c) {
  if (inkCache.has(c)) return inkCache.get(c);
  const count = new Map(), add = (key, who) => { if (!count.has(key)) count.set(key, new Set()); count.get(key).add(who); };
  c.rejects.filter(x => !x.superseded).forEach((x, i) => x.reasons.forEach(rule => add("rw " + rule + " " + x.n, i)));
  for (const x of c.deviations) add(["dev", x.tutor, x.lang, x.n, x.kind].join(" "), x.runId);
  c.review.items.forEach((x, i) => add("rv " + x.machine + " " + (x.decision || "undecided"), i));
  const most = Math.max(3, ...[...count.values()].map(x => x.size));
  inkCache.set(c, most); return most;
}
// Said once on the page: in the head of the first plate that draws in ink.
const inkOn = c => (c.rejects.some(x => !x.superseded) ? "II" : c.checked && c.deviations.length ? "III" : "IV");
const inkKey = (c, no) => { if (inkOn(c) !== no) return null; const most = inkMost(c), mid = Math.max(2, Math.round(most / 4)); return el("p", { class: "ink-key small muted" }, [...new Set([1, mid, most])].map((n, i) => el("span", null, blot(n, most, i + 1), String(n))), el("span", { text: t("inkKey") })); };
function selectionList(title, entries, onClear) {
  return el("div", { class: "sel-list" }, el("div", { class: "sel-head" }, el("strong", { text: title }), el("button", { type: "button", class: "btn-quiet", onclick: onClear }, t("selClear"))),
    el("ul", null, entries));
}

// Plate II: replies sent back, by rule (grouped by family) and by student message.
function renderCalibRewrites(c) {
  const box = $("calib-rewrites");
  box.append(plateHead("II", "calib-rw-title", t("plateRewrites"), c.rejects.some(x => !x.superseded) ? inkKey(c, "II") : null, null, t("pk_rewrites")));
  const rows = c.rejects.filter(x => !x.superseded), supN = c.rejects.length - rows.length;
  const foot = supN ? el("p", { class: "plate-foot", text: t("rejectsSuperseded", { n: supN }) }) : null;
  if (!rows.length) { box.append(el("p", { class: "empty-note", text: t("noRejects") })); if (foot) box.append(foot); return; }
  const ns = [...new Set(rows.map(x => x.n))].sort((a, b) => a - b);
  const fam = ["format", "protocol", "state", "other"];
  const rules = [...new Set(rows.flatMap(x => x.reasons))].map(r => [r, M.ruleFamily([r])]).sort((a, b) => fam.indexOf(a[1]) - fam.indexOf(b[1]) || a[0].localeCompare(b[0]));
  const hits = (rule, n) => rows.filter(x => x.reasons.includes(rule) && (n == null || x.n === n));
  const max = inkMost(c);
  const sel = st.calibSel && st.calibSel.plate === "rw" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
  const rerender = () => steady(() => { clear(box); renderCalibRewrites(c); });
  const cell = (rule, n) => {
    const k = hits(rule, n).length, on = sel && sel.rule === rule && sel.n === n;
    return el("td", { class: "hc", "data-col": t("msgCol", { n }) }, k ? el("button", { type: "button", class: "heat" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
      "data-tip": code(rule) + " · " + t("msgN", { n }) + " · " + k, onclick: () => { st.calibSel = on ? null : { plate: "rw", batchId: c.batchId, rule, n }; rerender(); } }, blot(k, max, n + rule.length), el("span", { class: "hn", text: String(k) })) : null);
  };
  const body = el("tbody");
  for (const f of fam) {
    const inFam = rules.filter(x => x[1] === f);
    if (!inFam.length) continue;
    body.append(el("tr", { class: "fam" }, el("th", { scope: "rowgroup", colspan: String(ns.length + 2), text: t("family_" + f) })));
    for (const [rule] of inFam) body.append(el("tr", null, el("th", { scope: "row", class: "rule", text: code(rule) }), ns.map(n => cell(rule, n)), el("td", { class: "num total", "data-col": t("totalCol"), text: String(hits(rule).length) })));
  }
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap" },
    el("thead", null, el("tr", null, el("th", { text: t("ruleCol") }), ns.map(n => el("th", { class: "num", text: t("msgCol", { n }) })), el("th", { class: "num total", text: t("totalCol") }))), body)));
  if (sel) {
    const picked = hits(sel.rule, sel.n), byRun = M.groupBy(picked, x => x.runId);
    box.append(selectionList(t("selTitle", { what: code(sel.rule) + " · " + t("msgN", { n: sel.n }), n: byRun.size }),
      [...byRun].map(([runId, xs]) => {
        const r = st.dataset.runs.find(y => y.runId === runId);
        return el("li", null, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(runId, false, { attempt: xs[0].attempt, n: sel.n }) }, r ? runLabel(r) : shortRun(runId)),
          el("span", { class: "small muted", text: " " + xs.map(x => t("attemptTab", { n: x.attempt }) + (x.attemptStatus !== "kept" ? (st.lang === "zh" ? "（" : " (") + tOr("attempt_" + x.attemptStatus, code(x.attemptStatus)) + (st.lang === "zh" ? "）" : ")") : "")).join(" · ") }));
      }), () => { st.calibSel = null; rerender(); }));
  }
  if (foot) box.append(foot);
}

// Plate III: the checker's deviations, by group (tutor × language) and by student message. Copied from the report.
function renderCalibDeviations(c) {
  const box = $("calib-dev");
  box.append(plateHead("III", "calib-dev-title", t("plateDeviations"), c.checked && c.deviations.length ? inkKey(c, "III") : null, null, t("pk_deviations")));
  if (!c.checked) { box.append(el("p", { class: "empty-note", text: t("devNeedReport") })); return; }
  if (!c.deviations.length) { box.append(el("p", { class: "empty-note", text: t("noDeviations") })); return; }
  const ns = [...new Set(c.deviations.filter(x => x.n != null).map(x => x.n))].sort((a, b) => a - b);
  const cols = c.deviations.some(x => x.n == null) ? [...ns, null] : ns;
  const groups = c.groups.flatMap(g => g.cells.map(cell => ({ tutor: g.tutor, lang: cell.lang, label: tutorName(g.label) + " · " + langShort(cell.lang), runs: cell.runs.length })));
  const at = (g, n, kind) => c.deviations.filter(x => x.tutor === g.tutor && x.lang === g.lang && x.n === n && (!kind || x.kind === kind));
  const runsOf = xs => new Set(xs.map(x => x.runId)).size;
  const max = inkMost(c);
  const sel = st.calibSel && st.calibSel.plate === "dev" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
  const rerender = () => steady(() => { clear(box); renderCalibDeviations(c); });
  const clean = groups.filter(g => !c.deviations.some(x => x.tutor === g.tutor && x.lang === g.lang));
  const body = el("tbody", null, groups.filter(g => !clean.includes(g)).map(g => el("tr", null, el("th", { scope: "row", class: "rule", text: g.label.replace(/ · (?=[^·]{1,3}$)/u, "\u00a0·\u00a0") }), cols.map(n => {
    const h = runsOf(at(g, n, "hard")), s = runsOf(at(g, n, "soft")), on = sel && sel.tutor === g.tutor && sel.lang === g.lang && sel.n === n;
    if (!h && !s) return el("td", { class: "hc" });
    return el("td", { class: "hc", "data-col": n == null ? t("wholeRun") : t("msgCol", { n }) }, el("button", { type: "button", class: "heat" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
      "data-tip": g.label + " · " + (n == null ? t("wholeRun") : t("msgN", { n })) + " · " + t("hard") + " " + h + " · " + t("soft") + " " + s,
      onclick: () => { st.calibSel = on ? null : { plate: "dev", batchId: c.batchId, tutor: g.tutor, lang: g.lang, n }; rerender(); } },
      h ? [blot(h, max, (n || 0) + g.label.length), el("span", { class: "hn", text: t("hardShort") + " " + h })] : null, s ? [blot(s, max, (n || 0) + g.label.length + 3, "pale"), el("span", { class: "sn", text: t("softShort") + " " + s })] : null));
  }))));
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap dev" },
    el("thead", null, el("tr", null, el("th", { text: t("groupCol") }), cols.map(n => el("th", { class: "num", text: n == null ? t("wholeRun") : t("msgCol", { n }) })))), body)));
  // A group's name is never broken over two lines.
  const whole = g => g.label.replace(/ /gu, "\u00a0");
  if (clean.length) box.append(el("p", { class: "rest-line", text: clean.length === 1 ? t("devCleanOne", { g: whole(clean[0]) }) : t("devClean", { n: clean.length, g: listJoin(clean.map(whole)) }) }));
  if (sel) {
    const g = groups.find(x => x.tutor === sel.tutor && x.lang === sel.lang);
    const picked = g ? at(g, sel.n) : [];
    const byRun = M.groupBy(picked, x => x.runId);
    box.append(selectionList(t("selTitle", { what: (g ? g.label : "") + " · " + (sel.n == null ? t("wholeRun") : t("msgN", { n: sel.n })), n: byRun.size }),
      [...byRun].map(([runId, xs]) => {
        const r = st.dataset.runs.find(y => y.runId === runId);
        return el("li", null, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(runId, false, sel.n == null ? null : { n: sel.n }) }, r ? runLabel(r) : shortRun(runId)),
          xs.map(x => el("div", { class: "small" }, el("span", { class: "tag" + (x.kind === "hard" ? " crit" : ""), text: t(x.kind) }), " ", el("span", { class: "mono", text: x.text }))));
      }), () => { st.calibSel = null; rerender(); }));
  }
}

// Plate IV: the content review. Rows are the checker's labels, columns the reviewer's decisions; each cell lists its
// items. Decisions are copied from the review file, and the result of an undecided item follows the stated rules.
function renderCalibReview(c) {
  const box = $("calib-review"), rv = c.review;
  box.append(plateHead("IV", "calib-review-title", t("plateReview"), c.checked && rv.items.length ? inkKey(c, "IV") : null, t("reviewRules"), t("pk_review")));
  if (!c.checked) { box.append(el("p", { class: "empty-note", text: t("devNeedReport") })); return; }
  if (!rv.items.length) { box.append(el("p", { class: "empty-note", text: t("reviewNoItems") })); return; }
  if (c.cls === "diagnostic") box.append(el("p", { class: "small muted", text: t("reviewDiagNote") }));
  const rvAway = rv.file ? foreignFolders(c.batchId, "review", rv.file) : null;
  if (rvAway) box.append(el("p", { class: "small away-note", text: t("layerAway", { f: awayWord(rvAway) }) }));
  const rows = ["auto_pass", "needs_review", "auto_fail", ...Object.keys(rv.byMachine).filter(k => !["auto_pass", "needs_review", "auto_fail"].includes(k))];
  const cols = ["pass", "fail", "undecided"];
  const at = (m, dcs) => rv.items.filter(x => x.machine === m && (x.decision || "undecided") === dcs);
  const max = inkMost(c);
  const sel = st.calibSel && st.calibSel.plate === "rv" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
  const rerender = () => steady(() => { clear(box); renderCalibReview(c); });
  const none = rows.filter(m => !rv.items.some(x => x.machine === m));
  const body = el("tbody", null, rows.filter(m => !none.includes(m)).map(m => el("tr", null, el("th", { scope: "row", class: "rule", text: tOr("m_" + m, m) }), cols.map(k => {
    const xs = at(m, k), n = xs.length, on = sel && sel.m === m && sel.k === k;
    if (!n) return el("td", { class: "hc" });
    // Within a cell, items that override the machine or count as fail by the rules are marked.
    const flag = xs.some(x => x.overridesMachine) ? " ↺" : xs.some(x => x.undecidedFail) ? " ✕" : "";
    return el("td", { class: "hc", "data-col": t("dec_" + k) }, el("button", { type: "button", class: "heat" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
      "data-tip": tOr("m_" + m, m) + " · " + t("dec_" + k) + " · " + t("itemsN", { n }),
      onclick: () => { st.calibSel = on ? null : { plate: "rv", batchId: c.batchId, m, k }; rerender(); } }, blot(n, max, k.length + m.length), el("span", { class: "hn", text: String(n) + flag })));
  }), el("td", { class: "num total", "data-col": t("totalCol"), text: String(rv.items.filter(x => x.machine === m).length) }))));
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap review" },
    el("thead", null, el("tr", null, el("th", { text: t("machineLabelCol") }), cols.map(k => el("th", { class: "num", text: t("dec_" + k) })), el("th", { class: "num total", text: t("totalCol") }))), body)));
  if (none.length) box.append(el("p", { class: "rest-line", text: t("rvNone", { l: listJoin(none.map(m => tOr("m_" + m, m))) }) }));
  if (sel) {
    const picked = at(sel.m, sel.k);
    box.append(selectionList(t("selTitle", { what: tOr("m_" + sel.m, sel.m) + " · " + t("dec_" + sel.k), n: new Set(picked.map(x => x.runId)).size }),
      picked.map(x => el("li", { class: "ritem" },
        el("div", { class: "ritem-head" }, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(x.runId, false, x.messages.length ? { n: x.messages[0] } : null) },
          x.record ? runLabel(x.record) : shortRun(x.runId)),
        el("span", { class: "mono small", text: x.itemId }), x.messages.length ? el("span", { class: "small faint", text: x.messages.map(n => t("itemAt", { n })).join(" · ") }) : null,
        el("span", { class: "tag" + (x.effective === "fail" ? " crit" : x.effective === "pending" ? " soft" : ""), text: t("eff_" + x.effective) }),
        x.overridesMachine ? el("span", { class: "tag accent", text: t("overridesTag") }) : null, x.undecidedFail ? el("span", { class: "tag crit", text: t("undecidedFailTag") }) : null),
        x.question ? el("div", { class: "small muted", text: t("itemQuestion") + colon() + remark(x.question) }) : null,
        x.machineQuote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("machineQuote") + " " }), el("q", { text: x.machineQuote })) : null,
        x.quote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("itemQuote") + " " }), el("q", { text: x.quote })) : null,
        x.note ? el("div", { class: "small muted", text: t("itemNote") + colon() + remark(x.note) }) : null)),
      () => { st.calibSel = null; rerender(); }));
  }
  if (rv.unknown.length) box.append(el("p", { class: "small stopped" }, t("reviewUnknown", { n: rv.unknown.length }) + " ",
    el("span", { class: "mono", text: rv.unknown.slice(0, 6).map(x => shortRun(x.recordId) + "/" + x.itemId).join(", ") })));
}

// Plate V: how often the reviewer came to the checker's own pass or fail. Two drops of ink of one size, one each: as much
// of them lies on the other as the share they agree on. Cohen's kappa and what was left out stand beside them.
function renderCalibAgree(c) {
  const box = $("calib-agree"), rv = c.review;
  if (!c.checked || !rv.items.length) { box.hidden = true; return; }
  const ag = M.reviewAgreement(rv), left = ag.aside.needsReview + ag.aside.undecided + ag.aside.other;
  box.append(plateHead("V", "calib-agree-title", t("agreeTitle"), null, t("agreeNote"), t("pk_agree")));
  const fact = (k, v, sub) => el("div", { class: "agree-fact" }, el("dt", { text: k }), el("dd", null, v == null ? null : el("span", { class: "rf-num", text: v }), el("span", { class: "rf-sub", text: sub })));
  const aside = left ? fact(t("agreeAside"), String(left), t("agreeAsideSub", { r: ag.aside.needsReview, u: ag.aside.undecided + ag.aside.other })) : null;
  if (!ag.n) { box.append(el("p", { class: "empty-note", text: t("agreeNone") }), aside ? el("dl", { class: "agree-facts" }, aside) : null); return; }
  box.append(el("div", { class: "agree-pair" },
    el("div", { class: "two-inks", role: "img", "aria-label": t("agreeRateSub", { a: ag.agree, n: ag.n }), style: "--apart:" + inkApart(ag.observed).toFixed(4) },
      el("i", { class: "blot by-machine", style: "--i:1" }), el("i", { class: "blot by-hand", style: "--i:4" }), el("span", { class: "ink-of a", text: t("agreeMachine") }), el("span", { class: "ink-of b", text: t("agreeHand") })),
    el("dl", { class: "agree-facts" }, fact(t("agreeRate"), pct0(ag.observed), t("agreeRateSub", { a: ag.agree, n: ag.n })),
      ag.kappa == null ? fact(t("agreeKappa"), null, t("agreeKappaNull") + colon() + t("agreeKappaNullSub")) : fact(t("agreeKappa"), kappaText(ag.kappa), t("agreeKappaSub")), aside)));
}
// How far apart two equal discs stand, in diameters, when that share of each lies on the other.
function inkApart(share) {
  let a = 0, b = 1;
  for (let i = 0; i < 24; i++) { const d = (a + b) / 2, on = 2 / Math.PI * (Math.acos(d) - d * Math.sqrt(1 - d * d)); if (on > share) a = d; else b = d; }
  return (a + b) / 2;
}
const pct0 = x => (x == null ? "—" : Math.round(x * 100) + "%");
const kappaText = k => (k == null ? "—" : (k < 0 ? "−" : "") + Math.abs(k).toFixed(2));

// Plate V: whether the batch itself is whole, from the report where it says so and from the records otherwise.
// Why a record stopped: its last attempt's reason when the record has attempts (v4+), else its end.
const stopReason = r => { const a = Array.isArray(r.attempts) && r.attempts.length ? r.attempts[r.attempts.length - 1] : null; return (a && a.status !== "kept" && a.reason) || (r.end && r.end.reason); };
function renderCalibIntegrity(c) {
  const box = $("calib-int"), d = st.dataset, sup = d.supersededBy || {}, m = c.machine;
  box.append(plateHead("VI", "calib-int-title", t("plateIntegrity"), null, null, t("pk_integrity")));
  // What is in order is one sentence, what is not stands in lines of its own; the fingerprints, versions and files are kept
  // under one line for the day they are asked for.
  const dl = el("dl", { class: "kv integrity" }), tech = el("dl", { class: "kv integrity" }), fine = [];
  const into = to => (k, ...v) => to.append(el("dt", { text: k }), el("dd", null, ...v)), row = into(dl), kept = into(tech);
  if (c.checked) {
    const inReport = new Set(c.report.runs.map(x => x.runId)), missing = c.adopted.filter(r => !inReport.has(r.runId));
    if (m.cohortErrors.length) row(t("intCohort"), el("ul", null, m.cohortErrors.map(x => el("li", { class: "small stopped mono", text: x })))); else fine.push(t("intCohortOk"));
    if (missing.length) row(t("intMissing"), el("div", { class: "tags" }, missing.map(r => runButton(r.runId))));
  }
  const replaced = c.records.filter(r => sup[r.runId]);
  if (!replaced.length) fine.push(t("intSupOk"));
  else row(t("intSuperseded"), el("div", { class: "sup-list" }, replaced.map(r => el("div", { class: "small" }, runButton(r.runId),
    " " + t("intSupLine", { s: code(r.status) + " · " + code(stopReason(r)), usd: usd(r.usage ? r.usage.totalUsd : null) }) + " → ", runButton(sup[r.runId])))));
  const tr = M.transportOf(c.records, sup).filter(x => x.error);
  if (!tr.length) fine.push(t("intTransportOk"));
  else row(t("intTransport"), el("span", { text: t("intTransportLine", { n: tr.length }) + " " }),
    el("button", { type: "button", class: "btn-quiet", onclick: () => { st.callsOpen = c.batchId; setView("checks"); const n = $("calls-" + c.batchId); if (n) n.scrollIntoView({ block: "start" }); } }, t("openChecks")));
  const id = M.identityOf(c.batch, c.records, sup);
  const fps = m && m.fingerprints ? m.fingerprints.map(f => ({ value: f.system_fingerprint, conversations: f.conversations, adopted: f.adopted, superseded: f.superseded }))
    : ((id.roles.find(g => g.role === "student") || {}).fingerprints || []);
  const si = (m && m.servingIdentity) || id.servingIdentity;
  const many = m ? m.multipleFingerprints : id.multipleFingerprints;
  (many ? row : kept)(t("intIdentity"), el("div", { class: "small" }, t("servingIdentity", { r: t("role_student") }) + " ", el("strong", { text: si ? code(si) : t("notRecorded") })),
    fps.map(f => el("div", { class: "small mono", text: t("fpLine", { v: fpText(f.value), c: f.conversations, a: f.adopted, s: f.superseded }) })),
    many ? el("div", { class: "small stopped", text: t("multipleFingerprints") }) : null);
  const cache = M.cacheOf(c.batch, c.records), learner = cache.models.filter(x => x.role === "student");
  kept(t("intCache"), !c.records.length ? el("span", { class: "muted", text: t("noBatchRecords") }) : !cache.recorded ? el("span", { class: "muted", text: t("cacheNotRecorded") }) : learner.map(x => el("div", { class: "small", text: t("intCacheLine", { m: x.model, o: x.observed, c: x.calls }) })));
  const h = M.batchHistory(c.batch || {});
  if (h.status === "complete" && !h.earlierStop && !h.topUps.length) fine.push(t("intDone"));
  else row(t("intBatch"), el("span", { text: [t("nowStatus", { s: code(h.status) }), h.earlierStop ? t("earlierStop", { s: code(h.earlierStop), n: c.records.filter(r => r.restartOf).length }) : null,
    ...h.topUps.map(x => t("topUp", { from: usd(x.from), to: usd(x.to) }))].filter(Boolean).join(" · ") }));
  const b = c.batch || {};
  if (b.gate || b.phase) kept(t("intGate"), el("span", { text: [b.phase, b.gate ? tOr("gate_" + b.gate, b.gate) : null, b.probeSetVersion ? t("probeSet") + " " + b.probeSetVersion : null].filter(Boolean).join(" · ") }));
  if (b.calibrationSeries) kept(t("intSeries"), el("span", { class: "mono small", text: b.calibrationSeries + (b.seriesSpentUsd != null ? " · " + usd(b.seriesSpentUsd) : "") }));
  if (b.priorBatchIds && b.priorBatchIds.length) kept(t("intPrior"), el("span", { class: "mono small", text: b.priorBatchIds.join(", ") }));
  if (b.responseFormat) kept(t("intResponse"), el("span", { class: "mono small", text: JSON.stringify(b.responseFormat) }));
  if (m && m.pins) kept(t("intPins"), Object.entries(m.pins).map(([k, v]) => el("div", { class: "small mono", "data-tip": typeof v === "string" ? newTip(shortHash(v), v) : null,
    text: k + ": " + (v && typeof v === "object" ? [v.id, v.version, v.contentHash ? shortHash(v.contentHash) : null].filter(Boolean).join(" ") : shortHash(String(v))) })));
  const f = st.files;
  if (f && f.roots.length > 1) kept(t("intFolders"), el("ul", null, f.roots.map(x => el("li", { class: "small mono", text: x || "./" }))));
  kept(t("intFiles"), el("span", { class: "small", text: f ? t("filesLine", { r: f.records.size, b: f.batches.size, p: f.reports.size, e: f.expectations.length, i: f.ignored.length }) + " · " + t("filesLine2", { v: f.reviews.size, g: f.gates.length, s: f.probeSets.length }) : t("filesSample") }),
    f && f.ignored.length ? el("details", { class: "ignored" }, el("summary", { class: "small faint", text: t("filesIgnored", { n: f.ignored.length }) }),
      el("ul", null, f.ignored.slice(0, 200).map(x => el("li", { class: "small mono", text: x.path })))) : null);
  const more = techDetails("calib-int", tech);
  more.querySelector("summary").textContent = t("intMore");
  if (fine.length) box.append(el("p", { class: "int-fine" }, el("span", { class: "int-tick", "aria-hidden": "true", text: "✓" }), el("span", { text: (dl.children.length ? t("intFineToo") : "") + fine.join(st.lang === "zh" ? "，" : "; ") + (st.lang === "zh" ? "。" : ".") })));
  if (dl.children.length) box.append(dl);
  box.append(more, el("div", { class: "bcalls-foot" }, el("button", { type: "button", "data-tip": t("exportNote") + (f ? "" : "\n" + t("exportSynthetic")), onclick: () => exportPack(c.batchId) }, t("exportPack") + " ↓")));
}

// ---------- inference settings and usage ----------
// Small dollar amounts keep their digits: a probe batch can cost a cent.
const usdFine = x => (x == null ? "—" : "$" + (x >= 1 ? x.toFixed(2) : (Math.round(x * 1e7) / 1e7).toFixed(7).replace(/0+$/u, "").replace(/\.$/u, "")));
const latText = ms => (ms == null ? t("notMeasured") : t("sec2", { v: (ms / 1000).toFixed(2) }));
const ratioText = x => (x == null ? "" : "×" + x.toFixed(2));
// On the page four digits after the point say it; the hover has them all.
const usdShort = x => (x == null || x >= 1 ? usdFine(x) : "$" + (x < .0005 ? usdFine(x).slice(1) : x.toFixed(4)));
// A summed count is "not measured" when no call carried it, never zero; coverage says how many did.
const sumText = s => (s.known ? fmtInt(s.total) : t("notMeasured"));
const covText = (s, n) => t("coverage", { k: s.known, n });
const shortCommit = v => (v == null ? null : String(v).replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/gu, "$1"));
// How a model was asked to answer, in words: "reasoning High · max output 8192 · temperature not sent". Nothing is
// guessed: thinking switched on without an effort is "effort unknown", and an older record says what it does not have.
function inferenceText(p, full) {
  if (!p) return t("infMixed");
  const name = M.inferenceName(p);
  const head = name == null ? t("infUnrecorded") : name === "on" ? t("infOnUnknown") : t("infName", { n: name });
  if (!full || p.source === "none") return head;
  return [head, p.maxOutputTokens != null ? t("infMax", { n: p.maxOutputTokens }) : null,
    p.temperature !== undefined ? t("infTemp", { v: p.temperature }) : t(p.source === "inference" ? "infTempNotSent" : "infTempUnrecorded")].filter(Boolean).join("\u00a0· ");
}
// A batch's simulated student, from its first record (the comparison lists any batch whose records disagree).
const batchProfile = b => { const r = st.dataset.runs.find(x => x.batchId === b.batchId); return r ? M.studentProfile(r, b) : null; };
// One value of a comparison part as a short label; an object (a price table, the report's pins) by its version and hash.
const partText = (part, v) => (v == null ? t("notRecordedShort") : part === "temperature" && v === "not sent" ? t("notSent")
  : typeof v === "object" ? [v.version || null, shaHex(JSON.stringify(v)) ? "#" + shaHex(JSON.stringify(v)).slice(0, 8) : null].filter(Boolean).join(" · ")
    : part === "runner" ? shortCommit(v) : shortHash(String(v)));
const partsText = (part, vs) => (vs.length ? vs.map(v => partText(part, v)).join(", ") : "—");
const partsTip = vs => vs.filter(v => v != null).map(v => (typeof v === "object" ? JSON.stringify(v) : String(v))).join("\n") || null;

// The experiment's identity for the simulated student, in one line: what was asked and what answered, how it was
// asked to think, and the code and materials around it, each as the records and the report wrote it.
function calibIdentity(side, pair) {
  const P = side.parts, list = (part, vs) => vs.filter(v => v != null).map(v => partText(part, v)).join(", ");
  const item = (k, v, cls, tip) => (v ? el("span", { class: "ident-item", role: "listitem" }, el("span", { class: "ident-k", text: t(k) }),
    el("span", { class: "ident-v" + (cls ? " " + cls : ""), text: v, "data-tip": newTip(v, tip) })) : null);
  if (!side.calibration.records.length) return el("div", { class: "ident-row" },
    el("div", { class: "ident", role: "list", "aria-label": t("id_student") }, item("id_records", t("noBatchRecords"))));
  return el("div", { class: "ident-row" },
    el("div", { class: "ident", role: "list", "aria-label": t("id_student") },
      item("id_student", list("studentModel", P.studentModel) || t("notRecordedShort"), "mono"),
      item("id_returned", list("returnedModel", P.returnedModel), "mono"),
      item("id_inference", inferenceText(side.profile, true), "strong", side.profile ? t("infSource_" + side.profile.source) : null)),
    techDetails("calib-id", el("div", { class: "ident", role: "list", "aria-label": t("techDetails") },
      item("id_fingerprint", list("fingerprint", P.fingerprint), "mono"),
      item("id_runner", list("runner", P.runner), "mono", partsTip(P.runner.filter(Boolean))),
      item("id_checker", list("checker", P.checker), "mono"),
      item("id_card", list("card", P.card), "mono", partsTip(P.card.filter(Boolean))),
      item("id_protocol", list("protocol", P.protocol), "mono", partsTip(P.protocol.filter(Boolean))),
      item("id_probeSet", list("probeSet", P.probeSet), "mono"))),
    pair ? el("button", { type: "button", class: "btn-quiet", onclick: () => { [st.ccA, st.ccB] = pair; st.cmpTab = "calib"; setView("compare"); } }, t("idOpenCompare")) : null);
}
// The pair the calibration view's "compare" link opens: the default pair when this batch is in it, else this batch
// against the newest other batch of its kind.
function comparePairFor(batchId) {
  const d = st.dataset, list = M.calibrationBatches(d);
  if (list.length < 2) return null;
  const pair = M.defaultCalibrationPair(d);
  if (pair && pair.includes(batchId)) return pair;
  const me = list.find(b => b.batchId === batchId), other = list.filter(b => b.batchId !== batchId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const partner = other.find(b => me && b.kind === me.kind) || other[0];
  return [partner.batchId, batchId];
}

// Calibration Plate VI: what the simulated student's calls used. Counted from the calls themselves, every attempt
// included; the runner's own totals, when the batch or its report has them, sit beside them with whether they agree.
function renderCalibUsage(c, side) {
  const box = $("calib-usage"), u = side.usage;
  box.append(plateHead("VII", "calib-usage-title", t("plateUsage"), null, t("usageNote"), t("pk_usage")));
  if (!u.calls) { box.append(el("p", { class: "empty-note", text: t("u_noCalls") })); return; }
  // How many calls carry a count is said once for all of them; beside a figure only where some calls lack it.
  const cov = s => (s.known && s.known < u.calls ? covText(s, u.calls) : null);
  const fig = (label, value, sub, cov, tip) => el("div", { class: "rate-fig" }, el("span", { class: "rf-label", text: label }), el("span", { class: "rf-num", "data-tip": tip || null, text: value }),
    sub ? el("span", { class: "rf-sub", text: sub }) : null, cov ? el("span", { class: "rf-sub", text: cov }) : null);
  const perPos = u.usd.total != null && side.positions ? u.usd.total / side.positions : null;
  box.append(el("div", { class: "rates usage" },
    fig(t("u_output"), sumText(u.output), u.reasoning.known || u.visible.known ? t("u_outputSub", { r: sumText(u.reasoning), v: sumText(u.visible) }) : null, cov(u.output)),
    fig(t("u_usd"), usdShort(u.usd.total), perPos != null ? t("u_usdSub", { p: usdShort(perPos) }) : t("u_usdSubNoPos"), cov(u.usd), u.usd.total == null ? null : usdFine(u.usd.total)),
    fig(t("u_latency"), latText(u.latency.median), t("u_latencySub", { p: latText(u.latency.p90), m: latText(u.latency.max) }), cov(u.latency))));
  if (u.latency.known > 1) box.append(callDots(c.records.flatMap(r => (r.calls || []).filter(x => x && x.role === "student" && typeof x.latencyMs === "number" && x.latencyMs >= 0).map(x => ({ ms: x.latencyMs, n: x.n ?? null, r }))), u.latency));
  const dl = el("dl", { class: "kv integrity" });
  const row = (k, ...v) => dl.append(el("dt", { text: k }), el("dd", null, ...v));
  // Each count on one line with its coverage beside it.
  const val = (text, s) => el("span", null, text, cov(s) ? el("span", { class: "small faint", text: " · " + cov(s) }) : null);
  row(t("u_calls"), el("span", { text: t("u_callsLine", { n: u.calls, r: u.records }) + (u.notSent ? " · " + t("u_notSent", { n: u.notSent }) : "") }));
  row(t("u_input"), val(u.input.known ? t("u_inputLine", { n: fmtInt(u.input.total), h: sumText(u.cacheHit), m: sumText(u.cacheMiss) }) : t("notMeasured"), u.input));
  // Two counts no call carries are one line, not two.
  if (!u.reasoning.known && !u.visible.known) row(t("u_split"), el("span", { text: t("u_splitNone") }));
  else { row(t("u_reasoning"), val(sumText(u.reasoning), u.reasoning)); row(t("u_visible"), val(sumText(u.visible), u.visible)); }
  row(t("u_truncated"), val(u.truncated.known ? t("u_truncLine", { n: u.truncated.total }) : t("notMeasured"), u.truncated));
  if (u.emptyVisible) row(t("u_empty"), el("span", { class: "stopped", text: t("u_emptyLine", { n: u.emptyVisible }) }));
  if (u.usd.estimated) row(t("u_usd"), el("span", { class: "small", text: t("u_estimated", { n: u.usd.estimated }) }));
  const w = side.written;
  if (w) {
    const diff = M.usageDiffers(w, c.records), n = x => (x == null ? t("notMeasured") : fmtInt(x));
    row(t("u_written"), el("div", { class: "small mono", text: t("u_writtenLine", { o: n(w.outputTokens), r: n(w.reasoningTokens), v: n(w.visibleOutputTokens), u: usdFine(w.usd) }) }),
      el("div", { class: "small" + (diff.length ? " stopped" : " muted"), text: diff.length ? t("u_writtenBad", { f: diff.join(", ") }) : t("u_writtenOk") }));
  }
  if (side.reconciled) row(t("u_reconciled"), Object.entries(side.reconciled).map(([p, v]) => el("div", { class: "small mono", text: p + " " + usdFine(v) })));
  box.append(dl);
}

// Every call as one dot on a line of seconds, dots of one time on top of each other: how fast, how even and which one
// lagged is there at a look. Pointing at a dot names its call, a press opens the conversation at that message.
function callDots(calls, lat) {
  const lo = Math.min(...calls.map(x => x.ms)), hi = Math.max(...calls.map(x => x.ms)), H = 72;
  const s = svg("svg", { class: "dots", "aria-hidden": "true" }), read = el("span", { class: "dots-read", "aria-hidden": "true" }), at = ms => (hi > lo ? (ms - lo) / (hi - lo) : .5);
  const box = el("div", { class: "dots-plot", role: "img", "aria-label": t("dotsSay", { n: calls.length, a: latText(lo), m: latText(lat.median), b: latText(hi) }) }, s, el("span", { class: "at-mid", "aria-hidden": "true", text: t("dotsMid", { v: latText(lat.median) }) }), read);
  let spots = [], width = 0;
  const draw = () => {
    const w = box.clientWidth;
    if (!w || w === width) return;
    width = w; clear(s); s.setAttribute("viewBox", `0 0 ${w} ${H}`); s.setAttribute("height", String(H));
    // Dots of one time stand in a small heap, up to seven high; where heaps would run into each other the dots are smaller.
    let D = 10, heaps;
    const rows = () => Math.floor(H / D);
    do {
      D -= 1; heaps = [...M.groupBy([...calls].sort((a, b) => a.ms - b.ms), x => Math.round(at(x.ms) * (w - D) / D))].map(([i, xs]) => ({ x: D / 2 + i * D, xs, wide: Math.ceil(xs.length / rows()) * D }));
    } while (D > 3 && heaps.some((q, i) => i && q.x - heaps[i - 1].x < (q.wide + heaps[i - 1].wide) / 2));
    s.style.setProperty("--dot", (D * .72).toFixed(1) + "px");
    spots = heaps.flatMap(q => { const left = Math.max(D / 2, Math.min(w - q.wide + D / 2, q.x - (q.wide - D) / 2)); return q.xs.map((x, k) => ({ ...x, x: left + Math.floor(k / rows()) * D, y: H - D / 2 - k % rows() * D })); });
    const mid = D / 2 + at(lat.median) * (w - D);
    s.append(svg("line", { class: "mid", x1: mid, x2: mid, y1: 0, y2: H }), svg("path", { class: "all", d: spots.map(p => `M${p.x.toFixed(1)} ${p.y.toFixed(1)}h.01`).join("") }), svg("path", { class: "one", d: "" }));
    box.style.setProperty("--mid", (mid / w * 100).toFixed(2) + "%");
  };
  const near = e => { const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, far = 26; for (const p of spots) { const d = Math.hypot(p.x - x, p.y - y); if (d < far) { far = d; best = p; } } return best; };
  const show = p => {
    s.querySelector(".one")?.setAttribute("d", p ? `M${p.x.toFixed(1)} ${p.y.toFixed(1)}h.01` : ""); box.classList.toggle("on", !!p);
    read.textContent = p ? [latText(p.ms), runLabel(p.r), p.n == null ? null : t("msgN", { n: p.n })].filter(Boolean).join(" · ") : "";
    if (p) { read.style.left = Math.max(0, Math.min(width - read.offsetWidth, p.x - read.offsetWidth / 2)) + "px"; }
  };
  box.addEventListener("pointermove", e => show(near(e))); box.addEventListener("pointerleave", () => show(null));
  box.addEventListener("click", e => { const p = near(e); if (p) openRun(p.r.runId, false, p.n == null ? null : { n: p.n }); });
  if (window.ResizeObserver) new window.ResizeObserver(draw).observe(box);
  return el("figure", { class: "call-dots" }, el("figcaption", { text: t("dotsTitle", { n: calls.length }) }), box,
    el("div", { class: "dots-axis", "aria-hidden": "true" }, el("span", { text: t("dotsFast", { v: latText(lo) }) }), el("span", { text: t("dotsSlow", { v: latText(hi) }) })));
}

// ---------- Compare: two calibration or probe batches ----------
// What differs first, part by part; then the probes (or scripted tutors) both ran in each language from the same fixed
// prefix, each side's machine counts as its report gives them; then what the simulated student's calls used. Counts
// only: five repeats a cell decide nothing, and a diagnostic batch never stands in for a formal gate.
function renderCalibCompare() {
  const d = st.dataset, box = $("calib-compare"), list = M.calibrationBatches(d);
  box.append(plateHead("", "ccmp-title", t("ccmpTitle"), cmpTabs(), t("ccmpNote")));
  if (list.length < 2) { box.append(el("p", { class: "empty-note", text: t("ccmpNone") })); return; }
  const ids = list.map(b => b.batchId);
  if (!ids.includes(st.ccA) || !ids.includes(st.ccB)) [st.ccA, st.ccB] = M.defaultCalibrationPair(d) || [ids[1], ids[0]];
  const rerender = find => steady(() => { clear(box); renderCalibCompare(); relayout(); }, find);
  // The choice says the batch and its day; what the batch is for and how its student was asked to think stand on the page.
  const day = b => { const x = b.finishedAt || b.createdAt; return x ? " · " + new Date(x).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: yearIn(x), month: "short", day: "numeric" }) : ""; };
  const opts = list.map(b => [b.batchId, b.batchId + day(b)]), page = id => ({ name: batchOption(list.find(b => b.batchId === id)).split(" · ").slice(1).join(t("listComma")) });
  const book = el("div", { class: "book cmp-book" }, cmpPickers("ccmp", opts, st.ccA, st.ccB, (a, b) => { st.ccA = a; st.ccB = b; rerender(); }, [page(st.ccA), page(st.ccB)]));
  box.append(book, sideStrip(book, { name: st.ccA }, { name: st.ccB }));
  const cmp = M.calibrationCompare(d, st.ccA, st.ccB), A = cmp.a, B = cmp.b;
  if (cmp.diagnostic) box.append(el("p", { class: "ccmp-diag", role: "note" }, el("strong", { text: t("ccmpDiag") }), " " + t(A.cls === B.cls ? "ccmpClassesSame" : "ccmpClasses", { a: tOr("clsWord_" + A.cls, t("cls_" + A.cls)), b: tOr("clsWord_" + B.cls, t("cls_" + B.cls)) })));

  // What differs: every part, the differing ones first and in ink.
  const differs = new Set(cmp.changed);
  const rows = [...cmp.parts].sort((x, y) => (differs.has(y.part) ? 1 : 0) - (differs.has(x.part) ? 1 : 0)).map(p => el("div", { class: "drow" + (differs.has(p.part) ? " differs" : ""), role: "row" },
    el("span", { class: "dpart", role: "rowheader", text: t("cpart_" + p.part) }),
    el("span", { class: "dval mono", role: "cell", text: partsText(p.part, p.a), "data-tip": newTip(partsText(p.part, p.a), partsTip(p.a)) }),
    el("span", { class: "dval mono", role: "cell", text: p.same ? t("partSame") : partsText(p.part, p.b), "data-tip": p.same ? null : newTip(partsText(p.part, p.b), partsTip(p.b)) })));
  const table = el("div", { class: "dtable", role: "table" }, el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A · " + A.batchId }),
      el("span", { role: "columnheader", text: "B · " + B.batchId })), rows);
  const rest = [...rows].filter(r => !r.classList.contains("differs")).map(r => [r, r.firstChild.textContent]);
  box.append(el("div", { class: "block" }, el("h3", { text: t("diffTitle") }), table, foldRest("calib", table, rest, "restSame")));
  const names = cmp.changed.map(p => t("cpart_" + p)).join(st.lang === "zh" ? "、" : ", ");
  const notes = [!cmp.changes ? t("ccmpSame") : cmp.changes === 1 ? t("ccmpOne", { p: names }) : t("ccmpMany", { n: cmp.changes, p: names })];
  if (A.profile && B.profile && JSON.stringify(A.profile) === JSON.stringify(B.profile)) notes.push(t("ccmpProfileSame"));
  for (const [s, side] of [["A", A], ["B", B]]) if (side.mixedProfiles) notes.push(t("ccmpMixedSide", { s }));
  box.append(el("div", { class: "cmp-verdict unsure" }, el("div", { class: "cmp-notes" }, notes.map(n => el("p", { text: n })))));

  // The cells both ran: A and B on a 0–100% line, the counts beside it.
  const cellsBlock = el("div", { class: "block" }, el("h3", { text: t("ccmpCellsTitle") }));
  if (!cmp.cells.length) cellsBlock.append(el("p", { class: "empty-note", text: t("ccmpNoCells") }));
  else {
    const chart = el("div", { class: "spread cmp ccmp", role: "table", "aria-label": t("ccmpCellsTitle") });
    chart.append(el("div", { class: "srow counts axis-row", role: "row" }, el("span", { role: "columnheader" }),
      el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
      el("span", { class: "delta", role: "columnheader", text: "A → B" })));
    const frac = s => (s.pass == null ? "—" : s.pass) + "/" + s.runs;
    const srowOf = (label, a, b, strong, sub, cell) => track => {
      const open = cell && st.ccCell === cell;
      return el("div", { class: "srow counts" + (strong ? " overall" : "") + (open ? " open" : ""), role: "row" },
        el("span", { class: "card", role: "rowheader" }, cell ? cellPick(label, cell, open, () => { st.ccCell = open ? null : cell; rerender(() => cellButton(box, cell)); focusCell(box, cell); }) : el("span", { text: label }),
          sub ? el("span", { class: "ccmp-sub", text: sub }) : null),
        track, el("span", { class: "delta num", role: "cell", text: frac(a) + " → " + frac(b) }));
    };
    const row = (label, a, b, strong, sub, cell) => {
      const srow = srowOf(label, a, b, strong, sub, cell), ra = a.pass == null || !a.runs ? null : a.pass / a.runs, rb = b.pass == null || !b.runs ? null : b.pass / b.runs;
      const same = ra != null && rb != null && Math.round(ra * 50) === Math.round(rb * 50);
      const track = el("div", { class: "track", role: "cell", style: "--stack:" + (same && ra !== rb ? 2 : 1) });
      // Alike on both sides: the two marks stand side by side over the one place, with the word between them.
      if (ra != null && ra === rb) {
        const mk = (k, s) => { const tip = t("ccmpCellTip", { s: k, k: label, p: s.pass, n: s.runs, w: s.rewrites }); return el("span", { class: "mk " + k.toLowerCase(), "data-tip": tip, "aria-label": tip, tabindex: "0" }, k); };
        track.append(el("span", { class: "mk-same", style: `left:${ra * 100}%` }, mk("A", a), el("span", { class: "same-word", text: t("sameWord") }), mk("B", b)));
        return srow(track);
      }
      if (ra != null && rb != null) track.append(el("i", { class: "range", style: `left:${Math.min(ra, rb) * 100}%;width:${Math.abs(rb - ra) * 100}%` }));
      [["A", a, ra, 0], ["B", b, rb, same ? 1 : 0]].forEach(([k, s, r, stack]) => {
        if (r == null) return;
        const tip = t("ccmpCellTip", { s: k, k: label, p: s.pass, n: s.runs, w: s.rewrites });
        track.append(el("span", { class: "mk " + k.toLowerCase(), style: `left:${r * 100}%;--k:${stack}`, "data-v": r, "data-tip": tip, "aria-label": tip, tabindex: "0" }, k));
      });
      return srow(track);
    };
    const rw = (a, b) => (a || b ? t("ccmpRewrites", { a, b }) : null);
    // Every cell, or only those where B passed a smaller share than A, worst first; a cell opens both sides' runs.
    const rate = (x, side) => (x[side].pass == null || !x[side].runs ? null : x[side].pass / x[side].runs);
    const keyOf = x => x.key + "/" + x.lang;
    const shown = st.ccDrop === "all" ? cmp.cells : M.regressions(cmp.cells, rate, DROPS[st.ccDrop]).map(x => x.row);
    if (st.ccCell && !shown.some(x => keyOf(x) === st.ccCell)) st.ccCell = null;
    const byId = new Map(d.runs.map(r => [r.runId, r]));
    const res = x => el("li", null, el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(x.runId) },
      el("span", { text: byId.has(x.runId) ? "#" + byId.get(x.runId).repeat.index : shortRun(x.runId) }),
      el("span", { class: "tag" + (x.pass === false ? " crit" : ""), text: t(x.pass == null ? "res_none" : x.pass ? "res_pass" : "res_fail") })));
    chart.append(row(t("ccmpTotal"), cmp.totals.a, cmp.totals.b, true, t("ccmpRewrites", { a: cmp.totals.a.rewrites, b: cmp.totals.b.rewrites })));
    for (const x of shown) {
      chart.append(row(x.key + " · " + langShort(x.lang), x.a, x.b, false, rw(x.a.rewrites, x.b.rewrites), keyOf(x)));
      if (st.ccCell === keyOf(x)) chart.append(pairRow([["A", x.a.results.map(res)], ["B", x.b.results.map(res)]], () => { st.ccCell = null; rerender(() => cellButton(box, keyOf(x))); focusCell(box, keyOf(x)); }));
    }
    if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
    cellsBlock.append(dropTabs(st.ccDrop, cmp.cells, rate, k => { st.ccDrop = k; rerender(); }), el("div", { class: "spread-box" }, chart));
  }
  if (cmp.unmatched.length) cellsBlock.append(el("details", { class: "ccmp-unmatched" }, el("summary", { class: "small", text: t("ccmpUnmatched") + " · " + cmp.unmatched.length }),
    el("ul", null, cmp.unmatched.map(x => el("li", { class: "small" }, el("span", { class: "mono", text: x.key + " · " + langShort(x.lang) }), " · " + t("reason_" + x.reason))))));
  box.append(cellsBlock);

  // What the simulated student's calls used on each side. Tokens are set against each other only for one model.
  const ua = A.usage, ub = B.usage;
  const sumCell = (s, n) => (!s.known ? t("notMeasured") : fmtInt(s.total) + (s.known < n ? " (" + s.known + "/" + n + ")" : ""));
  const perPos = s => (s.usage.usd.total != null && s.positions ? s.usage.usd.total / s.positions : null);
  const ratio = (x, y) => (x != null && y != null && x > 0 ? y / x : null);
  const urow = (label, a, b, r, tipA, tipB) => el("tr", null, el("th", { scope: "row", class: "small", text: label }), el("td", { class: "num", "data-col": "A", text: a, "data-tip": tipA || null }),
    el("td", { class: "num", "data-col": "B", text: b, "data-tip": tipB || null }), el("td", { class: "num muted", "data-col": t("colRatio"), text: ratioText(r) }));
  const urows = [
    urow(t("cu_calls"), fmtInt(ua.calls), fmtInt(ub.calls), null),
    urow(t("cu_output"), sumCell(ua.output, ua.calls), sumCell(ub.output, ub.calls), cmp.ratios.output, covText(ua.output, ua.calls), covText(ub.output, ub.calls)),
    urow(t("cu_reasoning"), sumCell(ua.reasoning, ua.calls), sumCell(ub.reasoning, ub.calls), null, covText(ua.reasoning, ua.calls), covText(ub.reasoning, ub.calls)),
    urow(t("cu_visible"), sumCell(ua.visible, ua.calls), sumCell(ub.visible, ub.calls), null, covText(ua.visible, ua.calls), covText(ub.visible, ub.calls)),
    urow(t("cu_truncated"), ua.truncated.known ? String(ua.truncated.total) : t("notMeasured"), ub.truncated.known ? String(ub.truncated.total) : t("notMeasured"), null),
    urow(t("cu_empty"), String(ua.emptyVisible), String(ub.emptyVisible), null),
    urow(t("cu_usd"), usdFine(ua.usd.total), usdFine(ub.usd.total), cmp.ratios.usd),
    urow(t("cu_perPos"), usdFine(perPos(A)), usdFine(perPos(B)), ratio(perPos(A), perPos(B))),
    urow(t("cu_latency"), latText(ua.latency.median), latText(ub.latency.median), cmp.ratios.latency),
    urow(t("cu_p90"), latText(ua.latency.p90), latText(ub.latency.p90), ratio(ua.latency.p90, ub.latency.p90)),
  ];
  box.append(el("div", { class: "block" }, h3(t("ccmpUsageTitle"), t("usageNote")), smallTable(["", { text: "A", num: true }, { text: "B", num: true }, { text: t("colRatio"), num: true }], urows, "usage-table"),
    cmp.sameModel ? null : el("p", { class: "plate-warn", text: t("ccmpTokensOther") })));
  box.append(el("div", { class: "bcalls-foot" }, el("button", { type: "button", "data-tip": t("ccmpExportNote") + (st.files ? "" : "\n" + t("exportSynthetic")), onclick: () => exportCompare(cmp) }, t("ccmpExport") + " ↓")));
}
// The comparison as files an agent or a person can read without the page: every part, every cell and the usage of
// both sides, with the rules that keep a diagnostic comparison out of any gate.
async function exportCompare(cmp) {
  const d = st.dataset, P = globalThis.PremiumReviewPack;
  if (!d || !P) return;
  const name = "compare-" + cmp.a.batchId + "-vs-" + cmp.b.batchId, exportedAt = new Date().toISOString(), synthetic = !st.files;
  const cellOut = c => (c ? { runs: c.runs, machinePass: c.pass, checked: c.checked, rewrites: c.rewrites, prefixHashes: c.prefixes } : null);
  const side = s => {
    const L = M.packLayers(d, s.batchId);
    return { batchId: s.batchId, class: s.cls, kind: s.kind, gate: s.gate, createdAt: s.createdAt, adoptedRecords: s.adopted, machine: L.machine,
      inference: L.inference, usage: L.usage, acceptedPositions: s.positions, reconciledUsd: s.reconciled };
  };
  const body = {
    schema: "tutorbench.observatory-calibration-compare", schemaVersion: 1, exportedAt,
    source: synthetic ? { kind: "synthetic-sample" } : { kind: "folder", name: st.source.name || null, runsFolders: st.files.roots },
    diagnostic: cmp.diagnostic, classes: { a: cmp.a.cls, b: cmp.b.cls }, a: side(cmp.a), b: side(cmp.b),
    changes: cmp.changes, changed: cmp.changed, parts: cmp.parts, sameModel: cmp.sameModel, ratios: cmp.ratios, totals: cmp.totals,
    cells: cmp.cells.map(x => ({ key: x.key, language: x.lang, prefixHash: x.prefixHash, a: cellOut(x.a), b: cellOut(x.b) })),
    unmatched: cmp.unmatched.map(x => ({ key: x.key, language: x.lang, reason: x.reason, a: cellOut(x.a), b: cellOut(x.b) })),
    rules: [
      "A diagnostic comparison is for choosing a setup only; it never stands in for a formal gate.",
      "Cell counts are copied from each batch's checker report. The page judges nothing and claims no significance.",
      "Cells are matched only when both sides ran them from the same fixed prefix hash.",
      "Token counts are set against each other only when both sides asked the same model.",
      "A usage count that no call carried is null (not measured), never zero.",
    ],
  };
  const ua = cmp.a.usage, ub = cmp.b.usage, note = P.readme("TutorBench Observatory · calibration comparison", "TutorBench Observatory · 校准对照"), say = note.say;
  // One figure of both sides, in each language: null is "not measured", never zero.
  const two = (en, zh, a, b, ratio, more) => { const n = (x, z) => (x == null ? (z ? "未测" : "not measured") : String(x)), r = ratio != null ? " (B/A " + ratio.toFixed(3) + ")" : "";
    say("- " + en + ": A " + n(a) + " · B " + n(b) + r + (more ? more[0] : ""), "- " + zh + "：A " + n(a, 1) + " · B " + n(b, 1) + r + (more ? more[1] : "")); };
  for (const k of ["a", "b"]) {
    const x = cmp[k], inf = x.profile ? M.inferenceName(x.profile) : null, side = k.toUpperCase();
    say(side + ": " + x.batchId + " (" + x.cls + (x.profile ? ", " + (inf || "inference not recorded") : "") + ")", side + "：" + x.batchId + "（" + x.cls + (x.profile ? "，" + (inf || "推理配置未记录") : "") + "）");
  }
  say("Exported: " + P.when(exportedAt), "导出时间：" + P.when(exportedAt));
  say("Source: " + (synthetic ? "synthetic sample bundled with the page" : "folder \"" + (st.source.name || "") + "\""), "来源：" + (synthetic ? "页面自带的合成示例" : "打开的文件夹“" + (st.source.name || "") + "”"));
  say("");
  if (cmp.diagnostic) { say("DIAGNOSTIC: for choosing a setup only, never a formal gate.", "诊断对照只用来挑配置，不能代替正式门槛。"); say(""); }
  say("RESULT", "【结果】");
  say("- What differs: " + (cmp.changes ? cmp.changes + " parts: " + cmp.changed.join(", ") : "nothing"), "- 哪里不一样：" + (cmp.changes ? cmp.changes + " 处：" + cmp.changed.join("、") : "都一样"));
  const gone = cmp.unmatched.length;
  say("- Matched cells: " + cmp.cells.length + (gone ? " · not matched: " + gone : ""), "- 对上的格子：" + cmp.cells.length + (gone ? " · 没对上 " + gone : ""));
  two("Machine pass", "机器通过", cmp.totals.a.pass + "/" + cmp.totals.a.runs, cmp.totals.b.pass + "/" + cmp.totals.b.runs);
  two("Rewrites", "改写", cmp.totals.a.rewrites, cmp.totals.b.rewrites);
  two("Student calls", "学生调用", ua.calls, ub.calls);
  two("Billed output tokens", "计费输出 Token", ua.output.total, ub.output.total, cmp.ratios.output, cmp.ratios.output == null && !cmp.sameModel ? [" (different models, not compared)", "（模型不同，不比）"] : null);
  two("Of these, reasoning", "其中推理 Token", ua.reasoning.total, ub.reasoning.total);
  two("Of these, visible", "其中可见 Token", ua.visible.total, ub.visible.total);
  two("Estimated USD", "估算费用（美元）", ua.usd.total, ub.usd.total, cmp.ratios.usd, [" · price-table estimates, not reconciled", " · 价目表估算，未对账"]);
  two("Median latency, ms", "延迟中位数（毫秒）", ua.latency.median, ub.latency.median, cmp.ratios.latency);
  say("");
  say("FILES", "【文件】");
  say("- " + name + ".json: every part, cell and usage figure, with the rules", "- " + name + ".json：全部差异、格子和用量，附规则");
  say("- compare-cells.csv: one row per cell, matched or not", "- compare-cells.csv：每格一行，含没对上的");
  say("- SHA256SUMS.txt: SHA-256 of every other file here", "- SHA256SUMS.txt：包内其余文件的 SHA-256");
  say("");
  say("LIMITS", "【限制】");
  say("- Counts are copied from each batch's checker report; nothing is re-checked and no significance is claimed.", "- 数照抄检查器报告，不重算，不说显著。");
  say("- The page does not read the ledger database, re-run the checker or check provider invoices.", "- 页面不读账本数据库，不重跑检查器，不核对厂商账单。");
  const files = [
    { path: name + ".json", data: JSON.stringify(body, null, 2) + "\n" },
    { path: "compare-cells.csv", data: P.csv(M.COMPARE_CELL_COLUMNS, M.compareCellRows(cmp)) },
    { path: "README.txt", data: note.text() },
  ];
  files.push({ path: "SHA256SUMS.txt", data: files.map(f => P.sha256(P.bytesOf(f.data)) + "  " + f.path).join("\n") + "\n" });
  saveZip(P.zip(files.map(f => ({ path: name + "/" + f.path, data: f.data })), exportedAt), name + ".zip");
}
const saveZip = (bytes, filename) => saveFile(bytes, filename, "application/zip");
function saveFile(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = el("a", { href: url, download: filename, hidden: true });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
