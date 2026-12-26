// Observatory, part 5 of 24: Local notes, the drawer's time line and the All conversations list with its search.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global plateNo, when, $, nextSort, slideRows, sortHead, topsOf, GLASS, M, calm, catWhen, clear, code, colon, el, flowerMark, fmtInt, glassFields, hint, innerWidth, isPicked, isSpot, kindOf, langShort,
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
    el("div", { class: "note-meta" }, el("span", { class: "small faint", "data-tip": when(x.at), text: whenShort(x.at) }),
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
  const input = el("input", { type: "search", id: "run-search", class: "search-input", value: q.rest, placeholder: q.words.size ? "" : t("searchPh"), "aria-label": t("searchLabel"),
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
  const only = m[1] ? m[1].toLowerCase() : null, part = m[2].toLowerCase(), vs = views(), out = [];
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
const BEDS = [[2200, 336, 58, 27, 25.5], [1899, 300, 52, 24, 23], [1600, 244, 56, 20, 18.6], [1359, 176, 48, 15.5, 13.6], [1279, 250, 44, 19.5, 19], [860, 160, 42, 14.5, 12.4], [0, 275, 43, 15.5, 14.8]];     // from this width of window: the sheet, a leaf, a turn
const bedSize = () => { if (innerWidth <= 560) return { up: true, w: 74, h: 88 }; const [, w, h, k, step] = BEDS.find(x => innerWidth > x[0]) || BEDS.at(-1); return { w, h, k, step, spill: Math.round(k * .4) }; };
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
const runDay = iso => runTime(iso, { year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric", month: "short", day: "numeric" }) || "—", runClock = iso => runTime(iso, { hour: "2-digit", minute: "2-digit" });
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
  const open = pane.go || (() => openRun(r.runId, false, null, pane.stands ? { ...pane.stands(), seed } : null));
  clear(pane).append(el("button", { type: "button", class: "peek-plant", tabindex: "-1", "aria-label": t("peekOpen"), onclick: open }, c),
    el("div", { class: "peek-words" }, el("p", { class: "peek-what" }, mark(v), el("span", { class: "peek-turns" }, d.n ? t("turnsN", { n: r.end.tutorTurns }) : code(r.end.reason))),
      said.map(l => el("div", { class: "peek-line by-" + l.role }, el("span", { class: "peek-who", text: t(l.role === "tutor" ? "roomTeacher" : "roomStudent") }), el("p", { text: l.text.trim() }))),
      el("button", { type: "button", class: "btn-quiet peek-open", tabindex: "-1", onclick: open }, t("peekOpen"))));
  pane.classList.add("on");
  if (row && window.getComputedStyle(pane).position === "fixed") { const q = row.getBoundingClientRect(); pane.style.top = Math.max(84, Math.min(window.innerHeight - pane.offsetHeight - 20, q.top + q.height / 2 - pane.offsetHeight / 2)) + "px"; } else pane.style.top = "";
  const paint = grow => {
    const W = c.parentNode.clientWidth, H = c.parentNode.clientHeight, k = Math.min(W * .30, H / (d.n * .72 + 2.1), 74), step = k * .72, x = W * .44, y = H - 6;
    if (!W || !H) return;
    const sheet = document.createElement("canvas"), L = GLASS.fit(sheet, W, H), O = GLASS.fit(c, W, H);
    GLASS.draw(L.g, d, { x, y, step, k, dpr: L.dpr, seed, grow });
    GLASS.shade(O.g, sheet, W, H, k * .42, k * .16, .34 * grow); O.g.drawImage(sheet, 0, 0, W, H);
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
    // What ran together stands together, over its batch's name; the name leaves only that batch.
    const beds = new Map(), group = el("section", { class: "wall-group" });
    for (const v of list) if (partOf(v) === part) { const id = v.record.batchId; beds.set(id, [...(beds.get(id) || []), v]); }
    if (parts.size > 1) group.append(el("h3", { class: "wall-part" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "n", text: fmtInt(n) })));
    group.append(el("div", { class: "wall-beds" }, [...beds].map(([id, of]) => {
      const field = el("div", { class: "field", role: "group", "aria-label": id + " " + t("qCount", { n: of.length }) }, el("canvas", { class: "glass-row", "aria-hidden": "true" }),
        of.map(v => { const rr = M.isCalibrationKind(v.record.batchKind) ? M.reportRun(st.dataset, v.record.runId) : null; return M.isCalibrationKind(v.record.batchKind) ? studentSpecimen(v.record, rr ? rr.run : null) : specimen(v); }));
      field.kinless = true; wireField(field);
      return el("div", { class: "wall-bed", style: "--n:" + of.length }, field, beds.size + parts.size > 2 ? el("button", { type: "button", class: "wall-name", "data-tip": t("wallOnly"), onclick: () => takeWord({ key: "batch", name: id }) }, el("span", { text: id }), el("span", { class: "n", text: fmtInt(of.length) })) : null);
    })));
    wall.append(group);
  }
  return wall;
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
// What a conversation is worth in each column of the list: how it ended, its turns, tutor, card, language and repeat, the reason it ended, its time.
const RUN_WORTH = [v => { const i = ["good", "flawed", "fail", "needs_review"].indexOf(kindOf(v)); return i < 0 ? 9 : i; }, v => (v.record.end && v.record.end.tutorTurns) || 0, v => whoOf(v.record), v => v.record.card.id,
  v => langShort(v.record.card.lang) + " #" + v.record.repeat.index, v => code(v.record.end.reason), v => v.record.createdAt];
function renderRuns(vs) {
  const box = $("runs"), rf = st.runFilter;
  const inState = (v, k) => k === "all" || (k === "unscorable" ? ["error", "student_invalid"].includes(v.state) : v.state === k);
  // The search box narrows everything below it, the state tabs' counts included; words also find where they were said.
  // How a conversation ended is asked for by its flower; the counts beside the flowers leave that one question out.
  const asked = readQ(rf.q), query = M.parseQuery(writeQ({ ...asked, kind: null })), hits = new Map();
  const found = vs.filter(v => !rf.focus || ((!rf.focus.tutor || v.record.tutor.label === rf.focus.tutor) && (!rf.focus.card || v.record.card.id === rf.focus.card)
    && (!rf.focus.cardVersion || v.record.card.version === rf.focus.cardVersion)
    && (!rf.focus.version || M.versionKey(v.record) === rf.focus.version))).filter(v => {
    if (query.empty) return true;
    const m = M.matchRun(query, v.record, runInfo(v));
    if (m.ok && m.hits.length) hits.set(v.record.runId, m.hits);
    return m.ok;
  });
  const ends = v => v.state === "scored" || v.state === "needs_review" ? kindOf(v) : null;
  const scoped = asked.kind ? found.filter(v => ends(v) === asked.kind) : found;
  // The kinds that no loaded conversation has, and "scored" (the first three flowers together), show only while they are chosen.
  const states = [["all", t("all")], ["scored", t("scored_state")], ["unscorable", t("unscorable")], ["other_version", t("other_version")], ["superseded", t("superseded")], ["calibration", t("calibration")]]
    .filter(([k]) => k === "all" || rf.state === k || (k !== "scored" && found.some(v => inState(v, k))));
  const kindOn = k => asked.kind === k || (k === "needs_review" && rf.state === "needs_review" && !asked.kind);
  const choose = (state, kind) => { rf.state = state; rf.q = writeQ({ ...asked, kind }); st.limit = 100; renderRunsOnly(); syncHash(); const b = box.querySelector(kind ? `.by-end[data-kind="${kind}"]` : `.runs-states .tab[data-state="${state}"]`); if (b) b.focus({ preventScroll: true }); };
  let list = scoped.filter(v => inState(v, rf.state)).filter(v => !rf.disagree || v.disagreements.length).filter(v => !rf.spot || isSpot(v)).filter(v => !rf.transport || hasTransport(v));
  box.append(el("header", { class: "mast" }, el("div", { class: "title" }, st.view === "runs" ? plateNo("I", t("pk_runs")) : null, leadTitle("runs-title", list.length === 1 ? "runsLeadOne" : "runsLead", list.length)), notesBar()));
  box.append(searchBar(rf));
  const tab = ([k, label]) => el("button", { type: "button", class: "tab", "data-state": k, "aria-pressed": rf.state === k && !asked.kind ? "true" : "false", onclick: () => choose(k, null) }, label + " ", el("span", { class: "n", text: fmtInt(found.filter(v => inState(v, k)).length) }));
  box.append(el("div", { class: "tabs runs-states", role: "group", "aria-label": t("colState") }, tab(states[0]),
  el("div", { class: "by-ends" }, ["good", "flawed", "fail", "needs_review"].map(k => { const n = found.filter(v => ends(v) === k).length; return el("button", { type: "button", class: "by-end", "data-kind": k, disabled: !n && !kindOn(k), "aria-pressed": kindOn(k) ? "true" : "false",
    onclick: () => (kindOn(k) ? choose("all", null) : choose("all", k)) }, flowerMark(k === "needs_review" ? "bud" : k, "by-end-head", 40), el("span", { text: t(k) + " " }), el("span", { class: "n", text: fmtInt(n) })); })),
  states.slice(1).map(tab)));
  const ways = el("div", { class: "seg runs-as", role: "group", "aria-label": t("runsAs") }, ["list", "wall"].map(k => el("button", { type: "button", class: "tab", "data-as": k, "aria-pressed": (st.wall ? "wall" : "list") === k ? "true" : "false",
    onclick: () => { if (!!st.wall === (k === "wall")) return; st.wall = k === "wall"; renderRunsOnly(); syncHash(); const b = box.querySelector(`.runs-as [data-as="${k}"]`); if (b) b.focus({ preventScroll: true }); } }, t("runsAs_" + k))));
  box.append(el("div", { class: "toggles" },
    rf.focus ? el("span", { class: "focus" }, t("focus", { f: [rf.focus.tutor, rf.focus.version, rf.focus.card ? rf.focus.card + (rf.focus.cardVersion ? " v" + rf.focus.cardVersion : "") : null].filter(Boolean).join(" · ") }), el("button", { type: "button", class: "btn-quiet", onclick: () => { rf.focus = null; renderRunsOnly(); renderRail(views()); } }, t("clearFocus"))) : null,
    el("label", null, el("input", { type: "checkbox", id: "only-disagree", checked: rf.disagree, onchange: e => { rf.disagree = e.target.checked; renderRunsOnly(); } }), el("span", { text: t("onlyDisagree") })),
    el("label", null, el("input", { type: "checkbox", id: "only-spot", checked: rf.spot, onchange: e => { rf.spot = e.target.checked; renderRunsOnly(); } }), el("span", { text: t("onlySpot") })),
    rf.transport || scoped.some(hasTransport) ? el("label", null, el("input", { type: "checkbox", id: "only-transport", checked: rf.transport, onchange: e => { rf.transport = e.target.checked; renderRunsOnly(); } }), el("span", { text: t("onlyTransport") })) : null, ways));
  // Newest first. Where kinds are mixed the scored tutors come before the calibrations and the replaced runs, each kind under its name.
  const partOf = v => 1 + M.NOT_EVALUATION.indexOf(v.state), parts = new Map();
  for (const v of list) parts.set(partOf(v), (parts.get(partOf(v)) || 0) + 1);
  // Inside a kind, what one batch made stands together under its name, the batch with the newest conversation first.
  const at = v => String(v.record.createdAt), groupOf = v => partOf(v) + "\n" + v.record.batchId, batches = new Map();
  for (const v of list) { const g = batches.get(groupOf(v)) || { n: 0, from: at(v), to: at(v) }; g.n++; if (at(v) < g.from) g.from = at(v); if (at(v) > g.to) g.to = at(v); batches.set(groupOf(v), g); }
  list = list.slice().sort((a, b) => partOf(a) - partOf(b) || batches.get(groupOf(b)).to.localeCompare(batches.get(groupOf(a)).to) || a.record.batchId.localeCompare(b.record.batchId) || at(b).localeCompare(at(a)));
  // In a column's order the list is one: the batches' names would only repeat themselves, so they leave it.
  const how = st.runSort;
  if (how && !st.wall) { const val = RUN_WORTH[how.col]; list.sort((a, b) => { const x = val(a), y = val(b); return x == null || y == null ? (x == null) - (y == null) : how.dir * (typeof x === "number" ? x - y : String(x).localeCompare(String(y), st.lang === "zh" ? "zh-CN" : "en", { numeric: true })); }); }
  if (!list.length) { box.append(el("p", { class: "empty-note", text: query.empty ? t("noData") : t("searchNone") })); return; }
  if (st.wall) { bedsDrawn = []; box.append(flowerWall(list, parts, partOf)); return; }
  const head = [t("ruleVerdict"), t("colCourse"), t("colTutor"), t("colCard"), t("colLang"), t("colEnd"), t("colTime")], beds = [];
  let body = null, part = -1, group = "", day = "";
  const bodies = [];
  if (how) bodies.push(body = el("tbody"));
  for (const v of list.slice(0, st.limit)) {
    const r = v.record;
    if (!how && groupOf(v) !== group) {
      group = groupOf(v); day = "";
      const newPart = partOf(v) !== part, g = batches.get(group);
      part = partOf(v); bodies.push(body = el("tbody"));
      if (batches.size > 1) bodies.splice(-1, 0, el("tbody", { class: "batch-head" }, el("tr", null, el("th", { colspan: String(head.length), scope: "rowgroup" }, el("span", { class: "batch-line" }, el("span", { class: "batch-name", text: r.batchId }), el("span", { class: "n", text: t("qCount", { n: g.n }) }), el("span", { class: "batch-when", text: runDay(g.from) === runDay(g.to) ? runDay(g.to) : runDay(g.from) + " – " + runDay(g.to) }))))));
      if (parts.size > 1 && newPart) bodies.splice(batches.size > 1 ? -2 : -1, 0, el("tbody", { class: "part-head" }, el("tr", null, el("th", { colspan: String(head.length), scope: "rowgroup" }, t(part ? M.NOT_EVALUATION[part - 1] : "cls_evaluation"), el("span", { class: "n", text: fmtInt(parts.get(part)) })))));
    }
    // A search hit opens the drawer at the message it was found in.
    const hit = (hits.get(r.runId) || [])[0] || null;
    const open = () => openRun(r.runId, false, hit ? { attempt: hit.attempt, n: hit.role === "student" ? hit.n : null, turn: hit.role === "tutor" ? hit.turn : null } : null);
    const why = rf.spot && isSpot(v) ? spotText(v) : whyText(v);
    const noteN = notesOf(r.runId).length, today = runDay(r.createdAt), sameDay = today === day || (!how && batches.size > 1 && runDay(batches.get(group).from) === runDay(batches.get(group).to));
    day = today;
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
      el("td", { class: "muted when", "data-tip": sameDay ? catWhen(r.createdAt) : null }, sameDay ? null : el("span", { class: "when-day", text: today + " " }), runClock(r.createdAt))));
    // Where the words were found, across the whole row; clicking it opens the conversation there too.
    if (hit) body.append(el("tr", { class: "hit-row", onclick: open, "aria-hidden": "true" }, el("td", { colspan: String(head.length) },
      el("div", { class: "hit" }, el("span", { class: "hit-where", text: hitWhere(hit, (hits.get(r.runId) || []).length) }), el("span", { class: "hit-text" }, marked(snippet(hit.text, query), query))))));
  }
  const pane = el("aside", { class: "peek", id: "runs-peek", "aria-label": t("peekLabel") });
  box.append(el("div", { class: "runs-body", onpointerleave: () => { if (window.getComputedStyle(pane).position === "fixed") peekAt(null); } }, el("div", { class: "scroll-x" }, el("table", { class: "runs" + (how ? " sorted" : "") }, el("thead", null, el("tr", null, head.map((h, i) => {
    const th = el("th", { class: i === 1 ? "course" : null, text: h });
    sortHead(th, how && how.col === i ? how.dir : 0, () => {
      const was = topsOf([...box.querySelectorAll("tr[data-run]")]);
      st.runSort = nextSort(how, i, i === 1 || i === 6); renderRunsOnly();
      const table = box.querySelector("table.runs");
      if (table) { slideRows([...table.querySelectorAll("tr[data-run]")], was); table.tHead.rows[0].cells[i].querySelector("button").focus({ preventScroll: true }); }
    });
    return i === 1 ? hint(th, t("colCourseTip")) : th;
  }))), bodies)), how ? null : batchRuler(list, batches, groupOf, partOf), pane));
  // Where it has a column of its own it is never empty: the first line's conversation stands there to begin with.
  PEEK.run = null;
  if (window.getComputedStyle(pane).position === "sticky") peekAt(list[0], box.querySelector("tr[data-run]"), true);
  bedsDrawn = beds;
  GLASS.whenReady(drawBeds);
  if (list.length > st.limit) box.append(el("button", { type: "button", class: "more", onclick: () => { st.limit += 100; renderRunsOnly(); } }, t("showMore", { n: Math.min(100, list.length - st.limit) })));
}
