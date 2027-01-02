// Observatory, part 23 of 24: Evaluation protocols in the new evaluation (OBS-002 B9-B on Codex's B9-A contract v1;
// Phase A design: protocols are items of one catalogue, never first-level entries). The choice of protocol sits at
// the head of the new evaluation, above the ways in, and a table says how each protocol counts. Premium keeps every
// way in it had (app/18 and app/19, on Core's contracts B4 to B8). TutorEval replays a frozen response corpus through
// the local helper (POST /api/tutor-eval/plan, run, progress, stop; tutoreval.js reads every answer).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// TutorEval, in five plates: I the corpus and which cases; II Core's plan, shown whole, its hash worked out again by
// the page; III the person's confirmation of that plan; IV one start, the progress, a stop between tasks, and after a
// stop or a failure a run again from zero (a new attempt, a new plan, a new confirmation; the old output stays); V the
// result, claimed only by its bytes (their SHA-256 is the completed progress's resultSha256), with the ledger and the
// plan file it sits with and the helper's own check of the same invocation.
// - Nothing is retried on its own. A start whose answer did not come (timeout, a lost helper, an answer out of shape)
//   is "unknown": the page says it may have started and offers only a run again with a new attempt, which the person
//   plans and confirms. A late answer is never read.
// - A task that needs a Judge stays unscored (no Judge is configured in v1): never 0, never an overall score worked out
//   here. A run that completed has not passed anything.
// - TutorEval's counts, states, eligibility and results are its own: case runs, never conversations; it has no research
//   eligibility; its result joins the catalogue as a TutorEval result and never Premium's numbers, never an evidence pack.
// - What the contract does not give (the tutor's model, money, coverage, why a run failed) is said not to be given.
"use strict";
/* global $, AbortController, calm, clear, collectInstruments, DEMO, el, fig, GLASS, helperAsk, ident, IN, leadTitle,
  neModeNow, neStage, neState, neTouch, openDossier, plateNo, render, roman, st, T, t, techDetails, TextDecoder, WB_TOKEN,
  WB_VIEWS, wbAlert, wbGoOn, wbKeep, wbLiveRedraw, wbState */
/* exported PR, neProto, prChooser, prLive, prSwitch, renderProto, teActive */

const PR = globalThis.ObservatoryProtocols;
const TE = globalThis.ObservatoryTutorEval;

const neProto = () => { const ne = neState(); return PR.IDS.includes(ne.proto) ? ne.proto : "premium"; };
// The protocol, switched by its buttons or by the address under the ways in's rule (R02): a switch that changes it
// withdraws every confirmation, Premium's and TutorEval's; naming the same protocol again changes nothing. True when it changed.
function prSwitch(id) {
  const ne = neState(), to = PR.IDS.includes(id) ? id : "premium";
  if (neProto() === to) return false;
  ne.proto = to;
  neTouch();
  teUnconfirm();
  return true;
}
function prSet(id) { if (prSwitch(id)) render(); }

// ---------- the choice of protocol ----------
function prChooser() {
  const now = neProto();
  const box = el("div", { class: "pr-opts", id: "pr-choose", role: "group", "aria-labelledby": "pr-choose-k" });
  for (const p of PR.PROTOCOLS) {
    const on = p.id === now;
    box.append(el("button", { type: "button", class: "pr-opt", "data-proto": p.id, "aria-pressed": on ? "true" : "false", onclick: () => prSet(p.id) }, prCover(p.id, on),
      el("span", { class: "pr-opt-name", text: t("prName_" + p.id) }),
      el("span", { class: "pr-opt-line", text: t("prLine_" + p.id).replaceAll(" · ", "\u00a0· ") }),
      el("span", { class: "pr-opt-state", text: t("prFormal_" + p.id).replaceAll(" · ", "\u00a0· ") })));
  }
  return el("div", { class: "pr-choose" }, el("span", { class: "kicker", id: "pr-choose-k", text: t("prTitle") }), box, prTable());
}
// What each protocol looks at, on its cover: a whole plant, every turn of a conversation a length of its stem; or one leaf, the
// answer to one question.
let prDrawn = null;
function prCover(id, on) {
  const small = window.innerWidth <= 1500, W = small ? 190 : 250, H = small ? 138 : 178, z = H / 178, c = GLASS.keep(el("canvas", { class: "pr-art", "aria-hidden": "true", width: "0", height: "0" }), W, H), fresh = on && prDrawn !== null && prDrawn !== id && !calm();
  if (on) prDrawn = id;
  const paint = u => {
    const L = GLASS.fit(document.createElement("canvas"), W, H), e = 1 - (1 - u) ** 3;
    if (id === "premium") GLASS.draw(L.g, { n: 6, levels: [2, 1, 3, 1, 2, 0], leaks: new Set(), left: false, kind: "good" }, { x: 138 * z, y: H + 26 * z, step: 22 * z, k: 39 * z, dpr: L.dpr, seed: .37, lean: .05, grow: e });
    else { L.g.save(); L.g.translate(72 * z, 148 * z); L.g.rotate(-.5 - .16 * (1 - e)); GLASS.part(L.g, "leaf3r", 104 * z * (.82 + .18 * e), L.dpr); L.g.restore(); }
    const { g } = GLASS.fit(c, W, H);
    GLASS.shade(g, L.g.canvas, W, H, 9, 5, .3); g.drawImage(L.g.canvas, 0, 0, W, H);
  };
  GLASS.whenReady(() => {
    if (!fresh) { paint(1); return; }
    const t0 = window.performance.now(), tick = now => { if (!c.isConnected && now - t0 > 80) return; const u = Math.min(1, (now - t0) / 900); paint(u); if (u < 1) window.requestAnimationFrame(tick); };
    window.requestAnimationFrame(tick);
  });
  return c;
}
// How each protocol counts, one column each, from the registry's words. Nothing in one column is reckoned from the other.
function prTable() {
  const ne = neState();
  const rows = ["unit", "den", "score", "items", "run", "elig", "exec", "contract"];
  const cell = (p, k) => (k === "contract" ? p.contractRef.join(" · ") : t("prCell_" + p.id + "_" + k));
  const d = el("details", { class: "pr-how", id: "pr-table", open: ne.prOpen ? true : null, ontoggle: e => { ne.prOpen = e.target.open; } },
    el("summary", { class: "small", text: t("prTableTitle") }),
    el("p", { class: "small pr-how-note", text: t("prNote") }),
    el("div", { class: "scroll-x" }, el("table", { class: "aligned dr-table pr-how-table" },
      el("thead", null, el("tr", null, el("th", { scope: "col", text: t("prColAspect") }), ...PR.PROTOCOLS.map(p => el("th", { scope: "col", text: t("prName_" + p.id) })))),
      el("tbody", null, rows.map(k => el("tr", { "data-row": k }, el("th", { scope: "row", text: t("prRow_" + k) }),
        ...PR.PROTOCOLS.map(p => el("td", { class: "pr-cell", "data-proto": p.id, text: cell(p, k) }))))))),
    el("p", { class: "small faint pr-how-src" }, t("prSources"), " ", ...PR.PROTOCOLS.flatMap((p, i) => [i ? " · " : "", t("prSrcOf", { p: t("prName_" + p.id) }), ...p.sources.flatMap((s, j) => [j ? ", " : "", el("code", { text: s })])])));
  return d;
}

// ---------- TutorEval: state ----------
// How long each call is awaited before the page gives up on it (its answer, if it still comes, is never read), and how
// often the progress is read. Lets only so the browser tests can shorten them.
let TE_PLAN_MS = 30000, TE_RUN_MS = 30000, TE_POLL_MS = 10000, TE_TICK_MS = 500, TE_LOST_MS = 2000;
// The page's TutorEval: the form; the case list read from the corpus; the plan held (planId, the plan, the request it
// answers, the form generation it was made from, whether the page's own hash agrees, whether it was used); the
// confirmation; the run (one invocation, its progress); the runs before it (their outputs stay); the result claimed.
function teState() {
  if (!st.te) {
    st.te = { form: { file: "", way: "all", caseIds: [], limit: 1, attempt: 1 }, gen: 0, avail: null, plan: null, confirm: null, ticks: new Set(),
      run: null, history: [], result: null, busy: null, note: null, planReq: 0, readReq: 0, ctl: null, poll: null, wasActive: false };
  }
  return st.te;
}
// A run the helper may still be doing: started, running, stopping, or one the page lost touch with.
const teActive = () => { const r = st.te && st.te.run; return !!r && ["starting", "running", "stopping", "lost"].includes(r.state); };
// The form changed: the plan held and its confirmation go, and a plan on its way counts for nothing. A run goes on.
function teTouch() {
  const te = teState();
  te.gen++;
  te.planReq++;
  if (te.ctl) { try { te.ctl.abort(); } catch { /* already done */ } te.ctl = null; }
  te.busy = null; te.plan = null; te.note = null;
  teUnconfirm();
}
function teUnconfirm() { const te = teState(); te.confirm = null; te.ticks.clear(); }
const tePost = body => ({ method: "POST", cache: "no-store", headers: { "x-observatory-token": WB_TOKEN, "content-type": "application/json" }, body: JSON.stringify(body) });
const teShort = h => (h ? String(h).slice(0, 12) + "…" : "—");
// A reason in words: a code the contract or the helper names, an answer out of contract (with the rule it broke), or
// any other code as it came.
function teWhy(code) {
  const s = String(code), m = /^abnormal:(.+)$/u.exec(s);
  if (m) return t("teErr_abnormal", { r: m[1] });
  return T.en["teErr_" + s] !== undefined ? t("teErr_" + s) : t("teErr_other", { c: s });
}
// Why the plan held cannot be confirmed or started now, or null.
function teGate() {
  const te = teState(), w = wbState();
  if (!w.helper) return "nohelper";
  if (!te.plan) return "noplan";
  if (te.plan.consumed) return "used";
  if (te.plan.gen !== te.gen) return "changed";
  if (te.plan.hash !== "ok") return "hash_" + te.plan.hash;
  if (teActive()) return "running";
  if (w.run && w.run.state === "running") return "premium";
  return null;
}
const teConfirmed = () => { const te = teState(), c = te.confirm, p = te.plan; return !!c && !!p && !teGate() && c.planId === p.planId && c.planHash === p.plan.planHash && c.gen === te.gen; };

// ---------- TutorEval: the plan ----------
// kind "plan": the plan of the form, to be confirmed. kind "list": the plan of every available case of the file, read
// only for its case ids (the contract has no other way to list them); it is never confirmed. Either replaces the
// helper's latest plan, so the plan held goes either way.
async function teMakePlan(kind) {
  const te = teState(), w = wbState(), f = te.form;
  if (!w.helper || te.busy) return;
  const req = TE.requestOf(kind === "list" ? { file: f.file, way: "all", attempt: f.attempt } : f);
  if (!req.ok) return;
  te.plan = null; teUnconfirm();
  // A new plan to run: a run that has ended is already among the earlier runs (its output stays), and goes from view.
  if (kind === "plan" && te.run && !teActive()) { te.run = null; te.result = null; }
  const token = ++te.planReq, gen = te.gen, file = f.file, ctl = new AbortController();
  te.ctl = ctl; te.busy = kind; te.note = null;
  teRedraw();
  const got = await helperAsk("/api/tutor-eval/plan", tePost(req.body), TE_PLAN_MS, ctl);
  if (token !== te.planReq) return;
  te.busy = null; te.ctl = null;
  let out = null, err = null;
  if (got.fail) err = got.fail;
  else if (got.status !== 200) err = TE.readError("plan", got.status, got.text).code;
  else {
    let v = null;
    try { v = JSON.parse(got.text); } catch { err = "abnormal:json"; }
    if (!err) { const r = TE.readPlan(v, req.body); if (r.ok) out = r; else err = "abnormal:" + r.rule; }
  }
  if (err) { te.note = { kind, code: err }; teRedraw(true); if (kind === "plan") wbGoOn("te-2"); return; }
  if (kind === "list") {
    if (f.file === file) te.avail = { file, ids: out.plan.selection.selectedCaseIds, runsPerCase: out.plan.runsPerCase, corpus: out.plan.corpusId + "@" + out.plan.corpusVersion };
    teRedraw(true);
    return;
  }
  if (gen !== te.gen) { teRedraw(); return; }
  te.plan = { planId: out.planId, plan: out.plan, body: req.body, gen, hash: "checking", consumed: false, at: Date.now() };
  teRedraw();
  wbGoOn("te-2");
  let hash;
  try { hash = (await TE.planHashOf(out.plan)) === out.plan.planHash ? "ok" : "bad"; } catch { hash = "nocrypto"; }
  if (te.plan && te.plan.planId === out.planId) { te.plan.hash = hash; teRedraw(); }
}

// ---------- TutorEval: one start, the progress, the stop ----------
async function teStart() {
  const te = teState();
  if (!teConfirmed()) return;
  // Used from the moment it is pressed: a second press, or the same confirmation again, starts nothing.
  const held = te.plan;
  held.consumed = true;
  teUnconfirm();
  te.result = null;
  const run = te.run = { file: held.plan.file, plan: held.plan, attempt: held.plan.attempt, planHash: held.plan.planHash, invocationId: null, state: "starting",
    progress: null, error: null, seq: 0, accepted: 0, at: Date.now() };
  teRedraw();
  const got = await helperAsk("/api/tutor-eval/run", tePost({ planId: held.planId, planHash: held.plan.planHash, confirm: true }), TE_RUN_MS, new AbortController());
  if (te.run !== run) return;
  if (got.fail) { run.state = "unknown"; run.error = got.fail; }
  else if (got.status !== 200) {
    const e = TE.readError("run", got.status, got.text);
    // A code the contract or the helper names: nothing started. Anything else: it may have.
    if (e.known && e.code !== "internal") { run.state = "refused"; run.error = e.code; } else { run.state = "unknown"; run.error = e.code; }
  } else {
    let v = null;
    try { v = JSON.parse(got.text); } catch { /* out of shape */ }
    const r = v ? TE.readStart(v, held.plan) : { ok: false, rule: "json" };
    if (r.ok) { run.invocationId = v.invocationId; run.progress = v; run.state = "running"; } else { run.state = "unknown"; run.error = "abnormal:" + r.rule; }
  }
  teEnd(run);
  teRedraw(true);
  tePoll();
}
// Reads the progress (op "progress") or asks for the stop (op "stop"). Each ask has a number; an answer older than one
// already taken is dropped (stop and a read may cross). A progress is taken only as tutoreval.js reads it, against
// the last one taken, so it never moves back.
async function teAsk(op) {
  const te = teState(), run = te.run;
  if (!run || !run.invocationId) return;
  const seq = ++run.seq, ctl = new AbortController();
  if (op === "progress") run.reading = true; else run.stopAsked = true;
  if (op === "stop") teRedraw();
  const got = await helperAsk("/api/tutor-eval/" + op, tePost({ protocol: TE.PROTOCOL, planHash: run.planHash, invocationId: run.invocationId }), TE_POLL_MS, ctl);
  if (op === "progress") run.reading = false;
  if (te.run !== run) return;
  // An answer older than one taken (a read that crossed a stop) is dropped; the reading goes on.
  if (seq < run.accepted || !["running", "stopping", "lost", "abnormal"].includes(run.state)) { tePoll(); return; }
  run.accepted = seq;
  if (got.fail) run.state = "lost";
  else if (got.status !== 200) {
    const e = TE.readError(op, got.status, got.text);
    if (e.code === "invocation_unknown" || e.code === "token") { run.state = "gone"; run.error = e.code; }
    else if (e.code === "integrity") { run.state = "integrity"; run.error = e.code; }
    else { run.state = "abnormal"; run.error = e.code; }
  } else {
    let v = null;
    try { v = JSON.parse(got.text); } catch { /* out of shape */ }
    const r = v ? TE.readProgress(v, { planHash: run.planHash, invocationId: run.invocationId, total: run.plan.tasks.length }, run.progress) : { ok: false, rule: "json" };
    if (r.ok) { run.progress = v; run.state = v.state; run.error = null; } else { run.state = "abnormal"; run.error = "abnormal:" + r.rule; }
  }
  teEnd(run);
  teRedraw(true);
  tePoll();
}
// The next read, while the helper may still be working: every TE_TICK_MS, or TE_LOST_MS while it cannot be reached.
// Only one read is ever on its way. An answer out of shape stops the reading (the person may ask again).
function tePoll() {
  const te = teState(), run = te.run;
  clearTimeout(te.poll);
  if (!run || !run.invocationId || run.reading || !["running", "stopping", "lost"].includes(run.state)) return;
  te.poll = setTimeout(() => { teAsk("progress"); }, run.state === "lost" ? TE_LOST_MS : TE_TICK_MS);
}
// A run that has ended (in any way the page can tell) joins the list of runs whose outputs stay.
function teEnd(run) {
  const te = teState();
  if (teActive() || run.ended) return;
  run.ended = true;
  te.history.unshift({ file: run.file, attempt: run.attempt, planHash: run.planHash, invocationId: run.invocationId, state: run.state, error: run.error,
    completed: run.progress ? run.progress.completed : 0, total: run.plan.tasks.length });
}
// Run again from zero: a new attempt (one past every attempt of this file the page has seen), a new plan to confirm.
function teRerun() {
  const te = teState(), run = te.run;
  if (teActive()) return;
  const used = te.history.filter(h => h.file === te.form.file).map(h => h.attempt);
  te.form.attempt = Math.max(te.form.attempt, run ? run.attempt : 0, ...used) + 1;
  te.run = null; te.result = null;
  teTouch();
  teRedraw(true);
  teMakePlan("plan");
}

// ---------- TutorEval: the result, by its bytes ----------
// files: what the person picked (the run's folder, or its three files). Located by name (and by the plan hash in the
// path where several share a name), claimed only by bytes: result.json's SHA-256, plan.json as confirmed, the ledger
// ending in the completed progress, the result's own identity, then the helper's check of the same invocation now.
async function teReadFiles(files) {
  const te = teState(), run = te.run;
  if (!run || run.state !== "completed" || !run.progress) return;
  const final = run.progress, plan = run.plan, req = ++te.readReq;
  const checks = [];
  te.result = { state: "checking", checks };
  teRedraw();
  const stopAt = (k, note) => { checks.push({ k, ok: false, note }); te.result = { state: "refused", checks }; teRedraw(); };
  const pick = name => {
    let all = [...files].filter(f => f.name === name);
    if (all.length > 1) all = all.filter(f => String(f.webkitRelativePath || "").split("/").includes(run.planHash));
    return all.length === 1 ? all[0] : null;
  };
  const fr = pick("result.json"), fp = pick("plan.json"), fl = pick("ledger.jsonl");
  if (!fr || !fp || !fl) { stopAt("files", [!fr && "result.json", !fp && "plan.json", !fl && "ledger.jsonl"].filter(Boolean).join(", ")); return; }
  let rb, pt, lt;
  try {
    rb = new Uint8Array(await fr.arrayBuffer());
    const dec = new TextDecoder("utf-8", { fatal: true });
    pt = dec.decode(await fp.arrayBuffer()); lt = dec.decode(await fl.arrayBuffer());
  } catch { if (req === te.readReq) stopAt("files", "read"); return; }
  if (req !== te.readReq || te.run !== run) return;
  let sha;
  try { sha = await TE.sha256Hex(rb); } catch { stopAt("bytes", "nocrypto"); return; }
  if (req !== te.readReq || te.run !== run) return;
  if (sha !== final.resultSha256) { stopAt("bytes", teShort(sha)); return; }
  checks.push({ k: "bytes", ok: true, note: teShort(sha) });
  if (!TE.readPlanFile(pt, plan).ok) { stopAt("plan"); return; }
  checks.push({ k: "plan", ok: true });
  const lr = TE.readLedger(lt, final);
  if (!lr.ok) { stopAt("ledger", lr.rule); return; }
  checks.push({ k: "ledger", ok: true, note: String(lr.lines) });
  let value;
  try { value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(rb)); } catch { stopAt("content", "json"); return; }
  const cr = TE.readResult(value, plan, final, IN);
  if (!cr.ok) { stopAt("content", cr.rule); return; }
  checks.push({ k: "content", ok: true });
  // The helper checks the ledger and the result of this invocation again (B9-A): only completed, with the same result.
  const got = await helperAsk("/api/tutor-eval/progress", tePost({ protocol: TE.PROTOCOL, planHash: run.planHash, invocationId: run.invocationId }), TE_POLL_MS, new AbortController());
  if (req !== te.readReq || te.run !== run) return;
  let now = null;
  if (!got.fail && got.status === 200) {
    try { now = JSON.parse(got.text); } catch { /* out of shape */ }
    if (!now || !TE.readProgress(now, { planHash: run.planHash, invocationId: run.invocationId, total: plan.tasks.length }, final).ok || now.state !== "completed") now = null;
  }
  if (!now) { stopAt("helper", got.fail || (got.status !== 200 ? TE.readError("progress", got.status, got.text).code : "abnormal")); return; }
  checks.push({ k: "helper", ok: true });
  // Read as any opened file is, its scoring identity worked out again from its configuration (B9 R01).
  const read = await IN.readFile(value, plan.output);
  if (req !== te.readReq || te.run !== run) return;
  if (!read || !read.item) { stopAt("content", "instrument"); return; }
  const item = read.item;
  item.attest = { invocationId: run.invocationId, planHash: run.planHash, attempt: run.attempt, file: run.file, resultSha256: final.resultSha256, unscored: plan.tasks.filter(x => x.requiresJudge).length };
  // It joins the TutorEval results the page holds (in place of one with the same file), never Premium's dataset.
  const keep = st.inst ? st.inst.order.filter(x => x.path !== item.path) : [];
  const errs = st.inst ? st.inst.warnings.filter(w => w.code === "instrument_invalid") : [];
  st.inst = collectInstruments([...keep, item], errs);
  te.result = { state: "ok", checks, item };
  teRedraw(true);
}

// ---------- TutorEval: drawing ----------
// Redraws what changed: the live plates always; Plate I too when asked (a list read, a run ended). Premium's live
// plates follow a TutorEval run starting or ending (their start waits for it), wherever they are on screen.
function teRedraw(all) {
  const te = teState(), active = teActive();
  if (active !== te.wasActive) {
    te.wasActive = active;
    if (WB_VIEWS.has(st.view) && !(st.view === "new" && neProto() === "tutoreval")) wbLiveRedraw(true);
  }
  if (st.view !== "new" || neProto() !== "tutoreval" || !$("te-live")) return;
  if (all) { const old = $("te-1"); if (old) old.replaceWith(tePlateOne()); const slip = $("te-sum"); if (slip) slip.replaceWith(teSummary()); }
  const live = $("te-live");
  wbKeep(live, () => clear(live).append(...teLivePlates()));
}
function renderProto(box) {
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }),
    neStage(el("div", { class: "ne-top" }, leadTitle("ne-lead", "neLead"), prChooser(),
      el("div", { class: "ne-modes te-modes", role: "group", "aria-label": t("neModes") },
        el("span", { class: "ne-mode te-mode", "aria-current": "true" }, el("span", { class: "ne-mode-name", text: t("teWay") }), el("span", { class: "ne-mode-line", text: t("teWayLine") }))), neModeNow(t("teWayLine"))),
    tePlateOne(), teSummary()), el("div", { id: "te-live", class: "wb-live" }, ...teLivePlates()));
  wbAlert();
}
// Redrawn by the workbench's polling while TutorEval is on screen: whether Premium runs (the start waits for it).
function prLive() { if ($("te-live")) teRedraw(); }

function tePlate(n, kindKey, title, id) {
  const sec = el("section", { class: "sec wb-plate ne-plate te-plate", id: "te-" + n, "aria-labelledby": "te-" + n + "-title" });
  sec.append(el("header", { class: "plate-head" }, el("div", { class: "title" },
    plateNo(roman(n), t(kindKey)),
    el("h2", { id: "te-" + n + "-title", tabindex: "-1", text: title }), id ? el("p", { class: "plate-id mono", text: teShort(id), "data-tip": id }) : null)));
  return sec;
}
function teRow(key, label, control, note) {
  return el("div", { class: "ne-row", "data-row": key }, el("span", { class: "ne-k", id: "te-k-" + key, text: label }),
    el("div", { class: "ne-v" }, control, note ? el("p", { class: "ne-note small", id: "te-" + key + "-note", text: note }) : null));
}

// Plate I: the corpus file, which cases, the attempt.
function tePlateOne() {
  const te = teState(), f = te.form, w = wbState(), off = !w.helper || teActive();
  const redraw = () => { teRedraw(true); };
  // A value typed redraws the summary, the list button and the live plates, never the field (it keeps its caret).
  const changed = () => {
    teTouch();
    const s = $("te-sum"); if (s) s.replaceWith(teSummary());
    const b = $("te-list"); if (b) b.disabled = off || !!te.busy || !TE.FILE_RE.test(f.file);
    const n = $("te-file-note"); if (n) n.textContent = TE.FILE_RE.test(f.file) || !f.file ? t("teFileNote") : t("teFileBad");
    teRedraw();
  };
  const form = el("div", { class: "ne-form" });
  form.append(teRow("file", t("teFile"), el("div", { class: "te-file" },
    el("span", { class: "mono small te-prefix", text: "artifacts/" }),
    el("input", { id: "te-file", type: "text", class: "mono", value: f.file, spellcheck: "false", autocomplete: "off", disabled: off, placeholder: "corpus.json", "aria-describedby": "te-k-file",
      oninput: e => { f.file = e.target.value.trim(); if (te.avail && te.avail.file !== f.file) te.avail = null; changed(); } }),
    el("button", { type: "button", class: "btn-quiet", id: "te-list", disabled: off || !!te.busy || !TE.FILE_RE.test(f.file), onclick: () => teMakePlan("list") }, t(te.busy === "list" ? "teListing" : "teList"))),
  TE.FILE_RE.test(f.file) || !f.file ? t("teFileNote") : t("teFileBad")));
  if (te.note && te.note.kind === "list") form.append(el("p", { class: "small wb-err te-note", role: "status", text: t("teListFailed", { w: teWhy(te.note.code) }) }));
  if (te.avail) form.querySelector('[data-row="file"] .ne-v').append(el("p", { class: "small te-avail", text: t("teAvail", { n: te.avail.ids.length, r: te.avail.runsPerCase, c: te.avail.corpus }) }));
  form.append(teRow("way", t("teWayK"), el("div", { class: "ne-choices", role: "radiogroup", "aria-labelledby": "te-k-way" },
    ...TE.WAYS.map(v => el("label", { class: "ne-choice" + (off ? " off" : "") },
      el("input", { type: "radio", name: "te-way", id: "te-way-" + v, value: v, checked: f.way === v, disabled: off, onchange: () => { f.way = v; teTouch(); redraw(); } }),
      el("span", { class: "ne-c-main", text: t("teWay_" + v), "data-tip": TE.MODE_OF[v] })))), t("teWayNote")));
  if (TE.withCases(f.way)) {
    const box = el("div", { class: "te-cases" });
    box.append(el("textarea", { id: "te-cases", class: "mono te-cases-text", rows: "3", spellcheck: "false", disabled: off, placeholder: t("teCasesHint"), "aria-describedby": "te-k-cases",
      oninput: e => {
        f.caseIds = TE.parseCaseIds(e.target.value);
        for (const n of document.querySelectorAll("#te-pick input")) n.checked = f.caseIds.includes(n.value);
        changed();
      } }));
    box.querySelector("textarea").value = f.caseIds.join("\n");
    if (te.avail) {
      box.append(el("div", { class: "te-pick", id: "te-pick", role: "group", "aria-label": t("tePickAria") },
        ...te.avail.ids.map((id, i) => el("label", { class: "te-pick-one" + (off ? " off" : "") },
          el("input", { type: "checkbox", id: "te-pick-" + i, value: id, checked: f.caseIds.includes(id), disabled: off, onchange: e => {
            f.caseIds = e.target.checked ? [...f.caseIds.filter(x => x !== id), id] : f.caseIds.filter(x => x !== id);
            const ta = $("te-cases"); if (ta) ta.value = f.caseIds.join("\n");
            changed();
          } }), el("span", { class: "mono", text: id })))));
    }
    form.append(teRow("cases", t("teCases"), box, te.avail ? t("teCasesNoteList") : t("teCasesNote")));
  }
  if (TE.withLimit(f.way)) {
    form.append(teRow("limit", t("teLimit"), el("input", { id: "te-limit", type: "number", min: "1", step: "1", inputmode: "numeric", value: String(f.limit), class: "mono ne-num", disabled: off,
      oninput: e => { const v = Number(e.target.value); f.limit = e.target.value === "" ? NaN : v; changed(); } }), t("teLimitNote")));
  }
  form.append(teRow("attempt", t("teAttempt"), el("input", { id: "te-attempt", type: "number", min: "1", step: "1", inputmode: "numeric", value: String(f.attempt), class: "mono ne-num", disabled: off,
    oninput: e => { const v = Number(e.target.value); f.attempt = e.target.value === "" ? NaN : v; changed(); } }), t("teAttemptNote")));
  form.append(teRow("judge", t("teJudgeK"), el("span", { text: t("teJudgeV") }), t("teJudgeNote")));
  const sec = tePlate(1, "teKind_1", t("teTitle_1"));
  if (!w.helper) sec.append(el("p", { class: "te-need small", role: "note", text: DEMO ? t("teNeedDemo") : t("teNeedFile") }));
  sec.append(form);
  return sec;
}
// What the form asks for, and what TutorEval is, beside it. Nothing here is a number from a run.
function teSummary() {
  const te = teState(), f = te.form, req = TE.requestOf(f);
  const box = el("aside", { class: "ne-sum te-sum", id: "te-sum", "aria-labelledby": "te-sum-h" });
  box.append(el("h3", { class: "ne-sub", id: "te-sum-h", text: t("teSumTitle") }));
  const sel = t("teWay_" + f.way) + (TE.withCases(f.way) ? t("teSumCases", { n: f.caseIds.length }) : "") + (TE.withLimit(f.way) && Number.isSafeInteger(f.limit) ? t("teSumLimit", { n: f.limit }) : "");
  const facts = [[t("teSumProto"), t("prName_tutoreval") + " · " + t("prUnitWord_tutoreval")], [t("teFile"), f.file ? "artifacts/" + f.file : "—"], [t("teWayK"), sel],
    [t("teAttempt"), Number.isSafeInteger(f.attempt) ? String(f.attempt) : "—"], [t("teJudgeK"), t("teJudgeV")], [t("teSumWhere"), t("teSumWhereV")], [t("teSumElig"), t("teSumEligV")]];
  const w = wbState();
  if (w.helper) {
    const ready = req.ok && !te.busy && !teActive();
    box.append(el("div", { class: "wb-actions" }, el("button", { type: "button", class: "btn-primary", id: "te-make", disabled: !ready, onclick: () => teMakePlan("plan") }, t(te.busy === "plan" ? "tePlanning" : "teMake")),
      req.ok ? null : el("span", { class: "small faint", text: t("teNeed_" + req.rule) })));
  }
  // the way on stands above what it stands on, as in the premium set's slip
  box.append(el("dl", { class: "ne-facts" }, ...facts.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", null, v)])), el("p", { class: "small faint", text: t("teSumApart") }));
  return box;
}

// Plates II to V.
function teLivePlates() {
  const te = teState(), w = wbState();
  if (!w.helper) return [];
  const out = [tePlanPlate()];
  if (te.plan || te.run) out.push(teConfirmPlate(), teRunPlate());
  if (te.run && te.run.state === "completed") out.push(teResultPlate());
  return out;
}
const teHashWord = h => t("teHash_" + h);
function tePlanPlate() {
  const te = teState(), held = te.plan, run = te.run, plan = held ? held.plan : run ? run.plan : null;
  const sec = tePlate(2, "teKind_2", plan ? t(plan.tasks.length === 1 ? "teTitle_2one" : "teTitle_2", { n: plan.tasks.length }) : t("teTitle_2none"), plan ? plan.planHash : null);
  if (te.note && te.note.kind === "plan") sec.append(el("p", { class: "small wb-err te-note", role: "status", text: t("tePlanFailed", { w: teWhy(te.note.code) }) }));
  if (!plan) { sec.append(el("p", { class: "small faint", text: te.busy === "plan" ? t("tePlanning") : t("tePlanEmpty") })); return sec; }
  const c = TE.planCounts(plan), s = plan.selection;
  // A kind of task there is none of is not said; the hash the page worked out again only when it does not agree (the
  // confirmation says so either way).
  const odd = held && (held.hash === "bad" || held.hash === "nocrypto");
  sec.append(el("div", { class: "rates inst-rates" },
    fig(t("teTasks"), String(c.tasks), t("teTasksSub", { c: c.cases, r: c.runsPerCase })),
    c.judge ? fig(t("teJudgeTasks"), String(c.judge), t("teJudgeTasksSub")) : null,
    c.deterministic ? fig(t("teDetTasks"), String(c.deterministic), t("teDetTasksSub")) : null,
    odd ? fig(t("teHashK"), t("teHashShort_" + held.hash), teShort(plan.planHash), { cls: "word over", tip: t("teHashTip") }) : null));
  sec.append(ident([
    [t("teFile"), "artifacts/" + plan.file, "mono"],
    [t("teCorpus"), plan.corpusId + "@" + plan.corpusVersion, "mono"],
    [t("teDataset"), plan.datasetId + "@" + plan.datasetVersion, "mono"],
    [t("teSelection"), t("teMode_" + s.mode) + (s.requestedCaseIds.length ? " · " + t("teRequested", { n: s.requestedCaseIds.length }) : "") + (s.limit !== null ? " · " + t("teLimited", { n: s.limit }) : "")],
    [t("teAttempt"), String(plan.attempt)]]));
  sec.append(el("p", { class: "small te-notgiven", text: t("teNotGiven") }));
  const rows = plan.tasks.map((x, i) => el("tr", { "data-task": String(i) },
    el("td", { class: "num", text: String(i + 1) }), el("td", { class: "mono", text: x.caseId }), el("td", { class: "mono", text: x.caseVersion }), el("td", { class: "num", text: "#" + x.runIndex }),
    el("td", { class: "mono", text: teShort(x.responseId.replace(/^tutor-response-/u, "")), "data-tip": x.responseId }),
    el("td", { class: x.requiresJudge ? "te-unscored" : null, text: t(x.requiresJudge ? "teTaskJudge" : "teTaskDet") })));
  sec.append(el("details", { class: "te-tasks techd", id: "te-tasks" },
    el("summary", { text: t("teTaskList", { n: plan.tasks.length }) }),
    el("div", { class: "scroll-x" }, el("table", { class: "te-task-table" },
      el("thead", null, el("tr", null, ...["#", t("teColCase"), t("teColVersion"), t("teColRun"), t("teColResponse"), t("teColScoring")].map(h => el("th", { scope: "col", text: h })))),
      el("tbody", null, rows)))));
  sec.append(techDetails("te-plan", ident([
    [t("teProtocol"), plan.protocol + " · schema " + plan.schemaVersion, "mono"], [t("teEvaluator"), plan.evaluatorVersion, "mono"], [t("teJudgeK"), t("teJudgeNull")], [t("teOutput"), plan.output, "mono"],
    ["planHash", plan.planHash, "mono"], ["corpusSha256", plan.corpusSha256, "mono"], ["datasetSha256", plan.datasetSha256, "mono"], ["scoringIdentity", plan.scoringIdentity, "mono"],
    held ? ["planId", held.planId, "mono"] : null])));
  return sec;
}
// Plate III: the person confirms this plan, by its hash. Four lines to tick; the confirmation is the plan's and goes
// with any change of the form, a new plan or a switch of protocol.
function teConfirmPlate() {
  const te = teState(), held = te.plan, gate = teGate(), confirmed = teConfirmed();
  const used = gate === "used", sec = tePlate(3, "teKind_3", t(used ? "teConfirmUsed" : confirmed ? "teConfirmedTitle" : "teConfirmTitle"));
  if (!held) { sec.append(el("p", { class: "small faint", text: te.run ? t("teConfirmGone") : t("tePlanEmpty") })); return sec; }
  const plan = held.plan, c = TE.planCounts(plan);
  const items = [
    ["plan", t("teRevPlan"), [t("teRevPlanV", { h: teShort(plan.planHash), n: c.tasks, c: c.cases, r: c.runsPerCase }), teHashWord(held.hash)], held.hash !== "ok" ? "bad" : null],
    ["judge", t("teRevJudge"), [[c.judge ? t("teRevJudgeV", { n: c.judge }) : null, c.deterministic ? t("teRevDetV", { d: c.deterministic }) : null].filter(Boolean).join(" "), t("teRevJudgeV2")]],
    ["output", t("teRevOutput"), [plan.output, t("teRevOutputV")]],
    ["offline", t("teRevOffline"), [t("teRevOfflineV"), t("teRevOfflineV2")]],
  ];
  const can = !gate && !confirmed;
  // Once it has been used the four points are what was confirmed: read, no longer ticked.
  const list = el("div", { class: "ne-review", role: used ? null : "group", "aria-label": used ? null : t("teRevGroup") });
  for (const [k, label, lines, cls] of items) {
    const id = "te-rev-" + k;
    list.append(el("div", { class: "ne-rev" + (cls ? " " + cls : "") },
      used ? el("span", { class: "ne-rev-dot", "aria-hidden": "true" }) : el("input", { type: "checkbox", id, checked: confirmed || te.ticks.has(k), disabled: !can, onchange: e => { if (e.target.checked) te.ticks.add(k); else te.ticks.delete(k); teRedraw(); } }),
      el(used ? "span" : "label", { class: "ne-rev-k", for: used ? null : id, text: label }),
      el("div", { class: "ne-rev-v" }, ...lines.map(x => el("span", { text: x })))));
  }
  sec.append(list);
  const act = el("div", { class: "wb-actions ne-confirm-row" });
  if (confirmed) act.append(el("span", { class: "ne-done", id: "te-confirmed", text: t("teConfirmedAt", { t: new Date(te.confirm.at).toLocaleTimeString(st.lang === "zh" ? "zh-CN" : "en-GB") }) }),
    el("button", { type: "button", class: "btn-quiet", id: "te-unconfirm", onclick: () => { teUnconfirm(); teRedraw(); } }, t("teUnconfirm")));
  else if (gate) act.append(el("span", { class: "small faint te-gate", "data-gate": gate, text: t("teGate_" + gate) }));
  else {
    const all = items.every(([k]) => te.ticks.has(k));
    act.append(el("button", { type: "button", class: "btn-primary", id: "te-confirm", disabled: !all, onclick: () => {
      if (teGate() || !items.every(([k]) => te.ticks.has(k))) return;
      te.confirm = { planId: held.planId, planHash: plan.planHash, gen: te.gen, at: Date.now() };
      teRedraw();
      wbGoOn("te-4");
    } }, t("teConfirm")));
    if (!all) act.append(el("span", { class: "small faint", text: t("teTickAll") }));
  }
  sec.append(act);
  return sec;
}
// Plate IV: one start; the progress, read by the processed prefix of the tasks; the stop; what happened, and the way on.
function teRunPlate() {
  const te = teState(), run = te.run, confirmed = teConfirmed();
  const n = run ? run.plan.tasks.length : 0, over = !!run && run.state === "completed";
  const sec = tePlate(4, "teKind_4", !run ? t("teTitle_4") : over ? t(n === 1 ? "teDoneOne" : "teDoneAll", { n }) : t("teState_" + run.state));
  if (run || confirmed) sec.classList.add("wb-now");
  if (!run) {
    // Nothing runs, or the last run ended and a new plan waits: its start.
    const gate = teGate();
    sec.append(el("div", { class: "wb-actions" },
      el("button", { type: "button", class: "btn-primary", id: "te-start", disabled: !confirmed, onclick: e => { e.currentTarget.disabled = true; teStart(); wbGoOn("te-4"); } }, t("teStart")),
      el("span", { class: "small faint", text: confirmed ? t("teStartNote") : gate && gate !== "noplan" ? t("teGate_" + gate) : t("teStartNeed") })));
    sec.append(...teHistory());
    return sec;
  }
  const p = run.progress, total = run.plan.tasks.length, done = p ? p.completed : 0;
  sec.setAttribute("data-state", run.state);
  const act = el("div", { class: "wb-actions" });
  if (run.state === "running" || run.state === "stopping") {
    act.append(el("button", { type: "button", class: "btn-primary wb-stop", id: "te-stop", disabled: run.state === "stopping" || !!run.stopAsked, onclick: () => teAsk("stop") }, t(run.state === "stopping" || run.stopAsked ? "teStopping" : "teStop")),
      el("span", { class: "small faint", text: t("teStopNote") }));
  }
  if (run.state === "lost" || run.state === "abnormal") act.append(el("button", { type: "button", class: "btn-quiet", id: "te-ask", onclick: () => teAsk("progress") }, t("teAskAgain")));
  // First what it means and what can be done now; then how far it got; what it is called last, in the fold.
  const line = el("p", { class: "te-state-line", id: "te-state-line", role: "status" }, run.error ? el("span", { class: "te-why wb-err", text: teWhy(run.error) + " " }) : null, t("teLine_" + run.state, { h: run.planHash, s: p && p.resultSha256 ? teShort(p.resultSha256) : "—" }));
  sec.append(...[line, act.childNodes.length ? act : null].filter(Boolean));
  if (!over) {
    sec.append(el("div", { class: "rates inst-rates" }, fig(t("teDone"), [String(done), el("small", { text: "/" + total })], done ? t("teLast", { c: run.plan.tasks[done - 1].caseId, r: run.plan.tasks[done - 1].runIndex }) : null)));
    sec.append(el("span", { class: "wb-bar te-bar", role: "img", "aria-label": t("teBarAria", { d: done, n: total }) },
      el("span", { class: "wb-bar-done", style: "width:" + (total ? (done / total) * 100 : 0).toFixed(2) + "%" })));
  }
  if (!teActive() && !over) sec.append(teRerunBox(run));
  sec.append(techDetails("te-run", ident([
    [t("teInvocation"), run.invocationId || t("teNoInvocation"), "mono"],
    [t("teAttempt"), String(run.attempt)],
    [t("teHashK"), run.planHash, "mono"],
    [t("teOutput"), "runs/tutor-eval/" + run.planHash + "/", "mono"]])));
  sec.append(...teHistory());
  return sec;
}
// After a stop, a failure or an unknown end: run again from zero, said plainly.
function teRerunBox(run) {
  const te = teState(), used = te.history.filter(h => h.file === run.file).map(h => h.attempt);
  const next = Math.max(te.form.attempt, run.attempt, ...used) + 1, total = run.plan.tasks.length;
  return el("div", { class: "te-rerun", id: "te-rerun", role: "group", "aria-labelledby": "te-rerun-h" },
    el("h3", { class: "ne-sub", id: "te-rerun-h", text: t("teRerunTitle") }),
    el("ul", { class: "te-rerun-list small" },
      el("li", { text: t("teRerunZero", { n: total, d: run.progress ? run.progress.completed : 0 }) }),
      el("li", { text: t("teRerunAttempt", { a: run.attempt, b: next }) }),
      el("li", { text: t("teRerunPlan") }),
      el("li", { text: t("teRerunKeep", { o: "runs/tutor-eval/" + run.planHash + "/" }) })),
    el("div", { class: "wb-actions" }, el("button", { type: "button", class: "btn-primary", id: "te-rerun-go", disabled: !!te.busy, onclick: () => teRerun() }, t("teRerunGo", { b: next }))));
}
// The runs before this one, in this page: each attempt's output stays where the helper wrote it.
function teHistory() {
  const te = teState(), old = te.history.filter(h => !te.run || h.planHash !== te.run.planHash || h.invocationId !== te.run.invocationId);
  if (!old.length) return [];
  return [el("details", { class: "te-history", id: "te-history" }, el("summary", { class: "small", text: t("teHistory", { n: old.length }) }),
    el("ul", { class: "small" }, ...old.map(h => el("li", null, el("span", { text: t("teHistoryLine", { a: h.attempt, s: t("teStateWord_" + h.state), d: h.completed, n: h.total }) }), " ",
      el("code", { text: "runs/tutor-eval/" + h.planHash + "/" })))))];
}
// Plate V: the result, read from the files the person picks and claimed only by their bytes.
function teResultPlate() {
  const te = teState(), run = te.run, r = te.result, final = run.progress;
  const sec = tePlate(5, "teKind_5", r && r.state === "ok" ? t("teResultTitleOk") : t("teResultTitle"));
  const choose = (id, attrs) => el("input", { type: "file", id, class: "te-file-input", tabindex: "-1", "aria-hidden": "true", ...attrs, onchange: e => { const fs = e.target.files; if (fs && fs.length) teReadFiles(fs); e.target.value = ""; } });
  const folder = "runs/tutor-eval/" + run.planHash;
  const pickers = el("div", { class: "te-pickers" },
    el("div", { class: "wb-dossier-row" }, el("button", { type: "button", class: "btn-primary", id: "te-folder-go", onclick: () => $("te-folder").click() }, t("tePickFolder")),
      el("span", { class: "wb-dossier-where" }, t("wbLoadOutWhere") + " ", el("span", { class: "mono", text: folder }))),
    el("p", { class: "small te-lead" }, t("teResultLead", { s: teShort(final.resultSha256) }) + " ", el("button", { type: "button", class: "btn-quiet", id: "te-files-go", onclick: () => $("te-files").click() }, t("tePickFiles"))),
    choose("te-folder", { webkitdirectory: "" }), choose("te-files", { multiple: "", accept: ".json,.jsonl" }));
  if (!r || r.state !== "ok") sec.append(pickers);
  let checks = null;
  if (r) {
    const steps = ["files", "bytes", "plan", "ledger", "content", "helper"];
    const by = new Map(r.checks.map(c => [c.k, c]));
    checks = el("ol", { class: "te-checks small", id: "te-checks" }, ...steps.filter(k => k !== "files" || by.has("files")).map(k => {
      const c = by.get(k), s = c ? (c.ok ? "ok" : "bad") : r.state === "checking" ? "wait" : "skip";
      return el("li", { class: "te-check te-" + s, "data-check": k }, el("span", { class: "te-check-k", text: t("teCheck_" + k) }), el("span", { class: "te-check-v", text: t("teCheckState_" + s) + (c && c.note ? " · " + c.note : "") }));
    }));
    if (r.state !== "ok") sec.append(checks);
    if (r.state === "refused") sec.append(el("p", { class: "small wb-err", role: "status", id: "te-refused", text: t("teRefused") }));
  }
  if (r && r.state === "ok") {
    const x = r.item, unscored = x.attest.unscored;
    sec.append(el("div", { class: "wb-actions" }, el("button", { type: "button", class: "btn-primary", id: "te-open", onclick: () => openDossier(globalThis.ObservatoryDossier.instrumentId(x), "diagnostics") }, t("teOpen"))));
    sec.append(el("div", { class: "rates inst-rates te-result" },
      fig(t("teCaseRuns"), String(x.caseRunCount), t("teCaseRunsSub")),
      fig(t("teCounts"), [String(x.counts.passed), el("small", { text: "/" + x.caseRunCount })], t("teCountsSub", { p: x.counts.passed, f: x.counts.failed, e: x.counts.error })),
      fig(t("teUnscored"), String(unscored), t("teUnscoredSub"), { cls: unscored ? "na" : null }),
      fig(t("teOverall"), x.overallScore === null ? t("teOverallNull") : x.overallScore.toFixed(2), x.overallScore === null ? t("teOverallNullSub") : null, { cls: x.overallScore === null ? "na" : null })));
    sec.append(el("p", { class: "small te-notpass", text: t("teNotPass") }));
    const fold = techDetails("te-checks", checks);
    fold.querySelector("summary").textContent = t("teChecksOk", { n: checks.children.length });
    sec.append(fold);
  }
  sec.append(el("p", { class: "small faint", text: t("teResultLocal") }));
  return sec;
}
