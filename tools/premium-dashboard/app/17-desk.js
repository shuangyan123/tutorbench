// Observatory, part 17 of 24: The desk (OBS-002 B-3), the page the Observatory opens on. Three lists, read from the
// catalogue's own entries (dossier.js, desk): what waits for a person, what is running, and what finished last. Each
// line opens its evaluation's dossier at the chapter the line is about. The desk says only what the files say, as of
// the moment they were read: it predicts nothing, weighs nothing and adds nothing across evaluation systems.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, calm, capital, catalogueNow, catEntry, catWhen, clear, code, colon, commonCut, DEMO, DOS, dot, el, eligWord,
  fmtInt, foundWords, GLASS, goChapter, goWarnings, leadTitle, leakPart, listJoin, M, MOTION, openDossier, openFromSpine,
  render, renderRail, sampleOn, scaleWord, SEEN, setView, shelfBook, st, statusWord, svg, systemWord, t, titleSpan, tOr,
  when, whyLine, whyShort, yearIn */
/* exported deskHour, deskLight, setDeskLight, tryDeskLight, deskNow, deskWaiting, renderDesk */

const DESK_SHOWN = 12;
// The rows of "needs you" shown before the rest are asked for.
const deskFresh = () => ({ all: false, past: false, last: null, back: null });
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
const deskWaiting = () => { const D = deskNow(), n = [...D.needs, ...(D.unplaced ? [unplacedItem(D)] : [])].filter(x => !SEEN.has(seenKey(x))).length; return n || null; };
// A line that was looked through is named by what it says, so one that says something new waits again.
const unplacedItem = D => ({ id: null, level: "warn", at: null, kind: "unplaced", n: D.unplaced });
const seenKey = x => "desk:" + [x.id, x.kind, x.at, x.n, x.of, x.state, x.value, x.reason].map(v => (v == null ? "" : String(v))).join("|");
// Opens the evaluation at the chapter the line is about; conversations waiting for review open as that list.
function deskOpen(item, li) {
  const draw = () => {
    openDossier(item.id, item.ch);
    if (item.filter && st.view === "dossier") {
      Object.assign(st.runFilter, { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, item.filter);
      st.limit = 100;
      goChapter(item.ch);
    }
  };
  if (st.desk) st.desk.last = seenKey(item);
  const from = li && deskSpot(deskOpenLines().indexOf(li));
  if (from) MOTION.openCover({ from, cloth: "desk", draw }); else MOTION.turn(draw);
}
// Where the nth line's dossier lies on the screen now, drawn out as it is while the line is pointed at: the four corners of
// its cover. Null when the picture is out of sight or the pile has no dossier for the line.
function deskSpot(nth) {
  const over = $("desk").querySelector(".desk-over"), i = over ? over.drawn.length - 1 - nth : -1;
  if (nth < 0 || i < 0 || !over.getScreenCTM) return null;
  const box = over.closest(".desk-frame").getBoundingClientRect();
  if (box.bottom < 160 || box.top > window.innerHeight - 160) return null;
  const [p, [dx, dy]] = PULL[i], m = over.getScreenCTM();
  return [[10, 11], [8, 9], [4, 5], [6, 7]].map(([a, b]) => { const q = new window.DOMPoint(p[a] + dx, p[b] + dy).matrixTransform(m); return [q.x, q.y]; });
}

// ---------- the words of one line ----------
function needWords(x, e) {
  switch (x.kind) {
    case "stopped": {
      // What happened and how far it had come. The files' own word for it, and where that was read, are the hover's.
      const own = x.from === "progress" ? x.reason : x.value, s = x.from === "progress" ? (x.reason ? code(x.reason) : t("stProgressShort_stopped")) : e.system === "p1-audit" ? tOr("p1s_" + x.value, x.value) : statusWord(e);
      const n = e.progress && e.progress.done != null ? e.progress.done : e.scale.n, m = e.progress && e.progress.total != null ? e.progress.total : e.scale.planned;
      const far = m && n < m ? t("stopFar_" + e.scale.unit, { n: fmtInt(n), m: fmtInt(m) }) : null;
      return { text: tOr("stopSay_" + own, s), more: far, tip: s + (own && own !== s ? " · " + own : "") + "\n" + t("from_" + (x.from || "none")) };
    }
    case "review": return { text: t(x.n === 1 ? "needReviewOne" : "needReview", { n: fmtInt(x.n) }), more: t("needReviewMore") };
    case "calib-review": return { text: t(x.state === "open" && !x.n ? "needCalib_openDone" : "needCalib_" + x.state, { n: x.n == null ? "" : fmtInt(x.n) }) };
    case "planned": return { text: t("needPlanned") };
    case "errors": {
      // What broke comes first; runs that only wait for a judge, and what was found already, stand beside it.
      const [first, ...rest] = x.whys || [];
      if (!first) return { text: t(x.n === x.of ? "needErrorsAll" : "needErrors", { n: fmtInt(x.n), m: fmtInt(x.of) }) };
      if (x.found) return { text: foundWords(x), more: [leakPart(x), listJoin(x.whys.map(w => whyShort(w, x.of)))].filter(Boolean).join(dot), calm: true };
      return { text: whyLine(first, x.of).replace(/[。.]$/u, ""), more: rest.length ? t("needWhyRest", { l: listJoin(rest.map(w => whyShort(w, x.of))) }) : null, calm: first.why === "nojudge" };
    }
    case "found": return { text: foundWords(x), more: [leakPart(x), t("needFoundOf", { n: fmtInt(x.of) })].filter(Boolean).join(dot) };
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
  const D = deskNow(), n = deskWaiting() || 0, fresh = landed !== st.loadedAt, pic = deskPicture(n, fresh);
  landed = st.loadedAt;
  box.append(el("div", { class: "desk-main" }, needsSection(D, c), recentSection(D)), el("div", { class: "desk-side" }, el("div", { class: "desk-hold" }, pic, runningSection(D))));
  if (fresh) landPile(pic, n);
  readAgo();
  // Back from what a line opened: that line lights up for a moment, where the eye left it.
  const was = c.last && [...box.querySelectorAll(".desk-line")].find(li => li.key === c.last);
  c.last = null;
  if (was) { was.classList.add("back"); window.requestAnimationFrame(() => { const r = was.getBoundingClientRect(); if (r.bottom > window.innerHeight || r.top < 80) was.scrollIntoView({ block: "center" }); }); }
}
// The dossiers come onto the desk one upon another, once for every folder that is opened: the table is there first and stays
// as it is. Pictures that take too long are left out, and the pile stands as it will stay.
let landed = null, woken = false;
function landPile(fig, n) {
  const full = fig.querySelector(".desk-full"), img = full.querySelector("img"), pile = deskPileOf(n), last = img.dataset.last;
  if (!last) return;
  const turn = fades, from = window.performance.now(), steps = [...new Set(DEMO && pile > 4 ? [.25, .5, .75, 1].map(k => Math.round(pile * k)) : Array.from({ length: pile }, (_, i) => i + 1))];
  const shots = steps.map(k => { const p = new window.Image(); p.src = k === pile ? last : deskSrc(k); p.className = "desk-next"; p.alt = ""; p.ready = p.decode().then(() => true, () => k === pile); return p; });
  const wait = ms => new Promise(done => { setTimeout(done, ms); }), late = () => wait(Math.max(0, 1500 - (window.performance.now() - from))).then(() => false);
  (async () => {
    let at = 0;
    for (const p of shots) {
      const end = p === shots[shots.length - 1];
      if (!(await (end ? p.ready : Promise.race([p.ready, late()])))) continue;
      await wait(Math.max(0, at + (DEMO ? 150 : 95) - window.performance.now()));
      if (turn !== fades || !fig.isConnected) return;
      at = window.performance.now();
      full.insertBefore(p, full.querySelector(".desk-over"));
      p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: end ? 220 : 90, easing: "ease-out" });
    }
    await wait(240);
    img.src = last; delete img.dataset.last;
    await img.decode().catch(() => { /* shown as it comes */ });
    for (const p of shots) p.remove();
  })();
}
// The light of the desk follows the clock, or stays as the person set it (Settings).
const LIGHT_KEY = "premium-dashboard-light", LIGHTS = ["morning", "day", "evening", "night"];
let light = (() => { try { const v = localStorage.getItem(LIGHT_KEY); return LIGHTS.includes(v) ? v : null; } catch { return null; } })();
const deskLight = () => light || "auto";
function setDeskLight(v) {
  tried = null;
  light = LIGHTS.includes(v) ? v : null;
  try { if (light) localStorage.setItem(LIGHT_KEY, light); else localStorage.removeItem(LIGHT_KEY); } catch { /* storage unavailable: it holds for this page only */ }
  if (st.dataset && st.view === "desk") render();
}
// A light tried out from Settings: the desk stands in it as long as the pointer rests on its window.
let tried = null;
function tryDeskLight(v) {
  const was = deskHour();
  tried = v;
  if (deskHour() === was || !st.dataset || st.view !== "desk") return;
  const old = $("desk").querySelector(".desk-pic");
  if (old) deskFade(old, deskPicture(deskWaiting() || 0));
}
const deskHour = () => { const now = tried && tried !== "auto" ? tried : tried ? null : light; if (now) return now; const h = new Date().getHours(); return h >= 5 && h < 10 ? "morning" : h >= 10 && h < 16 ? "day" : h >= 16 && h < 19 ? "evening" : "night"; };
// The pictures there are (look/desk-<light>-<dossiers>.webp): the pile that is nearest to the count.
const DESK_PILES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const deskSrc = pile => GLASS.BASE + "desk-" + deskHour() + "-" + pile + ".webp", deskPileOf = n => DESK_PILES.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
const deskPhoto = (pile, alt, land) => el("img", { src: deskSrc(land ? 0 : pile), "data-last": land ? deskSrc(pile) : null, width: "1760", height: "1440", alt, decoding: "async" });
// Where the dossiers lie in those pictures (1760 x 1440), from the bottom: the front edge and the far corners of each, the
// way it comes out, and the box of the picture of it drawn out (look/pull/, by look/render/desk.py "pull") with nothing,
// one, or more lying on it.
const PULL = [
  [[765,1202,1413,1252,1416,1224,764,1174,1396,806,877,775],[-8,66],[[698,740,1466,1414],[698,1140,1466,1414],[698,1140,1466,1414]]],
  [[756,1161,1404,1210,1408,1168,756,1120,1390,762,870,731],[-8,65],[[690,696,1458,1370],[690,1086,1458,1370],[690,1086,1458,1370]]],
  [[771,1139,1428,1172,1431,1144,770,1110,1379,738,854,718],[-3,65],[[710,682,1486,1332],[710,1076,1486,1332],[710,1076,1486,1332]]],
  [[766,1100,1424,1144,1428,1104,765,1061,1397,706,870,678],[-6,64],[[700,644,1480,1302],[700,1026,1480,1302],[700,1026,1480,1302]]],
  [[696,1032,1343,1121,1346,1087,694,999,1426,695,902,639],[-23,61],[[614,604,1472,1278],[614,964,1394,1278],[614,964,1394,1278]]],
  [[757,1028,1424,1066,1428,1027,756,990,1387,641,856,618],[-5,62],[[692,582,1482,1222],[692,954,1482,1222],[692,954,1482,1222]]],
  [[798,999,1473,1027,1476,992,797,964,1405,611,870,594],[0,62],[[738,558,1534,1184],[738,930,1534,1184],[738,930,1534,1184]]],
  [[714,941,1384,1013,1386,984,714,912,1429,605,893,560],[-18,60],[[638,526,1476,1168],[638,878,1434,1168],[638,878,1434,1168]]],
  [[739,903,1409,976,1412,947,738,874,1455,576,919,530],[-18,58],[[662,496,1502,1130],[662,840,1458,1130],[662,840,1458,1130]]],
  [[714,870,1383,953,1387,907,713,825,1461,543,922,492],[-23,57],[[632,456,1508,1106],[632,790,1434,1106],[632,790,1434,1106]]],
  [[691,833,1368,913,1372,868,690,790,1443,509,900,460],[-23,57],[[608,426,1490,1066],[608,756,1420,1066]]],
  [[748,810,1445,864,1449,823,747,769,1446,467,894,435],[-12,57],[[676,400,1496,1016]]],
];
function deskPicture(n, land) {
  const pile = deskPileOf(n), words = t(n === 1 ? "deskPileOne" : "deskPile", { n: fmtInt(n) }), stops = deskStops();
  // One dossier of the pile is one line of the list, the topmost the first: pointed at, either answers with the other.
  const over = svg("svg", { class: "desk-over", viewBox: "0 0 1760 1440", "aria-hidden": "true" }), drawn = [];
  for (let i = 0; i < pile; i++) {
    const nth = pile - 1 - i, above = Math.min(2, nth), [p, [dx, dy], boxes] = PULL[i], [x0, y0, x1, y1] = boxes[above];
    const pic = svg("image", { class: "desk-out", x: x0, y: y0, width: x1 - x0, height: y1 - y0, style: `--dx:${-dx * .8}px;--dy:${-dy * .8}px` });
    pic.src = GLASS.BASE + "pull/" + deskHour() + "-" + i + "-" + above + ".webp";
    const at = (a, b) => p[a] + "," + p[b], front = [at(0, 1), at(2, 3), at(4, 5)], hit = svg("polygon", { class: "desk-hit", points: [...front, ...(nth ? [] : [at(8, 9), at(10, 11)]), at(6, 7)].join(" ") });
    const line = () => deskOpenLines()[nth];
    hit.addEventListener("pointerenter", () => pullOut(nth)); hit.addEventListener("pointerleave", () => pullOut(null));
    hit.addEventListener("click", () => { const li = line(); if (li) li.querySelector(".desk-what").click(); });
    drawn.unshift(pic); over.append(pic, hit);
  }
  // The far ones first, so what lies on top is also on top here; every hit area lies over every picture.
  over.slips = pile === n ? Array.from({ length: Math.min(stops, pile) }, (_, nth) => bookmark(pile - 1 - nth, nth)) : [];
  over.append(...over.slips, ...over.querySelectorAll(".desk-hit"));
  over.drawn = drawn;
  const fetchThem = () => { for (const pic of drawn) { const im = new window.Image(); im.onload = () => { pic.setAttribute("href", pic.src); }; im.src = pic.src; } };
  if (pile && !window.matchMedia("(hover: none)").matches) (window.requestIdleCallback || (f => window.setTimeout(f, 900)))(fetchThem);
  land = land && pile > 0 && !calm() && typeof over.animate === "function";
  const still = woken;
  woken = true;
  return el("figure", { class: "desk-pic light-" + deskHour() + (still ? " still" : "") + (land ? " landing" : "") }, el("div", { class: "desk-frame" }, el("div", { class: "desk-full" }, deskPhoto(pile, n ? words : "", land), over)),
    el("figcaption", null, el("span", { text: t("deskLight_" + deskHour()) }), n && pile === n ? el("span", { text: words + (stops ? t("deskMarked", { n: fmtInt(stops) }) : "") }) : null));
}
// How many of the things that wait are evaluations that stopped: they come first in the list, so they lie on top.
const deskStops = () => deskNow().needs.filter(x => x.level === "crit" && !SEEN.has(seenKey(x))).length;
// A slip of paper that sticks out of the ith dossier from below, with the mark its line has: this one stopped.
function bookmark(i, nth) {
  const [p, [dx, dy]] = PULL[i], along = (a, b, u) => [p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u], u = .1 + .125 * (nth % 6), w = .062;
  const mid = v => { const [ax, ay] = along(6, 4, v), [bx, by] = along(0, 2, v); return [ax * .42 + bx * .58, ay * .42 + by * .58]; }, k = .62;
  const a = mid(u), b = mid(u + w), out = ([x, y], m) => [x + dx * m, y + dy * m], c = out(b, k), d = out(a, k), pts = q => q.map(z => z.map(v => v.toFixed(1)).join(",")).join(" "), cx = (a[0] + c[0]) / 2 + dx * .06, cy = (a[1] + c[1]) / 2 + dy * .06, r = 7.5;
  const g = svg("g", { class: "desk-mark-slip", style: `--dx:${dx}px;--dy:${dy}px` });
  g.append(...[[9, 12], [6, 8], [3, 4]].map(([sx, sy]) => svg("polygon", { class: "slip-shade", points: pts([a, [b[0] + sx * .4, b[1]], [c[0] + sx, c[1] + sy], [d[0] + sx * .3, d[1] + sy]]) })), svg("polygon", { class: "slip-paper", points: pts([a, b, c, d]) }), svg("path", { class: "slip-edge", d: `M${d[0].toFixed(1)} ${d[1].toFixed(1)}L${c[0].toFixed(1)} ${c[1].toFixed(1)}` }),
    svg("path", { class: "slip-x", d: `M${(cx - r).toFixed(1)} ${(cy - r).toFixed(1)}l${2 * r} ${2 * r}M${(cx + r).toFixed(1)} ${(cy - r).toFixed(1)}l${-2 * r} ${2 * r}` }));
  return g;
}
const deskOpenLines = () => [...$("desk").querySelectorAll(".desk-needs .desk-line:not(.seen)")];
// The nth line that waits and its dossier: it comes a little way out of the pile, and the line stands as if pointed at.
function pullOut(nth) {
  const over = $("desk").querySelector(".desk-over");
  // Its slip comes with it; what lies just under it is covered, slips and all.
  if (over) { over.drawn.forEach((pic, i) => pic.classList.toggle("on", i === nth)); over.slips.forEach((s, i) => { s.classList.toggle("on", i === nth); s.classList.toggle("under", nth != null && (i === nth + 1 || i === nth + 2)); }); }
  deskOpenLines().forEach((li, i) => li.classList.toggle("hot", i === nth));
}
// Looked through: the line steps back, and there is one dossier less on the desk. Pressed again it waits as before.
function deskSeen(x, li) {
  const key = seenKey(x), on = !SEEN.has(key), box = $("desk"), keys = li.contains(document.activeElement) && document.activeElement.matches(":focus-visible");
  pullOut(null); SEEN.set(key, on); lineSeen(li, on);
  li.querySelector(".desk-seen").classList.toggle("drawn", on);
  const n = deskWaiting() || 0, title = box.querySelector("#desk-needs-title");
  title.replaceWith(leadTitle("desk-needs-title", n === 1 ? "deskLeadOne" : n ? "deskLead" : "deskLeadNone", n));
  renderRail();
  deskFade(box.querySelector(".desk-pic"), deskPicture(n));
  // Then it folds away to the last line of the list, or comes back to its place.
  const next = li.nextElementSibling || li.previousElementSibling, to = next ? next.key : null, turn = ++foldings, put = () => {
    if (turn !== foldings || !li.isConnected) return;
    const sec = needsSection(deskNow(), st.desk);
    box.querySelector("#desk-needs").replaceWith(sec);
    readAgo();
    if (keys) { const go = to && [...sec.querySelectorAll(".desk-line")].find(z => z.key === to); (go ? go.querySelector(".desk-seen") : sec.querySelector(".desk-past-head") || sec.querySelector(".desk-seen"))?.focus(); }
  };
  if (calm() || typeof li.animate !== "function") { put(); return; }
  const h = li.offsetHeight;
  li.style.overflow = "hidden";
  li.animate([{ height: h + "px", opacity: 1 }, { height: "0px", paddingBlock: "0px", opacity: 0 }], { duration: 340, delay: on ? 620 : 120, easing: "cubic-bezier(.5, .05, .2, 1)", fill: "forwards" }).finished.then(put, put);
}
let foldings = 0;
// One picture of the desk comes up over the one before it.
let fades = 0;
function deskFade(old, next) {
  const turn = ++fades;
  const was = old.querySelector(".desk-full"), now = next.querySelector(".desk-full"), img = now.querySelector("img"), put = () => { if (turn === fades && old.isConnected) old.replaceWith(next); };
  next.classList.add("still");
  if (calm() || typeof was.animate !== "function") { put(); return; }
  img.decode().catch(() => { /* shown as it comes */ }).then(() => {
    if (turn !== fades || !old.isConnected) return;
    const over = img.cloneNode(); over.className = "desk-next"; was.append(over);
    over.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 460, easing: "ease-in-out" }).finished.then(put, put);
  });
}
function lineSeen(li, on) {
  li.classList.toggle("seen", on); li.classList.remove("hot");
  const b = li.querySelector(".desk-seen");
  b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("data-tip", t(on ? "deskUnsee" : "deskSee"));
}
// One thing that waits: what it is in large type, which evaluation, the chapter it opens on, and when. A click anywhere on
// the line does what its button does.
function deskLine(x, words, onOpen, chapter) {
  const e = x.id ? catEntry(x.id) : null;
  const li = el("li", { class: "desk-line lv-" + x.level, "data-id": x.id, "data-kind": x.kind || null },
    el("div", { class: "desk-say" }, el("button", { type: "button", class: "desk-what cat-open", "aria-label": words.which ? capital(words.text) + colon() + words.which : null, "data-tip": words.tip || null, onclick: () => onOpen(li) }, capital(words.text)), words.more ? el("span", { class: "desk-more", text: words.more }) : null, x.kind === "errors" && !words.calm ? errorDots((x.whys || []).filter(w => w.why !== "nojudge").reduce((k, w) => k + w.n, 0) || x.n, x.of) : null),
    el("span", { class: "desk-ch", text: chapter }),
    el("span", { class: "desk-when num", "data-tip": x.at ? when(x.at) : null }, x.at ? dayHour(x.at) : null, el("span", { class: "desk-go", "aria-hidden": "true" })),
    // Which evaluation it is stands last and small: a person looks for what happened, and only then for its number. Its system
    // is named only where the data holds more than one.
    el("span", { class: "desk-who" }, e && new Set(catalogueNow().entries.map(systemWord)).size > 1 ? el("span", { class: "desk-sys", text: systemWord(e) }) : null, e ? titleSpan(e) : el("span", { class: "mono", text: t("deskWholeData") })),
    el("button", { type: "button", class: "desk-seen", "aria-label": t("deskSee") + colon() + words.text, onclick: () => deskSeen(x, li) }, tick()));
  li.key = seenKey(x);
  lineSeen(li, SEEN.has(li.key));
  const mine = () => (li.classList.contains("seen") ? null : deskOpenLines().indexOf(li));
  li.addEventListener("pointerenter", ev => { if (ev.pointerType !== "touch") pullOut(mine()); }); li.addEventListener("pointerleave", () => pullOut(null));
  li.addEventListener("focusin", ev => { if (ev.target.matches(":focus-visible")) pullOut(mine()); }); li.addEventListener("focusout", () => pullOut(null));
  li.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; onOpen(li); });
  return li;
}
// A day with its hour; a narrow line keeps the day alone, but for today and yesterday, and so does a day long past, which has its year.
function dayHour(iso) {
  const s = catWhen(iso), cut = s.search(/[, ]+\d\d:\d\d$/u);
  if (cut > 0 && yearIn(iso)) return s.slice(0, cut);
  return cut > 0 && /\d/u.test(s.slice(0, cut)) ? [s.slice(0, cut), el("span", { class: "desk-hour", text: s.slice(cut) })] : s;
}
// One dot for a case that was run, black where it ended in an error: thirteen of thirteen looks like what it is.
function errorDots(n, of) {
  if (!(of > 1) || of > 60) return null;
  return el("span", { class: "desk-dots", "aria-hidden": "true" }, Array.from({ length: of }, (_, i) => el("i", { class: i < n ? "on" : null })));
}
const tick = () => { const s = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true" }); s.append(svg("path", { d: "M4.8 10.4l3.5 3.5 7-7.8", pathLength: "1" })); return s; };
function needsSection(D, c) {
  const items = [...D.needs], all = items.length + (D.unplaced ? 1 : 0), n = deskWaiting() || 0;
  const sec = el("section", { class: "sec desk-needs" + (all ? "" : " is-empty"), id: "desk-needs", "aria-labelledby": "desk-needs-title" });
  // When the files were read: the desk knows nothing later than that (the hover says so, with the hour).
  sec.append(el("header", { class: "desk-head" }, leadTitle("desk-needs-title", n === 1 ? "deskLeadOne" : n ? "deskLead" : "deskLeadNone", n), el("p", { class: "desk-asof" }, el("span", { tabindex: "0", "data-tip": t("deskAsOf", { t: st.loadedAt ? when(new Date(st.loadedAt).toISOString()) : "—" }) + "\n" + t("deskAsOfTip") }))));
  if (!all) { sec.append(el("p", { class: "empty-note", text: t("deskNeedsNone") })); return sec; }
  const gone = x => SEEN.has(seenKey(x)), open = items.filter(x => !gone(x)), shown = c.all ? open : open.slice(0, DESK_SHOWN), lost = D.unplaced ? unplacedItem(D) : null;
  // Lines that would read the same say in a word which evaluation each is.
  const cut = commonCut(catalogueNow().entries.map(e => e.title)), says = new Map();
  for (const x of items) { const s = needWords(x, catEntry(x.id)).text; says.set(s, (says.get(s) || 0) + 1); }
  const line = x => {
    if (x === lost) return deskLine(x, { text: t(D.unplaced === 1 ? "needUnplacedOne" : "needUnplaced", { n: fmtInt(D.unplaced) }) }, () => goWarnings(), t("deskSeeProblems"));
    const e = catEntry(x.id), w = needWords(x, e);
    return deskLine(x, says.get(w.text) > 1 && e ? { ...w, which: e.title.slice(cut) } : w, li => deskOpen(x, li), t("deskGoTo", { c: t("ch_" + x.ch) }));
  };
  for (const level of ["crit", "warn", "info"]) {
    const rows = shown.filter(x => x.level === level).map(line), extra = level === "warn" && lost && !gone(lost);
    // Problems no reader could place: one line, opening the list of reading problems, never taken as "no problem".
    if (extra) rows.push(line(lost));
    if (!rows.length) continue;
    const ofLevel = open.filter(x => x.level === level).length + (extra ? 1 : 0);
    sec.append(el("section", { class: "desk-group lv-" + level }, el("h3", null, el("span", { class: "desk-mark", "aria-hidden": "true", text: LEVEL_MARK[level] }), t("deskGroup_" + level), el("span", { class: "count", text: fmtInt(ofLevel) })), el("ol", null, rows)));
  }
  if (open.length > shown.length) sec.append(el("button", { type: "button", class: "more", onclick: () => { c.all = true; render(); } }, t("deskShowAll", { n: fmtInt(open.length) })));
  // What was looked through is one line at the foot; opened, each can be put back.
  const past = [...items, ...(lost ? [lost] : [])].filter(gone);
  if (past.length) {
    const list = el("ol", { id: "desk-past", hidden: !c.past }, past.map(line)), head = el("button", { type: "button", class: "desk-past-head", "aria-expanded": String(c.past), "aria-controls": "desk-past",
      onclick: () => { c.past = !c.past; list.hidden = !c.past; head.setAttribute("aria-expanded", String(c.past)); } }, el("span", { class: "bc-chev", "aria-hidden": "true" }), t("deskPast", { n: fmtInt(past.length) }));
    sec.append(el("section", { class: "desk-past" }, head, list));
  }
  return sec;
}
function runningSection(D) {
  // Nothing runs: nothing to say, and the picture has the place down to the foot of the window.
  if (!D.running.length) return null;
  const sec = el("section", { class: "desk-running", id: "desk-running", "aria-labelledby": "desk-running-title" });
  sec.append(el("h2", { id: "desk-running-title", text: t("deskRunning") }));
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
  sec.append(el("header", null, el("h2", { id: "desk-recent-title", text: t("deskRecent") }), el("button", { type: "button", class: "link-btn", onclick: () => setView("catalogue") }, total === 1 ? t("viewCatalogue") : t("deskAll", { n: fmtInt(total) }))));
  if (!D.recent.length) { sec.append(el("p", { class: "empty-note", text: t("deskRecentNone") })); return sec; }
  // Their backs on a narrow shelf, and beside it a line for each, in the same order: pointed at, either answers with the other.
  const list = D.recent, cut = commonCut(catalogueNow().entries.map(e => e.title)), books = list.map(e => shelfBook(e, cut));
  const rows = list.map((e, i) => {
    const s = statusWord(e), li = el("li", { "data-id": e.id }, el("button", { type: "button", class: "cat-open", "aria-label": e.title, onclick: () => openFromSpine(e, books[i]) }, sampleOn() ? null : el("span", { class: "faint", text: e.title.slice(0, cut) }), e.title.slice(cut)),
      el("span", { class: "desk-sub", text: [systemWord(e), scaleWord(e), s && s !== "—" ? s : null, sampleOn() ? null : eligWord(e)].filter(Boolean).join(" · ") }),
      el("span", { class: "desk-when num", "data-tip": e.at ? when(e.at) : null, text: e.at ? catWhen(e.at) : "—" }));
    li.addEventListener("click", ev => { if (ev.target.closest("button, a") || String(window.getSelection() || "")) return; openFromSpine(e, books[i]); });
    return li;
  });
  const point = i => { books.forEach((b, k) => b.classList.toggle("out", k === i)); rows.forEach((r, k) => r.classList.toggle("on", k === i)); };
  [books, rows].forEach(xs => xs.forEach((x, i) => { x.addEventListener("pointerenter", () => point(i)); x.addEventListener("pointerleave", () => point(-1)); }));
  rows.forEach((r, i) => { r.addEventListener("focusin", () => point(i)); r.addEventListener("focusout", () => point(-1)); });
  sec.append(el("div", { class: "desk-last" }, el("div", { class: "shelf desk-shelf", "aria-hidden": "true" }, books), el("ol", null, rows)));
  return sec;
}
// How long ago the files were read, in words, kept true while the page stands open.
function readAgo() {
  const n = $("desk").querySelector(".desk-asof > span"), min = st.loadedAt ? Math.max(0, Math.floor((Date.now() - st.loadedAt) / 60000)) : null;
  if (n) n.textContent = min == null ? t("deskAsOf", { t: "—" }) : min < 2 ? t("readNow") : min < 60 ? t("readMin", { n: min }) : min < 120 ? t("readHour") : min < 1440 ? t("readHours", { n: Math.floor(min / 60) }) : t("deskAsOf", { t: catWhen(new Date(st.loadedAt).toISOString()) });
}
window.setInterval(() => { if (st.view === "desk" && st.dataset) readAgo(); }, 30000);
