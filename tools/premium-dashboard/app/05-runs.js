// Observatory, part 5 of 24: Local notes, the drawer's time line and the All conversations list with its search.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, answerLine, answerRuns, askText, briefText, calm, cardName, catWhen, clear, code, colon, DOS, el, flowerMark,
  fmtInt, GLASS, glassFields, hint, innerWidth, isPicked, isSpot, kindOf, langShort, leadTitle, M, mark, nextSort, openRun,
  openRunId, plainSaid, plateNo, render, renderRail, renderTutorPage, saidBody, saveFile, secs, select, slideRows, sortHead,
  specimen, specimenData, st, studentData, studentSpecimen, syncHash, t, topsOf, tOr, tutorName, usd, views, WALL,
  whenShort, whoOf, whyText, wireField, yearIn */
/* exported notesElsewhere, NOTES_KEY, noteUi, textBox, timelineSection */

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
// A change is made to the notes as the browser keeps them now, not as this page read them: another window may have written since.
function changeNotes(change) {
  if (notesSaved) notesList = null;
  notesList = change(allNotes());
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(M.notesFile(notesList, new Date().toISOString()))); notesSaved = true; } catch { notesSaved = false; }
  window[notesSaved ? "removeEventListener" : "addEventListener"]("beforeunload", askToStay);
}
// Notes the browser would not keep are gone with the tab: it asks before it closes, until they are written to a file.
const askToStay = e => { if (allNotes().length) e.preventDefault(); };
function notesElsewhere() { if (notesSaved) { notesList = null; afterNotesChange(); } }
const notesOf = runId => allNotes().filter(x => x.runId === runId);
const noteId = () => "note-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
// The list behind the drawer shows how many notes each run has; it catches up after every change.
const afterNotesChange = () => { if (st.view === "runs" && st.dataset) renderRunsOnly(); };
function exportNotes() {
  const at = new Date().toISOString();
  saveFile(JSON.stringify(M.notesFile(allNotes(), at), null, 2) + "\n", "observatory-notes-" + DOS.localDay(at) + ".json", "application/json");
  window.removeEventListener("beforeunload", askToStay);
}
async function importNotes(file) {
  try {
    const got = M.readNotes(JSON.parse(await file.text()));
    let before = 0;
    changeNotes(list => { before = list.length; return M.mergeNotes(list, got.notes); });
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
// The notes of one message, written straight into the margin beside it: a line for each and an empty one after them. What is
// written stays when the line is left (and after a pause, so that nothing is lost); a line emptied is a note taken away.
function noteUi(att, role, num, msg) {
  const runId = openRunId, rec = st.dataset.runs.find(x => x.runId === runId);
  const here = x => x.attempt === att.attempt && x.role === role && (role === "student" ? x.n === num : x.turn === num);
  const box = el("div", { class: "notes" });
  // Said where the note was written, not only over the list: this browser does not keep it.
  const unkept = () => {
    for (const x of $("drawer").querySelectorAll(".note-unkept")) x.remove();
    if (!notesSaved && notesOf(runId).length) box.append(el("p", { class: "note-unkept small", role: "status" }, t("notesNotSaved") + " ", el("button", { type: "button", class: "btn-quiet", onclick: exportNotes }, t("notesExport"))));
  };
  const line = x => {
    const ta = el("textarea", { class: "note-line", rows: "1", placeholder: t("noteHere"), "aria-label": t("noteOn", { w: t(role === "student" ? "roomStudent" : "roomTeacher"), p: t(role === "student" ? "msgN" : "turnN", { n: num }) }), spellcheck: "false" }), q = el("q", { class: "note-quote", text: x.quote || "", hidden: !x.quote }), said = el("p", { class: "note-said", text: x.text || "" }), row = el("div", { class: "note" + (x.id ? "" : " blank") }, q, ta, said);   // said: the same words for a printed sheet, where a field would cut them
    let id = x.id || null, quote = x.quote || "", kept = x.text || "", timer = 0;
    ta.value = kept;
    const tall = () => { ta.style.height = "auto"; if (ta.isConnected) ta.style.height = ta.scrollHeight + "px"; };
    const keep = () => {
      window.clearTimeout(timer);
      const text = ta.value.trim();
      if (text === kept) return false;
      if (text && !id) { id = noteId(); row.classList.remove("blank"); box.append(line({})); }
      changeNotes(list => { const rest = list.filter(y => y.id !== id); return !text ? rest : M.mergeNotes(rest, [{ id, runId, batchId: rec ? rec.batchId : null, attempt: att.attempt, role, n: role === "student" ? num : null, turn: role === "tutor" ? num : null, quote, text, at: new Date().toISOString() }]); });
      kept = said.textContent = text; unkept();
      return true;
    };
    let changed = false;
    // Words selected in the message when the pen goes to the margin are quoted over the note.
    ta.addEventListener("pointerdown", () => { const said = id ? "" : selectedIn(msg).slice(0, 600); if (said) { quote = said; q.textContent = said; q.hidden = false; } });
    ta.addEventListener("input", () => { tall(); window.clearTimeout(timer); timer = window.setTimeout(() => { changed = keep() || changed; }, 900); });
    ta.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ta.blur(); }
      if (e.key === "Escape") { e.stopPropagation(); ta.value = kept; tall(); ta.blur(); }
    });
    ta.addEventListener("blur", () => {
      changed = keep() || changed;
      if (!ta.value.trim()) { if (row.classList.contains("blank")) { quote = ""; q.hidden = true; } else row.remove(); }
      if (changed) { changed = false; afterNotesChange(); }
    });
    if (kept) window.requestAnimationFrame(tall);
    return row;
  };
  box.append(...notesOf(runId).filter(here).map(line), line({}));
  if (notesOf(runId).slice(0, 1).some(here)) unkept();
  return box;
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
// ---------- what the list is asked for ----------
// The questions beside the search: how a conversation ended (its flower), its state, and three things worth a look. The
// last three may stand together; of the others only one at a time.
const inRunState = (v, k) => k === "all" || (k === "unscorable" ? ["error", "student_invalid"].includes(v.state) : v.state === k);
const endOf = v => (v.state === "scored" || v.state === "needs_review" ? kindOf(v) : null);
const ODD = [["disagree", "onlyDisagree", v => v.disagreements.length > 0], ["spot", "onlySpot", v => isSpot(v)], ["transport", "onlyTransport", v => hasTransport(v)]];
const langWord = l => (l === "zh-CN" ? t("langIs_zh") : l === "en" ? t("langIs_en") : l);
const stateWord = k => t(k === "scored" ? "scored_state" : k);
const focusWord = f => [f.tutor ? tutorName(f.tutor) : null, f.version, f.card ? cardName(f.card) + (f.cardVersion ? " v" + f.cardVersion : "") : null].filter(Boolean).join(" · ");
const inFocus = (v, f) => !f || ((!f.tutor || v.record.tutor.label === f.tutor) && (!f.card || v.record.card.id === f.card) && (!f.cardVersion || v.record.card.version === f.cardVersion) && (!f.version || M.versionKey(v.record) === f.version));
// What the questions leave of vs. The words of the search also find where they were said (hits); found is what the words and
// the chosen tutor or card leave, before any other question.
function askRuns(vs, rf) {
  const asked = readQ(rf.q), query = M.parseQuery(writeQ({ ...asked, kind: null })), hits = new Map();
  const found = vs.filter(v => inFocus(v, rf.focus)).filter(v => {
    if (query.empty) return true;
    const m = M.matchRun(query, v.record, runInfo(v));
    if (m.ok && m.hits.length) hits.set(v.record.runId, m.hits);
    return m.ok;
  });
  return { asked, query, hits, found, list: found.filter(v => (!asked.kind || endOf(v) === asked.kind) && inRunState(v, rf.state) && ODD.every(([k, , has]) => !rf[k] || has(v))) };
}
// They stand in one line, each with how many conversations it would leave. What is asked comes first, and a press takes it away.
function pickLine(box, vs, rf, { asked, found, list }) {
  const odd = (v, but) => ODD.every(([k, , has]) => k === but || !rf[k] || has(v)), chosen = [], rest = [];
  const press = change => {
    const was = new Map([...box.querySelectorAll(".sift")].map(b => [b.dataset.pick, b.getBoundingClientRect()])), key = document.activeElement && document.activeElement.dataset.pick, focus = rf.focus;
    change(); st.limit = 100; renderRunsOnly(); if (focus && !rf.focus) renderRail(views()); syncHash();
    const line = box.querySelector(".picks"), now = [...line.querySelectorAll(".sift")];
    line.scrollLeft = 0;
    if (!calm()) for (const b of now) {
      const a = was.get(b.dataset.pick), q = b.getBoundingClientRect(), dx = a ? a.left - q.left : 0, dy = a ? a.top - q.top : 0;
      if (!a) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      else if (Math.abs(dx) + Math.abs(dy) > 1) b.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3, .8, .25, 1)" });
    }
    const to = now.find(b => b.dataset.pick === key && !b.disabled) || now.find(b => b.dataset.pick === "all");
    if (key && to) to.focus({ preventScroll: true });
  };
  const pick = (key, word, n, on, change, more) => {
    const b = el("button", { type: "button", class: "sift" + (more && more.cls ? " " + more.cls : ""), "data-pick": key, disabled: !n && !on, "aria-pressed": on ? "true" : "false", onclick: () => press(change) }, more && more.mark ? more.mark : null,
      el("span", { class: "pick-t", text: word }), n == null ? null : el("span", { class: "n", text: fmtInt(n) }), on && key !== "all" ? el("span", { class: "pick-x", "aria-hidden": "true", text: "×" }) : null);
    (on && key !== "all" ? chosen : rest).push(b);
  };
  const ask = (state, kind) => () => { rf.state = state; rf.q = writeQ({ ...asked, kind }); };
  const free = rf.state === "all" && !asked.kind && !rf.focus && !ODD.some(([k]) => rf[k]);
  pick("all", t("all"), free ? list.length : askRuns(vs, { state: "all", q: writeQ({ ...asked, kind: null }) }).found.length, free, () => { ask("all", null)(); rf.focus = null; for (const [k] of ODD) rf[k] = false; });
  if (rf.focus) pick("focus", t("focus", { f: focusWord(rf.focus) }), found.length, true, () => { rf.focus = null; }, { cls: "focus" });
  for (const k of ["good", "flawed", "fail", "needs_review"]) {
    const on = asked.kind === k || (k === "needs_review" && rf.state === "needs_review" && !asked.kind), n = found.filter(v => endOf(v) === k && odd(v)).length;
    pick(k, t(k), n, on, on ? ask("all", null) : ask("all", k), { cls: "by-end", mark: flowerMark(k === "needs_review" ? "bud" : k, "by-end-head", 40) });
  }
  // The states no loaded conversation has, and "scored" (the first three flowers together), show only while they are chosen.
  for (const k of ["scored", "unscorable", "other_version", "superseded", "calibration"]) {
    const on = rf.state === k && !asked.kind;
    if (on || (k !== "scored" && found.some(v => inRunState(v, k)))) pick(k, stateWord(k), found.filter(v => inRunState(v, k) && odd(v)).length, on, on ? ask("all", null) : ask(k, null));
  }
  for (const [k, word, has] of ODD) {
    const n = found.filter(v => (!asked.kind || endOf(v) === asked.kind) && inRunState(v, rf.state) && odd(v, k) && has(v)).length;
    if (n || rf[k]) pick(k, t(word), n, rf[k], () => { rf[k] = !rf[k]; });
  }
  return el("div", { class: "picks", role: "group", "aria-label": t("colState") }, chosen, rest);
}
// Nothing found: a bud, and beside it every condition that narrows the list, with what would be there once it goes.
function emptyRuns(rf) {
  const asked = readQ(rf.q), asks = [], left = (f, over) => askRuns(views(f), { ...rf, ...over }).list.length;
  const add = (key, word, over, f) => asks.push({ key, word, n: left(f ? { ...st.f, ...f } : st.f, over), go: () => { Object.assign(rf, over); Object.assign(st.f, f); } });
  for (const [k, v] of asked.words) { const words = new Map(asked.words); words.delete(k); add(t("q_" + k), v, { q: writeQ({ ...asked, words }) }); }
  if (asked.rest.trim()) add(t("askWords"), asked.rest.trim(), { q: writeQ({ ...asked, rest: "" }) });
  if (asked.kind) add(t("colState"), t(asked.kind), { q: writeQ({ ...asked, kind: null }) });
  if (rf.state !== "all") add(t("colState"), stateWord(rf.state), { state: "all" });
  if (rf.focus) add(t("askFocus"), focusWord(rf.focus), { focus: null });
  for (const [k, word] of ODD) if (rf[k]) add("", t(word), { [k]: false });
  if (st.view === "runs") {
    if (st.f.batch !== "all") add(t("fBatch"), st.f.batch, {}, { batch: "all" });
    if (st.f.lang !== "all") add(t("fLang"), langWord(st.f.lang), {}, { lang: "all" });
  }
  const go = fn => () => { fn(); st.limit = 100; render(); syncHash(); const all = document.querySelector('#runs .sift[data-pick="all"]'); if (all) all.focus({ preventScroll: true }); };
  // What was typed can be a name nobody said in a conversation: then the names stand first, one press away.
  const typed = asked.rest.trim(), names = typed && !/["\s:]/u.test(typed) ? namesWith(typed.toLowerCase()) : [];
  const c = GLASS.keep(el("canvas", { class: "none-bud", "aria-hidden": "true" }), 150, 220);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, 150, 220); GLASS.draw(g, { n: 3, levels: [2, 1, 0], leaks: new Set(), left: false, kind: "needs_review" }, { x: 66, y: 214, step: 42, k: 50, dpr, seed: .62 }); });
  return el("div", { class: "runs-none" }, c, el("div", { class: "none-words" }, el("p", { class: "none-say", text: names.length ? t("noneSaid", { w: typed }) : asks.length ? t("noneFound") : t("noData") }),
    names.length ? el("div", { class: "none-asks none-names" }, names.map(x => el("button", { type: "button", class: "none-ask", onclick: () => takeWord(x) }, el("span", { class: "q-key", text: t("q_" + x.key) }), el("span", { class: "none-word", text: x.name }), el("span", { class: "n", text: t("qCount", { n: x.count }) })))) : null,
    asks.length && !names.length ? el("p", { class: "none-hint", text: t(asks.some(a => a.n) ? (asks.length > 1 ? "noneDrop" : "noneDropOne") : "noneDropAll") }) : null,
    asks.length ? el("div", { class: "none-asks" }, asks.map(a => el("button", { type: "button", class: "none-ask" + (a.n ? "" : " still-none"), "aria-label": t("qDrop", { v: a.word }) + (a.n ? ", " + t("qCount", { n: a.n }) : ""), onclick: go(a.go) },
      a.key ? el("span", { class: "q-key", text: a.key }) : null, el("span", { class: "none-word", text: a.word }), el("span", { class: "pick-x", "aria-hidden": "true", text: "×" }), el("span", { class: "n", text: a.n ? t("qCount", { n: a.n }) : t("noneStill") }))),
    asks.length > 1 ? el("button", { type: "button", class: "btn-quiet none-all", onclick: go(() => { Object.assign(rf, { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }); if (st.view === "runs") Object.assign(st.f, { batch: "all", lang: "all" }); }) }, t("noneAll")) : null) : null));
}
// ---------- the search box ----------
// What is searched is one text (rf.q, kept in the address). In it a tutor, a card or a batch written in quotes stands as a
// word of its own before the box, how a conversation ended is the flower pressed under it, and the rest is what one types.
const Q_WORD = /(^|\s)(tutor|card|batch):"([^"]+)"(?=\s|$)/giu, Q_KIND = /(^|\s)state:(good|flawed|fail|needs_review)(?=\s|$)/iu;
function readQ(q) {
  const words = new Map();
  let kind = null, rest = String(q || "").replace(Q_WORD, (all, sp, key, value) => { words.set(key.toLowerCase(), value); return " "; });
  rest = rest.replace(Q_KIND, (all, sp, k) => { kind = k.toLowerCase(); return " "; });
  return { words, kind, rest: rest === String(q || "") ? rest : rest.replace(/\s+/gu, " ").replace(/^ /u, "") };
}
const writeQ = ({ words, kind, rest }) => [...[...words].map(([k, v]) => k + ':"' + v + '"'), kind ? "state:" + kind : null, rest || null].filter(Boolean).join(" ");
// The list re-renders as you type (after a short pause) and the caret stays where it was; a word still being composed with
// an input method is left alone until it is done.
let searchTimer = null;
const SUGGEST = { at: -1, list: [], shut: true };
function runsAgain(focus) {
  const box = $("run-search"), was = focus || document.activeElement === box, at = was && !focus ? box.selectionStart : null, shut = SUGGEST.shut;
  renderRunsOnly();
  SUGGEST.shut = shut;     // the box that went away lost the focus, not the reader
  const next = $("run-search");
  if (was && next) { next.focus({ preventScroll: true }); const to = at == null ? next.value.length : at; try { next.setSelectionRange(to, to); } catch { /* not a text field */ } drawSuggest(); }
  syncHash();
}
function searchBar(rf) {
  const q = readQ(rf.q);
  const typed = e => {
    if (e.isComposing) return;
    rf.q = writeQ({ ...readQ(rf.q), rest: e.target.value }); st.limit = 100; SUGGEST.shut = false; SUGGEST.at = -1; drawSuggest();
    clearTimeout(searchTimer); searchTimer = setTimeout(runsAgain, 180);
  };
  const drop = key => { const now = readQ(rf.q); now.words.delete(key); rf.q = writeQ(now); st.limit = 100; runsAgain(true); };
  const input = el("input", { type: "search", id: "run-search", class: "search-input", value: q.rest, placeholder: q.words.size ? "" : t(innerWidth <= 560 ? "searchPhShort" : "searchPh"), "aria-label": t("searchLabel"),
    "aria-describedby": "search-help", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "run-suggest",
    oninput: typed, oncompositionend: e => typed({ target: e.target }), onfocus: () => drawSuggest(), onblur: () => { SUGGEST.shut = true; drawSuggest(); },
    onkeydown: e => {
      const n = SUGGEST.list.length;
      if (e.isComposing) return;
      const end = e.target.selectionStart === e.target.value.length && e.target.selectionEnd === e.target.value.length, on = e.key === "ArrowDown" || (e.key === "ArrowRight" && end), back = e.key === "ArrowUp" || (e.key === "ArrowLeft" && SUGGEST.at >= 0);
      if (n && (on || back)) { e.preventDefault(); SUGGEST.at = (SUGGEST.at + (on ? 1 : SUGGEST.at < 0 ? 0 : -1) + n) % n; drawSuggest(); return; }
      if (n && e.key === "Enter" && SUGGEST.at >= 0) { e.preventDefault(); takeWord(SUGGEST.list[SUGGEST.at]); return; }
      if (n && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); SUGGEST.shut = true; drawSuggest(); return; }
      if (e.key === "Backspace" && !e.target.value && q.words.size) { e.preventDefault(); drop([...q.words.keys()].at(-1)); }
    } });
  return el("div", { class: "search" }, el("div", { class: "q-line" }, [...q.words].map(([key, value]) => el("span", { class: "q-word" }, el("span", { class: "q-key", text: t("q_" + key) }), el("span", { text: value }),
    el("button", { type: "button", class: "q-drop", "aria-label": t("qDrop", { v: value }), onclick: () => drop(key) }, "×"))), input,
    // What the words could mean stands in the line itself, after them: nothing below is covered or moved.
    el("div", { class: "q-sheet", id: "run-sheet", hidden: true, onpointerdown: e => { if (!e.target.closest(".q-opt")) e.preventDefault(); } }, el("div", { id: "run-suggest", role: "listbox", "aria-orientation": "horizontal", "aria-label": t("qSuggest"), hidden: true }), el("p", { id: "search-help", class: "small search-help" }, el("span", { text: t("searchHelp") }), hint(el("span", { class: "search-all", text: t("searchAll") }), t("searchAllTip"))))));
}
// The names in the open data that hold the word being typed: tutors, cards, batches, each with how many conversations it has.
function suggestions() {
  const box = $("run-search"), m = box && /(?:^|\s)(?:(tutor|card|batch):)?"?([^\s":]*)$/iu.exec(box.value);
  if (!m || (!m[1] && !m[2]) || SUGGEST.shut) return [];
  return namesWith(m[2].toLowerCase(), m[1] ? m[1].toLowerCase() : null);
}
function namesWith(part, only) {
  const vs = views(), out = [];
  for (const [key, nameOf] of [["tutor", r => r.tutor.label], ["card", r => r.card.id], ["batch", r => r.batchId]]) {
    if (only && only !== key) continue;
    const n = new Map();
    for (const v of vs) { const name = String(nameOf(v.record) || ""); if (name && name.toLowerCase().includes(part)) n.set(name, (n.get(name) || 0) + 1); }
    const first = name => (name.toLowerCase().startsWith(part) ? 0 : 1);
    out.push(...[...n].sort((a, b) => first(a[0]) - first(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, only ? 6 : 3).map(([name, count]) => ({ key, name, count, part })));
  }
  return out;
}
function drawSuggest() {
  const list = $("run-suggest"), box = $("run-search");
  if (!list || !box) return;
  const all = SUGGEST.list = suggestions();
  if (SUGGEST.at >= all.length) SUGGEST.at = -1;
  // With nothing typed yet the sheet says what else can be written; with names in it, only the names.
  $("run-sheet").hidden = document.activeElement !== box || !(all.length || !st.runFilter.q); $("search-help").hidden = !!all.length;
  clear(list); list.hidden = !all.length; box.setAttribute("aria-expanded", all.length ? "true" : "false");
  all.forEach((x, i) => {
    const from = x.name.toLowerCase().indexOf(x.part);
    list.append(el("div", { role: "option", id: "q-opt-" + i, class: "q-opt" + (i && all[i - 1].key === x.key ? "" : " first"), "aria-selected": i === SUGGEST.at ? "true" : "false", onpointerdown: e => { e.preventDefault(); takeWord(x); } },
      el("span", { class: "q-key", text: t("q_" + x.key) }), el("span", { class: "q-name" }, x.name.slice(0, from), el("b", { text: x.name.slice(from, from + x.part.length) }), x.name.slice(from + x.part.length)), el("span", { class: "q-n", text: t("qCount", { n: x.count }) })));
  });
  if (SUGGEST.at >= 0) { box.setAttribute("aria-activedescendant", "q-opt-" + SUGGEST.at); $("q-opt-" + SUGGEST.at).scrollIntoView({ block: "nearest", inline: "nearest" }); } else box.removeAttribute("aria-activedescendant");
}
// A name taken from the list: it stands before the box, and what was typed to find it goes.
function takeWord(x) {
  const rf = st.runFilter, now = readQ(rf.q);
  clearTimeout(searchTimer);
  now.words.set(x.key, x.name.replace(/"/gu, "")); now.rest = now.rest.replace(/(?:^|\s)(?:(?:tutor|card|batch):)?"?[^\s":]*$/iu, "");
  rf.q = writeQ(now); st.limit = 100; SUGGEST.shut = true; SUGGEST.at = -1; runsAgain(true);
}
// Where a search hit was said: who, which message or turn, and whether it was a reply sent back.
const hitWhere = (h, n) => (h.role === "student" ? t("student") + " " + t("msgN", { n: h.n }) : t("tutor") + " " + t("turnN", { n: h.turn }))
  + (h.draft ? " · " + t("hitDraft") : "") + (n > 1 ? " · " + t("hitMore", { n: n - 1 }) : "") + colon();
// About 90 characters around the first word found, with an ellipsis where the text was cut. The marks of bold words, lists and
// formulas are left out, unless the words were found among them.
function snippet(hit, query) {
  const bare = plainSaid(hit), s = M.hitRanges(bare, query).length ? bare : String(hit.text || ""), r = M.hitRanges(s, query)[0];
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
// spots: places in the text marked already (what the judges quoted).
const textBox = (text, light, spots = []) => {
  const query = drawerQuery(), { set, nodes } = saidBody(text, { light, marks: [...spots, ...(query && !query.empty ? M.hitRanges(String(text ?? ""), query).map(([a, b]) => ({ a, b, cls: spots.length ? "found" : "" })) : [])] });
  return Object.assign(el("div", { class: "text" + (set ? " set" : ""), dir: "auto" }, nodes), { said: String(text ?? "") });     // words written from the right keep their own order
};
// The conversation as its plant, laid along the line: how many turns it took, how much help each gave, and how it ended.
// Its sheet reaches a little over the line's two rules (spill). On a narrower sheet the plants come smaller, so the columns after them stay in sight.
const BEDS = [[2299, 336, 46, 23, 23], [1600, 226, 42, 17.4, 16.8], [1439, 164, 38, 14, 12.4], [1279, 214, 38, 15, 15], [860, 160, 38, 14, 12.4], [0, 275, 43, 15.5, 14.8]];     // from this width of window: the sheet, a leaf, a turn
// Where the reasons lead (asked for what waits, or for what is worth a look) it steps back.
const reasonsLead = rf => rf.state === "needs_review" || !!rf.spot;
const bedSize = () => {
  if (innerWidth <= 560) return { up: true, w: 74, h: 88 };
  const [, w, h, k, step] = BEDS.find(x => innerWidth > x[0]) || BEDS.at(-1), q = reasonsLead(st.runFilter) && innerWidth > 1000 && innerWidth < 2300 ? 136 / w : 1;
  return { w: w * q, h, k: k * q, step: step * q, spill: Math.round(k * q * .4) };
};
function layPlant(v, beds) {
  const r = v.record, rr = M.isCalibrationKind(r.batchKind) ? M.reportRun(st.dataset, r.runId) : null;
  const d = M.isCalibrationKind(r.batchKind) ? studentData(r, rr ? rr.run : null) : specimenData(v);
  if (!d.n) return el("span", { class: "faint", text: "—" });
  const c = el("canvas", { class: "bed", "aria-hidden": "true" });
  beds.push(size => (size.up ? standPlant(c, d, size, r) : GLASS.lay(c, d, { ...size, step: Math.min(size.step, (size.w - size.k * 2.8) / d.n), seed: GLASS.seedOf(r.runId) })));
  return c;
}
// On a phone it stands at the head of its two lines instead; a long one has a piece of its stem left out.
function standPlant(c, d, { w, h }, r) {
  const f = GLASS.fold(d), k = Math.min(17, h / (f.n * .62 + 1.9)), { g, dpr } = GLASS.fit(c, w, h);
  GLASS.draw(g, f, { x: w * .46, y: h - 3, k, step: Math.min(k * .8, (h - 3 - k * 1.5) / f.n), dpr, seed: GLASS.seedOf(r.runId) });
}
// Drawn when the flowers are there, and again when a window of another width asks for another size.
let bedsDrawn = [], bedsWidth = 0;
const drawBeds = () => { const size = bedSize(); bedsWidth = size.w; bedsDrawn.forEach(b => b(size)); };
window.addEventListener("resize", () => { if (bedsWidth && bedSize().w !== bedsWidth) drawBeds(); });
// A day is written once: over its batch, or at the first line of it; after that the lines say the hour only.
const runTime = (iso, how) => { const at = new Date(iso); return Number.isNaN(at.getTime()) ? "" : at.toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", how); };
const runDay = iso => runTime(iso, { year: yearIn(iso), month: "short", day: "numeric" }) || "—", runClock = iso => runTime(iso, { hour: "2-digit", minute: "2-digit" });
function renderRunsOnly() { clear($("runs")); renderRuns(views()); if (st.wall) { glassFields($("runs")); sayWallSize(); } }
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
  const c = el("canvas", { "aria-hidden": "true" }), again = PEEK.run === r.runId, lean = .13 - (seed - .5) * .16;
  PEEK.run = r.runId;
  const open = pane.go || (() => openRun(r.runId, false, null, pane.stands ? { ...pane.stands(), seed } : null));
  clear(pane).append(el("button", { type: "button", class: "peek-plant", tabindex: "-1", "aria-label": t("peekOpen"), onclick: open }, c),
    el("div", { class: "peek-words" }, el("p", { class: "peek-what" }, mark(v), el("span", { class: "peek-turns" }, d.n ? t("turnsN", { n: r.end.tutorTurns }) : code(r.end.reason))),
      said.map(l => el("div", { class: "peek-line by-" + l.role }, el("span", { class: "peek-who", text: t(l.role === "tutor" ? "roomTeacher" : "roomStudent") }), el("p", { dir: "auto", text: plainSaid(l) }))),
      el("button", { type: "button", class: "btn-quiet peek-open", tabindex: "-1", onclick: open }, t("peekOpen"))));
  pane.classList.add("on");
  if (row && window.getComputedStyle(pane).position === "fixed") { const q = row.getBoundingClientRect(); pane.style.top = Math.max(84, Math.min(window.innerHeight - pane.offsetHeight - 20, q.top + q.height / 2 - pane.offsetHeight / 2)) + "px"; } else pane.style.top = "";
  const paint = grow => {
    const W = c.parentNode.clientWidth, H = c.parentNode.clientHeight, k = Math.min(W * .30, H / (d.n * .72 + 2.1), 74), step = k * .72, y = H - 6;
    if (!W || !H) return;
    // The foot stands over the first letters of the words below it, and the head leans in towards the middle.
    const x = GLASS.stand(d, { x: k * .5, y, step, k, seed, lean }, 0, W - 4, k * .1);
    const sheet = document.createElement("canvas"), L = GLASS.fit(sheet, W, H), O = GLASS.fit(c, W, H);
    GLASS.draw(L.g, d, { x, y, step, k, dpr: L.dpr, seed, grow, lean });
    GLASS.shade(O.g, sheet, W, H, k * .42, k * .16, .34 * grow); O.g.drawImage(sheet, 0, 0, W, H);
    pane.stands = () => { const q = c.getBoundingClientRect(); return { x: q.left + x, y: q.top + y, k, lean, step: step * d.n / Math.max(1, d.turns || d.n) }; };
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
    // What ran together stands together, over its batch's name; the name leaves only that batch.
    const beds = new Map(), group = el("section", { class: "wall-group" });
    for (const v of list) if (partOf(v) === part) { const id = v.record.batchId; beds.set(id, [...(beds.get(id) || []), v]); }
    if (parts.size > 1) group.append(el("h3", { class: "wall-part" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "sr-only", text: " " }), el("span", { class: "n", text: fmtInt(n) })));
    group.append(el("div", { class: "wall-beds" }, [...beds].map(([id, of]) => {
      const field = el("div", { class: "field", role: "group", "aria-label": id + " " + t("qCount", { n: of.length }) }, el("canvas", { class: "glass-row", "aria-hidden": "true" }),
        of.map(v => { const rr = M.isCalibrationKind(v.record.batchKind) ? M.reportRun(st.dataset, v.record.runId) : null; return M.isCalibrationKind(v.record.batchKind) ? studentSpecimen(v.record, rr ? rr.run : null) : specimen(v); }));
      field.kinless = true; wireField(field);
      return el("div", { class: "wall-bed", style: "--n:" + of.length }, field, beds.size + parts.size > 2 ? el("button", { type: "button", class: "wall-name", "data-tip": t("wallOnly"), onclick: () => takeWord({ key: "batch", name: id }) }, el("span", { text: id }), el("span", { class: "n", text: fmtInt(of.length) })) : null);
    })));
    wall.append(group);
  }
  // Held with Ctrl or ⌘ (or pinched on a touchpad) the wheel takes the wall nearer or farther away.
  wall.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomWall(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * .0042), e.clientX, e.clientY); }, { passive: false });
  return wall;
}
// The wall nearer (more than 1) or farther away. While the hand moves the whole wall is only drawn larger; once it rests the
// plants are set anew at that size, and the one under the pointer stays where it was.
const ZOOM = { by: 1, timer: 0 };
function zoomWall(by, x, y, glide) {
  const wall = document.querySelector("#runs .wall"), was = st.wallZoom || 1;
  if (!wall) return;
  if (ZOOM.wall !== wall) Object.assign(ZOOM, { wall, by: 1 });
  ZOOM.by = Math.max(WALL.least, Math.min(WALL.most, WALL.fit * was * ZOOM.by * by)) / WALL.fit / was;
  window.clearTimeout(ZOOM.timer);
  const settle = () => {
    const near = [...wall.querySelectorAll(".sp")].reduce((best, b) => { const q = b.getBoundingClientRect(), d = Math.hypot((q.left + q.right) / 2 - x, q.top + q.height * .6 - y); return !best || d < best.d ? { b, d, top: q.top + q.height } : best; }, null);
    st.wallZoom = was * ZOOM.by; ZOOM.by = 1;
    wall.classList.remove("moving"); wall.style.transform = wall.style.transition = "";
    glassFields($("runs")); sayWallSize();
    if (near) window.scrollBy({ top: near.b.getBoundingClientRect().bottom - near.top, behavior: "instant" });
    if (!calm()) wall.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  };
  if (calm()) { settle(); return; }
  if (!wall.classList.contains("moving")) { const q = wall.getBoundingClientRect(); wall.style.transformOrigin = (x - q.left) + "px " + (y - q.top) + "px"; wall.classList.add("moving"); }
  wall.style.transition = glide ? "transform .2s cubic-bezier(.3, .7, .3, 1)" : "";
  if (glide) wall.getBoundingClientRect();
  wall.style.transform = `scale(${ZOOM.by})`;
  ZOOM.timer = window.setTimeout(settle, glide ? 210 : 150);
}
function sayWallSize() {
  const z = WALL.fit * (st.wallZoom || 1) || 40, [away, closer] = document.querySelectorAll(".wall-size button");
  if (away) { away.disabled = z <= WALL.least + .5; closer.disabled = z >= WALL.most - .5; }
}
function wallSize() {
  const press = by => () => { const q = document.querySelector("#runs .wall").getBoundingClientRect(); zoomWall(by, q.left + 40, Math.max(q.top + 60, window.innerHeight * .4), true); };
  const key = /Mac|iP/u.test(window.navigator.platform || "") ? "⌘" : "Ctrl";
  return el("div", { class: "wall-size", role: "group", "aria-label": t("wallSize"), "data-tip": t("wallSizeTip", { k: key }) }, el("button", { type: "button", "aria-label": t("wallAway"), onclick: press(1 / 1.35) }, "−"), el("button", { type: "button", "aria-label": t("wallCloser"), onclick: press(1.35) }, "+"));
}
// ---------- the batches as a ruler beside the list ----------
// One length for each batch, as long as it has conversations; the bead stands where the window is in the list. Pressed
// or drawn along, it takes the list there; the lines that are not laid out yet are laid out on the way.
let rulerSeen = null;
function batchRuler(list, groups, groupOf, partOf) {
  if (groups.size < 2 || list.length < 24) return null;
  const segs = [];
  for (const [i, v] of list.entries()) { const k = groupOf(v), last = segs.at(-1); if (last && last.k === k) last.n++; else segs.push({ k, i, n: 1, name: v.record.batchId, part: partOf(v) }); }
  const bead = el("i", { class: "brule-bead", "aria-hidden": "true" }), tag = el("span", { class: "brule-tag", "aria-hidden": "true" }), marks = segs.map(s => el("span", { class: "brule-seg" + (s.part ? " by" : ""), style: "flex-grow:" + s.n }));
  const box = el("div", { class: "brule", role: "slider", tabindex: "0", "aria-orientation": "vertical", "aria-label": t("rulerLabel"), "aria-valuemin": "1", "aria-valuemax": String(list.length) }, marks, bead, tag);
  const segAt = i => segs.findLastIndex(s => s.i <= i), say = i => { const s = segs[segAt(i)]; box.setAttribute("aria-valuenow", String(i + 1)); box.setAttribute("aria-valuetext", s.name + ", " + t("rulerAt", { i: i + 1, n: list.length })); return s; };
  const yOf = i => { const j = segAt(i), m = marks[j]; return m.offsetTop + m.offsetHeight * (i - segs[j].i) / segs[j].n; };
  const show = i => { const s = say(i), y = yOf(i); bead.style.top = tag.style.top = y + "px"; marks.forEach((m, j) => m.classList.toggle("at", segs[j] === s)); clear(tag).append(el("span", { text: s.name }), el("span", { class: "n", text: t("rulerAt", { i: i + 1, n: list.length }) })); box.now = i; };
  const under = () => $("bar").offsetHeight + 40, rows = () => box.parentNode.querySelectorAll("tr[data-run]");
  const seen = () => { const all = rows(), top = under(); let a = 0, b = all.length - 1; while (a < b) { const m = (a + b) >> 1; if (all[m].getBoundingClientRect().bottom > top) b = m; else a = m + 1; } return a; };
  const go = i => {
    i = Math.max(0, Math.min(list.length - 1, i));
    if (i >= rows().length) { const at = i; st.limit = Math.ceil((i + 40) / 100) * 100; renderRunsOnly(); const next = $("runs").querySelector(".brule"); if (next) next.goTo(at); return; }
    window.scrollTo({ top: window.scrollY + rows()[i].getBoundingClientRect().top - under() - 14, behavior: "instant" }); show(i);
  };
  box.goTo = go;
  // The whole ruler is asked for once, so that a hand that draws along it never lets go of the ruler it began on.
  const ready = () => { if (rows().length < list.length) { st.limit = list.length; renderRunsOnly(); return $("runs").querySelector(".brule"); } return box; };
  const indexAt = (r, y) => { const q = r.getBoundingClientRect(), all = [...r.querySelectorAll(".brule-seg")], j = Math.max(0, all.findLastIndex(m => q.top + m.offsetTop <= y)), m = all[j]; return segs[j].i + Math.min(segs[j].n - 1, Math.max(0, Math.floor((y - q.top - m.offsetTop) / Math.max(1, m.offsetHeight) * segs[j].n))); };
  box.addEventListener("pointerdown", e => {
    if (e.button) return;
    e.preventDefault(); const r = ready(); r.classList.add("held"); r.focus({ preventScroll: true }); r.goTo(indexAt(r, e.clientY));
    // The first press can bring the ruler itself up to the bar: from there on the hand keeps its distance to the bead.
    const q = r.querySelector(".brule-bead").getBoundingClientRect(), off = q.top + q.height / 2 - e.clientY, move = ev => r.goTo(indexAt(r, ev.clientY + off)), end = () => { r.classList.remove("held"); document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", end); document.removeEventListener("pointercancel", end); };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
  });
  box.addEventListener("pointermove", e => { if (!box.classList.contains("held") && e.pointerType !== "touch") { const i = indexAt(box, e.clientY), s = segs[segAt(i)]; tag.style.top = (e.clientY - box.getBoundingClientRect().top) + "px"; clear(tag).append(el("span", { text: s.name }), el("span", { class: "n", text: t("qCount", { n: s.n }) })); } });
  box.addEventListener("keydown", e => {
    const now = box.now || 0, j = segAt(now), to = { ArrowDown: () => (segs[j + 1] ? segs[j + 1].i : list.length - 1), ArrowUp: () => (now > segs[j].i ? segs[j].i : segs[j - 1] ? segs[j - 1].i : 0), Home: () => 0, End: () => list.length - 1 }[e.key];
    if (to) { e.preventDefault(); const i = to(), r = ready(); r.focus({ preventScroll: true }); r.goTo(i); }
  });
  if (rulerSeen) window.removeEventListener("scroll", rulerSeen);
  let asked = false;
  rulerSeen = () => { if (asked) return; asked = true; window.requestAnimationFrame(() => { asked = false; if (!box.isConnected) { window.removeEventListener("scroll", rulerSeen); return; } if (box.clientHeight && !box.matches(".held")) show(seen()); }); };
  window.addEventListener("scroll", rulerSeen, { passive: true }); window.requestAnimationFrame(() => { if (box.isConnected && box.clientHeight) show(0); }); rulerSeen();
  return box;
}
// On a phone the list has no column heads to press: its order is asked for here (look.css, .runs-order).
const ORDERS = [["", "orderBatch"], ["6:-1", "orderNew"], ["0:-1", "orderWorst"], ["0:1", "orderBest"], ["1:-1", "orderLong"], ["2:1", "orderTutor"], ["3:1", "orderCard"]];
function orderLine(box) {
  const now = st.runSort ? st.runSort.col + ":" + st.runSort.dir : "", known = ORDERS.some(o => o[0] === now);
  return el("div", { class: "runs-order" }, select("runs-order", t("orderBy"), now, [...ORDERS, ...(known ? [] : [[now, "orderOwn"]])].map(([v, k]) => [v, t(k)]), v => {
    const [col, dir] = v.split(":").map(Number);
    st.runSort = v ? { col, dir } : null; st.limit = 100; renderRunsOnly();
    const again = box.querySelector("#runs-order"); if (again) again.focus({ preventScroll: true });
  }));
}
// What a conversation is worth in each column of the list: how it ended, its turns, tutor, card, language and repeat, the reason it ended, its time.
const RUNS = { order: [] };
const RUN_WORTH = [v => { const i = ["good", "flawed", "fail", "needs_review"].indexOf(kindOf(v)); return i < 0 ? 9 : i; }, v => (v.record.end && v.record.end.tutorTurns) || 0, v => whoOf(v.record), v => v.record.card.id,
  v => langShort(v.record.card.lang) + " #" + v.record.repeat.index, v => code(v.record.end.reason), v => v.record.createdAt];
function renderRuns(vs) {
  renderTutorPage(vs);
  const box = $("runs"), rf = st.runFilter;
  // The search box narrows everything below it, the numbers in the line of questions included.
  const answer = askRuns(vs, rf), { query, hits } = answer;
  let list = answer.list;
  // On one tutor's own list the name stands once, over it, not in every row; so it does where the data holds one tutor alone.
  const alone = st.view === "runs" && vs.length > 1 && $("tutor").hidden && vs.every(v => v.record.tutor.label === vs[0].record.tutor.label) ? vs[0].record.tutor.label : null, say = st.view === "runs" && $("tutor").hidden ? answerRuns(list, alone) : null;
  const oneWho = !!(rf.focus && rf.focus.tutor) || !!(alone && say);
  box.append(el("header", { class: "mast" }, el("div", { class: "title" }, st.view === "runs" ? plateNo("I", t("pk_runs")) : null, leadTitle("runs-title", list.length === 1 ? "runsLeadOne" : "runsLead", list.length), say ? answerLine(say) : null), notesBar()));
  const ways = el("div", { class: "seg runs-as", role: "group", "aria-label": t("runsAs") }, ["list", "wall"].map(k => el("button", { type: "button", class: "tab", "data-as": k, "aria-pressed": (st.wall ? "wall" : "list") === k ? "true" : "false",
    onclick: () => { if (!!st.wall === (k === "wall")) return; st.wall = k === "wall"; renderRunsOnly(); syncHash(); const b = box.querySelector(`.runs-as [data-as="${k}"]`); if (b) b.focus({ preventScroll: true }); } }, t("runsAs_" + k))));
  box.append(el("div", { class: "search-row" }, searchBar(rf), st.wall && list.length ? wallSize() : null, ways), pickLine(box, vs, rf, answer), ...(st.wall || list.length < 2 ? [] : [orderLine(box)]));
  // Newest first. Where kinds are mixed the scored tutors come before the calibrations and the replaced runs, each kind under its name.
  const partOf = v => 1 + M.NOT_EVALUATION.indexOf(v.state), parts = new Map();
  for (const v of list) parts.set(partOf(v), (parts.get(partOf(v)) || 0) + 1);
  // Inside a kind, what one batch made stands together under its name, the batch with the newest conversation first.
  const at = v => String(v.record.createdAt), groupOf = v => partOf(v) + "\n" + v.record.batchId, batches = new Map();
  for (const v of list) { const g = batches.get(groupOf(v)) || { n: 0, from: at(v), to: at(v) }; g.n++; if (at(v) < g.from) g.from = at(v); if (at(v) > g.to) g.to = at(v); batches.set(groupOf(v), g); }
  // The same card asked again of the same tutor stands right under the first time.
  const sameOf = v => JSON.stringify([groupOf(v), whoOf(v.record), v.record.tutor.label, M.versionKey(v.record), v.record.card.id, v.record.card.version, v.record.card.lang]), last = new Map(), tries = new Map();
  for (const v of list) { const k = sameOf(v); if (!last.has(k) || at(v) > last.get(k)) last.set(k, at(v)); }
  for (const v of vs) { const k = sameOf(v); tries.set(k, Math.max(tries.get(k) || 0, v.record.repeat.index)); }
  list = list.slice().sort((a, b) => partOf(a) - partOf(b) || batches.get(groupOf(b)).to.localeCompare(batches.get(groupOf(a)).to) || a.record.batchId.localeCompare(b.record.batchId)
    || last.get(sameOf(b)).localeCompare(last.get(sameOf(a))) || sameOf(a).localeCompare(sameOf(b)) || a.record.repeat.index - b.record.repeat.index || at(b).localeCompare(at(a)));
  // In a column's order the list is one: the batches' names would only repeat themselves, so they leave it.
  const how = st.runSort;
  if (how && !st.wall) { const val = RUN_WORTH[how.col]; list.sort((a, b) => { const x = val(a), y = val(b); return x == null || y == null ? (x == null) - (y == null) : how.dir * (typeof x === "number" ? x - y : String(x).localeCompare(String(y), st.lang === "zh" ? "zh-CN" : "en", { numeric: true })); }); }
  RUNS.order = list.map(v => v.record.runId);
  if (!list.length) { box.append(emptyRuns(rf)); return; }
  if (st.wall) { bedsDrawn = []; box.append(flowerWall(list, parts, partOf)); return; }
  const head = [t("ruleVerdict"), t("colCourse"), t("colTutor"), t("colCard"), t("colLang"), t("colEnd"), t("colTime")], beds = [];
  const span = String(head.length - (oneWho ? 1 : 0));
  let body = null, part = -1, group = "", day = "", same = "";
  const bodies = [];
  if (how) bodies.push(body = el("tbody"));
  for (const v of list.slice(0, st.limit)) {
    const r = v.record;
    if (!how && groupOf(v) !== group) {
      group = groupOf(v); day = "";
      const newPart = partOf(v) !== part, g = batches.get(group);
      part = partOf(v); bodies.push(body = el("tbody"));
      if (batches.size > 1) bodies.splice(-1, 0, el("tbody", { class: "batch-head" }, el("tr", null, el("th", { colspan: span, scope: "rowgroup" }, el("span", { class: "batch-line" }, el("span", { class: "batch-name", text: r.batchId }), el("span", { class: "n", text: t("qCount", { n: g.n }) }), el("span", { class: "batch-when", text: runDay(g.from) === runDay(g.to) ? runDay(g.to) : runDay(g.from) + " – " + runDay(g.to) }))))));
      if (parts.size > 1 && newPart) bodies.splice(batches.size > 1 ? -2 : -1, 0, el("tbody", { class: "part-head" }, el("tr", null, el("th", { colspan: span, scope: "rowgroup" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "sr-only", text: " " }), el("span", { class: "n", text: fmtInt(parts.get(part)) })))));
    }
    // A search hit opens the drawer at the message it was found in.
    const hit = (hits.get(r.runId) || [])[0] || null;
    const open = () => openRun(r.runId, false, hit ? { attempt: hit.attempt, n: hit.role === "student" ? hit.n : null, turn: hit.role === "tutor" ? hit.turn : null } : null);
    const asks = v.state === "needs_review" || (rf.spot && isSpot(v)), why = asks ? briefText(v) : whyText(v);
    const noteN = notesOf(r.runId).length, today = runDay(r.createdAt), sameDay = today === day || (!how && batches.size > 1 && runDay(batches.get(group).from) === runDay(batches.get(group).to));
    const far = !sameDay && !!yearIn(r.createdAt);     // a day long past has its year under it, where the hour stands
    day = today;
    const again = sameOf(v) === same, nth = tries.get(sameOf(v)) > 1 ? t("tryN", { n: r.repeat.index }) : "";
    same = sameOf(v);
    body.append(el("tr", { tabindex: "-1", class: hit ? "has-hit" : null, "data-run": r.runId, onclick: open, onkeydown: e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const all = [...box.querySelectorAll("tr[data-run]")], to = all[all.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)];
      if (to) { e.preventDefault(); to.focus({ preventScroll: true }); to.scrollIntoView({ block: "nearest" }); }
    }, onfocus: e => { for (const x of box.querySelectorAll('tr[data-run][tabindex="0"]')) x.tabIndex = -1; e.currentTarget.tabIndex = 0; peekAt(v, e.currentTarget, true); }, onpointerenter: e => { if (e.pointerType !== "touch") peekAt(v, e.currentTarget); } },
      el("td", { class: "verdict" }, mark(v), why ? el("div", { class: "why", "data-tip": asks && askText(v) !== why ? askText(v) : null, text: why }) : null,
        noteN ? el("div", { class: "note-count", text: "✎ " + t("notesN", { n: noteN }) }) : null,
        isPicked(r.batchId, r.runId) ? el("div", { class: "note-count case-mark", text: "✓ " + t("caseMark") }) : null),
      el("td", { class: "course" }, layPlant(v, beds), el("button", { type: "button", class: "sr-only", tabindex: "-1", "aria-label": t("peekOpen") })),
      el("td", { class: "who", text: whoOf(r) }),
      el("td", { class: "card" }, el("span", { text: cardName(r.card.id) }), v.olderCard ? el("span", { class: "older", text: "v" + r.card.version + " · " + t("olderCard") }) : null),
      el("td", { class: "lang" }, again && nth ? null : el("span", null, langWord(r.card.lang), nth ? el("span", { class: "lang-sep", text: t("listComma") }) : null), nth ? el("span", { class: "nth", text: nth }) : null),
      el("td", { class: "muted end", text: code(r.end.reason) }),
      el("td", { class: "muted when", "data-tip": sameDay || far ? catWhen(r.createdAt) : null }, sameDay ? null : el("span", { class: "when-day" + (far ? " far" : ""), text: far ? runTime(r.createdAt, { month: "short", day: "numeric" }) + "\n" + runTime(r.createdAt, { year: "numeric" }) : today + " " }), far ? null : runClock(r.createdAt))));
    // Where the words were found, across the whole row; clicking it opens the conversation there too.
    if (hit) body.append(el("tr", { class: "hit-row", onclick: open, "aria-hidden": "true" }, el("td", { colspan: span },
      el("div", { class: "hit" }, el("span", { class: "hit-where", text: hitWhere(hit, (hits.get(r.runId) || []).length) }), el("span", { class: "hit-text", dir: "auto" }, marked(snippet(hit, query), query))))));
  }
  const pane = el("aside", { class: "peek", id: "runs-peek", "aria-label": t("peekLabel") });
  box.append(el("div", { class: "runs-body", onpointerleave: () => { if (window.getComputedStyle(pane).position === "fixed") peekAt(null); } }, el("div", { class: "scroll-x" }, el("table", { class: "runs" + (how ? " sorted" : "") + (oneWho ? " one-who" : "") + (reasonsLead(rf) ? " reasons" : "") }, el("thead", null, el("tr", null, head.map((h, i) => {
    const th = el("th", { class: i === 1 ? "course" : null, text: h });
    sortHead(th, how && how.col === i ? how.dir : 0, () => {
      const was = topsOf([...box.querySelectorAll("tr[data-run]")]);
      st.runSort = nextSort(how, i, i === 1 || i === 6); renderRunsOnly();
      const table = box.querySelector("table.runs");
      if (table) { slideRows([...table.querySelectorAll("tr[data-run]")], was); table.tHead.rows[0].cells[i].querySelector("button").focus({ preventScroll: true }); }
    });
    return i === 1 ? hint(th, t("colCourseTip")) : th;
  }))), bodies)), how ? null : batchRuler(list, batches, groupOf, partOf), pane));
  // The Tab key stops at the list once; the arrows go from line to line, and on past it Tab reaches what stands below.
  const first = box.querySelector("tr[data-run]"); if (first) first.tabIndex = 0;
  // Where it has a column of its own it is never empty: the first line's conversation stands there to begin with.
  PEEK.run = null;
  if (window.getComputedStyle(pane).position === "sticky") peekAt(list[0], box.querySelector("tr[data-run]"), true);
  bedsDrawn = beds;
  GLASS.whenReady(drawBeds);
  if (list.length > st.limit) box.append(el("button", { type: "button", class: "more", onclick: () => { st.limit += 100; renderRunsOnly(); } }, t("showMore", { n: Math.min(100, list.length - st.limit) })));
}
