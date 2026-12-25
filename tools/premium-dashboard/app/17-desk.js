// Observatory, part 17 of 24: The desk (OBS-002 B-3), the page the Observatory opens on. Three lists, read from the
// catalogue's own entries (dossier.js, desk): what waits for a person, what is running, and what finished last. Each
// line opens its evaluation's dossier at the chapter the line is about. The desk says only what the files say, as of
// the moment they were read: it predicts nothing, weighs nothing and adds nothing across evaluation systems.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DOS, GLASS, M, catEntry, catWhen, catalogueNow, chapterName, clear, code, el, eligWord, fmtInt, goChapter,
  goWarnings, leadTitle, openDossier, render, scaleWord, setView, st, statusWord, systemWord, t, tOr, when */
/* exported deskHour, deskNow, deskWaiting, renderDesk */

const DESK_SHOWN = 12;
// The rows of "needs you" shown before the rest are asked for.
const deskFresh = () => ({ all: false });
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
      return { why: s, text: t("needStopped", { s: st.lang === "en" ? s.charAt(0).toLowerCase() + s.slice(1) : s }), tip: t("from_" + (x.from || "none")) + (e.system === "p1-audit" ? " · " + x.value : "") };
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
// Two columns like an opened magazine: on the left what waits, set large and in the order of its weight; on the right the
// desk itself, with one dossier in the pile for each thing that waits, then what runs and what finished last. The
// picture's light is the reader's own hour. A narrow window lays the same parts under one another.
function renderDesk() {
  const box = clear($("desk"));
  if (!st.dataset) return;
  const c = st.desk || (st.desk = deskFresh());
  const D = deskNow();
  box.append(needsSection(D, c), el("div", { class: "desk-side" }, deskPicture(D), runningSection(D), recentSection(D)));
}
const deskHour = () => { const h = new Date().getHours(); return h >= 5 && h < 10 ? "morning" : h >= 10 && h < 16 ? "day" : h >= 16 && h < 19 ? "evening" : "night"; };
// The pictures there are (look/desk-<light>-<dossiers>.webp): the pile that is nearest to the count.
const DESK_PILES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const deskPhoto = (pile, alt) => el("img", { src: GLASS.BASE + "desk-" + deskHour() + "-" + pile + ".webp", width: "1760", height: "1440", alt, decoding: "async" });
function deskPicture(D) {
  const n = D.needs.length + (D.unplaced ? 1 : 0), pile = DESK_PILES.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  const words = t(n === 1 ? "deskPileOne" : "deskPile", { n: fmtInt(n) });
  return el("figure", { class: "desk-pic" }, deskPhoto(pile, n ? words : ""),
    el("figcaption", null, el("span", { text: t("deskLight_" + deskHour()) }), n && pile === n ? el("span", { text: words }) : null));
}
// One thing that waits: what it is in large type, which evaluation, the chapter it opens on, and when. A click anywhere on
// the line does what its button does.
function deskLine(x, words, onOpen, chapter) {
  const e = x.id ? catEntry(x.id) : null;
  const li = el("li", { class: "desk-line lv-" + x.level, "data-id": x.id, "data-kind": x.kind || null },
    el("button", { type: "button", class: "desk-what cat-open", "data-tip": words.tip || null, onclick: onOpen }, words.text),
    el("span", { class: "desk-who" }, el("span", { class: "mono", text: e ? e.title : t("deskWholeData") }), e ? el("span", { class: "desk-sys", text: systemWord(e) }) : null),
    el("span", { class: "desk-ch", "data-tip": t("deskChTip") }, chapter, el("span", { class: "desk-go", "aria-hidden": "true", text: "→" })),
    el("span", { class: "desk-when num", "data-tip": x.at ? when(x.at) : null, text: x.at ? catWhen(x.at) : "" }));
  li.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; onOpen(); });
  return li;
}
function needsSection(D, c) {
  const items = [...D.needs], n = items.length + (D.unplaced ? 1 : 0);
  const sec = el("section", { class: "sec desk-needs" + (n ? "" : " is-empty"), id: "desk-needs", "aria-labelledby": "desk-needs-title" });
  // When the files were read: the desk knows nothing later than that (the hover says so).
  const asOf = el("span", { class: "desk-asof", tabindex: "0", "data-tip": t("deskAsOfTip") }, t("deskAsOf", { t: st.loadedAt ? catWhen(new Date(st.loadedAt).toISOString()) : "—" }));
  sec.append(el("header", { class: "desk-head" }, leadTitle("desk-needs-title", n === 1 ? "deskLeadOne" : n ? "deskLead" : "deskLeadNone", n), asOf));
  if (!n) { sec.append(el("p", { class: "empty-note", text: t("deskNeedsNone") })); return sec; }
  const shown = c.all ? items : items.slice(0, DESK_SHOWN);
  for (const level of ["crit", "warn", "info"]) {
    const rows = shown.filter(x => x.level === level).map(x => {
      const w = needWords(x, catEntry(x.id));
      // Under "Stopped" the line says why: the group has already said that it stopped.
      return deskLine(x, x.kind === "stopped" ? { text: w.why, tip: w.tip } : w, () => deskOpen(x), chapterName(x.ch));
    });
    // Problems no reader could place: one line, opening the list of reading problems, never taken as "no problem".
    if (level === "warn" && D.unplaced) rows.push(deskLine({ id: null, level: "warn", at: null }, { text: t(D.unplaced === 1 ? "needUnplacedOne" : "needUnplaced", { n: fmtInt(D.unplaced) }) }, goWarnings, t("deskSeeProblems")));
    if (!rows.length) continue;
    const all = items.filter(x => x.level === level).length + (level === "warn" && D.unplaced ? 1 : 0);
    sec.append(el("section", { class: "desk-group lv-" + level }, el("h3", null, el("span", { class: "desk-mark", "aria-hidden": "true", text: LEVEL_MARK[level] }), t("deskGroup_" + level), el("span", { class: "count", text: fmtInt(all) })), el("ol", null, rows)));
  }
  if (items.length > shown.length) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.all = true; render(); } }, t("deskShowAll", { n: fmtInt(items.length) })));
  return sec;
}
function runningSection(D) {
  const sec = el("section", { class: "desk-running" + (D.running.length ? "" : " is-empty"), id: "desk-running", "aria-labelledby": "desk-running-title" });
  sec.append(el("h2", { id: "desk-running-title", text: t("deskRunning") }));
  if (!D.running.length) { sec.append(el("p", { class: "empty-note", text: t("deskRunningNone") })); return sec; }
  sec.append(el("ol", null, D.running.map(x => {
    const e = catEntry(x.id), open = () => deskOpen({ id: x.id, ch: "execution" });
    const done = x.done != null ? x.done : e.scale.n, total = x.total != null ? x.total : e.scale.planned;
    const li = el("li", { class: "desk-run", "data-id": x.id },
      el("button", { type: "button", class: "cat-open", onclick: open }, el("span", { class: "mono", text: e.title })),
      el("span", { class: "num desk-done" }, el("strong", { text: fmtInt(done) }), total != null ? [" ", el("span", { class: "dt-of", text: "/ " + fmtInt(total) })] : null),
      total ? el("span", { class: "hbar", "aria-hidden": "true" }, el("span", { style: "width:" + Math.min(100, Math.round(done / total * 100)) + "%" })) : null,
      el("span", { class: "desk-sub", "data-tip": x.from === "progress" ? t("deskRunTip") : null, text: t("run_" + x.from) + (x.last ? " · " + catWhen(x.last) : "") }));
    li.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; open(); });
    return li;
  })));
  return sec;
}
// The newest few that neither wait nor run, each opening at its conclusion; the whole catalogue is one step away.
function recentSection(D) {
  const total = catalogueNow().entries.length;
  const sec = el("section", { class: "desk-recent" + (D.recent.length ? "" : " is-empty"), id: "desk-recent", "aria-labelledby": "desk-recent-title" });
  sec.append(el("header", null, el("h2", { id: "desk-recent-title", text: t("deskRecent") }), el("button", { type: "button", class: "link-btn", onclick: () => setView("catalogue") }, t("deskAll", { n: fmtInt(total) }))));
  if (!D.recent.length) { sec.append(el("p", { class: "empty-note", text: t("deskRecentNone") })); return sec; }
  // Laid out as the catalogue lays a list out by time (DOS.desk has arranged them).
  sec.append(el("ol", null, D.recent.map(e => {
    const open = () => openDossier(e.id), s = statusWord(e);
    const li = el("li", { "data-id": e.id }, el("button", { type: "button", class: "cat-open", onclick: open }, el("span", { class: "mono", text: e.title })),
      el("span", { class: "desk-when num", "data-tip": e.at ? when(e.at) : null, text: e.at ? catWhen(e.at) : "—" }),
      el("span", { class: "desk-sub", text: [systemWord(e), scaleWord(e), s && s !== "—" ? s : null, eligWord(e)].filter(Boolean).join(" · ") }));
    li.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; open(); });
    return li;
  })));
  return sec;
}
