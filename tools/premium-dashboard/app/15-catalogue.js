// Observatory, part 15 of 24: The evaluation catalogue (OBS-002 B-2). Every batch, TutorEval result, Tutor Health report
// and P1 audit the open data holds, as one list to find an evaluation in and open its dossier (app/16-dossier.js).
// One catalogue does not make one measure: each row keeps its own system, unit and evidence standing, no figure is
// added across systems, and rows are related only where a file records the relation (dossier.js).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, GLASS, M, WB, calm, clear, code, el, fmtInt, hint, leadTitle, openDossier, secRebuild, st, syncHash, t,
  tOr, when */
/* exported DOS, catApplyHash, catDims, catEntry, catFresh, catGrid, catHash, catWhen, catalogueNow, coverTaken,
  eligWord, fitTable, fitTables, purposeWord, renderCatalogue, scaleWord, sourceWord, statusWord, systemWord, takeCover */

const DOS = globalThis.ObservatoryDossier;
const CAT_RECENT = 5;
// open: the entries whose second row (purpose as written, tutors, relations) is shown; closed by default (B2-UX-01).
const catFresh = () => ({ q: "", system: "all", purpose: "all", model: "all", status: "all", from: "", to: "", by: "time", limit: 100, open: new Set() });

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
// The search and the filters: only values the open data has, so no filter can be set to something that is not there.
function catFinder(c, f, shown, total) {
  const redraw = () => { c.limit = 100; renderCatalogue(); };
  const sel = (id, label, key, options) => el("label", { for: id }, label, el("select", { id, onchange: e => { c[key] = e.target.value; redraw(); } },
    [["all", t("all")], ...options].map(([v, text]) => { const o = el("option", { value: v, text }); if (v === c[key]) o.selected = true; return o; })));
  const input = el("input", { type: "search", id: "cat-q", value: c.q, autocomplete: "off", spellcheck: "false", placeholder: t("catSearchPh"), "aria-label": t("catSearch") });
  // Typing narrows the list as it goes; the list below is redrawn, the box keeps its focus and caret.
  // The newest few step aside while words narrow the list, and come back when the box is empty again.
  input.addEventListener("input", () => {
    c.q = input.value; c.limit = 100;
    const old = $("cat-list"), rec = $("cat-recent");
    if (old) { old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total)); fitTables(); }
    if (rec && rec.hidden !== catNarrowed(c)) { rec.hidden = catNarrowed(c); secRebuild(); }
    catCount();
    syncHash();
  });
  const date = (id, key, label) => el("input", { type: "date", id, value: c[key], "aria-label": label, onchange: e => { c[key] = e.target.value; redraw(); } });
  const reset = el("button", { type: "button", class: "btn-quiet", onclick: () => { Object.assign(c, catFresh()); renderCatalogue(); $("cat-q").focus(); } }, t("catReset"));
  const sec = el("section", { class: "sec cat-find", "aria-labelledby": "cat-lead" },
    el("header", { class: "mast" }, leadTitle("cat-lead", total === 1 ? "catLeadOne" : "catLead", total), el("p", { class: "mast-note", text: t("catRule") })),
    el("div", { class: "cat-search", role: "search", "aria-label": t("catFindTitle") }, input, el("span", { class: "cat-count muted small", id: "cat-count", role: "status" })),
    el("div", { class: "filters cat-filters" },
      sel("cat-system", t("catSystem"), "system", f.system.map(s => [s, t("sys_" + s)])),
      sel("cat-purpose", t("catPurpose"), "purpose", f.purpose.map(p => [p, t("purpKey_" + p)])),
      sel("cat-model", t("catModel"), "model", f.model.map(m => [m, m])),
      sel("cat-status", t("catStatus"), "status", f.status.map(s => [s, s === "unknown" ? t("catStatusUnknown") : s === "stopped" ? t("catStatusStopped") : s === "planned" ? t("stPlanned") : code(s)])),
      // The two ends of one range stay together when the line wraps.
      el("span", { class: "cat-dates", role: "group", "aria-label": t("catColWhen") }, el("span", { "aria-hidden": "true", text: t("catColWhen") }),
        date("cat-from", "from", t("catFrom")), el("span", { class: "faint", "aria-hidden": "true", text: "–" }), date("cat-to", "to", t("catTo"))), reset));
  setTimeout(catCount, 0);
  return sec;
  function catCount() { const n = $("cat-count"); if (n) n.textContent = t("catCount", { n: fmtInt(DOS.select(catalogueNow().entries, c).length), all: fmtInt(total) }); }
}
// The newest few stand in the drawer over the list, their covers in the cloth of their system (the label says which, too):
// a cover rises to the hand, one click opens the dossier. Shown only while nothing narrows the list.
const CLOTH = { premium: "ink", "tutor-eval": "mauve", "tutor-health": "rose", "p1-audit": "mist" };
function catRecent(entries) {
  const sec = el("section", { class: "sec cat-recent", id: "cat-recent", "aria-labelledby": "cat-recent-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "cat-recent-title", text: t("catRecent") }))));
  sec.append(el("ol", { class: "cat-spines" }, entries.map(e => {
    const cover = dossierCover(e, "button", { type: "button", onclick: ev => { coverFlight = { id: e.id, r: ev.currentTarget.getBoundingClientRect() }; openDossier(e.id); } });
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
    el("span", { class: "cs-foot" }, el("span", { class: "cs-meta", text: [scaleWord(e), e.at ? catWhen(e.at) : null].filter(Boolean).join(" · ") }), " ",
      el("span", { class: "cs-state" + (e.status.stopped ? " stopped" : ""), text: [statusWord(e), eligWord(e)].filter(Boolean).join(" · ") }))));
}
// The cover a hand took out of the drawer goes to the head of the dossier it opens, and back when the dossier is put away.
let coverFlight = null;
function flyCover(cover, from) {
  if (calm() || !from || !from.width) return;
  cover.style.visibility = "hidden";
  window.requestAnimationFrame(() => {
    const r = cover.getBoundingClientRect(), c = cover.cloneNode(true), end = () => { c.remove(); cover.style.visibility = ""; };
    if (!r.width) { end(); return; }
    // It stands behind the edge of what lies in front of it (the list, the chapter), so it slides in there, too.
    const box = cover.closest(".cat-spines, .dos-head"), cut = box ? Math.max(0, r.bottom - box.getBoundingClientRect().bottom) : 0;
    c.style.cssText += `;visibility:visible;position:fixed;z-index:50;margin:0;pointer-events:none;transition:none;transform-origin:0 0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    c.setAttribute("aria-hidden", "true"); document.body.append(c);
    c.animate([{ transform: `translate(${from.left - r.left}px,${from.top - r.top}px) scale(${from.width / r.width})`, clipPath: "inset(-60px)" }, { clipPath: "inset(-60px -60px 0 -60px)", offset: .55 }, { transform: "none", clipPath: `inset(-60px -60px ${cut}px -60px)` }], { duration: 640, easing: "cubic-bezier(.3,.75,.2,1)" }).finished.then(end, end);
  });
}
function takeCover(id, r) { coverFlight = r ? { id, r } : null; }
function coverTaken(id) { const f = coverFlight; coverFlight = null; return f && f.id === id ? f.r : null; }
// Every entry on shared columns (as the Run checks lists, B1R-UX-08): words left, figures right in tabular digits, an
// empty cell where a value is missing. One line per entry (B2-UX-01): what belongs to one entry only (the purpose as
// written, who, relations) waits in a second row that its chevron, or a click on the line, opens. Where the data came
// from is the same for every entry of one load, so it is said once over the table; the column gives how each ran.
const CAT_COLS = 8;
// A catalogue line names the minute (the hover gives the second and the year): a list of evaluations is read by day.
const catWhen = iso => { try { return new Date(iso).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return String(iso); } };
function catTable(found, c, narrowed, total) {
  // By time (newest day first; what one day made is one set, one system's lines of it together), or one system at a
  // time (each under a quiet head, so the system column says nothing new and is left out); see DOS.arrange.
  const by = c.by === "system" ? "system" : "time", list = DOS.arrange(found, by);
  const shown = list.slice(0, c.limit), withNotes = shown.filter(catHasNotes);
  const allOpen = withNotes.length > 0 && withNotes.every(e => c.open.has(e.id));
  // Every second row at once, for reading the purposes down the list; each line can still be closed by itself.
  const every = withNotes.length ? el("button", { type: "button", class: "btn-quiet cat-every", onclick: () => {
    for (const e of withNotes) if (allOpen) c.open.delete(e.id); else c.open.add(e.id);
    const old = $("cat-list");
    if (old) { old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total)); fitTables(); $("cat-list").querySelector(".cat-every").focus(); secRebuild(); }
  } }, t(allOpen ? "catNotesHide" : "catNotesShow")) : null;
  const order = list.length > 1 ? el("span", { class: "cat-by", role: "group", "aria-labelledby": "cat-by-word" }, el("span", { class: "faint", id: "cat-by-word", text: t("catBy") }),
    ...["time", "system"].map(k => el("button", { type: "button", class: "btn-quiet", "data-by": k, "aria-pressed": String(by === k), onclick: () => {
      if (by === k) return;
      c.by = k; c.limit = 100;
      const old = $("cat-list");
      if (old) { old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total)); fitTables(); $("cat-list").querySelector(`.cat-by [data-by="${k}"]`).focus(); secRebuild(); syncHash(); }
    } }, t("catBy_" + k)))) : null;
  const src = st.source && st.source.kind === "sample" ? t("srcKindSample") : t("srcKindFolder");
  const sec = el("section", { class: "sec cat-all", id: "cat-list", "aria-labelledby": "cat-all-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "cat-all-title" }, narrowed ? t("catMatches") : t("catAll"),
      el("span", { class: "count", text: " " + fmtInt(list.length) + (narrowed ? " / " + fmtInt(total) : "") }))),
    el("div", { class: "cat-head-side" }, list.length ? el("span", { class: "cat-srcline small muted", text: t("catSourceAll", { s: src }) }) : null, order, every)));
  if (!list.length) { sec.append(el("p", { class: "empty-note", text: total ? t("catNone") : t("catEmpty") })); return sec; }
  const counts = new Map();
  for (const e of list) counts.set(e.system, (counts.get(e.system) || 0) + 1);
  const grid = catGrid(shown, c, by === "system" ? { group: true, counts } : null);
  sec.append(grid);
  if (list.length > c.limit) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.limit += 100; renderCatalogue(); } }, t("showMore", { n: Math.min(100, list.length - c.limit) })));
  fitTable("catalogue", sec.firstChild, grid);
  return sec;
}
// The entries on the shared columns (the catalogue's list, and the desk's newest few), in the order given. By time, the
// last line of each day's set has a darker rule under it. Grouped (one system at a time, as DOS.arrange gives it), each
// system's lines stand under a quiet head with the system's name (and, in the catalogue, how many it has in the list),
// and the system column is left out.
function catGrid(list, c, opt) {
  const group = !!(opt && opt.group), counts = opt && opt.counts;
  const th = (k, cls, tip) => { const n = el("th", { scope: "col", class: cls || null, text: t(k) }); return tip ? hint(n, t(tip)) : n; };
  const head = el("thead", null, el("tr", null, th("catColEval", "dt-id"), group ? null : th("catColSystem", "cat-sys"), th("catColPurpose"), th("catColMode", null, "dimTip_mode"),
    th("catColStatus", null, "dimTip_status"), th("catColElig", null, "dimTip_elig"), th("catColScale", "num"), th("catColWhen", "num")));
  const body = [];
  let sys = null;
  for (const [i, e] of list.entries()) {
    if (group && e.system !== sys) {
      sys = e.system;
      body.push(el("tbody", { class: "cat-ghead", "data-system": sys }, el("tr", null, el("th", { colspan: String(CAT_COLS - 1) }, el("span", { text: systemWord(e) }),
        counts ? el("span", { class: "count", text: fmtInt(counts.get(sys) || 0) }) : null))));
    }
    const row = catRow(e, c, group);
    if (!group && i < list.length - 1 && DOS.dayOf(e.at) !== DOS.dayOf(list[i + 1].at)) row.classList.add("day-end");
    body.push(row);
  }
  return el("div", { class: "scroll-x cat-wrap" + (group ? " grouped" : "") }, el("table", { class: "aligned cat-table" + (group ? " grouped" : "") }, head, ...body));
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
    const over = () => wrap.scrollWidth > wrap.clientWidth;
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
function modeCell(e) {
  const mode = sourceWord(e).mode;
  if (mode) return el("td", { class: "cat-mode", text: mode });
  return el("td", { class: "cat-mode faint", "data-tip": e.system === "premium" ? t("modeNone") : t("modeNa"), text: e.system === "premium" ? t("catModeUnstated") : "—" });
}
function catRow(e, c, grouped) {
  const status = statusWord(e), purpose = purposeWord(e);
  const faint = () => el("span", { class: "faint", text: "—" });
  // The space stays outside the unbreakable "/ planned", so a narrow column can put it on a second line.
  const planned = e.scale.planned != null && e.scale.planned !== e.scale.n ? [" ", el("span", { class: "dt-of", text: "/ " + fmtInt(e.scale.planned) })] : null;
  const notes = catNotes(e), open = notes.length > 0 && c.open.has(e.id), bodyId = "cat-notes-" + e.id;
  const tbody = el("tbody", { class: "dt-group cat-row" + (notes.length ? " has-notes" : "") + (open ? " open" : ""), "data-id": e.id });
  // The chevron opens the second row; a line without one keeps the same indent, so every identifier starts on one edge.
  const toggle = notes.length ? el("button", { type: "button", class: "cat-more", "aria-expanded": open ? "true" : "false", "aria-controls": bodyId,
    "aria-label": t("catMoreLabel", { e: e.title }), "data-tip": t("catMoreTip") }, el("span", { class: "bc-chev", "aria-hidden": "true" }))
    : el("span", { class: "cat-more none", "aria-hidden": "true" });
  // A records-only batch has no state to read: said in the state column, where the eye looks for it.
  // A state read from a progress file is said short; where it was read from is the hover (the dossier says it in full).
  const short = e.status.from === "progress" && e.status.value ? t("stProgressShort_" + e.status.value) : null;
  const stateCell = status ? el("td", { class: "dt-status " + (e.status.stopped ? "stopped" : "muted"), "data-tip": short ? t("from_progress") : e.system === "p1-audit" ? e.status.value : null,
    text: (e.status.stopped ? "✕ " : "") + (short || status) })
    : e.system === "premium" && !e.has.batchFile ? el("td", { class: "dt-status cat-gap", "data-tip": t("catNoBatchTip"), text: t("catNoBatch") })
      : el("td", { class: "dt-status faint", text: "—" });
  const head = el("tr", { class: "cat-line" },
    // On a narrow paper the system column gives way and the system's name goes under the identifier instead, so the
    // first line of every cell still reads across.
    el("th", { scope: "row", class: "dt-id" },
      el("span", { class: "cat-idline" }, toggle, el("button", { type: "button", class: "cat-open", onclick: () => openDossier(e.id) }, el("span", { class: "mono", text: e.title }))),
      grouped ? null : el("span", { class: "cat-sys-k", "aria-hidden": "true", text: systemWord(e) })),
    grouped ? null : el("td", { class: "cat-sys", text: systemWord(e) }),
    el("td", { class: "cat-purp" }, purpose ? el("span", { class: e.purpose.cls === "diagnostic" ? "tag cls-diagnostic" : e.purpose.cls === "calibration" ? "tag cls-calibration" : e.purpose.cls === "unknown" ? "purp-unknown" : null, text: purpose }) : faint()),
    modeCell(e), stateCell,
    el("td", { class: "cat-elig elig-" + e.eligibility.value, text: eligWord(e) }),
    el("td", { class: "num cat-n" }, el("span", { text: scaleWord(e) }), planned),
    el("td", { class: "num dt-when", "data-tip": e.at ? when(e.at) : null, text: e.at ? catWhen(e.at) : "—" }));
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
    targets.length ? targets.flatMap((id, i) => [i ? ", " : "", el("button", { type: "button", class: "link-btn mono", onclick: () => openDossier(id) }, catEntry(id).title)])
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
}
function catApplyHash(p) {
  const c = st.cat = catFresh(), f = DOS.facets(catalogueNow().entries);
  let complete = true;
  if (p.q) c.q = p.q;
  for (const k of ["system", "purpose", "model", "status"]) if (p[k] != null) { if (f[k].includes(p[k])) c[k] = p[k]; else complete = false; }
  for (const k of ["from", "to"]) if (p[k] && /^\d{4}-\d{2}-\d{2}$/u.test(p[k])) c[k] = p[k];
  if (p.by === "system") c.by = "system";
  return complete;
}