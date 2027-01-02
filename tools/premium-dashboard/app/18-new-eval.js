// Observatory, part 18 of 24: New evaluation (OBS-002 B4-A). Two ways to set up the same thing: a quick test (one
// tutor, one card, one language, a few repeats, exploratory only) and a full evaluation (every setting the premium
// config and Core's plan options carry). Both write the same kind of config, ask the same helper for the same Core
// plan, and hand the run to the same machinery as the workbench (app/11): its plan, money and progress plates draw
// plates II, III and V here. What this view adds is the setup, a confirmation bound to one plan made from one setup,
// and the line between confirming and authorizing.
//
// A plan stands for the setup it was made from and nothing else. Its fingerprint is the setup's (target, config file
// and content, the changes, the materials); a change to any of them leaves the plan on screen as the plan of an earlier
// setup, never as the plan of this one, and withdraws its confirmation. A plan Core wrote earlier (an opened folder,
// the website's sample) stands for this setup only when its materials are the same and its config fingerprint is the
// SHA-256 of exactly the config this setup describes.
//
// Nothing here is Core: whether a config, a card or a budget is valid is Core's to say, in the plan. The few checks
// this page makes (an id Core would refuse, a repeat that is not a whole number) are labelled the page's own.
// With the helper (B4-B, tools/premium-dashboard/B4-CORE.zh-CN.md), the configs and card folders on offer are the ones
// Core read as valid (POST /api/materials), each card with its id, version and content hash; a valid structure says
// nothing about the materials fitting together (the plan says that), about research eligibility or about permission
// to run. Confirming and starting follow the workbench's one rule (app/11, "one plan, one confirmation, one start").
// A third way in, a spec written elsewhere and imported (OBS-002 B5-B), is app/19's: this file draws its tabs, hands it
// the view and lends it Plate IV.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, clear, crypto, DEMO, el, fig, fmtInt, ident, judgeEl, judgeName, langShort, leadTitle, M, neProto, NURSERY,
  oneOf, PR, prChooser, preBlock, prLive, prSwitch, render, renderProto, renderSpec, renderSpecLive, setView, smooth,
  spRefresh, st, svg, t, WB, WB_CAL_FIELDS, wbAlert, wbApi, wbAway, wbBusy, wbCmd, wbConfirm, wbConfirmed, wbErrorSay,
  wbErrorWord, wbFollow, wbGate, wbGateWord, wbGoOn, wbHead, wbHeld, wbHoldRedraws, wbKeep, wbMoneyPlate, wbPlanPlate,
  wbProgressPlate, wbRequestPlan, wbSha, wbSnap, wbState, wbTakePlan, wbTouch, wbUsd, workbenchAvailable */
/* exported neApplyHash, neConfirmPlate, neHash, neModeNow, neModes, neStage, neRefresh, neTouch, newAvailable, renderNew, renderNewLive */

const NE_MODES = ["quick", "full", "import"];
// Where a quick test writes its ledger, records and progress unless changed: its own folder, so a quick test never
// shares a ledger or a budget with the research batches in runs/premium.
const NE_QUICK_OUT = "runs/quick";
const NE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/u;
const NE_ID_BAD = /\.$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/iu;
const NE_LANGS = ["en", "zh-CN"];
const newAvailable = () => workbenchAvailable();

// ---------- state ----------
function neState() {
  if (!st.ne) {
    let mode = "quick", proto = "premium";
    try {
      const h = M.decodeViewState(location.hash);
      if (h.view === "new" && NE_MODES.includes(h.params.mode)) mode = h.params.mode;
      if (h.view === "new" && PR.IDS.includes(h.params.proto)) proto = h.params.proto;
    } catch { /* no address */ }
    st.ne = { mode, proto, reads: new Map(), mats: { configs: new Map(), cards: new Map(), error: null }, extra: { configs: [], cards: [] }, sha: new Map(), shaWait: new Set(),
      listed: false, quick: null, full: null };
  }
  return st.ne;
}
function neDraft(mode) {
  const ne = neState();
  if (!ne[mode]) {
    const w = wbState(), s = w.setup;
    const paths = neConfigPaths();
    ne[mode] = {
      mode, config: paths.includes(s.config) ? s.config : paths[0] || "", seeded: null,
      cards: "", cardScope: mode === "quick" ? "one" : "all", cardId: "", tape: "", judgePrompts: "", filled: false,
      target: "run", tutors: null, languages: null, repeats: null, batchId: null, purpose: null, budgetUsd: undefined, reserveUsd: undefined, hardCapUsd: undefined,
      out: mode === "quick" ? NE_QUICK_OUT : s.out || "runs/premium", cal: Object.fromEntries(WB_CAL_FIELDS.map(([k]) => [k, ""])),
      plan: null, saved: null, other: {},
    };
  }
  return ne[mode];
}
const neNow = () => neDraft(neState().mode);
// Materials start where the workbench's form stands (the helper's suggestions, or the opened plans' own), once those
// are known; a choice made after that is the person's.
function neFill(d) {
  const w = wbState(), s = w.setup;
  if (d.filled || (w.helper && !w.suggest)) return;
  d.filled = true;
  if (!d.cards) d.cards = s.cards || neCardDirs()[0] || "";
  if (!d.tape) d.tape = s.tape || neTapes()[0] || "";
  if (!d.judgePrompts) d.judgePrompts = s["judge-prompts"] || "";
}

// ---------- what the page can offer ----------
// Configs: the helper's list of JSON files named config (each read once, so a file that is not a premium config is
// named so and cannot be chosen), else the configs read from the opened folder or the website's sample.
function neLocalConfigs() {
  const w = wbState(), list = [...(w.configs || [])];
  if (w.base && !list.some(c => c.path === w.base.path)) list.unshift(w.base);
  return list;
}
function neConfigPaths() {
  const w = wbState(), ne = neState();
  return w.helper ? uniq([...((w.suggest && w.suggest.configs) || []), ...ne.extra.configs]) : neLocalConfigs().map(c => c.path);
}
// Core's word on a config or card folder path (POST /api/materials): undefined until asked, { state: "loading" }, then
// { state: "ok", ... } or { state: "bad" }, or { state: "error", error } when the helper cannot ask Core.
function neMat(kind, path) {
  const ne = neState();
  if (ne.mats.error) return { state: "error", error: ne.mats.error };
  return ne.mats[kind].get(path);
}
// Asks Core about paths, at most 200 of each kind per call, and draws the form again once it has answered.
function neInspect(configs, cards) {
  const ne = neState(), w = wbState();
  configs = configs.filter(p => !ne.mats.configs.has(p)).slice(0, 200);
  cards = cards.filter(p => !ne.mats.cards.has(p)).slice(0, 200);
  if (!w.helper || (!configs.length && !cards.length)) return;
  for (const p of configs) ne.mats.configs.set(p, { state: "loading" });
  for (const p of cards) ne.mats.cards.set(p, { state: "loading" });
  wbApi("POST", "/api/materials", { configs, cards }).then(v => {
    for (const x of v.configs || []) ne.mats.configs.set(x.path, x.valid ? { state: "ok", sha: x.configSha256, config: x.config } : { state: "bad" });
    for (const x of v.cards || []) ne.mats.cards.set(x.path, x.valid ? { state: "ok", from: "core", cards: x.cards, rulesVersion: neRules(x.cards) } : { state: "bad" });
    ne.mats.compatibility = v.compatibility || null;
    ne.mats.qualification = v.qualification || null;
  }, e => {
    // Core's readers missing (409) stops every check; anything else leaves these paths unanswered.
    if (e.code === "materials_missing") ne.mats.error = e.code;
    for (const p of configs) ne.mats.configs.set(p, { state: "error", error: e.code || "helper_unreachable" });
    for (const p of cards) ne.mats.cards.set(p, { state: "error", error: e.code || "helper_unreachable" });
  }).finally(() => neRender());
}
const neRules = cards => { const r = uniq(cards.map(c => c.rulesVersion)); return r.length === 1 ? r[0] : r.length ? r.join(", ") : null; };
function neConfig(path) {
  if (!path) return null;
  const w = wbState(), ne = neState();
  if (!w.helper) { const c = neLocalConfigs().find(x => x.path === path); return c ? { state: c.config ? "ok" : "bad", value: c.value, config: c.config } : null; }
  // Core first says whether the file is a valid config; the chosen one is then read whole (read-config checks it again).
  const m = neMat("configs", path);
  if (!m) { neInspect([path], []); return { state: "loading" }; }
  if (m.state !== "ok") return m;
  if (!ne.reads.has(path)) { neRead(path).then(() => neRender()); }
  return ne.reads.get(path);
}
function neRead(path) {
  const ne = neState(), entry = { state: "loading" };
  ne.reads.set(path, entry);
  return wbApi("POST", "/api/read-config", { path })
    .then(v => { Object.assign(entry, v.config ? { state: "ok", value: v.value, config: v.config, sha: v.configSha256 || null } : { state: "bad" }); },
      e => { Object.assign(entry, e.code === "config_invalid" || e.code === "config_json" ? { state: "bad" } : { state: "error", error: e.code || "helper_unreachable" }); });
}
// Every config and card folder the helper suggests, put to Core once when the view first opens.
function neReadAll() {
  const ne = neState(), w = wbState();
  if (ne.listed || !w.helper || !w.suggest) return;
  ne.listed = true;
  neInspect(neConfigPaths(), neCardDirs());
}
const uniq = a => [...new Set(a.filter(Boolean))];
// The value a plan's argv gives an option, or "".
function neArg(argv, k) { const i = argv.indexOf("--" + k); return i >= 3 && i + 1 < argv.length && !String(argv[i + 1]).startsWith("--") ? argv[i + 1] : ""; }
const nePlanArgs = k => wbState().plans.map(p => neArg(p.plan.command.argv, k));
function neCardDirs() { const w = wbState(); return uniq([...(w.suggest ? w.suggest.cards : []), ...nePlanArgs("cards"), w.setup.cards, ...neState().extra.cards]); }
function neTapes() { const w = wbState(); return uniq([...(w.suggest ? w.suggest.tapes : []), ...nePlanArgs("tape"), w.setup.tape]); }
function neJudgePrompts() { const w = wbState(); return uniq([...(w.suggest ? w.suggest.judgePrompts : []), ...nePlanArgs("judge-prompts"), w.setup["judge-prompts"]]); }
// The cards of a cards folder. With the helper: Core's inventory (POST /api/materials: lock, protocol, rules, student
// materials, versions and content hashes checked), in lock order. Without: the cards Core listed in the opened plans
// made from that folder.
function neLock(dir) {
  if (!dir) return null;
  const w = wbState();
  if (!w.helper) {
    const cards = new Map();
    for (const p of w.plans) if (neArg(p.plan.command.argv, "cards") === dir && !neArg(p.plan.command.argv, "card-id")) for (const c of p.plan.cards) cards.set(c.id + "@" + c.version, c);
    return cards.size ? { state: "ok", from: "plans", cards: [...cards.values()], rulesVersion: null } : { state: "none" };
  }
  const m = neMat("cards", dir);
  if (!m) { neInspect([], [dir]); return { state: "loading" }; }
  return m;
}

// ---------- the setup as a config, options and a fingerprint ----------
// A quick test's batch: the config's batch id, the second it was set up and six random hex digits, so two quick tests
// set up in the same minute (or second, or in two tabs) never share a batch, a ledger entry or a budget (R04).
function neQuickId(base) {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  let tail;
  try { tail = [...crypto.getRandomValues(new Uint8Array(3))].map(x => x.toString(16).padStart(2, "0")).join(""); }
  catch { tail = Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0"); }
  return (String(base).replace(/[^a-zA-Z0-9._-]/gu, "-").replace(/^[^a-zA-Z0-9]+/u, "").slice(0, 90) || "quick") + "-quick-" + stamp + "-" + tail;
}
// The page's own quick-test batch id serves one quick test: once a run of it, in its output folder, ended complete,
// the next plan of the setup starts a new batch. A stop, or any other end, keeps it, so resuming continues the batch.
// An id typed by hand is the person's and is never replaced. True when a new id was given.
function neRenew(d, r) {
  if (d.mode !== "quick" || !d.autoId || !r || r.state !== "ok") return false;
  const out = d.out || "runs/premium";
  const done = [...wbState().ends.values()].some(x => x.batchId === d.batchId && x.out === out && x.exitCode === 0 && x.result && x.result.status === "complete" && !x.result.stopReason);
  if (!done) return false;
  d.batchId = neQuickId(r.config.batchId);
  return true;
}
// The first values of a setup, from its config: a quick test narrows it to one tutor, one language and one repeat and
// says what it is for; a full evaluation starts as the config stands.
function neSeed(d, r) {
  if (!r || r.state !== "ok" || d.seeded === d.config) return;
  const c = r.config;
  d.seeded = d.config;
  d.budgetUsd = d.reserveUsd = d.hardCapUsd = undefined;
  if (d.mode === "quick") {
    d.tutors = c.tutors.length ? [c.tutors[0].id] : [];
    d.languages = c.languages.length ? [c.languages[0]] : [];
    d.repeats = 1;
    d.batchId = neQuickId(c.batchId);
    d.autoId = true;
    d.purpose = "Quick test from " + c.batchId + ": exploratory, not research evidence";
  } else {
    d.tutors = c.tutors.map(x => x.id);
    d.languages = [...c.languages];
    d.repeats = typeof c.repeats === "number" ? c.repeats : 1;
    d.batchId = c.batchId;
    d.autoId = false;
    d.purpose = c.purpose || "";
  }
}
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
// The setup's changes to its config, in editConfig's terms (workbench.js), plus the purpose, which editConfig leaves.
function neEdits(d, c) {
  const e = {};
  if (d.batchId != null && d.batchId !== c.batchId) e.batchId = d.batchId;
  if (d.languages && !sameSet(d.languages, c.languages)) e.languages = d.languages;
  if (d.repeats != null && d.repeats !== c.repeats) e.repeats = d.repeats;
  for (const k of ["budgetUsd", "reserveUsd", "hardCapUsd"]) if (d[k] !== undefined && d[k] !== c[k]) e[k] = d[k];
  if (d.tutors && !sameList(c.tutors.map(x => x.id).filter(id => d.tutors.includes(id)), c.tutors.map(x => x.id))) e.tutors = d.tutors;
  if (d.purpose != null && d.purpose !== (c.purpose || "")) e.purpose = d.purpose;
  return e;
}
function neEdited(value, e) {
  const { purpose, ...rest } = e;
  const r = WB.editConfig(value, rest);
  if (purpose !== undefined && purpose !== value.purpose) { r.config.purpose = purpose; r.changed.push("purpose"); }
  return r;
}
const neConfigText = config => JSON.stringify(config, null, 2) + "\n";
function neOptions(d, configPath) {
  const cal = d.target !== "calibrate" ? [] : WB_CAL_FIELDS.flatMap(([k]) =>
    (k === "probe-id" ? String(d.cal[k] || "").split(/[\s,]+/u).filter(Boolean).map(v => [k, v]) : [[k, d.cal[k]]]));
  return [["config", configPath], ["cards", d.cards], ["tape", d.tape], ["judge-prompts", d.judgePrompts], ["card-id", d.cardScope === "one" ? d.cardId : ""], ...cal,
    ["out", d.out || "runs/premium"]];
}
// Everything a plan of this setup depends on, as one string.
function neFp(d) {
  const r = neConfig(d.config);
  if (!r || r.state !== "ok") return null;
  return JSON.stringify([d.target, d.config, r.value, neEdits(d, r.config), neOptions(d, "")]);
}
// What the setup would hand Core: the edited config, its text, the changes, and where the helper keeps it.
function neBuild(d) {
  const r = neConfig(d.config);
  if (!r || r.state !== "ok") return null;
  const edits = neEdits(d, r.config), edited = neEdited(r.value, edits), text = neConfigText(edited.config);
  const sha = neShaNow(text);
  // The helper writes an edited config once, as runs/workbench/configs/<batch id>-<first ten of its SHA-256>.json.
  const name = (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/u.test(edited.config.batchId) ? edited.config.batchId : "config") + (sha ? "-" + sha.slice(7, 17) : "") + ".json";
  const path = edited.changed.length ? "runs/workbench/configs/" + name : d.config;
  return { r, edits, edited, text, sha, name, path, changed: edited.changed };
}

// ---------- fingerprints ----------
// SHA-256 of a text, as Core writes it (sha256:<hex>): undefined while it is being worked out, null where the browser
// cannot (an old browser, a page without crypto.subtle).
function neShaNow(text) {
  const ne = neState();
  if (ne.sha.has(text)) return ne.sha.get(text);
  if (!ne.shaWait.has(text)) {
    ne.shaWait.add(text);
    const done = v => { ne.sha.set(text, v); ne.shaWait.delete(text); neRefresh(); };
    try {
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
        .then(b => done("sha256:" + [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("")), () => done(null));
    } catch { ne.sha.set(text, null); ne.shaWait.delete(text); }
  }
  return ne.sha.has(text) ? ne.sha.get(text) : undefined;
}

// ---------- the plan of this setup ----------
// { entry, current, how }: the plan this setup made or found ("made", "found"; current only while the setup is the one
// it was made or found for), else a plan Core wrote earlier for exactly this setup, which from then on is this setup's
// plan as if made here, else null.
function nePlanFor(d) {
  const fp = neFp(d);
  if (d.plan) {
    // A plan the helper made stands for the form only while nothing that makes plans changed since (the workbench's
    // rule, app/11): going back to the same values is still a change.
    const same = !!fp && d.plan.ne.fp === fp && (d.plan.ne.found || d.plan.gen === wbState().formGen);
    return { entry: d.plan, current: same, how: d.plan.ne.found ? "found" : "made" };
  }
  const b = neBuild(d);
  if (!b || !b.sha) return null;
  const want = neOptions(d, "").filter(([k]) => k !== "config");
  const same = p => {
    const a = p.plan.command.argv;
    return p.plan.target === d.target && p.plan.configSha256 === b.sha && WB.PLAN_OPTIONS.every(k => k === "config" ||
      (k === "out" ? neArg(a, k) || "runs/premium" : neArg(a, k)) === want.filter(([x]) => x === k).map(([, v]) => v || "").join(","));
  };
  const found = wbState().plans.filter(p => p.source !== "helper" && same(p));
  if (!found.length) return null;
  const pick = found.filter(p => p.plan.status !== "blocked").pop() || found[found.length - 1];
  pick.ne = { fp, mode: d.mode, text: b.text, wrote: false, found: true };
  d.plan = pick;
  return { entry: pick, current: true, how: "found" };
}
// The page's own comparison of Core's recorded config fingerprint with the config this setup describes.
function neShaCheck(entry) {
  const n = entry.ne;
  if (!n) return "none";
  if (n.found) return "match";
  // Core's fingerprint of what the page showed (read-config's configSha256, or of the config exactly as written).
  const want = entry.expect && entry.expect.configSha;
  if (want) return want === entry.plan.configSha256 ? "match" : "differs";
  const sha = neShaNow(n.text);
  if (sha === undefined) return "pending";
  if (sha === null) return "none";
  if (sha === entry.plan.configSha256) return "match";
  // An unchanged config is read from its own file, whose spacing this page cannot see.
  return n.wrote ? "differs" : "original";
}
const neConfirmed = found => !!(found && found.current && wbConfirmed(found.entry));
// Why the run cannot start yet, or null when it can. The workbench's controls say the rest (used, replaced, not
// verified, not runnable, not confirmed).
function neHold(d, found) {
  if (!found) return t("neHoldNoPlan");
  if (!found.current) return t("neHoldStale");
  const gate = wbGate(found.entry);
  // A page without the helper confirms nothing and runs nothing: the run command of its plan is the person's own act.
  if (gate === "file") return null;
  if (gate) return wbGateWord(found.entry, gate);
  return wbConfirmed(found.entry) ? null : t("neHoldConfirm");
}
// The form as it stands now, as the run request names it, or null while an edited config is not written for it.
function neFormNow(d) {
  const b = neBuild(d);
  if (!b) return null;
  const cfg = b.changed.length ? (d.saved && d.saved.gen === wbState().formGen ? d.saved.path : null) : d.config;
  return cfg ? { target: d.target, options: neOptions(d, cfg) } : null;
}
// Every change of the form: the plan made before it no longer stands for it, and no confirmation stays.
const neTouch = () => { wbTouch(); };
// The page's own checks before it asks Core: what Core would certainly refuse, said before a plan is made.
function neProblems(d, b) {
  const out = [];
  if (!d.config) return [t("neNeedConfig")];
  if (!b) return [];
  if (!d.tutors || !d.tutors.length) out.push(t("neNeedTutor"));
  if (!d.languages || !d.languages.length) out.push(t("neNeedLanguage"));
  if (!Number.isSafeInteger(d.repeats) || d.repeats < 1) out.push(t("neNeedRepeats"));
  if (!d.batchId || !NE_ID.test(d.batchId) || NE_ID_BAD.test(d.batchId)) out.push(t("neNeedBatchId"));
  for (const k of ["budgetUsd", "reserveUsd", "hardCapUsd"]) if (d[k] !== undefined && d[k] !== null && !(Number.isFinite(d[k]) && d[k] >= 0)) out.push(t("neNeedAmount", { k: t("wbField_" + k) }));
  if (!d.cards) out.push(t("neNeedCards"));
  if (d.cardScope === "one" && !d.cardId) out.push(t("neNeedCard"));
  if (!d.tape) out.push(t("neNeedTape"));
  if (!d.out) out.push(t("neNeedOut"));
  // A drive, a root or a way up leaves the checkout for certain; the rest the helper judges.
  else if (wbAway(d.out)) out.push({ text: t("neOutAway"), field: "ne-adv-out" });
  return out;
}

// ---------- the view ----------
// Built again whole when a choice changes what the form holds (a config, a folder, a mode); a value typed into a field
// redraws only the summary and the plates under the form, so the field keeps its caret.
function renderNew() {
  const box = $("new-eval");
  if (!box) return;
  // Data on its way: the view is drawn once it is here, not twice.
  if (!newAvailable()) { clear(box); return; }
  // TutorEval (B9-A) has its own five plates, drawn by app/23.
  if (neProto() !== "premium") { clear(box); renderProto(box); return; }
  // An imported spec has its own Plate I (app/19); plates II to V are these.
  if (neState().mode === "import") { clear(box); renderSpec(box); wbAlert(); return; }
  const w = wbState();
  neReadAll();
  const d = neNow();
  neFill(d);
  if (!d.config) { const paths = neConfigPaths(); if (paths.length) d.config = paths.find(p => { const m = w.helper ? neMat("configs", p) : null; return !w.helper || (m && m.state === "ok"); }) || ""; }
  neSeed(d, neConfig(d.config));
  clear(box);
  wbHoldRedraws(box);
  box.append(el("div", { id: "wb-alert", class: "wb-alert-box" }), neStage(neModes(), nePlateOne(d), neSummary(d)), el("div", { id: "ne-live", class: "wb-live" }));
  renderNewLive();
  wbAlert();
}
function neRender() {
  // Core's word on the quick test's or full evaluation's materials may come while the spec view is open: it has
  // nothing of theirs on screen (and its text keeps its caret).
  if (st.view !== "new" || !$("new-eval") || neState().mode === "import" || neProto() !== "premium") return;
  if (wbHeld.down) { wbHeld.pending.set("ne", neRender); return; }
  const a = document.activeElement, id = a && a.id && $("new-eval").contains(a) ? a.id : null;
  const y = window.scrollY;
  renderNew();
  if (id && $(id)) $(id).focus({ preventScroll: true });
  window.scrollTo(0, y);
}
function neRefresh() {
  if (st.view === "new" && neProto() !== "premium") { prLive(); return; }
  if (st.view === "new" && neState().mode === "import") { spRefresh(); return; }
  if (st.view !== "new" || !$("ne-sum")) return;
  if (wbHeld.down) { wbHeld.pending.set("ne-refresh", neRefresh); return; }
  const d = neNow(), sum = $("ne-sum");
  sum.replaceWith(neSummary(d));
  const h2 = $("ne-1-title");
  if (h2) neTitle(h2.closest(".title"), d);
  renderNewLive();
}
// Plates II to V: Core's plan, its calls and money, the confirmation, and the run. Redrawn by the workbench's polling.
function renderNewLive() {
  const live = $("ne-live");
  if (!live) { if (neProto() !== "premium") prLive(); return; }
  if (neState().mode === "import") { renderSpecLive(); return; }
  const d = neNow(), w = wbState(), found = nePlanFor(d);
  const entry = found ? found.entry : null, plan = entry ? entry.plan : null;
  // The run controls act on the workbench's current plan: this view's, while it is on screen.
  if (entry && w.plans.includes(entry)) { w.planSel = w.plans.indexOf(entry); w.streamSel = null; }
  wbFollow(plan);
  const hold = neHold(d, found);
  const reread = () => neReread(d);
  // Continue the run (UX-02) plans the same setup without taking the person to Plate II.
  const resumePlan = () => neMakePlan(d, { stay: true });
  const kids = [wbPlanPlate(entry, { pick: false, note: nePlanNote(d, found), empty: neEmptyPlan(), replan: () => neMakePlan(d), resumePlan, reread, hold })];
  if (plan) {
    const money = wbMoneyPlate(plan);
    if (!found.current) money.classList.add("ne-old");
    kids.push(money, neConfirmPlate(d, found), wbProgressPlate(plan, { n: 5, hold, entry, form: () => neFormNow(d), replan: () => neMakePlan(d), resumePlan, reread, confirmHere: false }));
  }
  wbKeep(live, () => clear(live).append(...kids));
  if (!found || !found.current) { const p2 = $("wb-2"); if (p2 && plan) p2.classList.add("ne-old"); }
}

// ---------- the two ways in ----------
// The head and the form on the left, the slip that sums them up on the right from the top of the page: its button is on
// the first screen of any window. In a narrow page the slip follows the form.
const neStage = (top, plate, slip) => el("div", { class: "ne-stage" }, top, plate, slip);
// The names of the ways in stand in one line. Where their small lines do not fit beside each other, only the chosen one's is shown, below.
const neModeNow = line => el("p", { class: "ne-mode-now small", "aria-hidden": "true", text: line });
function neModes() {
  const ne = neState();
  const box = el("div", { class: "ne-modes", role: "group", "aria-label": t("neModes") });
  for (const m of NE_MODES) {
    box.append(el("button", { type: "button", class: "ne-mode", "aria-pressed": ne.mode === m ? "true" : "false", "data-mode": m, onclick: () => neSetMode(m) },
      el("span", { class: "ne-mode-name", text: t("neMode_" + m) }), el("span", { class: "ne-mode-line", text: t("neModeLine_" + m) })));
  }
  const w = wbState(), imp = ne.mode === "import";
  const where = DEMO ? t(imp ? "spWhereDemo" : "neWhereDemo") : w.helper ? null : t(imp ? "spWhereFile" : "neWhereFile");
  return el("div", { class: "ne-top" }, leadTitle("ne-lead", "neLead"), prChooser(), box, neModeNow(t("neModeLine_" + ne.mode)), where ? el("p", { class: "ne-where small", text: where }) : null);
}
// The way in, switched by its buttons or by the address (typed, a link, back and forward) under one rule (R02): a
// switch that changes it withdraws every confirmation (a plan is confirmed where it was made); naming the same way in
// again, as the address does each time it is written, changes nothing. True when it changed.
function neSwitch(m) {
  const ne = neState();
  if (ne.mode === m) return false;
  ne.mode = m;
  neTouch();
  return true;
}
function neSetMode(m) { if (neSwitch(m)) render(); }
// A quick test carried over: the same config, materials, tutor, card, language and repeats as a full evaluation of its
// own (its batch id, purpose and output folder start again from the config).
function neToFull() {
  const ne = neState(), q = neDraft("quick");
  ne.full = null;
  const f = neDraft("full");
  Object.assign(f, { config: q.config, cards: q.cards, cardScope: "one", cardId: q.cardId, tape: q.tape, judgePrompts: q.judgePrompts });
  neSeed(f, neConfig(f.config));
  Object.assign(f, { tutors: [...(q.tutors || [])], languages: [...(q.languages || [])], repeats: q.repeats });
  // A new full draft is a change of the form even where the way in was already the full one.
  if (!neSwitch("full")) neTouch();
  render();
  window.scrollTo(0, 0);
}

// ---------- Plate I: the setup ----------
// Large, who is tested on how many cards, as it stands in the form now; the batch's own number under it, small.
function neTitle(box, d) {
  const lock = neLock(d.cards), who = d.tutors || [], n = d.cardScope === "one" ? 1 : lock && lock.state === "ok" ? lock.cards.length : null;
  const names = who.length > 3 ? t("neTestN", { n: who.length }) : who.join(st.lang === "zh" ? "、" : ", ");
  box.querySelector("h2").textContent = !d.batchId ? t("neNoConfig") : d.target === "calibrate" ? t("neTestCal") : !who.length ? t("neTestNobody") : n == null ? t("neTest", { w: names }) : t(n === 1 ? "neTestOn1" : "neTestOn", { w: names, n });
  const id = box.querySelector(".plate-id");
  id.textContent = d.batchId || ""; id.hidden = !d.batchId;
}
function nePlateOne(d) {
  const sec = el("section", { class: "sec wb-plate ne-plate", id: "ne-1", "aria-labelledby": "ne-1-title" });
  sec.append(wbHead(1, d.mode === "quick" ? "neKind_quick" : "neKind_full", t("neNoConfig"), null, "—"));
  sec.querySelector("h2").id = "ne-1-title";
  neTitle(sec.querySelector(".title"), d);
  const r = neConfig(d.config);
  const form = el("div", { class: "ne-form" });
  form.append(neConfigRow(d, r));
  if (r && r.state === "ok") {
    if (d.mode === "quick") neQuickRows(form, d, r);
    else neFullRows(form, d, r);
  }
  sec.append(form);
  return sec;
}
// One line of the form: its name in a fixed first column, the control after it, a note under the control.
function neRow(key, label, control, opts) {
  const o = opts || {};
  return el("div", { class: "ne-row" + (o.cls ? " " + o.cls : ""), role: o.group ? "group" : null, "aria-labelledby": o.group ? "ne-k-" + key : null },
    el(o.for ? "label" : "span", { class: "ne-k" + (o.tip ? " hint" : ""), id: "ne-k-" + key, for: o.for || null, text: label, "data-tip": o.tip || null, tabindex: o.tip && !o.for ? "0" : null }),
    el("div", { class: "ne-v" }, control, o.note ? el("p", { class: "ne-note small" }, o.note) : null));
}
// Choices in aligned columns: the mark, the name, what it is.
function neChoices(kind, name, items, chosen, onPick) {
  return el("div", { class: "ne-choices" }, ...items.map(it => el("label", { class: "ne-choice" + (it.off ? " off" : "") },
    el("input", { type: kind, name, id: name + "-" + String(it.value).replace(/[^a-zA-Z0-9_-]/gu, "_"), value: it.value, checked: chosen.includes(it.value), disabled: !!it.off,
      onchange: e => onPick(it.value, e.target.checked) }),
    el("span", { class: "ne-c-main" + (it.plain ? "" : " mono"), text: it.main }),
    el("span", { class: "ne-c-sub small", text: it.sub || "", "data-tip": it.tip || null }))));
}
// A choice among listed values. opts.path (a draft) adds "another path…": a field for a path the lists do not hold,
// taken when it is left (Core's materials check, where there is one, then says what it is).
const NE_OTHER = "\u0000other";
function neSelect(id, value, list, onPick, opts) {
  const o = opts || {};
  const d = o.path || null, typing = !!(d && d.other[id]);
  const s = el("select", { id, class: "mono", onchange: e => {
    if (e.target.value === NE_OTHER) { d.other[id] = true; neRender(); setTimeout(() => { const f = $(id + "-path"); if (f) f.focus(); }, 0); return; }
    if (d) d.other[id] = false;
    onPick(e.target.value);
  } });
  if (o.none !== false) s.append(el("option", { value: "", text: o.none || "—", selected: !value && !typing }));
  for (const it of list) {
    const v = typeof it === "string" ? it : it.value;
    s.append(el("option", { value: v, text: typeof it === "string" ? it : it.text, selected: v === value && !typing, disabled: typeof it === "string" ? false : !!it.off }));
  }
  if (value && !list.some(it => (typeof it === "string" ? it : it.value) === value)) s.append(el("option", { value, text: value, selected: !typing }));
  if (!d) return s;
  s.append(el("option", { value: NE_OTHER, text: t("neOtherPath"), selected: typing }));
  if (!typing) return s;
  return el("div", { class: "ne-pathpick" }, s, el("input", { id: id + "-path", type: "text", class: "mono ne-path", spellcheck: "false", autocomplete: "off", placeholder: t("nePathHint"),
    "aria-label": t("neOtherPath"), oninput: () => { neTouch(); neRefresh(); }, onchange: e => { const v = e.target.value.trim(); if (!v) return; d.other[id] = false; onPick(v); } }));
}
const neRedrawAfter = fn => (v, on) => { fn(v, on); neTouch(); neRender(); };
const neRefreshAfter = fn => (v, on) => { fn(v, on); neTouch(); neRefresh(); };
function neConfigRow(d, r) {
  const ne = neState(), w = wbState();
  // Only files Core reads as valid premium configs are offered (with the helper; without it, what this page read as
  // one); the others named config are counted under the choice.
  const all = neConfigPaths().map(p => [p, w.helper ? neMat("configs", p) : neConfig(p)]);
  const items = all.filter(([, x]) => !x || x.state === "ok" || x.state === "loading").map(([p, x]) => ({ value: p, text: p + (x && x.state === "ok" ? " · " + x.config.batchId : "") }));
  // A compiler's own config (tsconfig.json) is nobody's evaluation config: not worth a line.
  const others = all.filter(([p, x]) => x && x.state === "bad" && !/(?:^|[\\/])[jt]sconfig[^\\/]*$/u.test(p)).map(([p]) => p);
  const pick = neSelect("ne-config", d.config, items, neRedrawAfter(v => {
    if (w.helper && !neConfigPaths().includes(v)) ne.extra.configs.push(v);
    d.config = v; d.seeded = null; d.cardId = ""; d.saved = null;
  }), { none: items.length ? "—" : t("neNoConfigs"), path: w.helper ? d : null });
  let note = null;
  if (ne.mats.error) note = wbErrorWord(ne.mats.error);
  else if (!items.length && !d.config) note = w.helper ? (w.suggest ? t("neNoConfigsHelper") : t("neConnecting")) : t("neNoConfigsFile");
  else if (r && r.state === "ok") {
    const m = w.helper ? neMat("configs", d.config) : null, sha = (m && m.sha) || r.sha || null;
    note = [r.config.purpose || t("neNoPurpose"), r.config.kind !== "evaluation" ? t("wbKind") + " " + r.config.kind : null,
      w.helper ? el("span", { class: "ne-core", "data-tip": sha || null }, t("neCoreValid", { s: sha ? sha.slice(7, 15) : "—" })) : t("nePageRead")].filter(Boolean);
    note = note.flatMap((x, i) => (i ? [" · ", x] : [x]));
  }
  else if (r && r.state === "loading") note = t("neReading");
  else if (r) note = r.state === "bad" ? t("neNotConfigLong") : wbErrorWord(r.error);
  const row = neRow("config", t("neConfig"), pick, { for: "ne-config", note, tip: t("neConfigTip") });
  if (others.length) row.lastChild.append(neOthers(others));
  return row;
}
// The files named config that cannot be chosen, by name and with the reason: a team whose own config has a slip in it finds it
// here. Why is asked of the helper only when the list is opened.
function neOthers(paths) {
  const ne = neState(), w = wbState(), why = ne.why || (ne.why = new Map());
  const ask = () => { for (const p of paths.slice(0, 20)) if (w.helper && !why.has(p)) { why.set(p, null); wbApi("POST", "/api/read-config", { path: p }).then(() => why.set(p, "config_invalid"), e => why.set(p, e.code || "helper_unreachable")).then(draw); } };
  const list = el("ul"), draw = () => clear(list).append(...paths.map(p => el("li", null, el("span", { class: "mono", text: p }), why.get(p) ? el("span", { class: "ne-other-why", text: why.get(p) === "config_json" ? t("neOtherJson") : why.get(p) === "config_invalid" ? t("neOtherShape") : wbErrorWord(why.get(p)) }) : null)));
  draw();
  return el("details", { class: "ne-others", open: ne.othersOpen ? true : null, ontoggle: e => { ne.othersOpen = e.currentTarget.open; if (ne.othersOpen) ask(); } },
    el("summary", { text: t(paths.length === 1 ? "neOtherConfig1" : "neOtherConfigs", { n: paths.length }) }), list);
}
const neTutorItems = c => c.tutors.map(m => ({ value: m.id, main: m.id, sub: [m.label, m.provider + "/" + m.model].filter(Boolean).join(" · "), tip: t("nePinned", { v: m.version }) }));
// A language is offered by its own name only (UX-01): the config and the plan keep their codes (en, zh-CN).
const NE_LANG_NAME = { en: "English", "zh-CN": "中文" };
const neLangItems = langs => [...langs].sort((a, b) => NE_LANGS.indexOf(a) - NE_LANGS.indexOf(b))
  .map(l => ({ value: l, main: NE_LANG_NAME[l] || l, plain: !!NE_LANG_NAME[l] }));
function neCardRows(d) {
  const lock = neLock(d.cards), w = wbState(), ne = neState();
  const dirPick = neSelect("ne-cards", d.cards, neCardDirs(), neRedrawAfter(v => { if (w.helper && !neCardDirs().includes(v)) ne.extra.cards.push(v); d.cards = v; d.cardId = ""; }),
    { path: w.helper ? d : null });
  const rows = [neRow("cards", t("neCardsDir"), dirPick, { for: "ne-cards", tip: t("neCardsDirTip"),
    note: lock && lock.state === "ok" ? t(lock.from === "core" ? "neLockCore" : "neLockFromPlans", { n: lock.cards.length, r: lock.rulesVersion || "—" }) : null })];
  const cards = lock && lock.state === "ok" ? lock.cards : [];
  if (cards.length && !d.cardId && d.cardScope === "one") d.cardId = cards[0].id;
  // Each card as Core lists it: id, version and the start of its content hash (the whole hash on hover).
  const cardItems = cards.map(c => ({ value: c.id, main: c.id, sub: "v" + c.version + (c.contentHash ? " · " + String(c.contentHash).replace(/^sha256:/u, "").slice(0, 8) : ""), tip: c.contentHash || null }));
  const freeCard = () => el("input", { id: "ne-card-id", type: "text", class: "mono", value: d.cardId, spellcheck: "false", autocomplete: "off", placeholder: t("neCardIdHint"),
    oninput: e => { d.cardId = e.target.value.trim(); neTouch(); neRefresh(); } });
  const why = !lock ? null : lock.state === "loading" ? t("neReading") : lock.state === "ok" ? null : lock.state === "none" ? t("neLockNone")
    : lock.state === "error" ? wbErrorWord(lock.error) : t("neLockBad");
  if (d.mode === "quick") {
    rows.push(neRow("card", t("neCard"), cards.length ? neChoices("radio", "ne-card", cardItems, [d.cardId], neRefreshAfter(v => { d.cardId = v; })) : freeCard(),
      { group: cards.length > 0, for: cards.length ? null : "ne-card-id", note: why }));
  } else {
    const scope = el("div", { class: "ne-scope" }, neChoices("radio", "ne-scope", [
      { value: "all", main: t("neScopeAll"), sub: cards.length ? t("neScopeAllN", { n: cards.length }) : t("neScopeAllSub") },
      { value: "one", main: t("neScopeOne"), sub: t("neScopeOneSub") }], [d.cardScope], neRedrawAfter(v => { d.cardScope = v; if (v === "one" && !d.cardId && cards.length) d.cardId = cards[0].id; })));
    if (d.cardScope === "one") scope.append(cards.length ? neSelect("ne-card-one", d.cardId, cardItems.map(c => ({ value: c.value, text: c.main + " · " + c.sub })), neRefreshAfter(v => { d.cardId = v; }), { none: false }) : freeCard());
    rows.push(neRow("scope", t("neCardScope"), scope, { group: true, note: why || t("neScopeLimit") }));
  }
  return rows;
}
function neRunRow(d) {
  const w = wbState();
  const tape = neSelect("ne-tape", d.tape, neTapes(), neRedrawAfter(v => { d.tape = v; }), { path: w.helper ? d : null });
  return neRow("mode", t("neRunMode"), el("div", { class: "ne-inline" }, el("span", { class: "ne-fixed", text: t("wbMode_offline_replay") }), el("span", { class: "faint", text: t("neTape") }), tape),
    { note: w.helper ? t("neRunModeNote") : t("neRunModeNoteFile"), tip: t("neRunModeTip") });
}
function neJudgeRow(d, r) {
  const fixture = r.value.syntheticJudgeRubric === "fixture";
  if (fixture && d.target === "run") return neRow("rubric", t("neRubric"), el("span", { class: "ne-fixed", text: t("neRubricFixture") }), { note: t("neRubricFixtureNote") });
  if (d.target === "calibrate") return null;
  const pick = neSelect("ne-judge-prompts", d.judgePrompts, neJudgePrompts(), neRedrawAfter(v => { d.judgePrompts = v; }), { path: wbState().helper ? d : null });
  return neRow("rubric", t("neRubric"), pick, { for: "ne-judge-prompts", note: d.judgePrompts ? null : t("neRubricNeeded"), tip: t("neRubricTip") });
}
// What the config fixes and this form does not change: who plays the student, who judges, by which contract, at which
// prices, under which budget. Never replaced behind the person's back; changing them is choosing another config.
function neFixed(c, d, withBudget) {
  const who = (m, judge) => (m ? el("span", { class: "ne-who" }, judge === true ? judgeEl(m.id) : el("span", { class: "mono", text: m.id }), el("span", { class: "faint", text: m.provider + "/" + m.model + " @" + m.version })) : "—");
  const judges = el("div", { class: "ne-whos" }, ...c.judges.map(j => who(j, true)), ...c.alternates.map(j => el("span", { class: "ne-alt" }, who(j, true), judgeName(j.id) === j.id ? el("span", { class: "faint small", text: t("neAlternate") }) : null)));
  // In a full evaluation the group heading above names these already.
  const quick = d.mode === "quick", ne = neState();
  const box = el(quick ? "details" : "div", { class: "ne-fixed-box", open: quick && ne.fixedOpen ? true : null, ontoggle: quick ? e => { ne.fixedOpen = e.currentTarget.open; } : null }, quick ? el("summary", null, el("span", { class: "ne-sub", text: t("neFixedQuick") }),
    el("span", { class: "faint", text: t("neFixedLine", { s: c.student ? c.student.model : "—", j: c.judges.length, b: wbUsd(c.budgetUsd) }) })) : null,
    neRow("student", t("neStudent"), who(c.student)),
    neRow("panel", t("nePanel"), judges, { tip: t("nePanelTip") }),
    neRow("contract", t("neContract"), el("span", { class: "mono", text: c.judgeConfigVersion || "—" }), { tip: t("neContractTip") }),
    neRow("prices", t("wbPrices"), el("span", { class: "mono", text: c.prices || "—" })));
  if (withBudget) box.append(neRow("budget", t("wbBudget"), el("span", { class: "num", text: wbUsd(c.budgetUsd) + " · " + t("wbReserve") + " " + wbUsd(c.reserveUsd) + " · " + t("wbHardCap") + " "
    + (c.hardCapUsd == null ? t("neCapDefault") : wbUsd(c.hardCapUsd)) }), { tip: t("wbHardCapTip") }));
  box.append(el("p", { class: "ne-note small", text: t("neFixedNote") }));
  return box;
}
function neQuickRows(form, d, r) {
  const c = r.config;
  form.append(neRow("tutor", t("wbTutors"), neChoices("radio", "ne-tutor", neTutorItems(c), d.tutors || [], neRefreshAfter(v => { d.tutors = [v]; })), { group: true }));
  form.append(...neCardRows(d));
  form.append(neRow("lang", t("wbLanguages"), neChoices("radio", "ne-lang", neLangItems(c.languages), d.languages || [], neRefreshAfter(v => { d.languages = [v]; })), { group: true }));
  form.append(neRow("repeats", t("wbRepeats"), neSteps(neNumber("ne-repeats", d.repeats, "1", "1", v => { d.repeats = v; })), { for: "ne-repeats", tip: t("neRepeatsTip") }));
  form.append(neRunRow(d));
  const j = neJudgeRow(d, r);
  if (j) form.append(j);
  form.append(neRow("elig", t("neEligibility"), el("span", { class: "ne-fixed", text: t("neEligQuick") }), { note: t("neEligQuickNote") }));
  form.append(neFixed(c, d, true));
  form.append(neAdvanced(d, ["batchId", "out"]));
}
function neFullRows(form, d, r) {
  const c = r.config;
  const group = key => form.append(el("h3", { class: "ne-sub ne-group", text: t("neGroup_" + key) }));
  group("purpose");
  const target = el("div", { class: "wb-target", role: "radiogroup", "aria-labelledby": "ne-k-target" }, ...["run", "calibrate"].map(v => el("label", { class: "wb-seg" + (d.target === v ? " on" : "") },
    el("input", { type: "radio", name: "ne-target", id: "ne-target-" + v, value: v, checked: d.target === v, onchange: () => { d.target = v; neTouch(); neRender(); } }), t("wbTarget_" + v))));
  form.append(neRow("target", t("wbTarget"), target, { note: d.target === "calibrate" ? t("neTargetCalNote") : null }));
  form.append(neRow("purpose", t("nePurpose"), el("input", { id: "ne-purpose", type: "text", value: d.purpose || "", placeholder: " ", autocomplete: "off", oninput: e => { d.purpose = e.target.value; neTouch(); neRefresh(); } }),
    { for: "ne-purpose", tip: t("nePurposeTip") }));
  form.append(neRow("elig", t("neEligibility"), el("span", { class: "ne-fixed", text: t("neEligFull") }), { note: t("neEligFullNote") }));
  group("scope");
  form.append(neRow("tutors", t("wbTutors"), neChoices("checkbox", "ne-tutors", neTutorItems(c), d.tutors || [], neRefreshAfter((v, on) => {
    const all = c.tutors.map(x => x.id), cur = d.tutors || all;
    d.tutors = on ? all.filter(x => cur.includes(x) || x === v) : cur.filter(x => x !== v);
  })), { group: true }));
  form.append(...neCardRows(d));
  form.append(neRow("langs", t("wbLanguages"), neChoices("checkbox", "ne-langs", neLangItems(NE_LANGS), d.languages || [], neRefreshAfter((v, on) => {
    const cur = d.languages || [];
    d.languages = on ? [...cur, v] : cur.filter(x => x !== v);
  })), { group: true, note: d.languages && d.languages.some(l => !c.languages.includes(l)) ? t("neLangAdded") : null }));
  form.append(neRow("repeats", t("wbRepeats"), neSteps(neNumber("ne-repeats", d.repeats, "1", "1", v => { d.repeats = v; })), { for: "ne-repeats", tip: t("neRepeatsTip") }));
  group("panel");
  form.append(neFixed(c, d, false));
  group("budget");
  const money = (k, label, tip) => neRow(k, label, neNumber("ne-" + k, d[k] !== undefined ? d[k] : c[k], "0.01", "0", v => { d[k] = v === null && c[k] === null ? undefined : v; }, { empty: k !== "budgetUsd" }),
    { for: "ne-" + k, tip, note: k === "hardCapUsd" && (d[k] !== undefined ? d[k] : c[k]) == null ? t("neCapDefault") : null });
  form.append(money("budgetUsd", t("wbBudget"), t("wbBudgetTip")), money("reserveUsd", t("wbReserve"), t("wbReserveTip")), money("hardCapUsd", t("wbHardCap"), t("wbHardCapTip")));
  group("materials");
  const j = neJudgeRow(d, r);
  if (j) form.append(j);
  if (d.target === "calibrate") {
    for (const [k, label] of WB_CAL_FIELDS) {
      const id = "ne-cal-" + k;
      form.append(neRow("cal-" + k, t(label), [el("input", { id, type: "text", class: "mono", value: d.cal[k] || "", spellcheck: "false", autocomplete: "off",
        placeholder: k === "probe-id" ? t("wbProbeIdsHint") : t("wbOptional"), list: k === "student-tape" ? id + "-list" : null,
        oninput: e => { d.cal[k] = e.target.value.trim(); neTouch(); neRefresh(); } }), k === "student-tape" ? el("datalist", { id: id + "-list" }, ...neTapes().map(v => el("option", { value: v }))) : null],
        { for: id }));
    }
  }
  form.append(neRow("versions", t("neVersions"), ident([[t("wbPrices"), c.prices || "—", "mono"], [t("neContract"), c.judgeConfigVersion || "—", "mono"],
    [t("neRules"), (neLock(d.cards) || {}).rulesVersion || "—", "mono"]]), { note: t("neVersionsNote") }));
  group("run");
  form.append(neRunRow(d));
  form.append(neAdvanced(d, ["batchId", "out"]));
}
// A number field: empty is null where the config may leave the value out; a value that is not a number keeps the
// field's text and is reported by the page's checks.
// A small whole number: a step down and up beside it, and drawn sideways with the mouse it goes along.
function neSteps(input) {
  const set = v => { const n = Math.max(Number(input.min) || 0, v); if (!Number.isSafeInteger(n) || String(n) === input.value) return; input.value = String(n); input.dispatchEvent(new window.Event("input", { bubbles: true })); };
  const step = (by, d) => { const s = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true" }); s.append(svg("path", { d })); return el("button", { type: "button", class: "ne-by", tabindex: "-1", "aria-label": t(by < 0 ? "neLess" : "neMoreOne"), onclick: () => set((Number(input.value) || 0) + by) }, s); };
  input.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" || e.button || document.activeElement === input) return;
    const x = e.clientX, from = Number(input.value) || 0; let went = false;
    const move = ev => { const d = Math.round((ev.clientX - x) / 13); if (!went && Math.abs(ev.clientX - x) < 6) return; went = true; ev.preventDefault(); set(from + d); };
    const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); if (went) input.blur(); };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  });
  return el("span", { class: "ne-steps" }, step(-1, "M5 10h10"), input, step(1, "M5 10h10M10 5v10"));
}
function neNumber(id, value, step, min, set, opts) {
  const o = opts || {};
  return el("input", { id, type: "number", step, min, value: value ?? "", placeholder: " ", inputmode: "decimal", class: "ne-num",
    oninput: e => { const s = e.target.value; set(s === "" ? (o.empty ? null : NaN) : Number(s)); neTouch(); neRefresh(); } });
}
// The settings most runs leave alone: the batch id (a new id starts a new ledger entry) and the output folder.
function neAdvanced(d, keys) {
  const ne = neState();
  const det = el("details", { class: "ne-adv", open: ne.advOpen ? true : null }, el("summary", { text: t(d.mode === "quick" ? "neAdjust" : "neAdvanced") }));
  det.addEventListener("toggle", () => { ne.advOpen = det.open; });
  const field = (k, label, tip) => neRow("adv-" + k, label, el("input", { id: "ne-adv-" + k, type: "text", class: "mono", value: d[k] || "", placeholder: " ", spellcheck: "false", autocomplete: "off",
    oninput: e => { d[k] = e.target.value.trim(); if (k === "batchId") d.autoId = false; neTouch(); neRefresh(); } }), { for: "ne-adv-" + k, tip });
  for (const k of keys) det.append(k === "batchId" ? field("batchId", t("wbBatchId"), t("wbBatchIdTip")) : field("out", t("wbOut"), t(d.mode === "quick" ? "neOutQuickTip" : "neOutTip")));
  det.append(el("p", { class: "ne-note small" }, t("neAdvMore"), " ", el("button", { type: "button", class: "btn-quiet ne-link", onclick: () => setView("workbench") }, t("viewWorkbench"))));
  return det;
}

// From a problem in the summary to the field it is about, opened if it is folded away.
function neToField(id) {
  const f = $(id);
  if (!f) return;
  for (let n = f.closest("details"); n; n = n.parentElement.closest("details")) n.open = true;
  // What a fold lets out can take the caret only once it is drawn, a frame or a few later.
  let frames = 40;
  const go = () => {
    f.focus({ preventScroll: true });
    if (document.activeElement !== f && --frames) window.requestAnimationFrame(go);
    else f.scrollIntoView({ block: "center", behavior: smooth() ? "smooth" : "auto" });
  };
  go();
}
// ---------- the summary beside the form ----------
function neSummary(d) {
  const w = wbState(), b = neBuild(d), problems = neProblems(d, b);
  const box = el("aside", { class: "ne-sum", id: "ne-sum", "aria-labelledby": "ne-sum-h" });
  box.append(el("h3", { class: "ne-sub", id: "ne-sum-h", text: t("neSumTitle") }));
  if (!b) { box.append(el("p", { class: "small faint", text: t("neSumEmpty") })); return box; }
  const c = b.r.config;
  // Positions as this page counts them; Core's plan is the count that holds.
  const T = (d.tutors || []).length, L = (d.languages || []).length, R = d.repeats;
  const lock = neLock(d.cards), C = d.cardScope === "one" ? 1 : lock && lock.state === "ok" ? lock.cards.length : null;
  const size = d.target === "calibrate" ? t("neSizeCal") : C == null || !Number.isSafeInteger(R) ? t("neSizeOpen", { t: T, l: L, r: Number.isSafeInteger(R) ? R : "?" })
    : oneOf(t("neSize", { t: T, c: C, l: L, r: R, n: T * C * L * R }));
  // Three figures say it all: how many conversations, where the money stops, whether a plan can be made of it. The button
  // stands right under them; what stands behind them follows, folded into one line.
  const [count, bed] = neBuds(d, lock), lit = (node, k) => { node.dataset.k = k; return node; };
  box.append(el("div", { class: "ne-three" }, lit(count || fig(t("neThreeSize"), "—", null, { cls: "na" }), "size"),
    lit(fig(t("neThreeMoney"), wbUsd(b.edited.config.budgetUsd), t("neThreeReplay"), { cls: "small-num", tip: t("wbBudgetTip") }), "money"),
    lit(fig(t("neThreeGo"), t(problems.length ? "neThreeNo" : "neThreeYes"), problems.length ? t(problems.length === 1 ? "neThreeLeft1" : "neThreeLeft", { n: problems.length }) : null, { cls: "word" }), "go")));
  // Making the plan: the helper asks Core; without it, the same plan command to copy, and the edited config to save.
  const row = el("div", { class: "wb-actions" });
  if (w.helper) {
    const ready = !!(w.helper.hello && w.helper.hello.plan);
    row.append(el("button", { type: "button", class: "btn-primary", id: "ne-make", disabled: !!w.busy || !!problems.length || !ready || b.sha === undefined,
      onclick: () => neBusy("plan", () => neMakePlan(d)) }, w.busy === "plan" ? t("wbPlanning") : t("wbMakePlan")));
  } else if (b.changed.length) {
    row.append(el("button", { type: "button", class: "btn-primary", onclick: () => neDownload(b.edited.config, b.name) }, t("neDownload")));
  }
  if (d.mode === "quick" && b) row.append(el("button", { type: "button", class: "btn-quiet ne-link", onclick: neToFull }, t("neToFull")));
  if (w.error && w.errorFrom === "ne") row.append(el("span", { class: "wb-err small", text: wbErrorSay() }));
  if (w.dropped && !w.busy) row.append(el("span", { class: "small faint wb-dropped", text: t("wbLateDropped") }));
  box.append(row);
  if (problems.length) box.append(el("div", { class: "ne-problems", role: "status" }, el("h4", { class: "ne-sum-k", text: t("neProblems") }), el("ul", null, ...problems.map(p => (p.field ? el("li", null, el("button", { type: "button", class: "ne-to", onclick: () => neToField(p.field) }, p.text)) : el("li", { text: p }))))));
  if (bed) box.append(bed);
  // Core's materials check says the structure is valid, and leaves fit (the plan's) and eligibility (unassessed) open.
  const ne = neState();
  const mats = w.helper ? (ne.mats.error ? wbErrorWord(ne.mats.error) : t("neMatsLine", { c: t("neCompat_" + (ne.mats.compatibility || "plan_required")), q: t("neQual_" + (ne.mats.qualification || "unassessed")) }))
    : t("neMatsPage");
  const facts = [[t("neSumSize"), size, t("neSizeTip")], [t("neEligibility"), t(d.mode === "quick" ? "neEligQuickShort" : "neEligFullShort")], [t("neRunMode"), t("wbMode_offline_replay")],
    [t("neSumMaterials"), mats, t("neMatsTip")]];
  const more = el("details", { class: "ne-more", open: ne.moreOpen ? true : null }, el("summary", { text: [b.changed.length ? t("neChangedN", { n: b.changed.length }) : t("neChangedNone"), t(d.mode === "quick" ? "neEligQuickShort" : "neEligFullShort")].join(" · ") }));
  more.addEventListener("toggle", () => { ne.moreOpen = more.open; });
  more.append(el("dl", { class: "ne-facts" }, ...facts.flatMap(([k, v, tip]) => [el("dt", { class: tip ? "hint" : null, text: k, "data-tip": tip || null, tabindex: tip ? "0" : null }), el("dd", { text: v })])));
  // What changes against the chosen config, field by field, with the value before and after.
  const was = { batchId: c.batchId, languages: c.languages.join(", "), repeats: c.repeats, budgetUsd: wbUsd(c.budgetUsd), reserveUsd: wbUsd(c.reserveUsd),
    hardCapUsd: c.hardCapUsd == null ? "—" : wbUsd(c.hardCapUsd), tutors: c.tutors.map(x => x.id).join(", "), purpose: c.purpose || "—" };
  const now = { batchId: b.edited.config.batchId, languages: (b.edited.config.languages || []).join(", "), repeats: b.edited.config.repeats, budgetUsd: wbUsd(b.edited.config.budgetUsd),
    reserveUsd: wbUsd(b.edited.config.reserveUsd ?? null), hardCapUsd: b.edited.config.hardCapUsd == null ? "—" : wbUsd(b.edited.config.hardCapUsd),
    tutors: (b.edited.config.tutors || []).map(x => x.id).join(", "), purpose: b.edited.config.purpose || "—" };
  if (b.changed.length) more.append(el("h4", { class: "ne-sum-k", text: t("neChangedN", { n: b.changed.length }) }), el("dl", { class: "ne-changes" }, ...b.changed.flatMap(k => [el("dt", { text: t("neField_" + k) }),
    el("dd", { "data-k": "was-" + k }, el("span", { class: "was mono", text: String(was[k]) }), el("span", { class: "to", "aria-label": t("neTo") }, " → "), el("span", { class: "mono", text: String(now[k]) }))])));
  box.append(more);
  if (!w.helper && b.changed.length) box.append(el("p", { class: "ne-note small" }, t("neSaveAs"), " ", el("span", { class: "mono", text: b.path })));
  const argv = WB.planArgv(d.target, neOptions(d, b.path), "runs/workbench/plans/" + (b.edited.config.batchId || "plan") + ".plan.json");
  const ps = WB.psLine(argv);
  const cmd = wbCmd(t("wbPlanCmd"), ps ? "New-Item -ItemType Directory -Force -Path 'runs/workbench/plans' | Out-Null; " + ps : null, { tip: t("wbPlanCmdTip") });
  // With the helper the button plans; the same plan as a PowerShell line stays one click away.
  if (w.helper) {
    const ne = neState(), det = el("details", { class: "ne-cmd", open: ne.cmdOpen ? true : null }, el("summary", { text: t("neCmdShow") }), cmd);
    det.addEventListener("toggle", () => { ne.cmdOpen = det.open; });
    box.append(det);
  } else box.append(cmd);
  if (!w.helper) box.append(el("p", { class: "ne-note small", text: DEMO ? t("neSumDemo") : t("neSumFile") }));
  neLit(box, d);
  return box;
}
// What a change of the form changes on the slip lights up there for a moment: the figure, the line in the list of changes, and
// the folded line while that list is closed.
function neLit(box, d) {
  const ne = neState(), was = ne.slip, now = { of: d.mode + "|" + (d.config || ""), said: Object.fromEntries([...box.querySelectorAll("[data-k]")].map(n => [n.dataset.k, n.textContent])) };
  ne.slip = now;
  if (!was || was.of !== now.of) return;
  let hidden = false;
  for (const n of box.querySelectorAll("[data-k]")) {
    if (n.closest(".ne-bed") || was.said[n.dataset.k] === n.textContent) continue;
    n.classList.add("lit");
    if (n.closest(".ne-more:not([open])")) hidden = true;
  }
  if (hidden || Object.keys(was.said).some(k => !(k in now.said))) { const s = box.querySelector(".ne-more:not([open]) > summary"); if (s) s.classList.add("lit"); }
}
// What this setup would run, one bud for each conversation, in a row for each tutor. Every change of the setup redraws the
// summary; the nursery moves only the buds that came or went (look/nursery.js).
const NE_BUDS_MOST = 240;
function neBuds(d, lock) {
  const cards = d.cardScope === "one" ? [d.cardId || "card"] : lock && lock.state === "ok" ? lock.cards.map(c => c.id || String(c)) : null;
  const n = cards && Number.isSafeInteger(d.repeats) && d.repeats > 0 ? (d.tutors || []).length * cards.length * (d.languages || []).length * d.repeats : 0;
  if (d.target === "calibrate" || !n) return [null, null];
  const count = fig(t("neThreeSize"), fmtInt(n), n === 1 && st.lang === "en" ? t("neBuds1") : t("neBudsN"));
  if (n > NE_BUDS_MOST) return [count, null];
  const bed = el("div", { class: "ne-bed", "aria-hidden": "true" });
  for (const tutor of d.tutors) bed.append(el("div", { class: "ne-bed-tutor" }, d.tutors.length > 1 ? el("span", { class: "mono small", text: tutor }) : null,
    el("span", { class: "bed-row" }, ...cards.flatMap(c => d.languages.flatMap(l => Array.from({ length: d.repeats }, (_, i) => el("span", { class: "bp", "data-k": [tutor, c, l, i].join("|"), "data-s": "sown", "data-tip": [tutor, c, langShort(l), "#" + (i + 1)].join(" · ") })))))));
  return [count, el("figure", { class: "ne-buds" }, NURSERY.bed(bed, "new"))];
}
function neDownload(config, name) {
  const blob = new Blob([neConfigText(config)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// The workbench's busy rule (one helper call at a time, redraws held), with errors kept for this view.
function neBusy(kind, fn) {
  const w = wbState();
  wbBusy(kind, async () => {
    try { await fn(); } catch (e) { w.errorFrom = "ne"; throw e; }
  });
  neRefresh();
}
// Core's plan of the form, through the workbench's one request (app/11): a late answer is dropped there.
async function neMakePlan(d, opts) {
  const w = wbState();
  const renewed = neRenew(d, neConfig(d.config));
  if (renewed) { neTouch(); neRender(); }
  const b = neBuild(d), fp = neFp(d);
  if (!b || !fp) return;
  const lock = neLock(d.cards);
  const cards = lock && lock.state === "ok" && lock.from === "core" ? (d.cardScope === "one" ? lock.cards.filter(c => c.id === d.cardId) : lock.cards)
    .map(c => ({ id: c.id, version: c.version, contentHash: c.contentHash })) : null;
  // The setup as it was pressed, frozen before anything is awaited (R05): an edit or a switch of way in while the
  // fingerprint below is worked out drops this press, and nothing is sent for it.
  const mode = d.mode, edited = b.changed.length ? JSON.parse(JSON.stringify(b.edited.config)) : null;
  const snap = wbSnap(d.target, cfg => neOptions(d, cfg), edited, d.config);
  // The fingerprint of the config as the helper writes it, worked out before Core is asked, never left out: a press
  // that comes before it is known (the stale plan's "plan now", a resume's "plan again") waits for it.
  let sha = edited ? b.sha : b.r.sha || null;
  if (edited && sha === undefined) sha = await wbSha(b.text);
  // What the page shows, to hold Core's plan against (app/11, wbDiffers, wbUnheld): the config's fingerprint as Core
  // gave it when it was read (or of the edited config exactly as the helper writes it), and the cards of the chosen
  // scope as Core listed them, which this view always shows.
  const expect = { configSha: sha || null, cards, needCards: true };
  const ans = await wbRequestPlan(snap);
  if (!ans) return;
  if (ans.saved) d.saved = { path: ans.saved.path, gen: ans.gen };
  const n = w.plans.filter(p => p.ne && p.ne.mode === mode && !p.ne.found).length + 1;
  w.errorFrom = "ne";
  const entry = wbTakePlan(ans, t("nePlanFrom_" + mode, { n }),
    { from: "new-" + mode, expect, ne: { fp, mode, text: ans.saved ? b.text : neConfigText(b.r.value), wrote: !!ans.saved, configPath: ans.form.options[0][1], renewed } });
  if (!entry) return;
  if (!w.error) w.errorFrom = null;
  w.planSel = w.plans.length - 1;
  w.streamSel = null;
  d.plan = entry;
  if (!(opts && opts.stay)) setTimeout(() => { if (st.view === "new") wbGoOn("wb-2"); }, 0);
}

// The setup's config and card folder read again (a file changed on disk after it was read): Core is asked again, and
// the plan made before stands for an earlier setup if what it read changed.
function neReread(d) {
  const ne = neState();
  ne.reads.delete(d.config);
  ne.mats.configs.delete(d.config);
  if (d.cards) ne.mats.cards.delete(d.cards);
  neRender();
}
// ---------- Plate II's note: whose plan this is ----------
function nePlanNote(d, found) {
  if (!found) return null;
  if (found.current && found.entry.ne && found.entry.ne.renewed) return el("p", { class: "ne-found ne-renewed small", text: t("neNewBatch", { b: found.entry.plan.batchId }) });
  if (!found.current) {
    return el("div", { class: "wb-stale ne-stale", role: "status" }, el("strong", { text: t("neStaleTitle") }), el("span", { text: t("neStale") }),
      wbState().helper ? el("button", { type: "button", class: "btn-quiet", disabled: !!wbState().busy || !!neProblems(d, neBuild(d)).length, onclick: () => neBusy("plan", () => neMakePlan(d)) }, t("neReplan")) : null);
  }
  if (found.how === "found") return el("p", { class: "ne-found small", text: t(found.entry.source === "sample" ? "neFoundSample" : "neFoundFile", { f: found.entry.path }) });
  return null;
}
function neEmptyPlan() {
  const w = wbState();
  return w.helper ? t("neEmptyHelper") : DEMO ? t("neEmptyDemo") : t("neEmptyFile");
}

// ---------- Plate IV: confirming, and what authorization means here ----------
// Making a plan, confirming it and authorizing a run are three acts. Core makes the plan; the person confirms that
// this plan, made from this setup, is the one to run; authorization (a paid or live run) belongs to the existing
// launcher outside this page, which never gives it.
// The spec view (app/19) lends it its own config words (opts.cfg, none) and one more line to tick (opts.items: where the
// plan comes from).
function neConfirmPlate(d, found, opts) {
  const o = opts || {};
  const entry = found.entry, plan = entry.plan, sec = el("section", { class: "sec wb-plate ne-confirm", id: "wb-4", "aria-labelledby": "wb-4-title" });
  const confirmed = neConfirmed(found), gate = wbGate(entry);
  if (!entry.ticks) entry.ticks = new Set();
  const ticks = entry.ticks;
  sec.append(wbHead(4, "neKind_confirm", confirmed ? t("neConfirmedTitle") : t("neConfirmTitle")));
  const n = plan.counts, b = WB.budgetLine(plan), rows = WB.callRows(plan);
  const sum = k => (rows.length && rows.every(r => r[k] != null) ? rows.reduce((a, r) => a + r[k], 0) : null);
  const within = b.within === true ? "yes" : b.within === false ? "no" : "unknown";
  const check = neShaCheck(entry);
  const cfg = "cfg" in o ? o.cfg : (neConfig(d.config) || {}).config || null;
  const items = [
    ["size", t("neRevSize"), [n.new === n.jobs ? t("neRevSizeNew", { n: n.jobs }) : t("neRevSizeV", { n: n.jobs, line: t("wbCountsLine", { n: n.new, c: n.complete, r: n.restart, u: n.unknown }) }),
      t("neRevCalls", { l: sum("logical") ?? "—", x: sum("transport") ?? "—" })]],
    ["money", t("neRevMoney"), [b.simulated ? t("wbSimulated") : null, t(b.simulated ? "neRevMoneyIf" : "neRevMoneyV", { e: wbUsd(b.envelope), s: t("wbEnvStatus_" + plan.costEnvelopeUsd.status), b: wbUsd(b.budget), h: wbUsd(b.hardCap) })
      + " · " + t("wbWithin_" + within)].filter(Boolean), within === "no" ? "bad" : null],
    ["issues", t("neRevIssues"), [t("neRevIssuesV", { b: plan.blockers.length, w: plan.warnings.length, u: plan.unchecked.length })], plan.blockers.length ? "bad" : null],
    ["versions", t("neRevVersions"), [t("neRevConfig", { s: (plan.configSha256 || "—").slice(0, 19) + "…", c: t("neSha_" + check) }),
      plan.cards.map(c => c.id + "@" + c.version).join(", ") || "—",
      [cfg ? t("wbPrices") + " " + (cfg.prices || "—") : null, cfg ? t("neContract") + " " + (cfg.judgeConfigVersion || "—") : null, "commit " + String(plan.generatedBy.gitCommit || "—").slice(0, 10)].filter(Boolean).join(" · ")],
      check === "differs" ? "bad" : null],
    ...(o.items || []),
  ];
  // Every way in but the quick test ticks each line before the confirmation.
  const full = d.mode !== "quick", blocked = plan.status === "blocked";
  // Ticks and the confirmation only where the plan can be confirmed at all (the workbench's rule, app/11).
  const can = found.current && !gate && !confirmed;
  const list = el("div", { class: "ne-review", role: full ? "group" : null, "aria-label": full ? t("neRevGroup") : null });
  for (const [k, label, lines, cls] of items) {
    const id = "ne-rev-" + k;
    list.append(el("div", { class: "ne-rev" + (cls ? " " + cls : "") },
      full ? el("input", { type: "checkbox", id, checked: confirmed || ticks.has(k), disabled: !can, onchange: e => { if (e.target.checked) ticks.add(k); else ticks.delete(k); renderNewLive(); } }) : el("span", { class: "ne-rev-dot", "aria-hidden": "true" }),
      el(full ? "label" : "span", { class: "ne-rev-k", for: full ? id : null, text: label }),
      el("div", { class: "ne-rev-v" }, ...lines.map(x => el("span", { text: x })))));
  }
  // Core's pre-run checks for this plan (B8-A preflight, P-8, app/22): before the lines to tick, shown as Core says
  // them and never a permission: the confirmation and the start stay with canRun, wbGate and /api/run.
  sec.append(preBlock(entry), list);
  const act = el("div", { class: "wb-actions ne-confirm-row" });
  if (!found.current) act.append(el("span", { class: "small faint", text: o.stale || t("neHoldStale") }));
  else if (blocked) act.append(el("span", { class: "small wb-err", text: t("neBlocked") }));
  else if (gate === "file") act.append(el("span", { class: "small faint ne-noconfirm", text: DEMO ? t("neNoConfirmDemo") : t("neNoConfirmFile") }));
  else if (gate) act.append(el("span", { class: "small faint ne-noconfirm", text: t("wbGateShort_" + gate), "data-tip": wbGateWord(entry, gate) }));
  else if (confirmed) act.append(el("span", { class: "ne-done", text: t("neConfirmedAt", { t: new Date(entry.confirm.at).toLocaleTimeString(st.lang === "zh" ? "zh-CN" : "en-GB") }) }),
    el("button", { type: "button", class: "btn-quiet", onclick: () => { entry.confirm = null; entry.ticks = null; renderNewLive(); } }, t("neUnconfirm")));
  else {
    const all = !full || items.every(([k]) => ticks.has(k));
    act.append(el("button", { type: "button", class: "btn-primary", id: "ne-confirm", disabled: !all, onclick: () => {
      wbConfirm(entry);
      renderNewLive();
      wbGoOn("wb-5");
    } }, t("neConfirm")));
    if (full && !all) act.append(el("span", { class: "small faint", text: t("neTickAll") }));
  }
  sec.append(act);
  // Authorization, apart from confirmation.
  const auth = plan.command.executionRequiresAuthorization;
  sec.append(el("div", { class: "ne-auth" + (auth ? " need" : "") }, el("h3", { class: "ne-sub", text: t("neAuth") }),
    el("p", { class: "small", text: auth ? t("neAuthNeeded") : plan.mode === "offline_replay" ? t(wbState().helper ? "neAuthNone" : "neAuthNoneFile") : t("neAuthOther") })));
  return sec;
}

// ---------- the address ----------
function neHash(p) { const ne = st.ne; if (ne && ne.mode !== "quick") p.mode = ne.mode; if (ne && ne.proto && ne.proto !== "premium") p.proto = ne.proto; return p; }
// The protocol (B9-B) and the way in, each under the same rule: naming the same again changes nothing.
function neApplyHash(p) { neSwitch(NE_MODES.includes(p.mode) ? p.mode : "quick"); prSwitch(p.proto); return true; }
