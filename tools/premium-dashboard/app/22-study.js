// Observatory, part 22 of 24: Study records, student calibration links and pre-run checks (OBS-002 B8-B on Codex's
// B8-A contract, B8-A.zh-CN.md; Phase A design §10, P-5, P-6 and P-8), inside the existing dossier and new evaluation:
// chapter I's study record (the person's own file, imported here and checked by Core), chapter II's spec check,
// chapter V's student calibration link and Plate IV's pre-run checks.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// Every relation shown here is Core's answer from POST /api/research-record through the local helper, read strictly
// by study.js: the spec, the ledger batch and the calibration link of each batch, each its own word. The page reads
// the record only to show what it says and to hold Core's answer to it. It never infers a record, a calibration
// dependency, a scoring protocol or an eligibility from batch ids, folders, times, a calibration series, prior
// batches or fingerprints, and never adds, averages or sets side by side denominators or scores across batches.
//
// Core's answer is about the batches in the ledger at the root the page names (out), never about the dossier the page
// loaded (R01, GPT's final B8 review). Chapter I shows the answer as the ledger's. Chapters II and V and the reliability
// row give it to this dossier only when the page proves the two are one batch (syAttr); otherwise they say the
// dossier's attribution is not verified. A batch id, a folder of the same name or a spec that matches is never proof.
"use strict";
/* global $, AbortController, catEntry, colon, DOS, el, fmtInt, gloss, helperAsk, M, openDossier, plate, render, st, T, t,
  techDetails, TextDecoder, WB_TOKEN, wbRunProof, wbSha, whenShort */
/* exported calibPlate, calibRow, preBlock, preOfAnswer, rrRevoke, rrWatch, specPlate, studyPlate */

const SY = globalThis.ObservatoryStudy;
// How long Core's answer is awaited before the request is cancelled (timeout), and how long an answer is held before
// the record is checked again. Lets only so the browser tests can shorten them.
let RR_MS = 30000;
let RR_TTL = 10 * 60 * 1000;
const RR_OUT = "runs/premium";
// A ledger root as the person types it: a relative path in the checkout, with "/" between its parts (as app/19).
const rrOutOk = p => /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/u.test(p) && !p.split("/").some(x => x === "." || x === "..");

// ---------- the record and Core's answer to it ----------
// One record at a time for the whole page: its text as read (never rewritten), where it came from, the ledger root
// Core checks it against, and Core's answer once it holds (held: the text, root, page fingerprint, the page's reading
// of the record, the answer, when, and what the workbench was doing when it was asked).
//   state  offline (no local helper: the record can be read, never checked) | idle | loading | ok | failed | invalid
//   why    what the last check was asked for: press, text, out, moved (a plan or a run changed), expired
function rrState() {
  if (!st.rr) {
    st.rr = { text: "", name: null, from: null, out: RR_OUT, pageSha: null, state: WB_TOKEN ? "idle" : "offline", held: null, error: null, problems: [],
      why: null, req: 0, ctl: null, timer: null, fileError: null, paste: "", pasteOpen: false };
  }
  return st.rr;
}
// What the workbench was doing: the plan the helper holds, how many plans this page made, and the run the helper
// reports (its own polling and its heartbeat). Any change takes the answer away and asks again (B8-A: a new plan or a
// new execution).
function rrBasis() {
  const w = st.wb;
  if (!w) return "[]";
  const run = r => (r ? [r.state || null, r.invocationId || null, r.planId || null, r.exitCode ?? null, r.pid ?? null] : null);
  return JSON.stringify([w.issued || null, w.plans ? w.plans.length : 0, run(w.run), run(w.helper && w.helper.hello && w.helper.hello.run)]);
}
// The answer the page holds now, or null: the text and the root it was asked for are still the ones on the page.
function rrHeld() {
  const rr = rrState(), h = rr.held;
  return rr.state === "ok" && h && h.text === rr.text && h.out === rr.out.trim() ? h : null;
}
// The held answer goes, and a check in flight is cancelled (its answer, if it still comes, counts for nothing).
function rrDrop(rr) {
  if (rr.ctl) { try { rr.ctl.abort(); } catch { /* already done */ } rr.ctl = null; }
  clearTimeout(rr.timer); rr.timer = null;
  rr.held = null;
  rr.req++;
}
// A helper that cannot be reached takes the answer with it (the heartbeat, app/11), as it takes the research context.
function rrRevoke(code) {
  const rr = rrState();
  if (rr.state === "offline") return;
  const had = rr.held || rr.state === "loading";
  rrDrop(rr);
  if (!had) return;
  rr.state = "failed"; rr.error = code || "helper_unreachable"; rr.problems = [];
  rrRedraw();
}
// Redraws the dossier where the record shows (chapter I, II or V), keeping the focus where it was.
function rrRedraw() {
  if (st.view !== "dossier" || !st.dossier) return;
  const a = document.activeElement, id = a && a.id ? a.id : null;
  render();
  const back = id ? $(id) : null;
  if (back && document.activeElement !== back) back.focus({ preventScroll: true });
}
const rrBytes = text => new TextEncoder().encode(text).length;
// Asks Core about the record on the page, as it is now, against the ledger root on the page. Anything held goes
// first. Resolves true when Core's answer holds to the record the page sent; a newer check, a change or a revoke
// meanwhile makes it count for nothing.
async function rrCheck(why) {
  const rr = rrState();
  if (rr.state === "offline" || !rr.text) return false;
  rrDrop(rr);
  const req = rr.req, text = rr.text, out = rr.out.trim(), ctl = new AbortController();
  rr.state = "loading"; rr.error = null; rr.problems = []; rr.why = why || "press";
  rrRedraw();
  const fail = (error, problems) => {
    if (req !== rr.req) return false;
    if (rr.ctl === ctl) rr.ctl = null;
    rr.state = error === "contract" || error === "invalid_json" ? "invalid" : "failed"; rr.error = error; rr.problems = problems || [];
    rrRedraw();
    return false;
  };
  // Never sent: a text over the contract's limit, a root that is not a path in the checkout.
  if (rrBytes(text) > SY.RECORD.maxBytes) return fail("too_large");
  if (!rrOutOk(out)) return fail("out_bad");
  const basis = rrBasis(), sha = await wbSha(text);
  if (req !== rr.req) return false;
  rr.pageSha = sha;
  if (!sha) return fail("no_digest");
  rr.ctl = ctl;
  const got = await helperAsk("/api/research-record", { method: "POST", cache: "no-store", headers: { "x-observatory-token": WB_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ source: text, out }) }, RR_MS, ctl);
  if (req !== rr.req) return false;
  if (rr.ctl === ctl) rr.ctl = null;
  if (got.fail) return fail(got.fail === "timeout" ? "timeout" : "helper_unreachable");
  if (got.status < 200 || got.status > 299) {
    let code = null;
    try { code = JSON.parse(got.text).error; } catch { /* not JSON: the status speaks */ }
    return fail(SY.ERRORS.includes(code) ? code : "http_" + got.status);
  }
  let ans;
  try { ans = JSON.parse(got.text); } catch { return fail("invalid_json"); }
  const record = SY.readRecord(text), c = SY.checkAnswer(ans, record, sha);
  if (!c.ok) return fail("contract", c.problems);
  // A plan or a run that changed while Core read the ledger: this answer is already old.
  if (rrBasis() !== basis) { setTimeout(() => rrCheck("moved"), 0); return false; }
  rr.held = { text, out, sha, record, answer: ans, readAt: new Date().toISOString(), at: Date.now(), basis };
  rr.state = "ok";
  rr.timer = setTimeout(() => { if (rr.held && rr.req === req) rrCheck("expired"); }, RR_TTL);
  rrRedraw();
  return true;
}
// Called by the helper's heartbeat (app/11) and whenever the dossier is drawn: a held answer whose plan or run moved,
// or that is older than RR_TTL, is taken away and the record is checked again.
function rrWatch() {
  const rr = rrState(), h = rr.held;
  if (!h || rr.state !== "ok") return;
  if (rrBasis() !== h.basis) rrCheck("moved");
  else if (Date.now() - h.at >= RR_TTL) rrCheck("expired");
}
// A new text (a file, or pasted): the old answer goes, and the new text is checked at once where a helper is there.
function rrSetText(text, from, name) {
  const rr = rrState();
  rr.text = text; rr.from = from; rr.name = name || null; rr.fileError = null; rr.pageSha = null;
  if (rr.state !== "offline") { rrCheck("text"); return; }
  rrDrop(rr);
  rrRedraw();
  if (text) wbSha(text).then(s => { if (rr.text === text) { rr.pageSha = s; rrRedraw(); } });
}
function rrSetOut(value) {
  const rr = rrState(), out = String(value || "").trim();
  if (out === rr.out.trim()) return;
  rr.out = out;
  if (rr.state !== "offline" && rr.text) rrCheck("out");
  else { rrDrop(rr); rrRedraw(); }
}
function rrClear() {
  const rr = rrState();
  rrDrop(rr);
  rr.text = ""; rr.name = null; rr.from = null; rr.pageSha = null; rr.fileError = null; rr.error = null; rr.problems = []; rr.why = null;
  rr.state = rr.state === "offline" ? "offline" : "idle";
  rrRedraw();
}
// A file read as it is: UTF-8 or nothing, a byte order mark kept (Core says whether it may be there), nothing else.
async function rrReadFile(file) {
  const rr = rrState();
  if (!file) return;
  if (file.size > SY.RECORD.maxBytes) { rr.fileError = t("rrFileTooLarge", { n: fmtInt(Math.ceil(file.size / 1024)), m: SY.RECORD.maxBytes / 1024 }); rrRedraw(); return; }
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()); }
  catch { rr.fileError = t("rrFileNotText", { f: file.name }); rrRedraw(); return; }
  rrSetText(text, "file", file.name);
}

// ---------- words for Core's answer ----------
const syHash = x => (typeof x === "string" && x ? el("span", { class: "mono sy-hash", "data-tip": x, text: x.replace(/^sha256:/u, "").slice(0, 12) + "…" }) : el("span", { class: "faint", text: "—" }));
const syRows = rows => el("dl", { class: "de-list sy-list" }, rows.filter(Boolean).map(([k, x]) => el("div", null, el("dt", { text: k }), el("dd", null, x))));
const syNotGiven = () => el("span", { class: "sy-notgiven", text: t("syNotGiven") });
// One of Core's words, or "not checked" when the page holds no answer. kind: Spec, Batch or Cal.
function syWord(kind, word) {
  if (!word) return el("span", { class: "sy-w sy-w-none", text: t("syNotChecked") });
  return el("span", { class: "sy-w sy-w-" + word, text: t("sy" + kind + "_" + word) });
}
function rrStateLine(rr) {
  const s = rr.state, h = rrHeld();
  const text = s === "ok" && h ? t("rrState_ok", { t: whenShort(h.readAt) }) + (rr.why && rr.why !== "press" ? " · " + t("rrWhy_" + rr.why) : "")
    : s === "loading" ? t("rrState_loading") + (rr.why && rr.why !== "press" ? " · " + t("rrWhy_" + rr.why) : "")
      : s === "failed" ? t("rrState_failed", { e: rrErrWord(rr.error) })
        : s === "invalid" ? t("rrState_invalid", { l: rr.problems.length ? rr.problems.join(", ") : rr.error || "—" })
          : s === "offline" ? t(rr.text ? "rrState_offlineText" : "rrState_offline")
            : t(rr.text ? "rrState_ready" : "rrState_idle");
  return el("span", { class: "rc-state sy-state sy-" + s, id: "rr-state", role: "status", text });
}
const RR_ERRS = ["research_request", "research_missing", "research_unavailable", "timeout", "helper_unreachable", "too_large", "out_bad", "no_digest"];
const rrErrWord = e => (RR_ERRS.includes(e) ? t("rrErr_" + e) : String(e || "—"));

// ---------- chapter I: the study record and its batches ----------
function studyPlate(e) {
  const rr = rrState();
  setTimeout(rrWatch, 0);
  const sec = plate("study", t("syTitle"), t("syAbout"));
  sec.append(rrImport(rr));
  sec.append(syRows([[t("syStateK"), rrStateLine(rr)]]));
  const record = rr.text ? SY.readRecord(rr.text) : null, h = rrHeld();
  if (rr.text && !record) sec.append(el("p", { class: "small sy-unread", text: t("rrUnreadable") }));
  if (record) sec.append(syRecord(e, record, h));
  sec.append(gloss("study", t("syGloss"), [t("syRuleVerified"), t("syProtocolNotGiven"), t("syRuleLedger"), t("syRuleLocal")]));
  return sec;
}
// The import: a file or pasted text, the ledger root, and the check. Nothing is sent until there is a text, and
// nothing is checked without the local helper.
function rrImport(rr) {
  const off = rr.state === "offline";
  const input = el("input", { type: "file", id: "rr-file", accept: ".json,application/json", class: "sr-only", tabindex: "-1",
    onchange: ev => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; rrReadFile(f); } });
  const pick = el("button", { type: "button", class: "btn-quiet", id: "rr-pick", onclick: () => input.click() }, t("rrPick"));
  const meta = rr.text ? el("span", { class: "sp-meta sy-meta" },
    el("span", { class: rr.from === "file" ? "mono" : "", text: rr.from === "file" ? rr.name : t("rrFromPaste") }),
    el("span", { class: "faint", text: " · " + t("rrBytes", { n: fmtInt(rrBytes(rr.text)) }) }))
    : el("span", { class: "faint sy-meta", text: t("rrNone") });
  const clearBtn = rr.text ? el("button", { type: "button", class: "btn-quiet", id: "rr-clear", onclick: rrClear }, t("rrClear")) : null;
  const area = el("textarea", { id: "rr-paste-text", class: "sy-paste-text mono", rows: "6", spellcheck: "false", "aria-label": t("rrPasteLabel"),
    oninput: ev => { rr.paste = ev.target.value; const b = $("rr-paste-use"); if (b) b.disabled = !rr.paste.trim(); } });
  area.value = rr.paste;
  const paste = el("details", { class: "sy-paste", id: "rr-paste", ontoggle: ev => { rr.pasteOpen = ev.target.open; } },
    el("summary", { text: t("rrPaste") }), area,
    el("div", { class: "wb-actions" }, el("button", { type: "button", class: "btn-quiet", id: "rr-paste-use", disabled: !rr.paste.trim(),
      onclick: () => { const x = rr.paste; rr.paste = ""; rr.pasteOpen = false; rrSetText(x, "paste", null); } }, t("rrPasteUse"))));
  paste.open = rr.pasteOpen;
  const outIn = el("input", { type: "text", id: "rr-out", class: "mono sy-out", value: rr.out, placeholder: " ", spellcheck: "false", autocomplete: "off",
    "aria-describedby": "rr-out-note", onchange: ev => rrSetOut(ev.target.value) });
  const outBad = rr.out.trim() && !rrOutOk(rr.out.trim());
  const check = el("button", { type: "button", class: "btn-primary", id: "rr-check", disabled: off || !rr.text || rr.state === "loading" || !!outBad,
    onclick: () => rrCheck("press") }, t(rrHeld() ? "rrRecheck" : "rrCheck"));
  return el("div", { class: "sy-import" },
    el("div", { class: "sy-from" }, pick, input, meta, clearBtn),
    rr.fileError ? el("p", { class: "small wb-err", role: "status", text: rr.fileError }) : null,
    paste,
    el("div", { class: "sy-outrow" }, el("label", { for: "rr-out", class: "sy-out-k", text: t("rrOut") }), outIn,
      rr.out.trim() !== RR_OUT ? el("button", { type: "button", class: "btn-quiet", id: "rr-out-use", onclick: () => rrSetOut(RR_OUT) }, t("rrOutUse", { o: RR_OUT })) : null),
    el("p", { class: "small faint", id: "rr-out-note", text: outBad ? t("rrOutBad") : t("rrOutNote") }),
    el("div", { class: "wb-actions" }, check, off ? el("span", { class: "small faint", text: t("rrOffline") }) : null));
}
// What the record says (the page's reading of the person's file), and each batch with Core's three words apart.
function syRecord(e, record, h) {
  const a = h ? h.answer : null, here = record.batches.findIndex(b => b.batchId === e.batchId);
  const asCal = record.batches.map((b, i) => (b.calibration && b.calibration.batchId === e.batchId ? i + 1 : null)).filter(Boolean);
  const attr = h && (here >= 0 || asCal.length) ? syAttr(e, h) : null;
  const box = el("div", { class: "sy-record", id: "sy-record" });
  box.append(el("p", { class: "small faint sy-asread", text: t(h ? "syAsCore" : "syAsRead") }));
  box.append(syRows([
    [t("syQuestion"), record.question ? el("span", { class: "sy-question", text: record.question }) : el("span", { class: "faint", text: "—" })],
    [t("syDesign"), record.design ? t("syDesign_" + record.design) : el("span", { class: "faint", text: "—" })],
    [t("syEvaluation"), el("span", { class: "mono", text: record.evaluationId })],
    [t("syRecordSha"), el("span", null, syHash(h ? a.recordSha256 : rrState().pageSha), h ? el("span", { class: "faint small", text: " · " + t("syShaSame") }) : null)],
    [t("syQualification"), el("span", { class: "sy-w sy-w-unknown", text: t("syQualificationUnknown") })],
    [t("syThis"), here >= 0 ? t("syNamed", { i: here + 1, n: record.batches.length, p: syPlaceWord(record.design, here) })
      : asCal.length ? t("syNamedAsCal", { l: asCal.join(", ") }) : t("syNotNamed", { b: e.batchId || "—" })],
    attr ? [t("syAttrK"), syAttrWord(attr, h)] : null,
  ]));
  box.append(syBatches(e, record, a, h, attr));
  return box;
}
function syPlaceWord(design, at) {
  const p = SY.placeOf(design, at);
  return p ? t("syPlace_" + p) : "—";
}
// The record's batches in its own order. Each row stands alone: its own Core words, and this page's own count of that
// batch alone. No total, no average, no common axis: the contract gives no scoring-protocol key to group by.
function syBatches(e, record, a, h, attr) {
  const cols = ["syColNo", "syColBatch", "syColPlace", "syColSpec", "syColLedger", "syColCal", "syColDen"];
  const body = el("tbody", null, record.batches.map((b, i) => {
    const core = a ? a.batches[i] : null, id = "premium/" + b.batchId, mine = e.batchId === b.batchId, there = !mine && catEntry(id);
    const name = there ? el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier(id, "conclusion") }, b.batchId)
      : el("span", { class: "mono", text: b.batchId });
    const cal = b.calibration && b.calibration.batchId ? el("span", { class: "small faint" }, " · ", el("span", { class: "mono", text: b.calibration.batchId })) : null;
    return el("tr", { class: "sy-batch" + (mine ? " sy-here" : "") },
      el("td", { class: "num", text: String(i + 1) }),
      el("th", { scope: "row" }, name, mine ? el("span", { class: "faint small", text: " · " + t(attr && attr.ok ? "syHere" : "syHereSame") }) : null),
      el("td", { text: syPlaceWord(record.design, i) }),
      el("td", null, syWord("Spec", core && core.spec)),
      el("td", null, syWord("Batch", core && core.batch)),
      el("td", null, syWord("Cal", core && core.calibration), cal),
      el("td", { class: "sy-den", text: syDenWord(b.batchId) }));
  }));
  return el("div", { class: "sy-batches" }, el("h3", { text: t("syBatches", { n: record.batches.length }) }),
    h ? el("p", { class: "small faint sy-ledger-of", text: t("syLedgerOf", { o: h.out }) }) : null,
    el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table sy-table", id: "sy-table" },
      el("thead", null, el("tr", null, cols.map(k => el("th", { scope: "col", text: t(k) })))), body)));
}
// This page's own count of one batch, under the judge configuration it used first; only when the page holds that batch
// from one folder, since two folders with one batch id cannot be told apart from here. Never Core's count, and never
// added to another batch's.
function syDenWord(batchId) {
  const d = st.dataset, roots = st.files && st.files.batchRoots ? st.files.batchRoots.get(batchId) : null;
  const runs = d ? d.runs.filter(r => r.batchId === batchId) : [];
  if (!runs.length) return t("syDenNone");
  if (roots && roots.size > 1) return t("syDenFolders", { n: roots.size });
  const version = DOS.batchJudgeVersions(runs)[0] || null;
  const all = DOS.premiumConclusion(runs.map(r => M.runView(r, version, d.latestCard, d.supersededBy)), M).all;
  return t("syDen", { s: fmtInt(all.scored), n: fmtInt(all.total), v: version || "—" });
}
// The batch of this dossier's id in the held answer, or why there is none: { why: none|notNamed } or
// { at, mine, core, h, attr }. Found by id, it is the record's batch in the ledger Core checked; attr says whether it
// is also this dossier.
function syThis(e) {
  const h = rrHeld();
  if (!h) return { why: "none" };
  const x = SY.batchOf(h.record, h.answer, e.batchId);
  return x ? { ...x, h, attr: syAttr(e, h) } : { why: "notNamed" };
}
// Whether the dossier the page loaded is the batch Core checked in the ledger at the held root (R01): { ok: true, inv }
// or { ok: false, why: sample | folders | miss | none, n }.
// The page reads the folders the person picks and never learns where one lies in the checkout, so a batch id, a folder
// name or a spec that matches proves nothing. The one proof it has is B4's and N9's attribution of a run's folder: a
// receipt of an execution the helper started (invocation id, out, batch id, app/11) whose out is the root Core checked,
// and whose progress file is in the one folder every file of this batch on the page comes from (wbRunProof). Invocation
// ids are random, so another folder of the same batch id does not pass, and a page holding the batch from two folders
// does not either. No such receipt on this page (another page started the run, a command line did, the page was
// reloaded): not verified.
function syAttr(e, h) {
  if (!st.source || st.source.kind === "sample") return { ok: false, why: "sample" };
  const roots = st.files && st.files.batchRoots ? st.files.batchRoots.get(e.batchId) : null;
  if (roots && roots.size > 1) return { ok: false, why: "folders", n: roots.size };
  const w = st.wb, mine = w && w.receipts ? [...w.receipts.values()].filter(r => r.batchId === e.batchId && typeof r.out === "string" && r.out === h.out) : [];
  if (!mine.length) return { ok: false, why: "none" };
  const hit = mine.find(r => wbRunProof(r.out, r.batchId, r.id).ok);
  return hit ? { ok: true, inv: hit.id } : { ok: false, why: "miss" };
}
// The attribution in words: proven, with the execution and the root, or "not verified" and why.
function syAttrWord(attr, h) {
  if (attr.ok) return el("span", { class: "sy-attr sy-attr-ok", text: t("syAttrOk", { x: attr.inv.slice(0, 8), o: h.out }) });
  return el("span", { class: "sy-attr sy-attr-no" }, el("span", { class: "sy-w sy-w-unknown", text: t("syAttrNo") }),
    el("span", { class: "small faint", text: " · " + syAttrWhy(attr, h) }));
}
const syAttrWhy = (attr, h) => t("syAttrWhy_" + attr.why, { n: attr.n || 0, o: h.out });
// Chapters II and V when the dossier's attribution is not verified: no word of Core's is given to this dossier.
const syAttrRows = (x, see) => [[t("syAttrK"), syAttrWord(x.attr, x.h)], [t("syAttrLedger"), el("span", { class: "small", text: t(see, { o: x.h.out }) })]];

// ---------- chapter II: the spec the batch was compiled from ----------
function specPlate(e) {
  const sec = plate("spec", t("sySpecTitle"), t("sySpecAbout"));
  const x = syThis(e);
  if (x.why) {
    sec.append(el("p", { class: "small sy-none", text: x.why === "none" ? t("syNoRecord") : t("syNotNamed", { b: e.batchId || "—" }) }));
  } else if (!x.attr.ok) {
    sec.append(syRows(syAttrRows(x, "syAttrSeeSpec")));
  } else {
    sec.append(syRows([
      [t("syAttrK"), syAttrWord(x.attr, x.h)],
      [t("sySpecSource"), syHash(x.mine.sourceSha256)],
      [t("sySpecCheck"), el("span", null, syWord("Spec", x.core.spec), el("span", { class: "small faint", text: " · " + t("sySpecMeans_" + x.core.spec) }))],
      [t("sySpecConfig"), syNotGiven()],
      [t("sySpecApart"), el("span", null, syWord("Batch", x.core.batch), el("span", { class: "small faint", text: " · " + t("syBatchMeans_" + x.core.batch) }))],
    ]));
  }
  sec.append(gloss("spec", t("sySpecGloss"), [t("sySpecRule"), t("sySpecPath")]));
  return sec;
}

// ---------- chapter V: the student calibration link ----------
// The calibration row of the reliability table: [state, what]. A calibration batch is itself; otherwise only Core's
// answer to a held record moves the row from "not established", and only once the page proves this dossier is the
// batch Core checked (syAttr): till then it is "attribution not verified", whatever Core said of the ledger's batch.
// "verified" is a link checked, never a calibration passed. The same series or a prior batch is never a dependency.
function calibRow(e) {
  const link = DOS.calibrationLink(e);
  if (link.state === "self") return ["self", t("drCalibSelf")];
  const not = link.notDependency.length ? t("drCalibNotThese", { l: link.notDependency.map(r => r.value).join(", ") }) : null;
  const join = xs => xs.filter(Boolean).join(st.lang === "zh" ? "" : " ");
  const x = syThis(e);
  if (x.why) return ["unset", join([t(x.why === "none" ? "drCalibNoRecord" : "drCalibNotNamed"), not])];
  if (!x.attr.ok) return ["unattributed", join([t("drCalibAttr", { b: e.batchId, o: x.h.out, r: syAttrWhy(x.attr, x.h) }), not])];
  const c = x.core.calibration, cal = x.mine.calibration ? x.mine.calibration.batchId : null;
  if (c === "unlinked") return ["unset", join([t("drCalibUnlinked"), not])];
  if (c === "verified") return ["verified", join([t("drCalibLinked", { c: cal }), not])];
  return [c === "mismatch" ? "issue" : "unknown", join([t("drCalib_" + c, { c: cal || "—" }), not])];
}
function calibPlate(e) {
  if (DOS.calibrationLink(e).state === "self") return null;
  const sec = plate("calib-dep", t("syCalTitle"), t("syCalAbout"));
  const x = syThis(e);
  if (x.why) sec.append(el("p", { class: "small sy-none", text: x.why === "none" ? t("syNoRecord") : t("syNotNamed", { b: e.batchId || "—" }) }));
  else if (!x.attr.ok) {
    sec.append(syRows([...syAttrRows(x, "syAttrSeeCal"),
      [t("syCalLink"), el("span", { class: "sy-w sy-w-unknown", text: t("syCalNotHere") })],
      [t("syCalQuality"), syNotGiven()],
      [t("syCalCoverage"), syNotGiven()],
      [t("syQualification"), el("span", { class: "sy-w sy-w-unknown", text: t("syQualificationUnknown") })],
    ]));
  } else {
    const c = x.core.calibration, cal = x.mine.calibration, there = cal && catEntry("premium/" + cal.batchId);
    sec.append(syRows([
      [t("syAttrK"), syAttrWord(x.attr, x.h)],
      [t("syCalDecl"), cal ? el("span", null, there ? el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier("premium/" + cal.batchId, "conclusion") }, cal.batchId)
        : el("span", { class: "mono", text: cal.batchId }), el("span", { class: "faint", text: " · " }), syHash(cal.batchSha256)) : t("syCalNone")],
      [t("syCalLink"), el("span", null, syWord("Cal", c), el("span", { class: "small faint", text: " · " + t("syCalMeans_" + c) }))],
      [t("syCalQuality"), syNotGiven()],
      [t("syCalCoverage"), syNotGiven()],
      [t("syQualification"), el("span", { class: "sy-w sy-w-unknown", text: t("syQualificationUnknown") })],
    ]));
  }
  sec.append(gloss("calib", t("syCalGloss"), [t("syCalScope"), t("syCalNoReplay"), t("syCalNoInfer")]));
  return sec;
}

// ---------- Plate IV: the pre-run checks ----------
// Core's preflight from a plan answer (app/11 keeps it on the plan's entry). Shown only: it never confirms, holds or
// starts anything; the workbench's gate, the person's confirmation and the one-time check at /api/run do.
const preOfAnswer = r => SY.readPreflight(r ? r.preflight : undefined);
function preBlock(entry) {
  const box = el("div", { class: "ne-pre", id: "ne-pre" });
  box.append(el("h3", { class: "ne-sub", text: t("syPreTitle") }));
  const v = entry && entry.source === "helper" && entry.pre ? entry.pre : null;
  if (!v || v.state !== "ok") {
    box.classList.add("ne-pre-unknown");
    box.append(el("p", { class: "small ne-pre-state", text: t(!entry || entry.source !== "helper" ? "syPreFile" : v && v.state === "invalid" ? "syPreInvalid" : "syPreAbsent") }));
    box.append(el("p", { class: "small faint ne-pre-rule", text: t("syPreRule") }));
    return box;
  }
  const n = SY.preCounts(v), worst = n.blocked ? "blocked" : n.unknown ? "unknown" : n.warning ? "warning" : "pass";
  box.classList.add("ne-pre-" + worst);
  box.append(el("p", { class: "ne-pre-overall small", id: "ne-pre-counts" }, SY.PRE.map((s, i) => [i ? el("span", { class: "faint", text: " · " }) : null,
    el("span", { class: n[s] ? "ne-pre-s ne-pre-s-" + s : "faint", text: t("syPre_" + s) + " " + n[s] })]).flat()));
  if (v.missing.length) box.append(el("p", { class: "small ne-pre-missing", text: t("syPreMissing", { l: v.missing.map(k => t("syPreCheck_" + k)).join(", ") }) }));
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table ne-pre-table" },
    el("thead", null, el("tr", null, ["syPreColCheck", "syPreColState"].map(k => el("th", { scope: "col", text: t(k) })))),
    el("tbody", null, SY.PRE_KEYS.map(k => {
      const s = v.checks[k];
      return el("tr", { class: "ne-pre-row ne-pre-r-" + s, "data-check": k },
        el("th", { scope: "row" }, el("span", T[st.lang]["syPreTip_" + k] ? { class: "hint", tabindex: "0", "data-tip": t("syPreTip_" + k) } : null, t("syPreCheck_" + k))),
        el("td", { class: "dr-state ne-pre-s ne-pre-s-" + s, text: t("syPre_" + s) }));
    })))));
  box.append(el("p", { class: "small faint ne-pre-rule", text: t("syPreRule") }));
  // Who decides in the end, and the plan's own codes, for whoever wants them.
  const plan = entry.plan, codes = xs => (xs && xs.length ? xs.map(x => x.code || "?").join(", ") : "—");
  box.append(techDetails("ne-pre", el("p", { class: "small ne-pre-who", text: t("syPreWho") }),
    ...["modelPins", "authorization"].map(k => el("p", { class: "small ne-pre-what", text: t("syPreCheck_" + k) + colon() + t("syPreTip_" + k) })), el("p", { class: "small ne-pre-detail", text: t("syPreDetail", { b: codes(plan.blockers), w: codes(plan.warnings), u: codes(plan.unchecked) }) })));
  return box;
}
