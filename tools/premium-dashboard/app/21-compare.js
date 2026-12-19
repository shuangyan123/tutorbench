// Observatory, part 21 of 22: Compare (OBS-002 B7-B, Phase A design §11 B-7). Two setups: first what is compared and
// how it differs, then whether the local Core says the difference reads as one change's effect, then both sides'
// results with their denominators, coverage and unmatched cases, and case by case the two conversations side by side.
// index.html loads app/00 to app/22 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// The page never decides whether a comparison is single-variable, multi-variable, unknown or not comparable: that is
// the local Core's (Codex's B7-A contract, not here yet; compare.js holds the verdict's form, B7-INTERFACES.zh-CN.md
// what the page needs). Until the page holds a verdict for exactly this pair and this data, it says why it holds none,
// and every number reads as a description of the two sides, never as an effect. The page asks the helper nothing about
// comparisons until the contract is here. Calibration and probe batches are compared in app/07 (unchanged).
"use strict";
/* global $, M, WB_TOKEN, byCard, cellPick, ciText, clear, code, colon, dropTabs, DROPS, el, focusCell, langShort, mark, openRun, partInText, pct,
  plateHead, promptName, relayout, select, shortHash, st, t, textBox, tOr, verdictMark, whyText */
/* exported renderCompare */

const CX = globalThis.ObservatoryCompare;
// The demonstration in the synthetic sample: the same tutor with two versions of its own prompt, nothing else changed
// in what the records hold. Synthetic, and labelled so wherever it shows.
const CMP_DEMO = { tutor: "Atlas · coach (synthetic)", a: "synthetic-prompt-08", b: "synthetic-prompt-09" };

function partValue(part, value) {
  if (part === "tutorPrompt" && (value === "null" || value == null)) return t("promptFromCard");
  if (part === "tutorPrompt") return promptName(value);
  if (/Inference$/.test(part)) { try { const n = M.inferenceName(JSON.parse(value)); return n == null ? "—" : n === "on" ? t("infOnUnknown") : t("infName", { n }); } catch { return value; } }
  if (/Params$/.test(part)) { try { const o = JSON.parse(value); return o ? Object.entries(o).map(([k, v]) => k + "=" + v).join(", ") : "—"; } catch { return value; } }
  return value === "null" || value == null ? "—" : shortHash(value);
}
const listJoin = xs => xs.join(st.lang === "zh" ? "、" : ", ");
const signed = d => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(Math.round(d * 100));
// A Core factor by the page's word for it, else its id as the Core wrote it.
const factorName = id => tOr("part_" + id, tOr("cmpFactor_" + id, id));
const dayOf = iso => { try { return new Date(iso).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { month: "short", day: "numeric" }); } catch { return String(iso).slice(0, 10); } };
const daySpan = g => dayOf(g.firstAt) + (g.firstAt.slice(0, 10) !== g.lastAt.slice(0, 10) ? "–" + dayOf(g.lastAt) : "");

// The demonstration pair, when the synthetic sample is open and both of its setups are in view.
function cmpDemoPair(list) {
  if (!st.source || st.source.kind !== "sample") return null;
  const one = id => list.find(g => g.setup.tutor === CMP_DEMO.tutor && g.batches.length === 1 && g.batches[0] === id);
  const a = one(CMP_DEMO.a), b = one(CMP_DEMO.b);
  return a && b ? { a, b } : null;
}

// What the page holds from the Core for this pair, or why it holds nothing. A verdict belongs to the pair (A and B in
// that order) and the data it was given for: another pick, a swap or other data drops it, and it never comes back.
function cmpCoreFor(A, B) {
  const c = st.cmpCore;
  if (c && c.dataset === st.dataset && c.a === A.key && c.b === B.key) return c;
  st.cmpCore = null;
  if (st.source && st.source.kind === "sample") return { kind: "none", why: "sample" };
  if (!WB_TOKEN) return { kind: "none", why: "no-helper" };
  const mixed = [["A", A], ["B", B]].filter(([, g]) => !CX.sideArm(g.views).ok).map(([s]) => s);
  if (mixed.length) return { kind: "none", why: "side-mixed", sides: mixed };
  return { kind: "none", why: "no-contract" };
}

const cmpStep = (no, text, note) => el("div", { class: "cmp-step" }, el("h3", null, el("span", { class: "cmp-no", text: no }), text),
  note ? el("p", { class: "small muted", text: note }) : null);

function renderCompare(vs) {
  const box = $("compare");
  box.append(plateHead("", "compare-title", t("compareTitle"), null, t("compareNote")));
  const list = M.setups(vs).filter(g => g.views.some(v => v.state === "scored"));
  if (list.length < 2) { box.append(el("p", { class: "empty-note", text: t("cmpNone") })); return; }
  const keys = list.map(g => g.key);
  const demo = cmpDemoPair(list);
  if (!keys.includes(st.cmpA) || !keys.includes(st.cmpB)) {
    // Default: the sample's demonstration; else the tutor with the most setups, its previous setup against its newest;
    // else the first two.
    if (demo) [st.cmpA, st.cmpB] = [demo.a.key, demo.b.key];
    else {
      const byTutor = M.groupBy(list, g => g.setup.tutor);
      const most = [...byTutor.values()].sort((a, b) => b.length - a.length)[0];
      [st.cmpA, st.cmpB] = most.length > 1 ? [most[most.length - 2].key, most[most.length - 1].key] : [keys[0], keys[1]];
    }
  }
  const option = g => [g.key, t("setupOption", { t: g.setup.tutor, m: g.setup.tutorModel + (g.setup.tutorPrompt ? " · " + promptName(g.setup.tutorPrompt) : ""), s: g.setup.studentModel || "—", n: g.views.filter(v => v.state === "scored").length,
    d: daySpan(g) })];
  const rerender = () => { clear(box); renderCompare(vs); relayout(); };
  const A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);
  const core = cmpCoreFor(A, B), read = CX.reading(core);

  if (demo) {
    const on = A === demo.a && B === demo.b;
    box.append(el("div", { class: "cmp-demo" + (on ? " on" : "") },
      el("p", null, el("strong", { text: t("cmpDemoKicker") }), " ", t("cmpDemoText", { t: CMP_DEMO.tutor, pa: promptName(demo.a.setup.tutorPrompt), pb: promptName(demo.b.setup.tutorPrompt) })),
      on ? el("span", { class: "small muted", text: t("cmpDemoOn") })
        : el("button", { type: "button", class: "btn-quiet", onclick: () => { st.cmpA = demo.a.key; st.cmpB = demo.b.key; st.cmpCell = null; rerender(); } }, t("cmpDemoOpen") + " →")));
  }

  // I. What is compared: the two sides, picked and swapped here, and what the records hold for each.
  box.append(cmpStep("I", t("cmpStepCond")), el("div", { class: "pickers" },
    el("div", { class: "picker a" }, select("cmp-a", t("sideA"), st.cmpA, list.map(option), v => { st.cmpA = v; st.cmpCell = null; rerender(); })),
    el("button", { type: "button", class: "btn-quiet swap", "aria-label": t("swap"), "data-tip": t("swap"), onclick: () => { [st.cmpA, st.cmpB] = [st.cmpB, st.cmpA]; rerender(); } }, "⇄"),
    el("div", { class: "picker b" }, select("cmp-b", t("sideB"), st.cmpB, list.map(option), v => { st.cmpB = v; st.cmpCell = null; rerender(); }))));
  if (A === B) { box.append(el("p", { class: "empty-note", text: t("cmpSame") })); return; }
  box.append(cmpSides(A, B));
  const c = M.compareSetups(A.views, B.views);
  box.append(cmpDiff(A, B, c));

  // II. Whether it reads as one change's effect: the Core's to say, never the page's.
  box.append(cmpStep("II", t("cmpStepCore")), cmpCoreBlock(core));

  // III. Results: both sides on the cells both scored, the denominators, the coverage and what did not match.
  const cov = CX.coverage(A.views, B.views);
  box.append(cmpStep("III", t("cmpStepResult"), t("cmpResultSource")), cmpResults(c, cov, read));

  // IV. Case by case: every cell both sides scored; one opens both sides' conversations side by side.
  box.append(cmpStep("IV", t("cmpStepCases"), t("cmpCasesNote")));
  if (!c.cells) { box.append(el("p", { class: "empty-note", text: t("cmpNoCells") })); return; }
  const chart = el("div", { class: "spread cmp", role: "table", "aria-label": t("cmpCells", { n: c.cells }) });
  chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
    el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
    el("span", { class: "delta", role: "columnheader", text: read === "none" ? "" : "B − A" })));
  const row = (label, sa, sb, strong, cell) => {
    const same = sa.passRate != null && sb.passRate != null && Math.round(sa.passRate * 50) === Math.round(sb.passRate * 50);
    const track = el("div", { class: "track", role: "cell", style: "--stack:" + (same ? 2 : 1) });
    if (sa.passRate != null && sb.passRate != null) track.append(el("i", { class: "range", style: `left:${Math.min(sa.passRate, sb.passRate) * 100}%;width:${Math.abs(sb.passRate - sa.passRate) * 100}%` }));
    [["A", sa, 0], ["B", sb, same ? 1 : 0]].forEach(([k, s, stack]) => {
      if (s.passRate == null) return;
      const tip = k + " · " + label + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s);
      track.append(el("span", { class: "mk " + k.toLowerCase(), style: `left:${s.passRate * 100}%;--k:${stack}`, "data-v": s.passRate, "data-tip": tip, "aria-label": tip, tabindex: "0" }, k));
    });
    const dd = sa.passRate != null && sb.passRate != null && read !== "none" ? sb.passRate - sa.passRate : null;
    return el("div", { class: "srow" + (strong ? " overall" : "") + (cell && st.cmpCell === cell ? " open" : ""), role: "row" },
      cell ? el("span", { class: "card", role: "rowheader" }, cellPick(label, cell, st.cmpCell === cell, () => { st.cmpCell = st.cmpCell === cell ? null : cell; st.cmpRep = null; rerender(); focusCell(box, cell); }))
        : el("span", { class: "card", role: "rowheader", text: label }), track,
      el("span", { class: "delta num", role: "cell", text: dd == null ? "—" : signed(dd) }));
  };
  // Every cell, or only those where B is below A, worst first.
  const rate = (x, side) => x[side].passRate;
  const shown = st.cmpDrop === "all" ? c.byCell : M.regressions(c.byCell, rate, DROPS[st.cmpDrop]).map(x => x.row);
  if (st.cmpCell && !shown.some(x => x.cell === st.cmpCell)) st.cmpCell = null;
  chart.append(row(t("cmpOverall"), c.a, c.b, true));
  for (const x of shown) {
    chart.append(row(cellLabel(x.cell), x.a, x.b, false, x.cell));
    if (st.cmpCell === x.cell) chart.append(cmpLanes(x.cell, A, B, rerender, () => { st.cmpCell = null; rerender(); focusCell(box, x.cell); }));
  }
  if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
  box.append(dropTabs(st.cmpDrop, c.byCell, rate, k => { st.cmpDrop = k; rerender(); }),
    el("div", { class: "spread-box" }, chart), el("p", { class: "plate-foot", text: t("cmpCells", { n: c.cells }) }));
}
const cellLabel = cell => { const [id, lang] = cell.split("/"); return id.replace(/@.*/, "") + " · " + langShort(lang); };
// With the card's version, where cells of several versions can stand in one list.
const cellLabelV = cell => { const [id, lang] = cell.split("/"); return id.replace("@", " ") + " · " + langShort(lang); };

// Each side as the records hold it: the tutor, the batches and tutor ids it draws from, its runs and dates, and
// whether it is one tutor in one batch (the only side the Core is asked about).
function cmpSides(A, B) {
  const card = (g, s) => {
    const arm = CX.sideArm(g.views), all = M.summarize(g.views);
    const ids = [...new Set(g.views.map(v => v.record.tutor && v.record.tutor.id).filter(Boolean))].sort();
    return el("div", { class: "cmp-side " + s.toLowerCase() },
      el("div", { class: "cmp-side-head" }, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), el("strong", { text: g.setup.tutor })),
      el("dl", { class: "kv cmp-kv" },
        el("dt", { text: g.batches.length > 1 ? t("cmpSideBatches", { n: g.batches.length }) : t("cmpSideBatch") }), el("dd", { class: "mono", text: g.batches.join(", ") }),
        el("dt", { text: t("cmpSideTutorId") }), el("dd", { class: "mono", text: ids.join(", ") || "—" }),
        el("dt", { text: t("cmpSideRuns") }), el("dd", { text: t("cmpSideRunsV", { n: all.total, s: all.scored }) }),
        el("dt", { text: t("cmpSideWhen") }), el("dd", { text: daySpan(g) })),
      el("p", { class: "small" + (arm.ok ? " muted" : " cmp-warn"), text: arm.ok ? t("cmpArmOk") : t("cmpArm_" + arm.why, { n: arm.n }) }));
  };
  return el("div", { class: "cmp-sides" }, card(A, "A"), card(B, "B"));
}

// What the records hold for each side, every part, the differing ones first. The page lists; it does not judge.
function cmpDiff(A, B, c) {
  const differs = new Set(c.diff.map(d => d.part));
  const rows = [...M.SETUP_PARTS].sort((x, y) => (differs.has(y) ? 1 : 0) - (differs.has(x) ? 1 : 0)).map(part => {
    const a = partValue(part, String(M.setupOf(A.views[0])[part])), b = partValue(part, String(M.setupOf(B.views[0])[part]));
    const nameOnly = c.diff.some(x => x.part === part && x.nameOnly);
    return el("div", { class: "drow" + (differs.has(part) ? " differs" : "") + (nameOnly ? " name-only" : ""), role: "row" },
      el("span", { class: "dpart", role: "rowheader", text: t("part_" + part) }),
      el("span", { class: "dval mono", role: "cell", text: a }),
      el("span", { class: "dval mono", role: "cell", text: differs.has(part) ? b : t("partSame") }));
  });
  const names = listJoin(c.diff.filter(d => !d.nameOnly && !(d.part === "tutorModel" && differs.has("tutor"))).map(d => t("part_" + d.part)));
  const notes = [];
  if (!c.diff.length) notes.push(t("cmpSame"));
  else if (!c.changes) notes.push(t("cmpSameNamed"));
  else if (c.changes === 1) notes.push(t("cmpOne", { p: names }));
  else notes.push(t("cmpMany", { n: c.changes, p: names }));
  if (c.nameOnly && c.changes) notes.push(t("cmpNameOnly"));
  for (const m of c.mixed) notes.push(t("cmpMixed", { s: m.side.toUpperCase(), p: partInText(m.part) }));
  return el("div", { class: "block" }, el("h4", { class: "cmp-sub", text: t("diffTitle") }), el("p", { class: "small muted", text: t("cmpDiffNote") }),
    el("div", { class: "dtable", role: "table" }, el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A" }), el("span", { role: "columnheader", text: "B" })), rows),
    el("div", { class: "cmp-notes" }, notes.map(n => el("p", { text: n }))));
}

// The Core's verdict, or why there is none, and how the numbers below may be read.
function cmpCoreBlock(core) {
  const v = core.kind === "verdict" ? core.value : null;
  const status = v ? v.status : "none";
  const title = !v ? t("cmpCore_none")
    : v.status === "single_variable" ? t("cmpCore_single_variable", { p: factorName(v.varied[0]) })
      : v.status === "multi_variable" ? t("cmpCore_multi_variable", { n: v.varied.length, p: listJoin(v.varied.map(factorName)) })
        : t("cmpCore_" + v.status);
  const why = !v ? t("cmpNone_" + core.why, { s: listJoin(core.sides || []) }) : tOr("cmpCode_" + v.code, t("cmpCodeRaw", { c: v.code }));
  // Nothing sets a verdict from the Core yet: one held now was put into the page (tests, screenshots) and says so.
  const staged = !!v && core.from !== "core";
  const factors = v && v.factors.length ? el("div", { class: "dtable cmp-factors", role: "table", "aria-label": t("cmpFactorsTitle") },
    el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader", text: t("cmpFactorsTitle") }), el("span", { role: "columnheader", text: "A" }), el("span", { role: "columnheader", text: "B" }),
      el("span", { role: "columnheader" })),
    v.factors.map(f => el("div", { class: "drow" + (f.state === "differs" ? " differs" : ""), role: "row" },
      el("span", { class: "dpart", role: "rowheader", text: factorName(f.id) }),
      el("span", { class: "dval mono", role: "cell", text: f.a ?? "—" }), el("span", { class: "dval mono", role: "cell", text: f.b ?? "—" }),
      el("span", { class: "dstate", role: "cell", text: t("cmpFactorState_" + f.state) })))) : null;
  const read = CX.reading(core);
  return el("div", { class: "block cmp-core-block" },
    el("div", { class: "cmp-core", "data-status": status },
      el("span", { class: "core-mark", "aria-hidden": "true" }),
      el("div", { class: "core-body" },
        el("p", { class: "core-kicker", text: t("cmpCoreKicker") }),
        el("p", { class: "core-title", text: title }),
        el("p", { class: "core-why", text: why }),
        staged ? el("p", { class: "core-staged", text: t("cmpStaged") }) : null)),
    factors,
    v && v.matching ? el("p", { class: "small muted", text: t("cmpMatching", { c: v.matching.common, a: v.matching.onlyA, b: v.matching.onlyB }) }) : null,
    read === "effect" ? el("p", { class: "cmp-read effect", text: t("cmpReadEffect") })
      : el("p", { class: "cmp-read desc", role: "note" }, el("strong", { text: t("cmpReadDesc") }), " ", t("cmpReadDescWhy_" + status)));
}

// Both sides' results on the cells both scored, their difference as the reading allows, the denominators, the
// coverage and the cells one side has that the other did not score.
function cmpResults(c, cov, read) {
  const head = (s, sum) => el("div", { class: "cmp-head " + s.toLowerCase() },
    el("span", { class: "mk-label " + s.toLowerCase(), text: s }),
    el("span", { class: "cmp-rate", text: sum.passRate == null ? "—" : pct(sum.passRate) + "%" }),
    el("span", { class: "small muted", text: sum.passRate == null ? t("cmpNoScored") : t("cmpPassOf", { p: sum.good + sum.flawed, n: sum.scored }) + " · " + ciText(sum) }));
  const d = c.delta;
  const delta = read === "none" ? el("div", { class: "cmp-delta none" }, el("span", { class: "small", text: t("cmpDeltaNone") }))
    : d == null ? el("div", { class: "cmp-delta" }, el("span", { class: "small muted", text: t("cmpNoDelta") }))
      : el("div", { class: "cmp-delta tdelta" + (read === "effect" && c.clear ? (d < 0 ? " down" : " up") : "") },
        el("span", { class: "d", text: signed(d) }),
        el("span", { class: "u" }, t("cmpBvsA"), el("br"), t(read === "effect" ? "cmpDeltaEffect" : "cmpDeltaDesc") + " · " + (c.clear ? t("sigClear") : t("sigNoise"))));
  const n = x => String(x);
  const den = (label, fa, fb, strong) => el("tr", { class: strong ? "strong" : null }, el("th", { scope: "row", text: label }), el("td", { class: "num", text: n(fa) }), el("td", { class: "num", text: n(fb) }));
  const a = cov.baseA, b = cov.baseB;
  const table = el("div", { class: "scroll-x" }, el("table", { class: "mini cmp-den" },
    el("thead", null, el("tr", null, el("th", { text: t("cmpDenTitle") }), el("th", { class: "num", text: "A" }), el("th", { class: "num", text: "B" }))),
    el("tbody", null,
      den(t("cmpDen_total"), a.total, b.total, true),
      den(t("cmpDen_scored"), a.scored, b.scored),
      den("· " + t("good"), a.good, b.good), den("· " + t("flawed"), a.flawed, b.flawed), den("· " + t("fail"), a.fail, b.fail),
      den(t("cmpDen_needsReview"), a.needsReview, b.needsReview),
      den(t("cmpDen_unscorable"), a.error + a.studentInvalid, b.error + b.studentInvalid),
      den(t("cmpDen_superseded"), a.superseded, b.superseded),
      den(t("cmpDen_otherVersion"), a.otherVersion, b.otherVersion),
      den(t("cmpDen_allTotal"), cov.allA.total, cov.allB.total, true),
      den(t("cmpDen_allScored"), cov.allA.scored, cov.allB.scored))));
  const only = (s, items, other) => el("div", { class: "cmp-only " + s.toLowerCase() },
    el("h4", null, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), t("cmpOnlyTitle", { s, n: items.length })),
    items.length ? el("ul", null, items.map(x => el("li", null,
      el("span", { class: "cmp-only-cell", text: cellLabelV(x.cell) }),
      el("span", { class: "small muted", text: t(x.otherRan ? "cmpOnlyOtherRan" : "cmpOnlyOtherNot", { s: other }) }),
      el("span", { class: "cmp-only-runs" }, x.views.slice().sort(byCard).map(v => el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(v.record.runId) },
        mark(v), el("span", { class: "faint", text: "#" + v.record.repeat.index }))))))) : el("p", { class: "small faint", text: t("cmpOnlyNone") }));
  return el("div", { class: "block cmp-results" },
    el("div", { class: "cmp-heads" }, head("A", c.a), delta, head("B", c.b)),
    c.cells ? null : el("p", { class: "small muted", text: t("cmpNoCells") }),
    el("div", { class: "cmp-res-cols" }, table,
      el("div", { class: "cmp-cover" }, el("h4", { class: "cmp-sub", text: t("cmpCoverTitle") }),
        el("p", { class: "small", text: t("cmpCover", { c: cov.common.length, a: cov.onlyA.length, b: cov.onlyB.length }) }),
        el("div", { class: "cmp-onlys" }, only("A", cov.onlyA, "B"), only("B", cov.onlyB, "A")))));
}

// One cell's conversations, A beside B: paired by repeat, each lane with its verdict, reasons, failure evidence and
// judges, then the final attempt's messages lined up row by row. On a narrow screen A comes whole, then B.
function cmpLanes(cell, A, B, rerender, close) {
  const inCell = g => g.views.filter(v => M.cellKey(v) === cell);
  const pairs = CX.repeatPairs(inCell(A), inCell(B));
  if (!pairs.some(p => p.index === st.cmpRep)) st.cmpRep = pairs.length ? pairs[0].index : null;
  const p = pairs.find(x => x.index === st.cmpRep);
  const top = el("div", { class: "lanes-top" },
    el("span", { class: "small muted", text: cellLabel(cell) }),
    pairs.length > 1 ? el("div", { class: "tabs", role: "group", "aria-label": t("cmpRepLabel") }, pairs.map(x => el("button", { type: "button", class: "tab",
      "aria-pressed": x.index === st.cmpRep ? "true" : "false", onclick: () => { st.cmpRep = x.index; rerender(); } }, t("cmpRepTab", { i: x.index })))) : null,
    el("button", { type: "button", class: "btn-quiet", onclick: close }, t("pairClose")));
  const grid = el("div", { class: "lanes" });
  if (p) {
    const side = [["a", p.a], ["b", p.b]];
    for (const [s, v] of side) grid.append(laneHead(s, v, p.index));
    for (const [s, v] of side) grid.append(laneFacts(s, v));
    const lines = v => (v ? M.attemptsOf(v.record).at(-1).lines : []);
    const merged = v => (v && v.scoring && v.scoring.merged) || null;
    // A side whose conversation is shorter says so once, where it ends; the places below stay empty.
    const said = { a: false, b: false };
    for (const r of CX.laneRows(lines(p.a), lines(p.b))) for (const [s, v] of side) {
      grid.append(laneLine(s, r[s], v && !said[s], merged(v), v));
      if (!r[s] && v) said[s] = true;
    }
  }
  return el("div", { class: "pair-row lanes-row", role: "row" }, el("div", { class: "pair", role: "cell" }, top, grid));
}
function laneHead(s, v, index) {
  const S = s.toUpperCase();
  if (!v) return el("div", { class: "lane " + s + " lane-head" }, el("span", { class: "mk-label " + s, text: S }), el("span", { class: "small faint", text: t("cmpLaneNone", { i: index }) }));
  return el("div", { class: "lane " + s + " lane-head" }, el("span", { class: "mk-label " + s, text: S }), mark(v),
    el("span", { class: "faint", text: "#" + v.record.repeat.index }),
    el("button", { type: "button", class: "btn-quiet lane-open", "data-tip": v.record.runId, onclick: () => openRun(v.record.runId) }, t("cmpLaneOpen") + " →"));
}
// Why the run came out as it did: the reasons, the deterministic failure evidence and each judge's verdict.
function laneFacts(s, v) {
  const box = el("div", { class: "lane " + s + " lane-facts" });
  if (!v) return box;
  const why = whyText(v);
  if (why) box.append(el("p", { class: "small" }, el("span", { class: "muted", text: t("cmpLaneWhy") + colon() }), why));
  for (const e of M.failureEvidence(v)) {
    if (e.kind === "leak") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("leakAt", { t: e.turn }) + " · " + (e.afterFixedTest ? t("leakAfter") : t("leakBefore")) }),
      e.quotes.slice(0, 2).map(q => el("p", { class: "small" }, el("span", { class: "muted", text: t("judgeQuote", { j: q.judgeId, h: q.helpLevel }) + " " }), "“" + q.evidence + "”"))));
    if (e.kind === "student_left") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("leftAt", { n: e.studentMessage, s: e.stage }) })));
    if (e.kind === "unsolved_tutor_fault") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("capFault", { t: e.tutorTurns }) }),
      el("p", { class: "small", text: e.votes.map(x => x.judgeId + colon() + (x.tutorFault ? t("yes") : t("no"))).join(" · ") })));
  }
  const s0 = v.scoring;
  if (s0 && (s0.perJudge || []).length) box.append(el("div", { class: "lane-judges" }, el("span", { class: "small muted", text: t("cmpLaneJudges") + (s0.judgeConfig ? " · " + s0.judgeConfig.version : "") }),
    el("ul", null, s0.perJudge.map(j => {
      const o = j.output && j.output.overall;
      return el("li", null, el("span", { class: "mono small", text: j.judgeId }), o ? verdictMark(o.verdict) : el("span", { class: "tag crit", text: code(j.error || "no_scoring") }),
        j.output && j.output.fixedTest ? el("span", { class: "small muted", text: t("fixedTest") + colon() + code(j.output.fixedTest.outcome) }) : null);
    }))));
  return box;
}
// One message of a lane, or an empty place where the other side has one: the tutor's turns with their help level, the
// checks the judges' majority marked failed and a leak.
function laneLine(s, l, sayEnd, m, v) {
  if (!l) return el("div", { class: "lane " + s + " lane-line empty" }, sayEnd ? el("span", { class: "faint small", text: t("cmpLaneNoLine") }) : null);
  if (l.role === "student") return el("div", { class: "lane " + s + " lane-line msg student" }, el("div", { class: "who" }, el("strong", { text: t("student") + " " + t("msgN", { n: l.n }) })), textBox(l.text || ""));
  const scored = v && v.state === "scored";
  const mt = scored && m && Array.isArray(m.turns) ? m.turns.find(row => row && row.turn === l.turn) : null;
  const leak = scored && m && (m.leakTurns || []).includes(l.turn);
  const failed = mt ? M.majorityTurnChecks(mt).filter(x => x.vote === false) : [];
  return el("div", { class: "lane " + s + " lane-line msg" + (leak ? " leak" : "") },
    el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: l.turn }) }), Number.isInteger(mt && mt.helpLevel) ? el("span", { text: t("level", { h: mt.helpLevel }) }) : null,
      leak ? el("span", { class: "tag crit", text: code("leak") }) : null,
      failed.length ? el("span", { class: "checks" }, failed.map(x => el("span", { class: "ck no", text: "✕ " + code(x.check) }))) : null),
    textBox(l.text || ""));
}
