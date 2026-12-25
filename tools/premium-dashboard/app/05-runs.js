// Observatory, part 5 of 24: Local notes, the drawer's time line and the All conversations list with its search.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, GLASS, M, calm, catWhen, clear, code, colon, el, fmtInt, glassFields, hint, innerWidth, isPicked, isSpot, kindOf, langShort,
  leadTitle, mark, openRun, openRunId, renderRail, saveFile, secs, specimen, specimenData, spotText, st, studentData, studentSpecimen,
  syncHash, t, tOr, usd, views, whenShort, whoOf, whyText, wireField */
/* exported noteUi, textBox, timelineSection */

// ---------- notes ----------
// Notes live in this browser only (localStorage), as one notes file. When the browser refuses storage, they last as long
// as the tab and the page says so; Export writes them to a file, Import merges a file back (the newer copy of a note wins).
const NOTES_KEY = "premium-dashboard-notes";
let notesList = null, notesSaved = true, notesMsg = "";
function allNotes() {
  if (notesList) return notesList;
  try { const raw = localStorage.getItem(NOTES_KEY); notesList = raw ? M.readNotes(JSON.parse(raw)).notes : []; } catch { notesList = []; }
  return notesList;
}
function storeNotes(list) {
  notesList = list;
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(M.notesFile(list, new Date().toISOString()))); notesSaved = true; } catch { notesSaved = false; }
}
const notesOf = runId => allNotes().filter(x => x.runId === runId);
const noteId = () => "note-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
// The list behind the drawer shows how many notes each run has; it catches up after every change.
const afterNotesChange = () => { if (st.view === "runs" && st.dataset) renderRunsOnly(); };
function exportNotes() {
  const at = new Date().toISOString();
  saveFile(JSON.stringify(M.notesFile(allNotes(), at), null, 2) + "\n", "observatory-notes-" + at.slice(0, 10) + ".json", "application/json");
}
async function importNotes(file) {
  try {
    const got = M.readNotes(JSON.parse(await file.text()));
    const before = allNotes().length;
    storeNotes(M.mergeNotes(allNotes(), got.notes));
    notesMsg = t("notesImported", { n: got.notes.length, k: allNotes().length - before }) + (got.dropped ? " " + t("notesDropped", { n: got.dropped }) : "");
  } catch { notesMsg = t("notesBadFile"); }
  afterNotesChange();
}
function notesBar() {
  const n = allNotes().length;
  const file = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ""; if (f) await importNotes(f); } });
  return el("div", { class: "notes-bar" },
    el("span", { class: "small muted", "data-tip": t("notesTip"), text: n ? t("notesLocal", { n }) : t("notesNone") }),
    n ? el("button", { type: "button", class: "btn-quiet", onclick: exportNotes }, t("notesExport")) : null,
    el("button", { type: "button", class: "btn-quiet", onclick: () => file.click() }, t("notesImport")), file,
    !notesSaved ? el("span", { class: "small stopped", text: t("notesNotSaved") }) : null,
    notesMsg ? el("span", { class: "small muted", role: "status", text: notesMsg }) : null);
}
// The words selected inside one message's text, if the selection lies there.
function selectedIn(msg) {
  try {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return "";
    const text = msg.querySelector(":scope > .text");
    return text && text.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.toString().trim() : "";
  } catch { return ""; }
}
// The notes of one message: a button for its header and the notes under it, with an editor in place.
function noteUi(att, role, num, msg) {
  const runId = openRunId, rec = st.dataset.runs.find(x => x.runId === runId);
  const here = x => x.attempt === att.attempt && x.role === role && (role === "student" ? x.n === num : x.turn === num);
  const box = el("div", { class: "notes" });
  let picked = "";
  const draw = editing => {
    clear(box);
    for (const x of notesOf(runId).filter(here)) box.append(editing && editing.id === x.id ? editor(x) : card(x));
    if (editing && !editing.id) box.append(editor(editing));
    const ta = box.querySelector("textarea");
    if (ta) ta.focus({ preventScroll: true });
  };
  const write = list => { storeNotes(list); draw(null); afterNotesChange(); };
  function editor(x) {
    const ta = el("textarea", { class: "note-input", rows: "3", placeholder: t("notePh"), "aria-label": t("noteLabel") });
    ta.value = x.text || "";
    const save = () => {
      const text = ta.value.trim();
      if (!text && !x.quote) { draw(null); return; }
      const note = { id: x.id || noteId(), runId, batchId: rec ? rec.batchId : null, attempt: att.attempt, role, n: role === "student" ? num : null, turn: role === "tutor" ? num : null,
        quote: x.quote || "", text, at: new Date().toISOString() };
      write(M.mergeNotes(allNotes().filter(y => y.id !== note.id), [note]));
    };
    ta.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
      if (e.key === "Escape") { e.stopPropagation(); draw(null); }
    });
    return el("div", { class: "note editing" }, x.quote ? el("q", { class: "note-quote", text: x.quote }) : null, ta,
      el("div", { class: "note-actions" }, el("button", { type: "button", onclick: save }, t("noteSave")), el("button", { type: "button", class: "btn-quiet", onclick: () => draw(null) }, t("noteCancel")),
        el("span", { class: "small faint", text: t("noteKeys") })));
  }
  const card = x => el("div", { class: "note" }, x.quote ? el("q", { class: "note-quote", text: x.quote }) : null, x.text ? el("p", { class: "note-text", text: x.text }) : null,
    el("div", { class: "note-meta" }, el("span", { class: "small faint", text: whenShort(x.at) }),
      el("button", { type: "button", class: "btn-quiet", onclick: () => draw(x) }, t("noteEdit")),
      el("button", { type: "button", class: "btn-quiet", onclick: () => write(allNotes().filter(y => y.id !== x.id)) }, t("noteDelete"))));
  // The selection is read on pointer down, before a click can clear it.
  const button = el("button", { type: "button", class: "btn-quiet note-add", "data-tip": t("noteAddTip"), onpointerdown: () => { picked = selectedIn(msg); },
    onclick: () => { const q = picked || selectedIn(msg); picked = ""; draw({ id: null, quote: q.slice(0, 600), text: "" }); } }, "✎ " + t("noteAdd"));
  draw(null);
  return { button, box };
}

// ---------- the drawer's time line ----------
// Every call of the conversation on one time axis, a row each: the bar is the model's own time, the dotted lead-in the
// wait before a retry. Tutor, student and judge differ in fill as well as colour, so the roles read without colour.
const ROLE_ORDER = ["tutor", "student", "judge"];
const dur = ms => {
  if (ms == null) return "—";
  if (ms < 60000) return secs(ms);
  const m = Math.round(ms / 60000);
  return m < 60 ? t("minutes", { m }) : t("hours", { h: Math.floor(m / 60), m: m % 60 });
};
function tlStep(span) {
  for (const x of [500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000, 1800000]) if (span / x <= 6) return x;
  return 3600000;
}
function timelineSection(tl) {
  const roles = [...ROLE_ORDER, ...Object.keys(tl.byRole).filter(k => !ROLE_ORDER.includes(k))].filter(k => tl.byRole[k]);
  const sec = el("div", { class: "section timeline" }, el("h3", { text: t("timelineTitle") }),
    el("p", { class: "small muted", text: t("timelineSum", { n: tl.calls, list: roles.map(k => tOr("tlRole_" + k, k) + " " + tl.byRole[k].calls + " · " + secs(tl.byRole[k].latency)).join(st.lang === "zh" ? "；" : "; "),
      w: tl.wait ? t("timelineWait", { w: secs(tl.wait) }) : "" }) }));
  tl.groups.forEach((g, i) => {
    if (tl.groups.length > 1 || g.scoringId) sec.append(el("h4", { class: "tl-group", text: g.scoringId ? t("tlRescoring", { id: g.scoringId }) + (g.startedAt ? " · " + whenShort(g.startedAt) : "")
      : i === 0 ? t("tlRun") + (g.startedAt ? " · " + whenShort(g.startedAt) : "") : t("tlLater", { d: dur(g.afterMs) }) + (g.startedAt ? " · " + whenShort(g.startedAt) : "") }));
    sec.append(waterfall(g));
  });
  const sw = (cls, label) => el("span", { class: "tl-key" }, el("i", { class: cls, "aria-hidden": "true" }), label);
  sec.append(el("div", { class: "tl-legend small" }, roles.map(k => sw("tl-bar " + (ROLE_ORDER.includes(k) ? k : "other"), tOr("tlRole_" + k, k))),
    tl.wait ? sw("tl-wait", t("tlWaitKey")) : null, tl.groups.some(g => g.calls.some(c => c.error)) ? sw("tl-bar err", t("tlErrKey")) : null));
  return sec;
}
function waterfall(g) {
  const span = Math.max(g.span, 1), step = tlStep(span), pc = x => (Math.max(0, x) / span) * 100;
  const ticks = [];
  for (let x = 0; x <= span + 1e-9; x += step) ticks.push(x);
  const box = el("div", { class: "tl", role: "list" });
  const tick = x => (x === 0 ? "0" : step >= 60000 ? dur(x) : t("sec", { v: +(x / 1000).toFixed(step < 1000 ? 1 : 0) }));
  box.append(el("div", { class: "tl-row tl-axis", "aria-hidden": "true" }, el("span"), el("div", { class: "tl-track" }, ticks.map(x => el("span", { style: "left:" + pc(x) + "%", text: tick(x) }))), el("span")));
  for (const c of g.calls) {
    const role = ROLE_ORDER.includes(c.role) ? c.role : "other";
    const tip = ["#" + (c.n ?? "?") + " · " + tOr("role_" + c.role, c.role) + (c.model ? " · " + c.model : ""), t("tlAt", { s: dur(c.start) }),
      c.latency != null ? t("tlTook", { s: secs(c.latency) }) : t("tlNoLatency"), c.wait ? t("tlWaited", { s: secs(c.wait) }) : null,
      c.outputTokens != null ? t("tlOut", { n: fmtInt(c.outputTokens) }) : null, c.usd != null ? (c.costEstimated ? "≈ " : "") + usd(c.usd) : null,
      c.finishReason ? c.finishReason : null, c.error ? t("tlError", { e: code(c.error) }) : null].filter(Boolean).join(" · ");
    const track = el("div", { class: "tl-track" });
    if (c.wait) track.append(el("i", { class: "tl-wait", style: `left:${pc(c.start - c.wait)}%;width:${pc(c.wait)}%` }));
    track.append(el("i", { class: "tl-bar " + role + (c.error ? " err" : "") + (c.latency == null ? " unknown" : ""), style: `left:${pc(c.start)}%;width:${c.latency == null ? 0 : pc(c.latency)}%` }));
    box.append(el("div", { class: "tl-row" + (c.error ? " err" : ""), role: "listitem", tabindex: "0", "data-tip": tip, "aria-label": tip },
      el("span", { class: "tl-label" }, el("span", { class: "mono faint", text: "#" + (c.n ?? "?") }), " " + tOr("tlRole_" + c.role, c.role)),
      track, el("span", { class: "tl-val" + (c.error ? " stopped" : ""), text: c.error ? "✕ " + code(c.error) : c.latency == null ? "—" : secs(c.latency) })));
  }
  return el("div", { class: "tl-box" }, box);
}

// ---------- All conversations ----------
const hasTransport = v => M.transportOf([v.record], null).some(x => x.error);
// What the search's key:value parts read beyond the record itself.
const runInfo = v => ({ state: [kindOf(v), v.state], reasons: [...(v.reasons || []), ...(v.pending || [])], hasNote: notesOf(v.record.runId).length > 0,
  disagree: v.disagreements.length > 0, transportError: hasTransport(v) });
// The search box. The list re-renders as you type (after a short pause) and the caret stays where it was.
let searchTimer = null;
function searchBar(rf) {
  const input = el("input", { type: "search", id: "run-search", class: "search-input", value: rf.q, placeholder: t("searchPh"), "aria-label": t("searchLabel"),
    "aria-describedby": "search-help", autocomplete: "off", spellcheck: "false",
    oninput: e => {
      rf.q = e.target.value; st.limit = 100;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const was = document.activeElement === $("run-search"), at = was ? $("run-search").selectionStart : null;
        renderRunsOnly();
        const next = $("run-search");
        if (was && next) { next.focus({ preventScroll: true }); try { next.setSelectionRange(at, at); } catch { /* not a text field */ } }
        syncHash();
      }, 180);
    } });
  return el("div", { class: "search" }, input, el("p", { id: "search-help", class: "small faint search-help", text: t("searchHelp") }));
}
// Where a search hit was said: who, which message or turn, and whether it was a reply sent back.
const hitWhere = (h, n) => (h.role === "student" ? t("student") + " " + t("msgN", { n: h.n }) : t("tutor") + " " + t("turnN", { n: h.turn }))
  + (h.draft ? " · " + t("hitDraft") : "") + (n > 1 ? " · " + t("hitMore", { n: n - 1 }) : "") + colon();
// About 90 characters around the first word found, with an ellipsis where the text was cut.
function snippet(text, query) {
  const s = String(text || ""), r = M.hitRanges(s, query)[0];
  if (!r || s.length <= 90) return s;
  const from = Math.max(0, Math.min(r[0] - 30, s.length - 90)), to = Math.min(s.length, from + 90);
  return (from > 0 ? "…" : "") + s.slice(from, to) + (to < s.length ? "…" : "");
}
// A text with the search's words marked.
function marked(text, query) {
  const s = String(text ?? ""), ranges = query && !query.empty ? M.hitRanges(s, query) : [];
  if (!ranges.length) return [s];
  const out = [];
  let k = 0;
  for (const [a, b] of ranges) { if (a > k) out.push(s.slice(k, a)); out.push(el("mark", { text: s.slice(a, b) })); k = b; }
  if (k < s.length) out.push(s.slice(k));
  return out;
}
// The words of the list's search, marked in the drawer's transcript while the list is on screen.
const drawerQuery = () => ((st.view === "runs" || (st.view === "dossier" && st.dossier && st.dossier.ch === "evidence")) && st.runFilter.q ? M.parseQuery(st.runFilter.q) : null);
const textBox = text => el("div", { class: "text" }, marked(text, drawerQuery()));
// The conversation as its plant, laid along the line: how many turns it took, how much help each gave, and how it ended.
// Its sheet reaches a little over the line's two rules (spill). On a narrower sheet the plants come smaller, so the columns after them stay in sight.
const bedSize = () => { const s = innerWidth > 1600 || innerWidth <= 860 ? .74 : innerWidth > 1279 ? .56 : .42; return { w: 372 * s, h: Math.round(58 * s), k: 21 * s, step: 20 * s, spill: Math.round(9 * s) }; };
function layPlant(v, beds) {
  const r = v.record, rr = M.isCalibrationKind(r.batchKind) ? M.reportRun(st.dataset, r.runId) : null;
  const d = M.isCalibrationKind(r.batchKind) ? studentData(r, rr ? rr.run : null) : specimenData(v);
  if (!d.n) return el("span", { class: "faint", text: "—" });
  const c = el("canvas", { class: "bed", "aria-hidden": "true" });
  beds.push(size => GLASS.lay(c, d, { ...size, step: Math.min(size.step, (size.w - size.k * 2.8) / d.n), seed: GLASS.seedOf(r.runId) }));
  return c;
}
// Drawn when the flowers are there, and again when a window of another width asks for another size.
let bedsDrawn = [], bedsWidth = 0;
const drawBeds = () => { const size = bedSize(); bedsWidth = size.w; bedsDrawn.forEach(b => b(size)); };
window.addEventListener("resize", () => { if (bedsWidth && bedSize().w !== bedsWidth) drawBeds(); });
function renderRunsOnly() { clear($("runs")); renderRuns(views()); if (st.wall) glassFields($("runs")); }
// ---------- a look at the conversation pointed at ----------
// Beside the list stands its plant, larger, and how it began: the first three things said in it. It follows the pointer
// once that rests on a line, and the line the arrow keys are on. Where the paper is too narrow for a column of its own it
// comes up over the end of the line instead (look.css, .peek).
const PEEK = { run: null, timer: 0, anim: 0 };
function peekAt(v, row, now) {
  window.clearTimeout(PEEK.timer);
  const pane = $("runs-peek");
  if (!pane || (v && PEEK.run === v.record.runId && pane.classList.contains("on"))) return;
  PEEK.timer = window.setTimeout(() => {
    if (!pane.isConnected) return;
    for (const x of $("runs").querySelectorAll("tr.peeked")) x.classList.remove("peeked");
    if (!v) { pane.classList.remove("on"); return; }
    if (row) row.classList.add("peeked");
    drawPeek(pane, v, row);
  }, now ? 0 : v ? 90 : 260);
}
function peekData(v) {
  const r = v.record, rr = M.isCalibrationKind(r.batchKind) ? M.reportRun(st.dataset, r.runId) : null;
  return M.isCalibrationKind(r.batchKind) ? studentData(r, rr ? rr.run : null) : specimenData(v);
}
function drawPeek(pane, v, row) {
  const r = v.record, d = GLASS.fold(peekData(v)), seed = GLASS.seedOf(r.runId), said = M.attemptsOf(r).at(-1).lines.filter(l => typeof l.text === "string" && l.text.trim()).slice(0, 3);
  const c = el("canvas", { "aria-hidden": "true" }), again = PEEK.run === r.runId;
  PEEK.run = r.runId;
  const open = () => openRun(r.runId, false, null, pane.stands ? { ...pane.stands(), seed } : null);
  clear(pane).append(el("button", { type: "button", class: "peek-plant", tabindex: "-1", "aria-label": t("peekOpen"), onclick: open }, c),
    el("div", { class: "peek-words" }, el("p", { class: "peek-what" }, mark(v), el("span", { class: "peek-turns" }, d.n ? t("turnsN", { n: r.end.tutorTurns }) : code(r.end.reason))),
      said.map(l => el("div", { class: "peek-line by-" + l.role }, el("span", { class: "peek-who", text: t(l.role === "tutor" ? "roomTeacher" : "roomStudent") }), el("p", { text: l.text.trim() }))),
      el("button", { type: "button", class: "btn-quiet peek-open", tabindex: "-1", onclick: open }, t("peekOpen") + " →")));
  pane.classList.add("on");
  if (row && window.getComputedStyle(pane).position === "fixed") { const q = row.getBoundingClientRect(); pane.style.top = Math.max(84, Math.min(window.innerHeight - pane.offsetHeight - 20, q.top + q.height / 2 - pane.offsetHeight / 2)) + "px"; } else pane.style.top = "";
  const paint = grow => {
    const W = c.parentNode.clientWidth, H = c.parentNode.clientHeight, k = Math.min(W * .30, H / (d.n * .72 + 2.1), 74), step = k * .72, x = W * .44, y = H - 6;
    if (!W || !H) return;
    const sheet = document.createElement("canvas"), L = GLASS.fit(sheet, W, H), O = GLASS.fit(c, W, H);
    GLASS.draw(L.g, d, { x, y, step, k, dpr: L.dpr, seed, grow });
    GLASS.shade(O.g, sheet, W, H, k * .42, k * .16, .34 * grow, 9); O.g.drawImage(sheet, 0, 0, W, H);
    pane.stands = () => { const q = c.getBoundingClientRect(); return { x: q.left + x, y: q.top + y, k, step: step * d.n / Math.max(1, d.turns || d.n) }; };
  };
  const run = ++PEEK.anim, t0 = window.performance.now(), tick = at => { if (run !== PEEK.anim || !c.isConnected) return; const u = Math.min(1, (at - t0) / 420); paint(.35 + .65 * (1 - (1 - u) ** 3)); if (u < 1) window.requestAnimationFrame(tick); };
  GLASS.large(() => { if (run === PEEK.anim && c.isConnected) paint(1); });
  GLASS.whenReady(() => { if (again || calm()) paint(1); else window.requestAnimationFrame(tick); });
}
// ---------- the same conversations as a wall of flowers ----------
// All of them on one screen: the plants are as large as the window lets them be. Pointed at, one says what it is.
function flowerWall(list, parts, partOf) {
  const wall = el("div", { class: "wall glass", "data-plot": "wall", "data-fold": "", "data-fit": "" });
  for (const [part, n] of [...parts].sort((a, b) => a[0] - b[0])) {
    const of = list.filter(v => partOf(v) === part), field = el("div", { class: "field", role: "group", "aria-label": t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation") + " " + n }, el("canvas", { class: "glass-row", "aria-hidden": "true" }),
      of.map(v => { const rr = M.isCalibrationKind(v.record.batchKind) ? M.reportRun(st.dataset, v.record.runId) : null; return M.isCalibrationKind(v.record.batchKind) ? studentSpecimen(v.record, rr ? rr.run : null) : specimen(v); }));
    field.kinless = true; wireField(field);
    if (parts.size > 1) wall.append(el("h3", { class: "wall-part" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "n", text: fmtInt(n) })));
    wall.append(field);
  }
  return wall;
}
function renderRuns(vs) {
  const box = $("runs"), rf = st.runFilter;
  const inState = (v, k) => k === "all" || (k === "unscorable" ? ["error", "student_invalid"].includes(v.state) : v.state === k);
  // The search box narrows everything below it, the state tabs' counts included; words also find where they were said.
  const query = M.parseQuery(rf.q), hits = new Map();
  const scoped = vs.filter(v => !rf.focus || ((!rf.focus.tutor || v.record.tutor.label === rf.focus.tutor) && (!rf.focus.card || v.record.card.id === rf.focus.card)
    && (!rf.focus.cardVersion || v.record.card.version === rf.focus.cardVersion)
    && (!rf.focus.version || M.versionKey(v.record) === rf.focus.version))).filter(v => {
    if (query.empty) return true;
    const m = M.matchRun(query, v.record, runInfo(v));
    if (m.ok && m.hits.length) hits.set(v.record.runId, m.hits);
    return m.ok;
  });
  // Superseded and calibration tabs appear only when such runs are loaded.
  const states = [["all", t("all")], ["scored", t("scored_state")], ["needs_review", t("needs_review")], ["unscorable", t("unscorable")], ["other_version", t("other_version")],
    ["superseded", t("superseded")], ["calibration", t("calibration")]].filter(([k]) => !M.NOT_EVALUATION.includes(k) || rf.state === k || scoped.some(v => v.state === k));
  let list = scoped.filter(v => inState(v, rf.state)).filter(v => !rf.disagree || v.disagreements.length).filter(v => !rf.spot || isSpot(v)).filter(v => !rf.transport || hasTransport(v));
  box.append(el("header", { class: "mast" }, leadTitle("runs-title", list.length === 1 ? "runsLeadOne" : "runsLead", list.length), notesBar()));
  box.append(searchBar(rf));
  box.append(el("div", { class: "tabs", role: "group", "aria-label": t("colState") }, states.map(([k, label]) => el("button", { type: "button", class: "tab", "aria-pressed": rf.state === k ? "true" : "false",
    onclick: () => { rf.state = k; st.limit = 100; renderRunsOnly(); } }, label + " " + scoped.filter(v => inState(v, k)).length)),
  el("div", { class: "seg runs-as", role: "group", "aria-label": t("runsAs") }, ["list", "wall"].map(k => el("button", { type: "button", class: "tab", "data-as": k, "aria-pressed": (st.wall ? "wall" : "list") === k ? "true" : "false",
    onclick: () => { if (!!st.wall === (k === "wall")) return; st.wall = k === "wall"; renderRunsOnly(); syncHash(); const b = box.querySelector(`.runs-as [data-as="${k}"]`); if (b) b.focus({ preventScroll: true }); } }, t("runsAs_" + k))))));
  box.append(el("div", { class: "toggles" },
    rf.focus ? el("span", { class: "focus" }, t("focus", { f: [rf.focus.tutor, rf.focus.version, rf.focus.card ? rf.focus.card + (rf.focus.cardVersion ? " v" + rf.focus.cardVersion : "") : null].filter(Boolean).join(" · ") }), el("button", { type: "button", class: "btn-quiet", onclick: () => { rf.focus = null; renderRunsOnly(); renderRail(views()); } }, t("clearFocus"))) : null,
    el("label", null, el("input", { type: "checkbox", id: "only-disagree", checked: rf.disagree, onchange: e => { rf.disagree = e.target.checked; renderRunsOnly(); } }), t("onlyDisagree")),
    el("label", null, el("input", { type: "checkbox", id: "only-spot", checked: rf.spot, onchange: e => { rf.spot = e.target.checked; renderRunsOnly(); } }), t("onlySpot")),
    rf.transport || scoped.some(hasTransport) ? el("label", null, el("input", { type: "checkbox", id: "only-transport", checked: rf.transport, onchange: e => { rf.transport = e.target.checked; renderRunsOnly(); } }), t("onlyTransport")) : null));
  // Newest first. Where kinds are mixed the scored tutors come before the calibrations and the replaced runs, each kind under its name.
  const partOf = v => 1 + M.NOT_EVALUATION.indexOf(v.state), parts = new Map();
  for (const v of list) parts.set(partOf(v), (parts.get(partOf(v)) || 0) + 1);
  list = list.slice().sort((a, b) => partOf(a) - partOf(b) || String(b.record.createdAt).localeCompare(String(a.record.createdAt)));
  if (!list.length) { box.append(el("p", { class: "empty-note", text: query.empty ? t("noData") : t("searchNone") })); return; }
  if (st.wall) { bedsDrawn = []; box.append(flowerWall(list, parts, partOf)); return; }
  const head = [t("ruleVerdict"), t("colCourse"), t("colTutor"), t("colCard"), t("colLang"), t("colEnd"), t("colTime")], beds = [];
  let body = null, part = -1;
  const bodies = [];
  for (const v of list.slice(0, st.limit)) {
    const r = v.record;
    if (partOf(v) !== part) {
      part = partOf(v); bodies.push(body = el("tbody"));
      if (parts.size > 1) bodies.splice(-1, 0, el("tbody", { class: "part-head" }, el("tr", null, el("th", { colspan: String(head.length), scope: "rowgroup" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "n", text: fmtInt(parts.get(part)) })))));
    }
    // A search hit opens the drawer at the message it was found in.
    const hit = (hits.get(r.runId) || [])[0] || null;
    const open = () => openRun(r.runId, false, hit ? { attempt: hit.attempt, n: hit.role === "student" ? hit.n : null, turn: hit.role === "tutor" ? hit.turn : null } : null);
    const why = rf.spot && isSpot(v) ? spotText(v) : whyText(v);
    const noteN = notesOf(r.runId).length;
    body.append(el("tr", { tabindex: "0", class: hit ? "has-hit" : null, "data-run": r.runId, onclick: open, onkeydown: e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const all = [...box.querySelectorAll("tr[data-run]")], to = all[all.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)];
      if (to) { e.preventDefault(); to.focus({ preventScroll: true }); to.scrollIntoView({ block: "nearest" }); }
    }, onfocus: e => peekAt(v, e.currentTarget, true), onpointerenter: e => { if (e.pointerType !== "touch") peekAt(v, e.currentTarget); } },
      el("td", { class: "verdict" }, mark(v), why ? el("div", { class: "why", text: why }) : null,
        noteN ? el("div", { class: "note-count", text: "✎ " + t("notesN", { n: noteN }) }) : null,
        isPicked(r.batchId, r.runId) ? el("div", { class: "note-count case-mark", text: "✓ " + t("caseMark") }) : null),
      el("td", { class: "course" }, layPlant(v, beds)),
      el("td", { class: "who", text: whoOf(r) }),
      el("td", { class: "card" }, el("span", { text: r.card.id }), v.olderCard ? el("span", { class: "older", text: "v" + r.card.version + " · " + t("olderCard") }) : null),
      el("td", { class: "lang", text: langShort(r.card.lang) + " #" + r.repeat.index }),
      el("td", { class: "muted end", text: code(r.end.reason) }),
      el("td", { class: "muted when", "data-tip": r.createdAt || null, text: catWhen(r.createdAt) })));
    // Where the words were found, across the whole row; clicking it opens the conversation there too.
    if (hit) body.append(el("tr", { class: "hit-row", onclick: open, "aria-hidden": "true" }, el("td", { colspan: String(head.length) },
      el("div", { class: "hit" }, el("span", { class: "hit-where", text: hitWhere(hit, (hits.get(r.runId) || []).length) }), el("span", { class: "hit-text" }, marked(snippet(hit.text, query), query))))));
  }
  const pane = el("aside", { class: "peek", id: "runs-peek", "aria-label": t("peekLabel") });
  box.append(el("div", { class: "runs-body", onpointerleave: () => { if (window.getComputedStyle(pane).position === "fixed") peekAt(null); } }, el("div", { class: "scroll-x" }, el("table", { class: "runs" }, el("thead", null, el("tr", null, head.map((h, i) => (i === 1 ? hint(el("th", { class: "course", text: h }), t("colCourseTip")) : el("th", { text: h }))))), bodies)), pane));
  // Where it has a column of its own it is never empty: the first line's conversation stands there to begin with.
  PEEK.run = null;
  if (window.getComputedStyle(pane).position === "sticky") peekAt(list[0], box.querySelector("tr[data-run]"), true);
  bedsDrawn = beds;
  GLASS.whenReady(drawBeds);
  if (list.length > st.limit) box.append(el("button", { type: "button", class: "more", onclick: () => { st.limit += 100; renderRunsOnly(); } }, t("showMore", { n: Math.min(100, list.length - st.limit) })));
}
