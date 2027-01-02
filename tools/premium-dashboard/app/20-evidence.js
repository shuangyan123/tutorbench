// Observatory, part 20 of 24: Evidence packs to share (OBS-002 B6-B, Phase A proposals P-7 and P-4), in chapter VII
// of a batch's dossier, the conversations a person picks for a case pack, and the research context (Codex's B6-A).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// The research context comes only from the local helper's GET /api/research-context. The page checks the answer
// against its bundled schema (research-context-schema.js), shows it as text and lets the person download it; when the
// helper fails, answers an error or something the schema does not allow, or does not answer in time (the read is then
// cancelled), the old download is gone with it. Nothing falls back to the example, a cache, a folder scan or earlier
// runs.
//
// Three tiers of evidence pack, each built in this tab (evidence.js makes and checks the files): a summary, an
// analysis, and a case pack with the conversations picked here by hand. Each is made from one frozen snapshot of the
// batch, its batch object and every record of it as read (evSnapshot), and from nothing else the page holds. Before a
// pack is built, the materials must match that research context's registry, and the local Core must authorize the
// snapshot (Codex's B6-R05: POST /api/evidence-authorization, with the output root the person names); the context is
// read again and the authorization asked again before each generation and again right before each download. A
// failed, refused, timed-out or unreadable answer, or any change while one is awaited, takes the authorization, the
// preview, the confirmations and the download away. A pack with a type failure or a privacy hit is not previewed
// either, and the page names only files, places and rules. Each picked conversation is confirmed after reading it,
// for the exact file read: a change of the picks, of the output root, a new load of the files, a different research
// context or a different file text takes every earlier confirmation away, and picking the same conversations again
// does not bring them back. The full review pack (app/06-checks.js) stays as it was, for review on this computer.
// Nothing is uploaded.
"use strict";
/* global CAT:writable, DOS, M, WB_TOKEN, announce, catEntry, fetch, dossierLimits, dossierWarnings, el, fmtInt, goChapter, isEval, openRun,
  plate, render, renderRunsOnly, saveFile, saveZip, st, t, wbOutOf, AbortController, structuredClone, gloss, $, openRunId */
/* exported PICKS_KEY, picksElsewhere, caseToggle, contextPlate, evidencePlate, evState, isPicked, rcRevoke */

const EV = globalThis.ObservatoryEvidence;

// ---------- the conversations picked for a case pack ----------
// Kept in this browser (localStorage) by batch, each with when it was picked; nothing picks a conversation but a person.
// A pick is not a confirmation: confirmations live only in this tab (evState) and only for the picks of the moment.
const PICKS_KEY = "premium-dashboard-case-picks";
let picksMem = null, picksSaved = true;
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
  try { localStorage.setItem(PICKS_KEY, JSON.stringify({ schema: 1, picks: casePicks() })); picksSaved = true; } catch { picksSaved = false; /* storage unavailable: picks last as long as the tab */ }
}
// Picked or put back in another window of this browser: the pack on screen is of the picks before, so it is built again.
function picksElsewhere() {
  if (!picksSaved) return;
  picksMem = null; evRevoke(); picksChanged();
  const b = $("case-toggle"), r = b && st.dataset.runs.find(x => x.runId === openRunId);
  if (r) b.replaceWith(caseToggle(r));
}
const picksOf = batchId => casePicks()[batchId] || [];
const isPicked = (batchId, runId) => picksOf(batchId).some(p => p.runId === runId);
function togglePick(batchId, runId) {
  if (picksSaved) picksMem = null;     // as the browser keeps them now: another window may have changed them
  const all = casePicks(), list = picksOf(batchId);
  all[batchId] = isPicked(batchId, runId) ? list.filter(p => p.runId !== runId) : [...list, { runId, at: new Date().toISOString() }];
  if (!all[batchId].length) delete all[batchId];
  storePicks();
  evRevoke();
}
// The list behind the drawer marks the picked conversations; chapter VII behind it lists them and builds its pack
// again, so what it would save is never the pack of the picks before.
function picksChanged() {
  if (st.view === "runs" || (st.view === "dossier" && st.dossier && st.dossier.ch === "evidence")) renderRunsOnly();
  else if (st.view === "dossier" && st.dossier && st.dossier.ch === "export") render();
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
      picksChanged();
    } }, label(isPicked(r.batchId, r.runId)));
}

// ---------- this tab's state ----------
// tier on screen; open: files open in the preview; gen: a number that moves on whenever the picks change, the files
// are loaded again, the output root changes or the research context changes or is lost; seen and confirmed: runId →
// { gen, sha } for a case file the person opened, and confirmed after reading. Either counts only for the current gen
// and the same SHA-256. rev moves on with gen and with every confirmation given or taken back; cancelled is why the
// last export stopped; outs: batchId → the output root the person named in this tab (never stored, never guessed);
// auth: the batch authorization of the current generation (evAuth).
function evState() {
  if (!st.ev) st.ev = { tier: "summary", open: new Set(), gen: 1, rev: 1, data: null, seen: new Map(), confirmed: new Map(), cancelled: null, outs: new Map(), auth: null };
  return st.ev;
}
// A new generation: confirmations and the authorization go, and the note of an earlier cancelled export, which was
// about the generation before (an export that stops because of this change says so after it).
function evRevoke() {
  const s = evState();
  s.gen++;
  s.rev++;
  s.seen.clear();
  s.confirmed.clear();
  s.cancelled = null;
  evAuthRevoke();
}
// Confirmations go, without a new generation: after a refused or failed check, so nothing confirmed before it counts.
function evUnconfirm() {
  const s = evState();
  s.rev++;
  s.seen.clear();
  s.confirmed.clear();
}
const holdsFor = (m, runId, sha) => { const x = evState()[m].get(runId); return !!x && x.gen === evState().gen && x.sha === sha; };

// ---------- the research context (B6-A) ----------
// state: offline (no local helper: file:// or the website), idle, loading, ok, failed (the helper's fixed error code,
// or http_<status>, timeout or helper_unreachable), invalid (an answer the bundled schema does not allow: rule codes
// only). req numbers the reads (an answer whose number is no longer the last counts for nothing); ctl is the read in
// flight, aborted when a newer read or a revoke takes over.
function rcState() {
  if (!st.rc) st.rc = { state: WB_TOKEN ? "idle" : "offline", value: null, text: null, sha256: null, readAt: null, error: null, problems: [], req: 0, ctl: null };
  return st.rc;
}
// A context is held once read and checked; a re-read in flight (an export or a download asking again) keeps it on
// screen until the answer comes, and a failed answer takes it away with everything made from it.
const rcLive = () => !!rcState().value && (rcState().state === "ok" || rcState().state === "loading");
// One request to the local helper, bounded: after ms the request is aborted and the wait ends, whether or not the
// browser stops it, so an answer that comes later is never read. Resolves { status, text }, or { fail }: timeout,
// aborted (a newer request or a revoke took over) or helper_unreachable.
async function helperAsk(path, init, ms, ctl) {
  let timer = null, late = false;
  const bound = new Promise(done => { timer = setTimeout(() => { late = true; try { ctl.abort(); } catch { /* already done */ } done({ fail: "timeout" }); }, ms); });
  const work = (async () => {
    try {
      const r = await fetch(path, { ...init, signal: ctl.signal });
      return { status: r.status, text: await r.text() };
    } catch { return { fail: late ? "timeout" : ctl.signal.aborted ? "aborted" : "helper_unreachable" }; }
  })();
  try { return await Promise.race([work, bound]); } finally { clearTimeout(timer); }
}
// How long the research context is awaited before the read is cancelled and counted as failed (timeout). A let only
// so the browser tests can shorten it.
let RC_MS = 30000;
// The context this page holds goes, with every download made from it and every case confirmation. A read in flight is
// aborted, and its answer, if it still comes, counts for nothing.
function rcRevoke(code) {
  const rc = rcState();
  if (rc.state === "offline") return;
  if (rc.ctl) { try { rc.ctl.abort(); } catch { /* already done */ } rc.ctl = null; }
  const had = rc.value || rc.state === "loading";
  rc.value = null; rc.text = null; rc.sha256 = null; rc.readAt = null;
  rc.state = "failed"; rc.error = code || "helper_unreachable"; rc.problems = [];
  rc.req++;
  if (had) { evRevoke(); evBuilt = null; rcRedraw(); }
}
function rcRedraw() {
  if (st.view === "dossier" && st.dossier && st.dossier.ch === "export") render();
}
// Reads the context afresh, waiting at most RC_MS. Resolves true when the page holds a valid context afterwards. A new
// SHA-256 or any failure, a timeout included, takes the context, the authorization, the packs and every case
// confirmation away and draws the plates again (the read button works again); the same context read again keeps them.
// A newer read aborts this one, and an answer that comes after the timeout is never read.
async function rcLoad() {
  const rc = rcState();
  if (rc.state === "offline") return false;
  if (rc.ctl) { try { rc.ctl.abort(); } catch { /* already done */ } }
  const req = ++rc.req, before = rc.sha256, ctl = new AbortController();
  rc.ctl = ctl;
  rc.state = "loading";
  let value = null, error = null, problems = [];
  const got = await helperAsk("/api/research-context", { method: "GET", cache: "no-store", headers: { "x-observatory-token": WB_TOKEN } }, RC_MS, ctl);
  if (rc.ctl === ctl) rc.ctl = null;
  if (got.fail) error = got.fail === "timeout" ? "timeout" : "helper_unreachable";
  else if (got.status < 200 || got.status > 299) {
    let code = null;
    try { code = JSON.parse(got.text).error; } catch { /* not JSON: the status speaks */ }
    error = EV.CONTEXT.errors.includes(code) ? code : "http_" + got.status;
  } else {
    try { value = JSON.parse(got.text); } catch { error = "invalid_json"; }
    if (!error) {
      const v = EV.validateContext(value);
      if (!v.ok) { problems = v.problems; error = "schema"; value = null; }
    }
  }
  // A newer read or a revoke took over: true only once a read has finished with a context, never while one is in flight.
  if (req !== rc.req) return rc.state === "ok" && !!rc.value;
  if (error) {
    rc.value = null; rc.text = null; rc.sha256 = null; rc.readAt = null; rc.error = error; rc.problems = problems;
    rc.state = error === "schema" || error === "invalid_json" ? "invalid" : "failed";
    evRevoke();
    evBuilt = null;
    rcRedraw();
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

// ---------- the snapshot a pack is made from (B6-R05) ----------
// The batch object and every record of the batch, as the page read them (keys in the order read), cloned and frozen:
// what the local Core is asked to authorize, and the only thing a pack's figures and case texts come from. Refused,
// with why, whenever the page cannot say which files are the batch's own: data not read from a folder (the sample, the
// website), files of the batch read from more than one folder, no batch file or more than one, a record or batch file
// repeated or differing, or a file in the batch's records/, batches/ or top level that could not be read.
const deepFreeze = v => {
  if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) deepFreeze(x); }
  return v;
};
const byRunId = (a, b) => (a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0);
function evSnapshot(batchId) {
  const d = st.dataset, f = st.files, no = why => ({ ok: false, why });
  if (!d || !f || !f.batchRoots || !f.records || !st.intake) return no("no-folder");
  const roots = f.batchRoots.get(batchId);
  if (!roots || roots.size !== 1) return no(roots && roots.size ? "folders" : "no-batch");
  const [home] = roots;
  const copies = f.batchCopies.get(batchId) || [];
  const batch = d.batches.find(b => b.batchId === batchId);
  if (copies.length > 1) return no("copies");
  if (!batch || !copies.length) return no("no-batch");
  const runs = d.runs.filter(r => r.batchId === batchId);
  if (!runs.length) return no("no-records");
  if (runs.some(r => { const x = f.records.get(r.runId); return !x || x.root !== home; })) return no("folders");
  const ids = new Set(runs.map(r => r.runId));
  const own = x => typeof x.path === "string" && x.path.startsWith(home) && /^(?:records\/[^/]+\.json|batches\/[^/]+\.json|[^/]+\.json)$/u.test(x.path.slice(home.length));
  if (st.intake.files.some(x => ((x.cls === "duplicate" || x.cls === "conflict") && (ids.has(x.detail) || x.detail === batchId)) || (own(x) && (x.cls === "invalid" || x.cls === "duplicate" || x.cls === "conflict"))))
    return no("copies");
  if (d.warnings.some(w => ["duplicate_run_differs", "batch_conflict", "restarted_twice"].includes(w.code) && w.about && ((w.about.batchIds || []).includes(batchId) || (w.about.runIds || []).some(x => ids.has(x)))))
    return no("copies");
  let snap;
  try { snap = deepFreeze(structuredClone({ batch, records: runs.slice().sort(byRunId) })); } catch { return no("read"); }
  return { ok: true, batch: snap.batch, records: snap.records, sha: EV.snapshotSha(snap) };
}
// The facts of a pack, derived from the snapshot alone: a dataset built from its batch and records only, with no
// folders, reports, reviews, gates, other batches, workbench receipts or how the dossier was opened, and that
// dataset's own catalogue entry. The page's own state is put back afterwards, whatever happens.
function evFactsOf(e, snap, at) {
  const keep = { dataset: st.dataset, files: st.files, intake: st.intake, dossierFrom: st.dossierFrom, wb: st.wb, inst: st.inst }, cat = CAT;
  try {
    st.dataset = M.buildDataset({ records: snap.records.slice(), batches: [snap.batch] });
    st.files = null; st.intake = null; st.dossierFrom = null; st.wb = null; st.inst = null;
    CAT = null;
    const own = catEntry(e.id);
    if (!own || own.batchId !== snap.batch.batchId) throw new Error("no entry");
    return evFacts(own, at, snap);
  } finally {
    Object.assign(st, keep);
    CAT = cat;
  }
}

// Everything a pack of this batch may hold, read for the whole batch under the dossier's judge configuration (the
// dossier's own filters and list search do not narrow it), inside evFactsOf's snapshot-only dataset. Subjects are named
// by their registered id and pinned version, never by the label a config gave them.
function evFacts(e, exportedAt, snap) {
  const d = st.dataset, id = e.batchId;
  const runs = d.runs.filter(r => r.batchId === id);
  const inBatch = DOS.batchJudgeVersions(runs), counted = st.f.version || inBatch[0] || null;
  const vs = runs.map(r => M.runView(r, counted, d.latestCard, d.supersededBy));
  const C = DOS.premiumConclusion(vs, M), a = C.all, evals = vs.filter(isEval);
  const cal = e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
  const groups = [...M.groupBy(evals, v => subjectKey(v.record))].map(([, g]) => ({ subject: subjectOf(g[0].record), g: M.summarize(g) }))
    .sort((x, y) => (y.g.passRate ?? -1) - (x.g.passRate ?? -1) || y.g.scored - x.g.scored || bySubject(x, y));
  const read = !runs.length ? "no-records" : cal ? "calibration" : e.purpose.cls === "unknown" ? "purpose-unknown" : C.undecidable ? "undecidable" : "subjects";
  const reasonCount = xs => countBy(xs.filter(v => v.state === "scored" && v.verdict !== "good").flatMap(v => v.reasons));
  const W = dossierWarnings(e), byCode = xs => countBy(xs.map(w => w.code)).map(([code, n]) => ({ code, n }));
  const ja = M.judgeAgreement(vs), sum = M.disagreementSummary(vs.filter(v => !M.NOT_EVALUATION.includes(v.state) && v.state !== "other_version"));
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
      subject: subjectOf(r), transcript: kept.lines.map(m => ({ role: m.role, text: m.text })) };
  });
  const L = dossierLimits(e, true);
  const num = x => (Number.isSafeInteger(x) && x >= 0 ? x : null);
  return {
    exportedAt, source: { batch: snap.batch, records: snap.records },
    dossier: { status: e.status.value || null, stopped: !!e.status.stopped, eligibility: e.eligibility },
    judges: { counted, inBatch },
    denominator: { records: a.total, scored: a.scored, good: a.good, flawed: a.flawed, fail: a.fail, needsReview: a.needsReview, scoringIncomplete: a.scoringIncomplete,
      error: a.error, studentInvalid: a.studentInvalid, otherVersion: a.otherVersion, superseded: a.superseded, calibration: a.calibration, planned: e.scale.planned ?? null },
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
      coverage: { records: a.total, planned: e.scale.planned ?? null, scored: a.scored, unscorable: a.error + a.studentInvalid, superseded: a.superseded },
      notRun: pairs.length ? [] : ["judge-agreement"],
    },
    cases, casesMissing: picks.length - cases.length,
  };
}

// ---------- the batch authorization (B6-R05) ----------
// The local helper's POST /api/evidence-authorization, where the local Core checks, read-only, that the snapshot is a
// whole batch of its ledger under that output root, with its bindings, ownership, published files and pinned materials,
// and answers authorized (with the highest tier) or denied (with a code). Asked for each generation of a pack (an entry,
// a tier, an output root, the picks and data of the moment, a research context, a snapshot), and again before each
// download; never cached, carried to another generation or put into a pack.
// How long an answer is awaited before the request is aborted and counted as failed (a let only so the browser tests
// can shorten it).
let EV_AUTH_MS = 30000;
// What the page holds: key (the generation an answer is for), state (none, checking, authorized, denied, failed), code
// (a denial's or a failure's fixed code), value (an authorized answer as validated, with its fingerprint), want (the
// generation being checked), req (each request takes the next number; an answer whose number is no longer the last is
// void), ctl (the request in flight, aborted when the authorization is revoked), voids (checks voided in a row by a
// change, so a page that keeps changing is not asked about forever).
function evAuth() {
  const s = evState();
  if (!s.auth) s.auth = { key: null, state: "none", code: null, value: null, want: null, req: 0, ctl: null, voids: 0 };
  return s.auth;
}
// The authorization goes: an answer in flight is void and aborted, and what was granted is gone.
function evAuthRevoke() {
  const a = evAuth();
  a.req++;
  if (a.ctl) { try { a.ctl.abort(); } catch { /* already done */ } }
  a.ctl = null;
  a.key = null; a.want = null; a.state = "none"; a.code = null; a.value = null;
  evBuilt = null;
}
// A generation: what the pack would be made of and for. Anything in it changing makes the authorization not this one's.
const evGenKey = (e, tier, out, snap) => JSON.stringify([e.id, tier, out, evState().gen, rcState().sha256, snap.sha]);
// One request, waiting at most EV_AUTH_MS. Resolves { ok: true, value } with the parsed 200 answer, or { ok: false,
// code }: the helper's fixed error (evidence_request, evidence_missing), http_<status>, timeout, helper_unreachable
// or invalid_json. The raw answer is never shown.
async function evAsk(body, ctl) {
  const got = await helperAsk(EV.AUTH.path, { method: "POST", cache: "no-store",
    headers: { "x-observatory-token": WB_TOKEN, "content-type": "application/json" }, body: JSON.stringify(body) }, EV_AUTH_MS, ctl);
  if (got.fail) return { ok: false, code: got.fail === "helper_unreachable" ? "helper_unreachable" : "timeout" };
  if (got.status !== 200) {
    let code = null;
    try { const v = JSON.parse(got.text); if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1) code = v.error; } catch { /* the status speaks */ }
    return { ok: false, code: EV.AUTH.errors.includes(code) ? code : "http_" + got.status };
  }
  try { return { ok: true, value: JSON.parse(got.text) }; } catch { return { ok: false, code: "invalid_json" }; }
}
// The whole check for one generation, as the contract orders it: the research context read again, the snapshot taken
// again (the generation must be the one asked for), the registry matched (no request on a mismatch), the request, and
// after the await everything checked again: the request still the newest, the data, snapshot, output root, picks,
// context and tier those it was asked for. Resolves { kind: "authorized", value } | { kind: "denied", code } |
// { kind: "failed", code } | { kind: "void" } (superseded, revoked or changed: the answer counts for nothing).
async function evAuthorize(e, tier, out, key, req) {
  const a = evAuth(), data = st.dataset;
  const same = () => req === a.req && st.dataset === data;
  const ok = await rcLoad();
  if (!same()) return { kind: "void" };
  if (!ok) return { kind: "failed", code: "context" };
  const snap = evSnapshot(e.batchId);
  if (!snap.ok || evGenKey(e, tier, out, snap) !== key) return { kind: "void" };
  const m = EV.matchRegistry({ batch: snap.batch, records: snap.records }, rcState().value);
  if (!m.ok) return { kind: "failed", code: "registry" };
  const body = EV.authRequest(out, snap);
  if (!body) return { kind: "failed", code: "request" };
  const ctl = new AbortController();
  a.ctl = ctl;
  let got;
  try { got = await evAsk(body, ctl); } finally { if (a.ctl === ctl) a.ctl = null; }
  if (!same()) return { kind: "void" };
  const now = evSnapshot(e.batchId);
  if (!now.ok || now.sha !== body.sourceSha256 || evGenKey(e, tier, out, now) !== key || !rcLive()) return { kind: "void" };
  if (!got.ok) return { kind: "failed", code: got.code };
  const v = EV.validateAuthorization(got.value, body, m.reg);
  if (!v.ok) return { kind: "failed", code: "invalid" };
  if (v.status === "denied") return { kind: "denied", code: v.code };
  return { kind: "authorized", value: { status: "authorized", maxTier: v.maxTier, sourceSha256: body.sourceSha256, profile: m.reg.profile, visibility: m.reg.visibility } };
}
// Starts the check of a generation the plate is about to show (before generation). Its answer is kept for that
// generation only; a void one draws the plate again, which asks for the generation of the moment, up to three times in
// a row before it stops and says the page keeps changing.
function evCheck(e, tier, out, key) {
  const a = evAuth();
  if (a.ctl) { try { a.ctl.abort(); } catch { /* already done */ } }
  const req = ++a.req;
  a.want = key; a.key = null; a.state = "checking"; a.code = null; a.value = null;
  evAuthorize(e, tier, out, key, req).then(r => {
    if (req !== a.req) return;
    a.want = null;
    if (r.kind === "void") {
      a.voids++;
      if (a.voids >= 3) { a.key = key; a.state = "failed"; a.code = "changing"; }
    } else {
      a.voids = 0;
      a.key = key; a.state = r.kind; a.code = r.code || null; a.value = r.kind === "authorized" ? r.value : null;
      if (r.kind !== "authorized") evUnconfirm();
    }
    rcRedraw();
  }, () => { if (req === a.req) { a.want = null; a.key = key; a.state = "failed"; a.code = "helper_unreachable"; evUnconfirm(); rcRedraw(); } });
}
// The person asks again after a refusal or a failure: the next drawing starts a fresh check, and the note of a cancelled export goes.
function evRecheck() {
  evAuthRevoke();
  evAuth().voids = 0;
  evState().cancelled = null;
  render();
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
// The pack for this entry and tier, built at the given export time from the snapshot, under the authorization the page
// holds for it (evidence.js refuses to build anything otherwise). Called only once that authorization is held. For a
// case pack the SHA-256 the person confirmed for each picked case, in pick order, counts only for the current gen and
// file.
function evBuild(e, tier, at, snap, auth) {
  const F = evFactsOf(e, snap, at);
  const ctx = rcLive() ? { value: rcState().value, sha256: rcState().sha256 } : null;
  const first = EV.pack(F, tier, ctx, [], auth);
  if (tier !== "case" || !first.preview) return { F, b: first };
  // The case files do not hold the export time, so their bytes are the same in both builds.
  const shaOf = i => { const f = first.files.find(x => x.caseIndex === i); return f ? f.sha256 : null; };
  const reviewed = F.cases.map((c, i) => (holdsFor("confirmed", c.runId, shaOf(i)) ? shaOf(i) : null));
  return { F, b: EV.pack(F, tier, ctx, reviewed, auth), shaOf };
}
// What the plate can show for this entry and tier, in the contract's order: a research context held, a snapshot the
// page can name, an output root, a registry match, then the authorization of this generation (asked for here when the
// page holds none for it). Only with that authorization is anything built.
function evPlan(e, tier, out) {
  const s = evState(), a = evAuth(), rc = rcState(), nPicks = picksOf(e.batchId).length;
  // No local helper (file://, the website): neither the context nor the batch can be checked.
  if (rc.state === "offline") return { b: EV.notBuilt(tier, nPicks, "source", { source: "no-helper" }) };
  if (!rcLive()) return { b: EV.notBuilt(tier, nPicks, "registry", { failures: ["context"] }) };
  const snap = evSnapshot(e.batchId);
  if (!snap.ok) return { b: EV.notBuilt(tier, nPicks, "source", { source: snap.why }) };
  if (!EV.outOk(out)) return { b: EV.notBuilt(tier, nPicks, "source", { source: out ? "out-bad" : "out" }) };
  const m = EV.matchRegistry({ batch: snap.batch, records: snap.records }, rc.value);
  if (!m.ok) return { b: EV.notBuilt(tier, nPicks, "registry", { failures: m.failures }) };
  const match = { protocol: m.reg.protocol, profile: m.reg.profile, visibility: m.reg.visibility };
  const key = evGenKey(e, tier, out, snap);
  if (a.key === key && a.state === "authorized") {
    // A redraw of the same generation keeps the export time, so the preview (and its SHA-256) stays the bytes to save.
    const prev = evBuilt, same = !!prev && prev.key === key && prev.data === st.dataset;
    const at = same ? prev.at : new Date().toISOString();
    const built = evBuild(e, tier, at, snap, a.value);
    evBuilt = { id: e.id, batchId: e.batchId, tier, at, data: st.dataset, gen: s.gen, rev: s.rev, rc: rc.sha256, out, key, sha: snap.sha, b: built.b };
    return built;
  }
  const stuck = a.key !== key && a.voids >= 3;
  if (a.key !== key && a.want !== key && rc.state === "ok" && !stuck) evCheck(e, tier, out, key);
  const state = a.key === key ? a.state : stuck ? "failed" : "checking";
  return { b: EV.notBuilt(tier, nPicks, "authorization", { match, grant: state, code: a.key === key ? a.code : stuck ? "changing" : null }) };
}
function evidencePlate(e) {
  const sec = plate("share", t("evTitle"), t("evAbout"));
  evBuilt = null;
  if (!e.has.records) { sec.append(el("p", { class: "empty-note", text: t("evNothing") })); return sec; }
  const s = evState(), tier = EV.TIERS.includes(s.tier) ? s.tier : "summary";
  // Files loaded again: a different dataset, so every confirmation and authorization made for the one before is gone.
  if (s.data !== st.dataset) { if (s.data) evRevoke(); s.data = st.dataset; }
  rcEnsure();
  sec.append(el("div", { class: "tabs ev-tiers", role: "group", "aria-label": t("evTierLabel") }, EV.TIERS.map(k => el("button", { type: "button", class: "tab", "data-tier": k,
    "aria-pressed": k === tier ? "true" : "false", onclick: () => { s.tier = k; evRedraw('.ev-tiers [data-tier="' + k + '"]'); } },
  // What one gets, as thick as it is: a single sheet, a few, a tied bundle.
  el("span", { class: "ev-pile", "aria-hidden": "true" }, Array.from({ length: { summary: 1, analysis: 4, case: 9 }[k] }, (_, i) => el("i", { style: `--i:${i}` }))), t("evTier_" + k)))));
  sec.append(el("p", { class: "ev-what", text: t("evTierWhat_" + tier) }));
  const out = s.outs.get(e.batchId) || "";
  sec.append(outBlock(e, out));
  const { F, b, shaOf } = evPlan(e, tier, out);
  // Where the materials stand is what stops the export: then it is said once, under the button it stops. Otherwise it
  // stands above what the pack holds, and the button's line names what else is missing.
  const stop = ["source", "registry", "authorization"].includes(b.blockers[0]), stands = sourceLine(b);
  if (stop) stands.id = "ev-why"; else sec.append(stands);
  if (tier === "case") sec.append(casesBlock(e, F, b, shaOf));
  if (!stop) sec.append(b.preview ? previewBlock(b, F) : blockedBlock(b));
  const why = b.blockers.map(x => t("evBlock_" + x)).join(st.lang === "zh" ? "" : " ");
  sec.append(el("div", { class: "ev-acts" },
    el("button", { type: "button", class: "btn-quiet", id: "ev-export", disabled: !b.ready || evSaving, "aria-describedby": b.ready ? null : "ev-why", onclick: () => evSave() }, t("evExport_" + tier) + " ↓"),
    b.ready ? null : stop ? stands : el("p", { class: "ev-why", id: "ev-why", text: why })));
  if (s.cancelled) sec.append(el("p", { class: "small ev-cancelled", role: "status", text: t("evCancelled", { why: t("evWhy_" + s.cancelled) }) }));
  sec.append(gloss("evidence", t("evGloss"), [t("evRuleRegistry"), t("evRuleAuth"), t("evRuleOut"), t("evRuleSame"), tier === "case" ? t("evRuleCases") : null].filter(Boolean)));
  return sec;
}
// The output root the authorization is asked for, relative to the checkout: typed by the person, or one of the
// folders the workbench planned this batch in, picked by the person. Nothing is guessed from the opened folder. Kept in
// this tab only; a change starts a new generation (authorization and confirmations gone).
function outBlock(e, out) {
  const s = evState(), ok = EV.outOk(out);
  const set = v => {
    const val = String(v || "").trim().replace(/\\/gu, "/");
    if (val === (s.outs.get(e.batchId) || "")) return;
    if (val) s.outs.set(e.batchId, val); else s.outs.delete(e.batchId);
    evRevoke();
    evRedraw("#ev-out");
  };
  const w = st.wb, planned = w && Array.isArray(w.plans)
    ? [...new Set(w.plans.filter(p => p && p.plan && p.plan.batchId === e.batchId).map(p => wbOutOf(p.plan)))].filter(o => EV.outOk(o) && o !== out) : [];
  return el("div", { class: "ev-out" },
    el("label", { for: "ev-out", class: "small ev-out-label", text: t("evOutLabel") }),
    el("input", { id: "ev-out", type: "text", class: "mono", value: out, spellcheck: "false", autocomplete: "off", placeholder: "runs/…",
      "aria-describedby": "ev-out-hint", "aria-invalid": out && !ok ? "true" : null, onchange: ev => set(ev.target.value) }),
    el("span", { id: "ev-out-hint", class: "small " + (out && !ok ? "ev-out-bad" : "muted"), text: out && !ok ? t("evOutBad") : t("evOutHint") }),
    planned.length ? el("span", { class: "small ev-out-planned" }, t("evOutPlanned") + " ",
      ...planned.flatMap((o, i) => [i ? ", " : "", el("button", { type: "button", class: "link-btn mono", onclick: () => set(o) }, o)])) : null);
}
// Where the pack stands: the snapshot the page cannot name, the materials against the registry, then the local Core's
// authorization of this generation, in fixed words with fixed codes. A registry match alone is never called an
// authorization.
function sourceLine(b) {
  const rc = rcState(), a = evAuth();
  if (b.blockers[0] === "source") return el("div", { class: "ev-source ev-no" }, el("p", null, el("strong", { text: t("evSrcNo") }), " ", el("span", { text: t("evSnap_" + b.source) })));
  if (!b.match) {
    const reasons = b.failures.map(code => t("evSrc_" + code));
    return el("div", { class: "ev-source ev-no" }, el("p", null, el("strong", { text: t("evRegNo") }), " ", el("span", { text: rc.state === "offline" ? t("evRegOffline") : "" })),
      el("ul", { class: "small ev-reasons" }, reasons.map(x => el("li", { text: x }))),
      rc.state !== "offline" && !rcLive() ? el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => { const n = document.getElementById("dos-context"); if (n) n.scrollIntoView({ block: "start" }); } }, t("evRegGo") + " ↓")) : null);
  }
  const reg = el("p", { class: "ev-reg ev-ok" }, el("strong", { text: t("evRegOk") }), " · ", el("span", { text: t("evRegWhat", { v: EV.CONTEXT.version, p: b.match.profile, s: t("rcVis_" + b.match.visibility) }) }));
  const state = b.blockers[0] !== "authorization" ? "authorized" : b.grant;
  const word = state === "authorized" ? t("evAuth_authorized", { m: t("evTier_" + a.value.maxTier) })
    : state === "checking" ? t("evAuth_checking")
      : state === "denied" ? t("evAuth_denied", { c: t("evDeny_" + b.code) })
        : state === "failed" ? t("evAuth_failed", { c: evAuthErr(b.code) })
          : state === "tier" ? t("evAuth_tier", { m: t("evTier_" + a.value.maxTier) }) : t("evAuth_other");
  const ok = state === "authorized";
  return el("div", { class: "ev-source " + (ok ? "ev-ok" : "ev-no") }, reg,
    el("p", { class: "ev-auth ev-auth-" + state, role: state === "checking" ? "status" : null, "data-state": state, "data-code": b.code || null }, el("strong", { text: word }),
      state === "denied" || state === "failed" || state === "fingerprint" || state === "registry" || state === "snapshot" || state === "none"
        ? [" ", el("button", { type: "button", class: "link-btn ev-recheck", onclick: () => evRecheck() }, t("evAuthAgain"))] : null));
}
const evAuthErr = code => (/^http_\d+$/u.test(code || "") ? t("evAuthErr_http", { s: code.slice(5) }) : t("evAuthErr_" + (code || "helper_unreachable")));
// Why a pack built before an await may no longer be saved, or null. Anything the person or the page changed in the
// meantime counts: the files, the dossier, chapter or tier on screen, the research context, the picks or the output
// root (gen), the snapshot, the authorization held for this generation, a confirmation given or taken back (rev);
// last, the pack is built again from what the page holds now, at the same export time, and must be the same bytes.
function evStale(x) {
  const s = evState(), e = catEntry(x.id), a = evAuth();
  if (st.dataset !== x.data || s.data !== x.data) return "data";
  if (!e || s.tier !== x.tier || st.view !== "dossier" || !st.dossier || st.dossier.id !== x.id || st.dossier.ch !== "export") return "view";
  if (!rcLive() || rcState().sha256 !== x.rc) return "context";
  if (s.gen !== x.gen) return "gen";
  const snap = evSnapshot(x.batchId);
  if ((s.outs.get(x.batchId) || "") !== x.out || !snap.ok || snap.sha !== x.sha || evGenKey(e, x.tier, x.out, snap) !== x.key) return "source";
  if (a.key !== x.key || a.state !== "authorized" || !a.value || a.value.sourceSha256 !== x.sha) return "authorization";
  if (s.rev !== x.rev) return "confirm";
  const now = evBuild(e, x.tier, x.at, snap, a.value).b;
  if (!now.ready || now.sha256 !== x.b.sha256) return "content";
  return null;
}
let evSaving = false;
// Stops an export: nothing is saved, the authorization of the generation goes with every confirmation, and the plate
// says why. A refusal or a failure is kept for the generation, so the plate shows it instead of asking again.
function evStop(why, x, r) {
  const s = evState(), a = evAuth();
  evAuthRevoke();
  evUnconfirm();
  if (r && (r.kind === "denied" || r.kind === "failed")) { a.key = x.key; a.state = r.kind; a.code = r.code || null; }
  s.cancelled = why;
  announce(t("evCancelled", { why: t("evWhy_" + why) }));
  render();
}
async function evSave() {
  const x = evBuilt, s = evState(), a = evAuth(), e = x ? catEntry(x.id) : null;
  if (!x || !x.b.ready || evSaving || !e) return;
  evSaving = true;
  s.cancelled = null;
  const btn = document.getElementById("ev-export");
  if (btn) btn.disabled = true;
  try {
    // Right before saving, as before building (B6-R05): the context read again, the snapshot taken again and the local
    // Core asked again, for this generation only. A refusal, a failure, an answer that is not this request's, or any
    // change while it was awaited: nothing is saved (R06, extended to the authorization).
    const req = ++a.req;
    const r = await evAuthorize(e, x.tier, x.out, x.key, req);
    if (r.kind === "denied" || r.kind === "failed") { evStop(r.kind, x, r); return; }
    if (r.kind !== "authorized") { evStop(evStale(x) || "changed", x); return; }
    a.value = r.value;
    // While it was asked the page may have changed under the pack: checked again here, after the await and right
    // before saving; any change cancels this export.
    const why = evStale(x);
    if (why) { evStop(why, x); return; }
    saveZip(x.b.zip, x.b.name);
    announce(t("evSaved", { f: x.b.name }));
  } finally {
    evSaving = false;
    const n = document.getElementById("ev-export");
    if (n && evBuilt && evBuilt.b.ready) n.disabled = false;
  }
}
// The picked conversations of this batch, each with its review state, and the way to pick more. Before the
// authorization of this generation is held nothing is read from the snapshot, so only how many are picked is shown.
function casesBlock(e, F, b, shaOf) {
  if (!F) {
    const n = picksOf(e.batchId).length;
    return el("div", { class: "block ev-cases-block" }, el("h3", { text: t("evPicked", { n }) }),
      el("p", { class: "small muted", text: t(n ? "evPickedWait" : "evPickedNone") }),
      el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => goChapter("evidence") }, t("evPickGo"))));
  }
  const box = el("div", { class: "block ev-cases-block" }, el("h3", { text: t("evPicked", { n: F.cases.length }) }));
  if (!F.cases.length) box.append(el("p", { class: "small muted", text: t("evPickedNone") }));
  else box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned ev-cases" },
    el("thead", null, el("tr", null, ["evColCase", "evColState", "evColReview"].map(k => el("th", { scope: "col", text: t(k) })), el("th", { scope: "col" }, el("span", { class: "sr-only", text: t("evColAct") })))),
    el("tbody", null, F.cases.map((c, i) => {
      const ok = b.preview && shaOf && holdsFor("confirmed", c.runId, shaOf(i));
      return el("tr", { "data-run": c.runId },
        el("th", { scope: "row" }, el("button", { type: "button", class: "link-btn ev-case-name", onclick: () => openRun(c.runId) },
          ...[String(i + 1).padStart(2, "0"), c.subject.id, c.case.id, c.language + (c.repeat ? " #" + c.repeat : "")].flatMap((x, k) => k ? [" · ", el("span", { text: x })] : [el("span", { text: x })]))),
        el("td", { class: "small", text: c.verdict ? t(c.verdict) : t(c.state === "error" || c.state === "student_invalid" ? "unscorable" : c.state) }),
        el("td", { class: "small " + (ok ? "" : "muted"), "data-reviewed": ok ? "true" : "false", text: t(ok ? "evReviewed" : "evNotReviewed") }),
        el("td", null, el("button", { type: "button", class: "btn-quiet ev-unpick", onclick: () => { togglePick(e.batchId, c.runId); evRedraw(".ev-cases-block h3"); } }, t("evUnpick"))));
    })))));
  if (F.casesMissing) box.append(el("p", { class: "small muted", text: t("evPickedGone", { n: F.casesMissing }) }));
  box.append(el("p", { class: "small" }, el("button", { type: "button", class: "link-btn", onclick: () => goChapter("evidence") }, t("evPickGo"))));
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
  sec.append(gloss("context", t("rcGloss"), [t("rcRuleOnly"), t("rcRuleNoFallback"), t("rcRuleApart")]));
  return sec;
}
const rcErrWord = code => (/^http_\d+$/u.test(code || "") ? t("rcErr_http", { s: code.slice(5) }) : t("rcErr_" + (code || "helper_unreachable")));
