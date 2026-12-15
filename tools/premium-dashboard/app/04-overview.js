// Observatory, part 4 of 17: The Overview plates I to V and the work done after layout (marks placed by value).
// index.html loads app/00 to app/17 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DROPS, M, WB_TOKEN, cardsOf, clear, code, el, isEval, kindLabel, kindOf, langShort, loadSample, mark, openRun, pip, select,
  goChapter, setView, showTip, softCount, st, svg, t, usd, wbCopy, whenShort, whyText */
/* exported h3, renderAttention, renderBoard, renderCompare, renderSpread, renderStart, renderTrend, renderValue, spotText,
  tutorKeys, tutorRows */

// ---------- Start: the ways in, when nothing is loaded ----------
// The synthetic sample (fetched only when asked for), a runs folder, and a run of one's own: the command that starts the
// local helper, or the workbench itself when the helper already serves the page.
const START_COMMAND = "npm run observatory";
function renderStart() {
  const box = $("start");
  box.append(el("header", { class: "plate-head" }, el("div", { class: "title" },
    el("h2", { id: "start-title", text: t("startTitle") }), el("p", { class: "lede", text: t("startNote") + " " + t("localOnly") }))));
  const ways = [
    [t("startSampleK"), t("startSampleText"), el("button", { type: "button", class: "btn-quiet start-btn", disabled: st.sampleLoading === true, onclick: loadSample }, t("loadSample"))],
    [t("startFolderK"), t("startFolderText"), el("label", { class: "btn-primary", for: "pick-folder" }, t("openFolder"))],
    WB_TOKEN
      ? [t("startLocalK"), t("startLocalHelper"), el("button", { type: "button", class: "btn-quiet start-btn", onclick: () => setView("workbench") }, t("startGoWorkbench"))]
      : [t("startLocalK"), t("startLocalText"), el("div", { class: "start-cmd" }, el("code", { class: "wb-cmd-v mono", "aria-label": t("startCmd"), text: START_COMMAND }),
        el("button", { type: "button", class: "btn-quiet wb-copy", onclick: e => wbCopy(e.currentTarget, START_COMMAND) }, t("wbCopy")))],
  ].filter(Boolean);
  const romans = ["I", "II", "III"];
  box.append(el("ol", { class: "start-ways" }, ways.map(([k, text, act], i) => el("li", { class: "start-way" },
    el("span", { class: "start-no", "aria-hidden": "true", text: romans[i] }), el("h3", { text: k }), el("p", { text }), el("div", { class: "start-act" }, act)))));
}

// ---------- Overview: the plates ----------
// Every conversation is drawn as one specimen. The head is the outcome. The stem grows one node per tutor turn,
// and each turn puts out a leaf whose length is that turn's help level (0 to 3). A leaked turn is a red leaf.
// When the student left, the head has come away from its stem. Shape always carries the state, never colour alone.
const SPW = 20, SPH = 60, SP_ROOM = 46, HEAD = 4;
function specimenData(v) {
  const r = v.record, m = v.scoring && v.scoring.merged;
  const n = Math.max(0, (r.end && r.end.tutorTurns) || 0);
  const levels = m && Array.isArray(m.helpLevels) && m.helpLevels.length === n ? m.helpLevels : null;
  return { n, levels, leaks: new Set((m && m.leakTurns) || []), left: !!(r.end && r.end.reason === "left"), kind: kindOf(v) };
}
function head(kind, cx, cy) {
  const g = svg("g", { class: "head " + kind });
  if (kind === "good") g.append(svg("circle", { cx, cy, r: HEAD }));
  else if (kind === "flawed") { g.append(svg("circle", { class: "ring", cx, cy, r: HEAD - .4 })); g.append(svg("path", { d: `M${cx} ${cy - HEAD + .4} A${HEAD - .4} ${HEAD - .4} 0 0 0 ${cx} ${cy + HEAD - .4} Z` })); }
  else if (kind === "fail") { const k = HEAD - .9; g.append(svg("path", { d: `M${cx - k} ${cy - k} L${cx + k} ${cy + k} M${cx + k} ${cy - k} L${cx - k} ${cy + k}` })); }
  else g.append(svg("circle", { cx, cy, r: HEAD - .3 }));
  return g;
}
// Draws into a SPW × SPH box standing on the ground line (y = SPH). maxTurns keeps heights comparable.
function drawSpecimen(target, d, maxTurns, big) {
  const step = SP_ROOM / Math.max(1, maxTurns), cx = SPW / 2;
  const top = SPH - d.n * step;
  const ns = big ? { "vector-effect": "non-scaling-stroke" } : {};
  target.append(svg("line", Object.assign({ class: "stem", x1: cx, x2: cx, y1: SPH, y2: top }, ns)));
  for (let i = 1; i <= d.n; i++) {
    const y = SPH - (i - .5) * step, side = i % 2 ? 1 : -1;
    const level = d.levels ? d.levels[i - 1] : null;
    const len = level == null ? 1.6 : 1.4 + level * 2.5;
    const leak = d.leaks.has(i);
    const leaf = svg("line", Object.assign({ class: "leaf" + (leak ? " leak" : "") + (level == null ? " unknown" : ""), x1: cx, y1: y, x2: cx + side * len, y2: y - len * .45 }, ns));
    if (big) {
      const g = svg("g", { class: "turn", "data-turn": i, "data-tip": t("turnN", { n: i }) + (level == null ? "" : " · " + t("level", { h: level })) + (leak ? " · " + code("leak") : "") });
      g.append(svg("rect", { class: "hit", x: 0, y: y - step / 2, width: SPW, height: step }));
      g.append(leaf);
      target.append(g);
    } else target.append(leaf);
  }
  target.append(head(d.kind, cx, top - HEAD - .6 - (d.left ? 3.4 : 0)));
  return target;
}
function specimen(v, maxTurns) {
  const s = svg("svg", { class: "sp " + kindOf(v), viewBox: `0 0 ${SPW} ${SPH}`, preserveAspectRatio: "xMidYMax meet", "data-run": v.record.runId, "data-tip": specimenTip(v) });
  return drawSpecimen(s, specimenData(v), maxTurns, false);
}
function specimenTip(v) {
  const r = v.record, m = v.scoring && v.scoring.merged;
  const leaks = (m && m.leakTurns) || [];
  return [r.card.id, langShort(r.card.lang) + " #" + r.repeat.index, kindLabel(v), code(r.end.reason), t("turnsN", { n: r.end.tutorTurns }),
    leaks.length ? t("leakAt", { t: leaks.join(", ") }) : null, v.state === "needs_review" ? whyText(v) : null].filter(Boolean).join(" · ");
}
const pct = x => Math.round(x * 100);
const ciText = s => s.passRange ? t("ciTip", { lo: pct(s.passRange.lo), hi: pct(s.passRange.hi) }) : "";
// The 95% range of a pass rate as a hairline on a 0–100 track, with a tick at the rate itself.
function ciBar(s) {
  if (!s.passRange) return null;
  const ns = { "vector-effect": "non-scaling-stroke" };
  const g = svg("svg", { class: "ci", viewBox: "0 0 100 10", preserveAspectRatio: "none", "aria-hidden": "true" });
  g.append(svg("line", Object.assign({ class: "ci-track", x1: 0, x2: 100, y1: 5, y2: 5 }, ns)));
  for (const x of [0, 50, 100]) g.append(svg("line", Object.assign({ class: "ci-tick", x1: x, x2: x, y1: 3, y2: 7 }, ns)));
  g.append(svg("line", Object.assign({ class: "ci-range", x1: s.passRange.lo * 100, x2: s.passRange.hi * 100, y1: 5, y2: 5 }, ns)));
  g.append(svg("line", Object.assign({ class: "ci-point", x1: s.passRate * 100, x2: s.passRate * 100, y1: 1, y2: 9 }, ns)));
  return g;
}
const maxTurnsOf = vs => Math.max(15, ...vs.map(v => (v.record.end && v.record.end.tutorTurns) || 0));

const VERDICT_ORDER = { good: 0, flawed: 1, fail: 2 };
const byCard = (a, b) => a.record.card.id.localeCompare(b.record.card.id) || String(a.record.card.lang).localeCompare(String(b.record.card.lang)) || a.record.repeat.index - b.record.repeat.index;
const isSpot = v => isEval(v) && v.state !== "needs_review" && (softCount(v) > 0 || v.reviewFlags.length > 0);
function tutorRows(vs) {
  return [...M.groupBy(vs, v => v.record.tutor.label)].map(([tutor, group]) => ({ tutor, group, g: M.summarize(group) }))
    .sort((a, b) => (b.g.passRate ?? -1) - (a.g.passRate ?? -1) || b.g.scored - a.g.scored || a.tutor.localeCompare(b.tutor));
}
// A letter per tutor, shared by all plates. It follows the tutor, never its rank, so filters never reletter anyone. Tutors
// are lettered in order of their first run, so a tutor added later (say, the same model with a prompt of its own) takes
// the next letter instead of relettering the others.
function tutorKeys() {
  const names = [...new Set(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind)).map(r => r.tutor.label))];
  const letter = i => (i < 26 ? "" : String.fromCharCode(65 + Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
  return new Map(names.map((n, i) => [n, letter(i)]));
}
function showRuns(filter) {
  st.runFilter = Object.assign({ state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, filter);
  st.limit = 100;
  // Inside a dossier the conversations are its evidence chapter, narrowed the same way (OBS-002 B-2).
  if (st.view === "dossier") { goChapter("evidence"); window.scrollTo({ top: 0 }); return; }
  setView("runs");
  window.scrollTo({ top: 0 });
}
// The page body keeps titles, labels and numbers; how the page works is in README.md. Only where a number cannot be
// read right without its definition does the label itself carry it, as a hover (or focus, or tap) under a faint
// dotted underline. No icons.
function hint(node, about) {
  if (!about) return node;
  node.classList.add("hint");
  node.setAttribute("data-tip", about);
  node.setAttribute("tabindex", "0");
  node.addEventListener("click", e => { const b = e.currentTarget.getBoundingClientRect(); showTip(e.currentTarget, b.left, b.top); });
  return node;
}
const h3 = (text, about, tag) => hint(el(tag || "h3", { text }), about);
function plateHead(no, id, title, extra, about) {
  return el("header", { class: "plate-head" }, el("div", { class: "title" }, no ? el("span", { class: "plate-no", text: t("plate", { n: no }) }) : null,
    hint(el("h2", { id, text: title }), about)), extra || null);
}

// Plate I: who teaches well. One row per tutor; counted specimens first (good, flawed, fail), then a break
// and the specimens that still need review, which stand on a dashed ground because they are not counted.
function specimenKey() {
  const example = { n: 7, levels: [1, 2, 1, 2, 3, 1, 1], leaks: new Set([5]), left: false, kind: "fail" };
  const fig = drawSpecimen(svg("svg", { class: "sp key-sp", viewBox: `0 0 ${SPW} ${SPH}`, "aria-hidden": "true" }), example, 9, true);
  fig.querySelectorAll("[data-tip]").forEach(n => n.removeAttribute("data-tip"));
  return el("figure", { class: "key" }, fig,
    el("dl", null,
      el("div", null, el("dt", { text: t("keyHead") }), el("dd", { text: t("keyHeadIs") })),
      el("div", null, el("dt", { text: t("keyStem") }), el("dd", { text: t("keyStemIs") })),
      el("div", null, el("dt", { text: t("keyLeaf") }), el("dd", { text: t("keyLeafIs") })),
      el("div", { class: "crit" }, el("dt", { text: t("keyRed") }), el("dd", { text: t("keyRedIs") }))),
    el("div", { class: "heads" }, ["good", "flawed", "fail", "needs_review"].map(k => el("span", null, pip(k), k === "needs_review" ? t("legendPending") : t(k)))));
}
function renderBoard(vs, rows, emptyNote, keys, latest, olderHidden) {
  const box = $("board");
  box.append(plateHead("I", "board-title", t("chartTutors"), specimenKey(), t("boardInfo") + (olderHidden ? "\n" + t("olderNote") : "")));
  if (!vs.length) { box.append(el("p", { class: "empty-note", text: emptyNote })); return; }
  const maxTurns = maxTurnsOf(vs);
  const list = el("div", { class: "tutors" });
  for (const { tutor, group, g } of rows) {
    const counted = group.filter(v => v.state === "scored").sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || byCard(a, b));
    const pending = group.filter(v => v.state === "needs_review").sort(byCard);
    const models = [...new Set(group.map(v => v.record.tutor.resolvedModel).filter(Boolean))];
    const summary = t("rateTip", { n: g.scored, g: g.good, f: g.flawed, x: g.fail }) + (pending.length ? t("rateTipReview", { r: pending.length }) : "");
    const field = el("div", { class: "field", role: "img", "aria-label": tutor + " · " + summary });
    counted.forEach(v => field.append(specimen(v, maxTurns)));
    if (counted.length && pending.length) field.append(el("span", { class: "break", "aria-hidden": "true" }));
    pending.forEach(v => field.append(specimen(v, maxTurns)));
    field.addEventListener("click", e => { const n = e.target.closest("[data-run]"); if (n) openRun(n.getAttribute("data-run")); });
    list.append(el("div", { class: "tutor" },
      el("button", { type: "button", class: "who", onclick: () => showRuns({ focus: { tutor, version: latest.has(tutor) ? latest.get(tutor).key : null } }), "data-tip": t("allOfTutor") },
        el("span", { class: "tkey", text: keys.get(tutor) || "?" }),
        el("span", { class: "name" }, el("strong", { text: tutor }), models.length ? el("span", { class: "faint mono", text: models.join(", ") }) : null)),
      el("div", { class: "rate" + (g.passRate == null ? " none" : ""), "data-tip": summary + (g.passRange ? " · " + ciText(g) : "") },
        el("span", { class: "num" }, g.passRate == null ? t("noRate") : String(pct(g.passRate)), g.passRate == null ? null : el("small", { text: "%" })),
        ciBar(g)),
      field));
  }
  box.append(list);
  // A row should hold one setup. If the student, rules or tutor settings changed between batches, say so.
  const mixed = rows.map(r => {
    const counted = r.group.filter(v => v.state === "scored");
    const parts = ["tutorPrompt", "tutorParams", "studentModel", "studentParams", "rules"].filter(p => new Set(counted.map(v => String(M.setupOf(v)[p]))).size > 1);
    return parts.length ? t("mixedRow", { t: r.tutor, p: parts.map(partInText).join(st.lang === "zh" ? "、" : ", ") }) : null;
  }).filter(Boolean);
  if (mixed.length) box.append(el("div", { class: "warns" }, mixed.map(m => el("p", { class: "plate-warn" }, el("span", { text: m }),
    el("button", { type: "button", class: "btn-quiet", onclick: () => setView("compare") }, t("toCompare"))))));
}

// Plate II: which cards separate the tutors. One row per card on a 0–100% pass-rate scale. Each tutor is its
// lettered key; a hairline spans the lowest to the highest tutor. Cards with the widest spread come first.
function renderSpread(vs, rows, keys, latest) {
  const box = $("cards");
  box.append(plateHead("II", "cards-title", t("chartCards"), null, t("spreadNote")));
  const tutors = rows.map(r => r.tutor);
  const cards = cardsOf(vs).map(card => {
    const cells = tutors.map(tutor => { const runs = vs.filter(v => v.record.card.id === card && v.record.tutor.label === tutor); return { tutor, runs, s: M.summarize(runs) }; })
      .filter(c => c.runs.length);
    const rated = cells.filter(c => c.s.passRate != null);
    const rates = rated.map(c => c.s.passRate);
    return { card, cells, rated, lo: rates.length ? Math.min(...rates) : null, hi: rates.length ? Math.max(...rates) : null, spread: rates.length > 1 ? Math.max(...rates) - Math.min(...rates) : -1 };
  }).sort((a, b) => b.spread - a.spread || a.card.localeCompare(b.card));
  if (!cards.length) { box.append(el("p", { class: "empty-note", text: t("noData") })); return; }
  const chart = el("div", { class: "spread", role: "table", "aria-labelledby": "cards-title" });
  chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
    el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
    el("span", { class: "delta", role: "columnheader", text: t("spreadCol") })));
  for (const c of cards) {
    // Tutors at the same pass rate stack upward; after layout, so do marks that are merely close (stackTracks).
    const buckets = new Map();
    for (const cell of c.rated) { const k = Math.round(cell.s.passRate * 50); buckets.set(k, [...(buckets.get(k) || []), cell]); }
    const tallest = Math.max(1, ...[...buckets.values()].map(b => b.length));
    const track = el("div", { class: "track", role: "cell", style: "--stack:" + tallest });
    if (c.rated.length > 1) track.append(el("i", { class: "range", style: `left:${c.lo * 100}%;width:${(c.hi - c.lo) * 100}%` }));
    for (const list of buckets.values()) list.forEach((cell, k) => {
      const { tutor, runs, s } = cell;
      const langs = ["zh-CN", "en"].map(l => { const ls = M.summarize(runs.filter(v => v.record.card.lang === l)); return ls.scored ? langShort(l) + " " + (ls.good + ls.flawed) + "/" + ls.scored : null; }).filter(Boolean);
      const tip = tutor + " · " + c.card + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s) + (langs.length > 1 ? "（" + langs.join("，") + "）" : "") + (s.needsReview ? " · " + t("cellReview", { r: s.needsReview }) : "");
      track.append(el("button", { type: "button", class: "mk" + (s.needsReview ? " pending" : ""), style: `left:${s.passRate * 100}%;--k:${k}`, "data-v": s.passRate, "data-tip": tip, "aria-label": tip,
        onclick: () => showRuns({ focus: { tutor, card: c.card, version: latest.has(tutor) ? latest.get(tutor).key : null } }) }, keys.get(tutor) || "?"));
    });
    const unrated = c.cells.filter(x => x.s.passRate == null);
    chart.append(el("div", { class: "srow", role: "row" },
      el("span", { class: "card", role: "rowheader" }, c.card, unrated.length ? el("span", { class: "faint small", "data-tip": unrated.map(x => x.tutor).join("、") + " · " + t("cellNone") }, " · " + t("unratedN", { n: unrated.length })) : null),
      track,
      el("span", { class: "delta num", role: "cell", text: c.spread >= 0 ? String(Math.round(c.spread * 100)) : "—" })));
  }
  box.append(el("div", { class: "spread-box" }, chart));
}

// ---------- After layout ----------
// Marks placed by value collide or not depending on the drawn width, so these passes run after each render and on
// resize: marks on a 0–100% track stack upward when they would touch, value-plot marks step sideways (with their
// range) and their names take a side that covers nothing, and axis labels drop a row or thin out.
function relayout() {
  stackTracks(document);
  document.querySelectorAll(".vplot").forEach(placeValue);
  document.querySelectorAll(".tx").forEach(rowLabels);
}
function stackTracks(root) {
  for (const track of root.querySelectorAll(".track:not(.axis)")) {
    const w = track.clientWidth;
    if (!w) continue;
    const marks = [...track.querySelectorAll(".mk[data-v]")].map(m => ({ m, x: Number(m.dataset.v) * w, d: m.offsetWidth || 23 })).sort((a, b) => a.x - b.x);
    const ends = []; // right edge of the last mark on each level
    for (const it of marks) {
      let k = ends.findIndex(e => it.x - it.d / 2 >= e + 4);
      if (k < 0) { k = ends.length; ends.push(0); }
      ends[k] = it.x + it.d / 2;
      it.m.style.setProperty("--k", k);
    }
    track.style.setProperty("--stack", Math.max(1, ends.length));
  }
}
function placeValue(plot) {
  const W = plot.clientWidth, H = plot.clientHeight, marks = plot.marks || [];
  if (!W || !marks.length) return;
  const pts = marks.map(m => ({ ...m, cx: m.x / 100 * W, cy: H - m.y / 100 * H, r: (m.mk.offsetWidth || 27) / 2, dx: 0 }));
  // Marks that overlap step apart sideways, half each, until every pair clears; the range moves with its mark.
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], min = a.r + b.r + 3, dy = b.cy - a.cy;
      let dx = (b.cx + b.dx) - (a.cx + a.dx);
      if (dx * dx + dy * dy >= min * min) continue;
      const need = Math.sqrt(Math.max(0, min * min - dy * dy)) - Math.abs(dx), s = dx > 0 || (dx === 0 && b.cx >= a.cx) ? 1 : -1;
      a.dx -= s * need / 2; b.dx += s * need / 2; moved = true;
    }
    if (!moved) break;
  }
  const box = (l, t, w, h) => ({ l, t, r: l + w, b: t + h });
  const hit = (p, q) => Math.max(0, Math.min(p.r, q.r) - Math.max(p.l, q.l)) * Math.max(0, Math.min(p.b, q.b) - Math.max(p.t, q.t));
  const obstacles = [];
  for (const p of pts) {
    p.mk.style.setProperty("--dx", p.dx + "px");
    if (p.wh) p.wh.style.setProperty("--dx", p.dx + "px");
    const x = p.cx + p.dx;
    obstacles.push(box(x - p.r, p.cy - p.r, 2 * p.r, 2 * p.r));
    if (p.wh) { const top = H - (parseFloat(p.wh.style.bottom) + parseFloat(p.wh.style.height)) / 100 * H; obstacles.push(box(x - 4, top, 8, p.wh.offsetHeight)); }
  }
  // Each name takes the first side that covers no mark, range or other name and stays inside the plot.
  for (const p of pts.slice().sort((a, b) => a.cx + a.dx - (b.cx + b.dx))) {
    const n = p.nm, w = n.offsetWidth, h = n.offsetHeight;
    if (!w) continue;
    const x = p.cx + p.dx, gap = 6, right = x + p.r + gap, left = x - p.r - gap - w;
    const sides = [[right, p.cy - h / 2], [left, p.cy - h / 2], [x + p.r - 2, p.cy - p.r - h], [x - p.r + 2 - w, p.cy - p.r - h], [x + p.r - 2, p.cy + p.r], [x - p.r + 2 - w, p.cy + p.r]];
    if (p.x > 72) [sides[0], sides[1]] = [sides[1], sides[0]];
    let best = null;
    for (const [l, t] of sides) {
      const b = box(l, t, w, h);
      const out = Math.max(0, -b.l) + Math.max(0, b.r - W) + Math.max(0, -b.t - 12) + Math.max(0, b.b - H);
      const cost = obstacles.reduce((c, o) => c + hit(b, o), 0) + out * h * 4;
      if (!best || cost < best.cost) best = { b, cost };
      if (!cost) break;
    }
    Object.assign(n.style, { left: best.b.l + "px", top: best.b.t + "px", bottom: "auto", transform: "none" });
    obstacles.push(best.b);
  }
  // Axis labels that would touch: keep the first, hide the next.
  let last = -Infinity;
  for (const b of plot.querySelectorAll(".vgx b")) {
    b.style.visibility = "";
    const r = b.getBoundingClientRect();
    if (r.left < last + 8) b.style.visibility = "hidden"; else last = r.right;
  }
}
function rowLabels(tx) {
  const ends = [];
  for (const s of tx.children) s.style.top = "0px";
  for (const s of tx.children) {
    const r = s.getBoundingClientRect();
    let k = ends.findIndex(e => r.left >= e + 10);
    if (k < 0) { k = ends.length; ends.push(0); }
    ends[k] = r.right;
    s.style.top = k * 15 + "px";
  }
  tx.style.height = Math.max(1, ends.length) * 15 + 3 + "px";
}
let relayoutFrame = 0;
window.addEventListener("resize", () => { window.cancelAnimationFrame(relayoutFrame); relayoutFrame = window.requestAnimationFrame(relayout); });

// Plate III: is it worth it. Pass rate (with its 95% range) against what the tutor itself costs per conversation, or
// how long each reply takes, on a log scale, so up and to the left is better. Only the tutor's own calls count.
const secs = ms => t("sec", { v: (ms / 1000).toFixed(ms < 10000 ? 1 : 0) });
const tickText = (mode, v) => (mode === "cost" ? "$" + String(Number(v.toPrecision(1))) : secs(v));
function renderValue(vs, rows, keys, latest) {
  const box = $("value");
  const mode = st.valueAxis === "time" ? "time" : "cost";
  const toggle = el("div", { class: "seg", role: "group", "aria-label": t("valueAxis") }, ["cost", "time"].map(k => el("button", { type: "button", class: "tab",
    "aria-pressed": mode === k ? "true" : "false", onclick: () => { st.valueAxis = k; clear(box); renderValue(vs, rows, keys, latest); relayout(); } }, t(k === "cost" ? "axisCost" : "axisTime"))));
  box.append(plateHead("III", "value-title", t("chartValue"), toggle, t("valueNote")));
  const pts = rows.filter(r => r.g.passRate != null).map(r => {
    const e = M.economyOf(r.group.filter(v => v.state === "scored"));
    return { tutor: r.tutor, g: r.g, e, x: mode === "cost" ? e.usdPerRun : e.latencyMs };
  });
  const shown = pts.filter(p => p.x != null && p.x > 0);
  if (!shown.length) { box.append(el("p", { class: "empty-note", text: t("valueNone") })); return; }
  const L = Math.log10, lo = Math.min(...shown.map(p => p.x)) / 1.8, hi = Math.max(...shown.map(p => p.x)) * 1.8;
  const xpos = x => ((L(x) - L(lo)) / (L(hi) - L(lo))) * 100;
  let ticks = [];
  for (let k = Math.floor(L(lo)); k <= Math.ceil(L(hi)); k++) for (const m of [1, 2, 5]) { const v = m * 10 ** k; if (v >= lo && v <= hi) ticks.push(v); }
  if (ticks.length > 7) ticks = ticks.filter(v => Math.abs(L(v) - Math.round(L(v))) < 1e-9);
  const plot = el("div", { class: "vplot" });
  for (const y of [0, 25, 50, 75, 100]) plot.append(el("span", { class: "vgy", style: `bottom:${y}%`, "aria-hidden": "true" }, el("b", { text: y + (y === 100 ? "%" : "") })));
  for (const v of ticks) plot.append(el("span", { class: "vgx" + (xpos(v) > 92 ? " edge" : ""), style: `left:${xpos(v)}%`, "aria-hidden": "true" }, el("b", { text: tickText(mode, v) })));
  plot.append(el("span", { class: "vcorner", text: t(mode === "cost" ? "cornerCost" : "cornerTime"), "aria-hidden": "true" }));
  plot.marks = [];
  for (const p of shown) {
    const tip = [p.tutor, t("cellTip", { p: p.g.good + p.g.flawed, n: p.g.scored }), ciText(p.g),
      t("valueTip", { c: usd(p.e.usdPerRun), n: p.e.priced, s: p.e.latencyMs == null ? "—" : secs(p.e.latencyMs) }) + (p.e.estimated ? t("valueEstimated", { k: p.e.estimated }) : "")].join(" · ");
    const wh = p.g.passRange ? el("i", { class: "whisker", style: `left:${xpos(p.x)}%;bottom:${p.g.passRange.lo * 100}%;height:${(p.g.passRange.hi - p.g.passRange.lo) * 100}%`, "aria-hidden": "true" }) : null;
    const mk = el("button", { type: "button", class: "vmk", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "data-tip": tip, "aria-label": tip,
      onclick: () => showRuns({ focus: { tutor: p.tutor, version: latest.has(p.tutor) ? latest.get(p.tutor).key : null } }) }, keys.get(p.tutor) || "?");
    // Direct label beside the mark; placeValue moves it to a side where it covers nothing.
    const nm = el("span", { class: "vname" + (xpos(p.x) > 72 ? " left" : ""), style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "aria-hidden": "true", text: p.tutor });
    plot.append(...[wh, mk, nm].filter(Boolean));
    plot.marks.push({ mk, wh, nm, x: xpos(p.x), y: p.g.passRate * 100 });
  }
  box.append(el("div", { class: "vbox", role: "img", "aria-labelledby": "value-title" }, plot));
  const missing = pts.length - shown.length;
  if (missing) box.append(el("p", { class: "plate-foot", text: t("valueMissing", { n: missing }) }));
}

// Plate IV: did the new version get better. One small panel per tutor with more than one version in view: the pass
// rate of each version with its 95% range, compared only on the cards every version scored (see M.versionTrend).
function renderTrend(vs, versions, keys) {
  const box = $("trends");
  box.append(plateHead("IV", "trends-title", t("chartVersions"), null, t("versionsNote")));
  const trend = M.versionTrend(vs, versions).sort((a, b) => (keys.get(a.tutor) || a.tutor).localeCompare(keys.get(b.tutor) || b.tutor));
  if (!trend.length) { box.append(el("p", { class: "empty-note", text: t("versionsNone") })); return; }
  const grid = el("div", { class: "trends" });
  for (const tr of trend) {
    const n = tr.points.length, x = i => 8 + i * 84 / (n - 1);
    const plot = el("div", { class: "tplot" });
    for (const y of [0, 50, 100]) plot.append(el("span", { class: "tgrid", style: `bottom:${y}%`, "aria-hidden": "true" }, el("b", { text: y + (y === 100 ? "%" : "") })));
    const line = svg("svg", { class: "tline", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
    const ys = tr.points.map(p => (p.s.passRate == null ? null : 100 - p.s.passRate * 100));
    for (let i = 1; i < n; i++) if (ys[i - 1] != null && ys[i] != null) {
      line.append(svg("line", { class: "seg" + (i === n - 1 ? " last" : ""), x1: x(i - 1), y1: ys[i - 1], x2: x(i), y2: ys[i], "vector-effect": "non-scaling-stroke" }));
    }
    plot.append(line);
    tr.points.forEach((p, i) => {
      if (p.s.passRate == null) return;
      const tip = [p.label, t("cellTip", { p: p.s.good + p.s.flawed, n: p.s.scored }), ciText(p.s), p.firstAt ? t("firstRun", { d: whenShort(p.firstAt) }) : null].filter(Boolean).join(" · ");
      plot.append(el("i", { class: "whisker", style: `left:${x(i)}%;bottom:${p.s.passRange.lo * 100}%;height:${(p.s.passRange.hi - p.s.passRange.lo) * 100}%`, "aria-hidden": "true" }));
      plot.append(el("button", { type: "button", class: "pt" + (i === n - 1 ? " last" : ""), style: `left:${x(i)}%;bottom:${p.s.passRate * 100}%`,
        "data-tip": tip, "aria-label": tr.tutor + " · " + tip, onclick: () => showRuns({ focus: { tutor: tr.tutor, version: p.key } }) }));
    });
    const ticks = el("div", { class: "tx", "aria-hidden": "true" }, tr.points.map((p, i) => el("span", { class: i === 0 ? "first" : i === n - 1 ? "last" : "", style: `left:${x(i)}%`, text: p.label })));
    const d = tr.delta, sign = d == null ? "" : d > 0 ? "+" : d < 0 ? "−" : "±";
    const deltaBox = el("div", { class: "tdelta" + (tr.clear ? (d < 0 ? " down" : " up") : "") },
      el("span", { class: "d", text: d == null ? "—" : sign + Math.abs(Math.round(d * 100)) }),
      el("span", { class: "u" }, d == null ? t("versionsNoBasis") : t("pts") + " · " + t("vsPrev"), d == null ? null : el("br"), d == null ? null : (tr.clear ? t("sigClear") : t("sigNoise"))));
    grid.append(el("figure", { class: "trend" },
      el("figcaption", null, el("span", { class: "tkey", text: keys.get(tr.tutor) || "?" }), el("strong", { text: tr.tutor })),
      deltaBox, plot, ticks,
      el("p", { class: "tbasis", text: tr.cells ? t("versionsBasis", { n: tr.cells }) : "" })));
  }
  box.append(grid);
}

// Compare: two setups side by side. What differs comes first, because a result only means something when exactly one
// thing changed. Runs are matched on the card versions and languages both sides scored (see M.compareSetups).
// A setup part's name inside a sentence: lower case in English ("mixes more than one tutor prompt").
const partInText = part => (st.lang === "zh" ? t("part_" + part) : t("part_" + part).toLowerCase());
const shortHash = x => String(x).replace(/sha256:([0-9a-f]{8})[0-9a-f]+/g, "$1");
// A tutor prompt by its name and version, with the start of its hash (the hash is what the comparison uses).
function promptName(hash) {
  if (!hash || hash === "null") return null;
  const p = ((st.dataset && st.dataset.tutorPrompts) || []).find(x => x.hash === hash);
  return (p && p.id ? p.id + " " + (p.version || "") + " · " : "") + shortHash(hash);
}
function partValue(part, value) {
  if (part === "tutorPrompt" && (value === "null" || value == null)) return t("promptFromCard");
  if (part === "tutorPrompt") return promptName(value);
  if (/Inference$/.test(part)) { try { const n = M.inferenceName(JSON.parse(value)); return n == null ? "—" : n === "on" ? t("infOnUnknown") : t("infName", { n }); } catch { return value; } }
  if (/Params$/.test(part)) { try { const o = JSON.parse(value); return o ? Object.entries(o).map(([k, v]) => k + "=" + v).join(", ") : "—"; } catch { return value; } }
  return value === "null" || value == null ? "—" : shortHash(value);
}
function renderCompare(vs) {
  const box = $("compare");
  box.append(plateHead("", "compare-title", t("compareTitle"), null, t("compareNote")));
  const list = M.setups(vs).filter(g => g.views.some(v => v.state === "scored"));
  if (list.length < 2) { box.append(el("p", { class: "empty-note", text: t("cmpNone") })); return; }
  const keys = list.map(g => g.key);
  if (!keys.includes(st.cmpA) || !keys.includes(st.cmpB)) {
    // Default: the tutor with the most setups, its previous setup against its newest; else the first two.
    const byTutor = M.groupBy(list, g => g.setup.tutor);
    const most = [...byTutor.values()].sort((a, b) => b.length - a.length)[0];
    [st.cmpA, st.cmpB] = most.length > 1 ? [most[most.length - 2].key, most[most.length - 1].key] : [keys[0], keys[1]];
  }
  const option = g => [g.key, t("setupOption", { t: g.setup.tutor, m: g.setup.tutorModel + (g.setup.tutorPrompt ? " · " + promptName(g.setup.tutorPrompt) : ""), s: g.setup.studentModel || "—", n: g.views.filter(v => v.state === "scored").length,
    d: whenShort(g.firstAt).split(/[ ,]/)[0] + (g.firstAt.slice(0, 10) !== g.lastAt.slice(0, 10) ? "–" + whenShort(g.lastAt).split(/[ ,]/)[0] : "") })];
  const rerender = () => { clear(box); renderCompare(vs); relayout(); };
  box.append(el("div", { class: "pickers" },
    el("div", { class: "picker a" }, select("cmp-a", t("sideA"), st.cmpA, list.map(option), v => { st.cmpA = v; rerender(); })),
    el("button", { type: "button", class: "btn-quiet swap", "aria-label": t("swap"), "data-tip": t("swap"), onclick: () => { [st.cmpA, st.cmpB] = [st.cmpB, st.cmpA]; rerender(); } }, "⇄"),
    el("div", { class: "picker b" }, select("cmp-b", t("sideB"), st.cmpB, list.map(option), v => { st.cmpB = v; rerender(); }))));
  const A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);
  const c = M.compareSetups(A.views, B.views);

  // What differs: every part, the differing ones first and in ink, the same ones quiet.
  const differs = new Set(c.diff.map(d => d.part));
  const rows = [...M.SETUP_PARTS].sort((x, y) => (differs.has(y) ? 1 : 0) - (differs.has(x) ? 1 : 0)).map(part => {
    const a = partValue(part, String(M.setupOf(A.views[0])[part])), b = partValue(part, String(M.setupOf(B.views[0])[part]));
    const nameOnly = c.diff.some(x => x.part === part && x.nameOnly);
    return el("div", { class: "drow" + (differs.has(part) ? " differs" : "") + (nameOnly ? " name-only" : ""), role: "row" },
      el("span", { class: "dpart", role: "rowheader", text: t("part_" + part) }),
      el("span", { class: "dval mono", role: "cell", text: a }),
      el("span", { class: "dval mono", role: "cell", text: differs.has(part) ? b : t("partSame") }));
  });
  box.append(el("div", { class: "block" }, el("h3", { text: t("diffTitle") }),
    el("div", { class: "dtable", role: "table" }, el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A" }), el("span", { role: "columnheader", text: "B" })), rows)));

  // The verdict.
  const names = c.diff.filter(d => !d.nameOnly && !(d.part === "tutorModel" && differs.has("tutor"))).map(d => t("part_" + d.part)).join(st.lang === "zh" ? "、" : ", ");
  const notes = [];
  if (!c.diff.length) notes.push(t("cmpSame"));
  else if (!c.changes) notes.push(t("cmpSameNamed"));
  else if (c.changes === 1) notes.push(t("cmpOne", { p: names }));
  else notes.push(t("cmpMany", { n: c.changes, p: names }));
  if (c.nameOnly && c.changes) notes.push(t("cmpNameOnly"));
  for (const m of c.mixed) notes.push(t("cmpMixed", { s: m.side.toUpperCase(), p: partInText(m.part) }));
  if (c.diff.length && !c.cells) notes.push(t("cmpNoCells"));
  const d = c.delta, sign = d == null ? "" : d > 0 ? "+" : d < 0 ? "−" : "±";
  const verdict = el("div", { class: "cmp-verdict" + (c.changes > 1 || c.mixed.length ? " unsure" : "") },
    c.changes && c.cells ? el("div", { class: "tdelta" + (c.clear && c.changes === 1 && !c.mixed.length ? (d < 0 ? " down" : " up") : "") },
      el("span", { class: "d", text: d == null ? "—" : sign + Math.abs(Math.round(d * 100)) }),
      el("span", { class: "u" }, t("cmpBvsA"), el("br"), c.clear ? t("sigClear") : t("sigNoise"))) : null,
    el("div", { class: "cmp-notes" }, notes.map(n => el("p", { text: n }))));
  box.append(verdict);
  if (!c.changes || !c.cells) return;

  // Overall and per card–language: A and B as letters on a 0–100% track, joined by a hairline.
  const chart = el("div", { class: "spread cmp", role: "table", "aria-label": t("cmpCells", { n: c.cells }) });
  chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
    el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
    el("span", { class: "delta", role: "columnheader", text: "B − A" })));
  const row = (label, sa, sb, strong, cell) => {
    const track = el("div", { class: "track", role: "cell", style: "--stack:" + (sa.passRate != null && sb.passRate != null && Math.round(sa.passRate * 50) === Math.round(sb.passRate * 50) ? 2 : 1) });
    if (sa.passRate != null && sb.passRate != null) track.append(el("i", { class: "range", style: `left:${Math.min(sa.passRate, sb.passRate) * 100}%;width:${Math.abs(sb.passRate - sa.passRate) * 100}%` }));
    const same = sa.passRate != null && sb.passRate != null && Math.round(sa.passRate * 50) === Math.round(sb.passRate * 50);
    [["A", sa, 0], ["B", sb, same ? 1 : 0]].forEach(([k, s, stack]) => {
      if (s.passRate == null) return;
      const tip = k + " · " + label + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s);
      track.append(el("span", { class: "mk " + k.toLowerCase(), style: `left:${s.passRate * 100}%;--k:${stack}`, "data-v": s.passRate, "data-tip": tip, "aria-label": tip, tabindex: "0" }, k));
    });
    const dd = sa.passRate != null && sb.passRate != null ? Math.round((sb.passRate - sa.passRate) * 100) : null;
    return el("div", { class: "srow" + (strong ? " overall" : "") + (cell && st.cmpCell === cell ? " open" : ""), role: "row" },
      cell ? el("span", { class: "card", role: "rowheader" }, cellPick(label, cell, st.cmpCell === cell, () => { st.cmpCell = st.cmpCell === cell ? null : cell; rerender(); focusCell(box, cell); }))
        : el("span", { class: "card", role: "rowheader", text: label }), track,
      el("span", { class: "delta num", role: "cell", text: dd == null ? "—" : (dd > 0 ? "+" : dd < 0 ? "−" : "±") + Math.abs(dd) }));
  };
  // Every cell, or only those where B is below A, worst first. A cell opens both sides' conversations beneath it.
  const rate = (x, side) => x[side].passRate;
  const shown = st.cmpDrop === "all" ? c.byCell : M.regressions(c.byCell, rate, DROPS[st.cmpDrop]).map(x => x.row);
  if (st.cmpCell && !shown.some(x => x.cell === st.cmpCell)) st.cmpCell = null;
  chart.append(row(t("cmpOverall"), c.a, c.b, true));
  for (const x of shown) {
    const [id, lang] = x.cell.split("/");
    chart.append(row(id.replace(/@.*/, "") + " · " + langShort(lang), x.a, x.b, false, x.cell));
    if (st.cmpCell !== x.cell) continue;
    const side = g => g.views.filter(v => M.cellKey(v) === x.cell).sort(byCard).map(v => el("li", null,
      el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(v.record.runId) }, mark(v), el("span", { class: "faint", text: "#" + v.record.repeat.index })),
      whyText(v) ? el("span", { class: "small muted", text: whyText(v) }) : null));
    chart.append(pairRow([["A", side(A)], ["B", side(B)]], () => { st.cmpCell = null; rerender(); focusCell(box, x.cell); }));
  }
  if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
  box.append(dropTabs(st.cmpDrop, c.byCell, rate, k => { st.cmpDrop = k; rerender(); }),
    el("div", { class: "spread-box" }, chart), el("p", { class: "plate-foot", text: t("cmpCells", { n: c.cells }) }));
}
// Which cells a comparison lists: all, or only those where B is lower than A (by any amount, 10 or 20 points), with
// how many each choice keeps.
function dropTabs(current, rows, rate, set) {
  const n = k => (k === "all" ? rows.length : M.regressions(rows, rate, DROPS[k]).length);
  return el("div", { class: "drop-bar" },
    el("div", { class: "tabs", role: "group", "aria-label": t("dropLabel") }, ["all", "down", "10", "20"].map(k => el("button", { type: "button", class: "tab",
      "aria-pressed": current === k ? "true" : "false", onclick: () => set(k) }, t("drop_" + k) + " ", el("span", { class: "count", text: String(n(k)) })))),
    current !== "all" ? el("p", { class: "small muted", text: t("dropNote") }) : null);
}
// A cell's name as a button that opens or closes its two lists of conversations.
const cellPick = (label, cell, open, toggle) => el("button", { type: "button", class: "cell-pick", "data-cell": cell, "aria-expanded": open ? "true" : "false",
  "data-tip": t("cellOpen"), onclick: toggle }, label, el("span", { class: "chev", "aria-hidden": "true", text: open ? "−" : "+" }));
// After a re-render, keeps the keyboard on the cell that was just opened or closed.
const focusCell = (box, cell) => { const b = [...box.querySelectorAll(".cell-pick")].find(x => x.getAttribute("data-cell") === cell); if (b) b.focus({ preventScroll: true }); };
// The conversations of one cell, A beside B (one above the other on a phone).
function pairRow(sides, close) {
  return el("div", { class: "pair-row", role: "row" }, el("div", { class: "pair", role: "cell" },
    el("div", { class: "pair-cols" }, sides.map(([s, items]) => el("div", { class: "pair-side " + s.toLowerCase() },
      el("h4", null, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), t("pairSide", { n: items.length })),
      items.length ? el("ul", null, items) : el("p", { class: "small faint", text: t("pairNone") })))),
    el("div", { class: "pair-foot" }, el("button", { type: "button", class: "btn-quiet", onclick: close }, t("pairClose")))));
}

// What needs a person: two numbers, each opens the matching list.
function renderAttention(vs) {
  const box = $("attention");
  const pending = vs.filter(v => v.state === "needs_review").length, spot = vs.filter(isSpot).length;
  box.append(plateHead("V", "attention-title", t("attentionTitle")));
  if (!pending && !spot) { box.append(el("p", { class: "empty-note", text: t("nothingPending") })); return; }
  const ask = (n, label, go) => el("button", { type: "button", class: "ask", onclick: go, disabled: !n },
    el("span", { class: "n", text: String(n) }), el("span", { class: "l", text: label + " →" }));
  box.append(el("div", { class: "asks" },
    ask(pending, t("askPending"), () => showRuns({ state: "needs_review" })),
    ask(spot, t("askSpot"), () => showRuns({ spot: true }))));
}
function spotText(v) {
  const c = M.studentChecks(v.record);
  return [...c.softFlags.map(code), c.rewrites ? t("rewrites", { n: c.rewrites }) : null, c.discardedAttempts ? t("discarded", { n: c.discardedAttempts }) : null,
    ...v.reviewFlags.map(code), v.fixedTestSkipped ? t("fixedTestSkipped") : null].filter(Boolean).join("、");
}
