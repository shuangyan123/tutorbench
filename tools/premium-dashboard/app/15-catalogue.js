// Observatory, part 15 of 24: The evaluation catalogue (OBS-002 B-2). Every batch, TutorEval result, Tutor Health report
// and P1 audit the open data holds, as one list to find an evaluation in and open its dossier (app/16-dossier.js).
// One catalogue does not make one measure: each row keeps its own system, unit and evidence standing, no figure is
// added across systems, and rows are related only where a file records the relation (dossier.js).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, answerCatalogue, answerLine, calm, clear, code, CSS, el, fmtInt, GLASS, hint, innerWidth, kindOf, leadTitle,
  leafBed, listJoin, M, MOTION, openDossier, plateNo, score2, secRebuild, slip, sortable, st, svg, syncHash, t, tOr, usd,
  WB, when, whenShort, yearIn */
/* exported titleSpan, commonCut, shelfBook, openFromSpine, DOS, CLOTH, catApplyHash, catDims, catEntry, catFresh, catGrid, catHash, catWhen, catalogueNow, dossierCover,
  eligWord, fitTable, fitTables, purposeWord, renderCatalogue, scaleWord, sourceWord, spineMark, statusWord, systemWord, takeCover */

const DOS = globalThis.ObservatoryDossier;
const CAT_RECENT = 5, CAT_WORDS = 5;
// open: the entries whose second row (purpose as written, tutors, relations) is shown; closed by default (B2-UX-01).
// wide: the lines of words shown whole. as: a list of lines, or a shelf of backs.
const catFresh = () => ({ as: "list", q: "", system: "all", purpose: "all", model: "all", status: "all", from: "", to: "", by: "time", limit: 100, open: new Set(), wide: new Set() });

// ---------- the catalogue of the open data ----------
// Built once per load (and again when the workbench reads another plan or progress file), from the readers' own output:
// no second parse of any file.
let CAT = null;
function catalogueNow() {
  const w = st.wb, key = [st.dataset, st.inst, w ? w.plans.length : 0, w ? w.streams.length : 0, st.source ? st.source.kind : null];
  if (CAT && CAT.key.every((x, i) => x === key[i])) return CAT.value;
  const streams = w ? w.streams.map(s => {
    // What the progress file itself says (its newest invocation), read by the workbench's own reader.
    let state;
    try { state = WB.readProgress(s.text, s.batchId); } catch { state = null; }
    const latest = state && state.latest;
    return { batchId: s.batchId, path: s.path, phase: state ? state.phase : null, at: state && state.events.length ? state.events[0].at : null,
      last: latest ? latest.at || null : null, done: latest ? latest.jobsDone : null, total: latest ? latest.jobsTotal : null, reason: state ? state.stopReason : null };
  }) : [];
  const value = DOS.catalogue({ dataset: st.dataset, M, inst: st.inst, sourceKind: st.source ? st.source.kind : null, plans: w ? w.plans.filter(p => p.plan && p.plan.batchId) : [], streams });
  CAT = { key, value };
  return value;
}
const catEntry = id => (st.dataset && id ? catalogueNow().byId.get(id) || null : null);

// ---------- words for one entry ----------
const systemWord = e => t("sys_" + e.system);
function purposeWord(e) {
  if (e.system !== "premium") return null;
  const p = e.purpose;
  // An unknown purpose is said as unknown, with what the files wrote; never a tutor evaluation (OBS-002 B-2, R01).
  if (p.cls === "unknown") return p.unknown === "unrecognized" ? t("purp_unrecognized", { k: p.kind }) : p.unknown === "conflict" ? t("purp_conflict", { k: p.kinds.join(" / ") }) : t("purp_unstated");
  const base = p.kind === "calibration-probe" ? t("purp_probe") : t("cls_" + p.cls);
  // A probe or calibration batch names its gate or phase; a diagnostic one is already said by its class.
  const gate = p.cls !== "diagnostic" && (p.phase || p.gate) ? p.phase || (p.gate ? t("gateWord", { g: p.gate }) : null) : null;
  // A diagnostic mark stands even where the files disagree on the kind; the disagreement is still said.
  const split = p.kinds && p.kinds.length > 1 ? t("purp_conflict", { k: p.kinds.join(" / ") }) : null;
  return [base, gate, split].filter(Boolean).join(" · ");
}
function sourceWord(e) {
  const data = e.source.data === "sample" ? t("srcKindSample") : e.source.data === "te-run" ? t("srcKindTeRun") : e.source.data ? t("srcKindFolder") : null;
  const mode = e.source.mode ? t("mode_" + e.source.mode) === "mode_" + e.source.mode ? code(e.source.mode) : t("mode_" + e.source.mode) : null;
  return { data, mode };
}
function statusWord(e) {
  const s = e.status;
  if (!s.value) return null;
  if (s.from === "progress") return t("stProgress_" + s.value);
  if (s.from === "te-run") return t("stTeRun_" + s.value);
  if (s.value === "planned") return t("stPlanned");
  // A P1 audit's status in words (as the instruments view says it); its code stays a hover on the catalogue line.
  if (e.system === "p1-audit") return tOr("p1s_" + s.value, s.value);
  return code(s.value);
}
// The state as it stands on a line or a label: one read from a progress file is said short (where from is the hover's word).
const stateShort = e => (e.status.from === "progress" && e.status.value ? t("stProgressShort_" + e.status.value) : statusWord(e));
const eligWord = e => t("elig_" + e.eligibility.value);
const scaleWord = e => e.scale.n === 1 ? t("unitOne_" + e.scale.unit) : t("unitN_" + e.scale.unit, { n: fmtInt(e.scale.n) });

// The four dimensions of an entry, in words, each with where it was read from. None stands in for another
// (OBS-002 B-2 §4): a formal purpose is not eligibility, a finished run is not a passed evaluation.
function catDims(e) {
  const src = sourceWord(e), purpose = purposeWord(e), status = statusWord(e);
  const from = k => (k ? t("from_" + k) : t("from_none"));
  return [
    { key: "purpose", value: purpose || (e.system === "premium" ? null : t("purpNotWritten")), note: e.system === "premium" ? from(e.purpose.from) : t("purpFile_" + e.system), text: e.purpose.text || null },
    { key: "source", value: [src.data, src.mode || t("modeNotWritten")].filter(Boolean).join(" · "), note: e.source.modeFrom ? from(e.source.modeFrom) : e.system === "premium" ? t("modeNone") : t("modeNa") },
    { key: "status", value: status, note: e.status.from ? from(e.status.from) : e.system === "premium" ? t("statusNoBatch") : t("statusNa"), stopped: e.status.stopped,
      earlier: e.status.earlier || null },
    { key: "elig", value: eligWord(e), note: t("eligRule_" + e.eligibility.rule), elig: e.eligibility.value },
  ];
}

// ---------- the view ----------
function renderCatalogue() {
  const box = clear($("catalogue"));
  if (!st.dataset) return;
  const c = st.cat || (st.cat = catFresh());
  const all = catalogueNow().entries, f = DOS.facets(all);
  const list = DOS.select(all, c);
  const narrowed = catNarrowed(c);
  box.append(catFinder(c, f, list.length, all.length));
  if (all.length > CAT_RECENT) { const rec = catRecent(all.slice(0, CAT_RECENT)); rec.hidden = narrowed; box.append(rec); }
  box.append(catTable(list, c, narrowed, all.length));
  fitTables();
}
const catNarrowed = c => !!c.q.trim() || ["system", "purpose", "model", "status"].some(k => c[k] !== "all") || !!c.from || !!c.to;
// The search, a line of words for each thing an evaluation can be told by, and the time as a line with two ends. Only
// values the open data has are listed, so nothing can be asked for that is not there; a press on a word that is chosen
// takes it back. The word of a system carries the cloth of its dossiers: the covers' key.
function catFinder(c, f, shown, total) {
  const redraw = focus => { c.limit = 100; renderCatalogue(); const n = focus && document.querySelector(focus); if (n) n.focus({ preventScroll: true }); };
  const entries = catalogueNow().entries;
  const words = (key, label, options, count) => {
    if (options.length < 2 && c[key] === "all") return null;
    const all = options.map(([v, text]) => ({ v, text, n: entries.filter(e => count(e, v)).length }));
    // A long list shows the ones most evaluations have; the rest come out on a press (and the chosen one always shows).
    const most = all.length > CAT_WORDS + 1 && !c.wide.has(key) ? new Set([...all].sort((a, b) => b.n - a.n).slice(0, CAT_WORDS).map(x => x.v)) : null;
    const shown = all.filter(x => !most || most.has(x.v) || c[key] === x.v);
    return el("div", { class: "cw", id: "cat-" + key, role: "group", "aria-label": label }, el("span", { class: "cw-name", "aria-hidden": "true", text: label }),
      el("span", { class: "cw-list" }, [{ v: "all", text: t("all") }, ...shown].sort((a, b) => (b.v === c[key]) - (a.v === c[key])).map(({ v, text, n }) => el("button", { type: "button", class: "cw-word", "data-v": v, "aria-pressed": String(c[key] === v),
        onclick: () => { c[key] = c[key] === v ? "all" : v; redraw(`#cat-${key} [data-v="${CSS.escape(c[key])}"]`); } },
      key === "system" && v !== "all" ? spineMark(v) : null, text, n == null ? null : el("small", { text: fmtInt(n) }))),
      shown.length < all.length ? el("button", { type: "button", class: "cw-more", onclick: () => { c.wide.add(key); redraw(`#cat-${key} [data-v="all"]`); } }, t("catMoreWords", { n: all.length - shown.length })) : null));
  };
  const input = el("input", { type: "search", id: "cat-q", value: c.q, autocomplete: "off", spellcheck: "false", placeholder: t(innerWidth <= 560 ? "catSearchPhShort" : "catSearchPh"), "aria-label": t("catSearch") });
  // What narrows the list as the hand goes (typing, a drag on the time line) redraws the list alone: the field keeps its
  // focus and caret, the handle stays in the hand. The newest few step aside while anything narrows the list.
  const narrow = () => {
    c.limit = 100;
    const old = $("cat-list"), rec = $("cat-recent");
    if (old) { old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total)); fitTables(); }
    if (rec && rec.hidden !== catNarrowed(c)) { rec.hidden = catNarrowed(c); secRebuild(); }
    catCount();
    reset.hidden = !catNarrowed(c);
    syncHash();
  };
  input.addEventListener("input", () => { c.q = input.value; narrow(); });
  const reset = el("button", { type: "button", class: "btn-quiet cat-reset", hidden: !catNarrowed(c), onclick: () => { Object.assign(c, catFresh(), { as: c.as }); renderCatalogue(); $("cat-q").focus(); } }, t("catReset"));
  // The other systems' purposes are their systems again: the line above already offers them.
  const purposes = f.purpose.filter(p => !f.system.includes(p) || p === c.purpose);
  const sec = el("section", { class: "sec cat-find", "aria-labelledby": "cat-lead" },
    el("header", { class: "mast" }, el("div", { class: "title" }, leadTitle("cat-lead", total === 1 ? "catLeadOne" : "catLead", total), answerLine(answerCatalogue(entries))), el("p", { class: "mast-note", text: t("catRule") })),
    // One evaluation has nothing to be told from.
    ...(total < 2 && !catNarrowed(c) ? [] : [el("div", { class: "cat-seek" },
      el("div", { class: "cat-search", role: "search", "aria-label": t("catFindTitle") }, input, el("span", { class: "cat-count muted small", id: "cat-count", role: "status" }), reset),
      timeLine(c, entries, narrow)),
    el("div", { class: "cat-words" },
      words("system", t("catSystem"), f.system.map(s => [s, t("sys_" + s)]), (e, v) => e.system === v),
      words("purpose", t("catPurpose"), purposes.map(p => [p, t("purpKey_" + p)]), (e, v) => DOS.purposeKey(e) === v),
      words("status", t("catStatus"), f.status.map(s => [s, s === "unknown" ? t("catStatusUnknown") : s === "stopped" ? t("catStatusStopped") : s === "planned" ? t("stPlanned") : tOr("p1s_" + s, code(s))]), (e, v) => DOS.statusKey(e) === v),
      words("model", t("catModel"), f.model.map(m => [m, m]), (e, v) => e.models.includes(v)))]));
  setTimeout(catCount, 0);
  return sec;
  function catCount() { const n = $("cat-count"); if (n) n.textContent = catNarrowed(c) ? t("catCount", { n: fmtInt(DOS.select(catalogueNow().entries, c).length), all: fmtInt(total) }) : ""; }
}
// The narrow end of a system's dossiers, as it shows on a shelf.
const spineMark = system => el("i", { class: "spine-mark", "aria-hidden": "true", style: "--cover:url(" + GLASS.BASE + "cover-" + (CLOTH[system] || "pearl") + ".webp)" });

// ---------- the time line ----------
// Every evaluation is a short stroke on its day; the two ends are drawn along the line, moved by the arrow keys a day at a
// time, or set on the small calendar their dates open. A day is the viewer's own (DOS.localDay), as every time on the page.
const DAY = 86400000;
const dayISO = ms => new Date(ms).toISOString().slice(0, 10), dayMs = iso => Date.parse(iso + "T00:00:00Z");
const dayWord = iso => { try { return new Date(dayMs(iso)).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { timeZone: "UTC", month: "short", day: "numeric", year: yearIn(dayMs(iso)) }); } catch { return iso; } };
function timeLine(c, entries, narrow) {
  const days = entries.map(e => DOS.localDay(e.at)).filter(Boolean).sort();
  if (!days.length || days[0] === days[days.length - 1]) return null;
  const first = dayMs(days[0]), last = dayMs(days[days.length - 1]), span = last - first, at = iso => (dayMs(iso) - first) / span * 100, marks = new Set(days);
  const val = { get from() { return c.from && c.from > days[0] ? c.from : days[0]; }, get to() { return c.to && c.to < days[days.length - 1] ? c.to : days[days.length - 1]; } };
  const track = el("div", { class: "span-track" }), run = el("i", { class: "span-run", "aria-hidden": "true" }), strokes = el("div", { class: "span-days", "aria-hidden": "true" });
  for (const d of marks) {
    const here = entries.filter(e => DOS.localDay(e.at) === d), names = here.slice(0, 5).map(e => e.title), n = here.length;
    strokes.append(el("i", { style: `left:${at(d).toFixed(2)}%`, "data-d": d, "data-tip": [t(n === 1 ? "catDayOne" : "catDayN", { d: dayWord(d), n }), ...names, n > 5 ? t("catDayMore", { n: n - 5 }) : null].filter(Boolean).join("\n") },
      Array.from({ length: Math.min(n, 9) }, () => el("b"))));
  }
  const set = (end, ms) => {
    const lo = end === "to" ? dayMs(val.from) : first, hi = end === "from" ? dayMs(val.to) : last, iso = dayISO(Math.max(lo, Math.min(hi, Math.round(ms / DAY) * DAY)));
    const next = iso === days[0] && end === "from" ? "" : iso === days[days.length - 1] && end === "to" ? "" : iso;
    if (next === c[end]) return;
    c[end] = next; show(); narrow();
  };
  const handle = end => el("button", { type: "button", class: "span-end", id: "cat-" + end, role: "slider", "aria-label": t(end === "from" ? "catFrom" : "catTo"), "aria-valuemin": "0", "aria-valuemax": String(span / DAY),
    onkeydown: e => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[e.key], far = e.key === "Home" ? first : e.key === "End" ? last : null;
      if (by == null && far == null) return;
      e.preventDefault(); set(end, far == null ? dayMs(val[end]) + by * DAY : far);
    },
    onpointerdown: e => {
      if (e.button) return;
      const b = e.currentTarget, box = track.getBoundingClientRect(), off = e.clientX - b.getBoundingClientRect().left - b.offsetWidth / 2;
      b.setPointerCapture(e.pointerId); b.classList.add("held");
      const move = ev => set(end, first + Math.max(0, Math.min(1, (ev.clientX - off - box.left) / box.width)) * span);
      const done = () => { b.classList.remove("held"); b.removeEventListener("pointermove", move); };
      b.addEventListener("pointermove", move); b.addEventListener("pointerup", done, { once: true }); b.addEventListener("pointercancel", done, { once: true });
    } });
  const ends = { from: handle("from"), to: handle("to") }, dates = {};
  const dated = end => {
    const b = el("button", { type: "button", class: "span-date", id: "cat-" + end + "-date", "aria-haspopup": "dialog", "aria-expanded": "false" }), panel = el("div", { class: "slip cal " + end, role: "dialog", hidden: true });
    dates[end] = b;
    const shut = slip(b, panel, () => calendar(panel, { value: val[end], marks, min: end === "to" ? val.from : days[0], max: end === "from" ? val.to : days[days.length - 1], label: t(end === "from" ? "catFrom" : "catTo"), pick: iso => { shut(false); set(end, dayMs(iso)); b.focus(); } }));
    return el("span", { class: "span-at" }, b, panel);
  };
  function show() {
    const a = at(val.from), b = at(val.to);
    run.style.left = a + "%"; run.style.width = b - a + "%"; ends.from.style.left = a + "%"; ends.to.style.left = b + "%";
    for (const end of ["from", "to"]) { ends[end].setAttribute("aria-valuenow", String((dayMs(val[end]) - first) / DAY)); ends[end].setAttribute("aria-valuetext", dayWord(val[end])); dates[end].textContent = dayWord(val[end]); }
    for (const n of strokes.children) n.classList.toggle("out", n.dataset.d < val.from || n.dataset.d > val.to);
  }
  track.append(strokes, run, ends.from, ends.to);
  const line = el("div", { class: "span-line", role: "group", "aria-label": t("catColWhen") }, dated("from"), track, dated("to"));
  show();
  return line;
}
// One month on a slip: the days that have an evaluation carry a dot, the arrow keys walk the days, Page keys the months.
function calendar(panel, { value, marks, min, max, label, pick }) {
  const draw = (iso, focus) => {
    const month = iso.slice(0, 7), head = dayMs(month + "-01"), lead = (new Date(head).getUTCDay() + 6) % 7, lang = st.lang === "zh" ? "zh-CN" : "en-GB";
    const word = (ms, o) => new Date(ms).toLocaleDateString(lang, { timeZone: "UTC", ...o }), step = n => { const d = new Date(head); d.setUTCMonth(d.getUTCMonth() + n); return dayISO(d.getTime()); };
    const turn = (n, name, path) => el("button", { type: "button", class: "cal-turn", "aria-label": t(name), disabled: n < 0 ? month <= min.slice(0, 7) : month >= max.slice(0, 7), onclick: () => draw(step(n), false) },
      (s => { s.append(svg("path", { d: path })); return s; })(svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true" })));
    clear(panel).setAttribute("aria-label", label);
    const grid = el("div", { class: "cal-days" }, [...Array(7).keys()].map(i => el("span", { class: "cal-wd", "aria-hidden": "true", text: word(Date.UTC(2024, 0, 1 + i), { weekday: "narrow" }) })));
    for (let ms = head, i = 0; dayISO(ms).slice(0, 7) === month; ms += DAY, i++) {
      const d = dayISO(ms), on = d === value;
      grid.append(el("button", { type: "button", class: "cal-day" + (marks.has(d) ? " has" : ""), "data-day": d, disabled: d < min || d > max, "aria-pressed": String(on), tabindex: d === iso ? "0" : "-1", "aria-label": word(ms, { dateStyle: "long" }), style: i ? null : "grid-column-start:" + (lead + 1), onclick: () => pick(d) }, String(ms === head ? 1 : new Date(ms).getUTCDate())));
    }
    grid.addEventListener("keydown", e => {
      const at = e.target.getAttribute("data-day"), by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], far = e.key === "PageUp" ? step(-1) : e.key === "PageDown" ? step(1) : null;
      if (!at || (by == null && !far)) return;
      e.preventDefault();
      const to = far || dayISO(dayMs(at) + by * DAY), kept = to < min ? min : to > max ? max : to;
      if (kept.slice(0, 7) === month) { const n = grid.querySelector(`[data-day="${kept}"]`); n.tabIndex = 0; e.target.tabIndex = -1; n.focus(); } else draw(kept, true);
    });
    panel.append(el("div", { class: "cal-head" }, turn(-1, "calPrev", "M12.5 5l-5 5 5 5"), el("strong", { text: word(head, { year: "numeric", month: "long" }) }), turn(1, "calNext", "M7.5 5l5 5-5 5")), grid);
    if (focus) { const n = grid.querySelector('[tabindex="0"]'); if (n) n.focus({ preventScroll: true }); }
  };
  draw(value, true);
}
// The newest few stand in the drawer over the list, their covers in the cloth of their system (the label says which, too):
// a cover rises to the hand, one click opens the dossier. Shown only while nothing narrows the list.
const CLOTH = { premium: "ink", "tutor-eval": "mauve", "tutor-health": "rose", "p1-audit": "mist" };
function catRecent(entries) {
  const sec = el("section", { class: "sec cat-recent", id: "cat-recent", "aria-labelledby": "cat-recent-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, plateNo("I", t("pk_catRecent")), el("h2", { id: "cat-recent-title", text: t("catRecent") }))));
  sec.append(el("ol", { class: "cat-spines" }, entries.map(e => {
    const cover = dossierCover(e, "button", { type: "button", onclick: ev => openFromCover(e, ev.currentTarget) });
    if (coverFlight && coverFlight.id === e.id) flyCover(cover, coverFlight.r);
    return el("li", null, cover);
  })));
  coverFlight = null;
  return sec;
}
// A dossier's front cover: the cloth of its system and, on the label, what it is, how much it holds and how it stands.
function dossierCover(e, tag, attrs) {
  return el(tag, { class: "cat-spine", style: "--cover:url(" + GLASS.BASE + "cover-" + (CLOTH[e.system] || "pearl") + ".webp)", ...attrs }, el("span", { class: "cs-label" },
    el("span", null, el("span", { class: "cs-kicker", text: [systemWord(e), purposeWord(e)].filter(Boolean).join(" · ") }), " ", el("span", { class: "cs-id", text: e.title })),
    el("span", { class: "cs-foot" }, el("span", { class: "cs-meta", text: [scaleWord(e), e.at ? (yearIn(e.at) ? DOS.localDay(e.at).slice(0, 7).replace("-", ".") : catWhen(e.at).replace(/[,\s]*\d\d:\d\d$/u, "")) : null].filter(Boolean).join(" · ") }), " ",
      el("span", { class: "cs-state" + (e.status.stopped ? " stopped" : ""), text: [stateShort(e), eligWord(e)].filter(Boolean).join(" · ") }))));
}
// The cover in the hand opens on the first chapter (look/motion.js). The dossier is drawn at once; only the board that
// swings away over it takes its time. The board stands where the cover's board is in its picture (cover-*.webp, 900 px).
function openFromCover(e, cover) {
  const r = cover.getBoundingClientRect(), k = r.width / 900, h = 845 * k * 290 / 215 * .89, box = (cover.closest(".cat-spines") || cover).getBoundingClientRect();
  const from = { left: r.left + 27 * k, top: r.top + 94 * k, width: 845 * k, height: h }, label = cover.querySelector(".cs-label").cloneNode(true);
  MOTION.openCover({ draw: () => openDossier(e.id), from, cloth: CLOTH[e.system] || "pearl", label, cut: Math.max(0, Math.min(100, (from.top + h - box.bottom) / h * 100)) });
}
// The same from a line of a list: the narrow spine turns its front to the reader.
function openFromSpine(e, mark) {
  const r = mark && mark.getBoundingClientRect();
  if (r && r.width) MOTION.openCover({ draw: () => openDossier(e.id), from: r, cloth: CLOTH[e.system] || "pearl", label: dossierCover(e, "div").querySelector(".cs-label"), base: 330 }); else openDossier(e.id);
}
// The cover goes back into the drawer when the dossier is put away.
let coverFlight = null;
function flyCover(cover, from) {
  if (calm() || !from || !from.width) return;
  cover.style.visibility = "hidden";
  window.requestAnimationFrame(() => {
    const r = cover.getBoundingClientRect(), c = cover.cloneNode(true), end = () => { c.remove(); cover.style.visibility = ""; };
    if (!r.width) { end(); return; }
    // It stands behind the edge of what lies in front of it (the list, the chapter), so it slides in there, too.
    const box = cover.closest(".cat-spines"), cut = box ? Math.max(0, r.bottom - box.getBoundingClientRect().bottom) : 0;
    c.style.cssText += `;visibility:visible;position:fixed;z-index:50;margin:0;pointer-events:none;transition:none;transform-origin:0 0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    c.setAttribute("aria-hidden", "true"); document.body.append(c);
    c.animate([{ transform: `translate(${from.left - r.left}px,${from.top - r.top}px) scale(${from.width / r.width})`, clipPath: "inset(-60px)" }, { clipPath: "inset(-60px -60px 0 -60px)", offset: .55 }, { transform: "none", clipPath: `inset(-60px -60px ${cut}px -60px)` }], { duration: 640, easing: "cubic-bezier(.3,.75,.2,1)" }).finished.then(end, end);
  });
}
function takeCover(id, r) { coverFlight = r ? { id, r } : null; }
// Every entry on shared columns (as the Run checks lists, B1R-UX-08): words left, figures right in tabular digits, an
// empty cell where a value is missing. One line per entry (B2-UX-01): what belongs to one entry only (the purpose as
// written, who, relations) waits in a second row that its chevron, or a click on the line, opens. Where the data came
// from is the same for every entry of one load, so it is said once over the table; the column gives how each ran.
const CAT_COLS = 8;
// A catalogue line names the minute (the hover gives the second and the year): a list of evaluations is read by day.
const catWhen = iso => whenShort(iso);
function catTable(found, c, narrowed, total) {
  // By time (newest day first; what one day made is one set, one system's lines of it together), or one system at a
  // time (each under a quiet head, so the system column says nothing new and is left out); see DOS.arrange.
  const by = c.by === "system" ? "system" : "time", list = DOS.arrange(found, by);
  const shown = list.slice(0, c.limit), withNotes = shown.filter(catHasNotes);
  const allOpen = withNotes.length > 0 && withNotes.every(e => c.open.has(e.id));
  const again = focus => {
    const old = $("cat-list");
    if (!old) return;
    old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total)); fitTables();
    $("cat-list").querySelector(focus).focus({ preventScroll: true }); secRebuild(); syncHash();
  };
  // Every second row at once, for reading the purposes down the list; each line can still be closed by itself.
  const every = withNotes.length && c.as !== "shelf" ? el("button", { type: "button", class: "btn-quiet cat-every", onclick: () => {
    for (const e of withNotes) if (allOpen) c.open.delete(e.id); else c.open.add(e.id);
    again(".cat-every");
  } }, t(allOpen ? "catNotesHide" : "catNotesShow")) : null;
  const choice = (name, word, key, now, all) => el("span", { class: "cat-by " + name, role: "group", "aria-labelledby": name + "-word" }, el("span", { class: "faint", id: name + "-word", text: t(word) }),
    ...all.map(k => el("button", { type: "button", class: "btn-quiet", ["data-" + key]: k, "aria-pressed": String(now === k), onclick: () => {
      if (now === k) return;
      c[key] = k; c.limit = 100; again(`.${name} [data-${key}="${k}"]`);
    } }, t(word + "_" + k))));
  const order = list.length > 1 ? choice("cat-order", "catBy", "by", by, ["time", "system"]) : null, looks = list.length ? choice("cat-as", "catAs", "as", c.as, ["list", "shelf"]) : null;
  const src = st.source && st.source.kind === "sample" ? t("srcKindSample") : t("srcKindFolder"), same = catSame(list);
  const sec = el("section", { class: "sec cat-all", id: "cat-list", "aria-labelledby": "cat-all-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, plateNo(total > CAT_RECENT ? "II" : "I", t("pk_catAll")), el("h2", { id: "cat-all-title" }, narrowed ? t("catMatches") : t("catAll"),
      narrowed ? el("span", { class: "count", text: " " + fmtInt(list.length) + " / " + fmtInt(total) }) : null)),
    el("div", { class: "cat-head-side" }, looks, order, every)),
    narrowed ? catChosen(c) : null,
    list.length ? el("p", { class: "cat-srcline small muted", text: [t("catSourceAll", { s: src }), same.elig && t(same.elig.all ? "catSameElig" : "catMostElig", { v: same.elig.v }), same.mode && t(same.mode.all ? "catSameMode" : "catMostMode", { v: same.mode.v }), same.bare.length ? t("catUnsaid", { l: listJoin(same.bare.map(k => t("catUnsaid_" + k))) }) : null].filter(Boolean).join(" · ") }) : null);
  if (!list.length) { sec.append(el("p", { class: "empty-note", text: total ? t("catNone") : t("catEmpty") })); return sec; }
  const counts = new Map();
  for (const e of list) counts.set(e.system, (counts.get(e.system) || 0) + 1);
  if (c.as === "shelf") {
    sec.append(catShelf(shown, by));
    if (list.length > c.limit) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.limit += 100; renderCatalogue(); } }, t("showMore", { n: Math.min(100, list.length - c.limit) })));
    return sec;
  }
  const grid = catGrid(shown, c, { same, ...(by === "system" ? { group: true, counts } : { months: true }), whole: () => { if (shown.length === list.length) return false; c.limit = list.length; renderCatalogue(); return true; } });
  sec.append(grid, by === "time" ? catMonths(sec, grid) : "", catBeside(sec, shown));
  if (list.length > c.limit) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.limit += 100; renderCatalogue(); } }, t("showMore", { n: Math.min(100, list.length - c.limit) })));
  fitTable("catalogue", sec.firstChild, grid);
  return sec;
}
// What the list is narrowed to, over the list itself, a word each; a press on one lets go of it.
function catChosen(c) {
  const word = (text, drop) => el("button", { type: "button", class: "cat-took", "aria-label": t("catLetGo", { w: text }), onclick: () => { drop(); c.limit = 100; renderCatalogue(); const n = $("cat-list"); if (n) { n.tabIndex = -1; n.focus({ preventScroll: true }); } } }, text, el("i", { "aria-hidden": "true", text: "×" }));
  const says = { system: v => t("sys_" + v), purpose: v => t("purpKey_" + v), status: v => (v === "unknown" ? t("catStatusUnknown") : v === "stopped" ? t("catStatusStopped") : v === "planned" ? t("stPlanned") : tOr("p1s_" + v, code(v))), model: v => v };
  return el("p", { class: "cat-chosen" }, c.q.trim() ? word("“" + c.q.trim() + "”", () => { c.q = ""; }) : null,
    ...Object.keys(says).filter(k => c[k] !== "all").map(k => word(says[k](c[k]), () => { c[k] = "all"; })),
    c.from || c.to ? word([c.from ? dayWord(c.from) : "", c.to ? dayWord(c.to) : ""].join(" – ").trim(), () => { c.from = ""; c.to = ""; }) : null);
}
// The months in the margin beside the list, each as long as its lines: its name goes along with the reading, until the
// next month's takes its place. Laid out again whenever the list changes its height.
function catMonths(sec, grid) {
  const box = el("div", { class: "cat-months", "aria-hidden": "true" }), firsts = [...grid.querySelectorAll(".mo-first")];
  const lay = () => {
    if (!box.isConnected || !grid.clientHeight) return;
    const top = grid.getBoundingClientRect().top, at = firsts.map(r => Math.round(r.getBoundingClientRect().top - top)), end = grid.clientHeight;
    box.style.top = grid.offsetTop + "px"; box.style.height = end + "px";
    clear(box).append(...firsts.map((r, i) => el("div", { style: `top:${at[i]}px;height:${(at[i + 1] ?? end) - at[i]}px` }, el("span", { class: r.querySelector(".cat-mo.far") ? "far" : null, text: r.querySelector(".cat-mo").textContent }))));
    sec.classList.add("months-go");
  };
  if (window.ResizeObserver) new window.ResizeObserver(lay).observe(grid.firstChild);
  return box;
}
// What nearly every line of a column says is said once over the table: the column goes when it says nothing else, and else
// only the lines that differ write their own word (a screen reader still hears each).
function catSame(list) {
  const most = of => {
    const n = new Map(); let all = 0;
    for (const e of list) { const v = of(e); if (v) { all++; n.set(v, (n.get(v) || 0) + 1); } }
    const [v, k] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
    return list.length > 3 && k >= all * .6 ? { v, all: k === all } : null;
  };
  // A column no line has a word for goes too, and the line over the table says what the files leave out.
  const unsaid = { purp: e => purposeWord(e), mode: e => sourceWord(e).mode || e.system === "premium", stat: e => statusWord(e) || e.system === "premium" };
  return { mode: most(e => sourceWord(e).mode || (e.system === "premium" ? t("catModeUnstated") : null)), elig: most(eligWord), bare: list.length ? Object.keys(unsaid).filter(k => !list.some(unsaid[k])) : [] };
}

// ---------- the shelf ----------
// The same dossiers with their backs to the reader: the cloth is the system's, a thicker one holds more of what its system
// counts. The one the hand is on stands a little forward, and the card under the shelf says what it is; a press opens it.
// The backs are rendered (look/spines.webp, look/render/spines.py): five cloths under each other, six thicknesses in a row.
const SPINES = { cloth: ["ink", "mauve", "rose", "mist", "pearl"], at: [[0, 76], [80, 92], [176, 112], [292, 134], [430, 160], [594, 190]], row: 777, most: [1, 8, 20, 45, 100] };
// What every one of these names begins with, up to a hyphen: it tells none of them from another.
// A name made of what the files say (the tutor and its prompt) is set as words; an id somebody gave stays as it is typed. A
// line of a name ends with its dot, none begins with one.
const titleSpan = e => el("span", { class: e.named ? "named" : "mono", text: e.named ? e.title.replaceAll(" · ", "\u00a0· ") : e.title });
function commonCut(titles) {
  const names = [...titles].sort(), a = names[0] || "", z = names[names.length - 1] || "";
  let cut = 0;
  while (names.length > 1 && cut < a.length && a[cut] === z[cut]) cut++;
  // Of names made of parts ("production · prompt v17") a whole part is left out, never half a word.
  const whole = a.includes(" · ") ? s => s.endsWith("· ") : s => /[-_/]$/u.test(s);
  while (cut > 0 && (a.length === cut || !whole(a.slice(0, cut)))) cut--;
  return cut;
}
// The back of one dossier: as thick as it holds much, in its system's cloth.
function shelfBook(e, cut) {
  const n = SPINES.most.findIndex(m => e.scale.n <= m), [x, w] = SPINES.at[n < 0 ? 5 : n], cloth = Math.max(0, SPINES.cloth.indexOf(CLOTH[e.system] || "pearl"));
  const book = el("button", { type: "button", class: "shelf-book", "data-id": e.id, tabindex: "-1", style: `--x:${x};--y:${cloth * SPINES.row};--w:${w}`,
    "aria-label": [e.title, systemWord(e), scaleWord(e), stateShort(e)].filter(Boolean).join(", "), onclick: ev => openFromSpine(e, ev.currentTarget) }, el("span", { class: "sb-name", "aria-hidden": "true" }, el("span", { class: e.named ? "named" : "mono", text: e.title.slice(cut) })), e.status.stopped ? el("i", { "aria-hidden": "true", text: "✕" }) : null);
  book.wide = w;
  return book;
}
function catShelf(list, by) {
  const card = el("div", { class: "shelf-card" }), row = el("ol", { class: "shelf" });
  // What every name on the shelf begins with is left out on the backs (the card has the whole name).
  const cut = commonCut(list.map(e => e.title));
  let now = null, group = null, wide = 0;
  const show = (e, book) => {
    if (now === book) return;
    if (now) { now.classList.remove("out"); now.tabIndex = -1; }
    now = book; book.classList.add("out"); book.tabIndex = 0;
    clear(card).append(el("div", { class: "shelf-what" }, el("p", { class: "shelf-kicker", text: [systemWord(e), purposeWord(e)].filter(Boolean).join(" · ") }), el("p", { class: "shelf-name", text: e.title }),
      el("p", { class: "shelf-more muted" }, [e.at ? catWhen(e.at) : null, scaleWord(e), stateShort(e)].filter(Boolean).join(" · "))),
    el("dl", { class: "cat-figs" }, catFigures(e).map(([v, k]) => el("div", null, el("dd", { class: "num", text: v }), el("dt", { text: k })))));
  };
  for (const e of list) {
    const book = shelfBook(e, cut);
    for (const type of ["pointerenter", "focus"]) book.addEventListener(type, () => show(e, book));
    // Where a month or a system begins, its name stands on the edge of the board.
    const k = by === "system" ? systemWord(e) : DOS.localDay(e.at).slice(0, 7), first = k !== group;
    group = k; wide += book.wide - 14 + (first && now ? 46 : 0);
    row.append(el("li", { class: first ? "first" : null }, book, first && k ? el("span", { class: "shelf-tag", text: by === "system" ? k : monthWord(k, true) }) : null));
    if (!now) show(e, book);
  }
  row.style.setProperty("--fit", String(wide + 24));      // all on one board where that leaves them tall enough
  row.addEventListener("keydown", ev => {
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity }[ev.key];
    if (!step) return;
    ev.preventDefault();
    const all = [...row.querySelectorAll(".shelf-book")];
    all[Math.max(0, Math.min(all.length - 1, all.indexOf(now) + step))].focus();
  });
  return el("div", { class: "shelf-wrap" }, row, card, el("p", { class: "small muted", text: t("shelfNote") }));
}
// The month a line stands in, as the reader's own day has it; the year only when it is not this one.
// A month's name, with its year where it is long past: in the margin the year stands under the month, which has no room beside it.
const monthWord = (mo, margin) => { try { const at = new Date(mo + "-15T00:00:00Z"), year = yearIn(at), word = o => at.toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { timeZone: "UTC", ...o }); return margin && year ? word({ month: "short" }) + "\n" + word({ year }) : word({ month: "short", year }); } catch { return mo; } };
// Beside a wide list lies the dossier the hand is on: its cover, and three figures from its own files. It changes in its
// place, and nothing else on the page moves.
function catFigures(e) {
  if (e.system === "premium") {
    const b = st.dataset.batches.find(x => x.batchId === e.batchId), spent = b ? M.batchInfo(b).spentUsd : null;
    return [[fmtInt(e.scale.n), e.scale.planned != null && e.scale.planned !== e.scale.n ? t("pkTalksOf", { n: fmtInt(e.scale.planned) }) : t("pkTalks")], [e.who.length ? fmtInt(e.who.length) : "—", t(e.who.length === 1 ? "pkTutor" : "pkTutors")],
      [typeof spent === "number" ? usd(spent) : "—", t("pkSpent")]];
  }
  const row = st.inst.rows[st.inst.order.findIndex(x => DOS.instrumentId(x) === e.id)], x = st.inst.order.find(it => DOS.instrumentId(it) === e.id), h = row && row.headline;
  if (!h) return [];
  // What was found comes before what is missing; of a run nobody scored, "0 passed" would be no figure at all.
  if (e.system === "tutor-eval") return [h.errors < h.of ? [String(h.passed), t("pkPassed", { n: h.of })] : [String(h.of), t("pkCaseRuns")], [h.overallScore == null ? "—" : score2(h.overallScore), t("pkScore")],
    h.found ? [String(h.found), t(h.leaks === h.found ? "pkLeaks" : "pkFound")] : null, h.errors || !h.found ? [String(h.errors || 0), t(h.whys.length === 1 ? "pkWhy_" + h.whys[0].why : h.errors ? "pkNoScore" : "pkErrors")] : null].filter(Boolean);
  if (e.system === "tutor-health") return [[String(x.coverage.assessed ?? "—"), t("pkDims", { n: x.coverage.total ?? "?" })], [h.healthScore == null ? "—" : String(h.healthScore), t("pkHealth")], [x.coverage.caseRuns == null ? "—" : String(x.coverage.caseRuns), t("pkCaseRuns")]];
  return [[String(h.attempted), t("pkPositions", { n: h.of })], [String(x.transcripts.published), t("pkPublished")], [x.ledger.usd == null ? "—" : "$" + x.ledger.usd, t("pkSpent")]];
}
// How a dossier went, at a glance: the head of every conversation as it ended, the sound ones first. Of a TutorEval result,
// a leaf for each case run.
const BLOOM = ["good", "flawed", "fail", "needs_review"];
function catBloom(e) {
  if (e.system === "tutor-eval") return leafBed(st.inst.order.find(it => DOS.instrumentId(it) === e.id), null);
  if (e.system !== "premium") return null;
  const d = st.dataset, kinds = d.runs.filter(r => r.batchId === e.batchId).map(r => kindOf(M.runView(r, st.f.version, d.latestCard, d.supersededBy))).filter(k => BLOOM.includes(k)).sort((a, b) => BLOOM.indexOf(a) - BLOOM.indexOf(b));
  if (!kinds.length) return null;
  const W = Math.round(Math.max(340, Math.min(480, window.innerWidth * .19))), some = kinds.slice(0, 160), size = Math.min(66, Math.floor(Math.sqrt(W * 330 / some.length))), cols = Math.max(1, Math.floor(W / size)), H = Math.ceil(some.length / cols) * size + 10;
  const c = GLASS.keep(el("canvas", { "aria-hidden": "true" }), W, H);
  GLASS.whenReady(() => {
    const L = GLASS.fit(document.createElement("canvas"), W, H), z = size / 44;
    some.forEach((k, i) => GLASS.draw(L.g, { n: 0, levels: [], leaks: new Set(), left: false, kind: k === "needs_review" ? "bud" : k }, { x: (i % cols + .5) * size + (k === "fail" ? -8 : -2) * z, y: Math.floor(i / cols) * size + (k === "fail" ? 26 : 35) * z, step: 1, k: (k === "needs_review" ? 26 : k === "good" ? 17.5 : 21) * z, dpr: L.dpr, seed: GLASS.seedOf(e.id + i) }));
    const { g } = GLASS.fit(c, W, H);
    GLASS.shade(g, L.g.canvas, W, H, 6 * z, 4 * z, .3); g.drawImage(L.g.canvas, 0, 0, W, H);
  });
  return el("figure", { class: "cat-bloom" }, c, el("figcaption", { text: BLOOM.filter(k => kinds.includes(k)).map(k => fmtInt(kinds.filter(x => x === k).length) + " " + t(k)).join(" · ") }));
}
function catBeside(sec, list) {
  const side = el("aside", { class: "cat-side", "aria-hidden": "true" }), box = el("div", { class: "cat-lie" });
  side.append(box);
  let at = null, due = 0;
  const lay = e => {
    if (!e || at === e.id) return;
    const first = at === null; at = e.id;
    const leaf = el("div", { class: "cat-lying" }, dossierCover(e, "div", {}), el("dl", { class: "cat-figs" }, catFigures(e).map(([v, k]) => el("div", null, el("dd", { class: "num", text: v }), el("dt", { text: k })))), catBloom(e));
    leaf.firstChild.addEventListener("click", ev => openFromCover(e, ev.currentTarget));
    const old = [...box.children]; box.append(leaf);
    if (first || calm()) { old.forEach(n => n.remove()); return; }
    leaf.animate([{ transform: "translateY(22px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
    for (const n of old) n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" }).finished.then(() => n.remove(), () => n.remove());
  };
  const on = ev => { const r = ev.target.closest && ev.target.closest(".cat-row"); if (!r) return; window.clearTimeout(due); due = window.setTimeout(() => { if (sec.isConnected) lay(catEntry(r.dataset.id)); }, ev.type === "focusin" ? 0 : 70); };
  sec.addEventListener("pointerover", on); sec.addEventListener("focusin", on);
  lay(list[0]);
  return side;
}
// The entries on the shared columns (the catalogue's list, and the desk's newest few), in the order given. By time, the
// last line of each day's set has a darker rule under it. Grouped (one system at a time, as DOS.arrange gives it), each
// system's lines stand under a quiet head with the system's name (and, in the catalogue, how many it has in the list),
// and the system column is left out.
function catGrid(list, c, opt) {
  const group = !!(opt && opt.group), counts = opt && opt.counts, same = (opt && opt.same) || {};
  const th = (k, cls, tip) => { const n = el("th", { scope: "col", class: cls || null, "data-col": { catColPurpose: "purp", catColMode: "mode", catColStatus: "stat", catColElig: "elig" }[k], text: t(k) }); return tip ? hint(n, t(tip)) : n; };
  const head = el("thead", null, el("tr", null, th("catColEval", "dt-id"), group ? null : th("catColSystem", "cat-sys"), th("catColPurpose"), th("catColMode", null, "dimTip_mode"),
    th("catColStatus", null, "dimTip_status"), th("catColElig", null, "dimTip_elig"), th("catColScale", "num"), th("catColWhen", "num")));
  const body = [];
  let sys = null, month = null;
  for (const [i, e] of list.entries()) {
    if (group && e.system !== sys) {
      sys = e.system;
      body.push(el("tbody", { class: "cat-ghead", "data-system": sys }, el("tr", null, el("th", { colspan: String(CAT_COLS - 1) }, el("span", { text: systemWord(e) }),
        counts ? el("span", { class: "count", text: fmtInt(counts.get(sys) || 0) }) : null))));
    }
    const row = catRow(e, c, group, same);
    // By time, the first line of a month has the month's name beside it, in the margin of the paper.
    const mo = DOS.localDay(e.at).slice(0, 7);
    if (opt && opt.months && mo !== month) { month = mo; if (mo) { row.classList.add("mo-first"); row.querySelector(".dt-id").prepend(el("span", { class: "cat-mo" + (yearIn(mo + "-15") ? " far" : ""), "aria-hidden": "true", text: monthWord(mo, true) }));
      // On a phone there is no margin: the month has a line of its own that stays under the bar while its lines pass.
      body.push(el("tbody", { class: "cat-mo-line", "aria-hidden": "true" }, el("tr", null, el("td", { colspan: String(CAT_COLS), text: monthWord(mo) })))); } }
    if (!group && i < list.length - 1 && DOS.dayOf(e.at) !== DOS.dayOf(list[i + 1].at)) row.classList.add("day-end");
    body.push(row);
  }
  return el("div", { class: "scroll-x cat-wrap" + (group ? " grouped" : "") + (opt && opt.months ? " by-month" : "") + ["mode", "elig"].filter(k => same[k] && (k === "mode" || same[k].all)).concat(same.bare || []).map(k => " no-" + k).join("") }, sortable(el("table", { class: "aligned cat-table" + (group ? " grouped" : "") }, head, ...body), group ? "catalogue-system" : "catalogue", { units: () => body.filter(b => b.classList.contains("cat-row")), whole: opt && opt.whole }));
}
// Every line whole while the paper has room for it. Else the table folds: the system's name goes under the identifier,
// and purposes and eligibility may take two lines. Only if that is still too wide may identifiers, modes, states and
// times wrap too. The same rule for both languages and any font: measured, not guessed. The table is fitted once it is
// in the page (before it is painted) and again whenever the paper's width changes; an element whose width is the
// paper's and which fitting never changes (the section's header) is watched, not the table.
const FIT = new Map();
function fitTable(name, watch, wrap) {
  const fit = () => {
    if (!wrap.isConnected || !wrap.clientWidth) return;
    const over = () => wrap.scrollWidth > wrap.clientWidth + 1;   // Safari counts a twentieth of a pixel as one more
    wrap.classList.remove("fold", "fold-all");
    if (over()) { wrap.classList.add("fold"); if (over()) wrap.classList.add("fold-all"); }
  };
  const was = FIT.get(name);
  if (was && was.ro) was.ro.disconnect();
  const ro = window.ResizeObserver ? new window.ResizeObserver(fit) : null;
  if (ro) ro.observe(watch);
  FIT.set(name, { ro, fit });
}
// The observer's first call comes before the paint but after the task that built the table, so whatever measures the
// page in that same task (the section rail, a test) would read it unfitted: the builders fit their tables at once.
function fitTables() { for (const f of FIT.values()) f.fit(); }
// How it ran, as the batch file or the plan writes it; a system whose files record no mode has none to show.
function modeCell(e, same) {
  const mode = sourceWord(e).mode, quiet = same && same.v === (mode || t("catModeUnstated"));
  if (mode) return el("td", { class: "cat-mode" }, quiet ? el("span", { class: "sr-only", text: mode }) : mode);
  // Where most lines leave the word out because it is the usual one, a system that has none says so with a stroke.
  return e.system === "premium" ? el("td", { class: "cat-mode faint", "data-tip": t("modeNone"), text: t("catModeUnstated") }) : el("td", { class: "cat-mode faint", "data-tip": same ? t("modeNa") : null }, same ? el("span", { "aria-hidden": "true", text: "—" }) : null, el("span", { class: "sr-only", text: t("modeNa") }));
}
// How much it holds: the figures stand under each other, what they count is a tone lighter beside them, and a plan the
// records do not match is said in words.
function scaleCell(e) {
  const unit = scaleWord(e).replace(/^[\d.,\s]+/u, "");
  return el("span", { class: "cat-many" }, el("span", { text: fmtInt(e.scale.n) }), " ", el("span", { class: "cat-unit", text: e.scale.planned == null || e.scale.planned === e.scale.n ? unit : t(e.scale.n < e.scale.planned ? "catOfPlan" : "catOverPlan", { u: unit, n: fmtInt(e.scale.planned), all: t("unitN_" + e.scale.unit, { n: fmtInt(e.scale.planned) }) }) }));
}
function catRow(e, c, grouped, same) {
  const status = statusWord(e), purpose = purposeWord(e);
  // What a system's files do not have stays blank; a screen reader hears that there is none.
  const none = () => el("span", { class: "sr-only", text: t("catNoneHere") });
  // Where the usual way it ran is said over the table, a line that ran another way says so after its purpose.
  const odd = same.mode && sourceWord(e).mode && sourceWord(e).mode !== same.mode.v ? sourceWord(e).mode : null;
  const notes = catNotes(e), open = notes.length > 0 && c.open.has(e.id), bodyId = "cat-notes-" + e.id;
  const tbody = el("tbody", { class: "dt-group cat-row" + (notes.length ? " has-notes" : "") + (open ? " open" : ""), "data-id": e.id });
  // The chevron opens the second row; a line without one keeps the same indent, so every identifier starts on one edge.
  const toggle = notes.length ? el("button", { type: "button", class: "cat-more", "aria-expanded": open ? "true" : "false", "aria-controls": bodyId,
    "aria-label": t("catMoreLabel", { e: e.title }), "data-tip": t("catMoreTip") }, el("span", { class: "bc-chev", "aria-hidden": "true" }))
    : el("span", { class: "cat-more none", "aria-hidden": "true" });
  // A records-only batch has no state to read: said in the state column, where the eye looks for it.
  // A state read from a progress file is said short; where it was read from is the hover (the dossier says it in full).
  const short = e.status.from === "progress" && e.status.value ? stateShort(e) : null;
  const stateCell = status ? el("td", { class: "dt-status " + (e.status.stopped ? "stopped" : "muted"), "data-tip": short ? t("from_progress") : e.system === "p1-audit" ? e.status.value : null,
    text: (e.status.stopped ? "✕ " : "") + (short || status) })
    : e.system === "premium" && !e.has.batchFile ? el("td", { class: "dt-status cat-gap", "data-tip": t("catNoBatchTip"), text: t("catNoBatch") })
      : el("td", { class: "dt-status faint" }, none());
  const head = el("tr", { class: "cat-line" },
    // On a narrow paper the system column gives way and the system's name goes under the identifier instead, so the
    // first line of every cell still reads across.
    el("th", { scope: "row", class: "dt-id", "data-v": e.title },
      el("span", { class: "cat-idline" }, toggle, spineMark(e.system), el("button", { type: "button", class: "cat-open", onclick: ev => openFromSpine(e, ev.currentTarget.previousElementSibling) }, titleSpan(e))),
      grouped ? null : el("span", { class: "cat-sys-k", "aria-hidden": "true", text: systemWord(e) })),
    grouped ? null : el("td", { class: "cat-sys", text: systemWord(e) }),
    el("td", { class: "cat-purp" }, purpose ? el("span", { class: e.purpose.cls === "diagnostic" ? "tag cls-diagnostic" : e.purpose.cls === "calibration" ? "tag cls-calibration" : e.purpose.cls === "unknown" ? "purp-unknown" : null, text: purpose }) : none(), odd ? el("span", { class: "cat-odd", text: (purpose ? " · " : "") + odd }) : null),
    modeCell(e, same.mode), stateCell,
    el("td", { class: "cat-elig elig-" + e.eligibility.value }, same.elig && same.elig.v === eligWord(e) ? el("span", { class: "sr-only", text: eligWord(e) }) : eligWord(e)),
    el("td", { class: "num cat-n" }, scaleCell(e)),
    el("td", { class: "num dt-when", "data-v": e.at || "", "data-tip": e.at ? when(e.at) : null, text: e.at ? catWhen(e.at) : "—" }));
  tbody.append(head);
  if (!notes.length) return tbody;
  const body = el("tr", { class: "dt-notes", id: bodyId, hidden: open ? null : true }, el("td", { colspan: String(CAT_COLS - (grouped ? 1 : 0)) }, el("div", { class: "dt-notelist" }, ...notes)));
  tbody.append(body);
  const flip = () => {
    const on = !c.open.has(e.id);
    if (on) c.open.add(e.id); else c.open.delete(e.id);
    toggle.setAttribute("aria-expanded", String(on)); body.hidden = !on; tbody.classList.toggle("open", on);
    const every = $("cat-list") && $("cat-list").querySelector(".cat-every");
    if (every) every.textContent = t([...document.querySelectorAll("#cat-list .cat-more[aria-expanded]")].every(b => b.getAttribute("aria-expanded") === "true") ? "catNotesHide" : "catNotesShow");
  };
  toggle.addEventListener("click", flip);
  // A click anywhere else on the line opens its second row too, as on the Run checks lists; text can still be selected.
  head.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; flip(); });
  return tbody;
}
// What one entry has beside its columns: the purpose as its batch file writes it, who and which models, and the
// relations its files record, each a way into the related dossier when that one is loaded too.
const catHasNotes = e => !!e.purpose.text || e.who.length > 0 || (e.system === "premium" && !e.has.batchFile) || e.relations.length > 0;
function catNotes(e) {
  const out = [];
  if (e.purpose.text) out.push(el("span", { class: "cat-text", text: "“" + e.purpose.text + "”" }));
  if (e.who.length) out.push(el("span", null, el("span", { class: "faint", text: t("catWho") + " " }), e.who.slice(0, 6).join(", ") + (e.who.length > 6 ? " +" + (e.who.length - 6) : "")));
  if (e.system === "premium" && !e.has.batchFile) out.push(el("span", { class: "warn-v", text: e.has.records ? t("noBatchFile") : e.has.plan ? t("onlyPlan") : t("onlyProgress") }));
  for (const r of e.relations) out.push(relationNote(r));
  return out;
}
function relationNote(r) {
  const targets = r.targets.filter(id => catEntry(id));
  return el("span", { class: "cat-rel" }, el("span", { class: "faint", text: t("rel_" + r.kind) + " " }),
    targets.length ? targets.flatMap((id, i) => [i ? ", " : "", el("button", { type: "button", class: "link-btn", onclick: () => openDossier(id) }, titleSpan(catEntry(id)))])
      : el("span", { class: "mono", text: r.value }),
    !targets.length && r.kind !== "derived" && r.kind !== "source" ? el("span", { class: "faint", text: " · " + t("relNotLoaded") }) : null);
}

// ---------- the address ----------
function catHash(p) {
  const c = st.cat;
  if (!c) return;
  if (c.q) p.q = c.q;
  for (const k of ["system", "purpose", "model", "status"]) if (c[k] !== "all") p[k] = c[k];
  if (c.from) p.from = c.from;
  if (c.to) p.to = c.to;
  if (c.by === "system") p.by = "system";
  if (c.as === "shelf") p.as = "shelf";
}
function catApplyHash(p) {
  const c = st.cat = catFresh(), f = DOS.facets(catalogueNow().entries);
  let complete = true;
  if (p.q) c.q = p.q;
  for (const k of ["system", "purpose", "model", "status"]) if (p[k] != null) { if (f[k].includes(p[k])) c[k] = p[k]; else complete = false; }
  for (const k of ["from", "to"]) if (p[k] && /^\d{4}-\d{2}-\d{2}$/u.test(p[k])) c[k] = p[k];
  if (p.by === "system") c.by = "system";
  if (p.as === "shelf") c.as = "shelf";
  return complete;
}