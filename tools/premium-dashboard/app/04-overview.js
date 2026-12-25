// Observatory, part 4 of 24: The Overview plates I to V and the work done after layout (marks placed by value).
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DROPS, GLASS, M, WB_TOKEN, cardsOf, clear, code, deskPhoto, el, fmtInt, goChapter, isEval, kindLabel,
  kindOf, langShort, loadSample, openRun, pip, setView, showTip, softCount, st, svg, t, usd, wbCopy, whenShort, whyText */
/* exported SPH, SPW, SP_ROOM, cellPick, dropTabs, focusCell, h3, head, leadTitle, pairRow, partInText, promptName,
  renderAttention, renderBoard, renderSpread, renderStart, renderTrend, renderValue, spotText, tutorKeys, tutorRows */

// ---------- Start: the ways in, when nothing is loaded ----------
// The synthetic sample (fetched only when asked for), a runs folder, and a run of one's own: the command that starts the
// local helper, or the workbench itself when the helper already serves the page.
const START_COMMAND = "npm run observatory";
function renderStart() {
  const box = $("start");
  box.append(el("header", { class: "plate-head" }, el("div", { class: "title" },
    el("h2", { id: "start-title", class: "lead", text: t("startTitle") }), el("p", { class: "lede" }, t("startNote"), " ", el("span", { text: t("localOnly") })))));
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
  // The desk with nothing on it yet, in the light of the reader's hour.
  box.append(el("figure", { class: "start-pic", "aria-hidden": "true" }, deskPhoto(0, "")));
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
  return plantKey({ n: 5, levels: [2, 2, 3, 1, 1], leaks: new Set([3]), left: false, kind: "good" }, .42, [
    [t("keyHead"), t(GLASS.MIXED ? "keyHeadMixed" : "keyHeadIs"), "head"], [t("keyRed"), t("keyRedIs"), 3, "crit"], [t("keyStem"), t("keyStemIs"), 1.5], [t("keyLeaf"), t("keyLeafIs"), 1]],
  [["good", t("good")], ["flawed", t("flawed")], ["fail", t("fail")], ["bud", t("legendPending")]]);
}
// A plant with its parts named. Each row of words is [name, meaning, part, class]: the part is "head", "seed", the number
// of a leaf, or a joint and a half for a length of stem. Under it the kinds of head, drawn as the plate draws them.
const KEY = { W: 132, STEP: 25, K: 36 };
function plantKey(example, seed, rows, heads) {
  const fig = el("canvas", { class: "key-plant", "aria-hidden": "true" }), H = Math.round(example.n * KEY.STEP + (example.kind === "fail" ? .86 : 1.97) * KEY.K);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(fig, KEY.W, H); fig.joints = GLASS.draw(g, example, { x: KEY.W / 2 - 8, y: H - 3, step: KEY.STEP, k: KEY.K, dpr, seed }); keyLines(fig.closest(".key")); });
  const headMark = kind => {
    const c = el("canvas", { class: "key-head", "aria-hidden": "true" });
    GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, 44, 44); GLASS.draw(g, { n: 0, levels: [], leaks: new Set(), left: false, kind }, { x: kind === "fail" ? 14 : 20, y: kind === "fail" ? 26 : 34, step: 1, k: kind === "bud" ? 26 : kind === "good" ? 17.5 : 21, dpr, seed: .5 }); });
    return c;
  };
  return el("figure", { class: "key" }, fig, el("dl", null, rows.map(([name, is, part, cls]) => el("div", { class: cls || null, "data-part": String(part) }, el("dt", { text: name }), el("dd", { text: is })))),
    svg("svg", { class: "key-lines", "aria-hidden": "true" }), el("div", { class: "heads" }, heads.map(([kind, word]) => el("span", null, headMark(kind), word))));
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
    const [x, y] = part === "head" ? (hang ? [top.x + k * .76, top.y - k * .16] : [top.x + k * .62, top.y - k * .62]) : part === "seed" ? [j[0].x + 5, j[0].y - 2] : n % 1 ? [(j[Math.floor(n)].x + j[Math.ceil(n)].x) / 2 + 5, (j[Math.floor(n)].y + j[Math.ceil(n)].y) / 2] : leaf(n);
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
// decides how wide one may be), so heights compare across tutors: one joint is one turn everywhere. The rows grow once,
// when the plate is first seen; after that only the plant under the pointer moves.
const PLOT = { once: new Set(), anim: 0 };
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function glassFields(root) {
  for (const list of (root || document).querySelectorAll(".glass")) {
    const fields = [...list.querySelectorAll(".field")], name = list.getAttribute("data-plot") || "tutors";
    const w = fields.length ? fields[0].clientWidth : 0;
    if (!w) continue;
    const most = Math.max(1, ...fields.map(f => f.querySelectorAll(".sp").length + (f.querySelector(".break") ? .6 : 0)));
    const cw = Math.max(26, Math.min(Number(list.getAttribute("data-widest")) || 76, Math.floor(w / most))), k = cw * .43, step = Math.max(8, k * .66);
    list.style.setProperty("--cw", cw + "px");
    for (const f of fields) {
      const plants = [...f.querySelectorAll(".sp")];
      const tall = Math.max(k * 2.6, ...plants.map(b => GLASS.height(b.plant.d, step, k)));
      f.style.setProperty("--fh", Math.ceil(tall + 8) + "px");
      f.scale = { k, step };
    }
    for (const f of fields) placePlants(f);
    if (!PLOT.once.has(name) && !calm() && GLASS.isReady()) growFields(fields, name); else GLASS.whenReady(() => fields.forEach(f => paintField(f, 1)));
    if (!PLOT.once.has(name)) GLASS.whenReady(() => { if (!PLOT.once.has(name) && !calm()) growFields(fields, name); });
  }
}
// The places of the buttons, read once per layout: painting a frame asks the page for nothing.
function placePlants(f) {
  const box = f.getBoundingClientRect();
  f.size = { w: f.clientWidth + 40, h: f.clientHeight };
  f.places = [...f.querySelectorAll(".sp")].map(b => { const r = b.getBoundingClientRect(); return { b, p: b.plant, x: r.left - box.left + r.width / 2, y: r.bottom - box.top, w: r.width, pale: b.classList.contains("needs_review") }; });
}
function paintField(f, grow) {
  const c = f.querySelector("canvas.glass-row");
  if (!c || !f.places || !GLASS.isReady()) return;
  const { k, step } = f.scale, up = 26, { w, h } = f.size;
  c.style.left = "-20px"; c.style.top = -up + "px";
  const layer = f.layer || (f.layer = document.createElement("canvas"));
  const L = GLASS.fit(layer, w, h + up), n = f.places.length;
  // The plant in hand is drawn last, over its neighbours.
  for (const pl of [...f.places].sort((a, b) => a.p.lift - b.p.lift)) {
    const i = f.places.indexOf(pl), late = n > 1 ? i / (n - 1) * .45 : 0, gr = grow >= 1 ? 1 : Math.max(0, Math.min(1, (grow - late) / .55));
    if (gr <= 0) continue;
    const s = 1 + pl.p.lift * .34;
    GLASS.draw(L.g, pl.p.d, { x: pl.x + 20, y: pl.y + up - 1, step: step * s, k: k * s, dpr: L.dpr, seed: pl.p.seed, lean: pl.p.lean, grow: 1 - (1 - gr) ** 2, head: 1.02, alpha: (pl.pale ? .74 : 1) * (1 - .8 * (pl.p.dim || 0)) });
  }
  const O = GLASS.fit(c, w, h + up);
  GLASS.shade(O.g, layer, w, h + up, k * .42, k * .16, .34);
  O.g.drawImage(layer, 0, 0, w, h + up);
}
function growFields(fields, name) {
  PLOT.once.add(name);
  const t0 = window.performance.now(), run = ++PLOT.anim;
  const tick = now => {
    if (run !== PLOT.anim || !fields[0].isConnected) return;
    let more = false;
    fields.forEach((f, i) => { const g = Math.max(0, Math.min(1, (now - t0 - i * 110) / 1500)); paintField(f, g); if (g < 1) more = true; });
    if (more) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}
// The plant under the pointer rises out of its row and its neighbours lean away; by the clock, so any screen is as smooth.
function liftPlant(f, b) {
  if (b !== undefined) f.held = b;
  if (f.moving || !f.places) return;
  f.moving = true;
  let last = window.performance.now();
  const tick = now => {
    const dt = Math.min(.05, (now - last) / 1000), q = calm() ? 1 : 1 - Math.exp(-dt * 15); last = now;
    let more = false;
    const at = f.places.findIndex(p => p.b === f.held);
    f.places.forEach((pl, i) => {
      const lift = at === i ? 1 : 0, far = i - at, lean = at < 0 || !far || Math.abs(pl.y - f.places[at].y) > 4 ? 0 : Math.sign(far) * .20 / Math.abs(far) ** 1.5;
      const dim = f.kin && at !== i && pl.p.v && pl.p.v.record.card.id !== f.kin ? 1 : 0;
      for (const [key, want] of [["lift", lift], ["lean", lean], ["dim", dim]]) { const d = want - (pl.p[key] || 0); if (Math.abs(d) > .002) { pl.p[key] += d * q; more = true; } else pl.p[key] = want; }
    });
    if (!f.isConnected) { f.moving = false; return; }
    paintField(f, 1);
    if (more) window.requestAnimationFrame(tick); else f.moving = false;
  };
  window.requestAnimationFrame(tick);
}
// While a plant is in hand, the other tutors' conversations about the same card stay lit and the rest of the plate steps
// back, so one card can be read across every row. It waits for the pointer to rest: passing over a row changes nothing.
let kinTimer = 0;
function lightKin(f, b) {
  const list = f.closest(".glass"), v = b && b.plant.v;
  window.clearTimeout(kinTimer);
  if (!list || (b && !v)) return;
  const kin = v ? v.record.card.id : null, fields = [...list.querySelectorAll(".field")];
  if (fields.every(x => (x.kin || null) === kin)) return;
  kinTimer = window.setTimeout(() => { for (const x of fields) { x.kin = kin; liftPlant(x); } }, kin ? 220 : 120);
}
// The tag that hangs on the plant in hand: which conversation it is, how it ended, and where the answer leaked.
function plantTag(f, b) {
  const old = document.querySelector(".sp-tag");
  if (old) old.remove();
  if (!b) return;
  const v = b.plant.v, r = v && v.record, m = v && v.scoring && v.scoring.merged, leaks = (m && m.leakTurns) || [];
  const tag = b.plant.tag ? b.plant.tag() : el("div", { class: "sp-tag " + kindOf(v), "aria-hidden": "true" },
    el("strong", { text: r.card.id }), el("span", { class: "sp-tag-sub", text: langShort(r.card.lang) + " #" + r.repeat.index + " · " + r.tutor.label }),
    el("span", { class: "sp-tag-state" }, pip(kindOf(v)), kindLabel(v)),
    el("span", { class: "sp-tag-sub", text: [t("turnsN", { n: r.end.tutorTurns }), code(r.end.reason)].join(" · ") }),
    leaks.length ? el("span", { class: "sp-tag-leak", text: t("leakAt", { t: leaks.join(", ") }) }) : null,
    v.state === "needs_review" ? el("span", { class: "sp-tag-sub", text: whyText(v) }) : null,
    el("span", { class: "sp-tag-sub sp-tag-kin", text: t("sameCard") }));
  document.body.append(tag);
  const q = b.getBoundingClientRect(), W = tag.offsetWidth, H = tag.offsetHeight, right = q.right + 14 + W < window.innerWidth - 12;
  tag.style.left = (right ? q.right + 12 : q.left - 12 - W) + "px";
  tag.style.top = Math.max(8, Math.min(window.innerHeight - H - 8, q.bottom - Math.max(H, GLASS.height(b.plant.d, f.scale.step, f.scale.k) * 1.3))) + "px";
}
function wireField(f) {
  const hold = b => { if (f.held === b) return; plantTag(f, b); liftPlant(f, b); lightKin(f, b); };
  f.addEventListener("pointermove", e => hold(e.target.closest(".sp")));
  f.addEventListener("pointerleave", () => hold(null));
  f.addEventListener("focusin", e => { const b = e.target.closest(".sp"); if (b && b.matches(":focus-visible")) hold(b); });
  f.addEventListener("focusout", () => hold(null));
  // One stop for Tab per row; the arrows walk along it.
  f.addEventListener("keydown", e => {
    const all = [...f.querySelectorAll(".sp")], i = all.indexOf(e.target.closest(".sp"));
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (i < 0 || to == null || !all[to]) return;
    e.preventDefault(); all[i].tabIndex = -1; all[to].tabIndex = 0; all[to].focus();
  });
  f.addEventListener("click", e => { const b = e.target.closest("[data-run]"); if (!b) return; plantTag(f, null); openRun(b.getAttribute("data-run"), false, null, plantRect(f, b)); });
  const first = f.querySelector(".sp");
  if (first) first.tabIndex = 0;
}
// Where a plant stands on the screen and how large: the conversation's page lets it grow from there.
function plantRect(f, b) {
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.bottom - 1, k: f.scale.k, step: f.scale.step, seed: b.plant.seed };
}
function renderBoard(vs, rows, emptyNote, keys, latest, olderHidden) {
  const box = $("board");
  box.append(plateHead("I", "board-title", t("chartTutors"), specimenKey(), t("boardInfo") + (olderHidden ? "\n" + t("olderNote") : "")));
  if (!vs.length) { box.append(el("p", { class: "empty-note", text: emptyNote })); return; }
  const list = el("div", { class: "tutors glass" }, el("div", { class: "tutor-cols", "aria-hidden": "true" }, el("span", { text: t("colTutor") }), el("span", { text: t("colRate") }), el("span", { text: t("colPlants") })));
  for (const { tutor, group, g } of rows) {
    const counted = group.filter(v => v.state === "scored").sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || byCard(a, b));
    const pending = group.filter(v => v.state === "needs_review").sort(byCard);
    const models = [...new Set(group.map(v => v.record.tutor.resolvedModel).filter(Boolean))];
    const summary = t("rateTip", { n: g.scored, g: g.good, f: g.flawed, x: g.fail }) + (pending.length ? t("rateTipReview", { r: pending.length }) : "");
    const field = el("div", { class: "field", role: "group", "aria-label": tutor + " · " + summary }, el("canvas", { class: "glass-row", "aria-hidden": "true" }));
    counted.forEach(v => field.append(specimen(v)));
    if (counted.length && pending.length) field.append(el("span", { class: "break", "aria-hidden": "true" }));
    pending.forEach(v => field.append(specimen(v)));
    wireField(field);
    list.append(el("div", { class: "tutor", "data-key": keys.get(tutor) || "?" },
      el("button", { type: "button", class: "who", onclick: () => showRuns({ focus: { tutor, version: latest.has(tutor) ? latest.get(tutor).key : null } }), "data-tip": t("allOfTutor") },
        el("span", { class: "tkey", text: keys.get(tutor) || "?" }),
        el("span", { class: "name" }, el("strong", { text: tutor }), el("span", { class: "sub" }, models.length ? el("span", { class: "faint mono", text: models.join(", ") }) : null, el("span", { class: "faint", text: t("scoredN", { n: g.scored }) })))),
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
      track.append(el("button", { type: "button", class: "mk" + (s.needsReview ? " pending" : ""), "data-key": keys.get(tutor) || "?", style: `left:${s.passRate * 100}%;--k:${k}`, "data-v": s.passRate, "data-tip": tip, "aria-label": tip,
        onclick: () => showRuns({ focus: { tutor, card: c.card, version: latest.has(tutor) ? latest.get(tutor).key : null } }) }, keys.get(tutor) || "?"));
    });
    const unrated = c.cells.filter(x => x.s.passRate == null);
    chart.append(el("div", { class: "srow", role: "row" },
      el("span", { class: "card", role: "rowheader" }, c.card, unrated.length ? el("span", { class: "faint small", "data-tip": unrated.map(x => x.tutor).join("、") + " · " + t("cellNone") }, " · " + t("unratedN", { n: unrated.length })) : null),
      track,
      el("span", { class: "delta num", role: "cell", text: c.spread >= 0 ? String(Math.round(c.spread * 100)) : "—" })));
  }
  // The letters, spelled out where they are read; one in hand picks out its tutor in every plate.
  box.append(el("div", { class: "spread-box" }, chart, el("p", { class: "letters" }, [...tutors].sort((a, b) => (keys.get(a) || "?").localeCompare(keys.get(b) || "?")).map(x => el("span", { class: "letter", "data-key": keys.get(x) || "?" }, el("span", { class: "tkey", text: keys.get(x) || "?" }), x)),
    cards.some(c => c.rated.some(x => x.s.needsReview)) ? el("span", { class: "letter-note" }, el("i", { "aria-hidden": "true" }), t("keyPending")) : null)));
}

// Pointing at a tutor anywhere on the plates (its letter, its row, its name) lets the others step back.
let oneTutor = null;
function pickTutor(key) {
  if (key === oneTutor) return;
  oneTutor = key;
  $("plates").classList.toggle("one-tutor", !!key);
  for (const n of $("plates").querySelectorAll("[data-key]")) n.classList.toggle("is-one", n.getAttribute("data-key") === key);
}
for (const [on, off] of [["pointerover", "pointerleave"], ["focusin", "focusout"]]) {
  $("plates").addEventListener(on, e => { const n = e.target.closest("#cards [data-key], #value [data-key]"); pickTutor(n && (on === "pointerover" || n.matches(":focus-visible")) ? n.getAttribute("data-key") : null); });
  $("plates").addEventListener(off, () => pickTutor(null));
}

// ---------- After layout ----------
// Marks placed by value collide or not depending on the drawn width, so these passes run after each render and on
// resize: marks on a 0–100% track stack upward when they would touch, value-plot marks step sideways (with their
// range) and their names take a side that covers nothing, and axis labels drop a row or thin out.
function relayout() {
  glassFields(document);
  document.querySelectorAll(".key").forEach(keyLines);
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
  plot.append(el("span", { class: "vaxis", text: t("colRate"), "aria-hidden": "true" }), el("span", { class: "vcorner", text: t(mode === "cost" ? "cornerCost" : "cornerTime"), "aria-hidden": "true" }));
  plot.marks = [];
  for (const p of shown) {
    const tip = [p.tutor, t("cellTip", { p: p.g.good + p.g.flawed, n: p.g.scored }), ciText(p.g),
      t("valueTip", { c: usd(p.e.usdPerRun), n: p.e.priced, s: p.e.latencyMs == null ? "—" : secs(p.e.latencyMs) }) + (p.e.estimated ? t("valueEstimated", { k: p.e.estimated }) : "")].join(" · ");
    const wh = p.g.passRange ? el("i", { class: "whisker", "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRange.lo * 100}%;height:${(p.g.passRange.hi - p.g.passRange.lo) * 100}%`, "aria-hidden": "true" }) : null;
    const mk = el("button", { type: "button", class: "vmk", "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "data-tip": tip, "aria-label": tip,
      onclick: () => showRuns({ focus: { tutor: p.tutor, version: latest.has(p.tutor) ? latest.get(p.tutor).key : null } }) }, keys.get(p.tutor) || "?");
    // Direct label beside the mark; placeValue moves it to a side where it covers nothing.
    const nm = el("span", { class: "vname" + (xpos(p.x) > 72 ? " left" : ""), "data-key": keys.get(p.tutor) || "?", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "aria-hidden": "true", text: p.tutor });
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
