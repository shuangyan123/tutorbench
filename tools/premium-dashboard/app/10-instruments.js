// Observatory, part 10 of 24: Other evaluations: one read-only plate per TutorEval result, Tutor Health report and P1 audit.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global CASE_WORDS, GLASS, tutorName, listJoin, goChapter, timeEl, timed, plateNo, $, clear, code, crossLight, el, newTip, openDossier, pip, st, svg, syncHash, t */
/* exported leafBed, techDetails, collectInstruments, instrumentsFromSample, readInstrumentFile, renderInstruments, takeInstrumentFile */

// ---------- Other evaluations ----------
// Each file is drawn on its own plate in its own unit: a TutorEval case run, a Health dimension score, a P1 judge
// position. Numbers are the file's own, printed the way the CLI prints them; nothing is added across plates.
// A Health report and the TutorEval result it was built from sit side by side and point to each other.
const IN = globalThis.ObservatoryInstruments;
const MAX_INSTRUMENT_BYTES = 64 * 1024 * 1024;
const score2 = x => (x == null ? t("naShort") : x.toFixed(2));
const rate2 = x => (x == null ? t("naShort") : (x * 100).toFixed(2) + "%");
const roman = n => {
  let s = "", v = n;
  for (const [k, r] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (v >= k) { s += r; v -= k; }
  return s;
};
const shortIdentity = s => (s ? s.replace(/^tutor-eval-scoring:sha256:/u, "sha256:").slice(0, 15) : null);
// A metric name such as verdictAcceptable or judge-a/judge-b may break before a capital or after a slash, never mid-word.
// Split by hand: a look-behind pattern stops this whole file from loading in Safari before 16.4.
const breakParts = name => {
  const parts = [];
  let cur = "";
  for (const ch of String(name)) {
    if (cur && ch >= "A" && ch <= "Z") { parts.push(cur); cur = ""; }
    cur += ch;
    if (ch === "/") { parts.push(cur); cur = ""; }
  }
  if (cur || !parts.length) parts.push(cur);
  return parts;
};
const breakable = name => breakParts(name).flatMap((part, i) => (i ? [el("wbr"), part] : [part]));
const dot = " · ", held = "\u00a0· ";   // held: on a narrow card a line ends with the dot, none begins with it

// ---------- loading ----------
// One JSON file from a folder: an instrument, a broken one (named in the warnings) or not one at all (false).
// bad, when given, hears of a .json file that is not valid JSON (the import summary counts it as invalid, not unknown).
async function readInstrumentFile(f, path, found, errors, bad) {
  if (!IN || !/\.json$/iu.test(path) || f.size > MAX_INSTRUMENT_BYTES) return false;
  let v;
  try { v = JSON.parse(IN.decodeText(await f.arrayBuffer())); } catch { if (bad) bad(); return false; }
  return takeInstrumentFile(v, path, found, errors);
}
function takeInstrument(v, path, found, errors) {
  return took(IN ? IN.read(v, path) : null, found, errors);
}
// A file a person opened: its scoring identity is worked out again too (B9 R01), which takes Web Crypto.
async function takeInstrumentFile(v, path, found, errors) {
  return took(IN ? await IN.readFile(v, path) : null, found, errors);
}
function took(r, found, errors) {
  if (!r) return false;
  if (r.item) found.push(r.item); else errors.push(r.error);
  return true;
}
function collectInstruments(found, errors) {
  if (!IN) return { order: [], rows: [], warnings: [] };
  const { order, warnings } = IN.arrange(found);
  // Each names its file, so a dossier can tell its own problems from another file's (OBS-002 B-2, R02).
  const own = found.flatMap(x => x.warnings.map(w => ({ code: w.code, detail: x.path + ": " + w.detail, about: { paths: [x.path] } })));
  return { order, rows: IN.register(order), warnings: [...errors, ...own, ...warnings] };
}
function instrumentsFromSample() {
  const s = globalThis.OBSERVATORY_INSTRUMENTS_SAMPLE, found = [], errors = [];
  if (s && Array.isArray(s.files)) for (const f of s.files) takeInstrument(f.value, f.path, found, errors);
  return collectInstruments(found, errors);
}

// ---------- shared pieces ----------
const plateIdOf = n => "inst-" + n;
function goPlate(n) {
  pickInstrument(n - 1);
  const node = $(plateIdOf(n));
  // In a dossier the other file's plate is in its own dossier (OBS-002 B-2): a link to it opens that dossier there.
  if (!node && st.view === "dossier" && st.inst && st.inst.order[n - 1]) { openDossier(globalThis.ObservatoryDossier.instrumentId(st.inst.order[n - 1]), "diagnostics"); return; }
  if (!node) return;
  const top = node.getBoundingClientRect().top;
  if (top < 0 || top > window.innerHeight * .6) node.scrollIntoView({ block: "start" });
  const h = node.querySelector("h2");
  if (h) h.focus({ preventScroll: true });
}
function plateLink(n) {
  return el("button", { type: "button", class: "link-btn", onclick: () => goPlate(n), text: t("instGoPlate", { n: roman(n) }) });
}
function instHead(n, kind, title, extra) {
  const id = plateIdOf(n) + "-title";
  return el("header", { class: "plate-head" }, el("div", { class: "title" },
    plateNo(roman(n), t("kind_" + kind)),
    el("h2", { id, tabindex: "-1", text: title })), extra || null);
}
const identV = (text, cls, tip) => el("span", { class: "ident-v" + (cls ? " " + cls : "") + (tip ? " hint" : ""), text, "data-tip": tip, tabindex: tip ? "0" : null });
function ident(items) {
  return el("div", { class: "ident-row" }, el("div", { class: "ident", role: "list" },
    items.filter(x => x && x[1] != null && x[1] !== "").map(([k, v, cls, tip]) => el("span", { class: "ident-item", role: "listitem" },
      el("span", { class: "ident-k", text: k }),
      v instanceof Node ? el("span", { class: "ident-v" }, v) : identV(String(v), cls, newTip(String(v), tip))))));
}
// Engineering identifiers (fingerprints, commits, paths, internal names, raw arguments) fold under one "Technical details"
// per plate, closed at first and kept open or closed across redraws. Nothing in the fold changes a number or a verdict
// shown above it; what can stop or limit a run is never put in it (OBS-002 B-1R).
const TECH_OPEN = new Set();
function techDetails(key, ...kids) {
  const d = el("details", { class: "techd", "data-tech": key, open: TECH_OPEN.has(key) }, el("summary", null, t("techDetails")), ...kids.filter(Boolean));
  d.addEventListener("toggle", () => { if (d.open) TECH_OPEN.add(key); else TECH_OPEN.delete(key); });
  return d;
}
function fig(label, num, sub, opts) {
  const o = opts || {};
  return el("div", { class: "rate-fig" + (o.cls ? " " + o.cls : "") },
    // A label with a definition shows it is one (the faint dotted underline) and can be reached by keyboard.
    el("span", { class: "rf-label" + (o.tip ? " hint" : ""), text: label, "data-tip": o.tip || null, tabindex: o.tip ? "0" : null }),
    el("span", { class: "rf-num" }, ...(Array.isArray(num) ? num : [num])),
    ...(Array.isArray(sub) ? sub : [sub]).filter(Boolean).map(s => (s instanceof Node ? s : el("span", { class: "rf-sub", text: s }))));
}
const gatePip = g => pip(g === "PASS" ? "good" : g === "FAIL" ? "fail" : "needs_review");
const rubricPip = r => pip(r === "PASS" ? "good" : r === "PARTIAL" ? "flawed" : r === "FAIL" ? "fail" : "needs_review");
const statusPip = s => pip(s === "passed" ? "good" : s === "failed" ? "fail" : "needs_review");
const p1Pip = s => pip(s === "METRICS_PASSED" ? "good" : s === "BATCH_INCOMPLETE" ? "needs_review" : "fail");
// A finding's mark: its shape and ink say its severity (critical red, major solid, minor open, info a point).
function sevMark(sev) {
  const s = svg("svg", { class: "sev " + sev, viewBox: "0 0 10 10", "aria-hidden": "true", focusable: "false" });
  s.append(sev === "info" ? svg("circle", { cx: 5, cy: 5, r: 1.8 }) : svg("path", { d: "M5 .9 L9.1 5 L5 9.1 L.9 5 Z" }));
  return s;
}
// A share or score on a hairline from 0 to its top: a short rule up to the value and a point at it. No thresholds.
function scaleMark(value, top, tip) {
  const box = el("div", { class: "iscale" + (value == null ? " none" : ""), "data-tip": tip || null });
  if (value != null) {
    const pct = Math.max(0, Math.min(100, (value / top) * 100));
    box.append(el("span", { class: "iscale-run", style: "width:" + pct.toFixed(2) + "%" }), el("span", { class: "iscale-dot", style: "left:" + pct.toFixed(2) + "%" }));
  }
  return box;
}

// ---------- the index ----------
// The files at the left, each with its result on its own ruler; one of them at the right, read in full.
function renderInstruments() {
  const box = clear($("instruments"));
  const inst = st.inst;
  if (!inst || !inst.order.length) return;
  if (!(st.instSel < inst.order.length)) st.instSel = 0;
  box.append(el("header", { class: "sec inst-top" }, el("div", { class: "title" }, el("h2", { id: "inst-title", text: t("instTitle") }), el("p", { class: "lede", text: t("instLede") }))),
    instIndex(inst));
  if (!instNarrow() || st.instOpen) putPlate(box, instPlate(inst, st.instSel)); else markPlate(box);
}
// On a wide screen the plate stands at the right of the index. On a narrow one it opens under its own line there, and a
// second press shuts it: nothing is open to begin with, so all the files are in sight.
const instNarrow = () => window.innerWidth < 1100;
function putPlate(box, sec) {
  const list = box.querySelector(".inst-list");
  if (instNarrow()) box.querySelectorAll(".inst-item")[st.instSel].after(sec); else list.after(sec);
  markPlate(box);
}
function markPlate(box) {
  const open = !!box.querySelector(".inst-plate"), narrow = instNarrow();
  for (const [k, b] of [...box.querySelectorAll(".inst-item")].entries()) {
    const on = open && k === st.instSel;
    if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    if (narrow) b.setAttribute("aria-expanded", on ? "true" : "false"); else b.removeAttribute("aria-expanded");
  }
}
window.addEventListener("resize", () => {
  const box = $("instruments"), old = box && box.querySelector(".inst-plate");
  if (st.view !== "instruments" || !box.querySelector(".inst-list") || (old && (old.parentNode === box) === !instNarrow())) return;
  if (old) putPlate(box, old); else if (!instNarrow()) putPlate(box, instPlate(st.inst, st.instSel));
});
function instPlate(inst, i) {
  const x = inst.order[i], n = i + 1, nums = new Map(inst.order.map((y, k) => [y, k + 1]));
  return x.kind === "tutor-health" ? healthPlate(x, n, nums) : x.kind === "tutor-eval" ? evalPlate(x, n, nums) : p1Plate(x, n);
}
function pickInstrument(i) {
  const box = $("instruments"), old = box && box.querySelector(".inst-plate");
  if (st.view !== "instruments" || !box.querySelector(".inst-list") || (old && i === st.instSel) || !st.inst.order[i]) return;
  st.instSel = i; st.instOpen = true;
  const sec = instPlate(st.inst, i);
  if (old) old.remove();
  putPlate(box, sec);
  for (const [k, b] of [...box.querySelectorAll(".inst-item")].entries()) { if (k === i) { b.setAttribute("aria-current", "true"); const l = b.parentNode, a = b.offsetTop - l.offsetTop; if (a < l.scrollTop) l.scrollTop = a - 12; else if (a + b.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = a + b.offsetHeight - l.clientHeight + 24; } else b.removeAttribute("aria-current"); }
  if (!instNarrow() && sec.getBoundingClientRect().top < 0) window.scrollTo({ top: window.scrollY + box.querySelector(".inst-list").parentNode.getBoundingClientRect().top + box.querySelector(".inst-top").offsetHeight - 90, behavior: "instant" });
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) sec.animate({ opacity: [0, 1], transform: ["translateX(10px)", "none"] }, { duration: 300, easing: "cubic-bezier(.2, .8, .2, 1)" });
  syncHash();
}
function headlineOf(row) {
  const h = row.headline;
  if (row.kind === "tutor-health") {
    // With partial coverage the score is the score on the assessed evidence, never the tutor's overall health.
    const score = h.healthScore == null ? t("naShort") : h.healthScore + "/100", whole = h.overall === "determined";
    return [gatePip(h.gate), whole ? phrases(t("hOverallShort", { s: score }), t("gate_" + h.gate), t("cov_" + h.coverage)) : phrases(t("hUndeterminedShort"), t("hAssessedScoreShort", { s: score }), t("gate_" + h.gate))];
  }
  if (row.kind === "tutor-eval") return [phrases(h.overallScore == null ? t("instNoScore") : t("instOverallShort", { s: score2(h.overallScore) }), h.checked === false && h.overallScore != null ? t("instUnchecked") : null,
    t("instPassedOf", { p: h.passed, n: h.of }), h.errors ? t("instErrorsN", { n: h.errors }) : null)];
  return [p1Pip(h.status), phrases(t("p1s_" + h.status), t("instPositionsOf", { a: h.attempted, n: h.of }))];
}
// A few facts on one line; where it breaks, it breaks between two of them.
const phrases = (...xs) => { const list = xs.filter(Boolean); return el("span", { class: "phrases" }, list.flatMap((x, i) => (i ? [" ", el("span", { text: x + (i < list.length - 1 ? held.trimEnd() : "") })] : [el("span", { text: x + (list.length > 1 ? held.trimEnd() : "") })]))); };
// The scenarios of the suites that come with TutorBench, in words: what the learner did, and what a tutor should do there.
// The code follows faintly; any other suite's code stands alone.
const caseWords = id => CASE_WORDS[st.lang][id] || null;
const codeCell = id => { const w = caseWords(id); return w ? [el("span", { class: "case-words", text: w }), el("span", { class: "mono faint case-code", text: id })] : el("span", { class: "mono", text: id }); };
// Every kind of result on a ruler of its own: the graduations are that kind's unit (points out of 100, case runs, judge
// positions) and the cursor stands at what the file says. Lengths on different rulers mean nothing beside each other.
const RULERS = { "tutor-health": "steel", "tutor-eval": "clear", "p1-audit": "ink" };
let rulersSet = false;
function ruler(row) {
  // Where every run broke off nothing was measured: such a ruler has no cursor, for a cursor on 0 reads as a score.
  const h = row.headline, [at, of] = row.kind === "tutor-health" ? [h.healthScore, 100] : row.kind === "tutor-eval" ? [h.overallScore == null && h.errors >= h.of ? null : h.passed, h.of] : [h.attempted || null, h.of];
  if (!Number.isInteger(of) || of < 1) return null;
  // A longer mark every tenth of a hundred, else at the step that parts the ruler in four to eight.
  const long = of === 100 ? 10 : of <= 24 ? 1 : [4, 5, 6, 8].map(n => of / n).find(Number.isInteger) || of, every = of > 200 ? long : 1;
  let small = "", tall = "";
  for (let i = 0; i <= of; i += every) if (i % long === 0 || i === of) tall += `M${i} 0V11`; else small += `M${i} 0V${of === 100 && i % 5 === 0 ? 8.4 : 6}`;
  const mid = of === 100 ? 50 : of > 24 && Number.isInteger(of / 2) && (of / 2) % long === 0 ? of / 2 : null;
  const marks = svg("svg", { viewBox: `0 0 ${of} 24`, preserveAspectRatio: "none" }); marks.append(svg("path", { d: small }), svg("path", { class: "long", d: tall }));
  return el("div", { class: "ruler r-" + (RULERS[row.kind] || "steel") + (rulersSet ? "" : " fresh"), "aria-hidden": "true" }, el("div", { class: "r-scale" },
    marks,
    // The figure read stands under the glass; a printed one it would run into stays off.
    [0, at == null ? null : mid, of].filter(x => x != null && (at == null || Math.abs(x - at) / of > .085)).map(x => el("span", { class: "r-no" + (x ? "" : " zero"), style: "left:" + x / of * 100 + "%", text: String(x) })),
    at == null ? el("span", { class: "r-un", text: t("notMeasuredRuler") }) : el("i", { class: "r-cursor", style: "left:" + Math.max(0, Math.min(1, at / of)) * 100 + "%", text: String(at) })));
}
function instIndex(inst) {
  const list = el("nav", { class: "inst-list", "aria-label": t("instList") }, inst.rows.map((r, i) => el("button", { type: "button", class: "inst-item", "aria-current": i === st.instSel ? "true" : null, onclick: () => pickThen(i) },
    el("span", { class: "inst-kind", text: t("kind_" + r.kind) }), el("span", { class: "inst-when", ...timed(r.at) }),
    el("span", { class: "inst-who", text: r.who ? tutorName(r.who) : "—" }), el("span", { class: "inst-path mono", text: r.path || "" }),
    el("span", { class: "state inst-head" }, ...headlineOf(r)), ruler(r))));
  const items = () => [...list.querySelectorAll(".inst-item")];
  const pickThen = i => {
    if (!instNarrow()) { pickInstrument(i); return; }
    // The pressed line stays where the finger is, also when the plate over it shuts.
    const b = items()[i], at = b.getBoundingClientRect().top, open = $(plateIdOf(i + 1));
    if (open) { open.remove(); st.instOpen = false; markPlate($("instruments")); syncHash(); } else pickInstrument(i);
    window.scrollBy({ top: b.getBoundingClientRect().top - at, behavior: "instant" });
  };
  list.addEventListener("keydown", e => {
    const to = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = items(), k = all.indexOf(document.activeElement), b = to && k >= 0 && all[k + to];
    if (b) { e.preventDefault(); b.focus(); if (!instNarrow()) pickInstrument(all.indexOf(b)); }
  });
  rulersSet = true;
  return list;
}

// ---------- Tutor Health ----------
function healthPlate(x, n, nums) {
  const sec = el("section", { class: "sec inst-plate", id: plateIdOf(n), "aria-labelledby": plateIdOf(n) + "-title" });
  const ev = x.evaluation;
  sec.append(instHead(n, "tutor-health", ev ? tutorName(ev.tutor.label) : x.runId));
  sec.append(ident([
    [t("instRun"), x.runId, "mono"],
    [t("hSuite"), x.suite.id ? x.suite.id + "@" + x.suite.version : null, "mono"],
    [t("hProfile"), x.profile.id ? x.profile.id + "@" + x.profile.version : null, "mono"],
    [t("hEvaluator"), x.evaluatorVersion, "mono"],
    [t("hScoring"), shortIdentity(x.scoringIdentity) || "—", "mono", x.scoringIdentity],
    [t("hSource"), ev ? plateLink(nums.get(ev)) : t("instNotLoaded", { id: x.runId })],
    [t("instFile"), x.path, "mono"]]));
  const c = x.coverage, R = IN.healthReading(x);
  const sevs = IN.SEVERITIES.filter(s => x.findingCounts[s]);
  const sevLine = sevs.length < 1 ? null : el("span", { class: "rf-sub sev-line" }, ...sevs.map(s => el("span", { class: "sev-count" }, sevMark(s), t("sev_" + s) + " " + x.findingCounts[s])));
  const score = x.healthScore == null ? t("naShort") : [String(x.healthScore), el("small", { text: "/100" })];
  const pct = r => (r == null ? null : (Math.round(r * 1000) / 10).toFixed(1) + "%");
  // The lead figure: the overall reading when every dimension was assessed, otherwise the plain statement that it
  // cannot be made, with the score on the assessed evidence beside it at a smaller size.
  const lead = R.overall === "determined"
    ? fig(t("hOverall"), score, null, { tip: t("hOverallTip"), cls: x.healthScore == null ? "na" : null })
    : fig(t("hOverall"), t("hUndetermined"), t("hUndeterminedSub", { a: c.assessed ?? "?", t: c.total ?? "?" }), { cls: "word h-undetermined", tip: t("hUndeterminedTip") });
  const second = R.overall === "determined"
    ? fig(t("hCoverage"), t("cov_" + c.status), c.assessed != null ? t("hCovDims", { a: c.assessed, t: c.total }) : null, { cls: "word" })
    : fig(t("hAssessedScore"), score, null, { cls: "small-num" + (x.healthScore == null ? " na" : ""), tip: t("hAssessedScoreTip") });
  sec.append(el("div", { class: "rates inst-rates" }, lead, second,
    fig(t("hGate"), [gatePip(x.gateShown), " " + t("gate_" + x.gateShown)], x.gateShown !== x.releaseGate ? t("hGateHistTip") : null, { cls: "word gate-" + x.gateShown }),
    fig(t("hFindings"), String(x.findings.length), [sevLine, x.unresolved.length ? el("span", { class: "rf-sub hint", "data-tip": t("hUnresolvedTip"), text: t("hUnresolvedN", { n: x.unresolved.length }) }) : null])));
  // Five kinds of coverage and trouble a reader could take for one another, each in its own cell.
  const cell = (key, value, sub, cls) => el("div", { class: "hev-cell" + (cls ? " " + cls : "") },
    el("span", { class: "hev-k hint", tabindex: "0", "data-tip": t(key + "Tip"), text: t(key) }), el("span", { class: "hev-v num", text: value }), sub ? el("span", { class: "hev-s", text: sub }) : null);
  const frac = (a, b) => (a == null || b == null ? "—" : a + "/" + b);
  sec.append(el("div", { class: "hev", role: "list", "aria-label": t("hEvidence") },
    cell("hEvDims", frac(R.dimensions.assessed, R.dimensions.total), R.dimensions.total ? pct(R.dimensions.assessed / R.dimensions.total) : null),
    cell("hEvWeight", frac(R.weight.scored, R.weight.total), pct(R.weight.ratio)),
    cell("hEvRecords", frac(R.records.present, R.records.expected), t("hEvRecordsSub")),
    cell("hEvErrors", R.errors ? frac(R.errors.n, R.errors.of) : "—", R.errors ? null : t("hEvErrorsNone"), R.errors && R.errors.n ? "bad" : null),
    cell("hEvUnresolved", String(R.unresolved), null, R.unresolved ? "bad" : null)));
  // Seven dimensions: the score on a 0–100 hairline, how many case runs it rests on, and one mark per finding.
  // The ones nobody assessed this time are a sentence under them, and the few that were stand larger.
  const bare = x.dimensions.filter(d => IN.dimensionState(d) === "not_assessed" && !d.findings.length), some = bare.length > 1 ? x.dimensions.filter(d => !bare.includes(d)) : x.dimensions;
  const dims = el("div", { class: "hdims" + (some.length < 3 ? " few" : ""), role: "table" });
  for (const d of some) {
    const marks = el("div", { class: "hmarks" }, ...d.findings.map(f => el("button", { type: "button", class: "fmark", "aria-label": t("sev_" + f.severity) + dot + f.title,
      "data-tip": [f.title, f.scenarioId, t("sev_" + f.severity)].filter(Boolean).join(dot), onclick: () => openFinding(sec, f.id) }, sevMark(f.severity))));
    const ds = IN.dimensionState(d), df = IN.dimensionFindings(d);
    // Score, evidence and findings side by side: a full score with serious findings keeps both in view.
    if (df.serious) marks.append(el("span", { class: "hfind-n small" },
      el("span", { text: IN.SEVERITIES.filter(s => df.by[s] && s !== "info").map(s => t("sev_" + s) + " " + df.by[s]).join(" ") }),
      df.types.length ? el("span", { class: "hfind-types mono", text: df.types.map(code).join(", ") }) : null));
    dims.append(el("div", { class: "hdim" + (d.score == null ? " none" : "") + (df.serious && d.score != null ? " serious" : ""), role: "row" },
      el("span", { class: "hdim-name", role: "rowheader", text: t("dim_" + d.id) }),
      el("span", { class: "hdim-scale", role: "cell" }, scaleMark(d.score, 100, ds === "not_assessed" ? t("hNotAssessed") : ds === "unscored" ? t("hUnscored") : t("dim_" + d.id) + " " + d.score + "/100")),
      el("span", { class: "hdim-score num", role: "cell", text: d.score == null ? "—" : String(d.score) }),
      el("span", { class: "hdim-n small", role: "cell", text: ds === "not_assessed" ? t("hNotAssessed") : [t("hAssessed", { n: d.assessed }), d.unresolved ? t("hUnresolvedN", { n: d.unresolved }) : null].filter(Boolean).join(dot) }),
      el("span", { class: "hdim-marks", role: "cell" }, marks)));
  }
  dims.append(el("div", { class: "hdim haxis", "aria-hidden": "true" }, el("span"), el("span", { class: "hdim-scale iaxis" }, el("span", { text: "0" }), el("span", { text: "50" }), el("span", { text: "100" }))));
  if (some.length) sec.append(dims);
  if (bare.length > 1) sec.append(el("p", { class: "h-bare", text: t(some.length ? "hBare" : "hBareAll", { n: bare.length, l: listJoin(bare.map(d => t("dim_" + d.id))) }) }));
  if (x.dimensions.some(d => d.score != null && IN.dimensionFindings(d).serious)) sec.append(el("p", { class: "h-separate small", text: t("hSeparate") }));
  sec.append(findingsList(x, ev ? nums.get(ev) : null));
  if (x.unresolved.length) {
    // On shared columns (OBS-002 B1R-UX-08): a decision point without an id or a rubric keeps its empty cell.
    // On a phone each line is a slip with its own labels: three to begin with, the others at a press.
    // One reason for all of them is said once, over the table.
    const rest = x.unresolved.length - 3, whys = [...new Set(x.unresolved.map(u => u.reason))], one = whys.length === 1 && x.unresolved.length > 1, cols = ["hUnresScenario", "hUnresPoint", ...(one ? [] : ["hUnresReason"]), "hUnresRubric"];
    const idCell = (v, k) => el("td", { class: "dt-id", "data-k": t(k) }, v ? codeCell(v) : el("span", { class: "faint", text: "—" }));
    sec.append(el("div", { class: "inst-unres" }, el("h3", { text: one ? t("hUnresolvedOne", { n: x.unresolved.length, r: code(whys[0]) }) : t("hUnresolvedHead") }),
      el("div", { class: "scroll-x" }, el("table", { class: "aligned unres-table" + (one ? " one-why" : "") + (rest > 0 ? " few" : "") },
        el("thead", null, el("tr", null, cols.map(k => el("th", { scope: "col", text: t(k) })))),
        x.unresolved.map(u => el("tbody", { class: "dt-group" }, el("tr", null, idCell(u.scenarioId, "hUnresScenario"), idCell(u.decisionPointId, "hUnresPoint"),
          one ? null : el("td", { class: "dt-status", "data-k": t("hUnresReason"), text: code(u.reason) }), el("td", { class: "faint", "data-k": t("hUnresRubric") }, u.rubricId ? el("span", { class: "mono", text: u.rubricId }) : "—")))))),
      rest > 0 ? el("button", { type: "button", class: "btn-quiet unres-rest", onclick: ev => { const box = ev.currentTarget.parentElement, next = box.querySelector("tbody:nth-of-type(4)"); box.querySelector(".unres-table").classList.remove("few"); ev.currentTarget.remove(); if (next) { next.tabIndex = -1; next.focus({ preventScroll: true }); } } }, t("hUnresRest", { n: rest })) : null));
  }
  sec.append(el("p", { class: "plate-foot", text: t(R.overall === "determined" ? "hFoot" : "hFootPartial") }));
  return sec;
}
function openFinding(sec, id) {
  const outer = sec.querySelector("details.inst-findings");
  if (outer) outer.open = true;
  const f = [...sec.querySelectorAll("details.finding")].find(d => d.getAttribute("data-finding") === id);
  if (!f) return;
  f.open = true;
  f.scrollIntoView({ block: "nearest" });
  const s = f.querySelector("summary");
  if (s) s.focus({ preventScroll: true });
}
function findingsList(x, evalPlateNo) {
  if (!x.findings.length) return el("p", { class: "small muted", text: t("hFindingsNone") });
  const outer = el("details", { class: "inst-findings" }, el("summary", { text: t("hFindingsOpen", { n: x.findings.length }) }));
  const rank = s => IN.SEVERITIES.indexOf(s);
  for (const d of x.dimensions) {
    if (!d.findings.length) continue;
    outer.append(el("h3", { class: "ffam", text: t("dim_" + d.id) }));
    for (const f of [...d.findings].sort((a, b) => rank(a.severity) - rank(b.severity) || String(a.scenarioId).localeCompare(String(b.scenarioId)))) {
      const where = [f.scenarioId, f.decisionPointId, f.turns ? (f.turns[0] === f.turns[1] ? t("fTurns", { a: f.turns[0] }) : t("fTurnsSpan", { a: f.turns[0], b: f.turns[1] })) : null].filter(Boolean).join(dot);
      const row = (k, v) => (v ? el("div", null, el("dt", { text: t(k) }), el("dd", { text: v })) : null);
      outer.append(el("details", { class: "finding", "data-finding": f.id },
        el("summary", null, sevMark(f.severity), el("span", { class: "f-title", text: f.title }), el("span", { class: "f-where small faint", text: where })),
        el("dl", null, row("fObserved", f.observed), row("fExpected", f.expected), row("fDiagnosis", f.diagnosis), row("fImpact", f.impact),
          f.recommendations.length ? el("div", null, el("dt", { text: t("fRecs") }), el("dd", null, el("ul", null, ...f.recommendations.map(r => el("li", { text: r.text }))))) : null,
          row("fRetest", f.retest.join(", ")), f.confidence != null ? row("fStrength", t("fConfidence", { p: Math.round(f.confidence * 100) })) : null,
          evalPlateNo && f.scenarioId ? el("div", null, el("dt", { text: t("fCase") }), el("dd", null, el("button", { type: "button", class: "link-btn",
            onclick: () => goCase(evalPlateNo, f.scenarioId, f.runIndex), text: t("fCaseGo", { c: f.scenarioId, n: roman(evalPlateNo) }) }))) : null)));
    }
  }
  return outer;
}

// ---------- TutorEval ----------
// The corpus a TutorEval result was replayed from (`tutorbench evaluate --corpus`), with its counts as the file states them.
const corpusText = c => [c.id + (c.version ? "@" + c.version : ""), c.coverage ? ({ full: t("corpusCov_full"), partial: t("corpusCov_partial") }[c.coverage] ?? c.coverage) : null,
  c.selected != null ? t("eCorpusSelected", { n: c.selected }) : null, c.available != null ? t("eCorpusResponses", { n: c.available }) : null,
  c.missing != null ? t("eCorpusMissing", { n: c.missing }) : null].filter(Boolean).join(dot);
function evalPlate(x, n, nums) {
  const sec = el("section", { class: "sec inst-plate", id: plateIdOf(n), "aria-labelledby": plateIdOf(n) + "-title" });
  const report = st.inst.order.find(h => h.kind === "tutor-health" && h.evaluation === x);
  sec.append(instHead(n, "tutor-eval", tutorName(x.tutor.label)));
  const judge = x.judge ? [x.judge.provider, x.judge.model].filter(Boolean).join("/") + (x.judge.promptVersion ? dot + "prompt " + x.judge.promptVersion : "") : null;
  sec.append(ident([
    [t("instRun"), x.runId, "mono"],
    [t("eDataset"), x.dataset.id ? x.dataset.id + "@" + x.dataset.version : null, "mono"],
    x.corpus ? [t("eCorpus"), corpusText(x.corpus), "mono"] : null,
    [t("eJudge"), judge, "mono"],
    [t("hEvaluator"), x.evaluatorVersion, "mono"],
    [t("eRunsPerK"), String(x.runsPerCase)],
    [t("eStarted"), x.startedAt ? timeEl(x.startedAt) : null],
    [t("hScoring"), shortIdentity(x.scoringIdentity), "mono", x.scoringIdentity],
    report ? [t("eHealth"), plateLink(nums.get(report))] : null,
    [t("instFile"), x.path, "mono"],
    // A result this page's own TutorEval run produced and claimed by its bytes (B9-B, app/23).
    x.attest ? [t("teAttest"), t("teAttestV", { i: x.attest.invocationId, h: x.attest.planHash.slice(0, 12) + "…", a: x.attest.attempt }), null, x.attest.resultSha256] : null]));
  // A failure-signal rate as the CLI prints it: n/a while any case run's evidence is unavailable, with the three counts.
  const rateFig = (label, s, fallback) => {
    const r = s ? s.rate : fallback;
    return fig(label, rate2(r), s ? t("eSignal", { c: s.confirmed, a: s.absent, u: s.unavailable }) : null, { cls: r == null ? "na" : s && s.confirmed ? "over" : null });
  };
  sec.append(el("div", { class: "rates inst-rates" },
    fig(t("eOverall"), score2(x.overallScore), x.overallScore == null && x.counts.error ? t("eOverallNa", { n: x.counts.error }) : !x.scoresChecked && x.overallScore != null ? t("eScoresUnchecked") : null,
      { cls: x.overallScore == null ? "na" : null }),
    // Fewer case runs held than planned (caseCount × runsPerCase): said beside the counts, never filled in (B9 G13).
    fig(t("eRuns"), [String(x.counts.passed), el("small", { text: "/" + x.caseRunCount })], [t("eCounts", { p: x.counts.passed, f: x.counts.failed, e: x.counts.error }),
      x.caseRunCount < x.caseCount * x.runsPerCase ? t("eRunsMissing", { n: x.caseCount * x.runsPerCase, m: x.caseCount * x.runsPerCase - x.caseRunCount }) : null].filter(Boolean).join(dot)),
    rateFig(t("eCritical"), x.signals ? x.signals.critical : null, x.rates.critical),
    rateFig(t("eLeak"), x.signals ? x.signals.leakage : null, x.rates.leakage)));
  sec.append(el("div", { class: "legend" },
    ...["PASS", "PARTIAL", "FAIL", "ERROR"].map(r => el("span", null, rubricPip(r), t("rr_" + r))),
    el("span", null, sevMark("critical"), t("eKeyCrit"))));
  // Case runs down, the five categories across. Each rubric is one mark in its category's column.
  const cats = IN.CATEGORIES;
  const grid = el("div", { class: "egrid", role: "table", "aria-label": x.tutor.label });
  grid.append(el("div", { class: "erow ehead", role: "row" }, el("span", { class: "ecase", role: "columnheader", text: t("eColCase") }),
    ...cats.map(c => el("span", { class: "ecell", role: "columnheader" }, el("span", { class: "evert", text: t("cat_" + c) }))),
    el("span", { class: "ecell", role: "columnheader" }, el("span", { class: "evert", text: t("eColCrit") })),
    el("span", { class: "ecell", role: "columnheader" }, el("span", { class: "evert", text: t("eColStatus") }))));
  for (const c of x.cases) {
    const name = c.caseId + (x.runsPerCase > 1 ? " #" + c.runIndex : "");
    grid.append(el("div", { class: "erow" + (c.status === "error" ? " err" : ""), role: "row", id: caseRowId(n, c.caseId, c.runIndex) },
      el("span", { class: "ecase", role: "rowheader", "data-tip": [c.caseVersion, c.locale].filter(Boolean).join(dot) || null }, caseWords(c.caseId) ? [el("span", { class: "case-words", text: caseWords(c.caseId) }), el("span", { class: "case-code faint", text: name })] : name),
      ...cats.map(cat => el("span", { class: "ecell", role: "cell" }, ...c.rubrics.filter(r => r.category === cat).map(r => el("span", { class: "emark",
        "data-tip": name + dot + t("cat_" + cat) + "\n" + [r.id, t("rr_" + r.result), r.weight != null ? t("eWeight", { w: r.weight }) : null, r.critical ? t("eCriticalRubric") : null].filter(Boolean).join(dot) }, rubricPip(r.result))))),
      el("span", { class: "ecell", role: "cell" }, ...c.criticalFailures.map(f => el("span", { class: "emark", "data-tip": name + "\n" + [code(f.type), f.severity, f.evidence].filter(Boolean).join(dot) }, sevMark("critical")))),
      el("span", { class: "ecell", role: "cell", "data-tip": name + "\n" + [t("cs_" + c.status), c.gate ? t("eGateRaw", { g: c.gate }) : null, IN.caseReading(c).gateNote ? t("gateNote_" + IN.caseReading(c).gateNote) : null].filter(Boolean).join(dot) }, statusPip(c.status))));
  }
  grid.append(el("div", { class: "erow efoot", role: "row" }, el("span", { class: "ecase", role: "rowheader", text: t("eCatScores") }),
    ...cats.map(cat => el("span", { class: "ecell num", role: "cell", "data-tip": t("cat_" + cat), text: score2(x.categoryScores[cat]) })),
    el("span", { class: "ecell", role: "cell" }), el("span", { class: "ecell", role: "cell" })));
  sec.append(crossLight(el("div", { class: "egrid-box" }, grid), [...grid.children]));
  // No scoring provenance (B9 R01, G13): the aggregates are the file's; Core and the page checked only that each has a
  // source, never worked them out again.
  if (!x.scoresChecked) sec.append(el("p", { class: "h-separate small e-unchecked", text: t("eScoresUncheckedNote") }));
  // Case runs in error: the status leads; the raw qualityGate stays readable with what it does not say. Case runs whose
  // reading is the same (score, passed, raw gate, why) share one entry that names each of them.
  const errs = x.cases.filter(c => c.status === "error");
  if (errs.length) {
    const groups = new Map();
    for (const c of errs) {
      const r = IN.caseReading(c), key = JSON.stringify([r.score, r.passed, r.rawGate, r.insufficientInformation, r.gateNote]);
      if (!groups.has(key)) groups.set(key, { r, cases: [] });
      groups.get(key).cases.push(c);
    }
    sec.append(el("div", { class: "ecase-notes" }, el("h3", { text: t("eErrorCases", { n: errs.length }) }), el("ul", null, ...[...groups.values()].map(({ r, cases }) =>
      el("li", { class: "ecase-note" },
        el("div", { class: "ecn-head" }, statusPip("error"), el("strong", { text: t("cs_error") }),
          el("span", { class: "ecn-cases" }, ...cases.map(c => el("button", { type: "button", class: "ecn-case mono", onclick: () => goCase(n, c.caseId, c.runIndex),
            text: c.caseId + (x.runsPerCase > 1 ? " #" + c.runIndex : "") })))),
        el("dl", { class: "ecn-facts" },
          el("div", null, el("dt", { text: t("eCaseScore") }), el("dd", { text: r.score == null ? t("eNoValidScore") : score2(r.score) })),
          el("div", null, el("dt", { text: t("eCasePassed") }), el("dd", { text: r.passed == null ? "—" : t(r.passed ? "yes" : "no") })),
          el("div", null, el("dt", { text: t("eCaseGate") }), el("dd", { class: "mono", text: r.rawGate || "—" })),
          r.insufficientInformation ? el("div", null, el("dt", { text: t("eCaseWhy") }), el("dd", { text: t("eInsufficient") })) : null),
        r.gateNote ? el("p", { class: "ecn-note small", text: t("gateNote_" + r.gateNote) }) : null)))));
  }
  return sec;
}
// A leaf for each case run, the longest first: as long as its score is high, red where the answer was given away, faint
// where nothing could be scored. In a dossier a press opens the case (n is the plate it is on); in the catalogue it is a picture.
const LEAF_MOST = 80;
function leafBed(x, n) {
  if (!x || !x.cases || !x.cases.length) return null;
  const worth = c => (c.status === "error" || c.overallScore == null ? -1 : c.overallScore), list = [...x.cases].sort((a, b) => worth(b) - worth(a) || a.caseId.localeCompare(b.caseId)), some = list.slice(0, LEAF_MOST);
  const W = n ? 92 : 40, H = n ? 128 : 74;
  const leaf = c => {
    const pic = GLASS.keep(el("canvas", { "aria-hidden": "true" }), W, H), s = worth(c), long = s < 0 ? .3 : .3 + .7 * Math.min(1, s);
    GLASS.whenReady(() => {
      const L = GLASS.fit(document.createElement("canvas"), W, H), k = (H - 14) / 1.54 * long, lean = (GLASS.seedOf(c.caseId) - .5) * .3;
      L.g.save(); if (s < 0) L.g.globalAlpha = .38; L.g.translate(W * .5, H - 5); L.g.rotate(-1.09 + lean); GLASS.part(L.g, c.answerLeakage ? "leak3r" : "leaf3r", k, L.dpr); L.g.restore();
      const { g } = GLASS.fit(pic, W, H); GLASS.shade(g, L.g.canvas, W, H, n ? 6 : 3, n ? 3 : 2, .3); g.drawImage(L.g.canvas, 0, 0, W, H);
    });
    return pic;
  };
  const said = c => [c.caseId + (x.runsPerCase > 1 ? " #" + c.runIndex : ""), c.status === "error" ? t("rr_ERROR") : c.overallScore == null ? t("leafNone") : t("leafScore", { s: score2(c.overallScore) }), c.answerLeakage ? t("leafLeak") : null].filter(Boolean).join(dot);
  if (!n) return el("figure", { class: "leaf-few" }, some.slice(0, 48).map(leaf));
  return el("figure", { class: "leaf-bed" }, el("figcaption", { text: t(x.cases.some(c => c.answerLeakage) ? "leafBedRed" : "leafBed") }),
    el("ol", null, some.map(c => el("li", { class: worth(c) < 0 ? "none" : null }, el("button", { type: "button", "aria-label": said(c), onclick: () => { goChapter("diagnostics"); goCase(n, c.caseId, c.runIndex); } }, leaf(c),
      el("b", { class: "num", text: worth(c) < 0 ? "—" : score2(c.overallScore) }), el("span", { class: "leaf-id", text: c.caseId }))))),
    list.length > LEAF_MOST ? el("p", { class: "small faint", text: t("leafMore", { n: list.length - LEAF_MOST }) }) : null);
}
const caseRowId = (n, caseId, runIndex) => plateIdOf(n) + "-case-" + String(caseId).replace(/[^a-zA-Z0-9_-]/gu, "_") + "-" + (runIndex || 1);
// From a finding to the case run it came from, on the TutorEval plate: scrolled to and marked for a moment.
function goCase(n, caseId, runIndex) {
  pickInstrument(n - 1);
  const row = $(caseRowId(n, caseId, runIndex)) || $(caseRowId(n, caseId, 1));
  if (!row) { goPlate(n); return; }
  row.scrollIntoView({ block: "center" });
  row.classList.add("flash");
  setTimeout(() => row.classList.remove("flash"), 1600);
  const head = row.querySelector(".ecase");
  if (head) { head.setAttribute("tabindex", "-1"); head.focus({ preventScroll: true }); }
}

// ---------- P1 audit ----------
function p1Plate(x, n) {
  const sec = el("section", { class: "sec inst-plate", id: plateIdOf(n), "aria-labelledby": plateIdOf(n) + "-title" });
  sec.append(instHead(n, "p1-audit", t("p1s_" + x.status), el("p", { class: "plate-note", text: t("pAuditNote") })));
  sec.append(ident([
    [t("pVersion"), x.version, "mono"],
    [t("pVerdict"), x.verdict ? (x.verdict === "CANNOT_CHECK" ? t("verdict_CANNOT_CHECK") : x.verdict) : null, "strong"],
    [t("pP2"), x.p2Eligible ? t("yes") : t("no"), "strong"],
    x.measuredVerdict ? [t("pMeasured"), x.measuredVerdict, "mono", t("pMeasuredTip")] : null,
    [t("pStop"), x.stopReason ? code(x.stopReason) : t("pStopNone")],
    x.reason ? [t("pReason"), x.reason, "mono"] : null,
    [t("pLastCall"), x.ledger.lastCall ? timeEl(x.ledger.lastCall) : null],
    [t("pLastActivity"), x.ledger.lastActivity ? timeEl(x.ledger.lastActivity) : null],
    [t("instFile"), x.path, "mono"]]));
  // One tick per planned position, in three runs: with response evidence, attempted without it, not attempted.
  const p = x.positions;
  const strip = el("div", { class: "pstrip", role: "img", "aria-label": t("pPosLine", { a: p.attempted, p: p.planned, r: p.responded, u: p.unattempted }) });
  const tick = (cls, k) => { for (let i = 0; i < k; i++) strip.append(el("span", { class: "ptick " + cls })); };
  tick("resp", p.responded); tick("tried", p.attempted - p.responded); tick("not", p.unattempted);
  sec.append(el("div", { class: "ppos" },
    el("div", { class: "ppos-head" }, el("h3", { text: t("pPositions") }), el("span", { class: "rf-num" }, String(p.attempted), el("small", { text: "/" + p.planned }))),
    strip,
    el("div", { class: "legend small" },
      el("span", null, el("span", { class: "ptick resp" }), t("pKeyResp") + " " + p.responded),
      el("span", null, el("span", { class: "ptick tried" }), t("pKeyTried") + " " + (p.attempted - p.responded)),
      el("span", null, el("span", { class: "ptick not" }), t("pKeyNot") + " " + p.unattempted))));
  const tr = x.transcripts, w = x.wire, l = x.ledger;
  const ballots = el("span", { class: "rf-sub pballots" }, ...x.ballots.map(([seat, k]) => el("span", null, el("span", { class: "mono", text: seat }), " " + (k ?? "—"))));
  sec.append(el("div", { class: "rates inst-rates" },
    fig(t("pTranscripts"), [String(tr.published), el("small", { text: "/" + tr.planned })], t("pTrLine", { p: tr.published, t: tr.planned, c: tr.complete, k: tr.criticalComplete ?? "—", kt: tr.criticalPlanned ?? "—" })),
    fig(t("pBallots"), x.ballots.map(b => b[1] ?? "—").join(" · "), ballots, { cls: "small-num" }),
    fig(t("pWire"), w.native == null ? "—" : String(w.native), t("pWireLine", { s: w.syntax ?? "—", r: w.repairPositions ?? "—", v: w.validAfterRepair ?? "—", t: w.transportRecoveries ?? "—" })),
    fig(t("pLedger"), l.usd == null ? "—" : "$" + l.usd, t("pLedgerLine", { a: l.attempts ?? "—", e: l.exported ?? "—", u: l.unsettled ?? "—" }), { cls: "small-num" })));
  // Observed metrics by family, as count over the observed denominator. The hairline is the share; it carries no threshold.
  const fams = [...new Set(x.metrics.map(m => m.family))];
  const body = el("tbody");
  for (const fam of fams) {
    const tipKey = "famTip_" + fam;
    body.append(el("tr", { class: "fam" }, el("th", { colspan: "3", scope: "colgroup" },
      el("span", { class: "hint", tabindex: "0", "data-tip": T_has(tipKey) ? t(tipKey) : null, text: fam + dot + (T_has("fam_" + fam) ? t("fam_" + fam) : fam) }))));
    for (const m of x.metrics.filter(k => k.family === fam)) {
      body.append(el("tr", null, el("th", { scope: "row", class: "mono" }, ...breakable(m.name || m.key)),
        el("td", { class: "num pm-frac", text: m.count + " / " + m.denominator }),
        el("td", { class: "pm-scale" }, scaleMark(m.denominator ? m.count / m.denominator : null, 1, m.key + " " + m.count + "/" + m.denominator))));
    }
  }
  sec.append(el("div", { class: "pmetrics" }, el("h3", null, t("pMetrics"), el("span", { class: "faint small", text: " " + t("pMetricsUnit") })),
    el("table", { class: "pm-table" }, body)));
  return sec;
}
const T_has = k => { try { return t(k) !== k; } catch { return false; } };
