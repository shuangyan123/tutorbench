// Observatory, part 11 of 24: Workbench: set up a premium run, read its plan and cost bounds, follow its progress,
// stop it between jobs and resume it.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, catEntry, clear, code, CODES, colon, crypto, el, envIssues, fetch, fig, fmtInt, folderWord, GLASS, ident,
  judgeName, judgeShort, langShort, langsOf, leadTitle, listText, M, mark, neRefresh, NURSERY, openDossier, openRun,
  openSettings, pip, plateNo, preOfAnswer, rcRevoke, render, renderNewLive, renderRailFoot, renderStatus, roman, rrRevoke,
  rrWatch, setView, smooth, spGate, st, steady, T, t, teActive, techDetails, verAfterHello, verSync, whenShort */
/* exported WB_TOKEN, WB_VIEWS, readWorkbenchFile, renderWorkbench, wbAfterLoad, wbConfirm, wbConfirmed, wbCopy, wbErrorWord, wbClockOf, wbExecAttr, wbExecSaid, wbExecTip, wbFollow, wbGate, wbGateWord, wbRequestPlan, wbRunChip, wbSha, wbSnap, wbTakePlan, wbTouch, workbenchAvailable, workbenchConnect, workbenchFromFiles, workbenchFromSample */

// ---------- Workbench ----------
// Core plans and runs; this view only shows what Core wrote and hands Core the next command. Opened as a file it reads
// plans and progress files from a folder and gives the PowerShell lines to copy. Served by workbench-server.mjs on this
// machine it can also ask Core for a plan, start an offline replay run, follow the progress file and place or remove
// the stop marker. Paid and live runs always go through the existing PowerShell launcher.
// The new evaluation (app/18, OBS-002 B4-A) is a second way into the same machinery: its plans join this list, its
// runs are this view's runs, and its plates II to V are drawn by the functions below.
const WB = globalThis.ObservatoryWorkbench;
// The views that show the helper's run and follow its progress file.
const WB_VIEWS = new Set(["workbench", "new"]);
// The live plates of whichever of those views is on screen.
// all: the new evaluation's summary too (its plan button follows the helper being busy).
const wbLiveRedraw = all => (st.view === "new" ? (all ? neRefresh() : renderNewLive()) : renderWorkbenchLive());
// A redraw of the live plates leaves what is being read where it is on the screen, and the keyboard where it was. While the plates
// are made anew the page is short for a moment and the browser moves it up, and a line that appears two plates further up pushes
// everything down: after Confirm and after Start the next button was screens away. What stays: the plate that was pressed in, or
// the run's buttons, or the plate under the eyes.
function wbKeep(live, draw) {
  const a = document.activeElement, held = a && a !== live && live.contains(a) ? a : null;
  const seen = n => { const r = n ? n.getBoundingClientRect() : null; return !!r && r.bottom > 0 && r.top < window.innerHeight; };
  const buttons = () => live.querySelector(".wb-controls .wb-actions"), plateOf = n => { const p = n && n.closest(".wb-plate"); return p ? p.id : null; };
  const pressed = seen(held) ? plateOf(held) : null, row = !pressed || (buttons() && plateOf(buttons()) === pressed) ? seen(buttons()) : false;
  const under = pressed || [...live.children].filter(n => n.id && n.getBoundingClientRect().top < window.innerHeight / 2).map(n => n.id).pop();
  const like = held && !held.id ? [plateOf(held), held.tagName, held.className] : null;
  // The heading over the run's buttons, while it is in sight: what came of the run is put between the two.
  const over = row ? $(plateOf(buttons()) + "-title") : null, top = over ? over.getBoundingClientRect().top : -1, headed = top >= $("bar").offsetHeight && top < window.innerHeight;
  steady(draw, () => (row && buttons() ? (headed ? $(plateOf(buttons()) + "-title") : buttons()) : null) || (under ? $(under) : null));
  if (held && !live.contains(document.activeElement)) {
    const again = held.id ? $(held.id) : like[0] && $(like[0]) ? [...$(like[0]).querySelectorAll(like[1])].find(n => n.className === like[2]) : null;
    const to = again && !again.disabled ? again : $((plateOf(again) || (like && like[0]) || under || "") + "-title");
    if (to) to.focus({ preventScroll: true });
  }
  // The page was on its way to a plate: a redraw holds it still where it was just passing, so it sets out again.
  if (WB_WAY.id && window.performance.now() < WB_WAY.until) wbGoOn(WB_WAY.id, true);
}
// The plate the person goes on to, with its heading at the top of the page, unless it is well in sight already. The reader's
// own hand on the page (wheel, finger, key) ends the way there.
const WB_WAY = { id: null, until: 0 };
for (const type of ["wheel", "pointerdown", "touchstart", "keydown"]) window.addEventListener(type, () => { WB_WAY.id = null; }, { passive: true, capture: true });
// jump: at once, for a page that is there anew and has no way to go.
function wbGoOn(id, again, jump) {
  const sec = $(id), h = $(id + "-title"), top = h && h.getBoundingClientRect().top;
  if (!sec || !h) return;
  if (!again && !jump) { WB_WAY.id = id; WB_WAY.until = window.performance.now() + 900; }
  if (top < $("bar").offsetHeight || top > window.innerHeight * .4) window.scrollTo({ top: window.scrollY + sec.getBoundingClientRect().top - $("bar").offsetHeight, behavior: jump ? "instant" : smooth() ? "smooth" : "auto" });
  h.focus({ preventScroll: true });
}
const WB_TOKEN = (() => {
  try {
    const m = document.querySelector('meta[name="observatory-workbench"]');
    return m && location.protocol === "http:" && /^(?:127\.0\.0\.1|localhost)$/u.test(location.hostname) && /^[a-f0-9]{48}$/u.test(m.content) ? m.content : null;
  } catch { return null; }
})();
const WB_FIELDS = [["config", "wbConfig"], ["cards", "wbCards"], ["tape", "wbTape"], ["judge-prompts", "wbJudgePrompts"], ["card-id", "wbCardId"], ["out", "wbOut"]];
// Calibration's own materials, all optional: Core decides which a calibration needs and says so in the plan.
// live-student is left out on purpose: a hybrid plan needs the authorized launcher, never this page.
const WB_CAL_FIELDS = [["student-tape", "wbStudentTape"], ["expectations", "wbExpectations"], ["phase", "wbPhaseOpt"], ["probes", "wbProbes"],
  ["probe-id", "wbProbeIds"], ["diagnostic-budget-id", "wbDiagBudget"], ["checker", "wbChecker"], ["calibration", "wbCalibrationDir"]];

const wbSetupBlank = () => ({ target: "run", config: "", cards: "", tape: "", "judge-prompts": "", "card-id": "", out: "runs/premium", ...Object.fromEntries(WB_CAL_FIELDS.map(([k]) => [k, ""])) });
function wbState() {
  if (!st.wb) {
    // path: the one path of the setup's sentence that is open ("all" for every one), or null.
    st.wb = { helper: WB_TOKEN ? { hello: null, error: null } : null, suggest: null, path: null,
      setup: wbSetupBlank(),
      base: null, edits: {}, saved: null, plans: [], planSel: null, planCall: null, streams: [], streamSel: null, live: null, run: null, busy: null, error: null, timer: null, polling: false,
      formGen: 0, issued: null, dropped: false, launch: null, afterLoad: null, loadMiss: null, cfgReq: 0, loading: null, ends: new Map(),
      // The helper's receipts, by invocation id (N9-B), the time of the last run state read, and the execution opened.
      receipts: new Map(), runAt: 0, execSel: null, expiry: null };
  }
  return st.wb;
}
const workbenchAvailable = () => { const w = wbState(); return !!(w.helper || w.plans.length || w.streams.length || w.base); };

// ---------- the helper ----------
// signal: an AbortSignal, for a call the page gives up on after a while (the update check).
async function wbApi(method, path, body, signal) {
  const r = await fetch(path, { method, cache: "no-store", headers: { "x-observatory-token": WB_TOKEN, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(v.error || "http_" + r.status); e.code = v.error || "http_" + r.status; e.status = r.status; e.detail = v.detail || null; throw e; }
  return v;
}
async function workbenchConnect() {
  const w = wbState();
  if (!w.helper) return;
  try {
    w.helper.hello = await wbApi("GET", "/api/hello");
    w.run = w.helper.hello.run;
    wbNoteRun(w.run);
    w.suggest = await wbApi("GET", "/api/suggest");
    const s = w.suggest, pick = (list, re) => list.find(p => re.test(p)) || "";
    if (!w.setup.config) w.setup.config = pick(s.configs, /^examples\/premium\/config\.json$/u);
    if (!w.setup.cards) w.setup.cards = pick(s.cards, /^examples\/premium\/cards$/u);
    if (!w.setup.tape) w.setup.tape = pick(s.tapes, /^examples\/premium\/tape\.json$/u);
    if (w.setup.config) await wbLoadConfig(w.setup.config, false);
  } catch (e) { w.helper.error = e.code || "helper_unreachable"; }
  // Settings holds the environment; a helper or Core that stops work is also flagged on every view.
  if (WB_VIEWS.has(st.view)) render(); else { renderRailFoot(); renderStatus(); }
  // The update status: asked now if Settings is open, or if a replay runs (to see whether it and the checkout differ).
  verAfterHello();
  // A run that was going before this page was opened is followed at once, from whatever view.
  if (w.run && w.run.state === "running") { if (!w.live) w.live = wbLiveOf(w.run.batchId, w.run.out); wbPoll(); }
  wbHeartbeat();
}
// A helper closed while nothing runs is noticed too (OBS-002 B-1R): one light hello to 127.0.0.1 every 15 s while the
// page is in sight, and at once when it comes back into sight. Only a change redraws anything; a helper back after
// being lost before it was ever reached is connected properly.
const WB_BEAT_MS = 15000;
function wbHeartbeat() {
  const w = wbState();
  if (!w.helper || w.beat !== undefined) return;
  const look = (hello, error) => JSON.stringify([error, hello && [hello.cli, hello.plan, hello.progress, hello.commit, hello.version]]);
  const beat = async () => {
    w.beat = null;
    if (!document.hidden) {
      const before = look(w.helper.hello, w.helper.error), neverReached = !w.helper.hello, commit = w.helper.hello ? w.helper.hello.commit || null : null;
      try { w.helper.hello = await wbApi("GET", "/api/hello"); w.helper.error = null; } catch (e) {
        w.helper.error = e.code || "helper_unreachable";
        // A helper that cannot be reached takes the research context it served with it (B6-A: no old download), and
        // Core's answer to the study record (B8-A).
        rcRevoke(w.helper.error);
        rrRevoke(w.helper.error);
      }
      // A study record answer held while a plan or a run changed, or held too long, is checked again (B8-A).
      rrWatch();
      if (look(w.helper.hello, w.helper.error) !== before) {
        if (neverReached && w.helper.hello) { w.beat = setTimeout(beat, WB_BEAT_MS); workbenchConnect(); return; }
        if (WB_VIEWS.has(st.view)) wbAlert(); else { renderRailFoot(); renderStatus(); }
      }
      // Another commit under a running replay (or under open Settings) is asked about once; a replay that ended
      // takes its version difference off the page bar.
      verAfterHello(commit);
    }
    w.beat = setTimeout(beat, WB_BEAT_MS);
  };
  w.beat = setTimeout(beat, WB_BEAT_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && w.beat) { clearTimeout(w.beat); w.beat = setTimeout(beat, 0); } });
}
// Reads the chosen config (Core checks it and gives its fingerprint). From the moment a config is chosen the form is
// that config's: the last one's values, changes and saved copy go at once, and no plan is made until it is read. Each
// read carries its own number: an answer for a config that is no longer the chosen one, or overtaken by a later read,
// changes nothing. keep: the same config read again (its file changed on disk), the changes typed so far kept.
async function wbLoadConfig(path, rerender = true, keep = false) {
  const w = wbState(), req = ++w.cfgReq;
  w.base = null; w.saved = null; w.cfgError = null; w.loading = path;
  if (!keep) w.edits = {};
  wbTouch();
  if (rerender) renderWorkbench();
  let base = null, error;
  try {
    const r = await wbApi("POST", "/api/read-config", { path });
    base = r.config ? { path: r.path, asked: path, value: r.value, config: r.config, sha: r.configSha256 || null } : null;
    error = r.config ? null : "workbench_config_shape";
  } catch (e) { error = e.code || "helper_unreachable"; }
  if (req !== w.cfgReq || w.setup.config !== path) return;
  w.loading = null;
  w.base = base; w.error = null; w.cfgError = error || null;
  wbTouch();
  if (rerender) renderWorkbench();
}
// The run the helper reports, kept by plan: how each run this page saw ended (exit code, Core's summary). Each answer
// is also the helper's receipt for its child's execution, if Core named one (wbNoteReceipt, N9-B).
function wbNoteRun(r) {
  const w = wbState();
  w.runAt = Date.now();
  if (r && r.state === "exited" && r.planId) w.ends.set(r.planId, { batchId: r.batchId, out: r.out, exitCode: r.exitCode, result: r.result || null });
  wbNoteReceipt(r);
}
// Re-reads the run, the progress file and the stop marker; redraws the live plates only when something moved.
// One chain of ticks at a time: w.polling stays set from the first tick until a tick finds nothing to follow (the
// view left, the helper gone), the time a tick waits for the helper included. A redraw during a tick calls wbFollow,
// which calls this again (R07); a second chain would feed the same progress twice.
function wbPoll() {
  const w = wbState();
  if (w.polling) return;
  w.polling = true;
  const tick = async () => {
    w.timer = null;
    // A run that is going is followed from every view: the page bar says how far it has got.
    const away = !WB_VIEWS.has(st.view), going = () => !!(w.run && w.run.state === "running");
    if (!w.helper || !w.live || (away && !going())) { w.polling = false; return; }
    if (away && !wbIsRun(w.live, w.run)) w.live = wbLiveOf(w.run.batchId, w.run.out);
    try {
      await wbTick(w);
    } finally {
      w.timer = setTimeout(tick, going() && !away && !wbLost() ? 700 : 2500);
    }
  };
  w.timer = setTimeout(tick, 0);
}
// One tick: the run, this plan's progress since the last read, and the stop marker.
async function wbTick(w) {
  if (!document.hidden) {
    const before = wbSignature(), was = w.helper.error;
    try {
      w.run = await wbApi("GET", "/api/run");
      wbNoteRun(w.run);
      verSync();
      const L = w.live, q = "out=" + encodeURIComponent(L.out) + "&batch=" + encodeURIComponent(L.batchId);
      const pr = await wbApi("GET", "/api/progress?" + q + "&from=" + L.next);
      if (pr.reset) { L.reader = WB.progressReader(L.batchId); L.next = 0; }
      else if (pr.exists && pr.text) { L.reader.feed(pr.text); L.next = pr.next; }
      L.exists = pr.exists;
      L.stop = (await wbApi("GET", "/api/stop?" + q)).exists;
      L.state = L.reader.state();
      w.helper.error = null;
    } catch (e) { w.helper.error = e.code || "helper_unreachable"; }
    if (wbSignature() !== before && WB_VIEWS.has(st.view)) wbWhenFree("live", wbLiveRedraw);
    // A helper lost in the middle of a run is said at once, in the bar too; the light hello finds it lost already and says nothing.
    if (w.helper.error !== was && WB_VIEWS.has(st.view)) wbAlert(); else renderStatus();
    if (w.helper.error !== was) renderRailFoot();
  }
}
// The helper has stopped answering (its window was closed, or it ended): what the page shows of a run is the last it saw.
const wbLost = () => { const w = st.wb; return !!(w && w.helper && w.helper.error === "helper_unreachable"); };
const wbIsRun = (x, r) => !!(x && r && x.batchId === r.batchId && x.out === r.out);
const wbLiveOf = (batchId, out) => ({ batchId, out, reader: WB.progressReader(batchId), next: 0, state: null, stop: false, exists: false });
// The helper's run that no plan of this page started: the page was read again, or closed and opened, while it was going. It is
// shown by what the helper says of it and by its progress file, and can be stopped; going on with it takes a plan, as always.
function wbStray() {
  const w = st.wb, r = w && w.helper && w.run;
  if (!r || !r.batchId || !r.out || (r.state !== "running" && r.state !== "exited")) return null;
  return w.plans.some(e => e.source === "helper" && (e.planId === r.planId || wbSameRun(r, e.plan))) ? null : r;
}
// The attribution as the page reads it (R02): an answer whose records change from valid to invalid at the same length
// changes what is drawn, so the signature holds the strict reading, not the raw one.
const wbSignature = () => { const w = wbState(), L = w.live, a = w.run && w.run.attribution ? wbAttribution(w.run.attribution) : null, rs = a ? a.records : [];
  return JSON.stringify([w.run && [w.run.state, w.run.exitCode, w.run.pid, w.run.invocationId], a && [a.status, rs.length, rs.length ? rs[0].runId : null, rs.length ? rs[rs.length - 1].runId : null],
    L && [L.next, L.stop, L.exists], w.helper && w.helper.error,
    // Whether a receipt may be called current changes with time alone (R01): a read that comes back after the last one
    // grew too old redraws too.
    wbLiveNow().id]); };
// The progress the live plates follow: the selected plan's batch, in the output folder its command names.
function wbFollow(plan) {
  const w = wbState(), stray = plan || wbPicked() ? null : wbStray();
  if (!w.helper || (!stray && (!plan || !plan.batchId))) return;
  const out = stray ? stray.out : wbOutOf(plan), batchId = stray ? stray.batchId : plan.batchId;
  // The same run followed again (back from another view, GPT's second review, R07): the polling stopped while away, so it
  // starts again; wbPoll does nothing while it is still going.
  if (wbIsRun(w.live, { batchId, out })) { wbPoll(); return; }
  w.live = wbLiveOf(batchId, out);
  wbPoll();
}
const wbOutOf = plan => { const a = plan.command.argv, i = a.indexOf("--out"); return i >= 0 ? a[i + 1] : "runs/premium"; };

// ---------- files and the sample ----------
// A plan, a progress stream or a premium config from a folder. Anything else is left to the other readers.
async function readWorkbenchFile(f, path, found) {
  if (/(?:^|\/)progress\/[^/]+\.jsonl$/u.test(path)) {
    try { found.streams.push({ path, batchId: path.split("/").pop().replace(/\.jsonl$/u, ""), text: await f.text() }); } catch { found.errors.push({ code: "unreadable_file", detail: path }); }
    return true;
  }
  if (!/\.json$/iu.test(path) || f.size > 64 * 1024 * 1024) return false;
  let text;
  try { text = await f.text(); } catch { return false; }
  if (!text.includes("tutorbench.premium-plan") && !/config/iu.test(path.split("/").pop())) return false;
  let v;
  try { v = JSON.parse(text.replace(/^\uFEFF/u, "")); } catch { return false; }
  const r = WB.readPlan(v, path);
  if (r) { if (r.plan) found.plans.push({ path, plan: r.plan, source: "file", coreVerified: null }); else found.errors.push(r.error); return true; }
  const c = WB.readConfig(v);
  if (c) { found.configs.push({ path, value: v, config: c }); return true; }
  return false;
}
function workbenchFromFiles(found) {
  const w = wbState();
  w.plans = [...w.plans.filter(p => p.source === "helper"), ...found.plans];
  w.streams = found.streams;
  // The sample's setup, and what was drafted from it, go with the sample: nothing of it stands in a folder of one's own.
  if (w.base && w.base.sample) {
    w.base = null; w.setup = wbSetupBlank(); w.edits = {}; w.saved = null;
    if (st.ne) st.ne.quick = st.ne.full = null;
  }
  // Every config read, for the new evaluation's choice; the workbench's form starts from the first.
  w.configs = found.configs;
  if (!w.helper && found.configs.length) { const c = found.configs[0]; w.base = c; w.setup.config = c.path; w.edits = {}; }
  w.planSel = null; w.streamSel = null;
  return found.errors;
}
function workbenchFromSample() {
  const w = wbState(), s = globalThis.OBSERVATORY_WORKBENCH_SAMPLE;
  if (!s) return [];
  const errors = [];
  const plans = [];
  for (const p of s.plans) { const r = WB.readPlan(p.value, p.path); if (r && r.plan) plans.push({ path: p.path, plan: r.plan, source: "sample", coreVerified: null }); else if (r) errors.push(r.error); }
  w.plans = [...w.plans.filter(p => p.source === "helper"), ...plans];
  w.streams = s.progress.map(p => ({ path: p.path, batchId: p.path.split("/").pop().replace(/\.jsonl$/u, ""), text: p.text }));
  w.streamSel = null;
  if (!w.helper && s.config) {
    w.base = { path: s.config.path, value: s.config.value, config: WB.readConfig(s.config.value), sample: true };
    const a = plans.length ? plans[0].plan.command.argv : [];
    const arg = k => { const i = a.indexOf("--" + k); return i >= 0 ? a[i + 1] : ""; };
    Object.assign(w.setup, { config: s.config.path, cards: arg("cards"), tape: arg("tape"), out: arg("out") || "runs/premium" });
  }
  // The newest plan that is not blocked is the one on screen; the blocked one stays one pick away.
  const ok = plans.map((p, i) => [p, i]).filter(([p]) => p.plan.status !== "blocked").pop();
  w.planSel = ok ? w.plans.indexOf(ok[0]) : null;
  return errors;
}
// A progress file chosen by itself (from Find, or the file picker on Plate IV), else null.
function wbPicked() {
  const w = wbState();
  return w.streamSel != null && w.streams[w.streamSel] ? w.streams[w.streamSel] : null;
}
function wbCurrent() {
  const w = wbState();
  // With a progress file chosen, the plan is its own batch's (the chosen one if it is, else the newest), or none:
  // never the plan of another batch.
  const picked = wbPicked();
  if (picked) {
    if (w.plans[w.planSel] && w.plans[w.planSel].plan.batchId === picked.batchId) return w.plans[w.planSel];
    const i = w.plans.map(p => p.plan.batchId).lastIndexOf(picked.batchId);
    return i >= 0 ? w.plans[i] : null;
  }
  if (!w.plans.length || (w.seeRun && wbStray())) return null;
  const i = w.planSel == null || !w.plans[w.planSel] ? w.plans.length - 1 : w.planSel;
  return w.plans[i];
}
// The stream for a plan: the file chosen by itself, else the live one when the helper follows it, else the first loaded
// file for the same batch.
// A run, a live progress file and a plan belong together only when both the output folder and the batch id are the
// same (OBS-002 B4-C R03): two folders can hold batches of one id. A plan the helper made is followed live only; a
// loaded file of the same batch id may come from another folder, so it stands for such a plan only when chosen by hand.
const wbSameRun = (x, plan) => !!(x && plan && x.batchId === plan.batchId && x.out === wbOutOf(plan));
function wbStream(plan) {
  const w = wbState(), picked = wbPicked();
  if (picked) {
    if (!picked.state) picked.state = WB.readProgress(picked.text, picked.batchId);
    return { live: false, path: picked.path, state: picked.state, exists: true };
  }
  if (w.live && (plan ? wbSameRun(w.live, plan) : wbIsRun(w.live, wbStray()))) return { live: true, path: w.live.out + "/progress/" + w.live.batchId + ".jsonl", state: w.live.state, exists: w.live.exists };
  if (plan && w.helper && w.plans.some(p => p.plan === plan && p.source === "helper")) return null;
  const f = w.streams.find(s => plan && s.batchId === plan.batchId) || (!plan ? w.streams[0] : null);
  if (!f) return null;
  if (!f.state) f.state = WB.readProgress(f.text, f.batchId);
  return { live: false, path: f.path, state: f.state, exists: true };
}

// ---------- shared pieces ----------
const wbDot = " · ";
// The title asks what the plate answers; the batch it is about stands under it, small, as its number.
function wbHead(n, kindKey, title, extra, id) {
  return el("header", { class: "plate-head" }, el("div", { class: "title" },
    plateNo(roman(n), t(kindKey)),
    el("h2", { id: "wb-" + n + "-title", tabindex: "-1", text: title }), id ? el("p", { class: "plate-id mono", text: id, hidden: st.view === "workbench" && id === wbLead() }) : null), extra || null);
}
// The batch the page is about stands once, under its title; a plate names one only when it is about another.
const wbLead = () => { const p = wbPicked(), e = wbCurrent(), w = wbState(); return (p && p.batchId) || (e && e.plan.batchId) || (w.base && w.base.config.batchId) || null; };
function wbSection(n) { return el("section", { class: "sec wb-plate", id: "wb-" + n, "aria-labelledby": "wb-" + n + "-title" }); }
async function wbCopy(btn, text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { /* use the fallback */ }
  if (!ok) {
    const ta = el("textarea", { class: "copy-buffer", readonly: true, "aria-hidden": "true" });
    ta.value = text; document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  const label = btn.textContent, words = btn.closest(".wb-cmd, .ver-cmd, .start-cmd, .set-copy"), took = ok && words && words.querySelector("code, pre, .wb-cmd-v");
  btn.textContent = ok ? t("wbCopied") : t("linkCopyFailed");
  // What was taken lights up for a moment, so it is seen, and not only said, which words they were.
  if (took) { took.classList.remove("took"); void took.offsetWidth; took.classList.add("took"); setTimeout(() => took.classList.remove("took"), 1400); }
  setTimeout(() => { btn.textContent = label; }, 1400);
}
// A command on its own line, selectable, with a copy button. Shown even where a button can run it: the page and the
// command line stay equivalent.
function wbCmd(label, text, opts) {
  const o = opts || {};
  if (!text) return el("div", { class: "wb-cmd none" }, el("span", { class: "wb-cmd-k", text: label }), el("span", { class: "small faint", text: o.none || t("wbCmdNone") }));
  return el("div", { class: "wb-cmd" + (o.cls ? " " + o.cls : "") },
    el("span", { class: "wb-cmd-k", text: label, "data-tip": o.tip || null }),
    typed(text),
    el("button", { type: "button", class: "btn-quiet wb-copy", onclick: e => wbCopy(e.currentTarget, text) }, t("wbCopy")),
    // Where there is room beside the paper, what the command does stands there in words (look.css); it is the label's tip too.
    o.tip ? el("p", { class: "wb-cmd-why small", "aria-hidden": "true", text: o.tip }) : null);
}
// Typed on a strip of paper, an option to a line; pointed at, it says what the option is for. A press anywhere copies it all.
function typed(text) {
  const parts = text.replace(/; /gu, ";\n").split(/(?= '--)|\n/u), paper = el("code", { class: "wb-cmd-v mono" }, parts.flatMap((x, i) => {
    const m = /^( '--([a-z-]+)')( '.*')?$/u.exec(x), tip = m && T[st.lang]["arg_" + m[2]] || null;
    // A long name stays whole in one line; what does not fit goes from its middle, never from its end.
    const long = m && m[3] && m[3].length > 26 ? [m[1], el("span", { class: "tvs" }, el("span", { class: "tv" }, m[3].slice(0, -22)), el("span", { class: "tv-end" }, m[3].slice(-22)))] : [x];
    return [i && !x.startsWith(" ") ? " " : null, el("span", { class: "typed-part" + (m ? " arg" : ""), "data-tip": tip ? tip + (m[3] ? "\n" + m[3].trim().slice(1, -1) : "") : null }, long)];
  }));
  paper.addEventListener("click", () => { if (!String(window.getSelection() || "")) paper.parentElement.querySelector(".wb-copy")?.click(); });
  return paper;
}
const wbCode = (c, name) => el("span", { class: "wb-code", "data-tip": c.code + (c.stage ? wbDot + c.stage : "") }, name || code(c.code));
const wbUsd = x => (x == null ? "—" : x === 0 ? "$0" : x < 0.01 ? "$" + x.toFixed(5) : x < 1 ? "$" + x.toFixed(4) : "$" + x.toFixed(2));
function wbBusy(kind, fn) {
  const w = wbState();
  if (w.busy) return;
  w.busy = kind; w.error = null; w.errorDetail = null;
  wbLiveRedraw(true); wbSetupActions();
  Promise.resolve().then(fn).catch(e => { w.error = e.code || "helper_unreachable"; w.errorDetail = e.detail || null; })
    .finally(() => { w.busy = null; wbLiveRedraw(true); wbSetupActions(); });
}

// ---------- the view ----------
function renderWorkbench() {
  const box = $("workbench");
  if (!box) return;
  clear(box);
  wbState();
  wbHoldRedraws(box);
  // The view's name is in the rail and the page bar, and the environment in Settings: the plates start at once, after
  // a line that appears only when something stops work (OBS-002 B-1R).
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }), el("div", { class: "wb-mast" }, leadTitle("wb-lead", "wbLead"), el("p", { class: "plate-id mono", id: "wb-batch" })), wbSetup(), el("div", { id: "wb-live", class: "wb-live" }));
  renderWorkbenchLive();
}
function renderWorkbenchLive() {
  const live = $("wb-live");
  if (!live) return;
  const entry = wbCurrent(), plan = entry ? entry.plan : null;
  wbFollow(plan);
  const lead = wbLead(), name = $("wb-batch");
  if (name) { name.textContent = lead || ""; name.hidden = !lead; for (const n of document.querySelectorAll("#wb-1 .plate-id")) n.hidden = n.textContent === lead; }
  // Nothing planned and nothing running: one sheet says what comes next, instead of three that are empty.
  const stray = !plan && !wbPicked() ? wbStray() : null, bare = !plan && !wbStream(null);
  // A run going on without a plan of this page comes before the empty sheet for one.
  const plates = () => (stray ? [wbProgressPlate(null, { stray }), wbPlanPlate(null)] : [wbPlanPlate(entry), bare ? null : wbMoneyPlate(plan), bare ? null : wbProgressPlate(plan)]);
  wbKeep(live, () => clear(live).append(...[...plates(), wbByHand(entry)].filter(Boolean)));
  wbAlert();
}
// What stops work here (the helper lost, a Core without the plan or progress contract), above the plates, with the way
// to the details. Quiet otherwise. The page bar and the Settings entry say it too, on every view.
function wbAlert() {
  const box = $("wb-alert");
  if (!box) return;
  const issues = envIssues();
  clear(box);
  if (issues.length) box.append(el("div", { class: "wb-alert", role: "status" }, el("strong", { text: t("wbAlertTitle") }), el("span", { text: issues.join(" · ") }),
    el("button", { type: "button", class: "btn-quiet", onclick: () => openSettings() }, t("settings"))));
  renderRailFoot();
  renderStatus();
}
// ---------- Plate I: setup ----------
function wbSetup() {
  const w = wbState(), s = w.setup;
  const sec = wbSection(1);
  sec.append(wbHead(1, "wbKindSetup", t("wbQ_setup"), null, w.base ? w.base.config.batchId : w.loading || (w.cfgError && w.setup.config) || t("wbSetupTitle")));
  const list = (id, items) => el("datalist", { id }, ...(items || []).map(v => el("option", { value: v })));
  const sug = w.suggest || {};
  const lists = { config: sug.configs, cards: sug.cards, tape: sug.tapes, "judge-prompts": sug.judgePrompts, "student-tape": sug.tapes };
  const target = el("div", { class: "wb-target", role: "radiogroup", "aria-label": t("wbTarget") },
    ...["run", "calibrate"].map(v => el("label", { class: "wb-seg" + (s.target === v ? " on" : "") },
      el("input", { type: "radio", name: "wb-target", value: v, checked: s.target === v, onchange: () => { s.target = v; wbTouch(); renderWorkbench(); } }), t("wbTarget_" + v))));
  // The materials read as one sentence; each word in it opens its own path below, and the last word opens them all.
  const say = el("div", { id: "wb-say" }), mats = el("div", { class: "wb-mats", id: "wb-mats", onkeydown: e => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    const f = e.target.closest(".wb-field");
    if (!f || w.path === "all") return;
    e.preventDefault(); if (e.key === "Escape") e.target.value = s[f.dataset.path] || ""; e.target.blur(); wbOpenPath(null);
    const word = document.querySelector('#wb-say [data-path="' + f.dataset.path + '"]');
    if (word) word.focus();
  } });
  const field = (k, label, optional) => {
    const id = "wb-f-" + k;
    mats.append(el("label", { class: "wb-field", for: id, "data-path": k }, el("span", { class: "wb-field-k", text: t(label) }),
      el("input", { id, type: "text", class: "mono", value: s[k] || "", spellcheck: "false", autocomplete: "off", list: lists[k] ? id + "-list" : null,
        placeholder: k === "probe-id" ? t("wbProbeIdsHint") : optional ? t("wbOptional") : null,
        // A key typed is a change already: the confirmation goes at once, not when the field is left.
        oninput: wbTyping,
        onchange: e => {
          s[k] = e.target.value.trim(); wbTouch();
          if (k === "config" && w.helper && s[k]) wbLoadConfig(s[k]);
          else if (k === "config" && !s[k]) { w.cfgReq++; w.loading = null; w.cfgError = null; w.base = null; w.edits = {}; w.saved = null; renderWorkbench(); }
          else { wbSetupActions(); wbSay(); renderWorkbenchLive(); }
        } }),
      lists[k] ? list(id + "-list", lists[k]) : null));
  };
  for (const [k, label] of WB_FIELDS) field(k, label, k === "judge-prompts" || k === "card-id");
  if (s.target === "calibrate") for (const [k, label] of WB_CAL_FIELDS) field(k, label, true);
  const vars = w.base ? wbVariables(w.base) : w.cfgError ? el("p", { class: "small wb-err wb-cfg-no", role: "status", text: wbConfigSay(w.cfgError, s.config) }) : el("p", { class: "small faint wb-vars-empty", text: w.loading ? t("wbConfigReading", { p: w.loading }) : w.helper ? t("wbVarsEmptyHelper") : t("wbVarsEmptyFile") });
  sec.append(target, say, mats, el("div", { class: "wb-col" }, el("h3", { text: t("wbVariables") }), vars));
  sec.append(el("div", { id: "wb-setup-actions", class: "wb-actions-box" }));
  wbSay(say, mats);
  setTimeout(wbSetupActions, 0);
  return sec;
}
// "With the configuration …, evaluate the cards in …": a word for each path, written short (the whole path on hover); a
// path that is missing asks for itself. What may be added stands in a small line under the sentence until it is there.
const wbShort = v => { const x = v.replace(/\\/gu, "/").replace(/\/+$/u, "").split("/"); return x.length > 1 ? x.slice(-2).join("/") : v; };
function wbSay(box, fields) {
  const say = box || $("wb-say"), mats = fields || $("wb-mats"), w = wbState(), s = w.setup;
  if (!say || !mats) return;
  const cal = s.target === "calibrate", held = say.contains(document.activeElement) ? document.activeElement.dataset.path : null;
  const word = (k, text, cls) => el("button", { type: "button", class: "wb-word" + (cls ? " " + cls : ""), "data-path": k, "aria-expanded": String(w.path === k), "aria-controls": "wb-mats",
    "data-tip": s[k] || null, onclick: () => wbOpenPath(w.path === k ? null : k) }, text);
  const of = k => (s[k] ? word(k, k === "config" && w.base ? w.base.config.batchId || wbShort(s[k]) : k === "card-id" ? s[k] : wbShort(s[k])) : word(k, t("wbAsk_" + k), "ask"));
  const parts = [t(cal ? "wbSayCal" : s["card-id"] ? "wbSayOne" : "wbSayRun"), s["judge-prompts"] ? t("wbSayPrompts") : null, t("wbSayTape")].filter(Boolean).join(t("wbSayComma")) + t("wbSayStop");
  const more = [["judge-prompts", "wbJudgePrompts"], ...(cal ? WB_CAL_FIELDS : [["card-id", "wbCardId"]])];
  const set = cal ? more.filter(([k]) => s[k] && k !== "judge-prompts") : [], open = more.filter(([k]) => !s[k]);
  clear(say);
  say.append(el("p", { class: "wb-say" }, ...parts.split(/(\{[a-z-]+\})/u).filter(Boolean).map(x => (x[0] === "{" ? of(x.slice(1, -1)) : x))));
  if (set.length) say.append(el("p", { class: "wb-more small" }, el("span", { class: "faint", text: t("wbCalMaterials") }), ...set.map(([k, label]) => word(k, t(label) + " " + wbShort(s[k])))));
  say.append(el("p", { class: "wb-more small" }, open.length ? el("span", { class: "faint", text: t("wbSayMore") }) : null, ...open.map(([k, label]) => word(k, t(label))), word("all", t(w.path === "all" ? "wbPathsLess" : "wbPathsAll"), "all")));
  mats.hidden = !w.path;
  for (const f of mats.querySelectorAll(".wb-field")) f.hidden = w.path !== "all" && f.dataset.path !== w.path;
  mats.classList.toggle("all", w.path === "all");
  if (held) { const b = say.querySelector('[data-path="' + held + '"]'); if (b) b.focus({ preventScroll: true }); }
}
function wbOpenPath(k) {
  const w = wbState();
  w.path = k; wbSay();
  const f = k && k !== "all" ? $("wb-f-" + k) : null;
  if (f) { f.focus({ preventScroll: true }); f.select(); }
}
// The variables people change between runs; everything else in the config stays as it is.
function wbVariables(base) {
  const w = wbState(), c = base.config, e = w.edits;
  const val = k => (e[k] !== undefined ? e[k] : c[k]);
  const onEdit = (k, v) => { if (v === undefined || JSON.stringify(v) === JSON.stringify(c[k])) delete e[k]; else e[k] = v; w.saved = null; wbTouch(); wbSetupActions(); renderWorkbenchLive(); };
  const num = (k, step, label, tip) => el("label", { class: "wb-field small-field", for: "wb-v-" + k }, el("span", { class: "wb-field-k", text: label, "data-tip": tip || null }),
    el("input", { id: "wb-v-" + k, type: "number", min: "0", step, value: val(k) ?? "", placeholder: " ", inputmode: "decimal",
      oninput: ev => { const x = ev.target.value === "" ? null : Number(ev.target.value); onEdit(k, x === null && c[k] === null ? undefined : Number.isFinite(x) ? x : c[k]); } }));
  const box = el("div", { class: "wb-vars" });
  box.append(el("label", { class: "wb-field", for: "wb-v-batch" }, el("span", { class: "wb-field-k", text: t("wbBatchId"), "data-tip": t("wbBatchIdTip") }),
    el("input", { id: "wb-v-batch", type: "text", class: "mono", value: val("batchId"), placeholder: " ", spellcheck: "false", oninput: ev => onEdit("batchId", ev.target.value.trim()) })));
  const langs = val("languages");
  box.append(el("div", { class: "wb-field" }, el("span", { class: "wb-field-k", text: t("wbLanguages") }),
    // Each language by its own name only (UX-01); the config keeps its code.
    el("div", { class: "wb-checks" }, ...[["en", "English"], ["zh-CN", "中文"]].map(([l, name]) => el("label", { class: "wb-check" },
      el("input", { type: "checkbox", value: l, checked: langs.includes(l), onchange: ev => { const cur = val("languages"); onEdit("languages", ev.target.checked ? [...cur, l] : cur.filter(x => x !== l)); } }),
      name)))));
  box.append(el("div", { class: "wb-nums" }, num("repeats", "1", t("wbRepeats")), num("budgetUsd", "0.01", t("wbBudget"), t("wbBudgetTip")),
    num("reserveUsd", "0.01", t("wbReserve"), t("wbReserveTip")), num("hardCapUsd", "0.01", t("wbHardCap"), t("wbHardCapTip"))));
  const allIds = c.tutors.map(x => x.id);
  const chosen = e.tutors ?? allIds;
  box.append(el("div", { class: "wb-field" }, el("span", { class: "wb-field-k", text: t("wbTutors") }),
    el("div", { class: "wb-checks col" }, ...c.tutors.map(m => el("label", { class: "wb-check" },
      el("input", { type: "checkbox", checked: chosen.includes(m.id), onchange: ev => { const cur = e.tutors ?? allIds, next = ev.target.checked ? allIds.filter(x => cur.includes(x) || x === m.id) : cur.filter(x => x !== m.id); onEdit("tutors", JSON.stringify(next) === JSON.stringify(allIds) ? undefined : next); } }),
      el("span", { class: "mono", text: m.id }), el("span", { class: "faint small", text: [m.label, m.provider + "/" + m.model].filter(Boolean).join(wbDot) }))))));
  const comma = st.lang === "zh" ? "、" : ", ";
  box.append(ident([[t("wbStudent"), c.student ? c.student.id + wbDot + c.student.model : "—", "mono"],
    [t("wbJudges"), el("span", { "data-tip": [...c.judges, ...c.alternates].map(j => judgeName(j.id) + colon() + [j.id, j.model].filter(Boolean).join(wbDot)).join("\n") },
      c.judges.map(j => judgeShort(j.id)).join(comma) + (c.alternates.length ? " + " + c.alternates.map(j => judgeShort(j.id)).join(comma) : ""))]]));
  return box;
}
// A key typed into a field of the form (before the field is left): the plans no longer stand for the form, and the
// plates say so the first time; the field keeps its caret.
function wbTyping() {
  const e = wbCurrent(), shown = !!(e && (e.confirm || !wbGate(e)));
  wbTouch();
  if (shown) wbWhenFree("live", renderWorkbenchLive);
}
// What the form changed, the config that will be planned, and the plan command: refreshed in place while typing.
// A redraw replaces buttons. One that lands between a press and its release (a poll, or a field's change event on
// blur) would swallow the click, so while a pointer is down on the workbench redraws wait for its release.
const wbHeld = { down: false, pending: new Map() };
function wbWhenFree(key, fn) { if (wbHeld.down) wbHeld.pending.set(key, fn); else fn(); }
function wbHoldRedraws(box) {
  if (box.dataset.hold) return;
  box.dataset.hold = "1";
  box.addEventListener("pointerdown", () => { wbHeld.down = true; });
  const release = () => setTimeout(() => {
    if (!wbHeld.down) return;
    wbHeld.down = false;
    const fns = [...wbHeld.pending.values()];
    wbHeld.pending.clear();
    for (const fn of fns) fn();
  }, 0);
  document.addEventListener("pointerup", release);
  document.addEventListener("pointercancel", release);
}
function wbSetupActions() {
  if (wbHeld.down) { wbHeld.pending.set("setup", wbSetupActions); return; }
  const box = $("wb-setup-actions");
  if (!box) return;
  const w = wbState(), s = w.setup;
  const edited = w.base ? WB.editConfig(w.base.value, wbEditsFor(w)) : null;
  const changed = edited ? edited.changed : [];
  const cfgPath = changed.length ? (w.saved ? w.saved.path : "runs/workbench/configs/" + (edited.config.batchId || "config") + ".json") : s.config;
  const out = "runs/workbench/plans/" + ((edited && edited.config.batchId) || "plan") + ".plan.json";
  const argv = WB.planArgv(s.target, wbOptions(cfgPath), out);
  const ps = WB.psLine(argv);
  clear(box);
  if (changed.length) box.append(el("p", { class: "wb-changed small" }, el("span", { class: "faint", text: t("wbChanged") }), " ", listText(changed.map(k => t("wbField_" + k))),
    w.saved ? el("span", { class: "faint", text: wbDot + w.saved.path }) : null));
  const cmd = wbCmd(t("wbPlanCmd"), ps ? "New-Item -ItemType Directory -Force -Path 'runs/workbench/plans' | Out-Null; " + ps : null, { tip: t("wbPlanCmdTip") });
  const row = el("div", { class: "wb-actions" });
  if (w.helper) {
    row.append(el("button", { type: "button", class: "btn-primary", disabled: !!w.busy || !!w.loading || !s.config || !s.cards || !s.tape || !(w.helper && w.helper.hello && w.helper.hello.plan),
      onclick: () => wbBusy("plan", wbMakePlan) }, w.busy === "plan" ? t("wbPlanning") : t("wbMakePlan")));
  } else if (changed.length) {
    row.append(el("button", { type: "button", class: "btn-quiet", onclick: () => wbDownload(edited.config) }, t("wbDownloadConfig", { p: cfgPath })));
  }
  if (w.error && w.errorFrom !== "ne") row.append(el("span", { class: "wb-err small", text: wbErrorSay() }));
  if (w.dropped && !w.busy) row.append(el("span", { class: "small faint wb-dropped", text: t("wbLateDropped") }));
  // Where a button does it, the button comes first, and the same step as a line to copy is folded under it.
  const fold = w.helper ? techDetails("wb-plan-cmd", cmd) : null;
  if (fold) fold.querySelector("summary").textContent = t("neCmdShow");
  box.append(...[fold ? null : cmd, row.childNodes.length ? row : null, fold].filter(Boolean));
}
const wbEditsFor = w => { const e = { ...w.edits }; if (e.batchId === "") delete e.batchId; return e; };
function wbOptions(configPath) {
  const s = wbState().setup;
  const cal = s.target !== "calibrate" ? [] : WB_CAL_FIELDS.flatMap(([k]) =>
    (k === "probe-id" ? String(s[k] || "").split(/[\s,]+/u).filter(Boolean).map(v => [k, v]) : [[k, s[k]]]));
  return [["config", configPath], ["cards", s.cards], ["tape", s.tape], ["judge-prompts", s["judge-prompts"]], ["card-id", s["card-id"]], ...cal, ["out", s.out || "runs/premium"]];
}
function wbDownload(config) {
  const blob = new Blob([JSON.stringify(config, null, 2) + "\n"], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: (config.batchId || "config") + ".json" });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function wbMakePlan() {
  const w = wbState();
  // Never from the last config while the chosen one is being read, nor from a config read for another choice.
  if (w.loading || (w.base && w.base.asked !== w.setup.config)) { w.error = "config_reading"; return; }
  const edited = w.base ? WB.editConfig(w.base.value, wbEditsFor(w)) : null;
  const write = edited && edited.changed.length ? JSON.parse(JSON.stringify(edited.config)) : null;
  // The form as it was pressed, frozen before anything is awaited (R05): its generation, target, options and the config
  // to write. An edit while the fingerprint below is worked out drops this press; nothing is sent for it.
  const snap = wbSnap(w.setup.target, wbOptions, write, w.setup.config);
  // What the page shows, to hold Core's plan against: the config's fingerprint as Core gave it when it was read, or of
  // the edited config exactly as the helper writes it. None (not worked out) holds the plan back (wbUnheld).
  const expect = { configSha: write ? await wbSha(JSON.stringify(write, null, 2) + "\n") : (w.base && w.base.sha) || null, cards: null };
  const ans = await wbRequestPlan(snap);
  if (!ans) return;
  if (ans.saved) w.saved = { path: ans.saved.path, gen: ans.gen };
  const entry = wbTakePlan(ans, t("wbPlanFromHelper", { n: w.plans.filter(p => p.source === "helper").length + 1 }), { from: "workbench", expect });
  if (entry) { w.planSel = w.plans.length - 1; w.streamSel = null; setTimeout(() => { if (st.view === "workbench") wbGoOn("wb-2"); }, 0); }
}
// SHA-256 of a text as Core writes it (sha256:<hex>), or null where the browser cannot work it out.
async function wbSha(text) {
  try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return "sha256:" + [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
  catch { return null; }
}
// The workbench's form as it stands now, as the run request names it: { target, options }, or null while an edited
// config has not been written for this very form (a plan of it would be needed first anyway).
function wbFormNow() {
  const w = wbState(), s = w.setup;
  const edited = w.base ? WB.editConfig(w.base.value, wbEditsFor(w)) : null;
  const cfg = edited && edited.changed.length ? (w.saved && w.saved.gen === w.formGen ? w.saved.path : null) : s.config;
  return cfg ? { target: s.target, options: wbOptions(cfg) } : null;
}

// ---------- one plan, one confirmation, one start (OBS-002 B4-C, with the helper of B4-B) ----------
// The helper runs only the newest plan it made, once: writing a config or planning again drops it, starting it uses it
// up, and the start must name the same target and options as the plan request, read from the form at that moment
// (tools/premium-dashboard/B4-CORE.zh-CN.md). Both ways in, this workbench and the new evaluation (app/18), keep one
// rule on top of that:
//  - a plan can be confirmed only when Core verified it (coreVerified true), the helper can run it (canRun true), it is
//    the newest plan this page was given, and no form that makes plans has changed since it was asked for;
//  - any edit of such a form, and a switch between the quick test and the full evaluation, withdraws every confirmation;
//  - a plan answer that arrives after such an edit is dropped, never shown as the plan of the form;
//  - a start uses the plan up on this page before the request leaves, whatever the answer; resuming after a stop is a
//    new plan and a new confirmation;
//  - a refused start, and a run the child process refused (materials or ledger changed), are said as such and never
//    retried by the page.
function wbTouch() {
  const w = wbState();
  w.formGen++;
  for (const p of w.plans) { p.confirm = null; p.ticks = null; }
}
// Why this plan cannot be confirmed here, or null when it can.
function wbGate(entry) {
  const w = wbState();
  if (!entry || !w.helper || entry.source !== "helper") return "file";
  if (entry.used) return "used";
  // One run at a time per helper (B9-A): a TutorEval run this page follows holds Premium's start until it ends.
  if (teActive()) return "te_busy";
  if (entry.coreVerified !== true) return "unverified";
  if (entry.canRun !== true) return "cannot";
  // A plan asked for to continue a stopped run continues that run or nothing (the final close of UX-02): the same
  // batch in the same output folder, the same research identity, and a ledger that still holds what the run did.
  const broke = wbResumeBreaks(entry);
  if (broke.length) return "resume_" + broke[0].what;
  // A plan made from an imported spec (OBS-002 B5-B, app/19): never for an earlier text, never of another batch.
  const spec = spGate(entry);
  if (spec) return spec;
  if (wbUnheld(entry).length) return "unheld";
  if (wbDiffers(entry).length) return "differs";
  if (entry.gen !== w.formGen) return "changed";
  if (!entry.planId || entry.planId !== w.issued) return "replaced";
  return null;
}
const wbConfirmed = entry => !wbGate(entry) && !!entry.confirm && entry.confirm.gen === wbState().formGen;
// Where Core's plan used other materials than the page showed when it asked (a file changed on disk between the read
// and the plan): the config by Core's own fingerprint (configSha256), never by JSON written again; the cards by id,
// version and content hash. [{ what, shown, planned }], empty when they agree or the page showed nothing to hold.
function wbDiffers(entry) {
  const x = entry && entry.expect, plan = entry && entry.plan, out = [];
  if (!x || !plan) return out;
  if (x.configSha && plan.configSha256 && x.configSha !== plan.configSha256) out.push({ what: "config", shown: x.configSha, planned: plan.configSha256 });
  const key = c => c.id + "@" + c.version + "#" + c.contentHash;
  if (x.cards) {
    const a = x.cards.map(key).sort(), b = plan.cards.map(key).sort();
    if (a.join("|") !== b.join("|")) out.push({ what: "cards", shown: x.cards, planned: plan.cards });
  }
  return out;
}
// What of Core's plan the page cannot hold to what it showed (R05): its own config fingerprint not worked out (or the
// browser cannot), none from Core, or, where the page showed Core's cards (the new evaluation), not those. A plan held
// to nothing is never confirmed: ["config" | "core" | "cards"], empty when every fingerprint is there.
function wbUnheld(entry) {
  const x = entry && entry.expect, plan = entry && entry.plan, out = [];
  if (!plan) return out;
  if (!x || !x.configSha) out.push("config");
  if (!plan.configSha256) out.push("core");
  if (x && x.needCards && !x.cards) out.push("cards");
  return out;
}
function wbConfirm(entry) { if (!wbGate(entry)) entry.confirm = { gen: wbState().formGen, at: Date.now() }; }
// What in the plan keeps the helper from running it, as far as the plan says (Core's confirmation is the helper's).
function wbCannotWhy(plan, named) {
  const why = [];
  if (plan.status === "blocked" && !named) why.push(t("wbWhyBlocked"));
  if (plan.mode !== "offline_replay") why.push(t("wbWhyMode"));
  if (plan.command.executionRequiresAuthorization) why.push(t("wbRunAuth"));
  if (plan.ledger.status === "unavailable") why.push(t("wbWhyLedger"));
  if (plan.unchecked.some(u => u.code === "external_checker")) why.push(t("wbWhyChecker"));
  return why.length ? why.join(wbDot) : named ? "" : t("wbWhyNone");
}
const wbGateWord = (entry, gate) => (gate === "cannot" ? t("wbGate_cannot", { w: wbCannotWhy(entry.plan) }) : t("wbGate_" + gate));
// One form as it was when its plan was asked for, frozen before anything is awaited (GPT's second review, R05): the
// form's generation, the run target, the options (the config's place left open, since the helper names an edited
// config's file only once it writes it) and the config to write, if it was edited.
const WB_CFG = "\u0000config";
function wbSnap(target, optionsFor, config, configPath) {
  return { gen: wbState().formGen, target, options: optionsFor(WB_CFG), config, configPath };
}
// Asks the helper for a plan of one frozen form (wbSnap): writes the edited config first when there is one, then plans
// with the form's options. Returns { r, saved, gen, form }, or null when the form changed since it was frozen, before
// anything was sent or while an answer was on its way (it is dropped, and the page says so).
async function wbRequestPlan(snap) {
  const w = wbState(), gen = snap.gen;
  if (w.formGen !== gen) { w.dropped = true; return null; }
  // The helper drops its plan the moment it writes a config or plans again; so does this page.
  w.issued = null;
  w.dropped = false;
  let saved = null;
  if (snap.config) {
    saved = await wbApi("POST", "/api/write-config", { config: snap.config });
    if (w.formGen !== gen) { w.dropped = true; return null; }
  }
  const path = saved ? saved.path : snap.configPath;
  const form = { target: snap.target, options: snap.options.map(([k, v]) => [k, v === WB_CFG ? path : v]) };
  const r = await wbApi("POST", "/api/plan", form);
  if (w.formGen !== gen) { w.dropped = true; return null; }
  if (r.planId) w.issued = r.planId;
  return { r, saved, gen, form };
}
// The helper's answer as an entry of the list of plans (a plan Core wrote and the page can read, runnable or not), or
// null with the error set.
function wbTakePlan(ans, path, extra) {
  const w = wbState(), r = ans.r;
  w.planCall = r;
  const read = r.plan ? WB.readPlan(r.plan) : null;
  if (!read || !read.plan) {
    w.error = r.coreVerified === false ? "workbench_plan_core_refused" : r.readError ? r.readError.code : "workbench_plan_none";
    w.errorDetail = r.stderr ? r.stderr.split("\n").slice(-2).join(" ") : r.readError ? r.readError.detail : null;
    return null;
  }
  // A plan Continue the run asked for knows the stopped run it continues from the moment it exists, so the gate
  // holds it before anything can be confirmed.
  const resumeOf = w.resumeWant ? w.resumeWant.from : undefined;
  w.resumeWant = null;
  const entry = { path, plan: read.plan, source: "helper", coreVerified: r.coreVerified === true ? true : r.coreVerified, canRun: r.canRun === true, planId: r.planId || null,
    at: new Date().toISOString(), gen: ans.gen, form: ans.form, confirm: null, ticks: null, used: false,
    // Core's pre-run checks for this very plan (B8-A, P-8, app/22): shown on Plate IV, never a gate of their own.
    pre: preOfAnswer(r), ...extra, ...(resumeOf ? { resumeOf } : {}) };
  w.plans.push(entry);
  w.seeRun = false;
  if (r.coreVerified !== true) { w.error = r.coreVerified === false ? "workbench_plan_core_refused" : "workbench_plan_unverified"; w.errorDetail = null; }
  return entry;
}
// Starts a confirmed plan with the form as it stands now ({ target, options }, read from the form by the caller).
async function wbLaunch(entry, form) {
  const w = wbState();
  if (!wbConfirmed(entry)) return;
  // Used up here before the request leaves: a second press, or an answer that never comes, cannot start it twice.
  entry.used = true;
  entry.confirm = null;
  if (w.issued === entry.planId) w.issued = null;
  // A start is known by its plan, its batch and its output folder (R03), never by the batch id alone.
  w.launch = { entry, planId: entry.planId, batchId: entry.plan.batchId, out: wbOutOf(entry.plan), error: null, status: null, unknown: false, at: Date.now(), view: st.view };
  if (!form || JSON.stringify([form.target, form.options]) !== JSON.stringify([entry.form.target, entry.form.options])) { w.launch.error = "form_changed"; return; }
  // A resume withdraws the stop marker only now, after the confirmation (Codex's resume handover, step 5): the stopped
  // run's child has exited and its marker is still down; the marker is withdrawn and found gone; only then the start.
  // Each is its own request, none is retried, and an edit meanwhile stops it.
  if (entry.resumeOf) {
    const L = wbSameRun(w.live, entry.plan) ? w.live : null, gen = w.formGen;
    const q = "out=" + encodeURIComponent(w.launch.out) + "&batch=" + encodeURIComponent(w.launch.batchId);
    try {
      const r = await wbApi("GET", "/api/run");
      if (r && r.state === "running") { w.launch.error = "run_busy"; return; }
      if (!(await wbApi("GET", "/api/stop?" + q)).exists) { if (L) L.stop = false; w.launch.error = "stop_gone"; return; }
      if (w.formGen !== gen) { w.launch.error = "form_changed"; return; }
      await wbApi("POST", "/api/unstop", { out: w.launch.out, batch: w.launch.batchId });
      const left = (await wbApi("GET", "/api/stop?" + q)).exists;
      if (L) L.stop = left;
      if (left) { w.launch.error = "stop_stays"; return; }
      if (w.formGen !== gen) { w.launch.error = "form_unstopped"; return; }
    } catch (e) { w.launch.error = e.code || "helper_unreachable"; w.launch.status = e.status || null; return; }
  }
  try { w.run = await wbApi("POST", "/api/run", { planId: entry.planId, target: form.target, options: form.options }); wbNoteRun(w.run); }
  catch (e) {
    w.launch.error = e.code || "helper_unreachable"; w.launch.status = e.status || null;
    // No answer, or the helper failing inside: whether the child started is not known (the run state may tell).
    w.launch.unknown = !e.status || e.status >= 500;
  }
  wbPoll();
}
const WB_RUN_ERRORS = new Set(["plan_unknown", "plan_changed", "run_busy", "run_not_offline", "plan_unverified", "plan_path", "guard_missing", "run_out", "form_changed", "stop_stays", "stop_gone", "form_unstopped", "helper_unreachable"]);
const wbErrorWord = c => (WB_RUN_ERRORS.has(c) || /^(?:materials_missing|config_invalid|config_exists|config_reading|workbench_plan_unverified)$/u.test(c) ? t("wbErr_" + c) : code(c));
// Why the chosen config cannot be laid out, and what to do about it. A path that leaves the checkout for certain is told
// from one where nothing could be read.
const wbAway = p => /^(?:[a-zA-Z]:|[\\/]|\.\.(?:[\\/]|$))/u.test(p || "");
const wbConfigSay = (c, p) => (c === "config_path" ? t(wbAway(p) ? "wbCfgAway" : "wbCfgNone", { p }) : c === "config_json" ? t("wbCfgJson") : c === "config_invalid" ? wbErrorWord(c) + t("wbCfgWhich") : wbErrorWord(c));
// The last error in words. A path the helper refused is named by its field, as the form names it.
const WB_PATH_WORD = Object.fromEntries([...WB_FIELDS, ...WB_CAL_FIELDS]);
function wbErrorSay() {
  const w = wbState(), at = w.error === "plan_path" && WB_PATH_WORD[w.errorDetail];
  return at ? t("wbErrPathAt", { k: t(at) }) : wbErrorWord(w.error) + (w.errorDetail ? wbDot + w.errorDetail : "");
}
// What became of the last start of this plan's run (its output folder and batch): refused, answer unknown, running, or
// ended, and how. Six things are told apart and never read as one another: an answer that did not come (unknown), a
// refusal, a child started, a child that exited, a batch Core reports complete, and a stop and its reason. Exit code
// 0 says the child ended normally, nothing more; "complete" says every position ran; neither says the evaluation
// passed. A run of the same folder and batch from another plan (the last one before a resume) is said as such.
// null when there is nothing to say.
function wbRunLine(plan, entry) {
  const w = wbState(), L = w.launch, r = w.run;
  const mine = !!(L && plan && wbSameRun(L, plan));
  const runOf = (plan ? wbSameRun(r, plan) && r.state !== "idle" : !!r && r === wbStray()) ? r : null;
  const started = !!(mine && runOf && L.planId && runOf.planId === L.planId);
  if (mine && L.error && !started) {
    const http = L.status ? el("span", { class: "faint", text: wbDot + "HTTP " + L.status }) : null;
    return el("p", { class: "wb-run-line wb-err small", role: "status" }, L.unknown ? t("wbRunUnknown") : wbErrorWord(L.error), http);
  }
  if (!runOf) return null;
  const earlier = entry && entry.planId && runOf.planId && runOf.planId !== entry.planId ? t("wbRunEarlier") + " " : "";
  if (runOf.state === "running") return el("div", { class: "wb-run-line small", role: "status" }, el("span", { text: plan ? earlier + t("wbChildStarted", { p: runOf.pid }) : t("wbStrayLine", { t: whenShort(runOf.startedAt) }) }), wbRunExec(runOf));
  const drift = /workbench\.plan_changed/u.test(runOf.stderr || "");
  if (runOf.exitCode === 0) {
    const res = runOf.result, reason = res && res.stopReason;
    const said = !res ? t("wbChildExit0") : reason === "operator_stop" ? t("wbChildStopped", { r: reason })
      : reason || res.status !== "complete" ? t("wbChildIncomplete", { s: reason || res.status || "—" }) : t("wbChildComplete");
    // A run that finished its batch is read first; one that stopped short goes on first, and what it has is offered below.
    const whole = !res || (!reason && res.status === "complete"), parts = [wbDossierAction(runOf, whole), el("div", { class: "wb-run-said" }, el("span", { text: earlier + said }), " ", wbRunExec(runOf))];
    return el("div", { class: "wb-run-line small ok" + (whole ? "" : " halfway"), role: "status" }, ...(whole ? parts : parts.reverse()));
  }
  return el("div", { class: "wb-run-line small", role: "status" },
    el("span", { class: "wb-err", "data-tip": runOf.stderr || null, text: earlier + (drift ? t("wbChildDrift") : t("wbChildFailed", { c: runOf.exitCode == null ? (runOf.signal || "—") : runOf.exitCode })) }),
    wbRunExec(runOf));
}
// Under the run line, the execution of that child as the helper's receipt names it (N9-A): its attribution in one line
// and the way to it in the execution history. No invocation id is said as such, running (Core has not named it yet) or
// ended (Core never registered one, or the channel that carries it broke); the page then names no execution for the
// child at all, and never takes the newest one in the progress file for it.
function wbRunExec(run) {
  const w = wbState(), id = typeof run.invocationId === "string" && WB_INV.test(run.invocationId) ? run.invocationId : null;
  if (!id) return el("span", { class: "wb-run-exec" + (run.state === "running" ? " faint" : " wb-err"), text: t(run.state === "running" ? "wbRunExecPending" : "wbRunExecMissing") });
  const a = wbExecAttr(id);
  return el("span", { class: "wb-run-exec" },
    el("span", { text: t("wbRunExec", { i: id.slice(0, 8), a: wbExecSaid(a) }) + " " }),
    el("button", { type: "button", class: "btn-quiet wb-exec-go", "aria-expanded": String(w.execSel === id),
      onclick: () => { w.execSel = id; wbLiveRedraw(); wbExecFocus(); } }, t("wbExecGo")));
}
// Where the page's files of a run's batch come from: { ok, why: "miss" | "mixed" | "noreceipt", folders }.
// - The folder: a progress file of the batch that names the execution the helper started (its receipt's invocationId,
//   N9-A). Invocation ids are random, so a folder of the same name, or an older output of a batch with the same id,
//   does not pass. Without a receipt there is no folder to look for: the newest execution in the progress file may be
//   another one (a command line run of the same batch), so it is never taken in its place (N9-B).
// - Every file of the batch the page read (records, batch files, report, progress files) comes from that folder (R06).
// This places the files in the run's output folder. It says nothing about which records the execution committed: that
// is the helper's attribution alone (wbExecAttr), and the batch dossier stays the batch's, cumulative.
const wbRootOf = p => { const m = /^((?:[^/]+\/)*)progress\/[^/]+\.jsonl$/u.exec(p || ""); return m ? m[1] : null; };
function wbRunProof(out, batchId, invocationId) {
  const w = wbState(), miss = { ok: false, why: "miss", folders: [] };
  if (!invocationId) return { ok: false, why: "noreceipt", folders: [] };
  const mine = w.streams.filter(s => s.batchId === batchId);
  const proof = mine.find(s => (s.state || (s.state = WB.readProgress(s.text, s.batchId))).invocations.some(i => i.id === invocationId));
  if (!proof) return miss;
  const root = wbRootOf(proof.path), read = st.files && st.files.batchRoots ? st.files.batchRoots.get(batchId) : null;
  const folders = [...new Set([...mine.map(s => wbRootOf(s.path)), ...(read || [])])].map(x => (x === null ? "?" : x));
  if (root === null || !read || !read.size || folders.length !== 1 || folders[0] !== root) return { ok: false, why: folders.length > 1 ? "mixed" : "miss", folders };
  return { ok: true, why: null, folders };
}
// After an offline run ended: the way to its batch's dossier, by hand only (final attribution check, after GPT's
// review of R05-R07). The helper hands the page no files of a run (N1), and the dossier of a batch gathers every file of
// that batch id the page read, earlier and other executions included: it is the batch's cumulative dossier, never the
// result of this execution, whose own records are listed only in the execution history (N9-B). So the run line says
// what the batch dossier is, says when the page's files of the batch are not from the run's output folder or come from
// more than one folder, and offers the folder to read; it never opens the dossier by itself.
function wbDossierAction(run, whole = true) {
  const lead = whole ? "btn-primary" : "btn-quiet";
  const w = wbState(), id = "premium/" + run.batchId, e = typeof catEntry === "function" ? catEntry(id) : null;
  const inv = typeof run.invocationId === "string" ? run.invocationId : null;
  const loaded = !!(e && e.has.records), proof = loaded ? wbRunProof(run.out, run.batchId, inv) : null;
  const asked = w.loadMiss && w.loadMiss.out === run.out && w.loadMiss.batchId === run.batchId ? w.loadMiss : null;
  const where = proof ? (proof.ok ? null : proof) : asked;
  const whereWord = !where ? null : where.why === "mixed" ? t("wbLoadMixed", { o: run.out, f: where.folders.map(folderWord).join(st.lang === "zh" ? "、" : ", ") })
    : where.why === "noreceipt" ? t("wbLoadNoReceipt") : t("wbLoadMiss", { o: run.out });
  return el("span", { class: "wb-dossier-box" },
    // One button is the way on: to the folder while the page has not read it, to the dossier once it has.
    el("span", { class: "wb-dossier-row" },
      loaded ? el("button", { type: "button", class: (proof.ok ? lead : "btn-quiet") + " wb-batch-dossier", onclick: () => openDossier(id, null, { from: "run", out: run.out, batchId: run.batchId }) }, t("wbBatchDossier")) : null,
      proof && proof.ok ? null : el("button", { type: "button", class: lead + " wb-dossier", "data-open-folder": "", "data-tip": t("wbLoadOutTip", { o: run.out }),
        onclick: () => { w.afterLoad = { id, out: run.out, batchId: run.batchId, inv }; w.loadMiss = null; } }, t("wbLoadOut")),
      proof && proof.ok ? null : el("span", { class: "wb-dossier-where" }, t("wbLoadOutWhere") + " ", el("span", { class: "mono", text: run.out }))),
    where ? el("span", { class: "wb-err wb-load-miss", text: whereWord }) : null,
    loaded ? el("span", { class: "wb-batch-note faint", text: t("wbBatchNote", { b: run.batchId }) }) : null);
}
// Called once a folder asked for on the run line or an execution is read (app/02). Nothing opens: the plates are drawn
// again and say what the folder holds for the run.
function wbAfterLoad(open) {
  const w = st.wb, want = w && w.afterLoad;
  if (!want) return;
  w.afterLoad = null;
  if (open) return;
  const proof = wbRunProof(want.out, want.batchId, want.inv);
  w.loadMiss = proof.ok ? null : { ...want, why: proof.why || "miss", folders: proof.folders };
  wbLiveRedraw();
}

// ---------- Plate II: the plan ----------
// opts, from the new evaluation (app/18): pick false leaves out the choice of plan (its plan is the one its form made),
// note goes under the heading, empty replaces the empty state's words, replan makes the plan again from its own form,
// reread reads the form's materials again, and hold, when set, says why the run command is not given yet.
// Small numbers in words, as a sentence says them.
const wbCount = n => (t("wbNumbers").split(" ")[n] || String(n));
function wbAnswer(plan) {
  const u = plan.unchecked.length, b = plan.blockers.length, more = key => t(u === 1 ? key + "1" : key + "N", { n: wbCount(u) });
  if (plan.status === "blocked") return b ? t(b === 1 ? "wbCannot1" : "wbCannotN", { n: wbCount(b) }) : t("wbCannot");
  if (plan.command.executionRequiresAuthorization) return t("wbCanAsk");
  if (plan.ledger.status === "unavailable") return u ? more("wbUnsure") : t("wbUnsure");
  return u ? more("wbCan") : t("wbCan");
}
// What stands in the way, what to mind and what was not checked, right under the answer. An unchecked item opens and says
// why nobody can know it yet.
// What a code of Core's says in words, and what to do about it where that is known. A field of the config and the end of a
// batch are said by their own name; the tape's missing lines by the keys this plan looks for.
function wbMend(c, plan) {
  const C = CODES[st.lang], field = /^config\.(.+)$/u.exec(c), batch = /^batch\.(.+)$/u.exec(c);
  if (field && !C[c]) return { name: t("wbCfgField", { f: field[1] }), mend: C["mend.config." + field[1].split(".").pop()] || t("wbCfgFieldMend") };
  if (batch && !C[c]) return { name: t("wbBatchEnd", { s: code(batch[1]) }), mend: t("wbBatchEndMend") };
  const keys = c === "tape.job" && plan ? [...new Set(plan.jobs.map(j => [j.cardId, j.lang, j.probeId ?? j.tutorId].join("/")))] : [];
  return { name: code(c), mend: C["mend." + c] || null, keys: keys.slice(0, 8), more: Math.max(0, keys.length - 8) };
}
function wbIssues(plan) {
  const stop = i => {
    const m = wbMend(i.code, plan);
    return el("li", null, wbCode(i, m.name), el("span", { class: "faint small", text: wbDot + t("wbStage_" + i.stage) }), m.mend ? el("p", { class: "wb-mend", text: m.mend }) : null,
      m.keys && m.keys.length ? el("p", { class: "wb-mend mono small wb-keys" }, ...m.keys.map(k => el("span", { text: k })), m.more ? el("span", { text: "+" + m.more }) : null) : null);
  };
  const row = i => {
    const why = CODES[st.lang]["why." + i.code] || null;
    return why ? el("li", null, el("details", { class: "wb-why" }, el("summary", null, code(i.code), el("span", { class: "faint small", text: t("wbStage_" + i.stage) })), el("p", { class: "small", text: why }), el("p", { class: "mono faint small", text: i.code })))
      : el("li", null, wbCode(i), el("span", { class: "faint small", text: wbDot + t("wbStage_" + i.stage) }));
  };
  const group = (key, items, cls) => (items.length ? el("div", { class: "wb-issues " + cls }, el("h3", { text: t(key) }), el("ul", null, ...items.map(cls === "unchecked" ? row : stop))) : null);
  return plan.blockers.length || plan.warnings.length || plan.unchecked.length
    ? el("div", { class: "wb-issue-grid" }, group("wbBlockers", plan.blockers, "block"), group("wbWarnings", plan.warnings, "warn"), group("wbUnchecked", plan.unchecked, "unchecked")) : null;
}
function wbPlanPlate(entry, opts) {
  const o = opts || {};
  const w = wbState(), sec = wbSection(2);
  const plan = entry ? entry.plan : null;
  const picked = o.pick === false ? null : wbPicked();
  // Choosing a plan leaves the progress file chosen by itself, if any, and goes back to the plan's own batch.
  const pickPlan = o.pick !== false && (w.plans.length > 1 || (!entry && w.plans.length)) ? el("label", { class: "wb-pick small", for: "wb-plan-pick" }, t("wbPlanPick"),
    el("select", { id: "wb-plan-pick", onchange: e => { if (e.target.value === "") return; w.planSel = Number(e.target.value); w.streamSel = null; w.seeRun = false; renderWorkbenchLive(); } },
      !entry ? el("option", { value: "", text: "—", selected: true }) : null,
      ...w.plans.map((p, i) => { const o = el("option", { value: String(i), text: p.path + wbDot + t("wbStatus_" + p.plan.status) }); if (p === entry) o.selected = true; return o; }))) : null;
  // The question is answered in the title: it can run, it can run with so many things unchecked, or it cannot.
  sec.append(wbHead(2, "wbKindPlan", plan ? wbAnswer(plan) : t("wbPlanNone"), pickPlan, plan ? plan.batchId || t("wbPlanNoBatch") : null));
  if (o.note) sec.append(o.note);
  if (!plan) {
    if (o.empty) sec.classList.add("folded");
    sec.append(el("p", { class: "small faint", text: o.empty || (picked ? t("wbPlanNoneFor", { b: picked.batchId }) : w.helper ? t("wbPlanEmptyHelper") : t("wbPlanEmptyFile")) }));
    return sec;
  }
  const verified = entry.source === "helper" ? (entry.coreVerified ? t("wbVerifiedCore") : t("wbVerifiedNo")) : t("wbVerifiedPage");
  const cards = plan.cards.map(c => c.id + "@" + c.version).join(", ");
  const n = plan.counts;
  // First whether it can run and what is in the way or unchecked (OBS-002 B-1R, progressive disclosure), then its size, what
  // it evaluates and how it runs. Engineering identifiers fold into the technical details at the end of the plate.
  // What can stop or limit a run never folds: a refused check, an unreadable ledger, blockers, warnings and unchecked
  // conditions, the plan being out of date.
  const issues = wbIssues(plan);
  if (issues) sec.append(issues);
  // A plan that runs all of it says one number; what is nought says nothing. One that stopped before anything was counted
  // has no number yet.
  const whole = n.new === n.jobs, early = wbEarly(plan), known = rows => rows.filter(r => r && !(early && r[1] === "—"));
  if (!early) sec.append(el("div", { class: "rates inst-rates" },
    whole ? null : fig(t("wbPositions"), String(n.jobs), null, { tip: t("wbPositionsTip") }), fig(t("wbCount_new"), String(n.new), null, whole ? { tip: t("wbPositionsTip") } : null),
    n.complete ? fig(t("wbCount_complete"), String(n.complete), t("wbCountSkipped")) : null, n.restart ? fig(t("wbCount_restart"), String(n.restart)) : null, n.unknown ? fig(t("wbCount_unknown"), String(n.unknown)) : null));
  const ledgerText = t("wbLedger_" + plan.ledger.status) + (plan.ledger.batchStatus ? wbDot + plan.ledger.batchStatus : "");
  const ledgerOff = plan.ledger.status === "unavailable";
  const refused = entry.source === "helper" && !entry.coreVerified;
  const gate = entry.source === "helper" ? wbGate(entry) : null;
  sec.append(el("div", { class: "wb-essentials" }, ident(known([
    [t("wbTarget"), t("wbTarget_" + plan.target)],
    [t("wbModeOf"), t("wbMode_" + plan.mode), plan.mode === "hybrid_calibration" ? "warn-v" : null],
    [t("wbCards"), cards || "—", "mono"],
    [t("wbLanguages"), langsOf(plan.languages) || "—"],
    [t("wbRepeats"), plan.repeats == null ? "—" : String(plan.repeats)],
    [t("wbChecked"), verified, refused ? "warn-v" : null, t("wbCheckedTip")],
    // Whether this plan can still be confirmed here, in a word; the whole reason on hover, and with the run controls.
    entry.source === "helper" ? [t("wbLocalRun"), gate ? t("wbGateShort_" + gate) : t("wbLocalRunYes"), gate && gate !== "used" ? "warn-v" : null,
      gate ? wbGateWord(entry, gate) : t("wbLocalRunTip")] : null,
    ledgerOff && !early ? [t("wbLedger"), ledgerText, "warn-v", plan.ledger.snapshotIdentity] : null]))));
  // A plan is a snapshot: once the run has moved past it, say so, so its states and spend are not read as current.
  const st0 = wbStream(plan), done = st0 && st0.state && st0.state.latest ? st0.state.latest : null;
  // A batch that has run to its end says so on its own plate; there is nothing to go on with.
  if (done && done.jobsDone > n.complete && st0.state.phase !== "complete") {
    // After a stop, the way on is Continue the run (UX-02), the same press as on the run's plate.
    const idle = w.helper && entry.source === "helper" && !(w.run && w.run.state === "running");
    const stopped = idle && (st0.state.phase === "stopped" || st0.state.phase === "open") && wbSameRun(w.live, plan);
    sec.append(el("p", { class: "wb-stale small" }, t("wbPlanStale", { d: done.jobsDone, t: done.jobsTotal }),
      stopped ? wbContinueButton(plan, o, !!w.busy, "quiet")
        : idle ? el("button", { type: "button", class: "btn-quiet", disabled: !!w.busy, onclick: () => wbBusy("plan", o.replan || wbMakePlan) }, t("wbPlanAgain")) : null));
  }
  // A plan the page cannot hold to what it showed: which fingerprint is missing, and the way back.
  const unheld = gate === "unheld" ? wbUnheld(entry) : [];
  if (unheld.length) {
    sec.append(el("div", { class: "wb-stale wb-unheld", role: "status" }, el("strong", { text: t("wbUnheldTitle") }),
      el("ul", null, ...unheld.map(k => el("li", { text: t("wbUnheld_" + k) }))),
      w.helper ? el("button", { type: "button", class: "btn-quiet wb-reread", disabled: !!w.busy, onclick: () => (o.reread || wbReread)() }, t("wbReread")) : null));
  }
  // Core planned other materials than the page showed: what differs, and the way back (read again, then plan again).
  const diff = gate === "differs" ? wbDiffers(entry) : [];
  if (diff.length) {
    const cards = list => list.map(c => c.id + " v" + c.version + " · " + String(c.contentHash || "").replace(/^sha256:/u, "").slice(0, 8)).join(", ") || "—";
    const sha = x => String(x).replace(/^sha256:/u, "").slice(0, 12);
    sec.append(el("div", { class: "wb-stale wb-differs", role: "status" }, el("strong", { text: t("wbDiffersTitle") }),
      el("ul", null, ...diff.map(d => el("li", { text: d.what === "config" ? t("wbDiffConfig", { a: sha(d.shown), b: sha(d.planned) }) : t("wbDiffCards", { a: cards(d.shown), b: cards(d.planned) }) }))),
      w.helper ? el("button", { type: "button", class: "btn-quiet wb-reread", disabled: !!w.busy, onclick: () => (o.reread || wbReread)() }, t("wbReread")) : null));
  }
  // The bed of the plan's conversations stands once on the page: here until the run has begun, then with its progress.
  if (plan.jobs.length) sec.append(done && wbBedFits(plan, st0.state) ? el("p", { class: "wb-see small" }, el("button", { type: "button", class: "btn-quiet", onclick: () => { const b = document.querySelector(".wb-progress-bed"); if (b) b.scrollIntoView({ behavior: "smooth", block: "center" }); } }, t(plan.jobs.length === 1 ? "wbSeeBed1" : "wbSeeBed", { n: plan.jobs.length }))) : wbMatrix(plan));
  const cmd = WB.runCommand(plan);
  // Where the run is started with a button, the same run as a line to copy is at the foot of the last plate, or of the page.
  if (!(w.helper && entry.source === "helper" && plan.mode === "offline_replay")) sec.append(el("div", { class: "wb-cmds" },
    wbCmd(t("wbRunCmd"), o.hold ? null : cmd.powershell, { tip: t("wbRunCmdTip"),
      none: plan.command.executionRequiresAuthorization ? t("wbRunAuth") : plan.status === "blocked" ? t("wbRunBlocked") : o.hold || t("wbArgvOnly") })));
  if (opts) sec.append(techDetails("wb-plan", ident(wbPlanFacts(entry)), cmd.powershell || plan.status === "blocked" ? null : wbCmd("argv", JSON.stringify(cmd.argv))));
  return sec;
}
const wbPlanFacts = ({ plan, path }) => [
  [t("wbKind"), plan.kind || "—", "mono"], [t("wbConfigSha"), plan.configSha256 || "—", "mono"], [t("wbCommit"), plan.generatedBy.gitCommit || "—", "mono"],
  plan.ledger.status === "unavailable" ? null : [t("wbLedger"), t("wbLedger_" + plan.ledger.status) + (plan.ledger.batchStatus ? wbDot + plan.ledger.batchStatus : ""), null, plan.ledger.snapshotIdentity], [t("wbFile"), path, "mono"]];
// The page's last part, for whoever types the commands themselves: what the config and the plan are to the engineer, and the
// same run, stop and resume as lines to copy. One fold, closed at first: the plan's own plate has the command to run.
function wbByHand(entry) {
  const w = wbState(), plan = entry ? entry.plan : null, c = w.base ? w.base.config : null;
  if (!plan && !c) return null;
  const s = plan && wbStream(plan), cmd = plan && WB.runCommand(plan), facts = [...(c ? [[t("wbPrices"), c.prices, "mono"], plan ? null : [t("wbKind"), c.kind, "mono"]] : []), ...(plan ? wbPlanFacts(entry) : [])];
  const fold = techDetails("wb-plan", ident(facts), plan ? el("div", { class: "wb-manual" }, ...wbLines(plan, s && s.state ? s.state.phase : "none", null)) : null, plan && !cmd.powershell && plan.status !== "blocked" ? wbCmd("argv", JSON.stringify(cmd.argv)) : null);
  fold.querySelector("summary").textContent = t("wbHand");
  return el("section", { class: "sec wb-hand", id: "wb-hand" }, fold);
}
// Running, stopping and withdrawing a stop, as lines for PowerShell.
function wbLines(plan, phase, hold) {
  const cmd = WB.runCommand(plan), marks = WB.stopCommands(wbOutOf(plan), plan.batchId || "");
  return [wbCmd(phase === "stopped" ? t("wbCmdResume") : t("wbCmdRun"), hold ? null : cmd.powershell,
    { none: plan.command.executionRequiresAuthorization ? t("wbRunAuth") : hold && plan.status !== "blocked" ? hold : t("wbRunBlocked") }),
  marks ? wbCmd(t("wbCmdStop"), marks.create, { tip: t("wbCmdStopTip") }) : null, marks ? wbCmd(t("wbCmdUnstop"), marks.remove) : null].filter(Boolean);
}
// Seats down, card and language across, one place per repeat in the order the runner visits them. state gives a place's
// state in the nursery (look/nursery.js), word what it is in words.
const WB_BED_MOST = 720;
const WB_PLAN_BED = { new: "empty", complete: "open", restart: "again", unknown: "unknown" };
const WB_TICK_BED = { scored: "open", before: "open", unscored: "wait", needs_review: "wait", student_invalid: "left", error: "stop", running: "growing", pending: "empty" };
function wbMatrix(plan, how) {
  const m = WB.planMatrix(plan), h = how || { state: j => WB_PLAN_BED[j.state], word: j => t("wbJob_" + j.state), id: "plan" };
  const big = plan.jobs.length > WB_BED_MOST;
  const box = el("div", { class: "wb-matrix-box" });
  const table = el("table", { class: "wb-matrix" });
  table.append(el("thead", null, el("tr", null, el("th", { scope: "col", class: "wb-seat", text: m.probe ? t("wbProbe") : t("wbTutor") }),
    ...m.cols.map(c => el("th", { scope: "col" }, el("span", { class: "mono", text: c.cardId }), el("span", { class: "faint wb-col-lang", text: " " + langShort(c.lang) }))))));
  const body = el("tbody"), counts = new Map(), has = new Set(big || !st.dataset ? [] : st.dataset.runs.map(r => r.runId));
  for (const seat of m.seats) {
    const tutor = plan.tutors.find(x => x.id === seat);
    body.append(el("tr", null, el("th", { scope: "row", class: "wb-seat" }, el("span", { class: "mono", text: seat }),
      tutor && tutor.requestedModel !== seat ? el("span", { class: "faint small", text: tutor.requestedModel }) : null),
      ...m.cols.map(c => {
        const jobs = m.cell(seat, c);
        if (big) {
          const k = s => jobs.filter(j => j.state === s).length;
          return el("td", { class: "small" }, WB.JOB_STATES.filter(s => k(s)).map(s => t("wbJob_" + s) + " " + k(s)).join(wbDot));
        }
        return el("td", null, el("span", { class: "bed-row" }, ...jobs.map(j => {
          const s = h.state(j), w = h.word(j);
          if (!counts.has(w)) counts.set(w, { s, n: 0 });
          counts.get(w).n++;
          // A conversation whose record is here opens from its place in the bed.
          const here = has.has(j.runId), said = "#" + j.repeatIndex + " " + w;
          return el(here ? "button" : "span", { class: "bp", type: here ? "button" : null, tabindex: here ? "-1" : null, "data-k": j.runId, "data-s": s, role: here ? null : "img", "aria-label": here ? said + ". " + t("wbReadThis") : said,
            "data-tip": ["#" + j.repeatIndex, w, j.runId.slice(0, 16) + "…", j.restartOf ? t("wbRestartOf", { r: j.restartOf.slice(0, 16) + "…" }) : null].filter(Boolean).join(wbDot) + (here ? "\n" + t("wbReadThis") : s === "open" || s === "wait" ? "\n" + t("wbNotRead") : "") });
        })));
      })));
  }
  table.append(body);
  box.append(table);
  if (!big) {
    NURSERY.bed(box, h.id + "/" + plan.batchId);
    wbReadFromBed(box);
    box.append(el("div", { class: "bed-key" }, ...[...counts].map(([w, c]) => el("span", null, NURSERY.mark(c.s), w + " ", el("span", { class: "num", text: fmtInt(c.n) })))));
  }
  return box;
}
// A press on a place opens its conversation, which grows from there. The bed is one stop for Tab; the arrows walk along it.
function wbReadFromBed(box) {
  const all = [...box.querySelectorAll("button.bp")];
  if (!all.length) return;
  all[0].tabIndex = 0;
  box.addEventListener("click", ev => {
    const b = ev.target.closest("button.bp");
    if (!b) return;
    const r = b.getBoundingClientRect(), k = r.width * .46;
    openRun(b.dataset.k, false, null, { x: r.left + r.width / 2, y: r.bottom - r.width * .16, k, step: k * .92, seed: GLASS.seedOf(b.dataset.k) });
  });
  box.addEventListener("keydown", ev => {
    const i = all.indexOf(ev.target), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[ev.key];
    if (i < 0 || to == null || !all[to]) return;
    ev.preventDefault(); all[i].tabIndex = -1; all[to].tabIndex = 0; all[to].focus();
  });
}
// ---------- Plate III: calls and money ----------
// In an all-replay plan every amount is the price table's estimate for calls nobody pays for; a second sub-line says so.
const wbSimSub = (sub, simulated) => (simulated ? [sub, t("wbSimNote")] : sub);
// Core stopped before it counted a single conversation (an unreadable config, a folder that is not there): nothing about
// size or money is known, and no dash may look like a figure.
const wbEarly = plan => plan.status === "blocked" && !plan.jobs.length;
function wbMoneyPlate(plan) {
  const sec = wbSection(3);
  if (plan && wbEarly(plan)) { sec.append(wbHead(3, "wbKindMoney", t("wbQ_early"), null, null), el("p", { class: "wb-free", text: t("wbEarly") })); return sec; }
  const b = plan ? WB.budgetLine(plan) : null;
  sec.append(wbHead(3, "wbKindMoney", plan ? t(b.simulated ? "wbQ_free" : "wbQ_money") : t("wbPlanNone"), null, plan ? plan.batchId || null : null));
  if (!plan) return sec;
  const env = plan.costEnvelopeUsd, within = b.within === true ? "yes" : b.within === false ? "no" : "unknown";
  // A replay pays nobody: that is the answer. What the same calls would cost by the price table is folded under it, except
  // where Core says that it would not fit the budget.
  const rest = b.simulated && within !== "no" ? techDetails("wb-money", el("div", { class: "wb-money-all" })) : null, into = rest ? rest.lastChild : sec;
  if (b.simulated) sec.append(el("p", { class: "wb-free", text: t("wbFree", { e: wbUsd(b.envelope), b: wbUsd(b.budget) }) }));
  if (rest) { rest.querySelector("summary").textContent = t("wbFreeMore"); sec.append(rest); }
  // Every amount stands on the ruler, at its place; beside it only what the amounts say together.
  into.append(el("div", { class: "wb-money" }, wbRuler(b, env),
    fig(t(b.simulated ? "wbWithinIf" : "wbWithin"), t("wbWithin_" + within), null, { cls: "word wb-within-" + within, tip: t("wbWithinTip_" + within) })));
  const rows = WB.callRows(plan);
  if (rows.length) {
    // What each model may cost at most stands on one thin ruler, one after another: the last one ends where the worst case ends.
    const body = el("tbody"), costs = rows.map(r => (r.transport == null || r.perAttemptUsd == null ? null : r.transport * r.perAttemptUsd)), whole = costs.every(c => c != null) ? costs.reduce((a, c) => a + c, 0) : 0;
    let at = 0;
    const share = r => {
      const c = costs[rows.indexOf(r)], from = at; at += c || 0;
      if (!(whole > 0)) return null;
      return el("td", { class: "wb-share" }, el("span", { class: "wb-share-line", "data-tip": t("wbShareTip", { u: wbUsd(c), p: Math.round(c / whole * 100) }) }, el("i", { class: c / whole < .02 ? "thin" : null, style: `left:${(from / whole * 100).toFixed(2)}%;width:${Math.max(.4, c / whole * 100).toFixed(2)}%` })));
    };
    for (const role of WB.ROLES) {
      const rs = rows.filter(r => r.role === role);
      if (!rs.length) continue;
      body.append(el("tr", { class: "fam" }, el("th", { colspan: whole > 0 ? "6" : "5", scope: "colgroup" }, t("role_" + role),
        el("span", { class: "faint", text: wbDot + wbUsd(env.byRole[role]) }))));
      for (const r of rs) body.append(el("tr", null,
        el("th", { scope: "row" }, el("span", { class: "mono", text: r.model }), r.simulated ? el("span", { class: "wb-sim small", text: t("wbSimShort"), "data-tip": t("wbSimulated") }) : null),
        el("td", { class: "num", "data-tip": r.basisLogical, text: r.logical == null ? "—" : String(r.logical) }),
        el("td", { class: "num", "data-tip": r.basisTransport, text: r.transport == null ? "—" : String(r.transport) }),
        el("td", { class: "num", text: wbUsd(r.perAttemptUsd) }),
        el("td", { class: "num faint", text: String(r.outputTokens) }), share(r)));
    }
    into.append(el("div", { class: "wb-calls-box" }, el("table", { class: "wb-calls" },
      el("thead", null, el("tr", null, el("th", { scope: "col", text: t("wbModel") }),
        el("th", { scope: "col", class: "num", "data-tip": t("wbLogicalTip") }, el("span", { class: "hint", text: t("wbLogical") })),
        el("th", { scope: "col", class: "num", "data-tip": t("wbTransportTip") }, el("span", { class: "hint", text: t("wbTransport") })),
        el("th", { scope: "col", class: "num", "data-tip": t("wbPerAttemptTip") }, el("span", { class: "hint", text: t("wbPerAttempt") })),
        el("th", { scope: "col", class: "num", text: t("wbOutTokens") }),
        whole > 0 ? el("th", { scope: "col", class: "wb-share", text: t("wbShare", { u: wbUsd(whole) }) }) : null)), body)));
  }
  return sec;
}
// Zero to the hard cap: spend so far as a solid run, the cost envelope as a hatched band after it, the budget and the
// hard cap as ticks. Each amount is written at its place. An envelope that runs past the hard cap goes on over a break in
// the ruler (two short strokes, as on an axis), and its end stands behind the break: far away, and seen to be far away.
function wbRuler(b, env) {
  const top = Math.max(b.hardCap || 0, b.budget || 0, b.spent || 0) * 1.12 || 1, end = b.envelope != null && b.spent != null ? b.spent + b.envelope : null;
  const far = end != null && end > top, wide = far ? 78 : 100;
  const pos = x => (x > top ? 100 : Math.max(0, (x / top) * wide));
  const box = el("div", { class: "wb-ruler", role: "img", "aria-label": t("wbRulerAria", { s: wbUsd(b.spent), e: wbUsd(b.envelope), b: wbUsd(b.budget), h: wbUsd(b.hardCap) }) });
  const track = el("div", { class: "wb-track" });
  if (b.spent != null) track.append(el("span", { class: "wb-spent", style: "width:" + pos(b.spent).toFixed(2) + "%" }));
  if (end != null) {
    const from = pos(b.spent), to = pos(end);
    track.append(el("span", { class: "wb-env", style: "left:" + from.toFixed(2) + "%;width:" + Math.max(0.4, to - from).toFixed(2) + "%" }));
    if (far) track.append(el("span", { class: "wb-break", "aria-hidden": "true", style: "left:89%" }));
  }
  const tick = (x, cls, label, tip, at) => (x == null ? null : el("span", { class: "wb-tick " + cls, style: "left:" + pos(at == null ? x : at).toFixed(2) + "%" },
    el("span", { class: "wb-tick-l" + (tip ? " hint" : ""), "data-tip": tip || null }, label, el("b", { class: "num", text: wbUsd(x) }))));
  track.append(...[tick(b.spent, "spent", b.shared ? t("wbSpentShared") : t("wbSpentKey"), [b.shared ? t("wbBatchSpent", { v: wbUsd(b.batchSpent) }) : t("wbSpentSub"), t("wbSpentTip")].join("\n")),
    tick(b.budget, "budget", t("wbBudgetShort"), t("wbBudgetSub", { r: wbUsd(b.reserve), h: wbUsd(b.hardCap) }) + "\n" + t("wbReserveTip")), tick(b.hardCap, "cap", t("wbHardCapShort")),
    b.envelope == null ? null : tick(b.envelope, "most", t("wbMostShort"), t("wbEnvelopeTip") + "\n" + t("wbEnvStatus_" + env.status) + (env.basis ? "\n" + env.basis : ""), end)].filter(Boolean));
  box.append(el("div", { class: "wb-ruler-in" }, track));
  return box;
}

// ---------- Plate IV: progress, stop and resume ----------
// opts, from the new evaluation (app/18): n numbers the plate (its own confirmation is Plate IV there), and hold, when
// set, says why the run is not started or given yet; stopping and withdrawing a stop are never held.
function wbProgressPlate(plan, opts) {
  const o = opts || {};
  const n0 = o.n || 4;
  const w = wbState(), sec = wbSection(n0);
  const stream = wbStream(plan);
  const s = stream && stream.state;
  const stray = plan ? null : o.stray || null, going = !!(w.helper && w.run && w.run.state === "running" && (stray ? w.run === stray : wbSameRun(w.run, plan)));
  // With the helper gone nobody here knows whether it still goes: what is shown is the last that was seen.
  const lost = going && wbLost(), running = going && !lost;
  const latest = s && s.latest;
  const phase = lost ? "lost" : !s || s.phase === "none" ? "none" : s.phase === "open" ? (running ? "running" : stream.live ? "open" : "open-file") : s.phase;
  // Two or more loaded progress files of this batch (from different folders): one at a time, chosen here.
  const batch = plan ? plan.batchId : o.stray ? o.stray.batchId : stream ? stream.state.batchId : null;
  const same = stream && !stream.live ? w.streams.map((x, i) => [x, i]).filter(([x]) => x.batchId === batch) : [];
  const pickFile = same.length > 1 ? el("label", { class: "wb-pick small", for: "wb-stream-pick" }, t("wbStreamPick"),
    el("select", { id: "wb-stream-pick", onchange: e => { w.streamSel = Number(e.target.value); renderWorkbenchLive(); } },
      ...same.map(([x, i]) => el("option", { value: String(i), text: x.path, selected: x.path === stream.path })))) : null;
  sec.append(wbHead(n0, "wbKindProgress", !plan && !stream ? t("wbPlanNone") : phase === "complete" ? wbDoneTitle(plan, s) : t(lost ? "wbQ_lost" : phase === "stopped" ? "wbQ_stopped" : phase === "none" && !running ? "wbQ_notYet" : "wbQ_progress"), pickFile,
    plan ? plan.batchId || null : stray ? stray.batchId : stream ? stream.state.batchId : null));
  if (!plan && !stream && !stray) { sec.append(el("p", { class: "small faint", text: t("wbProgressEmpty") })); return sec; }
  const reason = s && s.stopReason;
  const ways = o.entry !== undefined ? o : { ...o, entry: wbCurrent(), form: wbFormNow, replan: wbMakePlan, confirmHere: true, byHand: true };
  // First what can be done now: start, stop, go on, or read what came of it. It stays at this place while the run goes through them.
  sec.append(lost ? wbLostWay(plan, latest) : stray ? wbStrayWay(stray, running) : wbControls(plan, stream, s, running, ways));
  // The plate the person has come to, to start and to watch it, has the page to itself while it is still short.
  if (running || (phase === "none" && ways.entry && wbConfirmed(ways.entry))) sec.classList.add("wb-now");
  // The helper starts offline replays only, so a run of its own is one too.
  const sim = plan ? WB.budgetLine(plan).simulated : !!stray;
  // Before the first event every figure would be a dash.
  // What the title says already is not said again, and how often it was started only when it was more than once.
  const over = phase === "complete", once = !!s && s.invocations.length === 1, missed = s ? [...s.positions.values()].some(x => x.status && x.status !== "scored") : false;
  if (latest || phase !== "none") sec.append(el("div", { class: "rates inst-rates" },
    over ? null : fig(t("wbPhase"), [wbPhasePip(phase), " " + t("wbPhase_" + phase)], reason ? code(reason) : null, { cls: "word wb-ph-" + phase, tip: t("wbPhaseTip_" + phase) }),
    fig(t("wbDone"), latest ? [String(latest.jobsDone), el("small", { text: "/" + latest.jobsTotal })] : "—", missed ? t("wbDoneSub") : null, { tip: t("wbDoneTip"), cls: latest ? null : "na" }),
    fig(latest && latest.sharedSpentUsd != null ? t("wbSpentSharedNow") : t(sim ? "wbBooked" : "wbSpentNow"), latest ? wbUsd(latest.sharedSpentUsd != null ? latest.sharedSpentUsd : latest.spentUsd) : "—",
      latest ? wbSimSub(t("wbAt", { t: whenShort(latest.at) }), sim) : null, { cls: "small-num" + (latest ? "" : " na"), tip: t("wbSpentTip") }),
    over && once ? null : fig(t("wbInvocations"), s ? String(s.invocations.length) : "0", s && s.invocations.length ? t("wbEvents", { n: s.events.length }) : null, { tip: t("wbInvocationsTip") }),
    wbActiveFig(s)));
  sec.append(wbStrip(plan, s));
  if (s && (s.issues.length || s.invocations.some(i => i.issues.length))) {
    sec.append(el("div", { class: "wb-issues block" }, el("h3", { text: t("wbStreamIssues") }), el("ul", null,
      ...s.issues.map(i => el("li", null, el("span", { class: "wb-code", "data-tip": i.code }, code(i.code)), i.n ? el("span", { class: "faint small", text: wbDot + t("wbLinesN", { n: i.n, l: (i.lines || []).join(", ") }) }) : null)),
      ...s.invocations.filter(i => i.issues.length).map(i => el("li", null, el("span", { class: "mono small", text: i.id.slice(0, 8) }), wbDot, listText(i.issues.map(code)))))));
  }
  // The batch's executions, each with what the helper's receipt says it committed, and the one opened (N9-B).
  const ctx = { batchId: batch, out: stream && stream.live ? w.live.out : null, plan, n0, latest };
  const rows = wbExecRows(s, ctx);
  if (!sec.querySelector(".wb-progress-bed") && rows.some(r => r.inv && r.inv.start && r.inv.last)) sec.querySelector(".wb-strip")?.closest(".wb-pos").remove();
  if (rows.length) sec.append(wbInvocations(s, rows, ctx), wbExecPanel(rows, s, ctx));
  sec.append(...wbControlsFoot(plan, s, running, ways));
  sec.append(el("p", { class: "plate-foot", text: [t("wbFile"), stream ? stream.path : wbOutOf(plan) + "/progress/" + plan.batchId + ".jsonl"].join(" ") }));
  return sec;
}
// A batch that ran to its end says how many of its conversations have a score. Nothing about how good they are: that is the dossier's.
function wbDoneTitle(plan, s) {
  const all = s.latest ? s.latest.jobsTotal : 0, seen = [...s.positions.values()].filter(x => !x.running && x.status), scored = seen.filter(x => x.status === "scored").length;
  if (!all || seen.length !== all) return t("wbQ_done");
  return scored === all ? t(all === 1 ? "wbDoneOne" : "wbDoneAll", { n: fmtInt(all) }) : t("wbDoneSome", { s: fmtInt(scored), k: fmtInt(all - scored) });
}
// The helper gone in the middle of a run: what was written stays, and how to go on. A plan here is the helper's own, so its run
// line is an offline replay's.
function wbLostWay(plan, latest) {
  const cmd = plan ? WB.runCommand(plan) : null, out = wbState().run.out;
  return el("div", { class: "wb-controls wb-lost", role: "status" },
    el("p", { text: t(latest ? "wbLostSay" : "wbLostSay0", latest ? { d: fmtInt(latest.jobsDone), n: fmtInt(latest.jobsTotal), o: out } : { o: out }) }),
    el("p", { text: t(cmd && cmd.powershell ? "wbLostWay" : "wbLostWayPlan") }),
    cmd && cmd.powershell ? wbCmd(t("wbCmdResume"), cmd.powershell) : null);
}
// A run without a plan of this page: it can be stopped, its end is read as any other's, and its settings can be laid out again.
function wbStrayWay(r, running) {
  const w = wbState(), on = !!(w.live && w.live.stop), busy = !!w.busy, row = el("div", { class: "wb-actions" });
  if (running) row.append(el("button", { type: "button", class: on ? "btn-quiet" : "btn-primary wb-stop", disabled: busy, onclick: () => wbBusy(on ? "unstop" : "stop", on ? wbUnstop : wbStop) }, t(on ? "wbUnstop" : "wbStop")),
    el("span", { class: "small faint", text: on ? t("wbStopPending") : t("wbRunningPid", { p: r.pid }) }));
  else row.append(el("button", { type: "button", class: "btn-quiet wb-refill", disabled: busy, onclick: () => wbRefill(r) }, t("wbRefill")), el("span", { class: "small faint", text: t("wbRefillSay") }));
  const line = wbRunLine(null, null), whole = line && line.matches(".ok:not(.halfway)");
  return el("div", { class: "wb-controls" }, ...(whole ? [line, row] : [row, line]).filter(Boolean));
}
// The settings a run was started with, back on the setup plate, read from its own command line; nothing is planned or started.
function wbRefill(r) {
  const w = wbState(), a = Array.isArray(r.argv) ? r.argv : [], s = wbSetupBlank();
  for (const k of Object.keys(s)) { const i = a.indexOf("--" + k); if (i >= 0 && typeof a[i + 1] === "string") s[k] = a[i + 1]; }
  s.target = a.includes("calibrate") ? "calibrate" : "run"; s.out = r.out;
  w.setup = s; w.path = null; wbTouch();
  wbLoadConfig(s.config);
  wbGoOn("wb-1");
}
// How far the helper's run has got, in the page bar of every view, and once how it ended; pressed, it leads there.
function wbRunChip() {
  const w = st.wb, r = w && w.helper && !w.helper.error ? w.run : null;
  if (!r || !r.batchId || (r.state !== "running" && r.state !== "exited")) return null;
  const going = r.state === "running";
  if (!going && (w.endSeen === r.planId || wbRunShown(r))) { w.endSeen = r.planId; return null; }
  const p = wbIsRun(w.live, r) && w.live.state ? w.live.state.latest : null, res = r.result, whole = r.exitCode === 0 && (!res || (res.status === "complete" && !res.stopReason));
  const text = going ? (p ? t("chipRun", { d: fmtInt(p.jobsDone), n: fmtInt(p.jobsTotal) }) : t("chipRunOn")) : t(whole ? "chipRunDone" : "chipRunStopped");
  return el("button", { type: "button", class: "st-chip stays run" + (going ? " going" : ""), "data-tip": t("chipRunTip", { b: r.batchId }), onclick: wbGoRun }, text);
}
// The plate of this run is on the screen's view: the plan it belongs to is the one shown there, or the run stands without one.
function wbRunShown(r) {
  const sec = st.view === "workbench" ? $("wb-4") : st.view === "new" ? $("wb-5") : null, id = sec && sec.querySelector(".plate-id");
  return !!(id && id.textContent === r.batchId && wbIsRun(wbState().live, r));
}
function wbGoRun() {
  const w = wbState(), r = w.run, i = w.plans.findIndex(e => e.source === "helper" && (e.planId === r.planId || wbSameRun(r, e.plan)));
  // Back to the form it was started from, else the workbench, where every plan of this page can be seen.
  if (i >= 0 && w.launch && w.launch.planId === r.planId && w.launch.view === "new") {
    if (st.view !== "new") setView("new");
    if (wbRunShown(r)) { wbGoOn("wb-5", false, true); return; }
  }
  w.streamSel = null; w.seeRun = i < 0;
  if (i >= 0) w.planSel = i;
  if (st.view === "workbench") renderWorkbenchLive(); else setView("workbench");
  wbGoOn("wb-4", false, true);
}
const wbPhasePip = p => pip(p === "complete" ? "good" : p === "running" ? "flawed" : p === "stopped" ? "needs_review" : p === "none" ? "none" : "fail");
// The bed as the progress file has it: every position of the plan in its place. Without a plan for the same batch, or with
// too many positions to draw, a plain done/total bar.
const wbBedFits = (plan, s) => !!(plan && plan.jobs.length && plan.jobs.length <= WB_BED_MOST && (!s || !s.latest || s.latest.jobsTotal === plan.jobs.length));
function wbStrip(plan, s) {
  const box = el("div", { class: "ppos wb-pos" });
  const total = s && s.latest ? s.latest.jobsTotal : plan ? plan.counts.jobs : 0;
  if (!total) return box;
  const done = s && s.latest ? s.latest.jobsDone : 0;
  if (wbBedFits(plan, s)) {
    if (!s || !s.latest) return box;
    const tick = j => { const pos = s.positions.get(j.runId); return pos ? (pos.running ? "running" : pos.status) : j.state === "complete" ? "before" : "pending"; };
    const bed = wbMatrix(plan, { id: "run", state: j => WB_TICK_BED[tick(j)] || "unknown", word: j => t("wbTick_" + tick(j)) });
    bed.classList.add("wb-progress-bed"); bed.setAttribute("role", "group"); bed.setAttribute("aria-label", t("wbStripAria", { d: done, n: total }));
    box.append(bed);
  } else {
    box.append(el("div", { class: "pstrip wb-strip bar", role: "img", "aria-label": t("wbStripAria", { d: done, n: total }) },
      el("span", { class: "wb-bar" }, el("span", { class: "wb-bar-done", style: "width:" + ((done / total) * 100).toFixed(2) + "%" }))));
  }
  return box;
}
// A duration to the second: 42 s, 3 min 05 s, 1 h 02 min.
function wbClock(ms) {
  if (ms == null) return "—";
  // Under ten seconds to a tenth, and less than that in words, so a fast offline replay never reads as 0 s.
  if (ms < 50) return t("clockLess");
  if (ms < 9950) return t("clockS", { s: (ms / 1000).toFixed(1) });
  const s = Math.round(ms / 1000);
  if (s < 60) return t("clockS", { s });
  if (s < 3600) return t("clockMS", { m: Math.floor(s / 60), s: String(s % 60).padStart(2, "0") });
  return t("clockHM", { h: Math.floor(s / 3600), m: String(Math.floor((s % 3600) / 60)).padStart(2, "0") });
}
// The time the batch's executions ran, added up, without the waits between a stop and a resume.
// The execution of the helper's child, while it goes: its end is still to come, not missing.
const wbGoing = id => { const w = wbState(); return !!(w.run && w.run.state === "running" && w.run.invocationId === id && !wbLost()); };
function wbActiveFig(s) {
  const a = s ? WB.activeTime(s) : null;
  if (!a || !a.runs.length) return fig(t("wbActive"), "—", null, { cls: "small-num na", tip: t("wbActiveTip") });
  return fig(t("wbActive"), (a.open ? "≥ " : "") + wbClock(a.totalMs), a.open === 1 && wbGoing(s.invocations[s.invocations.length - 1].id) ? t("wbActiveGoing") : a.open ? t("wbActiveSubOpen", { n: a.open }) : a.runs.length > 1 ? t("wbActiveSub") : null, { cls: "small-num", tip: t("wbActiveTip") });
}
// ---------- executions and their records (OBS-002 N9-B, on Codex's N9-A contract) ----------
// Three levels, never folded into one another:
// - the batch (an output folder and a batch id): everything Core keeps for it, cumulative over all its executions: its
//   progress file, its ledger, the records and the batch dossier;
// - an execution (an invocationId): one start of Core's executor on that batch, by the helper or from a command line;
//   each resume is another;
// - a task attempt (a runId): one original record an execution committed, at its position (logicalRunId); an
//   authorized restart is a new attempt at the same position and names the one it replaces (restartOf).
// Which records an execution committed is known only from the helper's receipt: GET /api/run gives invocationId and
// attribution for the child the helper started last (tools/premium-dashboard/N9-A.zh-CN.md). Only attribution.status
// "verified" confirms the records it lists; "unknown" lists none and is never read as zero, and a verified empty list
// is a verified zero. An exit code, a score, a file written or exported, the newest execution in the progress file,
// a time, a folder or a batch of the same id never stand in for it. The helper keeps only its current or last child
// and nothing across a restart: an earlier execution's receipt this page kept is shown as this page's snapshot, with
// its time, never as the ledger checked now.
const WB_INV = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u, WB_RUNID = /^run-[a-f0-9]{64}$/u;
// A receipt is the helper's own answer about now only while the page keeps asking: the run state read in the last
// 15 seconds, the helper reached, and its child that execution.
// How long one answer of the helper counts as a check made now (R01, GPT's integration review). The page reads the run
// every 0.7 s while it runs and every 2.5 s otherwise, so a last read older than this means the reads stopped or hang.
const WB_LIVE_MS = 10000;
// The attribution of one helper answer, read as the contract writes it: "verified" with its records, or "unknown" with
// none. Anything else (no field, another status, an unknown that lists records, a record out of shape) is unknown, and
// never a verified empty list. Strictly (R02): each id a string of the contract's shape (an array or an object that
// only prints as one is not), no key the contract does not name, the first attempt of a position without restartOf and
// a restart with one, and the list in strictly rising run id order as the helper gives it (ORDER BY run), so a run id
// listed twice, which would be counted twice, makes the whole answer unknown.
const WB_REC_KEYS = new Set(["logicalRunId", "runId", "restartOf"]);
function wbAttribution(a) {
  const unknown = { status: "unknown", records: [] };
  if (!a || typeof a !== "object" || Array.isArray(a) || a.status !== "verified" || !Array.isArray(a.records)) return unknown;
  const id = v => typeof v === "string" && WB_RUNID.test(v);
  const fine = x => !!x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every(k => WB_REC_KEYS.has(k)) && id(x.runId) && id(x.logicalRunId)
    && (x.restartOf === undefined ? x.logicalRunId === x.runId : id(x.restartOf) && x.restartOf !== x.runId && x.logicalRunId !== x.runId);
  if (!a.records.every((x, i) => fine(x) && (i === 0 || a.records[i - 1].runId < x.runId))) return unknown;
  return { status: "verified", records: a.records.map(x => ({ logicalRunId: x.logicalRunId, runId: x.runId, restartOf: x.restartOf || null })) };
}
// Each helper answer that names its child's execution is kept as that execution's receipt, the latest answer
// replacing the one before (an attribution the helper can no longer verify replaces one it verified earlier).
function wbNoteReceipt(r) {
  const w = wbState();
  if (!r || typeof r.invocationId !== "string" || !WB_INV.test(r.invocationId) || (r.state !== "running" && r.state !== "exited")) return;
  w.receipts.set(r.invocationId, { id: r.invocationId, out: r.out, batchId: r.batchId, planId: r.planId || null, pid: r.pid, state: r.state,
    exitCode: r.exitCode, signal: r.signal || null, stopReason: r.result ? r.result.stopReason || null : null, attribution: wbAttribution(r.attribution), at: Date.now() });
}
// The execution whose receipt the page may call a check made now, or null, with the reason none may (R01): the person
// is on a view whose polling reads the run (the workbench or the new evaluation), that polling is going, the helper
// answered its last read, and that read is younger than WB_LIVE_MS. Anything else (the dossier or another view, the
// helper lost, a read that hangs, a tab in the background) leaves every receipt this page's snapshot.
function wbLiveNow() {
  const w = wbState();
  if (!w.helper || !WB_VIEWS.has(st.view) || !w.polling || !w.live) return { id: null, why: "away" };
  if (w.helper.error) return { id: null, why: "helper" };
  if (!(Date.now() - w.runAt < WB_LIVE_MS)) return { id: null, why: "stale" };
  return { id: w.run && typeof w.run.invocationId === "string" ? w.run.invocationId : null, why: "gone" };
}
// A receipt drawn as current is drawn again the moment it stops being so, even when nothing else moves (a read that
// hangs, a tab in the background): one timer, at the time the last read turns WB_LIVE_MS old. A newer read in time
// moves the timer on instead; a redraw happens only if the receipt is no longer current.
function wbArmExpiry() {
  const w = wbState();
  if (w.expiry) return;
  w.expiry = setTimeout(() => {
    w.expiry = null;
    if (!WB_VIEWS.has(st.view)) return;
    if (wbLiveNow().id) wbArmExpiry();
    else wbWhenFree("live", wbLiveRedraw);
  }, Math.max(0, w.runAt + WB_LIVE_MS - Date.now()) + 50);
}
// An execution's attribution as the page may say it: key "verified" (the helper's answer now, the child exited),
// "running" (now, the child still committing), "unknown" (now, not verified), "snapshot" / "snapshotUnknown" (this
// page's earlier copy of an answer, not a check made now), or "none" (no receipt on this page). n: the records, only
// where verified. why, for a snapshot: "gone" (the helper reports another execution or none: it can no longer be asked
// about this one), "away" (not on a view that reads the run), "helper" (the helper not reached), "stale" (no answer for
// WB_LIVE_MS).
function wbExecAttr(id) {
  const w = wbState(), r = w.receipts.get(id);
  if (!r) return { key: "none", r: null, n: null, live: false, why: null };
  const now = wbLiveNow(), live = now.id === id;
  const ok = r.attribution.status === "verified", n = ok ? r.attribution.records.length : null;
  if (!live) return { key: ok ? "snapshot" : "snapshotUnknown", r, n, live, why: !w.run || w.run.invocationId !== id ? "gone" : now.why };
  wbArmExpiry();
  return { key: !ok ? "unknown" : r.state === "running" ? "running" : "verified", r, n, live, why: null };
}
// Why a snapshot is not current, in a sentence; nothing for the other states.
const wbExecWhy = a => (a.why && a.key.startsWith("snapshot") ? t("wbExecWhy_" + a.why, { s: WB_LIVE_MS / 1000 }) : "");
// The hover text of an attribution word: what the state means, and for a snapshot why it is one.
const wbExecTip = a => { const why = wbExecWhy(a); return t("wbExecTip_" + a.key) + (why ? (st.lang === "zh" ? "" : " ") + why : ""); };
const wbClockOf = ms => { try { return new Date(ms).toLocaleTimeString(st.lang === "zh" ? "zh-CN" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); } catch { return "—"; } };
// The attribution in the fewest words, for the table and the run line.
const wbExecSaid = a => t("wbExecCell_" + a.key, { n: a.n == null ? "—" : fmtInt(a.n) });
// The executions of the batch on the plate: those in its progress file, in their order, and, for the batch the helper
// follows, any receipt of this folder and batch the progress file does not hold (its progress lost or not written).
function wbExecRows(s, ctx) {
  const w = wbState(), rows = s ? s.invocations.map((inv, i) => ({ id: inv.id, i: i + 1, inv })) : [];
  if (ctx.out) for (const r of w.receipts.values()) if (r.out === ctx.out && r.batchId === ctx.batchId && !rows.some(x => x.id === r.id)) rows.push({ id: r.id, i: null, inv: null });
  return rows;
}
function wbInvocations(s, rows, ctx) {
  const w = wbState(), body = el("tbody");
  const times = WB.activeTime(s).runs;
  rows.forEach(row => {
    const inv = row.inv, end = inv ? inv.terminal : null, took = inv ? times[row.i - 1] : null, a = wbExecAttr(row.id), open = w.execSel === row.id;
    body.append(el("tr", { class: open ? "wb-inv-open" : null },
      el("td", { class: "num", text: row.i ? String(row.i) : "—" }),
      el("td", { class: "mono small", "data-k": t("wbInvId"), "data-tip": row.id, text: row.id.slice(0, 8) }),
      el("td", { class: "small wb-nowrap", "data-tip": inv && inv.first ? inv.first.at : null, text: inv && inv.first ? whenShort(inv.first.at) : "—" }),
      el("td", { class: "num small wb-nowrap", text: !took || took.ms == null ? "—" : took.open ? t("wbInvTookOpen", { d: wbClock(took.ms) }) : wbClock(took.ms) }),
      el("td", { class: "num", text: inv && inv.start ? String(inv.start.jobsDone) : "—" }),
      el("td", { class: "num", text: inv && inv.last ? String(inv.last.jobsDone) : "—" }),
      el("td", { class: "small wb-nowrap" }, !inv ? el("span", { class: "faint", text: t("wbInvNoProgress") }) : end ? (end.event === "batch_end" ? t("wbEndComplete") : code(end.reason)) : el("span", { class: "faint", text: t(wbGoing(row.id) ? "wbPhase_running" : "wbEndOpen") })),
      el("td", { class: "small wb-nowrap wb-attr wb-attr-" + a.key, "data-k": t("wbInvAttr"), "data-tip": wbExecTip(a) }, wbExecSaid(a)),
      el("td", { class: "small wb-err", text: inv ? listText(inv.issues.map(code)) : "" }),
      el("td", { class: "wb-inv-act" }, el("button", { type: "button", class: "btn-quiet wb-exec-view", "aria-expanded": String(open), "aria-controls": "wb-exec-" + ctx.n0,
        "aria-label": t(open ? "wbExecHideAria" : "wbExecViewAria", { i: row.i || "—", id: row.id.slice(0, 8) }),
        onclick: () => { w.execSel = open ? null : row.id; wbLiveRedraw(); if (!open) wbExecFocus(); } }, t(open ? "wbExecHide" : "wbExecView")))));
  });
  const line = wbCourse(rows, times, ctx);
  const head = ["#", "wbInvId", "wbInvStart", "wbInvTook", "wbInvFrom", "wbInvTo", "wbInvEnd", "wbInvAttr", "wbInvIssues", ""];
  // Of a single execution the line above says when, how long, how far and why it ended: the table keeps to the rest.
  return el("div", { class: "wb-inv-box" + (line && rows.length === 1 ? " one" : "") }, line, el("table", { class: "wb-inv" },
    el("caption", { class: "wb-inv-cap small faint" }, el("span", { text: t("wbInvCaption") })),
    el("thead", null, el("tr", null, ...head.map(k => el("th", { scope: "col",
      class: k === "wbInvFrom" || k === "wbInvTo" || k === "wbInvTook" || k === "#" ? "num" : null, "data-tip": k === "wbInvTook" ? t("wbInvTookTip") : k === "wbInvAttr" ? t("wbInvAttrTip") : null },
      k === "#" || !k ? k : k === "wbInvTook" || k === "wbInvAttr" ? el("span", { class: "hint", text: t(k) }) : t(k))))), body));
}
// The batch's course on one line, from its first place to its last: a stretch for each execution, and a knot where it stopped
// or ended. A press on a knot opens that execution below.
function wbCourse(rows, times, ctx) {
  const w = wbState(), total = ctx.latest ? ctx.latest.jobsTotal : ctx.plan ? ctx.plan.counts.jobs : 0, runs = rows.filter(r => r.inv && r.inv.start && r.inv.last);
  if (!total || !runs.length) return null;
  const pc = n => Math.max(0, Math.min(100, n / total * 100)).toFixed(2) + "%", box = el("ol", { class: "wb-course", "aria-label": t("wbCourse") });
  let before = -99, up = false;
  for (const r of runs) {
    const from = r.inv.start.jobsDone, to = r.inv.last.jobsDone, end = r.inv.terminal, took = times[r.i - 1], x = to / total * 100, open = w.execSel === r.id;
    up = x - before < 24 ? !up : false; before = x;
    const why = end ? (end.event === "batch_end" ? t("wbEndComplete") : code(end.reason)) : t(wbGoing(r.id) ? "wbPhase_running" : "wbEndOpen");
    box.append(el("li", { class: "wb-leg" + (end ? end.event === "batch_end" ? " done" : " cut" : " going") + (up ? " up" : "") + (x > 72 ? " late" : ""), style: `--from:${pc(from)};--to:${pc(to)}` }, el("i", { class: "leg", "aria-hidden": "true" }),
      el("button", { type: "button", class: "wb-knot", "aria-expanded": String(open), "aria-controls": "wb-exec-" + ctx.n0, "aria-label": [t("wbCourseN", { i: r.i }), why, to + " / " + total].join(", "),
        onclick: () => { w.execSel = open ? null : r.id; wbLiveRedraw(); if (!open) wbExecFocus(); } }, el("span", { class: "knot", "aria-hidden": "true" }),
      el("span", { class: "said" }, el("b", { text: why }), el("span", { class: "num", text: [fmtInt(to) + " / " + fmtInt(total), r.inv.first ? whenShort(r.inv.first.at) : null, took && took.ms != null ? wbClock(took.ms) : null].filter(Boolean).join(wbDot) })))));
  }
  const last = runs[runs.length - 1].inv.last.jobsDone;
  if (last < total) box.append(el("li", { class: "wb-rest", style: `--from:${pc(last)}` }, el("span", { text: t("wbCourseLeft", { n: fmtInt(total - last) }) })));
  return box;
}
// After a press of View: the opened execution's heading takes the focus, once it is drawn.
function wbExecFocus() { setTimeout(() => { const h = document.querySelector(".wb-exec-title"); if (h) h.focus({ preventScroll: false }); }, 0); }
// The folder the page read that holds this execution's progress: the folders of every loaded progress file of the
// batch that names it. One folder: the record files read from it are the ones shown for its attempts. None or several:
// none are, since a folder of a batch with the same id holds records of the same ids (Core derives them from the
// batch, the card, the language, the tutor and the repeat).
function wbExecRoot(id, batchId) {
  const w = wbState();
  const roots = [...new Set(w.streams.filter(x => x.batchId === batchId && (x.state || (x.state = WB.readProgress(x.text, x.batchId))).invocations.some(i => i.id === id)).map(x => wbRootOf(x.path)))];
  return roots.length === 1 && roots[0] !== null ? { root: roots[0], roots } : { root: null, roots };
}
// The position a logical run id stands for, from any plan of the batch that lists it (the id is derived from the
// position, so every such plan names the same one); null when no plan on the page lists it.
function wbPositions(batchId, planId) {
  const w = wbState(), map = new Map();
  const plans = w.plans.filter(e => e.plan && e.plan.batchId === batchId).sort((a, b) => (b.planId === planId) - (a.planId === planId));
  for (const e of plans) for (const j of e.plan.jobs) if (!map.has(j.runId)) map.set(j.runId, j);
  return map;
}
const wbPosWord = j => [j.probeId || j.tutorId || "—", j.cardId, langShort(j.lang), "#" + j.repeatIndex].join(wbDot);
// The opened execution: what it is, its attribution, its process and progress as far as they are known, what it
// committed against what the batch holds in all, and its task attempts.
function wbExecPanel(rows, s, ctx) {
  const w = wbState(), row = rows.find(x => x.id === w.execSel);
  const box = el("div", { class: "wb-exec-box", id: "wb-exec-" + ctx.n0 });
  if (!row) return box;
  const id = row.id, a = wbExecAttr(id), r = a.r, inv = row.inv, total = rows.filter(x => x.i).length;
  const sec = el("section", { class: "wb-exec", "aria-labelledby": "wb-exec-title-" + ctx.n0 });
  const title = row.i ? t("wbExecTitle", { i: row.i, n: total }) : t("wbExecTitleLost");
  sec.append(el("header", { class: "wb-exec-head" },
    el("p", { class: "wb-exec-path small faint" }, t("wbExecPath", { b: ctx.batchId || "—", o: ctx.out || (r ? r.out : null) || t("wbExecPathFile") })),
    el("h3", { class: "wb-exec-title", id: "wb-exec-title-" + ctx.n0, tabindex: "-1" }, title, " ", el("span", { class: "mono faint", "data-tip": id, text: id.slice(0, 8) })),
    el("button", { type: "button", class: "btn-quiet wb-exec-close", onclick: () => { w.execSel = null; wbLiveRedraw(); } }, t("wbExecHide"))));
  // What is known of it, level by level: the receipt (attribution), the helper's process, the progress file.
  const when = r ? wbClockOf(r.at) : null, out = r ? r.out : ctx.out;
  const attrText = t("wbExecAttr_" + a.key + (a.n === 0 && (a.key === "verified" || a.key === "snapshot") ? "0" : ""), { n: a.n == null ? "—" : fmtInt(a.n), o: out || "—", t: when || "—", w: wbExecWhy(a) });
  const proc = r ? t("wbExecProc", { p: r.planId ? r.planId.slice(0, 8) : "—", pid: r.pid == null ? "—" : r.pid,
    s: r.state === "running" ? t("wbExecProcRunning") : t("wbExecProcExited", { c: r.exitCode == null ? (r.signal || "—") : r.exitCode }) + (r.stopReason ? wbDot + r.stopReason : "") }) : t("wbExecProcNone");
  const times = inv ? WB.activeTime(s).runs[row.i - 1] : null;
  const prog = !inv ? t("wbExecProgNone") : t("wbExecProg", { a: inv.start ? inv.start.jobsDone : "—", b: inv.last ? inv.last.jobsDone : "—",
    d: !times || times.ms == null ? "—" : (times.open ? "≥ " : "") + wbClock(times.ms), e: inv.terminal ? (inv.terminal.event === "batch_end" ? t("wbEndComplete") : inv.terminal.reason) : t("wbEndOpen") });
  sec.append(el("dl", { class: "wb-exec-facts" },
    el("div", { class: "wb-exec-attr wb-attr-" + a.key }, el("dt", { text: t("wbExecK_attr") }), el("dd", null, el("strong", { text: wbExecSaid(a) }), " ", el("span", { text: attrText }))),
    el("div", null, el("dt", { text: t("wbExecK_proc") }), el("dd", { text: proc })),
    el("div", null, el("dt", { text: t("wbExecK_prog") }), el("dd", { text: prog }))));
  // This execution against the batch, side by side and never added together.
  const listed = a.n != null ? a.r.attribution.records : null, ids = listed ? new Set(listed.map(x => x.runId)) : null;
  const where = wbExecRoot(id, ctx.batchId);
  const recById = new Map((st.dataset ? st.dataset.runs : []).filter(x => x.batchId === ctx.batchId).map(x => [x.runId, x]));
  const rootOf = runId => { const f = st.files && st.files.records ? st.files.records.get(runId) : null; return f ? f.root : null; };
  const inRoot = where.root !== null ? [...recById.keys()].filter(k => rootOf(k) === where.root) : null;
  const latest = s && s.latest;
  const thisSub = a.n == null ? t("wbExecThisSub_" + (a.key === "none" ? "none" : "unknown")) : a.key.startsWith("snapshot") ? t("wbExecThisSubSnap", { t: when }) : t("wbExecThisSub");
  const readSub = !recById.size ? t("wbExecReadNone") : t("wbExecReadSub");
  const split = !recById.size ? null : inRoot === null ? t("wbExecReadNoRoot")
    : !inRoot.length ? t("wbExecReadElsewhere", { f: folderWord(where.root), n: fmtInt(recById.size) })
    : ids ? t("wbExecReadSplit", { f: folderWord(where.root), n: fmtInt(inRoot.length), k: fmtInt(inRoot.filter(k => ids.has(k)).length), m: fmtInt(inRoot.filter(k => !ids.has(k)).length) })
      : t("wbExecReadRoot", { f: folderWord(where.root), n: fmtInt(inRoot.length) });
  const entry = typeof catEntry === "function" ? catEntry("premium/" + ctx.batchId) : null;
  sec.append(el("div", { class: "rates inst-rates wb-exec-vs" },
    fig(t("wbExecThis"), a.n == null ? "—" : fmtInt(a.n), thisSub, { cls: "wb-exec-this" + (a.n == null ? " na" : ""), tip: t("wbExecThisTip") }),
    fig(t("wbExecBatch"), latest ? [String(latest.jobsDone), el("small", { text: "/" + latest.jobsTotal })] : "—", t("wbExecBatchSub"), { cls: "wb-exec-batch" + (latest ? "" : " na"), tip: t("wbExecBatchTip") }),
    fig(t("wbExecRead"), recById.size ? fmtInt(recById.size) : "—", readSub, { cls: "wb-exec-read" + (recById.size ? "" : " na"), tip: t("wbExecReadTip") })));
  if (split) sec.append(el("p", { class: "small wb-exec-split", text: split }));
  if (entry && entry.has.records) sec.append(el("p", { class: "small wb-exec-dossier" }, el("span", { class: "faint", text: t("wbExecDossierNote") + " " }),
    el("button", { type: "button", class: "btn-quiet wb-exec-batch-dossier", onclick: () => openDossier(entry.id, null, { from: "exec", out, batchId: ctx.batchId, inv: id, i: row.i }) }, t("wbExecDossier"))));
  sec.append(wbExecAttempts(id, a, ctx, where, recById, rootOf, out));
  box.append(sec);
  return box;
}
// The task attempts an execution committed, as its receipt lists them (sorted by run id, as the helper gives them):
// the position, the record, the attempt it restarts, and the record file the page read, only from the folder that
// holds this execution's progress. Without a verified list there is no list: unknown is not zero.
const WB_EXEC_ROWS = 12;
function wbExecAttempts(id, a, ctx, where, recById, rootOf, out) {
  const w = wbState(), box = el("div", { class: "wb-exec-runs" });
  if (a.n == null) { box.append(el("p", { class: "small faint wb-exec-nolist", text: t("wbExecNoList_" + (a.key === "none" ? "none" : "unknown")) })); return box; }
  const pos = wbPositions(ctx.batchId, a.r.planId), order = new Map([...pos.keys()].map((k, i) => [k, i]));
  // In the plan's order of positions where a plan lists them (easier to read than the helper's order by run id),
  // the rest after them by run id. Only the order changes: the list is the receipt's.
  const at = x => (order.has(x.logicalRunId) ? order.get(x.logicalRunId) : Infinity);
  const list = [...a.r.attribution.records].sort((x, y) => at(x) - at(y) || (x.runId < y.runId ? -1 : x.runId > y.runId ? 1 : 0));
  box.append(el("h4", { class: "wb-exec-runs-title", text: t(a.key.startsWith("snapshot") ? "wbExecRunsSnap" : "wbExecRuns", { n: fmtInt(list.length), t: wbClockOf(a.r.at) }) }));
  if (!list.length) { box.append(el("p", { class: "small faint", text: t("wbExecRunsZero") })); return box; }
  // Where the record files come from, once for the list.
  const multi = where.roots.length > 1;
  if (where.root === null) box.append(el("p", { class: "small wb-exec-where" }, el("span", { class: multi ? "wb-err" : "faint",
    text: (multi ? t("wbExecWhereMixed", { f: where.roots.map(x => folderWord(x)).join(st.lang === "zh" ? "、" : ", ") }) : t("wbExecWhereNone", { o: out || "—" })) + " " }),
  el("button", { type: "button", class: "btn-quiet wb-dossier wb-exec-load", "data-open-folder": "", "data-tip": t("wbLoadOutTip", { o: out || "—" }),
    onclick: () => { w.afterLoad = { id: "premium/" + ctx.batchId, out, batchId: ctx.batchId, inv: id }; w.loadMiss = null; } }, t("wbExecLoad", { o: out || "—" }))));
  else box.append(el("p", { class: "small faint wb-exec-where", text: t("wbExecWhere", { f: folderWord(where.root) }) }));
  const more = w.execAll === id;
  const body = el("tbody");
  list.slice(0, more ? list.length : WB_EXEC_ROWS).forEach((x, i) => {
    const j = pos.get(x.logicalRunId), rec = recById.get(x.runId), from = rec ? rootOf(x.runId) : null;
    let state = null;
    if (where.root === null) { /* no record column */ }
    else if (rec && from === where.root) {
      const v = M.runView(rec, st.f.version, st.dataset.latestCard, st.dataset.supersededBy);
      state = el("span", { class: "wb-exec-rec" }, mark(v), " ", el("button", { type: "button", class: "link-btn wb-exec-open", onclick: () => openRun(x.runId) }, t("wbExecOpen")));
    } else if (rec) state = el("span", { class: "wb-err", text: t("wbExecRecAway", { f: folderWord(from) }) });
    else state = el("span", { class: "wb-err", text: t("wbExecRecMissing", { f: folderWord(where.root) }) });
    body.append(el("tr", null,
      el("td", { class: "num", text: String(i + 1) }),
      el("td", { class: "small wb-nowrap" }, j ? wbPosWord(j) : el("span", { class: "faint", "data-tip": x.logicalRunId, text: t("wbExecPosUnknown", { id: x.logicalRunId.slice(4, 12) }) })),
      el("td", { class: "mono small", "data-tip": x.runId, text: x.runId.slice(4, 12) }),
      el("td", { class: "mono small" + (x.restartOf ? "" : " faint"), "data-tip": x.restartOf, text: x.restartOf ? x.restartOf.slice(4, 12) : "—" }),
      where.root === null ? null : el("td", { class: "small" }, state)));
  });
  const cols = ["#", "wbExecColPos", "wbExecColRun", "wbExecColRestart", ...(where.root === null ? [] : ["wbExecColRec"])];
  box.append(el("div", { class: "wb-inv-box" }, el("table", { class: "wb-inv wb-exec-table" },
    el("thead", null, el("tr", null, ...cols.map(k => el("th", { scope: "col", class: k === "#" ? "num" : null,
      "data-tip": k === "wbExecColRestart" ? t("wbExecColRestartTip") : k === "wbExecColRec" ? t("wbExecColRecTip") : null },
    k === "#" ? k : k === "wbExecColRestart" || k === "wbExecColRec" ? el("span", { class: "hint", text: t(k) }) : t(k))))), body)));
  if (list.length > WB_EXEC_ROWS) box.append(el("button", { type: "button", class: "btn-quiet wb-exec-more", onclick: () => { w.execAll = more ? null : id; wbLiveRedraw(); } },
    t(more ? "wbExecFewer" : "wbExecAll", { n: fmtInt(list.length) })));
  return box;
}
// Start, stop between jobs, withdraw the stop; resuming is planning again. Offline replay runs only, through the helper,
// and only a plan confirmed under the rule above; for anything else, and in a file page, the same steps as PowerShell
// lines. o: hold (why the caller holds the run), entry (the plan's entry), form () => { target, options } now,
// replan (plans the caller's form again), resumePlan (the same, staying where the person is), confirmHere (the
// confirmation is asked here; the new evaluation asks it on its own plate).
function wbControls(plan, stream, s, running, opts) {
  const o = opts || {};
  const w = wbState();
  const box = el("div", { class: "wb-controls" });
  if (!plan) return box;
  const cmd = WB.runCommand(plan);
  const out = wbOutOf(plan);
  const L = wbSameRun(w.live, plan) ? w.live : null;
  const stopOn = !!(L && L.stop);
  const phase = s ? s.phase : "none";
  const hold = o.hold || null;
  if (w.helper && L) {
    const row = el("div", { class: "wb-actions" });
    const busy = !!w.busy;
    const entry = o.entry !== undefined ? o.entry : wbCurrent();
    const gate = entry && entry.plan === plan ? wbGate(entry) : "file";
    const unstop = () => el("button", { type: "button", class: "btn-quiet", disabled: busy, onclick: () => wbBusy("unstop", wbUnstop) }, t("wbUnstop"));
    const replan = () => el("button", { type: "button", class: "btn-quiet", disabled: busy, onclick: () => wbBusy("plan", o.replan || wbMakePlan) }, t("wbPlanAgain"));
    // After a stop (or a run cut off), continuing is one press (UX-02): see wbContinue.
    const stopped = !running && (phase === "stopped" || phase === "open");
    // A plan Continue the run asked for is shown as a resume even when it names another batch or folder (whose own
    // progress is empty), so the reason it cannot continue the stopped run is said where the person pressed.
    const resume = !running && entry && entry.plan === plan && entry.resumeOf && !entry.used ? entry : null;
    if (running) {
      row.append(stopOn ? unstop() : el("button", { type: "button", class: "btn-primary wb-stop", disabled: busy, onclick: () => wbBusy("stop", wbStop) }, t("wbStop")));
      row.append(el("span", { class: "small faint", text: stopOn ? t("wbStopPending") : t("wbRunningPid", { p: w.run.pid }) }));
    } else if (resume) {
      // The plan Continue the run asked for: what is left, its cost, why it cannot go if it cannot, and the one
      // confirmation; then Resume withdraws the stop marker and starts it. Nothing starts by itself.
      box.append(wbResumeCard(resume, gate, o));
      if (gate === "resume_done") row.append(el("span", { class: "small faint wb-hold", text: t("wbGate_resume_done") }));
      else if (gate) {
        // The stop marker gone (withdrawn elsewhere, or by a Resume whose start did not go): it can be put down again the
        // ordinary way, for this batch and folder, before Continue the run is pressed again; the page does not do it.
        if (gate === "resume_stop" && L && !L.stop && wbResumeBreaks(resume)[0].key === "marker") row.append(el("button", { type: "button", class: "btn-quiet wb-restop", disabled: busy, onclick: () => wbBusy("stop", wbStop) }, t("wbRestop")));
        row.append(wbContinueButton(plan, o, busy, "again"));
      } else if (wbConfirmed(resume)) {
        row.append(el("button", { type: "button", class: "btn-primary wb-start", disabled: busy, onclick: e => { e.currentTarget.disabled = true; wbBusy("run", () => wbLaunch(resume, o.form ? o.form() : null)); } }, t("wbResume")),
          el("button", { type: "button", class: "btn-quiet", disabled: busy, onclick: () => { resume.confirm = null; wbLiveRedraw(); } }, t("neUnconfirm")));
      } else {
        row.append(el("button", { type: "button", class: "btn-primary wb-confirm wb-resume-confirm", disabled: busy, onclick: () => { wbConfirm(resume); wbLiveRedraw(); } }, t("wbResumeConfirm")),
          el("span", { class: "small faint", text: t("wbResumeConfirmLine") }));
      }
    } else if (stopOn && stopped) {
      // The stop marker is still there: Continue the run asks for the plan and leaves it; Resume withdraws it.
      row.append(wbContinueButton(plan, o, busy, "primary"), el("span", { class: "small faint wb-hold", text: t("wbContinueStop") }));
    } else if (stopOn) {
      // A stop marker left in place would stop the next run at once: withdrawn first, then planned again.
      row.append(unstop(), el("span", { class: "small faint", text: t("wbStopStays") }));
    } else if (gate === "file") {
      row.append(el("span", { class: "small faint", text: !cmd.runnable ? (plan.command.executionRequiresAuthorization ? t("wbRunAuth") : t("wbRunBlocked")) : t("wbRunReplan") }));
    } else if (gate === "used" && stopped) {
      row.append(wbContinueButton(plan, o, busy, "primary"), el("span", { class: "small faint wb-hold", text: t("wbContinueLine") }));
    } else if (gate) {
      // Used, replaced, changed since, not verified, or not runnable here: why, and (where planning again can help) how.
      row.append(el("span", { class: "small faint wb-hold", text: wbGateWord(entry, gate) }));
      if ((gate === "differs" || gate === "unheld") && w.helper) row.append(el("button", { type: "button", class: "btn-quiet", disabled: busy, onclick: () => (o.reread || wbReread)() }, t("wbReread")));
      if (gate === "used" || gate === "changed" || gate === "replaced" || gate === "differs" || gate === "unheld") row.append(replan());
    } else if (hold) {
      row.append(el("span", { class: "small faint wb-hold", text: hold }));
    } else if (wbConfirmed(entry)) {
      const label = phase === "stopped" || phase === "open" ? t("wbResume") : phase === "complete" ? t("wbRunAgain") : t("wbStart");
      row.append(el("button", { type: "button", class: "btn-primary wb-start", disabled: busy, onclick: e => { e.currentTarget.disabled = true; wbBusy("run", () => wbLaunch(entry, o.form ? o.form() : null)); wbGoOn("wb-" + (o.n || 4)); } }, label));
      if (o.confirmHere) row.append(el("button", { type: "button", class: "btn-quiet", disabled: busy, onclick: () => { entry.confirm = null; wbLiveRedraw(); } }, t("neUnconfirm")));
    } else if (o.confirmHere) {
      row.append(el("button", { type: "button", class: "btn-primary wb-confirm", disabled: busy, onclick: () => { wbConfirm(entry); wbLiveRedraw(); } }, t("wbConfirmRun")),
        el("span", { class: "small faint", text: t("wbConfirmLine") }));
    } else row.append(el("span", { class: "small faint wb-hold", text: t("neHoldConfirm") }));
    const tried = w.resumeTry && w.resumeTry.error && w.resumeTry.batchId === plan.batchId && w.resumeTry.out === out ? w.resumeTry : null;
    if (tried && !resume) row.append(el("span", { class: "small wb-err wb-resume-failed", role: "status", text: t("wbResumeFailed", { w: wbResumeError(tried) }) }));
    // After a run that ended, what came of it goes before the way to run again.
    const line = wbRunLine(plan, entry), ended = line && line.matches(".ok:not(.halfway)") && gate === "used";
    box.append(...(ended ? [line, row] : [row, line]).filter(Boolean));
  }
  return box;
}
// What stands under the run: its stop marker, while there is one to speak of, and the same steps by hand.
function wbControlsFoot(plan, s, running, o) {
  if (!plan) return [];
  const w = wbState(), L = wbSameRun(w.live, plan) ? w.live : null, phase = s ? s.phase : "none", marks = WB.stopCommands(wbOutOf(plan), plan.batchId || ""), on = !!(L && L.stop), hold = o.hold || null;
  return [
    w.helper && L && marks && (on || running || phase === "stopped") ? el("p", { class: "small faint wb-marker" }, t("wbMarker"), " ", el("span", { class: "mono", text: marks.path }), wbDot, t(on ? "wbMarkerOn" : "wbMarkerOff")) : null,
    // The same steps by hand, for a run started from the launcher or a page opened as a file. A command line has no
    // confirmation of the helper's (B4-CORE): it is the person's own.
    // On the workbench they stand once, at the foot of the page (wbByHand).
    o.byHand ? null : el("details", { class: "wb-manual", open: !w.helper ? true : null }, el("summary", { text: t("wbManual") }), ...wbLines(plan, phase, hold)),
  ].filter(Boolean);
}
// ---------- continuing after a stop (UX-02, the founder's Windows hands-on) ----------
// One press instead of planning again and finding the confirmation: the page asks Core for the plan of the same form
// through the existing plan request, which keeps the batch id and the output folder (Core lists the positions done and
// those left), and leaves the stop marker down. What comes back is shown as what is left, its cost and the one
// confirmation; materials that changed, another batch, folder or research identity, a ledger that does not hold the
// run, a run that did not end as an ordinary stop, or a plan that cannot run, are said with their reason. Nothing
// starts until the person confirms and presses Resume, which withdraws the marker and then starts (wbLaunch). Core,
// the helper and the rule above are unchanged: it is the same plan, confirmation and start as any other.
// how: "primary" (the run's plate), "quiet" (Plate II's note) or "again" (after a resume plan that cannot go).
const wbContinueButton = (plan, o, busy, how) => el("button", { type: "button", class: (how === "primary" ? "btn-primary" : "btn-quiet") + " wb-continue", disabled: busy,
  onclick: () => wbBusy("plan", () => wbContinue(plan, o)) }, t(how === "again" ? "wbContinueAgain" : "wbContinue"));
async function wbContinue(plan, o) {
  const w = wbState(), mine = w.plans.find(e => e.plan === plan);
  // Pressed again on a resume plan that never ran (it could not go, or its start did not), it still continues the run
  // that stopped, not that plan; how that run ended (exit code, phase, stop reason, marker) is read again as it is now.
  // A resume plan that did run and stopped in its turn is the run to continue from.
  const ran = !!(mine && mine.planId && (w.ends.has(mine.planId) || (w.run && w.run.planId === mine.planId)));
  const was = mine && mine.resumeOf && !ran ? wbResumeEnd(mine.resumeOf) : wbResumeFrom(plan);
  // The stop marker as the helper has it now for that batch and folder, whichever run the page follows meanwhile.
  const seen = await wbApi("GET", "/api/stop?out=" + encodeURIComponent(was.out) + "&batch=" + encodeURIComponent(was.batchId)).catch(() => null);
  const from = { ...was, marker: !!(seen && seen.exists) };
  w.resumeTry = { batchId: from.batchId, out: from.out, error: null };
  // The stop marker stays where it is: it is withdrawn only when the person confirms and presses Resume (wbLaunch).
  const n = w.plans.length;
  w.resumeWant = { from };
  try { await (o.resumePlan || o.replan || wbMakePlan)(); } finally { w.resumeWant = null; }
  const got = w.plans.length > n ? w.plans[w.plans.length - 1] : null;
  if (got && got.resumeOf === from) {
    w.resumeTry = null;
    setTimeout(() => { const c = document.querySelector(".wb-resume-title"); if (c) c.focus({ preventScroll: false }); }, 0);
  } else w.resumeTry.error = w.dropped ? "dropped" : w.error || "workbench_plan_none";
}
// The stopped run as the page knows it when Continue the run is pressed (Codex's resume handover, step 1): its batch
// and output folder, the plan it ran (id, target and options in order, configuration fingerprint, Core's commit, the
// logical run ids and the positions already complete), how it ended (progress phase and stop reason, the child's exit
// code; the stop marker is asked of the helper by wbContinue) and its progress (jobs done of all; shown and compared,
// never used to rebuild the ledger).
function wbResumeFrom(plan) {
  const w = wbState(), mine = w.plans.find(e => e.plan === plan), s = wbStream(plan), ps = s && s.state;
  const latest = ps ? ps.latest : null, end = mine && mine.planId ? w.ends.get(mine.planId) : null;
  return { batchId: plan.batchId, out: wbOutOf(plan), planId: mine ? mine.planId : null,
    form: mine && mine.form ? JSON.stringify([mine.form.target, mine.form.options]) : null,
    done: latest ? latest.jobsDone : null, total: latest ? latest.jobsTotal : null,
    phase: ps ? ps.phase : "none", stopReason: ps ? ps.stopReason : null, exitCode: end ? end.exitCode : null, marker: false,
    committed: plan.jobs.filter(j => j.state === "complete").map(j => j.runId), identity: wbResearchId(plan) };
}
// How the stopped run ended, read again: the helper's exit code for its plan, and the live progress phase and stop
// reason of its batch and folder when the page follows them now. Everything else of the run stays as first taken;
// the stop marker is asked of the helper by wbContinue.
function wbResumeEnd(from) {
  const w = wbState(), L = w.live && w.live.batchId === from.batchId && w.live.out === from.out ? w.live : null;
  const end = from.planId ? w.ends.get(from.planId) : null, ps = L && L.state;
  return { ...from, exitCode: end ? end.exitCode : from.exitCode, phase: ps ? ps.phase : from.phase, stopReason: ps ? ps.stopReason : from.stopReason };
}
// What makes two plans the same piece of research, as Core wrote them: what runs and how, the configuration by its
// fingerprint and Core's commit, the cards by version and content, the languages, the repeats, every model by its
// pinned identity, the panels, and the logical run ids themselves. Budget and prices are not part of it.
const WB_RESEARCH_KEYS = ["target", "mode", "kind", "config", "commit", "cards", "languages", "repeats", "tutors", "student", "judges", "alternates", "panels", "jobs", "runs"];
function wbResearchId(plan) {
  const m = x => (x ? [x.id, x.provider, x.developer, x.requestedModel, x.pinnedVersion].join("/") : "");
  const list = xs => xs.map(m).sort().join("|");
  return { target: plan.target, mode: plan.mode, kind: plan.kind, config: plan.configSha256, commit: plan.generatedBy.gitCommit,
    cards: plan.cards.map(c => c.id + "@" + c.version + "#" + c.contentHash).sort().join("|"),
    languages: [...plan.languages].sort().join(","), repeats: plan.repeats, tutors: list(plan.tutors), student: m(plan.student),
    judges: list(plan.judges), alternates: list(plan.alternates), panels: plan.panels.map(r => r.tutorId + ":" + [...r.judgeIds].sort().join(",")).sort().join("|"),
    jobs: plan.counts.jobs, runs: plan.jobs.map(j => j.runId).sort().join(",") };
}
// Unchecked conditions an offline replay carries as a matter of course: future usage and the conditional replay frames
// (Codex's handover, step 4: "partial" is common for these). Any other one is not explained and holds the resume.
const WB_RESUME_UNCHECKED = new Set(["actual_usage_and_future_request_bytes", "conditional_frames_and_provider_responses"]);
// Why a plan asked for by Continue the run does not continue the stopped run, most basic first: [{ what, key, … }].
// other: another batch or output folder. stop: the run did not end as an ordinary stop (operator_stop, exit code 0,
// the stop marker down); a budget stop, a provider error or an unclear end is shown, never resumed. identity: not the
// same research or not the same form. ledger: the ledger Core read does not hold what the run did (none, unreadable,
// without this batch, positions once complete no longer complete, fewer jobs done than the progress said). state: a
// position Core could not place, an unexplained unchecked condition, or over budget. done: nothing left to run.
// Empty for any other plan.
function wbResumeBreaks(entry) {
  const from = entry && entry.resumeOf, plan = entry && entry.plan;
  if (!from || !plan) return [];
  const other = [];
  if (plan.batchId !== from.batchId) other.push({ what: "other", key: "batch" });
  if (wbOutOf(plan) !== from.out) other.push({ what: "other", key: "out" });
  if (other.length) return other;
  const out = [];
  if (from.phase !== "stopped") out.push({ what: "stop", key: "phase", r: from.phase });
  else if (from.stopReason !== "operator_stop") out.push({ what: "stop", key: "reason", r: from.stopReason });
  else if (from.exitCode !== 0) out.push({ what: "stop", key: "exit", r: from.exitCode == null ? "?" : from.exitCode });
  else if (!from.marker) out.push({ what: "stop", key: "marker" });
  const id = wbResearchId(plan);
  for (const k of WB_RESEARCH_KEYS) if (from.identity && String(from.identity[k]) !== String(id[k])) out.push({ what: "identity", key: k });
  if (from.total != null && from.total !== plan.counts.jobs && !out.some(x => x.key === "jobs")) out.push({ what: "identity", key: "jobs" });
  if (from.form && entry.form && from.form !== JSON.stringify([entry.form.target, entry.form.options])) out.push({ what: "identity", key: "options" });
  const L = plan.ledger, n = plan.counts, state = new Map(plan.jobs.map(j => [j.runId, j.state]));
  if (L.status !== "read_only") out.push({ what: "ledger", key: L.status });
  else if (L.batchStatus == null) out.push({ what: "ledger", key: "no_batch" });
  else if (from.committed && from.committed.some(r => state.get(r) !== "complete")) out.push({ what: "ledger", key: "lost", c: from.committed.filter(r => state.get(r) !== "complete").length });
  else if (from.done != null && n.complete + n.restart < from.done) out.push({ what: "ledger", key: "fewer", done: from.done, have: n.complete + n.restart });
  if (n.unknown) out.push({ what: "state", key: "unknown", u: n.unknown });
  const odd = plan.unchecked.filter(u => !WB_RESUME_UNCHECKED.has(u.code)).map(u => u.code);
  if (odd.length) out.push({ what: "state", key: "unchecked", w: [...new Set(odd)] });
  if (plan.budget.withinBudget === false) out.push({ what: "state", key: "budget" });
  if (!out.length && n.new + n.restart === 0) out.push({ what: "done", key: "done" });
  return out;
}
const wbResumeError = r => (r.error === "dropped" ? t("wbResumeDropped") : wbErrorWord(r.error));
function wbResumeCard(entry, gate, o) {
  const plan = entry.plan, from = entry.resumeOf, n = plan.counts, b = WB.budgetLine(plan);
  const box = el("div", { class: "wb-resume", role: "group", "aria-labelledby": "wb-resume-title" },
    el("p", { class: "wb-resume-head" }, el("strong", { id: "wb-resume-title", class: "wb-resume-title", tabindex: "-1", text: t("wbResumeTitle") }), " ",
      el("span", { class: "mono small", text: plan.batchId + wbDot + wbOutOf(plan) })));
  if (gate === "resume_other") {
    box.append(el("p", { class: "small wb-err wb-resume-why", role: "status", text: t("wbResumeOther", { b: plan.batchId, o: wbOutOf(plan), b0: from.batchId, o0: from.out }) }));
    return box;
  }
  // What is left as Core counted it. A position Core could not place (a blocked plan places none) is said as unknown,
  // never as left or done.
  const within = b.within === true ? "yes" : b.within === false ? "no" : "unknown";
  // Spent so far: the shared allowance's spend when the batch shares one (Core's sharedSpentUsd), else the batch's.
  const spent = b.shared ? t("wbResumeSpentShared", { s: wbUsd(b.spent) }) : t("wbResumeSpent", { s: wbUsd(b.spent) });
  const leftText = n.jobs > 0 && n.unknown === n.jobs ? t("wbResumeAllUnknown", { n: n.jobs })
    : t("wbResumeLeft", { l: n.new + n.restart, c: n.complete, n: n.jobs }) + (n.restart ? wbDot + t("wbResumeRestart", { r: n.restart }) : "") + (n.unknown ? wbDot + t("wbResumeUnknown", { u: n.unknown }) : "");
  box.append(el("dl", { class: "wb-resume-facts" },
    el("div", null, el("dt", { text: t("wbResumeLeftK") }), el("dd", { class: "wb-resume-left", text: leftText })),
    el("div", null, el("dt", { text: t("wbResumeMoneyK") }), el("dd", { class: "wb-resume-money" + (within === "no" ? " wb-err" : "") },
      // A replay costs nothing: said first, before the sums a live run would be held to.
      (b.simulated ? t("wbSimulated") + wbDot : "") + t(b.simulated ? "wbResumeMoneyIf" : "wbResumeMoney", { e: wbUsd(b.envelope), s: t("wbEnvStatus_" + b.envelopeStatus), b: wbUsd(b.budget) }) + wbDot + spent + wbDot
        + (within === "unknown" ? t("wbResumeWithinNull") : t("wbWithin_" + within)))),
    // What Core warns about and what it could not check, by its own codes, so the confirmation is made seeing them.
    plan.warnings.length ? el("div", null, el("dt", { text: t("wbResumeWarnK") }), el("dd", { class: "wb-resume-warn", text: [...new Set(plan.warnings.map(x => code(x.code)))].join(wbDot) })) : null,
    plan.unchecked.length ? el("div", null, el("dt", { text: t("wbResumeUncheckedK") }), el("dd", { class: "wb-resume-unchecked", text: [...new Set(plan.unchecked.map(x => code(x.code)))].join(wbDot) })) : null));
  // Why this plan cannot be confirmed, with what Core or the page found.
  if (gate) {
    let why;
    if (gate === "cannot") {
      // Each blocker once, by Core's own code; "blocked" is not said again beside them. Version drift is the materials
      // differing from those the batch already ran with (Core's binding check), so that is said in plain words first.
      const codes = [...new Set(plan.blockers.map(x => x.code))];
      const plain = [codes.includes("version_drift") ? t("wbResumeDrift") : "", codes.some(c => c === "batch_outside_ledger" || c === "record_outside_ledger") ? t("wbResumeOutside", { o: wbOutOf(plan) }) : ""].filter(Boolean);
      why = plain.map(x => x + " ").join("") + t("wbResumeCannot", { w: [...codes.map(c => wbMend(c).name), wbCannotWhy(plan, codes.length > 0)].filter(Boolean).join(wbDot) });
    } else if (gate === "resume_identity") {
      const keys = [...new Set(wbResumeBreaks(entry).filter(x => x.what === "identity").map(x => t("wbResumeId_" + x.key)))];
      why = t("wbResumeIdentity", { w: keys.join(st.lang === "zh" ? "、" : ", ") });
    } else if (gate === "resume_ledger") {
      const x = wbResumeBreaks(entry).find(y => y.what === "ledger");
      why = t("wbResumeLedger_" + x.key, { d: x.done, h: x.have, c: x.c, o: wbOutOf(plan) });
    } else if (gate === "resume_stop") {
      const x = wbResumeBreaks(entry).find(y => y.what === "stop");
      why = t("wbResumeStop_" + x.key, { r: x.r === null || x.r === undefined ? "—" : String(x.r) });
    } else if (gate === "resume_state") {
      why = wbResumeBreaks(entry).filter(y => y.what === "state").map(x => t("wbResumeState_" + x.key, { u: x.u, w: (x.w || []).map(code).join(wbDot) })).join(" ") + " " + t("wbResumeStateTail");
    } else if (gate === "resume_done") {
      why = t("wbResumeDone", { c: n.complete, n: n.jobs });
    } else if (gate === "differs") why = t("wbResumeDiffers", { w: wbDiffers(entry).map(x => t("wbResumeDiff_" + x.what)).join(st.lang === "zh" ? "、" : ", ") });
    else why = t("wbResumeGate", { w: wbGateWord(entry, gate) });
    box.append(el("p", { class: "small wb-resume-why" + (gate === "resume_done" ? " ok" : " wb-err"), role: "status", text: why }));
    if (gate === "differs" || gate === "unheld") box.append(el("button", { type: "button", class: "btn-quiet wb-reread", disabled: !!wbState().busy, onclick: () => (o.reread || wbReread)() }, t("wbReread")));
  }
  return box;
}
// The workbench's config read again after it changed on disk, with the changes typed so far.
function wbReread() { const s = wbState().setup; if (s.config) wbLoadConfig(s.config, true, true); }
async function wbStop() { const w = wbState(), L = w.live; L.stop = (await wbApi("POST", "/api/stop", { out: L.out, batch: L.batchId })).exists; }
async function wbUnstop() { const w = wbState(), L = w.live; L.stop = (await wbApi("POST", "/api/unstop", { out: L.out, batch: L.batchId })).exists; }
