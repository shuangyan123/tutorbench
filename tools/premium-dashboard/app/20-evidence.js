// Observatory, part 20 of 21: Evidence packs to share (OBS-002 B6-B, Phase A proposals P-7 and P-4), in chapter VII
// of a batch's dossier, and the conversations a person picks for a case pack.
// index.html loads app/00 to app/21 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// Three tiers, each built in this tab from what the page has already read (evidence.js makes the files): a summary,
// an analysis, and a case pack that holds only the conversations picked here by hand. The person sees every file before
// anything is saved; the bytes saved are the bytes previewed. A pack with any privacy hit, a case pack with no picked
// conversation, or one whose conversations the person has not confirmed may leave this computer, is not saved. The full
// review pack (app/06-checks.js) stays as it was, for review on this computer. Nothing is uploaded.
//
// The research context pack (P-4) needs Core's registry of protocols, case sets, rubrics, judge configurations and
// prompts. Until Codex's formal contract for it exists, the page says so and builds nothing: it never puts together
// registry facts of its own.
"use strict";
/* global DOS, M, announce, awayEvidence, catDims, dossierLimits, dossierWarnings, el, fmtInt, foreignFolders, goChapter, isEval, limitsList, openRun,
  plate, render, renderRunsOnly, saveZip, st, t */
/* exported caseToggle, contextPlate, evidencePlate, evState, isPicked */

const EV = globalThis.ObservatoryEvidence;

// ---------- the conversations picked for a case pack ----------
// Kept in this browser (localStorage) by batch, each with when it was picked; nothing picks a conversation but a person.
const PICKS_KEY = "premium-dashboard-case-picks";
let picksMem = null;
function casePicks() {
  if (picksMem) return picksMem;
  picksMem = {};
  try {
    const v = JSON.parse(localStorage.getItem(PICKS_KEY) || "null");
    if (v && v.schema === 1 && v.picks && typeof v.picks === "object" && !Array.isArray(v.picks)) {
      for (const [b, list] of Object.entries(v.picks)) {
        const ok = Array.isArray(list) ? list.filter(p => p && typeof p.runId === "string" && p.runId && (p.at == null || typeof p.at === "string")) : [];
        if (ok.length) picksMem[b] = ok.map(p => ({ runId: p.runId, at: p.at || null }));
      }
    }
  } catch { /* storage unavailable or unreadable: picks last as long as the tab */ }
  return picksMem;
}
function storePicks() {
  try { localStorage.setItem(PICKS_KEY, JSON.stringify({ schema: 1, picks: casePicks() })); } catch { /* storage unavailable: picks last as long as the tab */ }
}
const picksOf = batchId => casePicks()[batchId] || [];
const isPicked = (batchId, runId) => picksOf(batchId).some(p => p.runId === runId);
function togglePick(batchId, runId) {
  const all = casePicks(), list = picksOf(batchId);
  all[batchId] = isPicked(batchId, runId) ? list.filter(p => p.runId !== runId) : [...list, { runId, at: new Date().toISOString() }];
  if (!all[batchId].length) delete all[batchId];
  storePicks();
}
// The drawer's button: picks the conversation on screen for its batch's case pack, or puts it back.
function caseToggle(r) {
  const label = on => (on ? "✓ " + t("caseIn") : t("caseAdd"));
  return el("button", { type: "button", class: "btn-quiet case-toggle", id: "case-toggle", "aria-pressed": isPicked(r.batchId, r.runId) ? "true" : "false", "data-tip": t("caseTip"),
    onclick: ev => {
      togglePick(r.batchId, r.runId);
      const on = isPicked(r.batchId, r.runId);
      ev.currentTarget.setAttribute("aria-pressed", on ? "true" : "false");
      ev.currentTarget.textContent = label(on);
      announce(t(on ? "casePickedSaid" : "caseUnpickedSaid", { n: picksOf(r.batchId).length }));
      // The list behind the drawer marks the picked conversations; chapter VII behind it lists them and builds its pack
      // again, so what it would save is never the pack of the picks before.
      if (st.view === "runs" || (st.view === "dossier" && st.dossier && st.dossier.ch === "evidence")) renderRunsOnly();
      else if (st.view === "dossier" && st.dossier && st.dossier.ch === "export") render();
    } }, label(isPicked(r.batchId, r.runId)));
}

// ---------- the facts a pack is made from ----------
// The tier on screen, the picks the person confirmed may leave this computer (as one signature, so any change of the
// picks asks again), and the files whose contents are open in the preview.
function evState() {
  if (!st.ev) st.ev = { tier: "summary", permit: null, open: new Set() };
  return st.ev;
}
// Words in one language or the other, from the same tables the page uses.
function inLang(lang, fn) {
  const keep = st.lang;
  st.lang = lang;
  try { return fn(); } finally { st.lang = keep; }
}
const round = (x, n = 4) => (typeof x === "number" && Number.isFinite(x) ? Number(x.toFixed(n)) : x == null ? null : x);
const countBy = xs => [...xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
const picksSig = (batchId, cases) => batchId + "|" + cases.map(c => c.runId).join(",");

// A record's attribution as far as the page can verify it: the batch is the one its file names; the ledger is not read;
// an execution only through a helper receipt this page holds that lists the record, given with the time it was read
// (a copy, not a check made now: N9-B, R01).
function caseAttribution(r) {
  const w = st.wb, rcpts = w && w.receipts ? [...w.receipts.values()] : [];
  const got = rcpts.find(x => x.attribution && x.attribution.status === "verified" && x.attribution.records.some(y => y.runId === r.runId));
  const execution = got ? { status: "receipt", invocationId: got.id, readAt: new Date(got.at).toISOString(), checkedAtExport: false }
    : { status: "unverified", basis: rcpts.some(x => x.batchId === r.batchId) ? "receipt-without-this-record" : "no-receipt" };
  const words = lang => inLang(lang, () => (got ? t("caseAttrReceipt", { b: r.batchId, i: got.id.slice(0, 8), t: execution.readAt }) : t("caseAttrNone", { b: r.batchId })));
  return { batch: r.batchId, ledger: "not read", execution, en: words("en"), zh: words("zh") };
}

function caseFacts(r, v, p) {
  const atts = M.attemptsOf(r), kept = atts[atts.length - 1];
  return {
    runId: r.runId, pickedAt: p.at, state: v.state, verdict: v.verdict, reasons: v.reasons.slice(), judgeConfig: v.judgeVersion,
    judges: ((v.scoring && v.scoring.perJudge) || []).map(j => ({ judgeId: j.judgeId, verdict: (j.output && j.output.overall && j.output.overall.verdict) || null })),
    tutor: { label: r.tutor.label, model: M.versionKey(r), promptHash: r.tutor.tutorPromptHash || r.tutor.promptHash || null },
    student: { model: r.student ? r.student.resolvedModel || r.student.requestedModel || null : null, promptHash: (r.student && r.student.promptHash) || null },
    card: { id: r.card.id, version: r.card.version, lang: r.card.lang, contentHash: r.card.contentHash || r.card.hash || null },
    repeat: { index: r.repeat.index, of: r.repeat.of }, end: { reason: (r.end && r.end.reason) || null, tutorTurns: (r.end && r.end.tutorTurns) ?? null },
    attempts: { kept: 1, discarded: atts.length - 1 }, createdAt: r.createdAt || null,
    // The kept attempt's messages as the drawer shows them; a line the card or a probe tape wrote is marked scripted.
    transcript: kept.lines.map(m => ({ i: m.i, role: m.role, turn: m.role === "tutor" ? m.turn : undefined, scripted: m.fixed || m.prefix ? true : undefined, text: m.text })),
    attribution: caseAttribution(r),
  };
}

// Everything a pack of this batch may hold, read for the whole batch under the dossier's judge configuration (the
// dossier's own filters and list search do not narrow it).
function evFacts(e, exportedAt) {
  const d = st.dataset, id = e.batchId, ev = evState();
  const runs = d.runs.filter(r => r.batchId === id);
  const inBatch = DOS.batchJudgeVersions(runs), counted = st.f.version || inBatch[0] || null;
  const vs = runs.map(r => M.runView(r, counted, d.latestCard, d.supersededBy));
  const C = DOS.premiumConclusion(vs, M), a = C.all, evals = vs.filter(isEval);
  const cal = e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
  const read = !runs.length ? "no-records" : cal ? "calibration" : e.purpose.cls === "unknown" ? "purpose-unknown" : C.undecidable ? "undecidable" : "tutors";
  const dims = { en: inLang("en", () => catDims(e)), zh: inLang("zh", () => catDims(e)) };
  const dimWord = key => Object.fromEntries(["en", "zh"].map(l => {
    const x = dims[l].find(y => y.key === key);
    return [l, x ? [x.value || "—", x.note].filter(Boolean).join(l === "zh" ? "；" : "; ") : "—"];
  }));
  // The figures a scored run's rule reasons give, as the conclusion's findings count them.
  const reasonCount = xs => countBy(xs.filter(v => v.state === "scored" && v.verdict !== "good").flatMap(v => v.reasons));
  const L = M.packLayers(d, id), c = M.calibrationOf(d, id), away = awayEvidence(id);
  const W = dossierWarnings(e), byCode = xs => countBy(xs.map(w => w.code)).map(([code, n]) => ({ code, n }));
  const limitsEn = inLang("en", () => dossierLimits(e, true)), limitsZh = inLang("zh", () => dossierLimits(e, true));
  const ja = M.judgeAgreement(vs), sum = M.disagreementSummary(vs.filter(v => !M.NOT_EVALUATION.includes(v.state) && v.state !== "other_version"));
  const link = DOS.calibrationLink(e), probeRel = e.relations.find(r => r.kind === "probe-set");
  const pairs = ja.pairs.filter(p => p.runs).map(p => ({ a: p.a, b: p.b, runs: p.runs,
    items: Object.fromEntries(Object.entries(p.items).map(([k, x]) => [k, Object.fromEntries(Object.entries(x).map(([q, y]) => [q, round(y)]))])) }));
  const cellKey = v => [v.record.tutor.label, v.record.card.id, v.record.card.version, v.record.card.lang].join("\u0000");
  const cells = [...M.groupBy(vs, cellKey)].map(([, g]) => {
    const r = g[0].record, s = M.summarize(g);
    return { tutor: r.tutor.label ?? null, card: r.card.id ?? null, card_version: r.card.version ?? null, language: r.card.lang ?? null, records: s.total, scored: s.scored, good: s.good, flawed: s.flawed,
      fail: s.fail, needs_review: s.needsReview, unscorable: s.error + s.studentInvalid, other_version: s.otherVersion, superseded: s.superseded, calibration: s.calibration };
  }).sort((x, y) => ["tutor", "card", "card_version", "language"].reduce((n, k) => n || String(x[k] ?? "").localeCompare(String(y[k] ?? "")), 0));
  const byRun = new Map(vs.map(v => [v.record.runId, v]));
  const picks = picksOf(id), cases = picks.filter(p => byRun.has(p.runId)).map(p => caseFacts(byRun.get(p.runId).record, byRun.get(p.runId), p));
  return {
    batchId: id, exportedAt, source: st.source.kind === "sample" ? "synthetic-sample" : "folder",
    dossier: { purpose: e.purpose, source: e.source, status: e.status, eligibility: e.eligibility,
      words: { purpose: dimWord("purpose"), source: dimWord("source"), status: dimWord("status"), eligibility: dimWord("elig") } },
    judges: { counted, inBatch },
    denominator: { records: a.total, scored: a.scored, needsReview: a.needsReview, error: a.error, studentInvalid: a.studentInvalid, otherVersion: a.otherVersion,
      superseded: a.superseded, calibration: a.calibration, planned: e.scale.planned ?? null },
    reach: { tutors: C.tutors.length, cards: C.cards, languages: C.langs, repeats: C.repeats },
    conclusion: { read, tutors: read !== "tutors" ? [] : C.tutors.map(({ tutor, g }) => ({ tutor,
      models: [...new Set(evals.filter(v => v.record.tutor.label === tutor).map(v => M.versionKey(v.record)))], scored: g.scored, good: g.good, flawed: g.flawed, fail: g.fail,
      needsReview: g.needsReview, passRate: round(g.passRate), passRange: g.passRange ? { lo: round(g.passRange.lo), hi: round(g.passRange.hi) } : null })) },
    findings: { reasons: reasonCount(evals).map(([reason, runs]) => ({ reason, runs })), splitPanels: evals.filter(v => v.disagreements.length).length },
    layers: { class: L.class, machine: L.machine, review: { ...L.review, elsewhere: !!away.reviewAway },
      final: { refused: L.final.refused, outputs: L.final.outputs.map((o, i) => ({ ...o, elsewhere: !!(c.final.outputs[i] && foreignFolders(id, "gate", c.final.outputs[i].gate)) })) } },
    warnings: { own: byCode(W.own), shared: byCode(W.shared), unassigned: W.unassigned.length },
    limits: limitsEn.map((x, i) => ({ level: x.level, key: x.key, en: x.text, zh: limitsZh[i] ? limitsZh[i].text : x.text })),
    cells,
    reasonsByTutor: [...M.groupBy(evals, v => v.record.tutor.label)].flatMap(([tutor, g]) => reasonCount(g).map(([reason, runs]) => ({ tutor, reason, runs })))
      .sort((x, y) => String(x.tutor ?? "").localeCompare(String(y.tutor ?? "")) || y.runs - x.runs || String(x.reason).localeCompare(String(y.reason))),
    records: vs.map(v => v.record).sort((x, y) => String(x.createdAt ?? "").localeCompare(String(y.createdAt ?? "")) || String(x.runId).localeCompare(String(y.runId))).map(r => {
      const v = byRun.get(r.runId);
      return { run_id: r.runId, tutor: r.tutor.label, tutor_model: M.versionKey(r), card: r.card.id, card_version: r.card.version, language: r.card.lang, repeat: r.repeat?.index ?? "",
        state: v.state, verdict: v.verdict || "", reasons: v.reasons.join(" "), judge_config: v.judgeVersion || "", created_at: r.createdAt || "", restart_of: r.restartOf || "",
        superseded_by: v.supersededBy || "" };
    }),
    reliability: {
      agreement: { runs: ja.runs, judges: ja.judges, pairs }, split: { runsWith: sum.runsWith, total: sum.total },
      judgeErrors: vs.reduce((n, v) => n + v.judgeErrors.length, 0),
      calibration: { state: link.state, notDependency: link.notDependency.map(r => r.value) }, probeSet: probeRel ? probeRel.value : null,
      review: { state: away.review ? (away.reviewAway ? "elsewhere" : "done") : "not", status: away.review ? away.review.status || null : null },
      gates: away.gates.map(x => ({ kind: x.g.kind || null, scope: x.g.scope || null, verdict: x.g.verdict || null, elsewhere: !!x.away })),
      coverage: { records: a.total, planned: e.scale.planned ?? null, scored: a.scored, unscorable: a.error + a.studentInvalid, superseded: a.superseded },
      notRun: [pairs.length ? null : "judge-agreement", away.review ? null : "content-review", away.gates.length ? null : "gate", link.state === "self" ? null : "calibration-link",
        probeRel ? null : "probe-set"].filter(Boolean),
    },
    cases, casesMissing: picks.length - cases.length,
    permission: ev.permit === picksSig(id, cases) && cases.length > 0,
  };
}

// ---------- chapter VII, plate 1: the packs to share ----------
let evBuilt = null;
const kb = n => (n < 1024 ? fmtInt(n) + " B" : (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB");
const PREVIEW_CHARS = 20000;
// Redraws the page and puts the focus back on the control that asked for it (the page is drawn anew).
function evRedraw(selector) {
  render();
  const n = selector ? document.querySelector(selector) : null;
  if (n) n.focus({ preventScroll: true });
}
function evidencePlate(e) {
  const sec = plate("share", t("evTitle"), t("evAbout"));
  if (!e.has.records) { sec.append(el("p", { class: "empty-note", text: t("evNothing") })); evBuilt = null; return sec; }
  const s = evState(), tier = EV.TIERS.includes(s.tier) ? s.tier : "summary";
  sec.append(el("div", { class: "tabs ev-tiers", role: "group", "aria-label": t("evTierLabel") }, EV.TIERS.map(k => el("button", { type: "button", class: "tab", "data-tier": k,
    "aria-pressed": k === tier ? "true" : "false", onclick: () => { s.tier = k; evRedraw('.ev-tiers [data-tier="' + k + '"]'); } }, t("evTier_" + k)))));
  sec.append(el("p", { class: "ev-what", text: t("evTierWhat_" + tier) }));
  const F = evFacts(e, new Date().toISOString());
  const b = EV.pack(F, tier);
  evBuilt = { batchId: e.batchId, b };
  if (tier === "case") sec.append(casesBlock(e, F));
  sec.append(previewBlock(b, e));
  const why = b.blockers.map(x => t("evBlock_" + x)).join(st.lang === "zh" ? "" : " ");
  sec.append(el("div", { class: "row dx-acts ev-acts" },
    el("button", { type: "button", class: "btn-quiet", id: "ev-export", disabled: !b.ready, "aria-describedby": b.ready ? null : "ev-why", onclick: () => evSave() }, t("evExport_" + tier) + " ↓"),
    b.ready ? null : el("span", { class: "small muted ev-why", id: "ev-why", text: why })));
  sec.append(limitsList([
    { level: "note", text: t("evRuleOut") }, { level: "note", text: t("evRuleSame") },
    tier === "case" ? { level: "note", text: t("evRuleCases") } : null,
    st.source.kind === "sample" ? { level: "warn", text: t("evSynthetic") } : null].filter(Boolean)));
  return sec;
}
function evSave() {
  const x = evBuilt;
  if (!x || !x.b.ready) return;
  saveZip(x.b.zip, x.b.name);
  announce(t("evSaved", { f: x.b.name }));
}
// The picked conversations of this batch, the way to pick more, and the confirmation that they may leave this computer.
function casesBlock(e, F) {
  const s = evState(), box = el("div", { class: "block ev-cases-block" }, el("h3", { text: t("evPicked", { n: F.cases.length }) }));
  if (!F.cases.length) box.append(el("p", { class: "small muted", text: t("evPickedNone") }));
  else box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned ev-cases" },
    el("thead", null, el("tr", null, ["evColCase", "evColState", "evColAttr"].map(k => el("th", { scope: "col", text: t(k) })), el("th", { scope: "col" }, el("span", { class: "sr-only", text: t("evColAct") })))),
    el("tbody", null, F.cases.map(c => el("tr", { "data-run": c.runId },
      el("th", { scope: "row" }, el("button", { type: "button", class: "link-btn", onclick: () => openRun(c.runId) }, c.tutor.label + " · " + c.card.id + " · " + c.card.lang + " #" + c.repeat.index)),
      el("td", { class: "small", text: c.verdict ? t(c.verdict) : t(c.state === "error" || c.state === "student_invalid" ? "unscorable" : c.state) }),
      el("td", { class: "small muted", text: t(c.attribution.execution.status === "receipt" ? "caseAttrShortReceipt" : "caseAttrShortNone") }),
      el("td", null, el("button", { type: "button", class: "btn-quiet ev-unpick", onclick: () => { togglePick(e.batchId, c.runId); evRedraw(".ev-cases-block h3"); } }, t("evUnpick")))))))));
  if (F.casesMissing) box.append(el("p", { class: "small muted", text: t("evPickedGone", { n: F.casesMissing }) }));
  box.append(el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => goChapter("evidence") }, t("evPickGo") + " →")));
  const sig = picksSig(e.batchId, F.cases);
  box.append(el("label", { class: "ev-permit" }, el("input", { type: "checkbox", id: "ev-permit", checked: F.permission, disabled: !F.cases.length,
    onchange: ev => { s.permit = ev.target.checked ? sig : null; evRedraw("#ev-permit"); } }), " ", t("evPermission")));
  return box;
}
// What the pack holds, before it is saved: the scan, the files, and each file's text on demand.
function previewBlock(b, e) {
  const s = evState();
  const box = el("div", { class: "block ev-preview" }, el("h3", { text: t("evPreview") }));
  box.append(el("p", { class: "ev-scan " + (b.hits.length ? "ev-hit" : "ev-ok") },
    el("strong", { text: b.hits.length ? t("evScanHits", { n: b.hits.length }) : t("evScanOk") }), " · ",
    el("span", { text: t("evFilesN", { n: b.files.length, s: kb(b.bytes) }) }), " · ",
    el("span", { class: "mono", "data-tip": b.sha256 }, "SHA-256 " + b.sha256.slice(0, 12) + "…")));
  if (b.hits.length) {
    const caseOf = path => { const f = b.files.find(x => x.path === path); return f && f.role === "case" ? f.runId : null; };
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned ev-hits" },
      el("thead", null, el("tr", null, ["evColFile", "evColWhere", "evColKind", "evColSeen"].map(k => el("th", { scope: "col", text: t(k) })), el("th", { scope: "col" }, el("span", { class: "sr-only", text: t("evColAct") })))),
      el("tbody", null, b.hits.map(h => {
        const run = caseOf(h.path);
        return el("tr", null, el("th", { scope: "row", class: "mono small", text: h.path }), el("td", { class: "mono small", text: h.where }),
          el("td", { class: "small", text: t("evKind_" + h.kind) }), el("td", { class: "mono small muted", text: h.excerpt }),
          el("td", null, run ? el("button", { type: "button", class: "btn-quiet ev-unpick", onclick: () => { togglePick(e.batchId, run); evRedraw(".ev-preview h3"); } }, t("evUnpick")) : null));
      })))));
  }
  box.append(el("div", { class: "ev-files" }, b.files.map(f => {
    const pre = el("pre", { class: "ev-pre" });
    const fill = () => { if (!pre.firstChild) pre.textContent = f.data.length > PREVIEW_CHARS ? f.data.slice(0, PREVIEW_CHARS) + "\n" + t("evMore", { n: fmtInt(f.data.length - PREVIEW_CHARS) }) : f.data; };
    const d = el("details", { class: "ev-file", "data-path": f.path, ontoggle: () => { if (d.open) { fill(); s.open.add(f.path); } else s.open.delete(f.path); } },
      el("summary", null, el("span", { class: "mono", text: f.path }), el("span", { class: "faint small", text: " · " + t("evRole_" + f.role) + " · " + kb(f.bytes) })), pre);
    if (s.open.has(f.path)) { d.open = true; fill(); }
    return d;
  })));
  return box;
}

// ---------- chapter VII, last plate: the research context pack ----------
// Waits for Codex's formal contract (P-4): what this checkout can evaluate comes from Core's registry, and the page
// never puts that together itself.
function contextPlate() {
  const sec = plate("context", t("rcTitle"), t("rcAbout"));
  sec.append(el("dl", { class: "de-list rc-list" }, [[t("rcState"), el("span", { class: "rc-wait", text: t("rcWaiting") })], [t("rcFrom"), t("rcFromWhat")], [t("rcExport"), t("rcExportNone")]]
    .map(([k, v]) => el("div", null, el("dt", { text: k }), el("dd", null, v)))));
  sec.append(limitsList([{ level: "note", text: t("rcRulePublic") }, { level: "note", text: t("rcRuleScan") }, { level: "note", text: t("rcRuleNoMake") }]));
  return sec;
}
