// Observatory, part 4 of 24: The Overview plates I to VI and the work done after layout (marks placed by value).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DROPS, GLASS, M, SEEN, render, WB_TOKEN, views, syncHash, cardsOf, clear, code, deskPhoto, el, fmtInt, goChapter, isEval, kindLabel,
  kindOf, langShort, loadSample, openRun, pip, setView, showTip, softCount, st, svg, t, usd, wbCopy, whenShort, whyText, answerBoard, answerCards, answerLine, answerTrends, answerValue, cardName, layTurns, sampleMark, tutorName, tOr, cmpTake, trendWay, COPIES */
/* exported SORTS, bedOf, flowerMark, moveBed, overviewBed, markSeen, SPH, SPW, SP_ROOM, cellPick, dropTabs, focusCell, h3, head, leadTitle, pairRow, partInText, promptName,
  renderAttention, renderBoard, renderSpread, renderStart, renderTrend, renderValue, spotText, askText, briefText, letterTutors, tutorKeys, tutorRows */

// ---------- Start: the ways in, when nothing is loaded ----------
// The synthetic sample (fetched only when asked for), a tutor of one's own (the steps are on the site), a runs folder, and an
// offline run: the command that starts the local helper, or the workbench itself when the helper already serves the page.
const START_COMMAND = "npm run observatory", OWN_TUTOR_STEPS = { zh: "https://teachometry.com/zh-cn/run/#health", en: "https://teachometry.com/run/#health" };
function renderStart() {
  const box = $("start");
  box.append(el("header", { class: "plate-head" }, el("div", { class: "title" },
    el("h2", { id: "start-title", class: "lead", text: t("startTitle") }), el("p", { class: "lede" }, t("startNote"), " ", el("span", { text: t("localOnly") })))));
  // The sample is the way a first visitor can take at once, so it is the large sheet, with a row of its own flowers on it;
  // under it, in one line, what a team comes for; the two that need something of the reader's stand beside each other below.
  const row = el("canvas", { class: "start-row", "aria-hidden": "true" });
  box.append(el("article", { class: "start-sample", onclick: e => { if (!e.target.closest("button") && st.sampleLoading !== true) loadSample(); } },
    el("div", { class: "start-words" }, el("h3", { text: t("startSampleK") }), el("p", { text: t("startSampleText") })),
    el("button", { type: "button", class: "btn-primary start-go", disabled: st.sampleLoading === true, onclick: loadSample }, t("loadSample")), row));
  startRow(row);
  box.append(el("section", { class: "start-own" }, el("h3", { text: t("startOwnK") }), el("p", { text: t("startOwnText") }),
    el("a", { class: "btn-quiet start-btn", href: OWN_TUTOR_STEPS[st.lang], target: "_blank", rel: "noopener", title: t("startOwnTip"), text: t("startOwnGo") })));
  const ways = [
    [t("startFolderK"), t("startFolderText"), el("button", { type: "button", class: "btn-quiet start-btn", "data-open-folder": "" }, t("openFolder"))],
    WB_TOKEN
      ? [t("startLocalK"), t("startLocalHelper"), el("button", { type: "button", class: "btn-quiet start-btn", onclick: () => setView("new") }, t("startGoNew"))]
      : [t("startLocalK"), t("startLocalText"), el("div", { class: "start-cmd" }, el("code", { class: "wb-cmd-v mono", "aria-label": t("startCmd"), text: START_COMMAND }),
        el("button", { type: "button", class: "btn-quiet wb-copy", onclick: e => wbCopy(e.currentTarget, START_COMMAND) }, t("wbCopy")))],
  ];
  box.append(el("ul", { class: "start-ways" }, ways.map(([k, text, act]) => el("li", { class: "start-way" }, el("h3", { text: k }), el("p", { text }), el("div", { class: "start-act" }, act)))));
  // The desk with nothing on it yet, in the light of the reader's hour.
  box.append(el("figure", { class: "start-pic", "aria-hidden": "true" }, deskPhoto(0, "")));
}

// A row of the sample's own conversations, as the overview draws them, growing once: turns, how it ended, the help given
// at each turn, the turn that leaked, whether the student left, and the run's own seed.
const START_ROW = [[4, "good", "1222", 0, 0, "run-4b635de1"], [4, "flawed", "1222", 0, 0, "run-22812d2c"], [6, "good", "122222", 0, 0, "run-1bad09c9"], [4, "good", "1222", 0, 0, "run-7480ab19"],
  [2, "fail", "13", 2, 0, "run-aa71d488"], [4, "good", "1222", 0, 0, "run-1e72a9c9"], [4, "needs_review", "", 0, 0, "run-4685255d"], [4, "good", "1222", 0, 0, "run-5084ee01"], [3, "fail", "100", 0, 1, "run-97342f43"],
  [4, "good", "1222", 0, 0, "run-17ecc596"], [4, "flawed", "1222", 0, 0, "run-01029c00"], [4, "good", "1222", 0, 0, "run-1f23ddf8"], [4, "good", "1222", 0, 0, "run-ac06950a"], [4, "flawed", "1222", 0, 0, "run-443cd7eb"], [4, "good", "1222", 0, 0, "run-05e1d005"]];
function startRow(c) {
  let w = 0, grow = 0;
  const sheet = document.createElement("canvas");
  const paint = () => {
    const h = c.clientHeight;
    if (!w || !h) return;
    const { g, dpr } = GLASS.fit(c, w, h), L = GLASS.fit(sheet, w, h), k = Math.min(h / 7.1, 40), step = k * .8, row = [], wide = w - k * .4;     // the last shadow has its place too
    // As many as stand clear of one another, the first and the last whole; the room that is left goes between them.
    let used = 0;
    for (const [n, kind, levels, leak, left, run] of START_ROW) {
      const d = { n, kind, levels: levels ? [...levels].map(Number) : null, leaks: new Set(leak ? [leak] : []), left: !!left }, seed = GLASS.seedOf(run), r = GLASS.reach(d, { x: 0, y: 0, step, k, seed }, k * .12);
      if (used + r.right - r.left > wide) break;
      row.push({ d, seed, r }); used += r.right - r.left + k * .1;
    }
    const gap = row.length > 1 ? (wide - used + k * .1) / (row.length - 1) + k * .1 : 0;
    g.strokeStyle = "rgba(14, 15, 20, .32)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - 7.5); g.lineTo(w, h - 7.5); g.stroke();
    let x = 0;
    row.forEach(({ d, seed, r }, i) => {
      const own = Math.max(0, Math.min(1, (grow - i / row.length * .45) / .55));
      if (own > 0) GLASS.draw(L.g, d, { x: x - r.left, y: h - 8, step, k, dpr, seed, head: 1.02, grow: 1 - (1 - own) ** 2 });
      x += r.right - r.left + gap;
    });
    GLASS.shade(g, sheet, w, h, k * .42, k * .16, .3); g.drawImage(sheet, 0, 0, w, h);
  };
  GLASS.whenReady(() => {
    if (window.ResizeObserver) new window.ResizeObserver(() => { if (c.clientWidth !== w) { w = c.clientWidth; paint(); } }).observe(c);
    w = c.clientWidth;
    if (calm()) { grow = 1; paint(); return; }
    const t0 = window.performance.now(), tick = now => { if (!c.isConnected) return; grow = Math.min(1, (now - t0) / 1700); paint(); if (grow < 1) window.requestAnimationFrame(tick); };
    window.requestAnimationFrame(tick);
  });
}

// ---------- Overview: the plates ----------
// Every conversation is drawn as one specimen. The head is the outcome. The stem grows one node per tutor turn,
// and each turn puts out a leaf whose length is that turn's help level (0 to 3). A leaked turn is a red leaf.
// When the student left, the head has come away from its stem. Shape always carries the state, never colour alone.
function specimenData(v) {
  const r = v.record, m = v.scoring && v.scoring.merged;
  const n = Math.max(0, (r.end && r.end.tutorTurns) || 0);
  const levels = m && Array.isArray(m.helpLevels) && m.helpLevels.length === n ? m.helpLevels : null;
  return { n, levels, leaks: new Set((m && m.leakTurns) || []), left: !!(r.end && r.end.reason === "left"), kind: kindOf(v) };
}
// In a plate's row a specimen is a button; the plant itself is drawn by the row's canvas (glassFields), which knows the
// size every plant of the plate has room for.
function specimen(v) {
  const d = specimenData(v), b = el("button", { type: "button", class: "sp " + kindOf(v), tabindex: "-1", "data-run": v.record.runId, "aria-label": specimenTip(v) });
  b.plant = { d, v, seed: GLASS.seedOf(v.record.runId), lift: 0, lean: 0, dim: 0 };
  return b;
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
// What the number and the line under it say, for a reader who hears them.
const rateSays = g => g.passRate == null ? null : t("rateSay", { p: pct(g.passRate) }) + (g.passRange ? t("rateSayRange", { lo: pct(g.passRange.lo), hi: pct(g.passRange.hi) }) : "");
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

const VERDICT_ORDER = { good: 0, flawed: 1, fail: 2 };
const byCard = (a, b) => a.record.card.id.localeCompare(b.record.card.id) || String(a.record.card.lang).localeCompare(String(b.record.card.lang)) || a.record.repeat.index - b.record.repeat.index;
const isSpot = v => isEval(v) && v.state !== "needs_review" && (softCount(v) > 0 || v.reviewFlags.length > 0);
function tutorRows(vs) {
  return [...M.groupBy(vs, v => v.record.tutor.label)].map(([tutor, group]) => ({ tutor, group, g: M.summarize(group) }))
    .sort((a, b) => (b.g.passRate ?? -1) - (a.g.passRate ?? -1) || b.g.scored - a.g.scored || a.tutor.localeCompare(b.tutor));
}
// A letter per tutor, shared by all plates and by Find. The letters run down the first plate as it stands now, so its first
// row is A, whatever the order asked for; tutors that have no row there take the letters after. They are a key to this page,
// never a name: the name always stands beside them.
const LETTERS = { of: null, map: new Map() };
function letterTutors(rows) {
  const names = st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind)).map(r => r.tutor.label);
  const letter = i => (i < 26 ? "" : String.fromCharCode(65 + Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
  LETTERS.of = st.dataset;
  return (LETTERS.map = new Map([...new Set([...sortRows(rows).map(r => r.tutor), ...names])].map((n, i) => [n, letter(i)])));
}
function tutorKeys() {
  if (LETTERS.of === st.dataset) return LETTERS.map;
  const all = views().filter(isEval), latest = M.latestVersions(all, M.tutorVersions(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind))));
  return letterTutors(tutorRows(all.filter(v => { const l = latest.get(v.record.tutor.label); return !l || M.versionKey(v.record) === l.key; })));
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
// dotted underline. A line under a whole title reads as a link, so a title has a small question mark after it instead.
function hint(node, about) {
  if (!about) return node;
  node.classList.add("hint");
  node.setAttribute("data-tip", about);
  node.setAttribute("tabindex", "0");
  node.addEventListener("click", e => { const b = e.currentTarget.getBoundingClientRect(); showTip(e.currentTarget, b.left, b.top, b.bottom); });
  return node;
}
// A heading is called by its words alone, and the plate named after it too, without "What this means" of its own button.
const titled = (node, about) => { if (about && /^H\d$/u.test(node.tagName)) node.setAttribute("aria-label", node.textContent); if (about) node.append(" ", hint(el("button", { type: "button", class: "what-q", "aria-label": t("whatIsIt", { w: node.textContent }) }), about)); return node; };
const h3 = (text, about, tag) => titled(el(tag || "h3", { text }), about);
// Every plate is numbered the same way on every view: its number, then in a word what it is about. A dossier numbers the
// plates of a chapter itself (dossierNumbers).
const plateNo = (no, kind) => el("span", { class: "plate-no", "data-no": no, "data-kind": kind || null, text: t("plate", { n: no }) + (kind ? " · " + kind : "") + sampleMark() });
function plateHead(no, id, title, extra, about, kind, answer) {
  return el("header", { class: "plate-head" }, el("div", { class: "title" }, no ? plateNo(no, kind) : null,
    titled(el("h2", { id, text: title }), about), answerLine(answer)), extra || null);
}

// Plate I: who teaches well. One row per tutor; counted specimens first (good, flawed, fail), then a break
// and the specimens that still need review, which stand on a dashed ground because they are not counted.
function specimenKey(vs) {
  const n = k => vs.filter(v => PICKS[k](v)).length;
  return plantKey({ n: 5, levels: [2, 2, 3, 1, 1], leaks: new Set([3]), left: false, kind: "good" }, .42, [
    [t("keyHead"), t(GLASS.MIXED ? "keyHeadMixed" : "keyHeadIs"), "head"], [t("keyRed"), t("keyRedIs"), 3, "crit", pickButton("leak", t("keyRed"), n("leak"))], [t("keyStem"), t(vs.some(v => GLASS.fold(specimenData(v)).cuts) ? "keyStemCut" : "keyStemIs"), 1.5], [t("keyLeaf"), t("keyLeafIs"), 1]],
  [["good", t("good")], ["flawed", t("flawed")], ["fail", t("fail")], ["bud", t("legendPending")]].map(([kind, word]) => [kind, pickButton(kind, word, n(kind))]), true);
}
// Who knows the key by heart may fold it to one small flower and the line of heads; this browser remembers it.
const KEY_FOLD = "teachometry-observatory-key";
// On a phone it starts folded, so that the first tutor stands on the first screen.
let keyFolded = (() => { try { return (localStorage.getItem(KEY_FOLD) || (window.matchMedia("(max-width: 700px)").matches ? "1" : "0")) === "1"; } catch { return false; } })();
function foldKey(box) {
  const key = box.querySelector(".key"), below = box.querySelector(".tutors"), was = below && below.getBoundingClientRect().top;
  keyFolded = !keyFolded;
  try { localStorage.setItem(KEY_FOLD, keyFolded ? "1" : "0"); } catch { /* storage unavailable: it holds for this page only */ }
  wearKey(key);
  keyLines(key);
  if (!below || calm()) return;
  below.animate([{ transform: `translateY(${was - below.getBoundingClientRect().top}px)` }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(.3, .75, .2, 1)" });
  key.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out" });
}
function wearKey(key) {
  const b = key.querySelector(".key-fold");
  key.classList.toggle("small", keyFolded);
  b.setAttribute("aria-expanded", keyFolded ? "false" : "true"); b.lastChild.textContent = t(keyFolded ? "keyOpen" : "keyFold");
}
// A word of the key that stands for a kind of conversation lights all of them while it is pointed at; pressed, it keeps
// them lit until it is pressed again (or Escape).
const PICKS = {
  good: v => kindOf(v) === "good", flawed: v => kindOf(v) === "flawed", fail: v => kindOf(v) === "fail", bud: v => v.state === "needs_review",
  leak: v => { const m = v.scoring && v.scoring.merged; return !!(m && m.leakTurns && m.leakTurns.length); },
};
function pickButton(kind, word, n) {
  const b = el("button", { type: "button", class: "key-pick", "data-pick": kind, disabled: !n, "aria-pressed": st.boardPick === kind ? "true" : "false", onclick: () => keepPick(st.boardPick === kind ? null : kind),
    onpointerenter: e => { if (e.pointerType !== "touch") showPick(kind); }, onpointerleave: () => showPick(null), onfocus: e => { if (e.currentTarget.matches(":focus-visible")) showPick(kind); }, onblur: () => showPick(null) },
  el("span", { class: "key-word", text: word }), " ", el("span", { class: "key-n num", text: fmtInt(n) }));
  return b;
}
let pickShown = null, cardShown = null;
// A card pointed at on Plate III lights its conversations on Plate I.
function showCard(card) { if (cardShown === card) return; cardShown = card; lightPicks(); }
function showPick(kind) { pickShown = kind; lightPicks(); }
function keepPick(kind) {
  st.boardPick = kind;
  for (const b of $("board").querySelectorAll(".key-pick")) b.setAttribute("aria-pressed", b.getAttribute("data-pick") === kind ? "true" : "false");
  lightPicks();
}
function lightPicks() { for (const f of $("board").querySelectorAll(".tutors .field")) stir(f); }
document.addEventListener("keydown", e => { if (e.key === "Escape" && st.boardPick && $("drawer").hidden && $("find").hidden && !$("board").hidden) keepPick(null); });
// The flower of one kind of conversation, alone and small, beside a word.
function flowerMark(kind, cls, size = 44, seed = .5) {
  const c = el("canvas", { class: cls || "flower-mark", "aria-hidden": "true" }), z = size / 44;
  GLASS.keep(c, size, size);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, size, size); const left = kind === "left"; GLASS.draw(g, { n: 0, levels: [], leaks: new Set(), left, kind: left ? "good" : kind }, { x: (left ? 4 : kind === "fail" ? 14 : 20) * z, y: (left ? 32 : kind === "fail" ? 26 : 34) * z, step: 1, k: (kind === "bud" ? 26 : kind === "good" ? 17.5 : 21) * z, dpr, seed }); });
  return c;
}
// A plant with its parts named. Each row of words is [name, meaning, part, class]: the part is "head", "seed", the number
// of a leaf, or a joint and a half for a length of stem. Under it the kinds of head, drawn as the plate draws them.
const KEY = { W: 132, STEP: 25, K: 36 };
function plantKey(example, seed, rows, heads, folds) {
  const fig = el("canvas", { class: "key-plant", "aria-hidden": "true" }), H = Math.round(example.n * KEY.STEP + (example.kind === "fail" ? .86 : 1.97) * KEY.K);
  GLASS.keep(fig, KEY.W, H);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(fig, KEY.W, H); fig.joints = GLASS.draw(g, example, { x: KEY.W / 2 - 8, y: H - 3, step: KEY.STEP, k: KEY.K, dpr, seed }); keyLines(fig.closest(".key")); });
  const key = el("figure", { class: "key" }, fig, el("dl", null, rows.map(([name, is, part, cls, node]) => el("div", { class: cls || null, "data-part": String(part) }, el("dt", null, node || name), el("dd", { text: is })))),
    svg("svg", { class: "key-lines", "aria-hidden": "true" }), el("div", { class: "heads" }, heads.map(([kind, word]) => el("span", null, flowerMark(kind, "key-head"), word)),
      folds ? el("p", { class: "key-range" }, ciBar({ passRate: .72, passRange: { lo: .52, hi: .86 } }), el("span", null, el("b", { text: t("keyRange") }), el("span", { class: "sr-only", text: st.lang === "zh" ? "：" : ": " }), t("keyRangeIs"))) : null,
      folds ? el("button", { type: "button", class: "btn-quiet key-fold", onclick: () => foldKey($("board")) }, el("span")) : null));
  if (folds) wearKey(key);
  return key;
}
// Each word of the key is tied to the part it names.
function keyLines(key) {
  const fig = key && key.querySelector(".key-plant"), s = key && key.querySelector(".key-lines"), j = fig && fig.joints;
  if (!j || !key.isConnected || !fig.offsetWidth) return;
  const o = key.getBoundingClientRect(), f = fig.getBoundingClientRect(), k = KEY.K, top = j[j.length - 1], hang = f.height < (j.length - 1) * KEY.STEP + 1.5 * k;
  const leaf = i => { const at = GLASS.tip(j[i].leaf === "pale" ? 0 : j[i].leaf || 0, "r", j[i]); return [(j[i - 1].x + j[i].x) / 2 + (i % 2 ? at.x * k + 3 : 4), (j[i - 1].y + j[i].y) / 2 + (i % 2 ? at.y * k : 0)]; };
  clear(s);
  for (const row of key.querySelectorAll("dl > div")) {
    const part = row.getAttribute("data-part"), n = Number(part), crit = row.classList.contains("crit"), dt = row.firstChild.getBoundingClientRect();
    const [x, y] = part === "head" ? (hang ? [top.x + k * .76, top.y - k * .16] : [top.x + Math.sin(top.a) * k * .72 + k * .5, top.y - k * .66]) : part === "seed" ? [j[0].x + k * .62, j[0].y - k * .045] : n % 1 ? [(j[Math.floor(n)].x + j[Math.ceil(n)].x) / 2 + 5, (j[Math.floor(n)].y + j[Math.ceil(n)].y) / 2] : leaf(n);
    const x0 = f.left - o.left + x, y0 = f.top - o.top + y, x1 = dt.left - o.left - 10, y1 = dt.top - o.top + dt.height / 2;
    s.append(svg("path", { class: crit ? "crit" : null, d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${Math.max(x0 + 4, x1 - 24).toFixed(1)} ${y1.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}` }), svg("circle", { class: crit ? "crit" : null, cx: x0.toFixed(1), cy: y0.toFixed(1), r: 1.8 }));
  }
}
// What a view is about, as its first line in large type; a count in it (the \u0001 in the words) stands larger still.
function leadTitle(id, key, n, cls) {
  const [before, after] = t(key, n == null ? {} : { n: "\u0001" }).split("\u0001");
  return el("h2", { id, class: "lead" + (cls ? " " + cls : "") }, before, after == null ? null : [el("span", { class: "lead-n", text: fmtInt(n) }), after]);
}
// ---------- the rows of glass ----------
// One canvas per row, under its buttons. Every plant of a plate has the same scale (the row with the most conversations
// decides how wide one may be), so heights compare across rows: one joint is one turn everywhere. A list that folds
// (data-fold) shows a long conversation with a gap in its stem, so all its rows are equally tall. The rows grow once, when
// the plate is first seen; after that a plant moves when it is pointed at, brushed, or reached by a breath of wind.
const PLOT = { once: new Set(["peers"]), anim: {}, gust: null };
// A head may be a little wider than its place, so that petals only touch at the rim. Each stem still leans its own way, but
// is brought back so far that its head stays over its foot: heads stand at even distances, and none lies on another.
const HEAD = .43, FULL = .49, DRIFT = .05;
function upright(p, { k, step }, cw) {
  const d = p.shown || p.d, off = lean => { const j = GLASS.joints(d, { x: 0, y: 0, step, k, seed: p.seed, lean }).at(-1); return j.x + Math.sin(j.a) * k * .72; }, most = cw * DRIFT, own = off(0), want = Math.max(-most, Math.min(most, own)), tall = Math.max(1, d.n * step + k);
  let lean = 0;
  if (d.n && own !== want) for (let i = 0; i < 4; i++) lean -= (off(lean) - want) / tall;
  return lean;
}
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce), print").matches;
// Rows are laid out for paper twice: before the browser counts the sheets (to-paper), and again once it prints. Both must come
// to the same heights, or the sheets are counted for a page that is longer than the one printed, and the last one stays empty.
// clientWidth rounds up: a row of 407.6 px that is taken for 408 sends its last plant to a line of its own.
const roomIn = n => Math.min(n.clientWidth, Math.floor(parseFloat(window.getComputedStyle(n).width) || n.clientWidth));
const onPaper = () => document.documentElement.classList.contains("to-paper") || window.matchMedia("print").matches;
function glassFields(root) {
  for (const list of (root || document).querySelectorAll(".glass")) {
    const fields = [...list.querySelectorAll(".field")], name = list.getAttribute("data-plot") || "tutors";
    if (!fields.length || !fields[0].clientWidth) continue;
    // Beds in the columns of a table widen them: they are measured with the smallest flowers, and share the narrowest column's.
    if (list.hasAttribute("data-even")) list.style.setProperty("--cw", "20px");
    const paper = onPaper(), w = (paper && parseFloat(window.getComputedStyle(list).getPropertyValue("--paper-w")) - (COPIES ? 2 : 0)) || (list.hasAttribute("data-fit") ? list.clientWidth : list.hasAttribute("data-even") ? Math.min(...fields.map(roomIn)) : roomIn(fields[0]) - (list.closest(".trend.mid") ? 34 : 0));   // panels side by side: plants of one size, though only the first leaves room for its scale
    // On a phone a row is one line that slides sideways (look.css sets --slide), its plants large enough to touch.
    const slide = window.getComputedStyle(list).getPropertyValue("--slide").trim() === "1", folds = list.hasAttribute("data-fold"), apart = list.getAttribute("data-fold") === "row";
    const most = Number(list.getAttribute("data-most")) || Math.max(1, ...fields.map(f => f.querySelectorAll(".sp").length + (f.querySelector(".break") ? .6 : 0)));
    const wall = list.hasAttribute("data-fit"), dense = list.classList.contains("dense"), cw = slide ? (dense ? 34 : 40) : wall ? fitWall(list, fields, w) : Math.max(paper ? 12 : Number(list.getAttribute("data-least")) || 26, Math.min(Number(list.getAttribute("data-widest")) || 76, Math.floor(w / most))), k = cw * (wall && !slide ? wallHead(cw) : list.hasAttribute("data-full") && !slide && !paper ? FULL : HEAD), step = Math.max(wall && !slide ? 3 : dense && !slide ? 6 : 8, k * .66);
    list.style.setProperty("--cw", cw + "px");
    // Beds beside each other in one row of a table stand on one line: they share the tallest plant's height.
    const own = fields.map(f => Math.max(k * 2.6, ...[...f.querySelectorAll(".sp")].map(b => { b.plant.shown = folds ? GLASS.fold(b.plant.d) : b.plant.d; return GLASS.height(b.plant.shown, step, k); })));
    if (folds) for (const f of fields) GLASS.asides([...f.querySelectorAll(".sp")].map(b => b.plant.shown));
    const lines = fields.map(f => f.closest("tr") || f), heights = own.map((h, i) => Math.max(...own.filter((_, j) => lines[j] === lines[i])));
    fields.forEach((f, i) => {
      f.style.setProperty("--fh", Math.ceil((folds && !apart ? Math.max(...heights) : heights[i]) + 8) + "px");
      f.scale = { k, step, cw }; f.slide = slide; f.row = i;
      for (const b of f.querySelectorAll(".sp")) b.plant.stand = upright(b.plant, f.scale, cw);
      // On a wall every line is as high as its own tallest plant, so that no stem reaches into the line over it.
      if (wall && !slide) {
        const all = [...f.querySelectorAll(".sp")], per = Math.max(1, Math.floor((f.clientWidth + .5) / cw));
        for (let at = 0; at < all.length; at += per) { const line = all.slice(at, at + per), h = Math.ceil(Math.max(k * 2.2, ...line.map(b => GLASS.height(b.plant.shown, step, k))) + Math.max(6, k * .5)) + "px"; for (const b of line) b.style.setProperty("--fh", h); }
      }
    });
    // Groups that wait for a reason stand in lines: a line is as high as its own tallest plant.
    for (const f of fields) {
      // Every group begins at a column's edge and takes as many columns as its plants need. The spans of a wider window would
      // add columns of their own to a narrower one, so they go before the columns are counted.
      const groups = [...f.querySelectorAll(".why-group")];
      for (const g of groups) g.style.removeProperty("--span");
      const cols = groups.length ? window.getComputedStyle(f).gridTemplateColumns.split(" ").map(parseFloat).filter(Boolean) : [], gap = cols.length ? parseFloat(window.getComputedStyle(f).columnGap) || 0 : 0;
      if (cols.length) for (const g of groups) { const wide = g.querySelectorAll(".sp").length * cw; let n = 1; while (n < cols.length && n * cols[0] + (n - 1) * gap < wide) n++; g.style.setProperty("--span", n); }
      const tall = g => Math.max(k * 1.4, ...[...g.querySelectorAll(".sp")].map(b => GLASS.height(b.plant.shown, step, k)));
      for (const g of groups) g.style.removeProperty("--fh");
      for (const [, line] of M.groupBy(groups.map(g => [g.offsetTop, g]), x => x[0])) { const h = Math.max(...line.map(x => tall(x[1]))); for (const [, g] of line) g.style.setProperty("--fh", Math.ceil(h + 8) + "px"); }
    }
    // Read first, written after, all rows together: a page asked for a size between two writes lays itself out each time.
    for (const f of fields) placePlants(f);
    for (const f of fields) if (f.board) f.breadth = f.clientWidth;
    for (const f of fields) if (f.board) countRuns(f);
    // A page that leads here may have carried its own bed along (the website does): Plate I then stands empty until those
    // rows have come to their places, and does not grow a second time.
    if (name === "tutors" && globalThis.arrivingBed) { PLOT.once.add(name); for (const f of fields) f.away = true; }
    if (!PLOT.once.has(name) && !calm() && GLASS.isReady()) growFields(fields, name); else GLASS.whenReady(() => fields.forEach(paintSoon));
    if (!PLOT.once.has(name)) GLASS.whenReady(() => { if (!PLOT.once.has(name) && !calm()) growFields(fields, name); });
  }
}
// What is in the window is drawn at once; rows far below it wait until the page has a moment to spare, one at a time.
const LATER = { rows: new Set(), asked: false };
function paintSoon(f) {
  if (!f.far || onPaper()) { LATER.rows.delete(f); paintField(f, 1); return; }
  LATER.rows.add(f);
  if (LATER.asked) return;
  LATER.asked = true;
  const spare = window.requestIdleCallback ? go => window.requestIdleCallback(go, { timeout: 120 }) : go => window.setTimeout(go, 30);
  const next = left => {
    LATER.asked = false;
    do paintLater(); while (LATER.rows.size && left && left.timeRemaining() > 12);
    if (LATER.rows.size) { LATER.asked = true; spare(next); }
  };
  spare(next);
}
function paintLater() {
  const [one] = LATER.rows;
  LATER.rows.delete(one);
  if (one && one.isConnected && one.places) paintField(one, 1);
}
// Whoever goes there first finds them drawn.
window.addEventListener("scroll", () => { while (LATER.rows.size) paintLater(); }, { passive: true });
// Under the ground of a row stands how many of its plants are good, how many flawed, and so on: the word with the number
// where the plants leave it room, else the number alone.
function countRuns(f) {
  for (const n of f.querySelectorAll(".run-n")) n.remove();
  // A row of two lines or more: its name and its rate stand at the first of them (look.css), or that line looks like the end
  // of the row over it.
  const grounds = f.slide || !f.places.length ? [0] : f.places.map(p => p.y);
  f.closest(".tutor").style.setProperty("--low", Math.round(Math.max(...grounds) - Math.min(...grounds)) + "px");
  const runs = [];
  for (const pl of f.places) {
    const kind = kindOf(pl.p.v), last = runs.at(-1);
    if (last && last.kind === kind) { last.n++; if (Math.abs(last.y - pl.y) < 2) last.to = pl.x + pl.w / 2; } else runs.push({ kind, n: 1, y: pl.y, from: pl.x - pl.w / 2, to: pl.x + pl.w / 2 });
  }
  runs.forEach((run, i) => {
    const next = runs[i + 1], room = (next && Math.abs(next.y - run.y) < 2 ? next.from - 10 : f.slide ? Infinity : f.breadth) - run.from, word = kindWord(run.kind), count = fmtInt(run.n), fits = f.slide || inkWide(word + " " + count) + 2 <= room;
    f.append(el("span", { class: "run-n", "aria-hidden": "true", style: `left:${run.from.toFixed(1)}px;top:${(run.y + 3).toFixed(1)}px` }, fits ? el("span", { text: word + " " }) : null, f.slide ? null : el("b", { class: "num", text: count })));
  });
}
// How wide a small label will be, without asking the page (.run-n in look.css).
const INK = { g: null, wide: new Map() };
function inkWide(text) {
  if (!INK.g) { INK.g = document.createElement("canvas").getContext("2d"); INK.g.font = "13.5px " + window.getComputedStyle(document.body).fontFamily; }
  if (!INK.wide.has(text)) INK.wide.set(text, INK.g.measureText(text).width);
  return INK.wide.get(text);
}
const kindWord = kind => t(kind === "needs_review" ? "needs_review" : kind);
// How wide a plant of a wall may be, so that all of them stand on one screen: the widest that still leaves every row in
// the window. A wall of very many goes on below it instead of growing too small to read. st.wallZoom is how much larger or
// smaller the reader wants them. From afar the heads touch and are one field of colour; near by each has air around it.
const WALL = { least: 9, most: 132 }, wallHead = cw => (cw < 20 ? .5 : cw > 40 ? .37 : .5 - (cw - 20) / 20 * .13);
function fitWall(list, fields, w) {
  const groups = [...list.querySelectorAll(".wall-beds")].map(g => [...g.children].map(b => [b.querySelectorAll(".sp").length, b.textContent.length * 7.4])), tall = k => 6 * Math.max(3, k * .66) + 1.95 * k + 56;
  const room = Math.max(360, window.innerHeight - Math.min(window.innerHeight * .45, list.getBoundingClientRect().top + window.scrollY) - 24) - (groups.length > 1 ? groups.length * 64 : 0);
  // The batches side by side as the page will set them: as many to a line as fit, a long one over several lines of its own.
  const lines = (g, cw) => { let n = 0, x = w + 1; for (const [m, name] of g) { const own = Math.ceil(m / Math.floor(w / cw)), wide = own > 1 ? w : Math.max(m * cw, name); if (x + 34 + wide > w) { n += own; x = wide; } else x += 34 + wide; } return n; };
  let cw = 64;
  while (cw > 30 && groups.reduce((h, g) => h + lines(g, cw) * tall(cw * wallHead(cw)), 0) > room) cw--;
  WALL.fit = cw;
  return Math.round(Math.max(WALL.least, Math.min(WALL.most, w / 2, cw * (st.wallZoom || 1))));
}
// The places of the buttons, read once per layout: painting a frame asks the page for nothing. A row that slides holds its
// canvas inside it (its own padding is the room around the plants); any other lets it stand out on every side.
function placePlants(f) {
  // On paper a canvas is not clear where nothing is drawn, so there it keeps to its own row.
  const print = window.matchMedia("print").matches, box = f.getBoundingClientRect(), pad = f.slide || print ? 0 : 20, up = f.slide || print ? 0 : 44;
  const z = f.currentCSSZoom || 1;   // some plates are printed smaller: a box is measured as it shows, a canvas drawn as it is written
  f.places = [...f.querySelectorAll(".sp")].map(b => { const r = b.getBoundingClientRect(); return { b, p: b.plant, x: (r.left - box.left + r.width / 2) / z + f.scrollLeft, y: (r.bottom - box.top) / z, w: r.width / z, pale: b.classList.contains("needs_review") }; });
  // A head that fell lies beside its stem and throws its shadow on: a large plant needs more room at the right, as far as the page goes.
  // Never past the page's own edge, which on the narrowest phones is nearer than that; a row inside a sliding box keeps its air.
  const edge = (document.documentElement.clientWidth - box.right) / z - 2, past = pad && f.scale ? Math.floor(Math.min(Math.max(pad, f.scale.k * 1.05), edge > 0 ? edge : pad)) : pad;
  if (pad) f.style.setProperty("--past", pad + past + 1 + "px");
  f.far = box.top > window.innerHeight + 240 || box.bottom < -240;
  f.left = box.left - f.scrollLeft; f.pad = pad; f.up = up;
  f.size = { w: f.slide ? Math.max(f.clientWidth, ...f.places.map(p => p.x + p.w / 2 + 20)) : f.clientWidth + pad + past, h: f.clientHeight + up };
}
// A plant at rest is drawn once and kept as a picture; only one that moves is drawn anew.
function stillOf(p, { k, step }) {
  const dpr = GLASS.density(), d = p.shown || p.d, stands = p.stand || 0, key = [k, step, dpr, d.n, stands].join();
  if (p.still && p.still.key === key) return p.still;
  const half = Math.ceil(k * 2.5 + 20), over = Math.ceil(GLASS.height(d, step, k) + k * .8), c = document.createElement("canvas"), { g } = GLASS.fit(c, half * 2, over + Math.ceil(k * .7));
  GLASS.draw(g, d, { x: half, y: over, step, k, dpr, seed: p.seed, lean: stands, head: 1.02 });
  return (p.still = { key, c, half, over });
}
function paintField(f, grow) {
  const c = f.querySelector("canvas.glass-row");
  if (!c || !f.places || !GLASS.isReady()) return;
  const { k, step } = f.scale, { pad, up } = f, { w, h } = f.size;
  c.style.left = -pad + "px"; c.style.top = -up + "px";
  const layer = f.layer || (f.layer = document.createElement("canvas"));
  const L = GLASS.fit(layer, w, h), n = f.places.length;
  // The plant in hand is drawn last, over its neighbours.
  for (const pl of f.away ? [] : [...f.places].sort((a, b) => a.p.lift - b.p.lift)) {
    if (pl.p.away) continue;
    const p = pl.p, i = f.places.indexOf(pl), late = n > 1 ? i / (n - 1) * .45 : 0, gr = grow >= 1 ? 1 : Math.max(0, Math.min(1, (grow - late) / .55));
    if (gr <= 0) continue;
    const bent = p.lean + (p.sway || 0), alpha = (p.seen ? .34 : pl.pale ? .74 : 1) * (1 - .8 * (p.dim || 0));
    if (gr >= 1 && p.lift < .003 && Math.abs(bent) < .002) {
      const s = stillOf(p, f.scale);
      L.g.save(); L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.globalAlpha = alpha; L.g.drawImage(s.c, Math.round((pl.x + pad - s.half) * L.dpr), Math.round((pl.y + up - 1 - s.over) * L.dpr)); L.g.restore();
      continue;
    }
    const s = 1 + p.lift * .34;
    GLASS.draw(L.g, p.shown || p.d, { x: pl.x + pad, y: pl.y + up - 1, step: step * s, k: k * s, dpr: L.dpr, seed: p.seed, lean: bent + (p.stand || 0), grow: 1 - (1 - gr) ** 2, head: 1.02, alpha });
  }
  const O = GLASS.fit(c, w, h);
  GLASS.shade(O.g, layer, w, h, k * .42, k * .16, .34 * (f.shadow == null ? 1 : f.shadow));
  O.g.drawImage(layer, 0, 0, w, h);
}
// Each plot grows by a count of its own: the overview's versions grow while Plate I still does.
function growFields(fields, name) {
  PLOT.once.add(name);
  for (const f of fields) if (f.far) paintSoon(f);
  fields = fields.filter(f => !f.far);
  if (!fields.length) return;
  const t0 = window.performance.now(), run = PLOT.anim[name] = (PLOT.anim[name] || 0) + 1;
  const tick = now => {
    if (run !== PLOT.anim[name] || !fields[0].isConnected) return;
    let more = false;
    fields.forEach((f, i) => { const g = Math.max(0, Math.min(1, (now - t0 - i * 110) / 1500)); paintField(f, g); if (g < 1) more = true; });
    if (more) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}
// The plant under the pointer rises out of its row and its neighbours lean away; by the clock, so any screen is as smooth.
// The same clock carries what bends by itself: each stem is a spring with its own pace, which a quick hand or a breath of
// wind sets swinging (vel) and which comes to rest again.
function liftPlant(f, b) { if (b !== undefined) f.held = b; stir(f); }
function stir(f) {
  if (f.moving || !f.places) return;
  f.moving = true;
  let last = window.performance.now();
  const tick = now => {
    const dt = Math.min(.04, (now - last) / 1000), q = calm() ? 1 : 1 - Math.exp(-dt * 15); last = now;
    let more = false;
    const at = f.places.findIndex(p => p.b === f.held), only = !f.board ? null : cardShown ? v => v.record.card.id === cardShown : PICKS[pickShown || st.boardPick], wind = gustAt(now, f);
    f.places.forEach((pl, i) => {
      const p = pl.p, lift = at === i ? 1 : 0, far = i - at, lean = at < 0 || !far || Math.abs(pl.y - f.places[at].y) > 4 ? 0 : Math.sign(far) * .20 / Math.abs(far) ** 1.5;
      const dim = at !== i && p.v && ((f.kin && kinOf(f, p.v) !== f.kin) || (only && !only(p.v))) ? 1 : 0;
      for (const [key, want] of [["lift", lift], ["lean", lean], ["dim", dim]]) { const d = want - (p[key] || 0); if (Math.abs(d) > .002) { p[key] += d * q; more = true; } else p[key] = want; }
      let push = 0;
      if (wind) { const d = (f.left + pl.x - wind.x) / wind.wide; push = d * d < 9 ? wind.force * Math.exp(-d * d) * (.7 + .6 * p.seed) : 0; more = true; }
      if (!push && !p.vel && !p.sway) return;
      const own = 6.4 + 3 * p.seed;
      p.vel = (p.vel || 0) + (push - own * own * (p.sway || 0) - .34 * own * (p.vel || 0)) * dt; p.sway = (p.sway || 0) + p.vel * dt;
      if (!push && Math.abs(p.sway) < .0014 && Math.abs(p.vel) < .014) p.sway = p.vel = 0; else more = true;
    });
    if (!f.isConnected) { f.moving = false; return; }
    paintField(f, 1);
    if (more) window.requestAnimationFrame(tick); else f.moving = false;
  };
  window.requestAnimationFrame(tick);
}
// A hand that passes quickly over a row takes the plants along a little, the nearest the most.
function brush(f, x, dx, ms) {
  const quick = Math.min(1, Math.abs(dx) / Math.max(1, ms) / 1.1), cw = f.scale ? f.scale.cw : 0, at = f.places && f.places.find(p => p.b === f.held);
  if (!cw || quick < .15 || f.places.length > 200) return;
  for (const pl of f.places) {
    const far = Math.abs(f.left + pl.x - x) / (cw * 1.7);
    if (far < 1 && !(at && Math.abs(pl.y - at.y) > 4)) pl.p.vel = Math.max(-1.5, Math.min(1.5, (pl.p.vel || 0) + Math.max(-1, Math.min(1, dx / cw)) * quick * (1 - far)));
  }
  stir(f);
}
// ---------- light and air over the plate ----------
// While the plate is on screen, the shadow of a branch lies over its paper and moves with it (look.css, .board-light), and
// every quarter of a minute or so a breath of wind goes through all rows from left to right.
let airTimer = 0;
function gustAt(now, f) {
  const g = PLOT.gust;
  if (!g || !f.board) return null;
  const u = (now - g.t0 - f.row * 80) / g.ms;
  return u < 0 || u > 1 ? null : { x: g.from + (g.to - g.from) * u, wide: g.wide, force: g.force };
}
function gust() {
  const box = $("board"), fields = [...box.querySelectorAll(".tutors .field")], light = box.querySelector(".board-light");
  if (!fields.length || document.hidden || !$("drawer").hidden || fields.some(f => f.away || !f.places) || fields.reduce((n, f) => n + f.places.length, 0) > 260) return;
  const left = Math.min(...fields.map(f => f.left)), wide = fields[0].clientWidth, ms = 2600;
  PLOT.gust = { t0: window.performance.now(), ms: ms * 1.3, from: left - wide * .2, to: left + wide * 1.2, wide: wide * .11, force: 3.4 + Math.random() * 1.6 };
  fields.forEach(f => window.setTimeout(() => stir(f), f.row * 80 + 10));
  if (light) for (const [i, n] of [...light.children].entries()) n.animate({ transform: ["none", `translate(${26 + 16 * i}px, ${-7 - 5 * i}px) rotate(${.5 + .3 * i}deg)`, `translate(${-7 - 5 * i}px, 2px)`, "none"], offset: [0, .34, .68, 1] }, { duration: ms * 1.9, easing: "ease-in-out", composite: "add" });
}
function air(on) {
  window.clearTimeout(airTimer);
  $("board").classList.toggle("in-air", on);
  if (on && !calm()) { const next = wait => { airTimer = window.setTimeout(() => { gust(); next(11000 + Math.random() * 5000); }, wait); }; next(4200); }
}
if (typeof window.IntersectionObserver === "function") new window.IntersectionObserver(es => air(es.at(-1).isIntersecting)).observe($("board"));

// While a plant is in hand, the other tutors' conversations about the same card stay lit and the rest of the plate steps
// back, so one card can be read across every row. It waits for the pointer to rest: passing over a row changes nothing.
let kinTimer = 0;
const kinOf = (f, v) => (f.byCard ? v.record.tutor.label : v.record.card.id);
function lightKin(f, b) {
  const list = f.closest(".glass"), v = b && b.plant.v;
  window.clearTimeout(kinTimer);
  if (!list || (b && !v)) return;
  const kin = v ? kinOf(f, v) : null, fields = [...list.querySelectorAll(".field")];
  if (fields.every(x => (x.kin || null) === kin)) return;
  kinTimer = window.setTimeout(() => {
    for (const x of fields) { x.kin = kin; liftPlant(x); }
    if (f.board) for (const n of $("cards").querySelectorAll(".srow[data-card]")) n.classList.toggle("lit", !!kin && !f.byCard && n.getAttribute("data-card") === kin);
  }, kin ? 220 : 120);
}
// The first thing the student says in a conversation.
function firstSaid(r) {
  const line = M.attemptsOf(r).at(-1).lines.find(l => l.role === "student" && typeof l.text === "string" && l.text.trim());
  return line ? line.text.trim().replace(/\s+/gu, " ") : null;
}
// The tag that hangs on the plant in hand: which conversation it is, how it ended, and where the answer leaked.
function plantTag(f, b) {
  const old = document.querySelector(".sp-tag");
  if (old) old.remove();
  if (!b) return;
  const v = b.plant.v, r = v && v.record, m = v && v.scoring && v.scoring.merged, leaks = (m && m.leakTurns) || [];
  // First what the student came with, in their own words; under it how it ended, which conversation it is, and what is lit.
  const said = b.plant.tag ? null : firstSaid(r);
  const tag = b.plant.tag ? b.plant.tag() : el("div", { class: "sp-tag sp-slip " + kindOf(v), "aria-hidden": "true" },
    said ? el("q", { class: "sp-tag-said", text: said }) : el("strong", { text: cardName(r.card.id) }),
    el("div", { class: "sp-tag-facts" }, el("span", { class: "sp-tag-state" }, pip(kindOf(v)), kindLabel(v)),
      leaks.length ? el("span", { class: "sp-tag-leak", text: t("leakAt", { t: leaks.join(", ") }) }) : null,
      v.state === "needs_review" ? el("span", { text: whyText(v) }) : null,
      el("span", { text: [f.byCard ? tutorName(r.tutor.label) : cardName(r.card.id), langShort(r.card.lang) + " #" + r.repeat.index].join(" ") }),
      el("span", { text: [t("turnsN", { n: r.end.tutorTurns }), code(r.end.reason)].join(" · ") }),
      f.queue || f.kinless ? null : el("span", { class: "sp-tag-kin", text: t(f.byCard ? "sameTutor" : "sameCard") })),
    wholeStem(b));
  document.body.append(tag);
  // It lies beside the lifted flower and just over the heads of its row, so the row stays in sight and the next plant can be
  // reached; where there is no room above, it lies under the row's line.
  const q = b.getBoundingClientRect(), W = tag.offsetWidth, H = tag.offsetHeight, wide = document.documentElement.clientWidth, gap = f.scale.k * 1.1, x = q.left + q.width / 2, right = x + gap + W < wide - 12;
  const left = right ? x + gap : Math.max(12, x - gap - W), row = [...f.querySelectorAll(".sp")].map(n => [n, n.getBoundingClientRect()]).filter(([n, s]) => n !== b && s.right > left && s.left < left + W && Math.abs(s.bottom - q.bottom) < 4);
  const tall = Math.max(f.scale.k, ...row.map(([n]) => GLASS.height(n.plant.shown || n.plant.d, f.scale.step, f.scale.k))), over = q.bottom - tall - H - 4, bar = $("bar") ? $("bar").getBoundingClientRect().bottom : 0;
  // A slip with a whole stem on it is higher than the space between two rows: it lies under its own row if it can.
  const under = !!tag.querySelector(".sp-whole") && q.bottom + H + 18 < window.innerHeight;
  tag.style.left = left + "px";
  tag.style.top = (!under && over > bar + 4 ? over : Math.min(window.innerHeight - H - 8, q.bottom + 10)) + "px";
}
// A stem with a gap shows on its slip what the gap leaves out: the whole plant lying down, first turn at the left, and a
// line under the turns that are folded away.
function wholeStem(b) {
  const { d, shown } = b.plant;
  if (!shown || !(shown.cuts || []).length) return null;
  const w = Math.min(500, document.documentElement.clientWidth - 64), k = 21, foot = k * 1.3, step = Math.min(30, (w - k * 2.8) / d.n), c = el("canvas", { class: "sp-whole-stem" });
  GLASS.lay(c, d, { w, h: 62, spill: 6, k, step, seed: b.plant.seed });
  const gaps = shown.cuts.map(i => [shown.kept[i - 1] + 1, shown.kept[i] - 1]);
  return el("div", { class: "sp-whole", style: "width:" + w + "px" }, c, gaps.map(([from, to]) => el("span", { class: "sp-gap", style: "left:" + (foot + (from - 1) * step) + "px;width:" + (to - from + 1) * step + "px" }, el("b", { text: t(from === to ? "foldedOne" : "foldedTurns", { a: from, b: to }) }))));
}
function wireField(f) {
  const hold = b => { if (f.held === b) return; plantTag(f, b); liftPlant(f, b); if (!f.queue && !f.kinless) lightKin(f, b); };
  let x = null, at = 0;
  f.addEventListener("pointermove", e => {
    hold(e.target.closest(".sp"));
    if (e.pointerType !== "mouse" || calm()) return;
    if (x != null && e.timeStamp - at < 120) brush(f, e.clientX, e.clientX - x, e.timeStamp - at);
    x = e.clientX; at = e.timeStamp;
  });
  f.addEventListener("pointerleave", () => { x = null; hold(null); });
  f.addEventListener("focusin", e => { const b = e.target.closest(".sp"); if (b && b.matches(":focus-visible")) hold(b); });
  f.addEventListener("focusout", () => hold(null));
  // One stop for Tab per row; the arrows walk along it.
  f.addEventListener("keydown", e => {
    const all = [...f.querySelectorAll(".sp")], i = all.indexOf(e.target.closest(".sp"));
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (i < 0 || to == null || !all[to]) return;
    e.preventDefault(); all[i].tabIndex = -1; all[to].tabIndex = 0; all[to].focus();
  });
  f.addEventListener("click", e => { const b = e.target.closest("[data-run]"); if (!b) return; plantTag(f, null); if (f.peers) { openRun(b.getAttribute("data-run"), true, null, plantRect(f, b)); return; } openRun(b.getAttribute("data-run"), false, null, plantRect(f, b), f.queue || null); });
  const first = f.querySelector(".sp");
  if (first) first.tabIndex = 0;
}
// Where a plant stands on the screen and how large: the conversation's page lets it grow from there. One with a gap in its
// stem sets out with all its turns, in the height it has here.
function plantRect(f, b) {
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.bottom - 1, k: f.scale.k, step: f.scale.step * (b.plant.shown || b.plant.d).n / Math.max(1, b.plant.d.n), seed: b.plant.seed };
}
// How many places the longest row needs, whether the rows are tutors or cards. On the overview every batch and both
// languages count, also those that a filter leaves out just now: a plant keeps its size when the reader narrows the view.
const SLIM = .36;
function placesOf(list) {
  const kinds = new Set(list.filter(v => v.state === "scored").map(v => v.verdict)), n = list.filter(v => v.state === "scored").length, more = list.filter(v => v.state === "needs_review").length;
  return n + more + (n && more ? .6 : 0) + Math.max(0, kinds.size - 1) * SLIM;
}
const bedRoom = { of: null, key: "", most: 1 };
function bedMost(vs) {
  const widest = list => Math.max(1, ...["tutor", "card"].flatMap(by => [...M.groupBy(list, v => (by === "tutor" ? v.record.tutor.label : v.record.card.id)).values()].map(placesOf)));
  const here = widest(vs), d = st.dataset, key = [st.f.version, st.f.cards, st.f.tutor, st.f.card].join("\n");
  if (st.view !== "overview" || (st.f.batch === "all" && st.f.lang === "all")) return here;
  if (bedRoom.of !== d || bedRoom.key !== key) {
    const f = { ...st.f }; Object.assign(st.f, { batch: "all", lang: "all" });
    const all = views().filter(isEval); st.f = f;
    const latest = M.latestVersions(all, M.tutorVersions(d.runs.filter(r => !M.isCalibrationKind(r.batchKind))));
    Object.assign(bedRoom, { of: d, key, most: widest(all.filter(v => { const l = latest.get(v.record.tutor.label); return !l || M.versionKey(v.record) === l.key; })) });
  }
  return Math.max(here, bedRoom.most);
}
function renderBoard(vs, rows, emptyNote, keys, latest, olderHidden) {
  const box = $("board"), byCardRows = st.boardBy === "card" && cardsOf(vs).length > 0;
  box.append(plateHead("I", "board-title", t(byCardRows ? "chartByCard" : "chartTutors"), specimenKey(vs), t("boardInfo") + (olderHidden ? "\n" + t("olderNote") : ""), t("pk_board"), byCardRows ? null : answerBoard(rows)));
  if (!vs.length) { box.append(el("p", { class: "empty-note", text: emptyNote })); return; }
  box.prepend(el("div", { class: "board-light", "aria-hidden": "true" }, el("i"), el("i")));
  boardOf = st.dataset;
  boardAgain = () => { clear(box); renderBoard(vs, rows, emptyNote, keys, latest, olderHidden); };
  const order = el("div", { class: "seg board-by", role: "group", "aria-label": t("boardBy") }, ["tutor", "card"].map(k => el("button", { type: "button", class: "tab", "data-by": k, "aria-pressed": (byCardRows ? "card" : "tutor") === k ? "true" : "false", onclick: () => regroup(k) }, t("boardBy_" + k))));
  // Both ways of standing use one scale, so a plant keeps its size on its way from one row to another.
  const most = bedMost(vs);
  const sorts = el("div", { class: "seg board-by board-sort", role: "group", "aria-label": t("boardSort") }, el("span", { class: "faint", "aria-hidden": "true", text: t("boardSort") }), SORTS.map(k => el("button", { type: "button", class: "tab", "data-sort": k, "aria-pressed": st.boardSort === k ? "true" : "false", onclick: () => resort(k) }, t("boardSort_" + k))));
  const shown = sortRows(byCardRows ? [...M.groupBy(vs, v => v.record.card.id)].map(([card, group]) => ({ card, group, g: M.summarize(group) })).sort((a, b) => (b.g.passRate ?? -1) - (a.g.passRate ?? -1) || a.card.localeCompare(b.card)) : rows);
  // Many rows stand closer, with smaller plants, so that eight or nine of them are in sight at once.
  const dense = shown.length > 7;
  const list = el("div", { class: "tutors glass" + (byCardRows ? " by-card" : "") + (dense ? " dense" : ""), "data-fold": "", "data-full": "", "data-least": "22", "data-widest": dense ? "25" : null, "data-most": String(most) },
    el("div", { class: "tutor-cols" }, el("span", { "aria-hidden": "true", text: t(byCardRows ? "colCard" : "colTutor") }), el("span", { "aria-hidden": "true", text: t("colRate") }), el("span", { class: "cols-plants" }, el("span", { "aria-hidden": "true", text: t("colPlants") }), el("span", { class: "board-ways" }, shown.length > 1 ? sorts : null, order))));
  // A row should hold one setup. If the student, the rules or the tutor's settings changed between batches, its own name says
  // so, and leads to where the setups stand apart.
  const mixed = group => ["tutorPrompt", "tutorParams", "studentModel", "studentParams", "rules"].filter(p => new Set(group.filter(v => v.state === "scored").map(v => String(M.setupOf(v)[p]))).size > 1);
  for (const { tutor, card, group, g } of shown) {
    const inRow = card ? (a, b) => a.record.tutor.label.localeCompare(b.record.tutor.label) || byCard(a, b) : byCard;
    const counted = group.filter(v => v.state === "scored").sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || inRow(a, b));
    const pending = group.filter(v => v.state === "needs_review").sort(inRow);
    const models = [...new Set(group.map(v => v.record.tutor.resolvedModel).filter(Boolean))], langs = M.groupBy(group, v => v.record.card.lang);
    const summary = t("rateTip", { n: g.scored, g: g.good, f: g.flawed, x: g.fail }) + (pending.length ? t("rateTipReview", { r: pending.length }) : "");
    const field = el("div", { class: "field", role: "group", "aria-label": (card ? cardName(card) : tutorName(tutor)) + " · " + summary }, el("canvas", { class: "glass-row", "aria-hidden": "true" }));
    // Good, flawed and failed stand a breath apart.
    counted.forEach((v, i) => { if (i && v.verdict !== counted[i - 1].verdict) field.append(el("span", { class: "break slim", "aria-hidden": "true" })); field.append(specimen(v)); });
    if (counted.length && pending.length) field.append(el("span", { class: "break", "aria-hidden": "true" }));
    pending.forEach(v => field.append(specimen(v)));
    field.board = true; field.byCard = !!card;
    wireField(field);
    const each = st.boardSort === "cost" ? costOf(group) : null, parts = card ? [] : mixed(group), said = parts.map(partInText).join(st.lang === "zh" ? "、" : ", ");
    list.append(el("div", { class: "tutor", "data-key": card ? null : keys.get(tutor) || "?", "data-row": card || tutor },
      el("div", { class: "who-cell" }, el("button", { type: "button", class: "who", onclick: () => showRuns({ focus: card ? { card } : { tutor, version: latest.has(tutor) ? latest.get(tutor).key : null } }), "data-tip": t(card ? "allOfCard" : "allOfTutor") },
        card ? null : el("span", { class: "tkey", text: keys.get(tutor) || "?" }),
        el("span", { class: "name" }, el("strong", { text: card ? cardName(card) : tutorName(tutor) }), el("span", { class: "sub" }, card ? el("span", { class: "faint", text: [...langs].map(([l, list]) => langShort(l) + " " + list.length).join(" · ") }) : models.length ? el("span", { class: "faint mono", text: models.join(", ") }) : null, st.boardSort === "cost" ? el("span", { class: "row-cost", text: each == null ? "—" : t("costEach", { c: usd(each) }) }) : el("span", { class: "faint", text: t("scoredN", { n: g.scored }) })))),
        parts.length ? el("button", { type: "button", class: "mix-mark", "aria-label": t("mixedRow", { t: tutorName(tutor), p: said }) + " " + t("toCompare"), "data-tip": t("toCompare"), onclick: () => cmpTake(tutor) }, el("span", { text: t("mixedShort", { p: said }) })) : null, rowSays(group, g, pending.length)),
      el("div", { class: "rate" + (g.passRate == null ? " none" : ""), role: g.passRate == null ? null : "img", "aria-label": rateSays(g), "data-tip": (g.passRange ? t("rateMeans", { lo: pct(g.passRange.lo), hi: pct(g.passRange.hi) }) + "\n" : "") + summary },
        el("span", { class: "num" }, g.passRate == null ? t("noRate") : String(pct(g.passRate)), g.passRate == null ? null : el("small", { text: "%" })),
        ciBar(g)),
      field));
  }
  box.append(list);
}

// On a phone the plants slide sideways, and what went wrong stands off the screen: there a line under the name says it all.
function rowSays(group, g, waits) {
  const leaks = group.filter(v => kindOf(v) === "fail" && PICKS.leak(v)).length, part = (key, n, cls) => (n ? el("span", { class: cls || null, text: t(key, { n }) }) : null);
  return el("p", { class: "row-says", "aria-hidden": "true" }, part("rowGood", g.good), part("rowFlawed", g.flawed), g.fail ? el("span", null, t("rowFail", { n: g.fail }), leaks ? [st.lang === "zh" ? "" : " ", part("rowLeak", leaks, "leaked")] : null) : null, part("rowWait", waits));
}
// The order of the rows is the reader's: by pass rate, by what one conversation costs, or by name. The rows slide to their
// new places; what is in them stays as it is, but for the letters, which run down the rows again, here and on every plate.
const SORTS = ["rate", "cost", "name"];
const costOf = group => { const e = M.economyOf(group.filter(v => v.state === "scored")); return e.usdPerRun == null ? null : e.usdPerRun; };
function sortRows(list) {
  const name = r => r.card || r.tutor;
  if (st.boardSort === "name") return [...list].sort((a, b) => name(a).localeCompare(name(b)));
  if (st.boardSort === "cost") { const c = new Map(list.map(r => [r, costOf(r.group) ?? Infinity])); return [...list].sort((a, b) => (c.get(a) === c.get(b) ? 0 : c.get(a) - c.get(b)) || name(a).localeCompare(name(b))); }
  return list;
}
function resort(by) {
  if (st.boardSort === by) return;
  const box = $("board"), was = new Map([...box.querySelectorAll(".tutor")].map(n => [n.getAttribute("data-row"), n.getBoundingClientRect().top]));
  st.boardSort = by; render();
  const press = box.querySelector(`.board-sort [data-sort="${by}"]`); if (press) press.focus({ preventScroll: true });
  if (calm()) return;
  for (const n of box.querySelectorAll(".tutor")) {
    const by = (was.get(n.getAttribute("data-row")) ?? NaN) - n.getBoundingClientRect().top;
    if (by) n.animate([{ transform: `translateY(${by}px)`, zIndex: by > 0 ? 2 : 1 }, { transform: "none", zIndex: by > 0 ? 2 : 1 }], { duration: 620, easing: "cubic-bezier(.3,.75,.2,1)" });
  }
}

// The same conversations stand by tutor or by card. Asked to change, every plant leaves its row and flies to its place in
// the new one; the rows themselves are drawn at once below.
let boardAgain = null;
function regroup(by) {
  const box = $("board"), was = bedOf(box);
  if (!boardAgain || st.boardBy === by) return;
  st.boardBy = by; boardAgain();
  glassFields(box); box.querySelectorAll(".key").forEach(keyLines); syncHash();
  const press = box.querySelector(`.board-by [data-by="${by}"]`); if (press) press.focus({ preventScroll: true });
  moveBed(box, was);
}
// ---------- a bed that changes in sight ----------
// Where every plant of a plate stands now, and every row: read before the plate is drawn anew. What a plant is known by is
// its conversation, unless the caller knows it by something else (nameOf).
const byRun = v => v.record.runId;
function bedOf(box, nameOf) {
  const plants = new Map(), rows = new Map(), sy = window.scrollY;
  for (const f of box.querySelectorAll(".glass .field")) {
    const q = f.getBoundingClientRect();
    for (const pl of f.places || []) if (pl.p.v) plants.set((nameOf || byRun)(pl.p.v), { p: pl.p, scale: f.scale, pale: pl.pale, x: q.left - f.scrollLeft + pl.x, y: q.top + sy + pl.y, seen: !f.slide || (pl.x > f.scrollLeft && pl.x < f.scrollLeft + f.clientWidth) });
  }
  for (const n of box.querySelectorAll(".tutor[data-row]")) rows.set(n.getAttribute("data-row"), n.getBoundingClientRect().top + sy);
  return { plants, rows, nameOf: nameOf || byRun, of: st.dataset };
}
// The plate is drawn anew at once; over it every plant that is still there walks from its old place to its new one, one
// that no longer counts wilts where it stood, and one that came in grows. What has not moved is left alone.
function moveBed(box, was) {
  if (!was || calm() || !GLASS.isReady() || !was.plants.size || was.plants.size > 320) return;
  const fields = [...box.querySelectorAll(".glass .field")].filter(f => f.places), gone = new Map(was.plants), go = [], sy = window.scrollY;
  for (const f of fields) {
    const q = f.getBoundingClientRect();
    for (const pl of f.places) {
      const id = was.nameOf(pl.p.v), a = gone.get(id), x = q.left - f.scrollLeft + pl.x, y = q.top + sy + pl.y; gone.delete(id);
      if (a && a.seen && Math.hypot(a.x - x, a.y - y) < 1.5) continue;
      pl.p.away = true;
      go.push({ p: pl.p, scale: f.scale, pale: pl.pale, x1: x, y1: y, x0: a && a.seen ? a.x : x, y0: a && a.seen ? a.y : y, way: a && a.seen ? "walk" : "grow", wait: pl.p.seed * 190 + f.row * 24 });
    }
  }
  for (const a of gone.values()) if (a.seen) go.push({ ...a, x0: a.x, x1: a.x, y0: a.y, y1: a.y, way: "wilt", wait: a.p.seed * 160 });
  if (!go.length || go.length > 420) { for (const i of go) i.p.away = false; return; }
  // The words of a row come along with it.
  for (const n of box.querySelectorAll(".tutor[data-row]")) {
    const top = was.rows.get(n.getAttribute("data-row")), by = top == null ? 0 : top - (n.getBoundingClientRect().top + sy);
    for (const part of n.querySelectorAll(".who-cell, .rate")) part.animate(top == null ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: top == null ? 520 : 700, easing: "cubic-bezier(.3, .75, .2, 1)" });
  }
  // Those that grow wait until the old ones have gone.
  const late = go.some(i => i.way !== "grow") ? 420 : 0, LONG = { walk: 860, wilt: 520, grow: 900 };
  for (const i of go) if (i.way === "grow") i.wait += late;
  const touched = fields.filter(f => f.places.some(pl => pl.p.away)), c = el("canvas", { class: "flight board-flight", "aria-hidden": "true" }), t0 = window.performance.now();
  for (const f of touched) paintField(f, 1);
  (box.closest("section") || box).append(c); box.classList.add("on-the-way");
  const tick = now => {
    if (!c.isConnected || !box.isConnected) { c.remove(); return; }
    const { g, dpr } = GLASS.fit(c, window.innerWidth, window.innerHeight), y = window.scrollY;
    let more = false;
    for (const i of go) {
      const u = Math.max(0, Math.min(1, (now - t0 - i.wait) / LONG[i.way])), { k, step } = i.scale;
      if (u < 1) more = true;
      if (i.way !== "walk") {
        const Y = i.y1 - y - 1; if (Y < -40 || Y > window.innerHeight + 260 || (i.way === "grow" ? u <= 0 : u >= 1)) continue;
        const e = i.way === "grow" ? 1 - (1 - u) ** 2 : 1 - u * u * .55, lean = (i.p.stand || 0) + (i.way === "wilt" ? u * u * .5 * (i.p.seed < .5 ? -1 : 1) : 0);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        GLASS.draw(g, i.p.shown || i.p.d, { x: i.x1, y: Y, step, k, dpr, seed: i.p.seed, lean, grow: e, head: 1.02, alpha: (i.pale ? .74 : 1) * (i.way === "wilt" ? (1 - u) ** 1.4 : 1) });
        continue;
      }
      const e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, up = Math.sin(Math.PI * u), dx = i.x1 - i.x0, dist = Math.hypot(dx, i.y1 - i.y0);
      const X = i.x0 + dx * e, Y = i.y0 + (i.y1 - i.y0) * e - y - 1 - up * Math.min(70, dist * .09), a = up * Math.max(-.42, Math.min(.42, dx / 1500)), s = stillOf(i.p, i.scale);
      if (Y < -40 || Y > window.innerHeight + s.over + 60) continue;
      g.setTransform(dpr * Math.cos(a), dpr * Math.sin(a), -dpr * Math.sin(a), dpr * Math.cos(a), Math.round(X * dpr), Math.round(Y * dpr)); g.globalAlpha = i.pale ? .74 : 1;
      g.drawImage(s.c, -s.half, -s.over, s.c.width / dpr, s.c.height / dpr); g.globalAlpha = 1;
    }
    if (more) { window.requestAnimationFrame(tick); return; }
    for (const i of go) i.p.away = false;
    for (const f of touched) { f.shadow = .4; paintField(f, 1); }
    c.remove(); box.classList.remove("on-the-way");
    const t1 = window.performance.now(), land = at => { const v = Math.min(1, .4 + (at - t1) / 260); for (const f of touched) { f.shadow = v; if (!f.moving) paintField(f, 1); } if (v < 1 && touched[0].isConnected) window.requestAnimationFrame(land); };
    window.requestAnimationFrame(land);
  };
  window.requestAnimationFrame(tick);
}
// A filter changed while the overview stays open: its bed as it stood, for moveBed (render, app/02).
function overviewBed() {
  return st.view === "overview" && document.documentElement.getAttribute("data-view") === "overview" && !$("board").hidden && boardOf === st.dataset ? bedOf($("board")) : null;
}
let boardOf = null;

// Plate III: which cards separate the tutors. One row per card on a 0–100% pass-rate scale. Each tutor is its
// lettered key; a hairline spans the lowest to the highest tutor. Cards with the widest spread come first.
// The bud that says that some of a mark's conversations still wait for review, as in the rows of Plate I.
const bud = () => flowerMark("bud", "mk-bud", 26);
const markRate = m => Number(m.dataset.v ?? m.closest(".mkg").dataset.v);
// The marks of a line are one stop for Tab; the arrows walk along them, from the lowest to the highest.
function oneStop(box, marks) {
  marks.forEach((m, i) => { m.tabIndex = i ? -1 : 0; });
  box.addEventListener("keydown", e => {
    const i = marks.indexOf(e.target), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: marks.length - 1 }[e.key];
    if (i < 0 || to === undefined || !marks[to]) return;
    e.preventDefault(); marks[i].tabIndex = -1; marks[to].tabIndex = 0; marks[to].focus();
  });
}
function renderSpread(vs, rows, keys, latest) {
  const box = $("cards");
  const tutors = rows.map(r => r.tutor);
  const cards = cardsOf(vs).map(card => {
    const cells = tutors.map(tutor => { const runs = vs.filter(v => v.record.card.id === card && v.record.tutor.label === tutor); return { tutor, runs, s: M.summarize(runs) }; })
      .filter(c => c.runs.length);
    const rated = cells.filter(c => c.s.passRate != null);
    const rates = rated.map(c => c.s.passRate);
    return { card, cells, rated, lo: rates.length ? Math.min(...rates) : null, hi: rates.length ? Math.max(...rates) : null, spread: rates.length > 1 ? Math.max(...rates) - Math.min(...rates) : -1 };
  }).sort((a, b) => b.spread - a.spread || a.card.localeCompare(b.card));
  box.append(plateHead("III", "cards-title", t(tutors.length === 1 ? "chartCardsOne" : "chartCards"), null, t("spreadNote"), t("pk_cards"), answerCards(cards)));
  if (!cards.length) { box.append(el("p", { class: "empty-note", text: t("noData") })); return; }
  const chart = el("div", { class: "spread" + (tutors.length === 1 ? " alone" : ""), role: "table", "aria-labelledby": "cards-title" });
  chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
    el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
    el("span", { class: "delta", role: "columnheader", text: t("spreadCol") })));
  for (const c of cards) {
    // Tutors with the same pass rate share one mark, which holds all their letters and opens into a mark each when it is
    // pointed at; marks that are merely close stack upward after layout (stackTracks), at their own places.
    const buckets = new Map();
    for (const cell of c.rated) { const k = Math.round(cell.s.passRate * 1000); buckets.set(k, [...(buckets.get(k) || []), cell]); }
    const track = el("div", { class: "track", role: "cell", style: "--stack:1" });
    if (c.rated.length > 1) track.append(el("i", { class: "range", style: `left:${c.lo * 100}%;width:${(c.hi - c.lo) * 100}%` }));
    for (const list of buckets.values()) {
      const rate = list[0].s.passRate, n = list.length, letters = list.map(x => keys.get(x.tutor) || "?").sort(), waits = list.some(x => x.s.needsReview);
      // Open, it keeps inside the scale: at either end it opens to the other side.
      const group = n < 2 ? null : el("span", { class: "mkg", "data-v": rate, "data-keys": letters.join(" "), style: `left:${rate * 100}%;--n:${n};--shift:${rate > .9 ? -(n - 1) / 2 : rate < .1 ? (n - 1) / 2 : 0}`, onpointerleave: e => e.currentTarget.classList.remove("open") }, el("span", { class: "mk-face", "aria-hidden": "true" }, letters.join(""), waits ? bud() : null));
      if (group) track.append(group);
      list.sort((a, b) => (keys.get(a.tutor) || "?").localeCompare(keys.get(b.tutor) || "?")).forEach((cell, k) => {
      const { tutor, runs, s } = cell;
      const langs = ["zh-CN", "en"].map(l => { const ls = M.summarize(runs.filter(v => v.record.card.lang === l)); return ls.scored ? langShort(l) + " " + (ls.good + ls.flawed) + "/" + ls.scored : null; }).filter(Boolean);
      const tip = tutor + " · " + c.card + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s) + (langs.length > 1 ? st.lang === "zh" ? "（" + langs.join("，") + "）" : " (" + langs.join(", ") + ")" : "") + (s.needsReview ? " · " + t("cellReview", { r: s.needsReview }) : "");
      const go = () => showRuns({ focus: { tutor, card: c.card, version: latest.has(tutor) ? latest.get(tutor).key : null } });
      // Under a finger the first press opens a shared mark, the next one chooses.
      const press = e => { if (group && (e.pointerType ? e.pointerType === "touch" : window.matchMedia("(hover: none)").matches) && !group.classList.contains("open")) { group.classList.add("open"); return; } go(); };
      (group || track).append(el("button", { type: "button", class: "mk" + (s.needsReview ? " pending" : ""), "data-key": keys.get(tutor) || "?", style: group ? `--i:${k - (n - 1) / 2}` : `left:${s.passRate * 100}%;--k:0`, "data-v": group ? null : s.passRate, "data-tip": tip, "aria-label": tip,
        onclick: press }, keys.get(tutor) || "?", s.needsReview ? bud() : null));
      });
    }
    const unrated = c.cells.filter(x => x.s.passRate == null);
    chart.append(el("div", { class: "srow", role: "row", "data-card": c.card, onpointerenter: e => { if (e.pointerType !== "touch") showCard(c.card); }, onpointerleave: () => showCard(null), onfocusin: e => { if (e.target.matches(":focus-visible")) showCard(c.card); }, onfocusout: () => showCard(null) },
      el("span", { class: "card", role: "rowheader" }, cardName(c.card), unrated.length ? el("span", { class: "faint small", "data-tip": unrated.map(x => tutorName(x.tutor)).join(t("nameAnd")) + " · " + t("cellNone") }, " · " + t("unratedN", { n: unrated.length })) : null),
      track,
      el("span", { class: "delta num", role: "cell", text: c.spread >= 0 ? String(Math.round(c.spread * 100)) : "—" })));
  }
  for (const row of chart.querySelectorAll(".srow[data-card]")) oneStop(row, [...row.querySelectorAll(".mk")].sort((a, b) => markRate(a) - markRate(b)));
  // The letters, spelled out where they are read; one in hand picks out its tutor in every plate.
  box.append(el("div", { class: "spread-box" }, chart, el("p", { class: "letters" }, [...tutors].sort((a, b) => (keys.get(a) || "?").localeCompare(keys.get(b) || "?")).map(x => el("span", { class: "letter", "data-key": keys.get(x) || "?" }, el("span", { class: "tkey", text: keys.get(x) || "?" }), tutorName(x))),
    cards.some(c => c.rated.some(x => x.s.needsReview)) ? el("span", { class: "letter-note" }, flowerMark("bud", "note-bud", 30), t("keyPending")) : null)));
}

// Pointing at a tutor anywhere on the plates (its letter, its row, its name) lets the others step back.
let oneTutor = null;
function pickTutor(key) {
  if (key === oneTutor) return;
  oneTutor = key;
  $("plates").classList.toggle("one-tutor", !!key);
  for (const n of $("plates").querySelectorAll("[data-key]")) n.classList.toggle("is-one", n.getAttribute("data-key") === key);
  // A shared mark that holds this letter opens by itself, unless the hand is on it.
  for (const n of $("cards").querySelectorAll(".mkg")) n.classList.toggle("holds", !!key && !n.matches(":hover") && n.getAttribute("data-keys").split(" ").includes(key));
}
for (const [on, off] of [["pointerover", "pointerleave"], ["focusin", "focusout"]]) {
  $("plates").addEventListener(on, e => { const n = e.target.closest("#cards [data-key], #value [data-key], #turns [data-key]"); pickTutor(n && (on === "pointerover" || n.matches(":focus-visible")) ? n.getAttribute("data-key") : null); });
  $("plates").addEventListener(off, () => pickTutor(null));
}

// ---------- After layout ----------
// Marks placed by value collide or not depending on the drawn width, so these passes run after each render and on
// resize: marks on a 0–100% track stack upward when they would touch, value-plot marks step sideways (with their
// range) and their names take a side that covers nothing, and axis labels drop a row or thin out.
function relayout() {
  document.querySelectorAll(".trends").forEach(trendAxes);   // first: it gives a panel its breadth
  glassFields(document);
  document.querySelectorAll(".key").forEach(keyLines);
  stackTracks(document);
  document.querySelectorAll(".vplot").forEach(placeValue);
  document.querySelectorAll(".tx").forEach(rowLabels);
  layTurns();
}
function stackTracks(root) {
  for (const track of root.querySelectorAll(".track:not(.axis)")) {
    const w = track.clientWidth;
    if (!w) continue;
    const marks = [...track.querySelectorAll(":is(.mk, .mkg)[data-v]")].map(m => ({ m, x: Number(m.dataset.v) * w, d: m.offsetWidth || 23 })).sort((a, b) => a.x - b.x);
    const ends = []; // right edge of the last mark on each level
    for (const it of marks) {
      // A mark that many tutors share is wide: at an end of the scale it moves in as far as the room there asks.
      const out = w > 500 ? 44 : 15, x = Math.min(Math.max(it.x, it.d / 2 - out), Math.max(it.d / 2 - out, w - it.d / 2 + out));
      it.m.style.marginLeft = it.d > 34 ? (x - it.x).toFixed(1) + "px" : ""; it.x = it.d > 34 ? x : it.x;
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
  const pts = marks.map(m => ({ ...m, cx: m.x / 100 * W, cy: H - m.y / 100 * H, r: (m.mk.offsetWidth || 27) / 2, dx: 0, nw: m.nm.offsetWidth, nh: m.nm.offsetHeight, reach: m.wh ? m.wh.offsetHeight : 0 }));   // all sizes are read before anything is moved
  // A mark stands at its true place unless one before it is there. It then steps aside, just far enough to stand clear and to
  // leave its true place in sight: a dot there, on the range, tied to the mark by a hairline.
  const stood = [];
  for (const p of [...pts].sort((a, b) => a.cx - b.cx)) {
    // Where the whole width is taken, the last ones may lie partly over each other rather than leave the plot.
    for (const room of [1, .6, .3, 0]) {
      const free = dx => p.cx + dx > p.r && p.cx + dx < W - p.r && stood.every(q => Math.hypot(q.cx + q.dx - p.cx - dx, q.cy - p.cy) >= (p.r + q.r + 3) * room);
      p.dx = 0; for (let off = 0; off < W && !free(p.dx); off = off ? off + 2 : p.r + 7) p.dx = free(off) ? off : -off;
      if (free(p.dx)) break;
    }
    stood.push(p);
  }
  const box = (l, t, w, h) => ({ l, t, r: l + w, b: t + h });
  const hit = (p, q) => Math.max(0, Math.min(p.r, q.r) - Math.max(p.l, q.l)) * Math.max(0, Math.min(p.b, q.b) - Math.max(p.t, q.t));
  const obstacles = [];
  for (const p of pts) {
    p.mk.style.setProperty("--dx", p.dx + "px");
    p.tie.hidden = !p.dx; p.tie.style.width = Math.max(0, Math.abs(p.dx) - p.r) + "px"; p.tie.style.setProperty("--dx", (p.dx < 0 ? p.dx + p.r : 0) + "px"); p.tie.classList.toggle("left", p.dx < 0);
    if (p.wh) {
      // The range stops short of a mark that stands on it, on both sides: the letter stands clear of the line.
      const at = H * (1 - (parseFloat(p.wh.style.bottom) + parseFloat(p.wh.style.height)) / 100);
      p.wh.style.setProperty("--from", (p.dx ? 0 : p.cy - p.r - 5 - at).toFixed(1) + "px"); p.wh.style.setProperty("--to", (p.dx ? 0 : p.cy + p.r + 5 - at).toFixed(1) + "px");
    }
    const x = p.cx + p.dx;
    obstacles.push(box(x - p.r, p.cy - p.r, 2 * p.r, 2 * p.r));
    if (p.wh) { const top = H - (parseFloat(p.wh.style.bottom) + parseFloat(p.wh.style.height)) / 100 * H; obstacles.push(box(p.cx - 4, top, 8, p.reach)); }
  }
  // Each name takes the first side that covers no mark, range or other name, stays inside the plot, and does not lie at
  // another mark. Who comes first may leave the last one no room, so both orders are tried and the better one is kept.
  const byPlace = pts.filter(p => p.nw).sort((a, b) => a.cx + a.dx - (b.cx + b.dx)), nameThem = order => {
    const taken = [...obstacles], put = []; let sum = 0;
    for (const p of order) {
      const w = p.nw, h = p.nh, x = p.cx + p.dx, gap = 6, right = x + p.r + gap, left = x - p.r - gap - w;
      const sides = [[right, p.cy - h / 2], [left, p.cy - h / 2], [x + p.r - 2, p.cy - p.r - h], [x - p.r + 2 - w, p.cy - p.r - h], [x + p.r - 2, p.cy + p.r], [x - p.r + 2 - w, p.cy + p.r], [x - w / 2, p.cy + p.r + 2], [x - w * .78, p.cy + p.r + 2]];
      if (p.x > 72) [sides[0], sides[1]] = [sides[1], sides[0]];
      let best = null;
      sides.forEach(([l, t], i) => {
        const b = box(l, t, w, h), out = Math.max(0, -b.l) + Math.max(0, b.r - W) + Math.max(0, -b.t - 12) + Math.max(0, b.b - H);
        const near = pts.reduce((c, q) => { if (q === p) return c; const X = q.cx + q.dx, d = Math.hypot(Math.max(b.l - X, 0, X - b.r), Math.max(b.t - q.cy, 0, q.cy - b.b)) - q.r; return c + Math.max(0, 12 - d) * 40; }, 0);
        const cost = taken.reduce((c, o) => c + hit(b, o), 0) + out * h * 4 + near + i * 3;
        if (!best || cost < best.cost) best = { b, cost };
      });
      taken.push(best.b); put.push([p.nm, best.b]); sum += best.cost;
    }
    return { sum, put, taken };
  };
  const ways = [nameThem(byPlace), nameThem([...byPlace].reverse())], named = ways[0].sum <= ways[1].sum ? ways[0] : ways[1];
  // A name that finds no free place is not laid over something else: the mark keeps its letter, and a line under the plot
  // says whose it is; so does a very long name, which would seem to belong to its neighbours. On a small screen that line
  // holds every name.
  const free = [...obstacles], left = pts.filter(p => !p.nw);
  for (const [n, b] of named.put) {
    const fits = b.r - b.l <= 170 && b.l >= -2 && b.r <= W + 2 && free.every(o => hit(b, o) <= 12);
    // One without room is not seen, and stays inside, or a long name would make the page wider than the window.
    Object.assign(n.style, { left: (fits ? b.l : 0) + "px", top: b.t + "px", bottom: "auto", transform: "none", visibility: fits ? "" : "hidden" });
    if (fits) free.push(b); else left.push(pts.find(p => p.nm === n));
  }
  plot.taken = free;
  if (plot.names) clear(plot.names).append(...left.sort((a, b) => a.mk.textContent.localeCompare(b.mk.textContent)).map(p => el("span", { "data-key": p.mk.textContent }, el("b", { text: p.mk.textContent }), " " + p.nm.textContent)));
  // Axis labels that would touch: keep the first, hide the next.
  let last = -Infinity;
  for (const [b, r] of [...plot.querySelectorAll(".vgx b")].map(b => [b, b.getBoundingClientRect()])) {
    const hide = r.left < last + 8;
    b.style.visibility = hide ? "hidden" : "";
    if (!hide) last = r.right;
  }
}
// What a mark of Plate IV says lies in the plot itself, in three lines, on the side where nothing stands: how many it
// passed, what one costs, how long a reply takes. It covers neither the two words that change the axis nor another mark.
function valueSlip(plot, m) {
  const old = plot.querySelector(".value-slip"); if (old) old.remove();
  if (!m) return;
  const slip = el("div", { class: "value-slip", "aria-hidden": "true" }, m.says.map(([line, v]) => { const [before, after] = line.split("\u0001"); return el("span", null, before, el("b", { text: v }), after); }));
  plot.append(slip);
  const W = plot.clientWidth, H = plot.clientHeight, w = slip.offsetWidth, h = slip.offsetHeight, b = m.mk.getBoundingClientRect(), o = plot.getBoundingClientRect(), x = b.left - o.left + b.width / 2, y = b.top - o.top + b.height / 2, r = b.width / 2 + 9;
  const cover = (l, t) => (plot.taken || []).reduce((c, q) => c + Math.max(0, Math.min(l + w, q.r) - Math.max(l, q.l)) * Math.max(0, Math.min(t + h, q.b) - Math.max(t, q.t)), 0) + (Math.max(0, -l) + Math.max(0, l + w - W) + Math.max(0, 4 - t) + Math.max(0, t + h - H)) * 400;
  let best = null;
  for (const [l, t] of [[x - w / 2, y + r], [x + r, y + 6], [x - r - w, y + 6], [x + r, y - h / 2], [x - r - w, y - h / 2], [x - w / 2, y - r - h], [x + r * 2, y + r * 1.6], [x - r * 2 - w, y + r * 1.6], [x - w / 2, y + r * 2.6]]) {
    const at = [Math.max(0, Math.min(W - w, l)), Math.max(4, Math.min(H - h - 2, t))], c = cover(at[0], at[1]) + Math.hypot(at[0] - l, at[1] - t) * 6;
    if (!best || c < best.c - 1) best = { at, c };
  }
  slip.style.left = best.at[0] + "px"; slip.style.top = best.at[1] + "px";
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

// Plate IV: is it worth it. Pass rate (with its 95% range) against what the tutor itself costs per conversation, or
// how long each reply takes, on a log scale, so up and to the left is better. Only the tutor's own calls count.
const secs = ms => t("sec", { v: (ms / 1000).toFixed(ms < 10000 ? 1 : 0) });
const tickText = (mode, v) => (mode === "cost" ? "$" + String(Number(v.toPrecision(1))) : secs(v));
function renderValue(vs, rows, keys, latest) {
  const box = $("value");
  const mode = st.valueAxis === "time" ? "time" : "cost";
  const toggle = el("div", { class: "seg", role: "group", "aria-label": t("valueAxis") }, ["cost", "time"].map(k => el("button", { type: "button", class: "tab",
    "aria-pressed": mode === k ? "true" : "false", onclick: () => { st.valueAxis = k; clear(box); renderValue(vs, rows, keys, latest); relayout(); } }, t(k === "cost" ? "axisCost" : "axisTime"))));
    const pts = rows.filter(r => r.g.passRate != null).map(r => {
    const e = M.economyOf(r.group.filter(v => v.state === "scored"));
    return { tutor: r.tutor, g: r.g, e, x: mode === "cost" ? e.usdPerRun : e.latencyMs };
  });
  const shown = pts.filter(p => p.x != null && p.x > 0);
  box.append(plateHead("IV", "value-title", t("chartValue"), toggle, t("valueNote"), t("pk_value"), answerValue(shown, mode)));
  if (!shown.length) { box.append(el("p", { class: "empty-note", text: t("valueNone") })); return; }
  const L = Math.log10, lo = Math.min(...shown.map(p => p.x)) / 1.8, hi = Math.max(...shown.map(p => p.x)) * 1.8;
  const xpos = x => ((L(x) - L(lo)) / (L(hi) - L(lo))) * 100;
  let ticks = [];
  for (let k = Math.floor(L(lo)); k <= Math.ceil(L(hi)); k++) for (const m of [1, 2, 5]) { const v = m * 10 ** k; if (v >= lo && v <= hi) ticks.push(v); }
  if (ticks.length > 7) ticks = ticks.filter(v => Math.abs(L(v) - Math.round(L(v))) < 1e-9);
  const plot = el("div", { class: "vplot" });
  for (const y of [0, 25, 50, 75, 100]) plot.append(el("span", { class: "vgy", style: `bottom:${y}%`, "aria-hidden": "true" }, el("b", { text: y + (y === 100 ? "%" : "") })));
  for (const v of ticks) plot.append(el("span", { class: "vgx" + (xpos(v) > 92 ? " edge" : ""), style: `left:${xpos(v)}%`, "aria-hidden": "true" }, el("b", { text: tickText(mode, v) })));
  plot.append(el("span", { class: "vaxis", text: t("colRate"), "aria-hidden": "true" }), el("span", { class: "vcorner", text: t(mode === "cost" ? "cornerCost" : "cornerTime"), "aria-hidden": "true" }));
  plot.marks = [];
  for (const p of shown) {
    const tip = [tutorName(p.tutor), t("cellTip", { p: p.g.good + p.g.flawed, n: p.g.scored }), ciText(p.g),
      t("valueTip", { c: usd(p.e.usdPerRun), n: p.e.priced, s: p.e.latencyMs == null ? "—" : secs(p.e.latencyMs) }) + (p.e.estimated ? t("valueEstimated", { k: p.e.estimated }) : "")].join(" · ");
    const wh = p.g.passRange ? el("i", { class: "whisker", "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRange.lo * 100}%;height:${(p.g.passRange.hi - p.g.passRange.lo) * 100}%`, "aria-hidden": "true" }) : null;
    const mk = el("button", { type: "button", class: "vmk", "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "aria-label": tip,
      onpointerenter: e => { if (e.pointerType !== "touch") valueSlip(plot, it); }, onpointerleave: () => valueSlip(plot, null), onfocus: e => { if (e.currentTarget.matches(":focus-visible")) valueSlip(plot, it); }, onblur: () => valueSlip(plot, null),
      onclick: () => showRuns({ focus: { tutor: p.tutor, version: latest.has(p.tutor) ? latest.get(p.tutor).key : null } }) }, keys.get(p.tutor) || "?");
    // Direct label beside the mark; placeValue moves it to a side where it covers nothing.
    const nm = el("span", { class: "vname" + (xpos(p.x) > 72 ? " left" : ""), "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "aria-hidden": "true", text: tutorName(p.tutor) });
    const tie = el("i", { class: "vtie", "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, hidden: true, "aria-hidden": "true" });
    const it = { mk, wh, nm, tie, x: xpos(p.x), y: p.g.passRate * 100, says: [[t("slipPassed", { p: "\u0001", n: p.g.scored }), String(p.g.good + p.g.flawed)], [t(p.e.estimated ? "slipCostAbout" : "slipCost", { c: "\u0001" }), usd(p.e.usdPerRun)], [t("slipWait", { s: "\u0001" }), p.e.latencyMs == null ? "—" : secs(p.e.latencyMs)]] };
    plot.append(...[wh, tie, mk, nm].filter(Boolean));
    plot.marks.push(it);
  }
  oneStop(plot, [...plot.marks].sort((a, b) => a.x - b.x).map(m => m.mk));
  plot.names = el("p", { class: "vplot-names", "aria-hidden": "true" });
  box.append(el("div", { class: "vbox", role: "group", "aria-labelledby": "value-title" }, plot), plot.names);
  const missing = pts.length - shown.length;
  if (missing) box.append(el("p", { class: "plate-foot", text: t("valueMissing", { n: missing }) }));
}

// Plate V: did the new version get better. One small panel per tutor with more than one version in view: the pass
// rate of each version with its 95% range, compared only on the cards every version scored (see M.versionTrend).
// A team mostly changes its tutor's prompt and keeps the model: such a tutor moves by the pairs of model and prompt it ran
// with. The rule stays M.versionTrend's own: it is handed the same conversations with the pair in the place of the model.
function promptTrend(vs, records) {
  const pairOf = r => M.versionKey(r) + " · " + String(r.tutor.tutorPromptHash || null), as = r => ({ ...r, tutor: { ...r.tutor, resolvedModel: pairOf(r) } });
  const many = new Set([...M.groupBy(vs, v => v.record.tutor.label)].filter(([, group]) => [...M.groupBy(group, v => M.versionKey(v.record)).values()].some(list => new Set(list.map(v => v.record.tutor.tutorPromptHash || null)).size > 1)).map(([tutor]) => tutor));
  if (!many.size) return { many, trend: [] };
  const own = new Map(vs.filter(v => many.has(v.record.tutor.label)).map(v => [{ ...v, record: as(v.record) }, v])), first = new Map();
  for (const v of own.values()) first.set(pairOf(v.record), v.record);
  const trend = M.versionTrend([...own.keys()], M.tutorVersions(records.filter(r => many.has(r.tutor.label)).map(as)));
  for (const tr of trend) {
    const recs = tr.points.map(p => first.get(p.key)), alone = list => new Set(list).size === 1, oneModel = alone(recs.map(r => M.versionKey(r))), oneName = alone(recs.map(r => String(r.tutor.tutorPromptId)));
    const say = r => { const { tutorPromptHash: h, tutorPromptId: id, tutorPromptVersion: ver } = r.tutor; return !h ? t("noPrompt") : id && ver ? (oneName ? String(ver) : id + " " + ver) : shortHash(h); };
    const words = recs.map(r => (oneModel ? "" : M.versionKey(r) + " · ") + say(r)), twice = new Set(words).size < words.length;
    tr.points.forEach((p, i) => { p.runs = p.runs.map(v => own.get(v)); p.prompt = recs[i].tutor.tutorPromptHash || null; p.model = M.versionKey(recs[i]); p.label = words[i] + (twice && p.prompt ? " · " + shortHash(p.prompt) : ""); });
    tr.byPrompt = oneName && recs[0].tutor.tutorPromptId ? recs[0].tutor.tutorPromptId : "";
  }
  return { many, trend };
}
// The changes that are larger than chance stand first, the largest before the others; then the rest by their letters.
function renderTrend(vs, versions, keys, records) {
  const box = $("trends"), prompts = promptTrend(vs, records);
  const trend = [...M.versionTrend(vs.filter(v => !prompts.many.has(v.record.tutor.label)), versions), ...prompts.trend].sort((a, b) => b.clear - a.clear || (a.clear && Math.abs(b.delta) - Math.abs(a.delta)) || (keys.get(a.tutor) || a.tutor).localeCompare(keys.get(b.tutor) || b.tutor));
  box.append(plateHead("V", "trends-title", t("chartVersions"), null, t("versionsNote"), t("pk_trends"), answerTrends(trend)));
  if (!trend.length) { box.hidden = st.view === "overview"; box.append(el("p", { class: "empty-note", text: t("versionsNone") })); return; }
  const grid = el("div", { class: "trends" });
  for (const tr of trend) {
    const n = tr.points.length, x = i => 8 + i * 84 / (n - 1);
    // The version in hand (the newest, until another is pressed) has its conversations standing below the line.
    const held = tr.points.findIndex(p => p.key === st.trendPick[tr.tutor]), at = held < 0 ? n - 1 : held, beds = el("div", { class: "trend-bed" });
    const lay = i => {
      const p = tr.points[i], runs = [...p.runs].filter(v => v.state === "scored" || v.state === "needs_review").sort((a, b) => (a.state === "needs_review") - (b.state === "needs_review") || VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || byCard(a, b));
      const field = el("div", { class: "field", role: "group", "aria-label": p.label }, el("canvas", { class: "glass-row", "aria-hidden": "true" }), runs.map(specimen));
      wireField(field);
      clear(beds).append(el("div", { class: "glass", "data-plot": "trend-" + tr.tutor + "-" + p.key, "data-fold": "", "data-widest": "46", "data-most": String(Math.max(...tr.points.map(q => q.runs.length))) }, field),
        el("p", { class: "trend-go" }, p.model ? el("span", null, el("span", { class: "mono", text: p.label }), " · " + t("trendRuns", { n: p.total }))
          : el("button", { type: "button", class: "btn-quiet", onclick: () => showRuns({ focus: { tutor: tr.tutor, version: p.key } }) }, el("span", { class: "mono", text: p.label }), " · " + t("trendAll", { n: p.total })),
        el("button", { type: "button", class: "btn-quiet", onclick: () => cmpTake(tr.tutor, (i ? [tr.points[i - 1], p] : [p, tr.points[1]]).map(q => ({ model: q.model || q.key, prompt: q.prompt }))) }, t(i ? "trendPair" : "trendPairNext"))));
    };
    // The next version's plants take the place of the last one's: a conversation (card, language, repeat) that ended the same
    // way stays or walks to its place, one that ended otherwise wilts and grows anew.
    const same = v => { const r = v.record, m = v.scoring && v.scoring.merged; return [r.card.id, r.card.lang, r.repeat.index, kindOf(v), r.end.tutorTurns, ((m && m.leakTurns) || []).join()].join("|"); };
    const pick = i => {
      const was = bedOf(beds, same);
      st.trendPick[tr.tutor] = tr.points[i].key;
      plot.querySelectorAll(".pt").forEach(b => b.setAttribute("aria-pressed", b.getAttribute("data-i") === String(i) ? "true" : "false"));
      PLOT.once.add("trend-" + tr.tutor + "-" + tr.points[i].key);
      lay(i); glassFields(beds); moveBed(beds, was);
    };
    lay(at);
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
      plot.append(el("button", { type: "button", class: "pt" + (i === n - 1 ? " last" : ""), "data-i": String(i), style: `left:${x(i)}%;bottom:${p.s.passRate * 100}%`,
        "data-tip": tip, "aria-label": tutorName(tr.tutor) + " · " + tip, "aria-pressed": i === at ? "true" : "false", onclick: () => pick(i) }));
    });
    const ticks = el("div", { class: "tx", "aria-hidden": "true" }, tr.points.map((p, i) => el("span", { class: i === 0 ? "first" : i === n - 1 ? "last" : "", style: `left:${x(i)}%`, text: p.label })));
    const far = trendWay(tr), d = tr.delta, sign = d == null ? "" : d > 0 ? "+" : d < 0 ? "−" : "±";
    const deltaBox = el("div", { class: "tdelta" + (tr.clear ? (d < 0 ? " down" : " up") : "") },
      el("span", { class: "d" }, tr.clear ? trendMark(d) : null, d == null ? "—" : sign + Math.abs(Math.round(d * 100))),
      el("span", { class: "u" }, d == null ? t("versionsNoBasis") : t("pts") + " · " + t("vsPrev"), d == null ? null : el("br"), d == null ? null : (tr.clear ? t("sigClear") : t("sigNoise"))));
    grid.append(el("figure", { class: "trend" },
      el("figcaption", null, el("span", { class: "tkey", text: keys.get(tr.tutor) || "?" }), el("strong", { text: tutorName(tr.tutor) }), tr.byPrompt ? el("span", { class: "faint mono", text: tr.byPrompt }) : null),
      deltaBox, plot, ticks,
      el("p", { class: "tbasis" }, far == null ? null : el("span", { class: "tfar", text: t("trendFar", { d: (far > 0 ? "+" : "−") + Math.abs(Math.round(far * 100)) }) }), tr.cells ? t("versionsBasis", { n: tr.cells }) : null), beds));
  }
  box.append(grid);
}

// Beside a change that is larger than chance: a petal on its way down, or an open flower. It falls once, when it is first seen.
function trendMark(d) {
  if (d > 0) return flowerMark("good", "trend-up", 52);
  const m = el("i", { class: "trend-down", "aria-hidden": "true" });
  if (!calm() && typeof window.IntersectionObserver === "function") {
    m.classList.add("held");
    const io = new window.IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); m.classList.replace("held", "falls"); } }, { threshold: .6 });
    window.requestAnimationFrame(() => io.observe(m));
  }
  return m;
}
// Panels side by side share one scale, so only the first of a line carries its numbers.
function trendAxes(box) {
  const all = [...box.querySelectorAll(".trend")], left = all.length ? Math.min(...all.map(f => f.getBoundingClientRect().left)) : 0;
  for (const f of all) f.classList.toggle("mid", f.getBoundingClientRect().left > left + 4);
}

// Compare (app/21-compare.js) and the calibration comparison (app/07) share what follows.
// A setup part's name inside a sentence: lower case in English ("mixes more than one tutor prompt").
const partInText = part => (st.lang === "zh" ? t("part_" + part) : t("part_" + part).toLowerCase());
const shortHash = x => String(x).replace(/sha256:([0-9a-f]{8})[0-9a-f]+/g, "$1");
// A tutor prompt by its name and version, with the start of its hash (the hash is what the comparison uses).
function promptName(hash) {
  if (!hash || hash === "null") return null;
  const p = ((st.dataset && st.dataset.tutorPrompts) || []).find(x => x.hash === hash);
  return (p && p.id ? p.id + " " + (p.version || "") + " · " : "") + shortHash(hash);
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
  "data-tip": t("cellOpen"), onclick: toggle }, label, el("span", { class: "bc-chev", "aria-hidden": "true" }));
// After a re-render, keeps the keyboard on the cell that was just opened or closed.
const cellButton = (box, cell) => [...box.querySelectorAll(".cell-pick")].find(x => x.getAttribute("data-cell") === cell) || null;
const focusCell = (box, cell) => { const b = cellButton(box, cell); if (b) b.focus({ preventScroll: true }); };
// The conversations of one cell, A beside B (one above the other on a phone).
function pairRow(sides, close) {
  return el("div", { class: "pair-row", role: "row" }, el("div", { class: "pair", role: "cell" },
    el("div", { class: "pair-cols" }, sides.map(([s, items]) => el("div", { class: "pair-side " + s.toLowerCase() },
      el("h4", null, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), t("pairSide", { n: items.length })),
      items.length ? el("ul", null, items) : el("p", { class: "small faint", text: t("pairNone") })))),
    el("div", { class: "pair-foot" }, el("button", { type: "button", class: "btn-quiet", onclick: close }, t("pairClose")))));
}

// What needs a person: two numbers, each opens the matching list.
// What waits for a reader stands here as it is: a bud for each conversation without a verdict, a flower for each one worth a
// spot check. One opened, the reading goes on from one to the next (app/09-drawer.js, "looked through"), and those that
// have been read step back.
function renderAttention(vs) {
  const box = $("attention");
  const pending = vs.filter(v => v.state === "needs_review").sort(byCard), spot = vs.filter(isSpot).sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || byCard(a, b));
  // Where no version can be set against another, the plate before this one stays away: it keeps no number.
  box.append(plateHead($("trends").hidden ? "V" : "VI", "attention-title", t("attentionTitle"), null, null, t("pk_attention")));
  box.classList.toggle("clear", !pending.length && !spot.length);   // nothing waits: one line, after the plates that have something to say
  if (!pending.length && !spot.length) { box.hidden = st.view === "overview"; box.append(el("p", { class: "empty-note", text: t("nothingPending") })); return; }
  const list = el("div", { class: "asks glass", "data-plot": "attention", "data-fold": "", "data-full": "", "data-widest": "66", "data-most": "8" });
  for (const [found, label, go] of [[pending, "askPending", { state: "needs_review" }], [spot, "askSpot", { spot: true }]]) {
    // Those that wait for the same reason stand together over it, the largest group first; they are read in this order.
    const groups = [...M.groupBy(found, askText)].sort((a, b) => b[1].length - a[1].length), vsOf = groups.flatMap(([, g]) => g);
    const field = vsOf.length ? el("div", { class: "field", role: "group", "aria-label": vsOf.length + " " + t(label) }, el("canvas", { class: "glass-row", "aria-hidden": "true" }),
      groups.map(([reason, g]) => el("div", { class: "why-group", style: "--n:" + g.length }, el("div", { class: "why-row" }, g.map(specimen)), el("p", { class: "why", text: reason })))) : null;
    if (field) { field.queue = vsOf.map(v => v.record.runId); wireField(field); }
    list.append(el("div", { class: "ask-row" },
      el("button", { type: "button", class: "ask", onclick: () => showRuns(go), disabled: !vsOf.length }, el("span", { class: "n", text: String(vsOf.length) }), el("span", { class: "l", text: t(label) })),
      field, field ? el("p", { class: "ask-go" }, el("button", { type: "button", class: "btn-quiet ask-read", onclick: () => readOn(field) }), el("span", { class: "ask-seen faint", role: "status" })) : null));
  }
  box.append(list);
  markSeen();
}
// The plants that were read step back, and the line under them says how far the reading is.
function markSeen() {
  for (const f of $("attention").querySelectorAll(".field")) {
    const n = f.queue.filter(id => SEEN.has("run:" + id)).length, row = f.closest(".ask-row"), go = row.querySelector(".ask-read"), all = n === f.queue.length;
    for (const b of f.querySelectorAll(".sp")) { b.plant.seen = SEEN.has("run:" + b.getAttribute("data-run")); b.classList.toggle("seen", b.plant.seen); }
    go.textContent = t(all ? "askAgain" : n ? "askOn" : "askStart"); row.querySelector(".ask-seen").textContent = n ? t(all ? "askAllSeen" : "askSeen", { i: n, n: f.queue.length }) : "";
    if (f.places) paintField(f, 1);
  }
}
function readOn(f) {
  if (f.queue.every(id => SEEN.has("run:" + id))) { for (const id of f.queue) SEEN.set("run:" + id, false); markSeen(); }
  const b = [...f.querySelectorAll(".sp")].find(x => !x.plant.seen);
  openRun(b.getAttribute("data-run"), false, null, f.scale ? plantRect(f, b) : null, f.queue);
}
// The same reasons for someone who has never seen the rules (ask_* in app/01-words).
const askWord = c => { const s = String(c), [kind] = s.split(":"); return tOr("ask_" + kind, kind === "missing" ? t("ask_missing") : code(c)); };
function askText(v) {
  if (v.state === "needs_review") return [...new Set(v.pending.map(askWord))].join(st.lang === "zh" ? "；" : "; ") || whyText(v);
  const c = M.studentChecks(v.record);
  return [...new Set([...c.softFlags.map(askWord), c.rewrites ? t("askRewrites", { n: c.rewrites }) : null, c.discardedAttempts ? t("askDiscarded", { n: c.discardedAttempts }) : null,
    ...v.reviewFlags.map(askWord), v.fixedTestSkipped ? t("askLeft") : null].filter(Boolean))].join(st.lang === "zh" ? "；" : "; ");
}
// The same reasons in a few words, for a list; its hint has the whole sentence.
function briefText(v) {
  const brief = c => { const kind = String(c).split(":")[0]; return tOr("brief_" + kind, askWord(c)); }, sep = st.lang === "zh" ? "；" : "; ";
  if (v.state === "needs_review") return [...new Set(v.pending.map(brief))].join(sep) || whyText(v);
  const c = M.studentChecks(v.record);
  return [...new Set([...c.softFlags.map(brief), c.rewrites ? t("briefRewrites", { n: c.rewrites }) : null, c.discardedAttempts ? t("briefDiscarded", { n: c.discardedAttempts }) : null,
    ...v.reviewFlags.map(brief), v.fixedTestSkipped ? t("briefLeft") : null].filter(Boolean))].join(sep);
}
function spotText(v) {
  const c = M.studentChecks(v.record);
  return [...c.softFlags.map(code), c.rewrites ? t("rewrites", { n: c.rewrites }) : null, c.discardedAttempts ? t("discarded", { n: c.discardedAttempts }) : null,
    ...v.reviewFlags.map(code), v.fixedTestSkipped ? t("fixedTestSkipped") : null].filter(Boolean).join(st.lang === "zh" ? "、" : ", ");
}
