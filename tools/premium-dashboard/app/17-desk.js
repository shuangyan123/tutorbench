// Observatory, part 17 of 18: The desk (OBS-002 B-3), the page the Observatory opens on. Three lists, read from the
// catalogue's own entries (dossier.js, desk): what waits for a person, what is running, and what finished last. Each
// line opens its evaluation's dossier at the chapter the line is about. The desk says only what the files say, as of
// the moment they were read: it predicts nothing, weighs nothing and adds nothing across evaluation systems.
// index.html loads app/00 to app/18 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DOS, M, catEntry, catGrid, catWhen, catalogueNow, chapterName, clear, code, el, fitTable, fitTables, fmtInt, goChapter, goWarnings, openDossier, render, setView,
  st, statusWord, systemWord, t, tOr, when */
/* exported deskNow, deskWaiting, renderDesk */

const DESK_FIRST = 8;
// The rows of "needs you" shown before the rest are asked for; the desk's lines open and close like the catalogue's.
const deskFresh = () => ({ all: false, open: new Set() });
let DESK = null;
// The helper's own run, when it says one is running now: a progress file read earlier cannot say that.
function deskLive() {
  const w = st.wb;
  return w && w.helper && w.run && w.run.state === "running" && typeof w.run.batchId === "string" ? { batchId: w.run.batchId } : null;
}
function deskNow() {
  const cat = catalogueNow(), live = deskLive(), key = [cat, live ? live.batchId : null, st.dataset.warnings.length];
  if (DESK && DESK.key.every((x, i) => x === key[i])) return DESK.value;
  const value = DOS.desk({ entries: cat.entries, dataset: st.dataset, M, live, recent: 5 });
  DESK = { key, value };
  return value;
}
// How many lines wait for a person: the desk's count in the rail (none when nothing waits).
const deskWaiting = () => { const D = deskNow(), n = D.needs.length + (D.unplaced ? 1 : 0); return n || null; };
// Opens the evaluation at the chapter the line is about; conversations waiting for review open as that list.
function deskOpen(item) {
  openDossier(item.id, item.ch);
  if (item.filter && st.view === "dossier") {
    Object.assign(st.runFilter, { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, item.filter);
    st.limit = 100;
    goChapter(item.ch);
  }
}

// ---------- the words of one line ----------
function needWords(x, e) {
  switch (x.kind) {
    case "stopped": {
      // What stopped it, in the page's words, and where that was read (hover).
      const s = x.from === "progress" ? (x.reason ? code(x.reason) : t("stProgressShort_stopped")) : e.system === "p1-audit" ? tOr("p1s_" + x.value, x.value) : statusWord(e);
      // In English the reason follows a colon in lower case, as the other reasons are written.
      return { text: t("needStopped", { s: st.lang === "en" ? s.charAt(0).toLowerCase() + s.slice(1) : s }), tip: t("from_" + (x.from || "none")) + (e.system === "p1-audit" ? " · " + x.value : "") };
    }
    case "review": return { text: t(x.n === 1 ? "needReviewOne" : "needReview", { n: fmtInt(x.n) }) };
    case "calib-review": return { text: t(x.state === "open" && !x.n ? "needCalib_openDone" : "needCalib_" + x.state, { n: x.n == null ? "" : fmtInt(x.n) }) };
    case "planned": return { text: t("needPlanned") };
    case "errors": return { text: t("needErrors", { n: fmtInt(x.n), m: fmtInt(x.of) }) };
    case "problems": return { text: t(x.n === 1 ? "needProblemsOne" : "needProblems", { n: fmtInt(x.n) }), tip: x.codes.map(code).join(" · ") };
    default: return { text: x.kind };
  }
}
const LEVEL_MARK = { crit: "✕", warn: "◆", info: "○" };

// ---------- the view ----------
function renderDesk() {
  const box = clear($("desk"));
  if (!st.dataset) return;
  const c = st.desk || (st.desk = deskFresh());
  const D = deskNow();
  box.append(needsSection(D, c), runningSection(D), recentSection(D, c));
  fitTables();
}
const deskHead = (id, title, n, side) => el("header", { class: "sec-head" }, el("div", { class: "title" },
  el("h2", { id }, title, n != null ? el("span", { class: "count", text: " " + fmtInt(n) }) : null)), side || null);
// One line per item, on the catalogue's columns: the evaluation (its button opens the chapter), what it is, what waits,
// the chapter it opens on, and when. A click anywhere on the line does what its button does.
function deskLine(x, words, onOpen, chapter) {
  const e = x.id ? catEntry(x.id) : null;
  const go = el("button", { type: "button", class: "cat-open", onclick: onOpen }, e ? el("span", { class: "mono", text: e.title }) : el("span", { text: t("deskWholeData") }));
  const tr = el("tr", { class: "desk-line lv-" + x.level },
    el("th", { scope: "row", class: "dt-id" }, el("span", { class: "cat-idline" }, el("span", { class: "desk-mark", "aria-hidden": "true", text: LEVEL_MARK[x.level] }),
      el("span", { class: "sr-only", text: t("lvl_" + x.level) + " " }), go)),
    el("td", { class: "cat-sys", text: e ? systemWord(e) : "" }),
    el("td", { class: "desk-what", "data-tip": words.tip || null, text: words.text }),
    el("td", { class: "desk-ch", text: chapter }),
    el("td", { class: "num dt-when", "data-tip": x.at ? when(x.at) : null, text: x.at ? catWhen(x.at) : "" }));
  tr.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; onOpen(); });
  return el("tbody", { class: "dt-group desk-row" }, tr);
}
function deskTable(cls, heads, rows) {
  const th = (k, c2, tip) => el("th", { scope: "col", class: c2 || null, "data-tip": tip ? t(tip) : null, text: t(k) });
  return el("div", { class: "scroll-x desk-wrap" }, el("table", { class: "aligned desk-table " + cls }, el("thead", null, el("tr", null, heads.map(h => th(...h)))), ...rows));
}
function needsSection(D, c) {
  const items = [...D.needs];
  const sec = el("section", { class: "sec desk-needs", id: "desk-needs", "aria-labelledby": "desk-needs-title" });
  const n = items.length + (D.unplaced ? 1 : 0);
  // When the files were read: the desk knows nothing later than that (the hover says so).
  const asOf = el("span", { class: "desk-asof small faint", tabindex: "0", "data-tip": t("deskAsOfTip") }, t("deskAsOf", { t: st.loadedAt ? catWhen(new Date(st.loadedAt).toISOString()) : "—" }));
  sec.append(deskHead("desk-needs-title", t("deskNeeds"), n || null, asOf));
  if (!n) { sec.classList.add("is-empty"); sec.append(el("p", { class: "empty-note", text: t("deskNeedsNone") })); return sec; }
  const shown = c.all ? items : items.slice(0, DESK_FIRST);
  const rows = shown.map(x => deskLine(x, needWords(x, catEntry(x.id)), () => deskOpen(x), chapterName(x.ch)));
  // Problems no reader could place: one line, opening the list of reading problems, never taken as "no problem".
  if (D.unplaced) rows.push(deskLine({ id: null, level: "warn", at: null }, { text: t(D.unplaced === 1 ? "needUnplacedOne" : "needUnplaced", { n: fmtInt(D.unplaced) }) }, goWarnings, t("deskSeeProblems")));
  const wrap = deskTable("desk-needs-table", [["deskColEval", "dt-id"], ["catColSystem", "cat-sys"], ["deskColWhat"], ["deskColCh"], ["catColWhen", "num"]], rows);
  sec.append(wrap);
  fitTable("desk-needs", sec.firstChild, wrap);
  if (items.length > shown.length) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.all = true; render(); } }, t("deskShowAll", { n: fmtInt(items.length) })));
  return sec;
}
function runningSection(D) {
  const sec = el("section", { class: "sec desk-running", id: "desk-running", "aria-labelledby": "desk-running-title" });
  sec.append(deskHead("desk-running-title", t("deskRunning"), D.running.length || null));
  if (!D.running.length) { sec.classList.add("is-empty"); sec.append(el("p", { class: "empty-note", text: t("deskRunningNone") })); return sec; }
  const rows = D.running.map(x => {
    const e = catEntry(x.id), item = { id: x.id, ch: "execution" };
    const open = () => deskOpen(item);
    const done = x.done != null ? x.done : e.scale.n, total = x.total != null ? x.total : e.scale.planned;
    const bar = total ? el("span", { class: "hbar", "aria-hidden": "true" }, el("span", { style: "width:" + Math.min(100, Math.round(done / total * 100)) + "%" })) : null;
    const tr = el("tr", { class: "desk-line" },
      el("th", { scope: "row", class: "dt-id" }, el("span", { class: "cat-idline" }, el("span", { class: "desk-mark run", "aria-hidden": "true", text: "●" }),
        el("button", { type: "button", class: "cat-open", onclick: open }, el("span", { class: "mono", text: e.title })))),
      el("td", { class: "desk-what", "data-tip": x.from === "progress" ? t("deskRunTip") : null, text: t("run_" + x.from) }),
      el("td", { class: "dt-bar" }, bar),
      el("td", { class: "num desk-done" }, el("span", { text: fmtInt(done) }), total != null ? [" ", el("span", { class: "dt-of", text: "/ " + fmtInt(total) })] : null),
      el("td", { class: "desk-ch", text: chapterName("execution") }),
      el("td", { class: "num dt-when", "data-tip": x.last ? when(x.last) : null, text: x.last ? catWhen(x.last) : "—" }));
    tr.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; open(); });
    return el("tbody", { class: "dt-group desk-row" }, tr);
  });
  const wrap = deskTable("desk-running-table", [["deskColEval", "dt-id"], ["deskColBasis"], ["deskColProgress", "dt-bar"], ["deskColDone", "num"], ["deskColCh"], ["deskColLast", "num"]], rows);
  sec.append(wrap);
  fitTable("desk-running", sec.firstChild, wrap);
  return sec;
}
// The newest few that neither wait nor run, on the catalogue's own lines (its columns, its second row on demand), each
// opening at the conclusion; the whole catalogue is one step away.
function recentSection(D, c) {
  const total = catalogueNow().entries.length;
  const all = el("button", { type: "button", class: "link-btn", onclick: () => setView("catalogue") }, t("deskAll", { n: fmtInt(total) }));
  const sec = el("section", { class: "sec desk-recent", id: "desk-recent", "aria-labelledby": "desk-recent-title" });
  sec.append(deskHead("desk-recent-title", t("deskRecent"), null, all));
  if (!D.recent.length) { sec.classList.add("is-empty"); sec.append(el("p", { class: "empty-note", text: t("deskRecentNone") })); return sec; }
  // One system at a time, as in the catalogue; no counts here, since these are only the newest few.
  const grid = catGrid(D.recent, c, { group: true });
  sec.append(grid);
  fitTable("desk-recent", sec.firstChild, grid);
  return sec;
}
