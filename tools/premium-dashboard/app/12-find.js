// Observatory, part 12 of 24: Quick find. One box, opened from the page bar or with / (or Ctrl+K), that finds what a
// person knows by name across everything loaded, whatever the filters: batches, run ids, tutors and their versions,
// cards, other-evaluation files, plans and progress files (locate.js). Choosing a result opens it where it lives and
// sets the filters to exactly what it names, so nothing on screen is narrowed without the filter line saying so.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
"use strict";
/* global $, calm, GLASS, catFigures, dossierCover, drawPeek, fmtInt, openFromCover, remark, tutorKeys, viewsThere, setView, viewWord, flowerMark, kindOf, railMark, spineMark, DOS, LOC, M, catEntry, clear, closeDrawer, closeNav, code, el, exportPack, goPlate, intakeWhy, langShort, leaveDossier, shortRun, marked, openDossier, openRun, render, st, t,
  wbState, whenShort, cardName, tutorName, listText */
/* exported noteOpened, noteView, closeFind, openFind, renderFindBox */

const FIND_LIMIT = 6, FIND_MORE = 60;
// What was opened last (dossiers and conversations, newest first) and how often each view: kept in this browser, by their
// ids alone, and shown only while the open data has them.
const OPENED_KEY = "premium-dashboard-opened", LATELY_MOST = 24;
const kept = (() => { try { const x = JSON.parse(localStorage.getItem(OPENED_KEY) || "{}"); return { last: Array.isArray(x.last) ? x.last.filter(y => typeof y === "string") : [], views: x.views && typeof x.views === "object" ? x.views : {} }; } catch { return { last: [], views: {} }; } })();
const keepIt = () => { try { localStorage.setItem(OPENED_KEY, JSON.stringify(kept)); } catch { /* storage unavailable: it holds for this page only */ } };
function noteOpened(kind, id) { const x = kind + ":" + id; kept.last = [x, ...kept.last.filter(y => y !== x)].slice(0, LATELY_MOST); keepIt(); }
function noteView(view) { kept.views[view] = (Number(kept.views[view]) || 0) + 1; keepIt(); }
let findIndex = null, findIndexOf = [], findTimer = null, findMore = new Set(), findReturn = null;

// The list to search, rebuilt only when what is loaded changes.
function findList() {
  const w = st.wb || { plans: [], streams: [] };
  const sig = [st.dataset, st.inst, st.files, w.plans, w.streams];
  if (!findIndex || sig.some((x, i) => x !== findIndexOf[i])) {
    findIndex = LOC.buildIndex({ dataset: st.dataset, model: M, copies: st.files ? st.files.batchCopies : null, inst: st.inst ? st.inst.order : [],
      plans: w.plans, streams: w.streams });
    findIndexOf = sig;
  }
  return findIndex;
}
// The page bar's button; the box itself stays as it was across renders.
function renderFindBox() {
  const btn = $("find-open");
  // With nothing loaded the button keeps its place, unseen, so the bar does not move when data arrives.
  btn.classList.toggle("idle", !st.dataset);
  btn.firstChild.textContent = t("findLabel") + " ";
  btn.setAttribute("data-tip", t("findKeyTip"));
  const input = $("find-input");
  input.placeholder = t("findPh");
  input.setAttribute("aria-label", t("findLabel"));
  $("find-clear").textContent = t("findClear");
  $("find-close").setAttribute("aria-label", t("overClose"));
  clear($("find-keys")).append(...[[["↑", "↓"], "findKeyMove"], [["→"], "findKeyMore"], [["↵"], "keysOpen"], [["Esc"], "findKeyClose"]].map(([ks, w]) => el("span", null, ks.map(k => el("kbd", { text: k })), t(w))));
  if (!$("find").hidden) renderFindResults();
}
function openFind() {
  if (!st.dataset) return;
  // From the drawer on a phone: the drawer closes first, so the focus has somewhere to come back to.
  closeNav();
  const box = $("find");
  if (box.hidden) findReturn = document.activeElement;
  box.hidden = false;
  const input = $("find-input");
  input.focus();
  input.select();
  renderFindResults();
}
function closeFind(keepFocus) {
  const box = $("find");
  if (box.hidden) return;
  box.hidden = true;
  // Focus goes back where it was, or to the Find button; never stays on the hidden box.
  const back = findReturn && findReturn !== document.body && document.contains(findReturn) ? findReturn : $("find-open");
  if (!keepFocus) back.focus();
  if (box.contains(document.activeElement)) document.activeElement.blur();
  findReturn = null;
}

// On a phone the box is a sheet that rises from below, with the words to find above the keyboard, next to the thumb. A
// push downward, a press on the page above it or on the cross lets it sink again.
const LOW = window.matchMedia("(max-width: 640px)"), SINK = { y: 0, by: 0, at: 0, on: 0 };
function sinkFind() {
  const box = $("find").querySelector(".find-box"), from = box.style.transform;
  if (!LOW.matches || calm() || typeof box.animate !== "function") { box.style.transform = ""; closeFind(); return; }
  $("find").classList.add("sinks");
  const a = box.animate([{ transform: from || "none" }, { transform: "translateY(104%)" }], { duration: 230, easing: "cubic-bezier(.4, 0, .9, .7)", fill: "forwards" });
  a.onfinish = () => { closeFind(); $("find").classList.remove("sinks"); box.style.transform = ""; a.cancel(); };
}
const pulled = () => {
  const box = $("find").querySelector(".find-box"), go = SINK.on === 2 && (SINK.by > 110 || SINK.by > 34 && SINK.by / (window.performance.now() - SINK.at) > .45);
  if (go) sinkFind(); else if (SINK.on === 2) { box.style.transition = calm() ? "" : "transform .26s cubic-bezier(.2, .8, .2, 1)"; box.style.transform = ""; }
  SINK.on = 0;
};
$("find").addEventListener("touchstart", e => {
  const q = e.touches[0], list = e.target.closest(".find-results");
  SINK.on = LOW.matches && e.touches.length === 1 && e.target.closest(".find-box") && !e.target.closest("input") && !(list && list.scrollTop > 0) ? 1 : 0; SINK.y = q.clientY; SINK.by = 0; SINK.at = window.performance.now();
}, { passive: true });
$("find").addEventListener("touchmove", e => {
  if (!SINK.on) return;
  const by = e.touches[0].clientY - SINK.y, box = $("find").querySelector(".find-box");
  if (SINK.on === 1) { if (by < -4) SINK.on = 0; if (by < 10) return; SINK.on = 2; box.style.transition = "none"; }
  SINK.by = Math.max(0, by - 10); box.style.transform = SINK.by ? `translateY(${SINK.by}px)` : "";
}, { passive: true });
$("find").addEventListener("touchend", pulled); $("find").addEventListener("touchcancel", () => { SINK.by = 0; pulled(); });
if (window.visualViewport) for (const x of ["resize", "scroll"]) window.visualViewport.addEventListener(x, () => {
  const v = window.visualViewport; $("find").style.setProperty("--keys", Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) + "px");
});

// What the search covers, in each system's own unit.
function findScopeText() {
  const d = st.dataset, w = st.wb;
  return [t("srcRuns", { n: d.runs.length }), t("srcBatches", { n: d.batches.length }), st.inst && st.inst.order.length ? t("srcInst", { n: st.inst.order.length }) : null,
    w && w.plans.length ? t("srcPlans", { n: w.plans.length }) : null].filter(Boolean).join(" · ");
}
const findSep = " · ";
function findSub(x) {
  if (x.kind === "batch") {
    const copies = x.copies.length ? t("findCopies", { n: x.copies.length }) + (st.lang === "zh" ? "（" : " (") + listText([...new Set(x.copies.map(c => (c.same ? t("findCopySame") : t("findCopyDiffers"))))]) + (st.lang === "zh" ? "）" : ")") : null;
    return [x.cls ? t("cls_" + x.cls) : x.batchKind, t("findRecords", { n: x.records }), x.cards.length ? t("findCards", { n: x.cards.length }) : null,
      x.noBatchFile ? t("findNoBatchFile") : x.status ? code(x.status) + (x.planned != null ? " " + x.done + "/" + x.planned : "") : null,
      x.createdAt ? whenShort(x.createdAt) : null, x.root ? t("findInFolder", { r: x.root.replace(/\/$/u, "") }) : null, copies].filter(Boolean).join(findSep);
  }
  if (x.kind === "run") return [x.who, x.cardId, langShort(x.lang) + (x.repeat != null ? " #" + x.repeat : ""), code(x.status), x.superseded ? t("superseded") : null, x.batchId].filter(Boolean).join(findSep);
  if (x.kind === "tutor") return [t("findVersion", { v: x.version }), x.versions > 1 ? t("findVersions", { n: x.versions }) : null, t("findRecords", { n: x.runs }), t("findBatchesN", { n: x.batches.length }),
    x.id && x.id !== x.label ? x.id : null].filter(Boolean).join(findSep);
  if (x.kind === "card") return ["v" + x.version, x.latest ? t("findCardLatest") : t("findCardOlder"), listText(x.langs.map(langShort)), t("findRecords", { n: x.runs }), t("findBatchesN", { n: x.batches.length })].join(findSep);
  if (x.kind === "instrument") return [t("kind_" + x.instKind), x.who, x.dataset, x.corpus, t("findPlate", { n: x.plate }), x.path].filter(Boolean).join(findSep);
  if (x.kind === "plan") return x.path;
  return [x.path, x.files > 1 ? t("findStreamFiles", { n: x.files }) : null, x.hasPlan ? null : t("findStreamNoPlan")].filter(Boolean).join(findSep);
}

function renderFindResults() {
  drawFindResults();
  findPick(findStops()[0] || null);
}
function drawFindResults() {
  const box = clear($("find-results"));
  const input = $("find-input");
  $("find-clear").hidden = !input.value;
  if (!st.dataset) return;
  const res = LOC.find(findList(), input.value, { limit: FIND_LIMIT });
  const q = res.query;
  box.append(el("p", { class: "find-scope" }, t("findScope"), el("span", { class: "faint", text: " · " + findScopeText() })));
  if (q.empty) { findAtOnce(box); box.append(el("p", { class: "find-hint", text: t("findHint") })); return; }
  const words = M.parseQuery(q.terms.join(" "));
  for (const g of res.groups) {
    const more = findMore.has(g.kind);
    const items = more ? LOC.find(findList(), q, { limit: FIND_MORE }).groups.find(x => x.kind === g.kind).items : g.items;
    const sec = el("section", { class: "find-group", "aria-label": t("findKind_" + g.kind) },
      el("h3", null, t("findKind_" + g.kind), el("span", { class: "count", text: String(g.total) })));
    const list = el("ul", { class: "find-list" });
    for (const x of items) list.append(el("li", { class: "find-row" }, findItem(x, words), findActs(x)));
    sec.append(list);
    if (g.kind === "run" && g.total > items.length) {
      sec.append(el("button", { type: "button", class: "btn-quiet find-more", onclick: () => findGoRuns("run", q) }, t("findRunsAll", { n: g.total })));
    } else if (g.total > items.length && !more) {
      // Up to FIND_MORE are listed; past that the button says how many it lists, never "all".
      sec.append(el("button", { type: "button", class: "btn-quiet find-more", onclick: () => { findMore.add(g.kind); renderFindResults(); } },
        g.total > FIND_MORE ? t("findShowFirst", { k: FIND_MORE, n: g.total }) : t("findShowAll", { n: g.total })));
    } else if (more && g.total > items.length) {
      sec.append(el("p", { class: "find-hint", text: t("findRest", { r: g.total - items.length }) }));
    }
    box.append(sec);
  }
  if (!res.total) {
    const unread = LOC.unreadMatches(st.intake, q);
    box.append(el("div", { class: "find-none" }, el("p", { class: "find-none-head", text: t("findNone", { q: q.raw }) }),
      el("p", { class: "small muted", text: t("findNoneWhere") }),
      unread.length ? el("div", { class: "find-unread" }, el("p", { class: "small", text: t("findUnread", { n: unread.length }) }),
        el("ul", null, unread.slice(0, 5).map(f => el("li", { class: "small" }, el("span", { class: "mono", text: f.path }), el("span", { class: "faint", text: " · " + intakeWhy(f) })))),
        el("button", { type: "button", class: "btn-quiet find-more", onclick: () => { closeFind(); st.intakeOpen = true; render(); const n = $("intake"); if (n) n.scrollIntoView({ block: "nearest" }); } }, t("findIntake"))) : null));
  }
  // Words a person remembers from a conversation are found by the list's own search, over every conversation.
  if (!q.link) box.append(el("button", { type: "button", class: "btn-quiet find-text", onclick: () => findGoRuns("text", q) }, t("findText", { q: q.raw })));
}
// Before a word is typed: the three opened last (or, the first time, the newest three), and the three views gone to most.
function findAtOnce(box) {
  const at = st.view === "dossier" && st.dossier ? "dossier:" + st.dossier.id : null, list = findList().map(x => ({ ...x.data, kind: x.kind, name: x.name }));
  const known = x => { const [kind, id] = [x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1)]; return kind === "run" ? list.find(y => y.kind === "run" && y.runId === id) : list.find(y => findDossierId(y) === id); };
  const last = kept.last.filter(x => x !== at).map(known).filter(Boolean).slice(0, 3);
  const items = last.length ? last : list.filter(x => x.kind === "batch" && x.createdAt).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 3);
  const group = (key, rows) => box.append(el("section", { class: "find-group", "aria-label": t(key) }, el("h3", { text: t(key) }), el("ul", { class: "find-list" }, rows.map(x => el("li", { class: "find-row" }, x)))));
  if (items.length) group(last.length ? "findLately" : "findNewest", items.map(x => (x.kind === "run" ? findItem(x) : findItem(x, null, () => { closeFind(true); openDossier(findDossierId(x)); }))));
  const views = viewsThere().filter(v => v !== st.view), most = [...views].sort((a, b) => (Number(kept.views[b]) || 0) - (Number(kept.views[a]) || 0) || FIND_FIRST.indexOf(b) - FIND_FIRST.indexOf(a)).slice(0, 3);
  group("findViews", most.map(v => found({ kind: "view", view: v }, el("button", { type: "button", class: "find-item find-view", onclick: () => { closeFind(true); setView(v); $("view-title").focus({ preventScroll: true }); } },
    el("span", { class: "find-mark", "aria-hidden": "true" }, railMark(v)), el("span", { class: "find-name", text: viewWord(v) })))));
}
// A result's button knows what it stands for: the sheet beside the box shows that.
const found = (x, b) => { b.found = x; return b; };
const FIND_FIRST = ["catalogue", "runs", "overview"];
// What a result is, before its words: a conversation is its flower, an evaluation the spine of its dossier, anything else
// the mark its view has in the rail.
function findMark(x) {
  if (x.kind === "run") {
    const r = st.dataset.runs.find(y => y.runId === x.runId), v = r && M.runView(r, st.f.version, st.dataset.latestCard, st.dataset.supersededBy), k = v && kindOf(v);
    return ["good", "flawed", "fail"].includes(k) ? flowerMark(k, null, 34) : k === "needs_review" ? flowerMark("bud", null, 34) : railMark("runs");
  }
  if (x.kind === "tutor") return el("span", { class: "find-letter", text: tutorKeys().get(x.label) || "" });
  if (x.kind === "card") return el("i", { class: "mini-card" }, ...x.langs.slice(0, 1).map(l => el("b", { text: l === "zh-CN" ? "中" : "En" })));
  const e = x.kind === "batch" || x.kind === "instrument" ? catEntry(findDossierId(x)) : null;
  return e ? spineMark(e.system) : railMark({ plan: "workbench", stream: "workbench" }[x.kind] || "catalogue");
}
// Found by its id, a conversation shows the id; among what was opened last it goes by its tutor and card.
function findItem(x, words, go) {
  const known = x.kind === "run" && !words, mono = !known && ["run", "batch", "plan", "stream"].includes(x.kind);
  const heads = x.kind === "tutor" || x.kind === "card" ? headRow(headsOf(x).slice(0, HEADS_ROW), 32) : null;
  return found({ ...x, go }, el("button", { type: "button", class: "find-item" + (heads ? " has-heads" : ""), onclick: go || (() => findGo(x)) }, el("span", { class: "find-mark", "aria-hidden": "true" }, findMark(x)),
    el("span", { class: "find-name" + (mono ? " mono" : "") }, known ? tutorName(x.who) + " · " + cardName(x.cardId) : marked(x.kind === "tutor" ? tutorName(x.name) : ["card", "batch"].includes(x.kind) ? cardName(x.name) : x.name, words)),
    el("span", { class: "find-sub", text: known ? [langShort(x.lang) + (x.repeat != null ? " #" + x.repeat : ""), x.batchId, x.createdAt ? whenShort(x.createdAt) : null, shortRun(x.runId)].filter(Boolean).join(findSep) : findSub(x) }), heads));
}
// The flowers of a tutor's version, or of a card's: the newest first, no more than a row holds (the sub line has the count).
const HEADS_ROW = 8, HEADS_MOST = 240;
function headsOf(x) {
  const mine = x.kind === "tutor" ? r => (r.tutor.label || r.tutor.id) === x.label && M.versionKey(r) === x.version : r => r.card.id === x.id && r.card.version === x.version;
  return st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind) && mine(r)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, HEADS_MOST)
    .map(r => kindOf(M.runView(r, st.f.version, st.dataset.latestCard, st.dataset.supersededBy)));
}
function headRow(kinds, size, across = kinds.length) {
  if (!kinds.length) return null;
  const pitch = size * .72, rows = Math.ceil(kinds.length / across), w = Math.ceil(pitch * Math.min(across, kinds.length) + size * .4), h = Math.ceil(size * (1.1 + (rows - 1) * .94)), z = size / 44;
  const c = GLASS.keep(el("canvas", { class: "find-heads", "aria-hidden": "true" }), w, h);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, w, h); kinds.forEach((k, i) => { const kind = ["good", "flawed", "fail"].includes(k) ? k : "bud", x = (i % across) * pitch, y = Math.floor(i / across) * size * .94;
    GLASS.draw(g, { n: 0, levels: [], leaks: new Set(), left: false, kind }, { x: x + (kind === "fail" ? 14 : 20) * z, y: y + (kind === "fail" ? 26 : 34) * z, step: 1, k: (kind === "bud" ? 26 : kind === "good" ? 17.5 : 21) * z, dpr, seed: .5, face: i }); }); });
  return c;
}
// ---------- what the chosen result looks like, on a sheet beside the box ----------
// A conversation is its plant and how it began, an evaluation the cover of its dossier with its figures, a tutor and a card
// their flowers. Only on a window with room for it, and never the only place that says something.
let peeked = null;
function findPeek(x) {
  const pane = $("find-peek");
  if (!pane.offsetParent) { peeked = null; return; }
  const key = x ? [x.kind, x.view, x.runId, x.batchId, x.id, x.version, x.label, x.plate, x.index].join("|") : null;
  if (key === peeked) return;
  peeked = key;
  const go = () => { if (x.go) x.go(); else findGo(x); }, e = x && (x.kind === "batch" || x.kind === "instrument") ? catEntry(findDossierId(x)) : null;
  pane.go = null;
  if (!x) { clear(pane); pane.classList.remove("on"); return; }
  if (x.kind === "run") {
    const r = st.dataset.runs.find(y => y.runId === x.runId), v = r && M.runView(r, st.f.version, st.dataset.latestCard, st.dataset.supersededBy);
    if (v && M.attemptsOf(r).length) { pane.go = go; drawPeek(pane, v, null); return; }
  }
  clear(pane);
  if (e) {
    const cover = dossierCover(e, "button", { type: "button", tabindex: "-1", onclick: ev => { openFromCover(e, ev.currentTarget); closeFind(true); } });
    pane.append(el("div", { class: "find-cover" }, cover), el("dl", { class: "find-figures" }, catFigures(e).map(([n, w]) => el("div", null, el("dt", { class: "num", text: n }), el("dd", { text: w })))), e.purpose.text ? el("p", { class: "find-about", text: remark(e.purpose.text) }) : null);
  } else if (x.kind === "tutor" || x.kind === "card") {
    const kinds = headsOf(x), n = k => kinds.filter(y => y === k).length, order = ["good", "flawed", "fail"], sorted = [...kinds].sort((a, b) => (order.indexOf(a) + 4) % 4 - (order.indexOf(b) + 4) % 4);
    const said = x.kind === "card" ? st.dataset.runs.find(r => r.card.id === x.id && r.card.version === x.version && r.transcript.some(l => l.role === "student")) : null;
    pane.append(said ? el("blockquote", { class: "find-card" }, el("p", { text: said.transcript.find(l => l.role === "student").text })) : el("p", { class: "find-who" }, el("span", { class: "find-letter", text: tutorKeys().get(x.label) || "" }), tutorName(x.label)),
      headRow(sorted.slice(0, 48), 30, 12) || "", el("p", { class: "find-tally" }, order.filter(n).map(k => el("span", null, el("b", { class: "num", text: fmtInt(n(k)) }), " " + t(k)))));
  } else pane.append(el("p", { class: "find-place" }, railMark(x.kind === "view" ? x.view : "workbench")), el("p", { class: "find-about", text: x.kind === "view" ? t("about_" + x.view) : findSub(x) }));
  pane.classList.add("on");
}
// A batch can be looked at four ways: its dossier (OBS-002 B-2), its conversations, its run checks, or exported as a
// review pack. Another evaluation's file has its dossier too.
const findDossierId = x => (x.kind === "batch" ? "premium/" + x.batchId : x.kind === "instrument" && st.inst && st.inst.order[x.plate - 1] ? DOS.instrumentId(st.inst.order[x.plate - 1]) : null);
function findActs(x) {
  const id = findDossierId(x), dossier = id && catEntry(id) ? el("button", { type: "button", class: "btn-quiet find-act", onclick: () => { closeFind(true); openDossier(id); } }, t("findDossier")) : null;
  if (x.kind === "instrument") return dossier ? el("span", { class: "find-acts" }, dossier) : null;
  if (x.kind !== "batch" || x.noBatchFile && !x.records) return null;
  return el("span", { class: "find-acts" }, dossier,
    x.records ? el("button", { type: "button", class: "btn-quiet find-act", onclick: () => findGo(x, "runs") }, t("findOpenRuns")) : null,
    x.noBatchFile ? null : el("button", { type: "button", class: "btn-quiet find-act", onclick: () => findGo(x, "checks") }, t("findChecks")),
    x.noBatchFile ? null : el("button", { type: "button", class: "btn-quiet find-act", onclick: () => { closeFind(); exportPack(x.batchId); } }, t("exportPack") + " ↓"));
}

// ---------- going there ----------
// Filters back to everything, then exactly what the result names: a result is never hidden by a filter set earlier.
function findFresh(cardsAll) {
  st.f = { ...st.f, batch: "all", lang: "all", tutor: "all", card: "all", cards: cardsAll ? "all" : st.f.cards };
  st.runFilter = { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false };
  st.limit = 100;
}
const olderIn = test => st.dataset.runs.some(r => test(r) && st.dataset.latestCard[r.card.id] !== r.card.version);
function findAnnounce(name) { const s = $("find-status"); if (s) s.textContent = t("findWent", { x: name }); }
function findGoRuns(how, q) {
  closeFind(true);
  closeDrawer();
  leaveDossier("runs");
  findFresh(true);
  st.runFilter.q = how === "run" ? q.terms.map(w => "run:" + w).join(" ") : q.raw;
  st.view = "runs";
  render();
  findAnnounce(st.runFilter.q);
  const s = $("run-search");
  if (s) s.focus({ preventScroll: true });
}
function findGo(x, how) {
  const d = st.dataset;
  closeFind(true);
  if (x.kind === "run") {
    // A run of another batch than the open dossier's is opened in its own dossier, where its judge configuration and
    // its batch's filters apply.
    const r = d.runs.find(y => y.runId === x.runId);
    if (st.view === "dossier" && r && st.f.batch !== r.batchId) openDossier("premium/" + r.batchId, "evidence");
    $("find-open").focus(); openRun(x.runId); findAnnounce(x.name); return;
  }
  closeDrawer();
  leaveDossier();
  if (x.kind === "batch") {
    const id = x.batchId;
    findFresh(olderIn(r => r.batchId === id));
    const probe = M.probeBatches(d).some(b => b.batchId === id), calib = M.calibrationBatches(d).some(b => b.batchId === id);
    if (how === "checks") { st.f.batch = id; st.callsOpen = id; st.view = "checks"; }
    else if (!how && probe) { st.probe = id; st.probeSel = null; st.view = "probes"; }
    else if (!how && calib) { st.calib = id; st.calibSel = null; st.view = "calibration"; }
    else { st.f.batch = id; st.view = "runs"; }
  } else if (x.kind === "tutor") {
    findFresh(olderIn(r => (r.tutor.label || r.tutor.id) === x.label && M.versionKey(r) === x.version));
    st.runFilter.focus = { tutor: x.label, card: null, version: x.version };
    st.view = "runs";
  } else if (x.kind === "card") {
    findFresh(!x.latest);
    // Exactly the version chosen: an older version's runs are not mixed with the latest's.
    st.runFilter.focus = { tutor: null, card: x.id, version: null, cardVersion: x.version };
    st.view = "runs";
  } else if (x.kind === "instrument") {
    st.view = "instruments";
    render();
    goPlate(x.plate);
    findAnnounce(x.name);
    return;
  } else if (x.kind === "plan") {
    const w = wbState();
    w.planSel = x.index;
    w.streamSel = null;
    st.view = "workbench";
  } else if (x.kind === "stream") {
    // That very file: the workbench shows it with its own batch's plan, or with no plan when none is loaded, never with
    // the plan of another batch.
    wbState().streamSel = x.index;
    st.view = "workbench";
  }
  render();
  findAnnounce(x.name);
  window.scrollTo({ top: 0 });
}

// ---------- keys ----------
// One result is always the chosen one: Enter opens it, the arrow keys and the pointer move the choice.
const findStops = () => [...$("find-results").querySelectorAll(".find-item, .find-more, .find-text")];
let picked = null;
function findPick(b) {
  if (picked && picked !== b) picked.classList.remove("sel");
  picked = b;
  if (b) b.classList.add("sel");
  findPeek(b && b.found ? b.found : null);
}
$("find-results").addEventListener("pointermove", e => { const row = e.target.closest(".find-row, .find-more, .find-text"), b = row && (row.matches(".find-row") ? row.querySelector(".find-item") : row); if (b && b !== picked && e.pointerType !== "touch") findPick(b); });
$("find-results").addEventListener("focusin", e => { const row = e.target.closest(".find-row"), b = row ? row.querySelector(".find-item") : e.target; if (findStops().includes(b)) findPick(b); });
$("find-input").addEventListener("focus", () => { if (picked) findPick(findStops()[0] || null); });
function findButtons() { return [...$("find").querySelectorAll("#find-results button")]; }
$("find-open").addEventListener("click", openFind);
$("find-clear").addEventListener("click", () => { const i = $("find-input"); i.value = ""; findMore = new Set(); renderFindResults(); i.focus(); });
$("find-close").addEventListener("click", sinkFind);
$("find").addEventListener("pointerdown", e => { if (e.target === $("find")) sinkFind(); });
$("find-input").addEventListener("input", () => {
  findMore = new Set();
  clearTimeout(findTimer);
  findTimer = setTimeout(() => { findTimer = null; renderFindResults(); }, 90);
});
$("find-input").addEventListener("keydown", e => {
  if (e.key === "ArrowDown") { const b = findStops(); if (b.length) { e.preventDefault(); b[Math.min(b.length - 1, b.indexOf(picked) + 1)].focus(); } }
  else if (e.key === "Enter") {
    e.preventDefault();
    // Typed and confirmed at once: the list catches up with the words first, and its first result is the chosen one.
    if (findTimer) { clearTimeout(findTimer); findTimer = null; renderFindResults(); }
    if (picked && picked.matches(".find-item")) picked.click();
  }
});
$("find").addEventListener("keydown", e => {
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeFind(); return; }
  // Tab and Shift+Tab go round inside the box: from the last result back to the input, and the other way.
  if (e.key === "Tab") {
    const all = [$("find-input"), ...["find-clear", "find-close"].map($).filter(b => !b.hidden), ...findButtons()], i = all.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    return;
  }
  // The input's own arrow keys are handled above; only a result moves on from here.
  if (e.target === $("find-input") || !$("find-results").contains(e.target)) return;
  // A letter typed on a result goes on in the input.
  if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) { $("find-input").focus(); return; }
  const row = e.target.closest(".find-row"), across = row ? [...row.querySelectorAll("button")] : [], at = across.indexOf(e.target);
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const b = across[at + (e.key === "ArrowRight" ? 1 : -1)]; if (b) { e.preventDefault(); b.focus(); } return; }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const b = findStops(), i = b.indexOf(row ? row.querySelector(".find-item") : e.target);
  if (i < 0) return;
  e.preventDefault();
  if (e.key === "ArrowUp" && i <= 1) { $("find-input").focus(); $("find-results").scrollTop = 0; }
  else b[e.key === "ArrowDown" ? Math.min(b.length - 1, i + 1) : i - 1].focus();
});
// Tab stays inside the box while it is open.
$("find").addEventListener("focusout", e => {
  if (!$("find").hidden && e.relatedTarget && !$("find").contains(e.relatedTarget) && e.relatedTarget !== $("tip")) $("find-input").focus();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("find").hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeFind(); return; }
  const typing = e.target && (e.target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/u.test(e.target.tagName));
  if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k")) {
    if (!st.dataset || !$("find").hidden) return;
    e.preventDefault();
    openFind();
  }
});
