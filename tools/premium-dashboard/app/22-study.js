// Observatory, part 22 of 23: Study records, student calibration dependencies and pre-run checks (OBS-002 B8-B; Phase A
// design §10, P-5, P-6 and P-8), inside the existing dossier and new evaluation: chapter I's research question and the
// record's batches by scoring protocol, chapter II's spec source, chapter V's student calibration dependency and its
// boundary, and Plate IV's pre-run checks.
// index.html loads app/00 to app/23 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// Every relation shown here is Core's answer (B8-A, through the local helper), read by study.js's reader into the
// page's own views. Until B8-A is wired the page asks nothing and every plate says so. The page never infers a study
// record, a calibration dependency, a scoring protocol or an eligibility from batch ids, folders, times, a calibration
// series, prior batches or fingerprints, and never adds or averages denominators or scores across scoring protocols.
"use strict";
/* global DOS, M, WB_TOKEN, catEntry, el, fmtInt, limitsList, openDossier, plate, st, t, when */
/* exported calibRow, calibPlate, preBlock, preHold, prePut, specPlate, studyHeadLine, studyPlate */

const SY = globalThis.ObservatoryStudy;
// What Core said about each dossier's batch, by dossier id: the study view the reader made (study.js). Nothing is held
// until B8-A is wired.
function syState() {
  if (!st.sy) st.sy = { views: new Map() };
  return st.sy;
}
const syIdle = () => (SY.WIRED ? (WB_TOKEN ? "idle" : "offline") : "unwired");
function studyOf(e) {
  return (e && syState().views.get(e.id)) || { state: syIdle() };
}
// The state as one line: what the page holds and why it shows nothing more.
function syStateLine(v) {
  const s = SY.STATES.includes(v.state) ? v.state : "invalid";
  const text = s === "ok" ? t("syState_ok", { t: v.readAt ? when(v.readAt) : "—" }) : s === "failed" ? t("syState_failed", { e: v.error || "—" }) : t("syState_" + s);
  return el("span", { class: "rc-state sy-state sy-" + s, text });
}
const syRows = rows => el("dl", { class: "de-list sy-list" }, rows.filter(Boolean).map(([k, x]) => el("div", null, el("dt", { text: k }), el("dd", null, x))));
const syHash = x => (typeof x === "string" && x ? el("span", { class: "mono", "data-tip": x, text: x.replace(/^sha256:/u, "").slice(0, 12) + "…" }) : el("span", { class: "faint", text: "—" }));
const syText = x => (typeof x === "string" && x.trim() ? x : null);

// ---------- chapter I: the research question, the record and its batches ----------
function studyPlate(e) {
  const sec = plate("study", t("syTitle"), t("syAbout"));
  const v = studyOf(e);
  sec.append(syRows([[t("syStateK"), syStateLine(v)], [t("syFrom"), t("syFromWhat")]]));
  if (v.state === "ok") for (const r of v.records || []) sec.append(syRecord(e, r));
  sec.append(limitsList([{ level: "note", text: t("syRuleOnly") }, { level: "note", text: t("syRuleProtocols") }]));
  return sec;
}
function syRecord(e, r) {
  const d = r.design || {}, claims = (r.claims || []).filter(syText);
  const box = el("div", { class: "sy-record" });
  box.append(syRows([
    [t("syQuestion"), el("span", { class: "sy-question", text: syText(r.question) || "—" })],
    [t("syDesign"), [syText(d.type) || "—", d.holdFixed && d.holdFixed.length ? " · " + t("syHold", { l: d.holdFixed.join(", ") }) : ""].join("")],
    [t("syMetric"), syText(r.metric) || "—"],
    claims.length ? [t("syClaims"), el("span", null, el("span", { text: claims.join(st.lang === "zh" ? "；" : "; ") }), el("span", { class: "faint", text: " · " + t("syClaimsNote") }))] : null,
    [t("syRecord"), el("span", null, el("span", { class: "mono", text: r.id + " · " }), syHash(r.sha256))],
  ]));
  box.append(syBatches(e, r.batches || []));
  return box;
}
// The record's batches by scoring protocol, each with its own denominator only (as its own dossier counts it, under the
// judge configuration it used first). Never a total, an average or a common axis across groups; within a group, only
// a total Core gives would be shown, and none is given yet.
function syBatches(e, batches) {
  const groups = SY.groupByProtocol(batches);
  const body = el("tbody");
  for (const g of groups) {
    const head = g.key === null ? t("syGroupUnknown") : t(g.batches.length === 1 ? "syGroupOne" : "syGroup", { p: g.label, n: g.batches.length });
    body.append(el("tr", { class: "sy-group" + (g.key === null ? " sy-group-unknown" : "") }, el("th", { scope: "colgroup", colspan: "4", text: head })));
    for (const b of g.batches) body.append(syBatchRow(e, b));
  }
  return el("div", { class: "sy-batches" }, el("h3", { text: t("syBatches", { n: batches.length }) }),
    el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table sy-table" },
      el("thead", null, el("tr", null, ["syColBatch", "syColRole", "syColLink", "syColDen"].map(k => el("th", { scope: "col", text: t(k) })))), body)));
}
function syBatchRow(e, b) {
  const id = "premium/" + b.batchId, here = e.batchId === b.batchId, there = !here && catEntry(id);
  const link = SY.linkState(b.link);
  const name = there ? el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier(id, "conclusion") }, b.batchId)
    : el("span", { class: "mono", text: b.batchId });
  return el("tr", { class: "sy-batch" + (here ? " sy-here" : "") + " dr-" + (link === "verified" ? "done" : link === "unknown" ? "unknown" : "issue") },
    el("th", { scope: "row" }, name, here ? el("span", { class: "faint small", text: " · " + t("syHere") }) : null),
    el("td", { text: syText(b.role) || "—" }),
    el("td", { class: "dr-state", text: t("syLink_" + link) }),
    el("td", { class: "sy-den", text: syDenWord(b.batchId) }));
}
// This page's own count of one batch, under the judge configuration it used first; only when the page holds that batch
// from one folder, since two folders with one batch id cannot be told apart from here.
function syDenWord(batchId) {
  const d = st.dataset, roots = st.files && st.files.batchRoots ? st.files.batchRoots.get(batchId) : null;
  const runs = d ? d.runs.filter(r => r.batchId === batchId) : [];
  if (!runs.length) return t("syDenNone");
  if (roots && roots.size > 1) return t("syDenFolders", { n: roots.size });
  const version = DOS.batchJudgeVersions(runs)[0] || null;
  const a = DOS.premiumConclusion(runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy)), M).all;
  return t("syDen", { s: fmtInt(a.scored), n: fmtInt(a.total), v: version || "—" });
}
// The dossier's header names the record only when Core verified it.
function studyHeadLine(e) {
  const v = studyOf(e);
  if (v.state !== "ok" || !v.records || !v.records.length) return null;
  return el("p", { class: "dos-rel sy-head small" }, v.records.flatMap((r, i) => [i ? el("span", { class: "faint", text: " · " }) : null,
    el("span", { class: "faint", text: t("syRecord") + " " }),
    el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier(e.id, "conclusion") }, r.id),
    syText(r.question) ? el("span", { class: "sy-head-q", text: " " + r.question }) : null]));
}

// ---------- chapter II: the spec the batch's config was compiled from ----------
function specPlate(e) {
  const sec = plate("spec", t("sySpecTitle"), t("sySpecAbout"));
  const v = studyOf(e);
  const rows = [[t("syStateK"), syStateLine(v)]];
  if (v.state === "ok") for (const r of v.records || []) {
    const s = r.spec || {}, state = SY.specState(s.state);
    rows.push([t("syRecord"), el("span", { class: "mono", text: r.id })], [t("sySpecSource"), syHash(s.source)], [t("sySpecConfig"), syHash(s.config)],
      [t("sySpecCheck"), el("span", { class: "sy-spec sy-spec-" + state, text: t("sySpec_" + state) })], syText(s.note) ? [t("sySpecNote"), s.note] : null);
  }
  sec.append(syRows(rows));
  sec.append(limitsList([{ level: "note", text: t("sySpecRule") }]));
  return sec;
}

// ---------- chapter V: the student calibration dependency ----------
// The calibration row of the reliability table: [state, what]. A calibration batch is itself; otherwise only Core's
// verified answer moves the row from "not established". The same series or a prior batch is never a dependency.
function calibRow(e) {
  const link = DOS.calibrationLink(e), v = studyOf(e);
  const state = SY.calibrationState(v, link.state === "self");
  const not = link.notDependency.length ? t("drCalibNotThese", { l: link.notDependency.map(r => r.value).join(", ") }) : null;
  const join = xs => xs.filter(Boolean).join(st.lang === "zh" ? "" : " ");
  if (state === "self") return ["self", t("drCalibSelf")];
  if (state === "unset") return ["unset", join([t(v.state === "unwired" ? "drCalibUnwired" : "drCalibUnset"), not])];
  const deps = v.calibration.deps || [];
  if (state === "none") return ["none", join([t("drCalibNone"), not])];
  if (state === "verified") return ["verified", t("drCalibVerified", { l: deps.map(d => d.batchId + " (" + syVerdictWord(d.verdict) + " · " + t("syBoundary_" + SY.boundaryState(d.boundary)) + ")").join(", ") })];
  return [state === "unverified" || state === "unknown" ? "unknown" : "issue", join([t("drCalib_" + state), not])];
}
const syVerdictWord = v => (SY.verdictOf(v) ? t("syVerdict_" + v) : t("syVerdictOther", { w: String(v == null ? "—" : v) }));
function calibPlate(e) {
  const link = DOS.calibrationLink(e);
  if (link.state === "self") return null;
  const sec = plate("calib-dep", t("syCalTitle"), t("syCalAbout"));
  const v = studyOf(e);
  sec.append(syRows([[t("syStateK"), syStateLine(v)], v.state === "ok" && v.calibration ? [t("syCalDep"), t("syCal_" + SY.calibrationState(v, false))] : null]));
  if (v.state === "ok" && v.calibration) for (const d of v.calibration.deps || []) sec.append(syDep(d));
  sec.append(limitsList([{ level: "note", text: t("syCalRule") }, { level: "note", text: t("syCalRuleBoundary") }]));
  return sec;
}
function syDep(d) {
  const id = "premium/" + d.batchId, there = catEntry(id), boundary = SY.boundaryState(d.boundary);
  const box = el("div", { class: "sy-dep" });
  box.append(el("h3", null, t("syCalBatch") + " ", there ? el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier(id, "conclusion") }, d.batchId)
    : el("span", { class: "mono", text: d.batchId })));
  box.append(syRows([
    [t("syCalVerdict"), syVerdictWord(d.verdict)],
    [t("syCalAt"), d.at ? when(d.at) : "—"],
    [t("syCalBoundary"), el("span", { class: "sy-boundary sy-b-" + boundary, text: t("syBoundary_" + boundary) })],
  ]));
  const scope = d.scope || [];
  if (scope.length) box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table sy-scope" },
    el("thead", null, el("tr", null, ["syColDim", "syColCal", "syColEval", "syColCov"].map(k => el("th", { scope: "col", text: t(k) })))),
    el("tbody", null, scope.map(x => {
      const cov = SY.coveredState(x.covered), dim = t("syDim_" + x.dim);
      return el("tr", { class: "dr-" + (cov === "yes" ? "done" : cov === "no" ? "issue" : "unknown") },
        el("th", { scope: "row", text: dim === "syDim_" + x.dim ? String(x.dim) : dim }),
        el("td", { class: "mono", text: (x.calibrated || []).join(", ") || "—" }),
        el("td", { class: "mono", text: (x.evaluated || []).join(", ") || "—" }),
        el("td", { class: "dr-state", text: t("syCov_" + cov) }));
    })))));
  return box;
}

// ---------- Plate IV: the pre-run checks ----------
// The plan's pre-run view (study.js): what the reader made of Core's checks for this very plan; nothing until B8-A is
// wired. Held on the plan's entry, so a plan made again starts without one.
const preOf = entry => (entry && entry.pre) || { state: SY.WIRED ? "absent" : "unwired" };
// The workbench's gate (app/11, wbGate) asks this: Core's checks saying block hold the confirmation and the start.
const preHold = entry => SY.preflightHold(preOf(entry));
// The only way a pre-run view reaches a plan (B8-A's reader, and the frame's tests): any change in what Core says about
// this plan's checks withdraws its confirmation and ticks, so a block lifted later never brings an old confirmation back.
function prePut(entry, view) {
  if (!entry) return;
  const before = JSON.stringify(entry.pre || null), after = JSON.stringify(view || null);
  entry.pre = view || null;
  if (before !== after) { entry.confirm = null; entry.ticks = null; }
}
function preBlock(entry) {
  const v = preOf(entry), box = el("div", { class: "ne-pre", id: "ne-pre" });
  box.append(el("h3", { class: "ne-sub", text: t("syPreTitle") }));
  if (v.state !== "ok") {
    box.append(el("p", { class: "small ne-pre-state ne-pre-" + (v.state === "unwired" ? "unwired" : "unknown"), text: t(v.state === "unwired" ? "syPreUnwired" : v.state === "invalid" ? "syPreInvalid" : "syPreAbsent") }));
    return box;
  }
  const overall = SY.preState(v.overall);
  box.classList.add("ne-pre-" + overall);
  box.append(el("p", { class: "ne-pre-overall" }, el("span", { class: "faint", text: t("syPreOverall") + " " }), el("strong", { class: "ne-pre-s ne-pre-s-" + overall, text: t("syPre_" + overall) }),
    overall === "block" ? el("span", { class: "small", text: " · " + t("syPreBlocked") }) : overall === "pass" ? null : el("span", { class: "small", text: " · " + t("syPreNotPass") })));
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table ne-pre-table" },
    el("thead", null, el("tr", null, ["syPreColCheck", "syPreColState", "syPreColWhat"].map(k => el("th", { scope: "col", text: t(k) })))),
    el("tbody", null, (v.items || []).map(x => {
      const s = SY.preState(x.status), name = t("syPreCheck_" + x.code);
      return el("tr", { class: "ne-pre-row dr-" + (s === "pass" ? "done" : s === "block" ? "issue" : "unknown") },
        el("th", { scope: "row", text: name === "syPreCheck_" + x.code ? String(x.code) : name }),
        el("td", { class: "dr-state", text: t("syPre_" + s) }),
        el("td", { class: "dr-what", text: syText(x.detail) || "—" }));
    })))));
  return box;
}
