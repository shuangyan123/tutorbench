// Observatory, part 23 of 24: Evaluation protocols in the new evaluation (OBS-002 B9-B, prepared alongside Codex's B9-A;
// Phase A design: protocols are items of one catalogue, never first-level entries). The choice of protocol sits at
// the head of the new evaluation, above the ways in, and a table says how each protocol counts. Premium keeps every
// way in it had (app/18 and app/19, on Core's contracts B4 to B8). TutorEval, which has no plan, run or progress
// contract yet, is drawn as a labelled interaction prototype.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// The prototype reads nothing, asks nothing and starts nothing: no request leaves the page while it is on screen, no
// state in it is said to be checked, and it has no plan, confirm or start control. Every fact a contract would give is
// written "no contract yet" (never blank, never 0, never estimated). The few choices it offers (which cases, the report
// language) change only its own drawing; they are kept in memory for this page, never saved, sent or put in the address.
// Each protocol's unit, denominators, run states and eligibility are its own (protocols.js); nothing here converts,
// adds or sets side by side one protocol's numbers with another's.
"use strict";
/* global $, el, neState, neTouch, render, t, wbAlert, wbHead, wbState */
/* exported PR, neProto, prChooser, prLive, prSwitch, renderProto */

const PR = globalThis.ObservatoryProtocols;
// The selections a corpus replay knows (TutorResponseCorpusEvaluationSelection.mode, src/contracts/tutor-response-corpus.ts),
// each with the command-line options that ask for it.
const TP_SELECT = [["all_available", ""], ["explicit_cases", "--case"], ["available_limit", "--limit"], ["explicit_cases_limit", "--case + --limit"]];
// What a TutorEval plan, its calls, its pre-run checks and its executions will have to state (B9-INTERFACES.zh-CN.md).
const TP_PLAN = ["corpus", "selection", "size", "scoring", "judge", "out", "can"];
const TP_CALLS = ["tutor", "judge", "money"];
const TP_CHECKS = ["plan", "corpus", "selection", "scoring", "judge", "out", "authorization", "qualification"];
const TP_RUN = ["progress", "stop", "resume", "attribution", "result"];

const neProto = () => { const ne = neState(); return PR.IDS.includes(ne.proto) ? ne.proto : "premium"; };
// The protocol, switched by its buttons or by the address under the ways in's rule (R02): a switch that changes it
// withdraws every confirmation; naming the same protocol again changes nothing. True when it changed.
function prSwitch(id) {
  const ne = neState(), to = PR.IDS.includes(id) ? id : "premium";
  if (neProto() === to) return false;
  ne.proto = to;
  neTouch();
  return true;
}
function prSet(id) { if (prSwitch(id)) render(); }
// The prototype's own choices: in memory, for this page only.
function tpState() {
  const ne = neState();
  if (!ne.tp) ne.tp = { select: "all_available", n: 5, full: false, locale: "en" };
  return ne.tp;
}

// ---------- the choice of protocol ----------
function prChooser() {
  const now = neProto();
  const box = el("div", { class: "pr-opts", id: "pr-choose", role: "group", "aria-labelledby": "pr-choose-k" });
  for (const p of PR.PROTOCOLS) {
    const on = p.id === now;
    box.append(el("button", { type: "button", class: "pr-opt" + (p.contract === "formal" ? "" : " pr-opt-proto"), "data-proto": p.id, "aria-pressed": on ? "true" : "false",
      onclick: () => prSet(p.id) },
    el("span", { class: "pr-opt-name", text: t("prName_" + p.id) }),
    el("span", { class: "pr-opt-line", text: t("prLine_" + p.id) }),
    el("span", { class: "pr-opt-state" + (p.contract === "formal" ? "" : " pr-await"), text: t(p.contract === "formal" ? "prFormal" : "prAwaited", { c: p.contractRef.join(", ") }) })));
  }
  return el("div", { class: "pr-choose" }, el("span", { class: "kicker", id: "pr-choose-k", text: t("prTitle") }), box, prTable());
}
// How each protocol counts, one column each, from the registry's words. Nothing in one column is reckoned from the other.
function prTable() {
  const ne = neState();
  const rows = ["unit", "den", "score", "items", "run", "elig", "exec", "contract"];
  const cell = (p, k) => (k === "contract" ? (p.contract === "formal" ? p.contractRef.join(" · ") : t("prAwaited", { c: p.contractRef.join(", ") })) : t("prCell_" + p.id + "_" + k));
  const d = el("details", { class: "pr-how", id: "pr-table", open: ne.prOpen ? true : null, ontoggle: e => { ne.prOpen = e.target.open; } },
    el("summary", { class: "small", text: t("prTableTitle") }),
    el("p", { class: "small pr-how-note", text: t("prNote") }),
    el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table pr-how-table" },
      el("thead", null, el("tr", null, el("th", { scope: "col", text: t("prColAspect") }), ...PR.PROTOCOLS.map(p => el("th", { scope: "col", text: t("prName_" + p.id) })))),
      el("tbody", null, rows.map(k => el("tr", { "data-row": k }, el("th", { scope: "row", text: t("prRow_" + k) }),
        ...PR.PROTOCOLS.map(p => el("td", { class: "pr-cell" + (k === "run" && !p.runStates.length ? " pr-await" : ""), "data-proto": p.id, text: cell(p, k) }))))))),
    el("p", { class: "small faint pr-how-src" }, t("prSources"), " ", ...PR.PROTOCOLS.flatMap((p, i) => [i ? " · " : "", t("prSrcOf", { p: t("prName_" + p.id) }), ...p.sources.flatMap((s, j) => [j ? ", " : "", el("code", { text: s })])])));
  return d;
}

// ---------- TutorEval: the interaction prototype ----------
const tpAwait = () => el("span", { class: "tp-await", text: t("tpAwait") });
function tpPlate(n, title, ...kids) {
  const sec = el("section", { class: "sec wb-plate ne-plate tp-plate", id: "tp-" + n, "aria-labelledby": "tp-" + n + "-title" });
  const head = wbHead(n, "tpKind_" + n, title, el("span", { class: "tp-tag", text: t("tpTag") }));
  head.querySelector("h2").id = "tp-" + n + "-title";
  sec.append(head, ...kids);
  return sec;
}
function tpRow(key, label, control, note) {
  return el("div", { class: "ne-row", "data-row": key }, el("span", { class: "ne-k", id: "tp-k-" + key, text: label }),
    el("div", { class: "ne-v" }, control, note ? el("p", { class: "ne-note small", text: note }) : null));
}
// A list of what a contract will have to state, each "no contract yet".
function tpList(id, keys, prefix, head) {
  return el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table tp-list", id },
    el("thead", null, el("tr", null, el("th", { scope: "col", text: t(head) }), el("th", { scope: "col", text: t("tpColNow") }))),
    el("tbody", null, keys.map(k => el("tr", { "data-item": k }, el("th", { scope: "row", text: t(prefix + k) }), el("td", null, tpAwait()))))));
}
function renderProto(box) {
  const tp = tpState();
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }),
    el("div", { class: "ne-top" }, prChooser(),
      el("div", { class: "ne-modes tp-modes", role: "group", "aria-label": t("neModes") },
        el("span", { class: "ne-mode tp-mode" }, el("span", { class: "ne-mode-name", text: t("tpWay") }), el("span", { class: "ne-mode-line", text: t("tpWayLine") })))),
    el("div", { class: "tp-banner", id: "tp-banner", role: "note" },
      el("p", { class: "tp-banner-k", text: t("tpKicker") }),
      el("p", { text: t("tpBanner") }),
      el("p", { class: "small", text: t("tpToday") }),
      el("p", { class: "small tp-running", id: "tp-running", hidden: true, text: t("tpRunning") })),
    tpPlateOne(tp),
    tpPlate(2, t("tpTitle_2"), el("p", { class: "tp-lead", text: t("tpLead_2") }), tpList("tp-plan", TP_PLAN, "tpPlan_", "tpColItem")),
    tpPlate(3, t("tpTitle_3"), el("p", { class: "tp-lead", text: t("tpLead_3") }), tpList("tp-calls", TP_CALLS, "tpCalls_", "tpColItem")),
    tpPlate(4, t("tpTitle_4"), el("p", { class: "tp-lead", text: t("tpLead_4") }), el("h3", { class: "ne-sub", text: t("tpChecksTitle") }), tpList("tp-checks", TP_CHECKS, "tpCheck_", "tpColCheck"),
      el("p", { class: "small tp-none", text: t("tpNoConfirm") })),
    tpPlate(5, t("tpTitle_5"), el("p", { class: "tp-lead", text: t("tpLead_5") }), tpList("tp-run", TP_RUN, "tpRun_", "tpColShown")));
  prLive();
  wbAlert();
}
function tpPlateOne(tp) {
  const redraw = () => { const old = $("tp-1"); if (old) old.replaceWith(tpPlateOne(tp)); };
  const form = el("div", { class: "ne-form" });
  form.append(tpRow("corpus", t("tpCorpus"),
    el("select", { id: "tp-corpus", class: "mono", disabled: true, "aria-describedby": "tp-k-corpus" }, el("option", { value: "", text: t("tpCorpusNone") })), t("tpCorpusNote")));
  form.append(tpRow("select", t("tpSelect"), el("div", { class: "ne-choices", role: "radiogroup", "aria-labelledby": "tp-k-select" },
    ...TP_SELECT.map(([v, flag]) => el("label", { class: "ne-choice" },
      el("input", { type: "radio", name: "tp-select", id: "tp-select-" + v, value: v, checked: tp.select === v, onchange: () => { tp.select = v; redraw(); } }),
      el("span", { class: "ne-c-main", text: t("tpSelect_" + v) }),
      el("span", { class: "ne-c-sub small mono", text: flag || t("tpSelectNoFlag") })))), t("tpSelectNote")));
  if (tp.select === "explicit_cases" || tp.select === "explicit_cases_limit") form.append(tpRow("cases", t("tpCases"), tpAwait(), t("tpCasesNote")));
  if (tp.select === "available_limit" || tp.select === "explicit_cases_limit") {
    form.append(tpRow("limit", t("tpLimit"), el("input", { id: "tp-limit", type: "number", min: "1", step: "1", inputmode: "numeric", value: String(tp.n), class: "mono tp-n",
      oninput: e => { const v = Number(e.target.value); if (Number.isSafeInteger(v) && v >= 1) { tp.n = v; const s = $("tp-sum"); if (s) s.replaceWith(tpSummary(tp)); } } }), t("tpLimitNote")));
  }
  form.append(tpRow("runs", t("tpRuns"), el("span", { text: t("tpRunsV") })));
  form.append(tpRow("full", t("tpFull"), el("div", { class: "ne-choices" }, el("label", { class: "ne-choice" },
    el("input", { type: "checkbox", id: "tp-full", checked: tp.full, onchange: e => { tp.full = e.target.checked; const s = $("tp-sum"); if (s) s.replaceWith(tpSummary(tp)); } }),
    el("span", { class: "ne-c-main", text: t("tpFullV") }), el("span", { class: "ne-c-sub small mono", text: "--full" }))), t("tpFullNote")));
  form.append(tpRow("judge", t("tpJudge"), el("span", { text: t("tpJudgeV") }), t("tpJudgeNote")));
  form.append(tpRow("replay", t("tpReplay"), el("span", { text: t("tpReplayV") }), t("tpReplayNote")));
  form.append(tpRow("resume", t("tpResume"), tpAwait(), t("tpResumeNote")));
  form.append(tpRow("locale", t("tpLocale"), el("div", { class: "ne-choices", role: "radiogroup", "aria-labelledby": "tp-k-locale" },
    ...["en", "zh-CN"].map(v => el("label", { class: "ne-choice" },
      el("input", { type: "radio", name: "tp-locale", id: "tp-locale-" + v, value: v, checked: tp.locale === v, onchange: () => { tp.locale = v; const s = $("tp-sum"); if (s) s.replaceWith(tpSummary(tp)); } }),
      el("span", { class: "ne-c-main mono", text: v }), el("span", { class: "ne-c-sub small", text: t("tpLocale_" + v) })))), t("tpLocaleNote")));
  form.append(tpRow("out", t("tpOut"), tpAwait(), t("tpOutNote")));
  return tpPlate(1, t("tpTitle_1"), el("div", { class: "ne-setup" }, form, tpSummary(tp)));
}
// The prototype's summary: what its choices say, and every number a contract would give as "no contract yet".
function tpSummary(tp) {
  const box = el("aside", { class: "ne-sum tp-sum", id: "tp-sum", "aria-labelledby": "tp-sum-h" });
  box.append(el("h3", { class: "ne-sub", id: "tp-sum-h", text: t("tpSumTitle") }));
  const sel = t("tpSelect_" + tp.select) + (tp.select === "available_limit" || tp.select === "explicit_cases_limit" ? t("tpSumLimit", { n: tp.n }) : "");
  const facts = [[t("tpSumProto"), t("prName_tutoreval") + " · " + t("prUnitWord_tutoreval")], [t("tpSumSelect"), sel], [t("tpSumFull"), t(tp.full ? "tpSumFullYes" : "tpSumFullNo")],
    [t("tpSumSize"), tpAwait()], [t("tpJudge"), t("tpJudgeV")], [t("tpSumLocale"), tp.locale], [t("tpSumElig"), t("tpSumEligV")], [t("tpSumMode"), t("tpSumModeV")]];
  box.append(el("dl", { class: "ne-facts" }, ...facts.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", null, v)])));
  box.append(el("p", { class: "small tp-none", text: t("tpNoPlan") }));
  box.append(el("p", { class: "small faint", text: t("tpLocal") }));
  return box;
}
// Redrawn by the workbench's polling while the prototype is on screen: only whether a Premium run is in progress.
function prLive() {
  const n = $("tp-running");
  if (!n) return;
  const w = wbState();
  n.hidden = !(w.helper && w.run && w.run.state === "running");
}
