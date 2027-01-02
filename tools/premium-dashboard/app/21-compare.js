// Observatory, part 21 of 24: Compare (OBS-002 B7-B, Phase A design §11 B-7). Two setups: first what is compared and
// what the records hold for each, then the comparison's status by Codex's B7-A contract (confirmed changes, unknown and
// conflicting conditions), then both sides' results with the whole and the common denominators and the cases that did
// not match, and case by case the two sides' conversations and judges side by side.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
//
// The status is M.compareControls(a, b, evidence) alone (model.js, B7-A.zh-CN.md): the page gives it each side's
// complete views (failed, unscored and repeated runs included, superseded runs left to the dataset's supersededBy map),
// reads its answer strictly (compare.js) and shows it. The page never classifies a comparison, never uses the older
// compareSetups' changes or clear for it, never shows a null difference as zero, never pairs runs by position or
// repeat, and never grants research eligibility or a causal reading. Calibration and probe batches are compared in
// app/07 (unchanged).
"use strict";
/* global $, answerCompare, answerLine, backUp, byCard, cardName, catalogueNow, cellButton, cellPick, ciText, clear, code,
  collectInstruments, colon, DROPS, dropTabs, el, focusCell, judgeEl, judgeName, kindLabel, kindOf, langShort, leakQuotes,
  leakSpots, load, loadSample, M, mark, openRun, PAGE_BASE, pct, plateHead, plateNo, promptName, relayout, render, select,
  setView, shortHash, specimen, st, steady, svg, t, textBox, tOr, tutorName, VERDICT_ORDER, verdictMark, whyText, wireField,
  yearIn */
/* exported cmpOpenDemo, cmpPickers, cmpSideList, cmpTabs, cmpTake, renderCompare, foldRest, sideStrip */

const CX = globalThis.ObservatoryCompare;
// The synthetic sample's pair: one tutor with two versions of its teaching prompt. Its records predate the record
// layout the contract checks (the tutor's reasoning mode, among others, is not recorded), so the contract reads it as
// unknown conditions, and the page shows exactly that.
const CMP_SAMPLE_PAIR = { tutor: "Atlas · coach (synthetic)", a: "synthetic-prompt-08", b: "synthetic-prompt-09" };
// The comparison demonstration (sample/compare-demo.js, made by sample/generate-compare-demo.mjs): the same pair with
// every condition stated by the scenario. Synthetic, opened only on request, and labelled so wherever it shows.
const CMP_DEMO_FILE = "sample/compare-demo.js";
const CMP_DEMO_PAIR = { a: "synthetic-demo-coach-1-0", b: "synthetic-demo-coach-1-1" };

function partValue(part, value) {
  if (part === "tutorPrompt" && (value === "null" || value == null)) return t("promptFromCard");
  if (part === "tutorPrompt") return promptName(value);
  if (/Inference$/.test(part)) { try { const n = M.inferenceName(JSON.parse(value)); return n == null ? t("cmpNotRecorded") : n === "on" ? t("infOnUnknown") : t("infName", { n }); } catch { return value; } }
  if (/Params$/.test(part)) { try { const o = JSON.parse(value); return o ? Object.entries(o).map(([k, v]) => k + "=" + v).join(", ") : "—"; } catch { return value; } }
  return value === "null" || value == null ? "—" : shortHash(value);
}
const listJoin = xs => xs.join(st.lang === "zh" ? "、" : ", ");
const signed = d => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(Math.round(d * 100));
// A contract dimension by the page's word for it, else its id as the contract writes it.
const dimName = id => tOr("cmpDim_" + id, tOr("part_" + id, id));
const dayOf = iso => { try { return new Date(iso).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: yearIn(iso), month: "short", day: "numeric" }); } catch { return String(iso).slice(0, 10); } };
const daySpan = g => dayOf(g.firstAt) + (g.firstAt.slice(0, 10) !== g.lastAt.slice(0, 10) ? "–" + dayOf(g.lastAt) : "");
// A run id short enough for a list: "run-" and its first 12 characters after it.
const cmpRunId = id => String(id).replace(/^(run-)?(.{12}).*$/u, "$1$2");
const cmpIsDemo = () => !!st.source && st.source.demo === "compare";
const cellWord = status => tOr("cmpCell_" + status, CX.cellLabel(status, st.lang));
const cellLabel = cell => { const [id, lang] = cell.split("/"); return cardName(id).replace(/@.*/, "") + " ·\u00a0" + langShort(lang); };
// With the card's version, where cells of several versions can stand in one list.
const cellLabelV = cell => { const [id, lang] = cell.split("/"); return cardName(id).replace("@", " ") + " ·\u00a0" + langShort(lang); };
const cmpStep = (no, text, note, kind) => el("div", { class: "cmp-step plate-part" }, plateNo(no, t("pk_" + kind)), el("h3", { text }),
  note ? el("p", { class: "small muted", text: note }) : null);

// Every run of the loaded data as the selected judge configuration counts it. The overview's filters (batch, language,
// tutor, card, latest cards) do not narrow a comparison: each side keeps every run it holds.
function cmpViews() {
  const d = st.dataset;
  return d ? d.runs.map(r => M.runView(r, st.f.version, d.latestCard, d.supersededBy)) : [];
}

// The sides to pick from: every evaluation run (calibration runs are compared in app/07; a run a restart took over is
// counted by its successor), in the contract's own sides (M.controlSides, B7-A R01): one batch each, a run with no
// scoring joined to a setup only where the contract proves its one home, and kept on its own otherwise.
const cmpSideList = () => CX.sides(cmpViews().filter(v => !M.NOT_EVALUATION.includes(v.state)));

// The demonstration: its script is added once, on request, then opened as its own synthetic data on this plate.
let cmpDemoScript = null;
async function cmpOpenDemo() {
  if (st.cmpDemoLoading === true) return;
  if (!globalThis.PREMIUM_COMPARE_DEMO) {
    st.cmpDemoLoading = true;
    render();
    try {
      await (cmpDemoScript || (cmpDemoScript = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = PAGE_BASE ? new URL(CMP_DEMO_FILE, PAGE_BASE).href : CMP_DEMO_FILE;
        s.onload = resolve;
        s.onerror = () => reject(new Error(CMP_DEMO_FILE));
        document.body.append(s);
      })));
    } catch { cmpDemoScript = null; }
  }
  const s = globalThis.PREMIUM_COMPARE_DEMO;
  if (!s) { st.cmpDemoLoading = "failed"; render(); return; }
  st.cmpDemoLoading = false;
  st.files = null; st.intake = null; st.quota = null;
  st.inst = collectInstruments([], []);
  st.view = "compare";
  // The demonstration has no index.jsonl of its own: its records are the whole of it.
  load({ records: s.records, batches: s.batches, reports: [], expectations: [], reviews: [], gates: [], probeSets: [] }, { kind: "sample", demo: "compare" });
}

// What the plate says about the synthetic data it shows, with the way between the sample and the demonstration.
function cmpBanner() {
  if (cmpIsDemo()) return el("div", { class: "cmp-demo on", role: "note" },
    el("p", null, el("strong", { text: t("cmpDemoKicker") }), " ", t("cmpDemoText")),
    el("button", { type: "button", class: "btn-quiet", onclick: () => { st.view = "compare"; loadSample(); } }, t("cmpDemoBack")));
  if (!st.source || st.source.kind !== "sample") return null;
  return el("div", { class: "cmp-demo", role: "note" },
    el("p", null, el("strong", { text: t("cmpSampleKicker") }), " ", t("cmpSampleText")), " ",
    el("button", { type: "button", class: "btn-quiet", disabled: st.cmpDemoLoading === true ? "" : null, onclick: () => cmpOpenDemo() },
      (st.cmpDemoLoading === true ? t("cmpDemoLoading") : t("cmpDemoOpen"))),
    st.cmpDemoLoading === "failed" ? el("span", { class: "small cmp-warn", text: t("cmpDemoFailed") }) : null);
}

// The two comparisons a folder can hold, a tab each; none where there is only one.
function cmpTabs() {
  if (!st.cmpBoth) return null;
  return el("div", { class: "leaf-tabs", role: "group", "aria-label": t("viewCompare") }, ["tutor", "calib"].map(k => el("button", { type: "button", "data-tab": k, "aria-pressed": st.cmpTab === k ? "true" : "false",
    onclick: () => { if (st.cmpTab === k) return; st.cmpTab = k; render(); const b = document.querySelector('#plates > :not([hidden]) .leaf-tabs [data-tab="' + k + '"]'); if (b) b.focus({ preventScroll: true }); } }, t("cmpTab_" + k))));
}
// What stands on the two pages, each named at the head of its own page (its batch and dates are in the choice under the
// name), and the button in the fold that turns them round.
const pageName = (s, x) => el("p", { class: "page-name" }, el("span", { class: "mk-label " + s, text: s.toUpperCase() }), el("strong", { text: x.name }), x.more ? el("span", { class: "page-sub mono", text: x.more }) : null);
// The two change places as pages do: both are lifted at the outer edge, stand up in the fold and come down on the other
// side, each with what it carried. The leaves are pictures of the book before and after; the book itself is drawn at once.
function turnLeaves(sec, draw) {
  const old = sec.querySelector(".cmp-book");
  if (!old || !old.animate || window.innerWidth <= 860 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { draw(); return; }
  const picture = book => {
    const c = book.cloneNode(true), from = book.querySelectorAll("canvas");
    c.classList.remove("turning");
    c.querySelectorAll(".flip").forEach(n => n.remove());
    for (const n of c.querySelectorAll("[id]")) n.removeAttribute("id");
    c.querySelectorAll("select").forEach((n, i) => { n.value = book.querySelectorAll("select")[i].value; });
    c.querySelectorAll("canvas").forEach((n, i) => { n.width = from[i].width; n.height = from[i].height; if (n.width && n.height) n.getContext("2d").drawImage(from[i], 0, 0); });
    return c;
  };
  const was = [picture(old), picture(old)];
  draw();
  const book = sec.querySelector(".cmp-book");
  if (!book) return;
  const now = [picture(book), picture(book)], side = (face, half, page) => el("div", { class: "flip-side " + face + " " + half }, page, el("i", { class: "flip-shade" }));
  // The leaf on the left carries the old A over to the right; the one on the right the old B to the left.
  const leaves = [el("div", { class: "flip-page left" }, side("up", "left", was[0]), side("down", "right", now[0])), el("div", { class: "flip-page right" }, side("up", "right", was[1]), side("down", "left", now[1]))];
  const box = el("div", { class: "flip", "aria-hidden": "true", inert: "" }, leaves), time = { duration: 980, easing: "cubic-bezier(.5, .04, .3, 1)", fill: "both" };
  book.classList.add("turning");
  book.append(box);
  leaves.forEach((n, i) => {
    const to = i ? -180 : 180;
    n.animate([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${to}deg)` }], time);
    // The face going up turns from the light, the one coming down turns into it.
    n.querySelector(".up .flip-shade").animate([{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: 1 }], time);
    n.querySelector(".down .flip-shade").animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0 }], time);
  });
  leaves[0].getAnimations()[0].finished.then(() => { book.classList.remove("turning"); box.remove(); }, () => {});
}
function cmpPickers(id, options, a, b, choose, names) {
  const swap = e => {
    const at = $(id + "-a").closest(".sec");
    turnLeaves(at, () => choose(b, a, true));
    // Pressed by keyboard, the focus stays on the button of the pages just drawn.
    if (!e.detail) { const n = at.querySelector(".swap"); if (n) n.focus({ preventScroll: true }); }
  };
  const mark = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true", focusable: "false" });
  mark.append(svg("path", { d: "M4 7.4h11.2M12.2 4.4l3 3-3 3M16 12.6H4.8M7.8 9.6l-3 3 3 3" }));
  return el("div", { class: "pickers" },
    el("div", { class: "picker a" }, names ? pageName("a", names[0]) : null, select(id + "-a", t("sideA"), a, options, v => choose(v, b, false))),
    el("button", { type: "button", class: "swap", "aria-label": t("swap"), "data-tip": t("swap"), onclick: swap }, mark),
    el("div", { class: "picker b" }, names ? pageName("b", names[1]) : null, select(id + "-b", t("sideB"), b, options, v => choose(a, v, false))));
}

const sideName = g => ({ name: tutorName(g.setup.tutor), sub: g.batches.join(", "), more: [g.setup.tutorPrompt ? promptName(g.setup.tutorPrompt) : null, g.setup.tutorModel].filter(Boolean).join(" · ") });
// One setup alone: its page of the book is written, and the other says what would stand on it.
function cmpLone(g) {
  const own = sideName(g);
  return el("div", { class: "book cmp-book cmp-lone" },
    el("div", { class: "pickers" }, el("div", { class: "picker a" }, pageName("a", own), el("p", { class: "small muted", text: own.sub })),
      el("div", { class: "picker b" }, el("p", { class: "page-name" }, el("span", { class: "mk-label b", text: "B" }), el("strong", { text: t("cmpLoneB") })))),
    el("div", { class: "cmp-heads glass bare", "data-plot": "cmp", "data-fold": "row", "data-widest": "78", "data-least": "20" }, cmpHead("A", M.summarize(g.views), g.views.filter(v => v.state === "scored")),
      el("div", { class: "cmp-head b" }, el("p", { class: "lone-say", text: t("cmpAlone", { t: own.name }) }))));
}

// The pair Compare opens on: the demonstration's, or the sample's; else one tutor before and after its newest change, where
// the two scored cases in common (without a change, its two newest setups); else two tutors with the most such cases, of one
// batch before two batches. A later step gives way to the one before it unless it has more than twice the cases. Asked for
// one tutor, the pair is that tutor's, and of the two versions named, if any (a plate of the Overview leads here).
// A run the contract kept on its own is never the default side.
// The contract hands its groups over in the order of their run ids, which says nothing of when they ran: dates do.
function cmpPairOf(list, tutor, by) {
  const solid = list.filter(g => !["unassigned", "ambiguous"].includes(CX.grouping(g)));
  const one = (id, who) => solid.find(g => g.batches.length === 1 && g.batches[0] === id && (!who || g.setup.tutor === who));
  const set = tutor ? null : cmpIsDemo() ? CMP_DEMO_PAIR : st.source.kind === "sample" ? CMP_SAMPLE_PAIR : null, a = set && one(set.a, set.tutor), b = set && one(set.b, set.tutor);
  if (a && b) return [a, b];
  const byTime = (solid.length > 1 ? solid : [...list]).filter(g => !tutor || g.setup.tutor === tutor).sort((x, y) => (x.lastAt < y.lastAt ? -1 : x.lastAt > y.lastAt ? 1 : 0)), byTutor = [...M.groupBy(byTime, g => g.setup.tutor).values()];
  const cells = new Map(byTime.map(g => [g, new Set(g.views.filter(v => v.state === "scored").map(v => M.cellKey(v)))])), both = (x, y) => [...cells.get(x)].filter(c => cells.get(y).has(c)).length;
  const pairsOf = gs => gs.flatMap((y, i) => gs.slice(0, i).map(x => ({ pair: [x, y], n: both(x, y) }))), inTime = (x, y) => byTime.indexOf(x) - byTime.indexOf(y);
  const most = pairs => pairs.reduce((n, p) => Math.max(n, p.n), 0), last = (pairs, n) => pairs.filter(p => p.n && p.n >= n).at(-1);
  if (by) {
    const [xs, ys] = by.map(w => byTime.filter(g => g.setup.tutorModel === w.model && (w.prompt === undefined || g.setup.tutorPrompt === w.prompt))), pairs = ys.flatMap(y => xs.map(x => ({ pair: [x, y], n: both(x, y) }))), hit = last(pairs, most(pairs) / 2);
    if (hit) return hit.pair;
  }
  // The tutor itself is another one now, and everything around it stayed as it was.
  const parts = ({ pair: [x, y] }) => M.SETUP_PARTS.filter(k => x.setup[k] !== y.setup[k]), changed = p => { const list = parts(p); return list.length > 0 && list.every(k => k !== "tutor" && k.startsWith("tutor")); };
  const own = byTutor.flatMap(gs => pairsOf(gs.slice(-12))).sort((p, q) => inTime(p.pair[1], q.pair[1]) || inTime(p.pair[0], q.pair[0])), half = most(own) / 2;
  const mine = last(own.filter(changed), half) || (tutor && last(own.filter(p => parts(p).length), half)) || last(own, half);
  if (tutor) return mine ? mine.pair : byTime.length > 1 ? byTime.slice(-2) : cmpPairOf(list);
  const pairs = pairsOf(byTutor.map(gs => gs.reduce((x, g) => (cells.get(g).size >= cells.get(x).size ? g : x))).sort(inTime).slice(-40)), near = pairs.filter(p => p.pair[0].batches.some(id => p.pair[1].batches.includes(id)));
  let best = mine, had = most(own);
  for (const more of [near, pairs]) if (most(more) > had * 2) { best = last(more, most(more)); had = most(more); }
  return best ? best.pair : list.slice(0, 2);
}
function cmpTake(tutor, by) {
  const list = cmpSideList();
  st.cmpTab = "tutor";
  if (list.length > 1) { [st.cmpA, st.cmpB] = cmpPairOf(list, tutor, by).map(g => g.key); st.cmpCell = st.cmpRun = null; }
  setView("compare");
}

function renderCompare() {
  const box = $("compare");
  box.append(plateHead("", "compare-title", t("compareTitle"), cmpTabs(), t("compareNote")));
  const banner = cmpBanner();
  if (banner) box.append(banner);
  const all = cmpViews();
  // Calibration runs are compared in app/07; a run a restart took over is counted by its successor.
  const pool = all.filter(v => !M.NOT_EVALUATION.includes(v.state)), replaced = all.filter(v => v.state === "superseded");
  const list = CX.sides(pool);
  if (list.length < 2) { box.append(list.length ? cmpLone(list[0]) : el("p", { class: "empty-note", text: t("cmpNone") })); return; }
  const keys = list.map(g => g.key);
  if (!keys.includes(st.cmpA) || !keys.includes(st.cmpB)) {
    [st.cmpA, st.cmpB] = cmpPairOf(list).map(g => g.key);
  }
  // A choice says its batch and dates under its tutor's name, the rest stands on the page. Only choices that would read
  // alike say more: the condition they differ in, or how many conversations each holds. A run the contract kept apart also names its run and why
  // it stands alone.
  const says = new Map(list.map(g => [g, g.batches.join(", ") + " · " + daySpan(g)])), first = ["tutorPrompt", "tutorModel", "studentModel", "judgeConfig"];
  const mores = [...first, ...M.SETUP_PARTS.filter(p => p !== "tutor" && !first.includes(p))].map(part => g => partValue(part, String(g.setup[part])));
  // A judge that stood in for another makes two setups of one judge configuration: the judges only some of them had, by name.
  const seats = g => { const v = g.views.find(x => x.scoring && x.scoring.judgeConfig && Array.isArray(x.scoring.judgeConfig.judges)); return v ? v.scoring.judgeConfig.judges.map(j => String((j && (j.requestedModel || j.id)) || "—")) : []; };
  const sat = (g, same) => { const own = seats(g).filter(j => !same.every(x => seats(x).includes(j))); return own.length ? t("optionJudges", { j: listJoin(own) }) : t("optionJudgesNone"); };
  for (const more of [...mores, sat, g => t(g.views.length === 1 ? "optionRunsOne" : "optionRuns", { n: g.views.length })]) {
    for (const same of M.groupBy(list.filter(g => !["unassigned", "ambiguous"].includes(CX.grouping(g))), g => g.setup.tutor + "\n" + says.get(g)).values()) {
      const words = same.map(g => more(g, same));
      if (new Set(words).size > 1) same.forEach((g, i) => says.set(g, says.get(g) + " · " + words[i]));
    }
  }
  const option = g => {
    const how = CX.grouping(g);
    return [g.key, says.get(g) + (how === "unassigned" || how === "ambiguous" ? t("cmpOptionRun", { r: cmpRunId(g.views[0].record.runId), g: t("cmpGroup_" + how) }) : ""), tutorName(g.setup.tutor)];
  };
  // In the list the tutors stand by name, so one is found among many; under each, its newest batch first.
  const inOrder = [...list].sort((x, y) => tutorName(x.setup.tutor).localeCompare(tutorName(y.setup.tutor), st.lang === "zh" ? "zh-CN" : "en") || (x.lastAt < y.lastAt ? 1 : x.lastAt > y.lastAt ? -1 : 0) || says.get(x).localeCompare(says.get(y)));
  const rerender = find => steady(() => { clear(box); renderCompare(); relayout(); }, find);
  const A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);

  // The open book: the two sides, picked and swapped here; then the comparison's status, on a slip across the fold; and
  // only under it what came out. What the conditions are in full follows below.
  const names = [A, B].map(sideName);
  const book = el("div", { class: "book cmp-book" }, cmpPickers("cmp", inOrder.map(option), st.cmpA, st.cmpB, (a, b, swapped) => { if (!swapped) st.cmpCell = null; else st.cmpRun = null; st.cmpA = a; st.cmpB = b; rerender(); }, names));
  box.append(book);
  if (A !== B) box.append(sideStrip(book, ...names));
  if (A === B) { box.append(el("p", { class: "empty-note", text: t("cmpSame") })); return; }
  // The contract, given each side's complete views and the evidence eligibility the dossiers state.
  const res = M.compareControls(A.views, B.views, CX.evidenceOf(catalogueNow().entries));
  const chk = CX.checkResult(res), read = CX.reading(res, chk);
  book.append(cmpSlip(res, chk));
  if (chk.ok) $("compare-title").closest(".title").append(answerLine(answerCompare(res, read)));
  if (chk.ok) { book.append(cmpRates(res, read, A, B)); box.append(el("p", { class: "small muted cmp-heads-note" }, t(res.matched.cells === 1 ? "cmpCommonNoteOne" : "cmpCommonNote", { n: res.matched.cells }), " ",
    // What each case came to stands last, after the conditions; who wants it first goes there from here.
    el("button", { type: "button", class: "btn-quiet", onclick: () => { const n = [...box.querySelectorAll(".cmp-step")].at(-1); n.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } }, t("cmpToCases")))); }

  // I. What is compared: what the records hold for each side.
  box.append(cmpStep("I", t("cmpStepCond"), t("cmpScope", { v: st.f.version || "—" }), "cond"), cmpSides(A, B, chk.ok ? res : null, replaced), cmpSettings(A, B, chk.ok ? res : null));

  // II. The comparison's status, as the contract gives it: confirmed changes, unknown and conflicting conditions.
  box.append(Object.assign(cmpStep("II", t("cmpStepStatus"), null, "status"), { id: "cmp-status" }), cmpStatus(res, chk, read, A, B));
  // Nothing more is shown from an answer the page could not read.
  if (!chk.ok) return;

  // III. What the rates count: the common scored cases and every run, the denominators apart, and the cases that did not match.
  box.append(cmpStep("III", t("cmpStepResult"), t("cmpResultSource"), "result"), cmpResults(res, A, B));

  for (const head of box.querySelectorAll(".cmp-step")) { const rest = []; for (let n = head.nextElementSibling; n && !n.classList.contains("cmp-step"); n = n.nextElementSibling) rest.push(n); backUp("cmp " + head.querySelector(".plate-no").dataset.no, head, rest); }

  // IV. Case by case: every case either side ran; one opens both sides' conversations side by side.
  box.append(cmpStep("IV", t("cmpStepCases"), t("cmpCasesNote"), "cases"));
  cmpCases(box, res, A, B, rerender);
}

// ---------- the rows with nothing to say ----------
// A row where the two sides do not differ, or that counts nothing, is a word in one sentence under the table; the button
// after it sets all of them out. Paper shows every row. rest: [[row, its name]].
const REST = new Set();
function foldRest(key, table, rest, say, vars) {
  if (rest.length < 2) return null;
  for (const [row] of rest) row.setAttribute("data-rest", "");
  const words = el("span"), b = el("button", { type: "button", class: "btn-quiet rest-more", onclick: () => { if (REST.has(key)) REST.delete(key); else REST.add(key); draw(); relayout(); } });
  const draw = () => { const on = REST.has(key); table.classList.toggle("all-rows", on); words.textContent = on ? "" : t(say, vars || { n: rest.length, p: listJoin(rest.map(x => x[1])) }) + " "; b.textContent = t(on ? "restLess" : "restMore"); b.setAttribute("aria-expanded", on ? "true" : "false"); };
  draw();
  return el("p", { class: "rest-line" }, words, b);
}
// Which side is which stays in sight once the book has gone by: a strip under the bar, its halves over the book's pages.
function sideStrip(book, a, b) {
  const half = (s, x) => el("span", { class: "strip-side " + s }, el("span", { class: "mk-label " + s, text: s.toUpperCase() }), el("span", { class: "strip-name" }, el("bdi", { text: x.name })), x.sub ? el("span", { class: "strip-sub" }, el("bdi", { text: x.sub })) : null);
  const strip = el("div", { class: "side-strip" + (a.name === b.name && a.sub ? " same" : ""), "aria-hidden": "true" }, el("div", { class: "strip-in" }, half("a", a), half("b", b)));
  // It comes in when it has reached the bar: one gap below the book's lower edge.
  const root = window.getComputedStyle(document.documentElement), up = Math.round(parseFloat(root.getPropertyValue("--bar-h")) - Math.max(22, Math.min(40, window.innerWidth * .019)));
  if ("IntersectionObserver" in window) new window.IntersectionObserver(seen => { const x = seen.at(-1); strip.classList.toggle("on", !x.isIntersecting && x.boundingClientRect.bottom <= up + 1); }, { rootMargin: `-${up}px 0px 0px 0px` }).observe(book);
  return strip;
}

// Each side as the records hold it: the tutor, its batches and tutor ids, its runs and dates, the evidence eligibility
// its dossiers state, and what the side holds beyond its setup's scored runs or leaves to the restart that replaced it.
// What reads alike on both sides is said once, under the two.
function cmpSides(A, B, res, replaced) {
  const lone = g => ["unassigned", "ambiguous"].includes(CX.grouping(g));
  // [what it is, its words for the side, the class of its value, and what a script may read there]
  const says = (g, sum) => {
    const ids = [...new Set(g.views.map(v => v.record.tutor && v.record.tutor.id).filter(Boolean))].sort(), how = CX.grouping(g), tu = g.views[0].record.tutor || {}, ex = CX.execution(g.views);
    return [
      [g.batches.length > 1 ? t("cmpSideBatches", { n: g.batches.length }) : t("cmpSideBatch"), g.batches.join(", "), "mono"],
      lone(g) ? [t("cmpSideRunId"), g.views[0].record.runId, "mono"] : null,
      // The usual case, one setup's own scored runs, needs no word.
      how === "setup" ? null : [t("cmpGroup"), t("cmpGroup_" + how), "cmp-group"],
      [t("cmpSideRuns"), t("cmpSideRunsV", { n: sum.total, s: sum.scored })],
      [t("cmpSideWhen"), daySpan(g)],
      [t("cmpSideTutorId"), ids.join(", ") || "—", "mono"],
      [t("cmpSideProvider"), (tu.provider || "—") + " / " + g.setup.tutorModel, "mono"],
      [t("cmpExec"), listJoin(ex.actual.map(x => t("cmpExec_" + x))), "cmp-exec", { "data-exec": ex.actual.join(" ") }],
      [t("cmpSideElig"), sum.evidence ? listJoin(sum.evidence.map(x => t("elig_" + x))) : "—"]].filter(Boolean);
  };
  const a = says(A, res ? res.a : M.summarize(A.views)), b = says(B, res ? res.b : M.summarize(B.views)), same = (x, y) => x[0] === y[0] && x[1] === y[1];
  const both = a.filter(x => b.some(y => same(x, y))), pair = x => [el("dt", { text: x[0] }), el("dd", { class: x[2] || null, ...x[3], text: x[1] })];
  const card = (g, s, own) => {
    const n = CX.replacedOn(g.views, replaced), how = CX.grouping(g), notes = [];
    if (how === "assigned") notes.push(t(g.attached === 1 ? "cmpGroupWhy_assignedOne" : "cmpGroupWhy_assigned", { n: g.attached }));
    if (lone(g)) notes.push(t("cmpGroupWhy_" + how, { n: g.ambiguous }));
    if (n) notes.push(t(n === 1 ? "cmpSideReplacedOne" : "cmpSideReplaced", { n }));
    return el("div", { class: "cmp-side " + s.toLowerCase(), "data-group": how },
      el("div", { class: "cmp-side-head" }, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), el("strong", { text: tutorName(g.setup.tutor) })),
      own.length ? el("dl", { class: "kv cmp-kv" }, own.flatMap(pair)) : null,
      notes.map(x => el("p", { class: "small muted", text: x })));
  };
  return el("div", { class: "cmp-sides" }, card(A, "A", a.filter(x => !both.includes(x))), card(B, "B", b.filter(y => !both.some(x => same(x, y)))),
    both.length ? el("div", { class: "cmp-both" }, el("p", { class: "cmp-both-h", text: t("cmpBoth") }), el("dl", null, both.map(x => el("div", null, pair(x))))) : null);
}

// What the records hold for each side, part by part. The mark beside a part is the contract's (a confirmed change,
// unknown, a conflict), never the page's own comparison of the values; a tutor's name is no condition.
function cmpSettings(A, B, res) {
  const classOf = parts => {
    if (parts[0] === "tutor") return ["label", t("cmpMark_label")];
    if (!res) return [null, ""];
    const kind = ["conflicts", "unknown", "changes"].find(k => parts.some(p => res[k].includes(p)));
    return kind ? [{ conflicts: "conflict", unknown: "unknown", changes: "change" }[kind], t("cmpMark_" + { conflicts: "conflict", unknown: "unknown", changes: "change" }[kind])] : [null, ""];
  };
  // A reasoning mode in records that say where they came from (B7-A R03) is shown as what ran and, apart, what was
  // requested; in older records, as recorded.
  const ex = { a: CX.execution(A.views), b: CX.execution(B.views) };
  const value = (part, g, x) => {
    const role = part === "tutorInference" ? "tutor" : part === "studentInference" ? "student" : null;
    if (!role || x.actual.includes("unrecorded")) return partValue(part, String(g.setup[part]));
    const req = x[role + "Requested"].map(r => (r == null ? t("cmpReqNone") : r));
    return t("cmpInfReplay", { a: listJoin(x.actual.map(k => t("cmpActual_" + k))), r: listJoin(req) });
  };
  const row = (part, a, b, marks = [part]) => {
    const [cls, word] = classOf(marks);
    return el("div", { class: "drow" + (cls ? " is-" + cls : ""), role: "row", "data-part": part },
      el("span", { class: "dpart", role: "rowheader", text: dimName(part) }),
      el("span", { class: "dval mono", role: "cell", text: a }),
      el("span", { class: "dval mono", role: "cell", text: b }),
      // Two conditions that read alike and yet differ (the prompt written into a card, as it was sent) say so.
      el("span", { class: "dstate", role: "cell" }, word, cls === "change" && a === b ? el("span", { class: "dwhy", text: t("cmpMarkAlike") }) : null));
  };
  const rows = M.SETUP_PARTS.map(part => row(part, value(part, A, ex.a), value(part, B, ex.b)));
  // Where the runs came from. Its mark is the contract's: "execution" (records that say where they came from mixed with
  // older ones) or "replayTrack" (the recorded tracks of a case unknown or different).
  rows.push(row("execution", listJoin(ex.a.actual.map(k => t("cmpExec_" + k))), listJoin(ex.b.actual.map(k => t("cmpExec_" + k))), ["execution", "replayTrack"]));
  // Rows the contract left unmarked say the same on both sides; without its answer every row stands.
  const table = el("div", { class: "dtable cmp-settings", role: "table" },
      el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A" }), el("span", { role: "columnheader", text: "B" }),
        el("span", { role: "columnheader", text: t("cmpMarkHead") })), rows);
  const rest = res ? rows.filter(r => !/ is-(change|unknown|conflict)/u.test(r.className) && r.children[1].textContent === r.children[2].textContent).map(r => [r, r.firstChild.textContent]) : [];
  return el("div", { class: "block" }, el("h4", { class: "cmp-sub", text: t("diffTitle") }), el("p", { class: "small muted", text: t("cmpDiffNote") }), table, foldRest("settings", table, rest, "restSame"));
}

// What the status means for the reader, in one sentence: how many conditions, and what can be said from here on. The
// conditions themselves are named once, under the status in full.
const countWord = (key, n, vars) => t(n === 1 ? key + "One" : key, { n, ...vars });
const cmpWhy = res => { const s = res.status; return s === "single" ? t("cmpWhy_single", { p: dimName(res.changes[0]) })
  : s === "multiple" ? t("slipMultiple", { n: res.changes.length }) : s === "unknown" ? countWord("slipUnknown", res.unknown.length) : s === "incomparable" ? countWord("slipConflict", res.conflicts.length) : t("cmpWhy_zero"); };
// The same status in a line, over the results it governs, with the way to the conditions in full.
// A pair that cannot be compared gives no difference, and says so here, where the reason stands.
const cmpNullWhy = res => (res.matched.delta != null ? null : ["incomparable", "unknown"].includes(res.status) ? res.status : !res.matched.cells ? "cells" : "rates");
const cmpBarred = res => ["incomparable", "unknown"].includes(cmpNullWhy(res));
function cmpSlip(res, chk) {
  const down = () => { const n = $("compare").querySelector(".cmp-core"), shut = $("compare").querySelector("#cmp-status.backs-off > .backs-b"); if (shut) shut.click(); n.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return el("div", { class: "cmp-slip", "data-status": chk.ok ? res.status : "invalid", role: "note" }, el("span", { class: "core-mark", "aria-hidden": "true" }),
    el("div", null, el("p", { class: "slip-head" }, el("strong", { text: chk.ok ? CX.statusLabel(res.status, st.lang) : t("cmpInvalid") })),
      el("p", { class: "slip-why" }, chk.ok ? cmpWhy(res) : t("cmpInvalidWhy", { r: chk.rule }),
        chk.ok && cmpBarred(res) ? [st.lang === "zh" ? "" : " ", el("span", { class: "cmp-delta none", "data-null": cmpNullWhy(res), text: t("cmpDeltaNull_" + cmpNullWhy(res)) })] : null)),
    el("button", { type: "button", class: "btn-quiet", onclick: down }, t(chk.ok && ["unknown", "incomparable", "multiple"].includes(res.status) ? "slipWhich" : "cmpSlipMore")));
}

// The contract's status with its three lists, each a sentence that names its conditions (an empty list says nothing); beside
// it, a mark in the margin and a sentence each: how the numbers may be read, what a condition or a replay means, and the
// evidence eligibility.
function cmpStatus(res, chk, read, A, B) {
  if (!chk.ok) return el("div", { class: "block cmp-core-block" },
    el("div", { class: "cmp-core", "data-status": "invalid" }, el("span", { class: "core-mark", "aria-hidden": "true" }),
      el("div", { class: "core-body" }, el("p", { class: "core-kicker", text: t("cmpCoreKicker") }), el("p", { class: "core-title", text: t("cmpInvalid") }),
        el("p", { class: "core-why", text: t("cmpInvalidWhy", { r: chk.rule }) }))),
    el("p", { class: "cmp-read desc", role: "note" }, el("strong", { text: t("cmpReadDesc") }), " ", t("cmpReadDescWhy_invalid")));
  const s = res.status;
  const dims = { change: res.changes, unknown: res.unknown, conflict: res.conflicts };
  const line = k => (dims[k].length ? el("p", { class: "dim-line " + k }, countWord("dims_" + k, dims[k].length), dims[k].flatMap((id, i) => [i ? listJoin(["", ""]) : null, el("span", { class: "dim " + k, "data-dim": id, text: dimName(id) })]), t("sentenceEnd")) : null);
  const order = s === "incomparable" ? ["conflict", "unknown", "change"] : s === "unknown" ? ["unknown", "change", "conflict"] : ["change", "unknown", "conflict"];
  const elig = x => listJoin(x.evidence.map(e => t("elig_" + e)));
  return el("div", { class: "block cmp-core-block" },
    el("div", { class: "cmp-core", "data-status": s },
      el("span", { class: "core-mark", "aria-hidden": "true" }),
      el("div", { class: "core-body" },
        el("p", { class: "core-kicker", text: t("cmpCoreKicker") }),
        el("p", { class: "core-title", text: CX.statusLabel(s, st.lang) }),
        el("div", { class: "core-why cmp-dims" }, s === "zero" ? el("p", { text: t("cmpWhy_zero") }) : null, order.map(line), s === "single" ? el("p", { text: t("dims_restSame") }) : null))),
    el("div", { class: "core-notes" }, read === "single" ? el("p", { class: "cmp-read single", role: "note" }, t("cmpReadSingle", { p: dimName(res.changes[0]) }))
      : el("p", { class: "cmp-read desc", role: "note" }, el("strong", { text: t("cmpReadDesc") }), " ", t("cmpReadDescWhy_" + s)),
    res.unknown.includes("tutorInference") ? el("p", { class: "cmp-caveat", text: t("cmpTutorInferenceUnknown") }) : null,
    replayNote(A, B),
    el("p", { class: "cmp-elig", text: t("cmpElig", { a: elig(res.a), b: elig(res.b) }) })));
}

// Which side's conversations were replayed from a recorded tape (B7-A R03): a replay is not reasoning turned off, a
// requested setting is not what ran, and no difference between replays is a real model's effect.
function replayNote(A, B) {
  const on = g => CX.execution(g.views).actual.includes("offline_replay");
  const a = on(A), b = on(B);
  return a || b ? el("p", { class: "cmp-replay", role: "note", text: t("cmpReplayNote", { s: t("cmpReplay_" + (a && b ? "both" : a ? "a" : "b")) }) }) : null;
}

// Both sides' results, a page each: the pass rates on the cases both sides scored, the conversations they count as
// plants, and the contract's difference, or why it gives none.
// One side's rate over its row of plants.
function cmpHead(s, sum, given) {
  const vs = given.slice().sort((x, y) => VERDICT_ORDER[x.verdict] - VERDICT_ORDER[y.verdict] || byCard(x, y)), said = t("cmpPassOf", { p: sum.good + sum.flawed, n: sum.scored });
  const field = vs.length && vs.length === sum.scored ? el("div", { class: "field", role: "group", "aria-label": s + " · " + said }, el("canvas", { class: "glass-row", "aria-hidden": "true" }), vs.map(specimen)) : null;
  if (field) wireField(field);
  return el("div", { class: "cmp-head " + s.toLowerCase() },
    el("span", { class: "mk-label " + s.toLowerCase(), text: s }),
    el("span", { class: "cmp-rate" + (sum.passRate == null ? " none" : ""), text: sum.passRate == null ? "—" : pct(sum.passRate) + "%" }),
    el("span", { class: "small muted", text: sum.passRate == null ? t("cmpNoScored") : said + " · " + ciText(sum) }), field);
}
function cmpRates(res, read, A, B) {
  const m = res.matched;
  // The conversations a rate counts, as plants: the scored runs in the cases both sides scored, and only when they are
  // as many as the contract counted.
  const common = res.cells.filter(c => c.status === "matched");
  const head = (s, sum, g) => cmpHead(s, sum, common.flatMap(c => CX.runsIn(g.views, c.cell)).filter(v => v.state === "scored"));
  const delta = cmpBarred(res) ? null : m.delta == null
    ? el("div", { class: "cmp-delta none", "data-null": cmpNullWhy(res) }, el("span", { class: "d", text: "—" }), el("span", { class: "u", text: t("cmpDeltaNull_" + cmpNullWhy(res)) }))
    : el("div", { class: "cmp-delta tdelta" }, el("span", { class: "d", text: signed(m.delta) }),
      el("span", { class: "u" }, t("cmpBvsA"), el("br"), t(read === "single" ? "cmpDeltaSingle" : read === "zero" ? "cmpDeltaZero" : "cmpDeltaDesc")));
  return el("div", { class: "cmp-heads glass" + (delta ? "" : " bare"), "data-plot": "cmp", "data-fold": "row", "data-widest": "78", "data-least": "20" }, head("A", m.a, A), delta, head("B", m.b, B));
}

// What those rates count: the whole and the common denominators side by side, and the cases that did not match.
function cmpResults(res, A, B) {
  const m = res.matched;
  const cellsOf = side => res.cells.filter(c => c[side].total > 0).length;
  const row = (label, k, strong) => el("tr", { class: strong ? "strong" : null }, el("th", { scope: "row", text: label }),
    [res.a, res.b, m.a, m.b].map((x, i) => el("td", { class: "num" + (i === 2 ? " gap" : ""), text: k(x, i) })));
  const fullOnly = key => (x, i) => (i < 2 ? String(x[key]) : "—");
  const table = el("div", { class: "scroll-x" }, el("table", { class: "mini cmp-den" },
    el("thead", null,
      el("tr", null, el("th"), el("th", { colspan: "2", class: "grp", text: t("cmpDenAll") }), el("th", { colspan: "2", class: "grp gap", text: t("cmpDenCommon", { n: m.cells }) })),
      el("tr", null, el("th", { text: t("cmpDenTitle") }), ["A", "B", "A", "B"].map((s, i) => el("th", { class: "num" + (i === 2 ? " gap" : ""), text: s })))),
    el("tbody", null,
      row(t("cmpDen_cells"), (x, i) => String(i === 0 ? cellsOf("a") : i === 1 ? cellsOf("b") : m.cells)),
      row(t("cmpDen_total"), x => String(x.total), true),
      row(t("cmpDen_scored"), x => String(x.scored)),
      row("· " + t("good"), x => String(x.good)), row("· " + t("flawed"), x => String(x.flawed)), row("· " + t("fail"), x => String(x.fail)),
      row(t("cmpDen_needsReview"), x => String(x.needsReview)),
      row(t("cmpDen_error"), x => String(x.error)),
      row(t("cmpDen_studentInvalid"), x => String(x.studentInvalid)),
      row(t("cmpDen_otherVersion"), x => String(x.otherVersion)),
      row(t("cmpDen_missingScoring"), fullOnly("missingScoring")),
      row(t("cmpDen_repeats"), fullOnly("repeats")))));
  const zero = [...table.querySelectorAll("tbody tr")].filter(r => [...r.children].slice(1).every(c => c.textContent === "0" || c.textContent === "—")).map(r => [r, r.firstChild.textContent.replace(/^· /u, "")]);
  const zeros = foldRest("counts", table, zero, "restZero");
  // The cases that did not match, by the contract's status, each side's runs a click from their evidence.
  const others = CX.CELL_STATUSES.filter(s => s !== "matched").map(s => [s, res.cells.filter(c => c.status === s)]).filter(([, l]) => l.length);
  const runs = (views, s) => views.length ? el("span", { class: "cmp-only-runs" }, el("span", { class: "mk-label " + s, text: s.toUpperCase() }),
    views.map(v => el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(v.record.runId) }, mark(v),
      el("span", { class: "faint", text: "#" + (v.record.repeat && v.record.repeat.index != null ? v.record.repeat.index : "—") })))) : null;
  const counts = CX.CELL_STATUSES.map(s => [s, res.cells.filter(c => c.status === s).length]).filter(([, n]) => n);
  return el("div", { class: "block cmp-results" },
    el("div", { class: "cmp-res-cols" + (others.length ? "" : " all-met") }, el("div", { class: "cmp-den-block" }, table, zeros),
      !others.length ? el("p", { class: "cmp-cover small", text: t("cmpOnlyNone") }) : el("div", { class: "cmp-cover" }, el("h4", { class: "cmp-sub", text: t("cmpCoverTitle") }),
        el("p", { class: "small cmp-counts" }, counts.flatMap(([s, n], i) => [i ? " · " : "", el("span", { class: "cell-st st-" + s, "data-status": s, "data-tip": CX.cellLabel(s, st.lang), text: cellWord(s) + " " + n })])),
        el("div", { class: "cmp-onlys" }, others.map(([s, l]) => el("div", { class: "cmp-only", "data-status": s },
          el("h4", { text: t("cmpOnlyHead", { s: cellWord(s), n: l.length }) }),
          el("ul", null, l.map(c => el("li", null, el("span", { class: "cmp-only-cell", text: cellLabelV(c.cell) }),
            runs(CX.runsIn(A.views, c.cell), "a"), runs(CX.runsIn(B.views, c.cell), "b"))))))))));
}

// Every case either side ran: both sides' pass rates in it, the difference only where the contract gives one overall
// and the case is matched, and the case's status. An open case shows both sides' conversations side by side.
function cmpCases(box, res, A, B, rerender) {
  const m = res.matched, delta = m.delta != null;
  const chart = el("div", { class: "spread cmp glass", role: "table", "aria-label": t("cmpCells", { n: res.cells.length }), "data-plot": "cmp-cells", "data-fold": "row", "data-widest": "48" });
  chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
    el("span", { class: "bunch a", role: "columnheader" }, el("span", { class: "mk-label a", text: "A" }), el("span", { text: tutorName(A.setup.tutor) })),
    el("span", { class: "bunch b", role: "columnheader" }, el("span", { class: "mk-label b", text: "B" }), el("span", { text: tutorName(B.setup.tutor) })),
    el("span", { class: "delta", role: "columnheader", text: delta ? "B − A" : "" })));
  // One side of a case: its conversations as a small bunch beside the fold, how many of the scored ones passed, and over that
  // count what was wrong in the others, so a change is read before anything is opened.
  const bunch = (k, s, g, cell, label) => {
    const vs = cell ? CX.runsIn(g.views, cell).slice().sort((x, y) => (VERDICT_ORDER[x.verdict] ?? 3) - (VERDICT_ORDER[y.verdict] ?? 3) || byCard(x, y)) : [];
    const tip = s.scored ? k + " · " + label + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s) : null;
    const field = vs.length ? el("div", { class: "field", role: "group", "aria-label": tip || k + " · " + label }, el("canvas", { class: "glass-row", "aria-hidden": "true" }), vs.map(specimen)) : null;
    if (field) wireField(field);
    const wrong = [...M.groupBy(vs.filter(v => v.verdict !== "good"), v => (v.state === "scored" ? whyText(v) : "") || kindLabel(v))];
    const went = wrong.length ? el("span", { class: "went" }, wrong.map(([w, l]) => el("span", null, w, l.length > 1 ? " " + l.length : null))) : null;
    return el("span", { class: "bunch " + k.toLowerCase(), role: "cell" }, field, el("span", { class: "tally" }, went, el("span", { class: "of num", "data-tip": tip, tabindex: tip ? "0" : null }, s.scored ? [el("strong", { text: String(s.good + s.flawed) }), " / " + s.scored] : "—")));
  };
  const row = (label, sa, sb, d, strong, c) => {
    const cell = c && c.cell;
    return el("div", { class: "srow" + (strong ? " overall" : "") + (cell && st.cmpCell === cell ? " open" : ""), role: "row", "data-cell-status": c ? c.status : null },
      cell ? el("span", { class: "card", role: "rowheader" }, cellPick(label, cell, st.cmpCell === cell, () => { st.cmpCell = st.cmpCell === cell ? null : cell; st.cmpRun = null; rerender(() => cellButton(box, cell)); focusCell(box, cell); }),
        c.status !== "matched" ? el("span", { class: "cell-st st-" + c.status, text: cellWord(c.status) }) : null)
        : el("span", { class: "card", role: "rowheader", text: label }), bunch("A", sa, A, cell, label), bunch("B", sb, B, cell, label),
      el("span", { class: "delta num", role: "cell", text: d == null ? "—" : signed(d) }));
  };
  // With a difference, every case or only the matched ones where B is below A, worst first.
  const matched = res.cells.filter(c => c.status === "matched");
  const rate = (x, side) => x[side].passRate;
  if (!delta) st.cmpDrop = "all";
  // The cases that did not end alike on the two sides come first, those that fell before those that rose; the rest keep their order.
  const ends = (g, c) => CX.runsIn(g.views, c.cell).map(v => kindOf(v)).sort().join(), apart = c => { const a = c.a.passRate, b = c.b.passRate; return a == null || b == null ? 2 : b < a ? 0 : b > a ? 1 : ends(A, c) === ends(B, c) ? 4 : 3; };
  const inOrder = res.cells.map((c, i) => [c, apart(c), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]), alike = new Set(inOrder.filter(x => x[1] === 4).map(x => x[0]));
  const shown = st.cmpDrop === "all" ? inOrder.map(x => x[0]) : M.regressions(matched, rate, DROPS[st.cmpDrop]).map(x => x.row);
  if (st.cmpCell && !res.cells.some(c => c.cell === st.cmpCell)) st.cmpCell = null;
  chart.append(row(t("cmpOverall"), m.a, m.b, m.delta, true, null));
  for (const c of shown) {
    const d = delta && c.status === "matched" && c.a.passRate != null && c.b.passRate != null ? c.b.passRate - c.a.passRate : null;
    if (st.cmpDrop === "all" && c === shown.find(x => alike.has(x)) && alike.size < shown.length) chart.append(el("div", { class: "srow alike-line", role: "row" }, el("span", { role: "cell", text: t("cmpAlike", { n: alike.size }) })));
    chart.append(row(cellLabel(c.cell), c.a, c.b, d, false, c));
    if (st.cmpCell === c.cell) chart.append(cmpLanes(c, A, B, rerender, () => { st.cmpCell = null; rerender(() => cellButton(box, c.cell)); focusCell(box, c.cell); }));
  }
  if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
  if (delta) box.append(dropTabs(st.cmpDrop, matched, rate, k => { st.cmpDrop = k; rerender(); }));
  if (!delta) chart.classList.add("no-delta");
  glintOnce(chart, [...chart.querySelectorAll(".srow[data-cell-status]")].filter(r => ["0", "1"].includes(String(apart(res.cells.find(c => c.cell === r.querySelector(".cell-pick").getAttribute("data-cell")))))).flatMap(r => [...r.querySelectorAll(".sp.fail")]), [A.key, B.key].join("|"));
  box.append(el("div", { class: "spread-box" }, chart), el("p", { class: "plate-foot", text: t("cmpCells", { n: res.cells.length }) }));
}

// Where a case fell on one side, the conversation that failed shines once as the rows come into view.
let glinted = "";
function glintOnce(chart, sps, key) {
  if (!sps.length || glinted === key || !("IntersectionObserver" in window)) return;
  const io = new window.IntersectionObserver(seen => { for (const x of seen) if (x.isIntersecting) { io.unobserve(x.target); glinted = key; x.target.classList.add("glint"); } }, { rootMargin: "0px 0px -18% 0px" });
  for (const b of sps) { b.addEventListener("animationend", () => b.classList.remove("glint"), { once: true }); io.observe(b); }
}

// One case's conversations, A beside B. Each side's run is picked on its own from every run that side holds in the
// case (never paired by position or repeat); each lane has its verdict, reasons, failure evidence and judges, then the
// final attempt's messages lined up by their numbers. On a narrow screen A comes whole, then B.
function cmpLanes(c, A, B, rerender, close) {
  const runs = { a: CX.runsIn(A.views, c.cell), b: CX.runsIn(B.views, c.cell) };
  const cur = st.cmpRun || (st.cmpRun = { a: null, b: null });
  for (const s of ["a", "b"]) if (!runs[s].some(v => v.record.runId === cur[s])) cur[s] = runs[s].length ? runs[s][0].record.runId : null;
  const pick = { a: runs.a.find(v => v.record.runId === cur.a) || null, b: runs.b.find(v => v.record.runId === cur.b) || null };
  const top = el("div", { class: "lanes-top" },
    el("span", { class: "small muted", text: cellLabelV(c.cell) + " · " + cellWord(c.status) }),
    el("span", { class: "small faint lanes-note", text: t("cmpLaneNote") }),
    el("button", { type: "button", class: "btn-quiet", onclick: close }, t("pairClose")));
  const grid = el("div", { class: "lanes" });
  const side = [["a", pick.a], ["b", pick.b]];
  for (const [s, v] of side) grid.append(laneHead(s, v, runs[s], id => { st.cmpRun = { ...cur, [s]: id }; rerender(); }));
  for (const [s, v] of side) grid.append(laneFacts(s, v));
  const lines = v => (v ? M.attemptsOf(v.record).at(-1).lines : []);
  const merged = v => (v && v.scoring && v.scoring.merged) || null;
  // A side whose conversation is shorter says so once, where it ends; the places below stay empty.
  const said = { a: false, b: false };
  for (const r of CX.laneRows(lines(pick.a), lines(pick.b))) for (const [s, v] of side) {
    grid.append(laneLine(s, r[s], v && !said[s], merged(v), v));
    if (!r[s] && v) said[s] = true;
  }
  return el("div", { class: "pair-row lanes-row", role: "row" }, el("div", { class: "pair", role: "cell" }, top, grid));
}
function laneHead(s, v, runs, choose) {
  const S = s.toUpperCase();
  if (!v) return el("div", { class: "lane " + s + " lane-head" }, el("div", { class: "lane-title" }, el("span", { class: "mk-label " + s, text: S }), el("span", { class: "small faint", text: t("cmpLaneNone") })));
  const rep = x => (x.record.repeat && x.record.repeat.index != null ? x.record.repeat.index : "—");
  return el("div", { class: "lane " + s + " lane-head" },
    el("div", { class: "lane-title" }, el("span", { class: "mk-label " + s, text: S }), mark(v), el("span", { class: "faint", text: "#" + rep(v) }),
      el("button", { type: "button", class: "btn-quiet lane-open", "data-tip": v.record.runId, onclick: () => openRun(v.record.runId) }, t("cmpLaneOpen"))),
    runs.length > 1 ? el("div", { class: "tabs lane-runs", role: "group", "aria-label": t("cmpRunsLabel", { s: S, n: runs.length }) },
      runs.map(x => el("button", { type: "button", class: "tab", "data-run": x.record.runId, "aria-pressed": x === v ? "true" : "false", onclick: () => choose(x.record.runId) },
        t("cmpRunTab", { i: rep(x) }), " ", mark(x)))) : null);
}
// Why the run came out as it did: the reasons, the deterministic failure evidence and each judge's verdict.
function laneFacts(s, v) {
  const box = el("div", { class: "lane " + s + " lane-facts" });
  if (!v) return box;
  const why = whyText(v);
  if (why) box.append(el("p", { class: "small" }, el("span", { class: "muted", text: t("cmpLaneWhy") + colon() }), why));
  for (const e of M.failureEvidence(v)) {
    if (e.kind === "leak") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("leakAt", { t: e.turn }) + " · " + (e.afterFixedTest ? t("leakAfter") : t("leakBefore")) }),
      ...(q => [q.said, ...q.lines])(leakQuotes(e, v.scoring.perJudge.length))));
    if (e.kind === "student_left") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("leftAt", { n: e.studentMessage, s: e.stage }) })));
    if (e.kind === "unsolved_tutor_fault") box.append(el("div", { class: "lane-ev" }, el("strong", { class: "small", text: t("capFault", { t: e.tutorTurns }) }),
      el("p", { class: "small", text: e.votes.map(x => judgeName(x.judgeId) + colon() + (x.tutorFault ? t("yes") : t("no"))).join(" · ") })));
  }
  const s0 = v.scoring;
  if (s0 && (s0.perJudge || []).length) box.append(el("div", { class: "lane-judges" }, el("span", { class: "small muted", text: t("cmpLaneJudges") + (s0.judgeConfig ? " · " + s0.judgeConfig.version : "") }),
    el("ul", null, s0.perJudge.map(j => {
      const o = j.output && j.output.overall;
      return el("li", null, judgeEl(j.judgeId, "small"), o ? verdictMark(o.verdict) : el("span", { class: "tag crit", text: code(j.error || "no_scoring") }),
        j.output && j.output.fixedTest ? el("span", { class: "small muted", text: t("fixedTest") + colon() + code(j.output.fixedTest.outcome) }) : null);
    }))));
  else box.append(el("p", { class: "small faint", text: t("cmpLaneNoScoring") }));
  return box;
}
// One message of a lane, or an empty place where the other side has one: the tutor's turns with their help level, the
// checks the judges' majority marked failed and a leak.
function laneLine(s, l, sayEnd, m, v) {
  if (!l) return el("div", { class: "lane " + s + " lane-line empty" }, sayEnd ? el("span", { class: "faint small", text: t("cmpLaneNoLine") }) : null);
  if (l.role === "student") return el("div", { class: "lane " + s + " lane-line msg student" }, el("div", { class: "who" }, el("strong", { text: t("student") + " " + t("msgN", { n: l.n }) })), textBox(l.text || "", true));
  const scored = v && v.state === "scored";
  const mt = scored && m && Array.isArray(m.turns) ? m.turns.find(row => row && row.turn === l.turn) : null;
  const leak = scored && m && (m.leakTurns || []).includes(l.turn);
  const failed = mt ? M.majorityTurnChecks(mt).filter(x => x.vote === false) : [];
  return el("div", { class: "lane " + s + " lane-line msg" + (leak ? " leak" : "") },
    el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: l.turn }) }), Number.isInteger(mt && mt.helpLevel) ? el("span", { text: t("level", { h: mt.helpLevel }) }) : null,
      leak && !failed.some(x => x.check === "noLeak") ? el("span", { class: "ck no", text: "✕ " + code("not_noLeak") }) : null,
      failed.length ? el("span", { class: "checks" }, failed.map(x => el("span", { class: "ck no", text: "✕ " + code("not_" + x.check) }))) : null),
    textBox(l.text || "", false, (leak && leakSpots(v).get(l.turn)) || []));
}
