// Observatory, part 15 of 17: The evaluation catalogue (OBS-002 B-2). Every batch, TutorEval result, Tutor Health report
// and P1 audit the open data holds, as one list to find an evaluation in and open its dossier (app/16-dossier.js).
// One catalogue does not make one measure: each row keeps its own system, unit and evidence standing, no figure is
// added across systems, and rows are related only where a file records the relation (dossier.js).
// index.html loads app/00 to app/17 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, M, WB, clear, code, el, fmtInt, hint, openDossier, secRebuild, st, syncHash, t, when */
/* exported DOS, catalogueNow, catEntry, catFresh, catHash, catApplyHash, catDims, eligWord, renderCatalogue, statusWord, systemWord, purposeWord, sourceWord, scaleWord */

const DOS = globalThis.ObservatoryDossier;
const CAT_RECENT = 5;
const catFresh = () => ({ q: "", system: "all", purpose: "all", model: "all", status: "all", from: "", to: "", limit: 100 });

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
    return { batchId: s.batchId, path: s.path, phase: state ? state.phase : null, at: state && state.events.length ? state.events[0].at : null };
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
  const data = e.source.data === "sample" ? t("srcKindSample") : e.source.data ? t("srcKindFolder") : null;
  const mode = e.source.mode ? t("mode_" + e.source.mode) === "mode_" + e.source.mode ? code(e.source.mode) : t("mode_" + e.source.mode) : null;
  return { data, mode };
}
function statusWord(e) {
  const s = e.status;
  if (!s.value) return null;
  if (s.from === "progress") return t("stProgress_" + s.value);
  if (s.value === "planned") return t("stPlanned");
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
    if (old) old.replaceWith(catTable(DOS.select(catalogueNow().entries, c), c, catNarrowed(c), total));
    if (rec && rec.hidden !== catNarrowed(c)) { rec.hidden = catNarrowed(c); secRebuild(); }
    catCount();
    syncHash();
  });
  const date = (id, key, label) => el("input", { type: "date", id, value: c[key], "aria-label": label, onchange: e => { c[key] = e.target.value; redraw(); } });
  const reset = el("button", { type: "button", class: "btn-quiet", onclick: () => { Object.assign(c, catFresh()); renderCatalogue(); $("cat-q").focus(); } }, t("catReset"));
  const sec = el("section", { class: "sec cat-find", "aria-labelledby": "cat-find-title" },
    el("h2", { class: "sr-only", id: "cat-find-title", text: t("catFindTitle") }),
    el("div", { class: "cat-search" }, input, el("span", { class: "cat-count muted small", id: "cat-count", role: "status" })),
    el("div", { class: "filters cat-filters" },
      sel("cat-system", t("catSystem"), "system", f.system.map(s => [s, t("sys_" + s)])),
      sel("cat-purpose", t("catPurpose"), "purpose", f.purpose.map(p => [p, t("purpKey_" + p)])),
      sel("cat-model", t("catModel"), "model", f.model.map(m => [m, m])),
      sel("cat-status", t("catStatus"), "status", f.status.map(s => [s, s === "unknown" ? t("catStatusUnknown") : s === "stopped" ? t("catStatusStopped") : s === "planned" ? t("stPlanned") : code(s)])),
      // The two ends of one range stay together when the line wraps.
      el("span", { class: "cat-dates", role: "group", "aria-label": t("catColWhen") }, el("span", { "aria-hidden": "true", text: t("catColWhen") }),
        date("cat-from", "from", t("catFrom")), el("span", { class: "faint", "aria-hidden": "true", text: "–" }), date("cat-to", "to", t("catTo"))), reset),
    el("p", { class: "cat-rule small faint", text: t("catRule") }));
  setTimeout(catCount, 0);
  return sec;
  function catCount() { const n = $("cat-count"); if (n) n.textContent = t("catCount", { n: fmtInt(DOS.select(catalogueNow().entries, c).length), all: fmtInt(total) }); }
}
// The newest few, as spines on a shelf: one click opens the dossier. Shown only while nothing narrows the list.
function catRecent(entries) {
  const sec = el("section", { class: "sec cat-recent", id: "cat-recent", "aria-labelledby": "cat-recent-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "cat-recent-title", text: t("catRecent") }))));
  sec.append(el("ol", { class: "cat-spines" }, entries.map(e => {
    const st0 = statusWord(e);
    return el("li", null, el("button", { type: "button", class: "cat-spine", onclick: () => openDossier(e.id) },
      el("span", { class: "cs-kicker", text: [systemWord(e), purposeWord(e)].filter(Boolean).join(" · ") }),
      el("span", { class: "cs-id mono", text: e.title }),
      el("span", { class: "cs-meta", text: [scaleWord(e), e.at ? catWhen(e.at) : null].filter(Boolean).join(" · ") }),
      el("span", { class: "cs-state" + (e.status.stopped ? " stopped" : ""), text: [st0, eligWord(e)].filter(Boolean).join(" · ") })));
  })));
  return sec;
}
// Every entry on shared columns (as the Run checks lists, B1R-UX-08): words left, figures right in tabular digits, an
// empty cell where a value is missing; what belongs to one entry only (who, models, the purpose as written, relations)
// takes a second row under it.
const CAT_COLS = 8;
// A catalogue line names the minute (the hover gives the second and the year): a list of evaluations is read by day.
const catWhen = iso => { try { return new Date(iso).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return String(iso); } };
function catTable(list, c, narrowed, total) {
  const sec = el("section", { class: "sec cat-all", id: "cat-list", "aria-labelledby": "cat-all-title" },
    el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "cat-all-title" }, narrowed ? t("catMatches") : t("catAll"),
      el("span", { class: "count", text: " " + fmtInt(list.length) + (narrowed ? " / " + fmtInt(total) : "") })))));
  if (!list.length) { sec.append(el("p", { class: "empty-note", text: total ? t("catNone") : t("catEmpty") })); return sec; }
  const th = (k, cls, tip) => { const n = el("th", { scope: "col", class: cls || null, text: t(k) }); return tip ? hint(n, t(tip)) : n; };
  const head = el("thead", null, el("tr", null, th("catColEval"), th("catColSystem", "cat-sys"), th("catColPurpose"), th("catColSource", null, "dimTip_source"),
    th("catColStatus", null, "dimTip_status"), th("catColElig", null, "dimTip_elig"), th("catColScale", "num"), th("catColWhen", "num")));
  const groups = list.slice(0, c.limit).map(e => catRow(e));
  sec.append(el("div", { class: "scroll-x cat-wrap" }, el("table", { class: "aligned cat-table" }, head, ...groups)));
  if (list.length > c.limit) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.limit += 100; renderCatalogue(); } }, t("showMore", { n: Math.min(100, list.length - c.limit) })));
  return sec;
}
function catRow(e) {
  const src = sourceWord(e), status = statusWord(e), purpose = purposeWord(e);
  const faint = () => el("span", { class: "faint", text: "—" });
  // The space stays outside the unbreakable "/ planned", so a narrow column can put it on a second line.
  const planned = e.scale.planned != null && e.scale.planned !== e.scale.n ? [" ", el("span", { class: "dt-of", text: "/ " + fmtInt(e.scale.planned) })] : null;
  const tbody = el("tbody", { class: "dt-group cat-row", "data-id": e.id });
  tbody.append(el("tr", null,
    // On a narrow paper the system column gives way and the system's name sits over the identifier instead.
    el("th", { scope: "row", class: "dt-id" }, el("span", { class: "cat-sys-k", "aria-hidden": "true", text: systemWord(e) }),
      el("button", { type: "button", class: "cat-open", onclick: () => openDossier(e.id) }, el("span", { class: "mono", text: e.title }))),
    el("td", { class: "cat-sys", text: systemWord(e) }),
    el("td", { class: "cat-purp" }, purpose ? el("span", { class: e.purpose.cls === "diagnostic" ? "tag cls-diagnostic" : e.purpose.cls === "calibration" ? "tag cls-calibration" : e.purpose.cls === "unknown" ? "purp-unknown" : null, text: purpose }) : faint()),
    el("td", { class: "cat-src" }, el("span", { text: src.data || "" }), src.mode ? el("span", { class: "muted", text: (src.data ? " · " : "") + src.mode }) : null),
    el("td", { class: "dt-status " + (!status ? "faint" : e.status.stopped ? "stopped" : "muted"), text: !status ? "—" : (e.status.stopped ? "✕ " : "") + status }),
    el("td", { class: "cat-elig elig-" + e.eligibility.value, text: eligWord(e) }),
    el("td", { class: "num cat-n" }, el("span", { text: scaleWord(e) }), planned),
    el("td", { class: "num dt-when", "data-tip": e.at ? when(e.at) : null, text: e.at ? catWhen(e.at) : "—" })));
  const notes = catNotes(e);
  if (notes.length) tbody.append(el("tr", { class: "dt-notes" }, el("td", { colspan: String(CAT_COLS) }, el("div", { class: "dt-notelist" }, ...notes))));
  return tbody;
}
// What one entry has beside its columns: the purpose as its batch file writes it, who and which models, and the
// relations its files record, each a way into the related dossier when that one is loaded too.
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
}
function catApplyHash(p) {
  const c = st.cat = catFresh(), f = DOS.facets(catalogueNow().entries);
  let complete = true;
  if (p.q) c.q = p.q;
  for (const k of ["system", "purpose", "model", "status"]) if (p[k] != null) { if (f[k].includes(p[k])) c[k] = p[k]; else complete = false; }
  for (const k of ["from", "to"]) if (p[k] && /^\d{4}-\d{2}-\d{2}$/u.test(p[k])) c[k] = p[k];
  return complete;
}