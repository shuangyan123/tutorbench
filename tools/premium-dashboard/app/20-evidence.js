// Observatory, part 20 of 21: Evidence packs to share (OBS-002 B6-B, Phase A proposals P-7 and P-4), in chapter VII
// of a batch's dossier, the conversations a person picks for a case pack, and the research context (Codex's B6-A).
// index.html loads app/00 to app/21 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// The research context comes only from the local helper's GET /api/research-context. The page checks the answer
// against its bundled schema (research-context-schema.js), shows it as text and lets the person download it; when the
// helper fails, answers an error or something the schema does not allow, the old download is gone with it. Nothing
// falls back to the example, a cache, a folder scan or earlier runs.
//
// Three tiers of evidence pack, each built in this tab from what the page has already read (evidence.js makes and
// checks the files): a summary, an analysis, and a case pack with the conversations picked here by hand. Before
// anything else the batch is verified against that research context; a batch it does not register is never built,
// previewed or saved. A pack with a type failure or a privacy hit is not previewed either, and the page names only
// files, places and rules. Each picked conversation is confirmed after reading it, for the exact file read: a change
// of the picks, a new load of the files, a different research context or a different file text takes every earlier
// confirmation away, and picking the same conversations again does not bring them back. The full review pack
// (app/06-checks.js) stays as it was, for review on this computer. Nothing is uploaded.
"use strict";
/* global DOS, M, WB_TOKEN, announce, catEntry, fetch, awayEvidence, dossierLimits, dossierWarnings, el, fmtInt, goChapter, isEval, limitsList, openRun,
  plate, render, renderRunsOnly, saveFile, saveZip, st, t */
/* exported caseToggle, contextPlate, evidencePlate, evState, isPicked, rcRevoke */

const EV = globalThis.ObservatoryEvidence;

// ---------- the conversations picked for a case pack ----------
// Kept in this browser (localStorage) by batch, each with when it was picked; nothing picks a conversation but a person.
// A pick is not a confirmation: confirmations live only in this tab (evState) and only for the picks of the moment.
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
  evRevoke();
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

// ---------- this tab's state ----------
// tier on screen; open: files open in the preview; gen: a number that moves on whenever the picks change, the files
// are loaded again or the research context changes or is lost; seen and confirmed: runId → { gen, sha } for a case
// file the person opened, and confirmed after reading. Either counts only for the current gen and the same SHA-256.
// rev moves on with gen and with every confirmation given or taken back; cancelled is why the last export stopped.
function evState() {
  if (!st.ev) st.ev = { tier: "summary", open: new Set(), gen: 1, rev: 1, data: null, seen: new Map(), confirmed: new Map(), cancelled: null };
  return st.ev;
}
function evRevoke() {
  const s = evState();
  s.gen++;
  s.rev++;
  s.seen.clear();
  s.confirmed.clear();
}
const holdsFor = (m, runId, sha) => { const x = evState()[m].get(runId); return !!x && x.gen === evState().gen && x.sha === sha; };

// ---------- the research context (B6-A) ----------
// state: offline (no local helper: file:// or the website), idle, loading, ok, failed (the helper's fixed error code,
// or http_<status>, or helper_unreachable), invalid (an answer the bundled schema does not allow: rule codes only).
function rcState() {
  if (!st.rc) st.rc = { state: WB_TOKEN ? "idle" : "offline", value: null, text: null, sha256: null, readAt: null, error: null, problems: [], req: 0 };
  return st.rc;
}
// A context is held once read and checked; a re-read in flight (an export or a download asking again) keeps it on
// screen until the answer comes, and a failed answer takes it away with everything made from it.
const rcLive = () => !!rcState().value && (rcState().state === "ok" || rcState().state === "loading");
// The context this page holds goes, with every download made from it and every case confirmation.
function rcRevoke(code) {
  const rc = rcState();
  if (rc.state === "offline") return;
  const had = rc.value || rc.state === "loading";
  rc.value = null; rc.text = null; rc.sha256 = null; rc.readAt = null;
  rc.state = "failed"; rc.error = code || "helper_unreachable"; rc.problems = [];
  rc.req++;
  if (had) { evRevoke(); evBuilt = null; rcRedraw(); }
}
function rcRedraw() {
  if (st.view === "dossier" && st.dossier && st.dossier.ch === "export") render();
}
// Reads the context afresh. Resolves true when the page holds a valid context afterwards. A new SHA-256 or any failure
// takes every case confirmation away; the same context read again keeps them.
async function rcLoad() {
  const rc = rcState();
  if (rc.state === "offline") return false;
  const req = ++rc.req, before = rc.sha256;
  rc.state = "loading";
  let value = null, error = null, problems = [];
  try {
    const r = await fetch("/api/research-context", { method: "GET", cache: "no-store", headers: { "x-observatory-token": WB_TOKEN } });
    const text = await r.text();
    if (!r.ok) {
      let code = null;
      try { code = JSON.parse(text).error; } catch { /* not JSON: the status speaks */ }
      error = EV.CONTEXT.errors.includes(code) ? code : "http_" + r.status;
    } else {
      try { value = JSON.parse(text); } catch { error = "invalid_json"; }
      if (!error) {
        const v = EV.validateContext(value);
        if (!v.ok) { problems = v.problems; error = "schema"; value = null; }
      }
    }
  } catch { error = "helper_unreachable"; }
  // A newer read or a revoke took over: true only once a read has finished with a context, never while one is in flight.
  if (req !== rc.req) return rc.state === "ok" && !!rc.value;
  if (error) {
    rc.value = null; rc.text = null; rc.sha256 = null; rc.readAt = null; rc.error = error; rc.problems = problems;
    rc.state = error === "schema" || error === "invalid_json" ? "invalid" : "failed";
    evRevoke();
    evBuilt = null;
    return false;
  }
  rc.value = value;
  rc.text = EV.contextText(value);
  rc.sha256 = globalThis.PremiumReviewPack.sha256(globalThis.PremiumReviewPack.bytesOf(rc.text));
  rc.readAt = new Date().toISOString();
  rc.state = "ok"; rc.error = null; rc.problems = [];
  if (before !== rc.sha256) evRevoke();
  return true;
}
// Reads the context once when chapter VII is drawn in the helper and none has been read yet.
function rcEnsure() {
  const rc = rcState();
  if (rc.state !== "idle") return;
  rcLoad().then(() => rcRedraw());
}
async function rcDownload() {
  const ok = await rcLoad();
  rcRedraw();
  if (!ok) { announce(t("rcGone")); return; }
  saveFile(rcState().text, EV.CONTEXT.file, "application/json;charset=utf-8");
  announce(t("evSaved", { f: EV.CONTEXT.file }));
}

// ---------- the facts a pack is made from ----------
const round = (x, n = 4) => (typeof x === "number" && Number.isFinite(x) ? Number(x.toFixed(n)) : x == null ? null : x);
const countBy = xs => [...xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
const subjectOf = r => ({ id: r.tutor ? r.tutor.id ?? null : null, version: r.tutor ? r.tutor.pinnedVersion ?? null : null });
const subjectKey = r => JSON.stringify(subjectOf(r));
const bySubject = (x, y) => String(x.subject.id).localeCompare(String(y.subject.id)) || String(x.subject.version).localeCompare(String(y.subject.version));

// A record's attribution as far as the page can verify it: the batch is the one its file names; the ledger is not read;
// an execution only through a helper receipt this page holds that lists the record, given with the time it was read
// (a copy, not a check made now: N9-B, R01).
function caseAttribution(r) {
  const w = st.wb, rcpts = w && w.receipts ? [...w.receipts.values()] : [];
  const got = rcpts.find(x => x.attribution && x.attribution.status === "verified" && x.attribution.records.some(y => y.runId === r.runId));
  return got ? { execution: "receipt-snapshot", basis: "receipt", readAt: new Date(got.at).toISOString(), invocationId: got.id }
    : { execution: "unverified", basis: rcpts.some(x => x.batchId === r.batchId) ? "receipt-without-this-record" : "no-receipt", readAt: null };
}

// Everything a pack of this batch may hold, read for the whole batch under the dossier's judge configuration (the
// dossier's own filters and list search do not narrow it). Subjects are named by their registered id and pinned
// version, never by the label a config gave them.
function evFacts(e, exportedAt) {
  const d = st.dataset, id = e.batchId;
  const runs = d.runs.filter(r => r.batchId === id), batch = d.batches.find(b => b.batchId === id) || null;
  const inBatch = DOS.batchJudgeVersions(runs), counted = st.f.version || inBatch[0] || null;
  const vs = runs.map(r => M.runView(r, counted, d.latestCard, d.supersededBy));
  const C = DOS.premiumConclusion(vs, M), a = C.all, evals = vs.filter(isEval);
  const cal = e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
  const groups = [...M.groupBy(evals, v => subjectKey(v.record))].map(([, g]) => ({ subject: subjectOf(g[0].record), g: M.summarize(g) }))
    .sort((x, y) => (y.g.passRate ?? -1) - (x.g.passRate ?? -1) || y.g.scored - x.g.scored || bySubject(x, y));
  const read = !runs.length ? "no-records" : cal ? "calibration" : e.purpose.cls === "unknown" ? "purpose-unknown" : C.undecidable ? "undecidable" : "subjects";
  const reasonCount = xs => countBy(xs.filter(v => v.state === "scored" && v.verdict !== "good").flatMap(v => v.reasons));
  const c = M.calibrationOf(d, id), away = awayEvidence(id);
  const W = dossierWarnings(e), byCode = xs => countBy(xs.map(w => w.code)).map(([code, n]) => ({ code, n }));
  const ja = M.judgeAgreement(vs), sum = M.disagreementSummary(vs.filter(v => !M.NOT_EVALUATION.includes(v.state) && v.state !== "other_version"));
  const link = DOS.calibrationLink(e), probeRel = e.relations.find(r => r.kind === "probe-set");
  const pairs = ja.pairs.filter(p => p.runs).map(p => ({ a: p.a, b: p.b, runs: p.runs,
    items: Object.fromEntries(Object.entries(p.items).map(([k, x]) => [k, Object.fromEntries(Object.entries(x).map(([q, y]) => [q, round(y)]))])) }));
  const cellKey = v => JSON.stringify([subjectOf(v.record), v.record.card.id, v.record.card.version, v.record.card.lang]);
  const cells = [...M.groupBy(vs, cellKey)].map(([, g]) => {
    const r = g[0].record, s = M.summarize(g);
    return { subject: subjectOf(r), case: { id: r.card.id ?? null, version: r.card.version ?? null }, language: r.card.lang ?? null, records: s.total, scored: s.scored, good: s.good,
      flawed: s.flawed, fail: s.fail, needs_review: s.needsReview, unscorable: s.error + s.studentInvalid, other_version: s.otherVersion, superseded: s.superseded, calibration: s.calibration };
  }).sort((x, y) => bySubject(x, y) || String(x.case.id).localeCompare(String(y.case.id)) || String(x.case.version).localeCompare(String(y.case.version))
    || String(x.language).localeCompare(String(y.language)));
  const byRun = new Map(vs.map(v => [v.record.runId, v]));
  const picks = picksOf(id), cases = picks.filter(p => byRun.has(p.runId)).map(p => {
    const v = byRun.get(p.runId), r = v.record, atts = M.attemptsOf(r), kept = atts[atts.length - 1];
    return { runId: r.runId, repeat: r.repeat ? r.repeat.index : null, state: v.state, verdict: v.verdict, case: { id: r.card.id, version: r.card.version }, language: r.card.lang,
      subject: subjectOf(r), transcript: kept.lines.map(m => ({ role: m.role, text: m.text })), attribution: caseAttribution(r) };
  });
  const L = dossierLimits(e, true);
  const num = x => (Number.isSafeInteger(x) && x >= 0 ? x : null);
  return {
    exportedAt, source: { batch, records: runs },
    dossier: { status: e.status.value || null, stopped: !!e.status.stopped, eligibility: e.eligibility },
    judges: { counted, inBatch },
    denominator: { records: a.total, scored: a.scored, good: a.good, flawed: a.flawed, fail: a.fail, needsReview: a.needsReview, scoringIncomplete: a.scoringIncomplete,
      error: a.error, studentInvalid: a.studentInvalid, otherVersion: a.otherVersion, superseded: a.superseded, calibration: a.calibration, planned: e.scale.planned ?? null },
    machine: c.cannotCheck ? "CANNOT_CHECK" : c.machine ? c.machine.verdict : null,
    review: { state: away.review ? (away.reviewAway ? "elsewhere" : "done") : "not", status: away.review ? away.review.status || null : null },
    judgeErrors: vs.reduce((n, v) => n + v.judgeErrors.length, 0),
    reach: { subjects: groups.length, cases: C.cards.length, languages: C.langs.slice(), repeats: C.repeats },
    conclusion: { read, subjects: read !== "subjects" ? [] : groups.map(({ subject, g }) => ({ subject, scored: g.scored, good: g.good, flawed: g.flawed, fail: g.fail,
      needsReview: g.needsReview, passRate: round(g.passRate), passRange: g.passRange ? { lo: round(g.passRange.lo), hi: round(g.passRange.hi) } : null })) },
    findings: { reasons: reasonCount(evals).map(([reason, n]) => ({ reason, runs: n })), splitPanels: evals.filter(v => v.disagreements.length).length },
    warnings: { own: byCode(W.own), shared: byCode(W.shared), unassigned: W.unassigned.length },
    limits: L.map(x => ({ level: x.level, key: x.key, n: num(x.vars.n), p: num(x.vars.p) })),
    cells,
    reasonsBySubject: [...M.groupBy(evals, v => subjectKey(v.record))].flatMap(([, g]) => reasonCount(g).map(([reason, n]) => ({ subject: subjectOf(g[0].record), reason, runs: n })))
      .sort((x, y) => bySubject(x, y) || y.runs - x.runs || String(x.reason).localeCompare(String(y.reason))),
    reliability: {
      agreement: { runs: ja.runs, judges: ja.judges, pairs }, split: { runsWith: sum.runsWith, total: sum.total },
      judgeErrors: vs.reduce((n, v) => n + v.judgeErrors.length, 0),
      calibration: { state: link.state, related: link.notDependency.length }, probeSet: !!probeRel,
      review: { state: away.review ? (away.reviewAway ? "elsewhere" : "done") : "not", status: away.review ? away.review.status || null : null },
      gates: away.gates.map(x => ({ kind: x.g.kind || null, scope: x.g.scope || null, verdict: x.g.verdict || null, elsewhere: !!x.away })),
      coverage: { records: a.total, planned: e.scale.planned ?? null, scored: a.scored, unscorable: a.error + a.studentInvalid, superseded: a.superseded },
      notRun: [pairs.length ? null : "judge-agreement", away.review ? null : "content-review", away.gates.length ? null : "gate", link.state === "self" ? null : "calibration-link",
        probeRel ? null : "probe-set"].filter(Boolean),
    },
    cases, casesMissing: picks.length - cases.length,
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
// The pack for this entry and tier, built at the given export time. For a case pack the SHA-256 the person confirmed
// for each picked case, in pick order, counts only for the current gen and file.
function evBuild(e, tier, at) {
  const F = evFacts(e, at);
  const ctx = rcLive() ? { value: rcState().value, sha256: rcState().sha256 } : null;
  const first = EV.pack(F, tier, ctx, []);
  if (tier !== "case" || !first.preview) return { F, b: first };
  // The case files do not hold the export time, so their bytes are the same in both builds.
  const shaOf = i => { const f = first.files.find(x => x.caseIndex === i); return f ? f.sha256 : null; };
  const reviewed = F.cases.map((c, i) => (holdsFor("confirmed", c.runId, shaOf(i)) ? shaOf(i) : null));
  return { F, b: EV.pack(F, tier, ctx, reviewed), shaOf };
}
function evidencePlate(e) {
  const sec = plate("share", t("evTitle"), t("evAbout"));
  if (!e.has.records) { sec.append(el("p", { class: "empty-note", text: t("evNothing") })); evBuilt = null; return sec; }
  const s = evState(), tier = EV.TIERS.includes(s.tier) ? s.tier : "summary";
  // Files loaded again: a different dataset, so every confirmation made for the one before is gone.
  if (s.data !== st.dataset) { if (s.data) evRevoke(); s.data = st.dataset; }
  rcEnsure();
  sec.append(el("div", { class: "tabs ev-tiers", role: "group", "aria-label": t("evTierLabel") }, EV.TIERS.map(k => el("button", { type: "button", class: "tab", "data-tier": k,
    "aria-pressed": k === tier ? "true" : "false", onclick: () => { s.tier = k; evRedraw('.ev-tiers [data-tier="' + k + '"]'); } }, t("evTier_" + k)))));
  sec.append(el("p", { class: "ev-what", text: t("evTierWhat_" + tier) }));
  // A redraw with nothing changed keeps the export time, so the preview (and its SHA-256) stays the bytes to save.
  const prev = evBuilt, rc = rcState().sha256;
  const same = !!prev && prev.id === e.id && prev.tier === tier && prev.data === st.dataset && prev.gen === s.gen && prev.rc === rc;
  const at = same ? prev.at : new Date().toISOString();
  const { F, b, shaOf } = evBuild(e, tier, at);
  // What the export button will save, with what it was built from, to be checked again just before saving.
  evBuilt = { id: e.id, batchId: e.batchId, tier, at, data: st.dataset, gen: s.gen, rev: s.rev, rc, b };
  sec.append(sourceLine(b));
  if (tier === "case") sec.append(casesBlock(e, F, b, shaOf));
  sec.append(b.preview ? previewBlock(b, F) : blockedBlock(b));
  const why = b.blockers.map(x => t("evBlock_" + x)).join(st.lang === "zh" ? "" : " ");
  sec.append(el("div", { class: "row dx-acts ev-acts" },
    el("button", { type: "button", class: "btn-quiet", id: "ev-export", disabled: !b.ready || evSaving, "aria-describedby": b.ready ? null : "ev-why", onclick: () => evSave() }, t("evExport_" + tier) + " ↓"),
    b.ready ? null : el("span", { class: "small muted ev-why", id: "ev-why", text: why })));
  if (s.cancelled) sec.append(el("p", { class: "small ev-cancelled", role: "status", text: t("evCancelled", { why: t("evWhy_" + s.cancelled) }) }));
  sec.append(limitsList([
    { level: "note", text: t("evRuleRegistry") }, { level: "note", text: t("evRuleOut") }, { level: "note", text: t("evRuleSame") },
    tier === "case" ? { level: "note", text: t("evRuleCases") } : null].filter(Boolean)));
  return sec;
}
// Whether the materials match the research context's registry, with the reasons as fixed words when they do not. A
// match is never called a verified source: the batch's own authorization waits for Codex's contract.
function sourceLine(b) {
  const rc = rcState();
  if (b.match) return el("p", { class: "ev-source ev-ok" }, el("strong", { text: t("evRegOk") }), " · ",
    el("span", { text: t("evRegWhat", { v: EV.CONTEXT.version, p: b.match.profile, s: t("rcVis_" + b.match.visibility) }) }), " · ",
    el("span", { class: "ev-auth", text: t("evRegAuth") }));
  const reasons = b.failures.map(code => t("evSrc_" + code));
  return el("div", { class: "ev-source ev-no" }, el("p", null, el("strong", { text: t("evRegNo") }), " ", el("span", { text: rc.state === "offline" ? t("evRegOffline") : "" })),
    el("ul", { class: "small ev-reasons" }, reasons.map(x => el("li", { text: x }))),
    rc.state !== "offline" && !rcLive() ? el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => { const n = document.getElementById("dos-context"); if (n) n.scrollIntoView({ block: "start" }); } }, t("evRegGo") + " ↓")) : null);
}
// Why a pack built before an await may no longer be saved, or null. Anything the person or the page changed in the
// meantime counts: the files, the dossier, chapter or tier on screen, the research context, the picks (gen), a
// confirmation given or taken back (rev); last, the pack is built again from what the page holds now, at the same
// export time, and must be the same bytes.
function evStale(x) {
  const s = evState(), e = catEntry(x.id);
  if (st.dataset !== x.data || s.data !== x.data) return "data";
  if (!e || s.tier !== x.tier || st.view !== "dossier" || !st.dossier || st.dossier.id !== x.id || st.dossier.ch !== "export") return "view";
  if (!rcLive() || rcState().sha256 !== x.rc) return "context";
  if (s.gen !== x.gen) return "gen";
  if (s.rev !== x.rev) return "confirm";
  const now = evBuild(e, x.tier, x.at).b;
  if (!now.ready || now.sha256 !== x.b.sha256) return "content";
  return null;
}
let evSaving = false;
async function evSave() {
  const x = evBuilt, s = evState();
  if (!x || !x.b.ready || evSaving) return;
  evSaving = true;
  s.cancelled = null;
  const btn = document.getElementById("ev-export");
  if (btn) btn.disabled = true;
  try {
    // The context is read again before anything is saved: lost, failed or changed, and nothing is.
    const before = rcState().sha256, ok = await rcLoad();
    if (!ok || rcState().sha256 !== before) { announce(t("rcGone")); render(); return; }
    // While it was read the page may have changed under the pack: checked again here, after the await and right
    // before saving; any change cancels this export (R06).
    const why = evStale(x);
    if (why) { s.cancelled = why; announce(t("evCancelled", { why: t("evWhy_" + why) })); render(); return; }
    saveZip(x.b.zip, x.b.name);
    announce(t("evSaved", { f: x.b.name }));
  } finally {
    evSaving = false;
    const n = document.getElementById("ev-export");
    if (n && evBuilt && evBuilt.b.ready) n.disabled = false;
  }
}
// The picked conversations of this batch, each with its review state, and the way to pick more.
function casesBlock(e, F, b, shaOf) {
  const box = el("div", { class: "block ev-cases-block" }, el("h3", { text: t("evPicked", { n: F.cases.length }) }));
  if (!F.cases.length) box.append(el("p", { class: "small muted", text: t("evPickedNone") }));
  else box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned ev-cases" },
    el("thead", null, el("tr", null, ["evColCase", "evColState", "evColAttr", "evColReview"].map(k => el("th", { scope: "col", text: t(k) })), el("th", { scope: "col" }, el("span", { class: "sr-only", text: t("evColAct") })))),
    el("tbody", null, F.cases.map((c, i) => {
      const ok = b.preview && shaOf && holdsFor("confirmed", c.runId, shaOf(i));
      return el("tr", { "data-run": c.runId },
        el("th", { scope: "row" }, el("button", { type: "button", class: "link-btn ev-case-name", onclick: () => openRun(c.runId) },
          ...[String(i + 1).padStart(2, "0"), c.subject.id, c.case.id, c.language + (c.repeat ? " #" + c.repeat : "")].flatMap((x, k) => k ? [" · ", el("span", { text: x })] : [el("span", { text: x })]))),
        el("td", { class: "small", text: c.verdict ? t(c.verdict) : t(c.state === "error" || c.state === "student_invalid" ? "unscorable" : c.state) }),
        el("td", { class: "small muted", text: t(c.attribution.execution === "receipt-snapshot" ? "caseAttrShortReceipt" : "caseAttrShortNone") }),
        el("td", { class: "small " + (ok ? "" : "muted"), "data-reviewed": ok ? "true" : "false", text: t(ok ? "evReviewed" : "evNotReviewed") }),
        el("td", null, el("button", { type: "button", class: "btn-quiet ev-unpick", onclick: () => { togglePick(e.batchId, c.runId); evRedraw(".ev-cases-block h3"); } }, t("evUnpick"))));
    })))));
  if (F.casesMissing) box.append(el("p", { class: "small muted", text: t("evPickedGone", { n: F.casesMissing }) }));
  box.append(el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => goChapter("evidence") }, t("evPickGo") + " →")));
  return box;
}
// A pack that cannot be previewed: what stopped it, as files, places and rules, never what they hold.
function blockedBlock(b) {
  const box = el("div", { class: "block ev-preview ev-blocked" }, el("h3", { text: t("evPreview") }));
  box.append(el("p", { class: "ev-scan ev-hit" }, el("strong", { text: t("evNoPreview_" + b.blockers[0]) })));
  const rows = b.blockers[0] === "privacy" ? b.hits.map(h => [h.path, h.where, t("evKind_" + h.kind), h.rule])
    : b.blockers[0] === "type" ? b.findings.map(f => [f.path, f.where, t("evRule_" + f.rule), f.rule]) : [];
  if (rows.length) box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned ev-hits" },
    el("thead", null, el("tr", null, ["evColFile", "evColWhere", "evColKind", "evColRule"].map(k => el("th", { scope: "col", text: t(k) })))),
    el("tbody", null, rows.slice(0, 200).map(([p, w, k, r]) => el("tr", null, el("th", { scope: "row", class: "mono small", text: p }), el("td", { class: "mono small", text: w }),
      el("td", { class: "small", text: k }), el("td", { class: "mono small muted", text: r })))))));
  if (rows.length > 200) box.append(el("p", { class: "small muted", text: t("evMoreRows", { n: rows.length - 200 }) }));
  if (b.blockers[0] === "privacy" || b.blockers[0] === "type") box.append(el("p", { class: "small muted", text: t("evFixAt") }));
  return box;
}
// What the pack holds, before it is saved: the checks, the files, each file's text on demand and, for a case, the
// confirmation made after reading it.
function previewBlock(b, F) {
  const s = evState();
  const box = el("div", { class: "block ev-preview" }, el("h3", { text: t("evPreview") }));
  box.append(el("p", { class: "ev-scan ev-ok" },
    el("strong", { text: t("evChecksOk") }), " · ",
    el("span", { text: t("evFilesN", { n: b.files.length, s: kb(b.bytes) }) }), " · ",
    el("span", { class: "mono", "data-tip": b.sha256 }, "SHA-256 " + b.sha256.slice(0, 12) + "…")));
  box.append(el("div", { class: "ev-files" }, b.files.map(f => {
    const isCase = f.role === "case", c = isCase ? F.cases[f.caseIndex] : null;
    const pre = el("pre", { class: "ev-pre" });
    const fill = () => {
      if (pre.firstChild) return;
      pre.textContent = !isCase && f.data.length > PREVIEW_CHARS ? f.data.slice(0, PREVIEW_CHARS) + "\n" + t("evMore", { n: fmtInt(f.data.length - PREVIEW_CHARS) }) : f.data;
    };
    const body = [pre];
    if (isCase) {
      const on = holdsFor("confirmed", c.runId, f.sha256), read = holdsFor("seen", c.runId, f.sha256) || on;
      body.push(el("label", { class: "ev-confirm" }, el("input", { type: "checkbox", class: "ev-confirm-box", "data-case": String(f.caseIndex), checked: on, disabled: !read,
        onchange: ev => {
          if (ev.target.checked) s.confirmed.set(c.runId, { gen: s.gen, sha: f.sha256 }); else s.confirmed.delete(c.runId);
          s.rev++;
          evRedraw('.ev-confirm-box[data-case="' + f.caseIndex + '"]');
        } }), " ", t("evConfirm")));
    }
    const d = el("details", { class: "ev-file", "data-path": f.path, ontoggle: () => {
      if (d.open) {
        fill(); s.open.add(f.path);
        // Opening a case file counts as having it on screen to read, for these bytes and these picks only.
        if (isCase && !holdsFor("seen", c.runId, f.sha256)) {
          s.seen.set(c.runId, { gen: s.gen, sha: f.sha256 });
          const box2 = d.querySelector(".ev-confirm-box");
          if (box2) box2.disabled = false;
        }
      } else s.open.delete(f.path);
    } }, el("summary", null, el("span", { class: "mono", text: f.path }), el("span", { class: "faint small", text: " · " + t("evRole_" + f.role) + " · " + kb(f.bytes) }),
      isCase ? el("span", { class: "small ev-case-state", text: " · " + t(holdsFor("confirmed", c.runId, f.sha256) ? "evReviewed" : "evNotReviewed") }) : null), ...body);
    if (s.open.has(f.path)) { d.open = true; fill(); }
    return d;
  })));
  return box;
}

// ---------- chapter VII, last plate: the research context ----------
// Read from the local helper only (B6-A). Shown as text; downloaded by the person as research-context.v0.1.json after
// it is read and checked again; gone with any failure.
function contextPlate() {
  const sec = plate("context", t("rcTitle"), t("rcAbout"));
  const rc = rcState();
  rcEnsure();
  const v = rc.value;
  const stateWord = rc.state === "ok" ? t("rcState_ok", { v: EV.CONTEXT.version }) : rc.state === "failed" ? t("rcState_failed", { e: rcErrWord(rc.error) })
    : rc.state === "invalid" ? t("rcState_invalid") : t("rcState_" + rc.state);
  const rows = [[t("rcState"), el("span", { class: "rc-state rc-" + rc.state, text: stateWord })], [t("rcFrom"), t("rcFromWhat")]];
  if (v) rows.push(
    [t("rcProtocols"), v.protocols.map(p => p.id + " · " + p.kind).join("; ")],
    [t("rcProfiles"), v.profiles.map(p => p.materials.profile + " · " + t("rcVis_" + p.visibility) + " · " + t(p.cases.length === 1 ? "rcCaseOne" : "rcCasesN", { n: p.cases.length })).join("; ")],
    [t("rcPrivate"), String(v.privateMaterials.length)],
    [t("rcSha"), el("span", { class: "mono", "data-tip": rc.sha256, text: rc.sha256.slice(0, 19) + "…" })],
    [t("rcReadAt"), rc.readAt]);
  if (rc.state === "invalid" && rc.problems.length) rows.push([t("rcProblems"), rc.problems.map(p => (p.key ? p.key + " · " : "") + t("rcRule_" + p.rule)).join("; ")]);
  sec.append(el("dl", { class: "de-list rc-list" }, rows.map(([k, x]) => el("div", null, el("dt", { text: k }), el("dd", null, x)))));
  if (rc.state !== "offline") sec.append(el("div", { class: "row dx-acts rc-acts" },
    el("button", { type: "button", class: "btn-quiet", id: "rc-read", disabled: rc.state === "loading", onclick: () => { rcLoad().then(() => { rcRedraw(); const n = document.getElementById("rc-read"); if (n) n.focus({ preventScroll: true }); }); render(); } },
      t(rc.state === "idle" ? "rcRead" : "rcReread")),
    el("button", { type: "button", class: "btn-quiet", id: "rc-download", disabled: !rcLive(), onclick: () => rcDownload() }, t("rcDownload", { f: EV.CONTEXT.file }) + " ↓")));
  if (v) {
    const pre = el("pre", { class: "ev-pre rc-pre" });
    const d = el("details", { class: "ev-file rc-file", ontoggle: () => { if (d.open && !pre.firstChild) pre.textContent = rc.text; } },
      el("summary", null, el("span", { class: "mono", text: EV.CONTEXT.file }), el("span", { class: "faint small", text: " · " + t("rcPreview") + " · " + kb(globalThis.PremiumReviewPack.bytesOf(rc.text).length) })), pre);
    sec.append(d);
  }
  sec.append(limitsList([{ level: "note", text: t("rcRuleOnly") }, { level: "note", text: t("rcRuleNoFallback") }, { level: "note", text: t("rcRuleApart") }]));
  return sec;
}
const rcErrWord = code => (/^http_\d+$/u.test(code || "") ? t("rcErr_http", { s: code.slice(5) }) : t("rcErr_" + (code || "helper_unreachable")));
