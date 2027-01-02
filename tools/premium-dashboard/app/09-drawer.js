// Observatory, part 9 of 24: The run drawer and the tooltip.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, calm, cardName, caseToggle, clear, closeNav, clsOf, code, colon, copyLink, el, flowerMark, fmtInt, focusWord,
  fpText, GLASS, glassFields, inferenceText, innerWidth, isEval, judgeEl, judgeName, kindLabel, kindOf, langWord,
  leakQuotes, leakSpots, M, mark, markSeen, nameThePage, noteOpened, noteUi, ODD, partsView, pcheck, peekData, pip,
  plainSaid, plantRect, promptName, Range, readQ, remark, RUNS, SAID, saidHasMarks, saveFile, secs, shaHex, shortCommit,
  shortHash, smallTable, specimen, specimenData, specimenTip, st, stateWord, studentData, studentLeaf, studentTip, svg,
  syncHash, t, TAPS, textBox, timed, timelineSection, tOr, tutorName, tutorRows, usd, verdictMark, views, wbCopy, when,
  whenShort, whoOf, whyText, wireField */
/* exported SEEN, eventWords, openRun */

// ---------- the reading room ----------
// One conversation, opened over the paper (#drawer keeps its name): the rail stays in reach, the page behind it rests.
// On the left the conversation's plant stands as tall as the window; beside it the words, set like a script, with what
// the judges said in the margin of the turn they said it about; then an appendix. The plant and the script are one
// thing: the turn being read is the leaf that stands out, with a line from one to the other, and a leaf leads to its turn.
let lastFocus = null, drawerMsg = null;
const BEHIND_DRAWER = ["paper", "skip", "totop"];
const ROOM = { seq: [], queue: false, plant: null, turn: 0, hand: 0, line: null, frame: 0, flight: 0, tech: false, why: false };
// ---------- looked through ----------
// What the reader has been through, by name ("run:…", "desk:…") and when. It is kept in this browser only and changes
// nothing in a record: a conversation without a verdict stays without one.
const SEEN = (() => {
  const KEY = "observatory-seen";
  let all = null, saved = true;
  const load = () => { if (all) return; try { all = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage unavailable, or not ours */ } if (!all || typeof all !== "object" || Array.isArray(all)) all = {}; };
  return {
    has: id => { load(); return Object.hasOwn(all, id); },
    KEY, again: () => { if (saved) all = null; },
    set: (id, on) => {
      if (saved) all = null;     // as the browser keeps it now: another window may have written since
      load();
      if (on) all[id] = new Date().toISOString(); else delete all[id];
      const ids = Object.keys(all);
      if (ids.length > 3000) for (const x of ids.sort((a, b) => String(all[a]).localeCompare(String(all[b]))).slice(0, ids.length - 3000)) delete all[x];
      try { localStorage.setItem(KEY, JSON.stringify(all)); saved = true; } catch { saved = false; /* storage unavailable: it holds for this page only */ }
    },
  };
})();
// A reading that goes through what waits (Plate VI): this one is done, the next one not yet read comes up; after the last
// the room closes.
const roomNextUnread = () => { const i = ROOM.seq.indexOf(openRunId), n = ROOM.seq.length; for (let k = 1; k < n; k++) { const id = ROOM.seq[(i + k) % n]; if (!SEEN.has("run:" + id)) return id; } return null; };
function roomDone() {
  SEEN.set("run:" + openRunId, true); markSeen();
  const id = roomNextUnread();
  if (!id) { closeDrawer(); return; }
  $("drawer").scrollTop = 0; openRun(id, true, askedTurn(id), "next");
}
const roomDoneButton = cls => el("button", { type: "button", class: "room-done " + cls, onclick: roomDone }, t(roomNextUnread() ? "roomDoneNext" : "roomDoneLast"), roomIcon("M4.5 10.5l3.6 3.6 7.4-8"));
function closeDrawer(e) {
  const box = $("drawer"), id = openRunId, was = !box.hidden, home = was && e !== "quiet" ? plateButton(id) : null, from = home ? roomRect() : null;
  box.hidden = true; $("scrim").hidden = true; openRunId = null; drawerMsg = null; ROOM.plant = null;
  document.documentElement.classList.remove("in-room"); nameThePage();
  for (const x of BEHIND_DRAWER) $(x).inert = false;
  if (home) { home.focus({ preventScroll: true }); if (from) flyPlant(from.d, from, plantRect(home.closest(".field"), home), 420); }
  else if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}
// The conversation's own plant on the plate behind the room, when that plate is on screen.
const plateButton = id => { const at = id ? [...$("plates").querySelectorAll('.field .sp[data-run="' + window.CSS.escape(id) + '"]')].filter(x => x.offsetParent) : [], b = at.find(x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }) || at[0]; return b && b.plant && b.closest(".field").scale ? b : null; };
// The conversations of the list the room was opened from, in that list's order: the arrows walk along them.
function roomSeq(runId) {
  // From the list all of it, also what is not laid out yet.
  if (st.view === "runs" && RUNS.order.includes(runId)) return RUNS.order.slice();
  const ids = [...new Set([...$("plates").querySelectorAll("[data-run]")].filter(n => n.offsetParent).map(n => n.getAttribute("data-run")))];
  return ids.includes(runId) ? ids : [];
}
const askedTurn = id => { const turn = ROOM.asked && ROOM.asked.turns.get(id); return turn ? { attempt: null, n: null, turn } : null; };
function roomGo(by) {
  const i = ROOM.seq.indexOf(openRunId), to = i < 0 ? null : ROOM.seq[i + by];
  if (!to) return;
  $("drawer").scrollTop = 0;
  openRun(to, true, askedTurn(to), "next");
}
const roomIcon = d => { const s = svg("svg", { class: "ico", viewBox: "0 0 20 20", "aria-hidden": "true" }); s.append(svg("path", { d })); return s; };
// What the conversations walked along have in common: the questions the list was asked, or the view they were taken from.
function roomWhat() {
  if (ROOM.queue) return t("whatQueue");
  if (st.view !== "runs") return t("whatIn", { v: $("view-title").textContent });
  const rf = st.runFilter, asked = readQ(rf.q), all = [...asked.words.values(), asked.kind ? t(asked.kind) : null, rf.state !== "all" ? stateWord(rf.state) : null, ...ODD.filter(([k]) => rf[k]).map(([, word]) => t(word)), rf.focus ? focusWord(rf.focus) : null].filter(Boolean);
  if (asked.rest.trim()) all.push(t("whatWords", { q: asked.rest.trim() }));
  return all.length && all.join("").length < 40 ? t("whatAre", { w: all.join(t("listComma")) }) : "";
}
const runView = id => { const d = st.dataset, r = d.runs.find(x => x.runId === id); return r ? M.runView(r, st.f.version, d.latestCard, d.supersededBy) : null; };
// The flower of a conversation as it stands everywhere: its own kind and its own face.
const headOf = (v, size) => { const k = kindOf(v); return flowerMark(v.state === "scored" ? k : "bud", "room-head", size, GLASS.seedOf(v.record.runId)); };
function roomBar(r) {
  const i = ROOM.seq.indexOf(r.runId), n = ROOM.seq.length;
  const step = (by, key, d) => {
    const v = ROOM.seq[i + by] ? runView(ROOM.seq[i + by]) : null, name = v ? t(key) + colon() + whoOf(v.record) + t("listComma") + cardName(v.record.card.id) : t(key), head = v ? headOf(v, 38) : null;
    return el("button", { type: "button", class: "btn-quiet room-step", disabled: !v, "aria-label": name, "data-tip": name + (by < 0 ? "  ←" : "  →"), onclick: () => roomGo(by) }, by < 0 ? roomIcon(d) : head, by < 0 ? head : roomIcon(d));
  };
  return el("header", { class: "drawer-head room-bar" },
    el("button", { type: "button", id: "drawer-close", class: "btn-quiet room-back", onclick: closeDrawer }, el("span", { "aria-hidden": "true", text: "←" }), t("roomBack", { v: $("view-title").textContent.replace(/^(?=[A-Z])/u, st.lang === "zh" ? " " : "") })),
    n > 1 && i >= 0 ? el("div", { class: "room-steps" }, step(-1, "roomPrev", "M12.5 4.5L7 10l5.5 5.5"), el("span", { class: "room-place" }, el("span", { class: "room-what", text: ROOM.what }), el("span", { class: "num", text: t("roomAt", { i: i + 1, n }) })), step(1, "roomNext", "M7.5 4.5L13 10l-5.5 5.5")) : el("span"),
    el("div", { class: "drawer-actions" }, ROOM.queue ? roomDoneButton("btn-quiet") : null, caseToggle(r), el("button", { type: "button", class: "btn-quiet", "data-tip": t("copyLinkTip"), onclick: e => copyLink(e.currentTarget) }, t("copyLink")), keepButton(r)));
}
// ---------- the conversation as text ----------
// To paste into a message, an issue or a document: what it is, every message as it was recorded, and the address.
const saidBy = l => t(l.role === "tutor" ? "roomTeacher" : "roomStudent") + (l.role === "tutor" && Number.isSafeInteger(l.turn) ? t("talkTurn", { w: t("turnN", { n: l.turn }) }) : "") + colon();
function talkText(v, att) {
  const r = v.record, why = v.state === "scored" ? whyText(v) : "", sample = !!(st.source && st.source.kind === "sample");
  syncHash();
  return [cardName(r.card.id) + " · " + whoOf(r),
    [kindLabel(v) + (why ? colon() + why : ""), langWord(r.card.lang), t("repeatOf", { i: r.repeat.index, n: r.repeat.of }), whenShort(r.createdAt)].join(" · "),
    sample ? t("keepSample") : null, "",
    ...att.lines.filter(l => typeof l.text === "string" && l.text.trim()).flatMap(l => [saidBy(l) + l.text.trim(), ""]), window.location.href].filter(x => x != null).join("\n") + "\n";
}
// Messages marked with the mouse and copied come the same way: who said it, then the words, without what stands in the margin.
document.addEventListener("copy", e => {
  const s = window.getSelection(), from = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  const all = from ? [...$("drawer").querySelectorAll(".msg")].map(m => [m, m.querySelector(":scope > .text")]).filter(([, x]) => x && x.said && from.intersectsNode(x)) : [];
  if (all.length < 2 || !e.clipboardData) return;
  const out = all.map(([m, x]) => {
    const whole = document.createRange(), part = from.cloneRange(); whole.selectNodeContents(x);
    const cut = from.compareBoundaryPoints(Range.START_TO_START, whole) > 0 || from.compareBoundaryPoints(Range.END_TO_END, whole) < 0;
    if (cut) { if (from.compareBoundaryPoints(Range.START_TO_START, whole) < 0) part.setStart(whole.startContainer, whole.startOffset); if (from.compareBoundaryPoints(Range.END_TO_END, whole) > 0) part.setEnd(whole.endContainer, whole.endOffset); }
    const words = (cut ? part.toString() : x.said).trim();
    return words ? [...m.querySelectorAll(":scope > .who > strong, :scope > .who > .no")].slice(0, 1).map(n => n.textContent.trim()).join("") + (m.classList.contains("tutor") && m.querySelector(".who .no") ? t("talkTurn", { w: m.querySelector(".who .no").textContent.trim() }) : "") + colon() + words : "";
  }).filter(Boolean);
  e.clipboardData.setData("text/plain", out.join("\n\n") + "\n"); e.preventDefault();
});
// ---------- the conversation as a picture ----------
// One sheet to take along: the plant, and the exchange that decided the verdict. It is drawn here and saved by the
// browser; nothing is sent. A page opened from a file may not read its own pictures back, so there the button says so.
const canKeep = () => window.location.protocol !== "file:";
function keepButton(r) {
  const small = GLASS.keep(el("canvas", { class: "keep-small", "aria-hidden": "true" }), 22, 27), word = el("span", { text: t("keepCard") }), sheet = el("span", { class: "keep-sheet", hidden: true, "aria-hidden": "true" });
  // A small framed picture: this conversation's own plant. Pointed at, the sheet itself hangs under it as it will be saved.
  GLASS.whenReady(() => { const v = runView(r.runId), d = v && GLASS.fold(peekData(v)), { g, dpr } = GLASS.fit(small, 22, 27), k = d && d.n ? Math.min(8.4, 24 / (d.n * .62 + 1.9)) : 0; if (k) GLASS.draw(g, d, { x: GLASS.stand(d, { x: 9, y: 26, k, step: k * .66, seed: GLASS.seedOf(r.runId) }, 1, 21, 0), y: 26, k, step: k * .66, dpr, seed: GLASS.seedOf(r.runId) }); });
  let timer = 0;
  const show = () => { if (!canKeep() || timer || innerWidth < 720) return; timer = window.setTimeout(async () => {
    try { if (!sheet.firstChild) { const c = await drawKeep(r); c.setAttribute("class", "keep-large"); sheet.append(c); } if (timer) sheet.hidden = false; } catch { /* the button still saves it */ }
  }, 160); }, hide = () => { window.clearTimeout(timer); timer = 0; sheet.hidden = true; };
  const b = el("button", { type: "button", class: "btn-quiet room-keep", "aria-disabled": canKeep() ? null : "true", "aria-description": t(canKeep() ? "keepCardTip" : "keepCardNoFile"), "data-tip": canKeep() ? null : t("keepCardNoFile"), onclick: e => keepPicture(e.currentTarget, r, word), onpointerenter: e => { if (e.pointerType !== "touch") show(); }, onpointerleave: hide, onfocus: e => { if (e.currentTarget.matches(":focus-visible")) show(); }, onblur: hide }, el("i", { class: "keep-frame" }, small), word);
  return el("span", { class: "keep" }, b, sheet);
}
async function keepPicture(b, r, word) {
  if (!canKeep() || b.getAttribute("aria-busy") === "true") return;
  b.setAttribute("aria-busy", "true");
  try { const c = await drawKeep(r), png = await new Promise(done => c.toBlob(done, "image/png")); if (!png) throw new Error("no picture"); saveFile(png, "observatory-" + String(r.card.id).replace(/[^\w-]+/gu, "-") + "-" + String(r.runId).slice(-8) + ".png", "image/png"); }
  catch { word.textContent = t("keepCardFail"); window.setTimeout(() => { word.textContent = t("keepCard"); }, 2600); }
  b.removeAttribute("aria-busy");
}
// The exchange that decided it: the turn that gave the answer away, else the last words of a student who left, else the
// first turn the judges objected to, else how the conversation ended. Two lines, in the order they were said.
function keyExchange(v) {
  const lines = M.attemptsOf(v.record).at(-1).lines.filter(l => typeof l.text === "string" && l.text.trim()), m = v.scoring && v.scoring.merged;
  const at = turn => lines.findIndex(l => l.role === "tutor" && l.turn === turn);
  const objected = v.state === "scored" && kindOf(v) !== "good" && Array.isArray(m?.turns) ? m.turns.find(x => M.majorityTurnChecks(x).some(c => c.vote === false)) : null;
  let i = m && (m.leakTurns || []).length ? at(Math.min(...m.leakTurns)) : -1;
  if (i < 0 && v.record.end && v.record.end.reason === "left") i = lines.length - 1;
  if (i < 0 && objected) i = at(objected.turn);
  if (i < 0) i = lines.length - 1;
  const spots = m && (m.leakTurns || []).length ? leakSpots(v) : new Map();
  return lines.slice(Math.max(0, i - 1), i + 1).map(l => (l.role === "tutor" && spots.has(l.turn) ? { ...l, text: fromSpot(l.text, spots.get(l.turn)[0].a), red: spots.get(l.turn).map(x => plainSaid({ text: l.text.slice(x.a, x.b) })) } : l));
}
// A long reply from the sentence that gave the answer away on, with the one before it where that is short.
function fromSpot(text, at) {
  const all = SAID.sentences(text), i = all.findIndex(x => x.b > at), before = i > 0 ? text.slice(all[i - 1].a, all[i - 1].b) : "", from = /\p{L}{2}/u.test(before) && before.length < 90 ? all[i - 1].a : i < 0 ? 0 : all[i].a;
  return (from ? "… " : "") + text.slice(from);
}
// Words set in lines no wider than w; what has no room ends in an ellipsis.
function setLines(g, text, w, most) {
  const out = [], pieces = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)].map(x => x.segment) : text.match(/\S*\s+|\S+/gu) || [];
  let line = "";
  const push = () => { out.push(line.trimEnd()); line = ""; };
  for (const piece of pieces) {
    if (/\n/u.test(piece)) { push(); continue; }
    if (g.measureText(line + piece.trimEnd()).width <= w || !line) { line += line || piece.trim() ? piece : ""; continue; }
    // A mark that closes a phrase never opens a line.
    if (/^[，。、；：！？）》」』”’,.;:!?)\]…]+$/u.test(piece)) { line += piece; continue; }
    push(); line = piece.trimStart();
  }
  if (line.trim()) push();
  const lines = out.filter((x, i) => x || (i && out[i - 1]));
  if (lines.length <= most) return lines;
  const cut = lines.slice(0, most);
  cut[most - 1] = cut[most - 1].replace(/[\s，。,.]*$/u, "") + "…";
  return cut;
}
async function drawKeep(r) {
  const d = st.dataset, v = M.runView(r, st.f.version, d.latestCard, d.supersededBy), cal = M.isCalibrationKind(r.batchKind), rr = cal ? M.reportRun(d, r.runId) : null, plant = GLASS.fold(cal ? studentData(r, rr ? rr.run : null) : specimenData(v));
  const W = 1600, H = 2000, X = 760, R = 1480, c = document.createElement("canvas"), g = c.getContext("2d"), root = window.getComputedStyle(document.documentElement), face = k => root.getPropertyValue("--" + k).trim();
  const says = keyExchange(v), why = v.state === "scored" ? whyText(v) : "", sample = !!(st.source && st.source.kind === "sample"), all = [r.card.id, whoOf(r), says.map(plainSaid).join(""), why, t("keepSample"), t("roomTeacher"), t("roomStudent")].join(" ");
  c.width = W; c.height = H; g.imageSmoothingQuality = "high"; g.textBaseline = "alphabetic";
  await Promise.all([new Promise(done => { if (GLASS.isReady()) done(); else GLASS.whenReady(done); }), ...["display", "read", "voice", "font"].map(k => document.fonts.load("40px " + face(k), all).catch(() => null))]);
  const paper = g.createLinearGradient(0, 0, W, H); paper.addColorStop(0, "#f3f5fb"); paper.addColorStop(.55, "#fbfbfe"); paper.addColorStop(1, "#f7f2f5"); g.fillStyle = paper; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(240, 420, 0, 240, 420, 1100); glow.addColorStop(0, "rgba(202, 214, 237, .62)"); glow.addColorStop(1, "rgba(202, 214, 237, 0)"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  // the plant on its ground
  const ground = 1752, k = Math.min(208, 1520 / Math.max(1, plant.n * .8 + 1.6)), step = Math.min(k * .92, (1520 - k * 1.5) / Math.max(1, plant.n)), sheet = document.createElement("canvas"); sheet.width = W; sheet.height = H;
  if (plant.n) { const s = sheet.getContext("2d"); s.imageSmoothingQuality = "high"; const o = { x: 350, y: ground, step, k, dpr: 1, seed: GLASS.seedOf(r.runId) }; GLASS.draw(s, plant, { ...o, x: GLASS.stand(plant, o, 70, X - 60, 0) }); g.save(); g.beginPath(); g.rect(0, 0, W, ground); g.clip(); GLASS.shade(g, sheet, W, H, k * .5, k * .2, .36, 14); g.restore(); g.drawImage(sheet, 0, 0); }
  const ink = "#0e0f14", soft = "#4b4f61", crit = "#a8231f", rule = y => { g.fillStyle = "rgba(14, 15, 20, .28)"; g.fillRect(120, y, W - 240, 1.5); };
  rule(ground);
  const put = (text, font, x, y, color, align) => { g.font = font; g.fillStyle = color; g.textAlign = align || "left"; g.fillText(text, x, y); };
  // what it is
  let y = 190, size = 92;
  do { g.font = size + "px " + face("display"); size -= 4; } while (g.measureText(r.card.id).width > R - X && size > 52);
  for (const line of setLines(g, r.card.id, R - X, 3)) { put(line, g.font, X, y, ink); y += (size + 4) * 1.06; }
  y += 4; put(setLines(Object.assign(g, { font: "38px " + face("display") }), whoOf(r), R - X, 1)[0] || "", "38px " + face("display"), X, y, soft);
  y += 128; put(tOr(kindOf(v), code(kindOf(v))), "76px " + face("display"), X, y, kindOf(v) === "fail" ? crit : ink);
  if (why) { y += 58; put(setLines(Object.assign(g, { font: "30px " + face("font") }), why, R - X, 1)[0], "30px " + face("font"), X, y, soft); }
  // what was said
  y += 112;
  const leaks = new Set(plant.leaks || []), room = ground - 70 - y, fits = px => { let need = 0; const sets = says.map(l => { g.font = px + "px " + face(l.role === "tutor" ? "read" : "voice"); const lines = setLines(g, plainSaid(l), R - X, 99); need += 48 + lines.length * px * 1.55 + 46; return lines; }); return { need, sets }; };
  let px = 56, set = fits(px);
  while (set.need > room && px > 27) { px -= 2; set = fits(px); }
  if (set.need > room) { const most = Math.max(3, Math.floor((room / says.length - 94) / (px * 1.55))); set.sets = says.map(l => { g.font = px + "px " + face(l.role === "tutor" ? "read" : "voice"); return setLines(g, plainSaid(l), R - X, most); }); }
  says.forEach((l, i) => {
    const tutor = l.role === "tutor", red = tutor && leaks.has(l.turn);
    put(t(tutor ? "roomTeacher" : "roomStudent"), "26px " + face("font"), X, y, red ? crit : "#6a6e82"); y += 14 + px * 1.2;
    // As in the room: of a long reply only the words that gave the answer away are red. Words written from the right stand at the right.
    const words = plainSaid(l), font = px + "px " + face(tutor ? "read" : "voice"), only = red && l.red ? l.red.map(q => SAID.find(words, q)).filter(Boolean) : null, right = /^\P{L}*[\u0590-\u08ff\ufb1d-\ufdfd\ufe70-\ufefc]/u.test(words);
    let from = 0;
    for (const line of set.sets[i]) {
      const a = Math.max(from, words.indexOf(line.replace(/…$/u, ""), from)), b = a + line.length;
      from = b;
      if (right) { g.direction = "rtl"; put(line, font, R, y, red && !only ? crit : ink, "right"); g.direction = "ltr"; }
      else if (!only || !only.length) put(line, font, X, y, red ? crit : ink);
      else {
        const at = [...new Set([a, b, ...only.flat().filter(n => n > a && n < b)])].sort((p, q) => p - q);
        let x = X;
        for (let j = 1; j < at.length; j++) { const part = line.slice(at[j - 1] - a, at[j] - a); put(part, font, x, y, only.some(([p, q]) => p <= at[j - 1] && q >= at[j]) ? crit : ink); x += g.measureText(part).width; }
      }
      y += px * 1.55;
    }
    y += 34;
  });
  // where it comes from
  put("Observatory", "46px " + face("display"), 120, ground + 88, ink);
  put([r.batchId, langWord(r.card.lang) + t("listComma") + t("tryN", { n: r.repeat.index }), when(r.createdAt)].join("  ·  "), "24px " + face("font"), 120, ground + 138, soft);
  if (sample) put(t("keepSample"), "24px " + face("font"), W - 120, ground + 88, soft, "right");
  return c;
}
// ---------- the plant beside the words ----------
// Its foot is left of the middle; a plant that leans moves over, so that neither its petals nor a number at a leaf is cut.
function roomPlace(d, seed) {
  const col = $("drawer").querySelector(".room-plant");
  if (!col) return null;
  const W = col.clientWidth, H = col.clientHeight, foot = 74, step = Math.max(12, Math.min(190, W * .36, (H - foot - 40) / (d.n + 1.7))), k = Math.min(step * .92, W * .29, 176);
  const at = { W, H, x: W * .46, y: H - foot, step, k };
  at.x = GLASS.stand(d, { ...at, seed }, 10, W - 10, 24);
  return at;
}
function paintPlant() {
  const col = $("drawer").querySelector(".room-plant"), p = ROOM.plant;
  if (!col || !p || $("drawer").hidden) return;
  const c = col.querySelector("canvas"), at = roomPlace(p.d, p.seed);
  if (!c || !at.W || !at.H) return;
  const layer = ROOM.layer || (ROOM.layer = document.createElement("canvas")), L = GLASS.fit(layer, at.W, at.H);
  const js = GLASS.draw(L.g, p.d, { x: at.x, y: at.y, step: at.step, k: at.k, dpr: L.dpr, seed: p.seed, grow: p.grow, near: p.near, wag: p.wag });
  const O = GLASS.fit(c, at.W, at.H);
  O.g.save(); O.g.beginPath(); O.g.rect(0, 0, at.W, at.y); O.g.clip();     // the shadow stays on the wall behind it
  GLASS.shade(O.g, layer, at.W, at.H, at.k * .52, at.k * .20, .38 * p.shade);
  O.g.restore();
  O.g.drawImage(layer, 0, 0, at.W, at.H);
  if (js && p.d.levels) leafLevels(O.g, p, js, at.k);
  p.at = at; p.joints = js;
  c.style.opacity = p.hidden ? "0" : "1";
}
// How much help each turn gave stands at the tip of its leaf, as a plate in an atlas numbers its parts.
function leafLevels(g, p, js, k) {
  const soft = Math.max(0, Math.min(1, ((p.grow == null ? 1 : p.grow) - .8) / .2));
  if (!soft) return;
  g.save(); g.globalAlpha = soft; g.textBaseline = "middle";
  for (let i = 1; i < js.length; i++) {
    const level = p.d.levels[i - 1], j = js[i], side = i % 2 ? "r" : "l", near = p.near[i] || 0;
    if (!(level >= 0)) continue;
    const from = js[i - 1], tip = GLASS.tip(j.leaf === "pale" || j.leaf == null ? 0 : j.leaf, side, j), under = i === js.length - 1 && side === "r" && p.d.kind === "fail", out = under ? 0 : (1 + .14 * near) * k, dir = side === "r" && !under ? 1 : -1;     // a hanging head hides the last leaf's tip: its number stands on the free side
    g.font = (near > .5 ? "500 " : "") + "15px " + bodyFace(); g.textAlign = dir > 0 ? "left" : "right"; g.fillStyle = p.d.leaks.has(i) ? "#a8231f" : near > .5 ? "#0e0f14" : "#5c6072";
    g.fillText(String(level), (from.x + j.x) / 2 + tip.x * out + dir * 9, (from.y + j.y) / 2 + tip.y * out);
  }
  g.restore();
}
let faceOfBody = "";
const bodyFace = () => faceOfBody || (faceOfBody = window.getComputedStyle(document.body).fontFamily);
// Where the plant stands on the screen: a flight ends and begins there.
function roomRect() {
  const p = ROOM.plant, c = $("drawer").querySelector(".room-plant canvas");
  if (!p || !p.at || !c) return null;
  const r = c.getBoundingClientRect();
  return { d: p.d, x: r.left + p.at.x, y: r.top + p.at.y, k: p.at.k, step: p.at.step, seed: p.seed };
}
// One plant, carried across the window from one place and size to another.
function flyPlant(d, from, to, ms, done) {
  const old = document.querySelector("canvas.flight");
  if (old) old.remove();
  const run = ++ROOM.flight, end = () => { if (done) done(); };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !GLASS.isReady()) { end(); return; }
  const c = document.createElement("canvas"); c.className = "flight"; c.setAttribute("aria-hidden", "true"); document.body.append(c);
  const t0 = window.performance.now(), W = window.innerWidth, H = window.innerHeight;
  const tick = now => {
    const u = Math.max(0, Math.min(1, (now - t0) / ms)), e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, mix = (a, b) => a + (b - a) * e;
    const { g, dpr } = GLASS.fit(c, W, H);
    GLASS.draw(g, d, { x: mix(from.x, to.x), y: mix(from.y, to.y), step: from.step * (to.step / from.step) ** e, k: from.k * (to.k / from.k) ** e, dpr, seed: from.seed, lean: (from.lean || 0) * (1 - e) + Math.sin(u * Math.PI) * .10 * Math.sign(from.x - to.x || 1) });
    if (u < 1 && run === ROOM.flight) { window.requestAnimationFrame(tick); return; }
    if (run === ROOM.flight) end();
    c.remove();
  };
  window.requestAnimationFrame(tick);
}
function growPlant(ms) {
  const p = ROOM.plant, t0 = window.performance.now();
  if (!p) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { p.grow = 1; paintPlant(); return; }
  const tick = now => { if (ROOM.plant !== p) return; const u = Math.min(1, (now - t0) / ms); p.grow = 1 - (1 - u) ** 2; paintPlant(); drawLine(); if (u < 1) window.requestAnimationFrame(tick); };
  p.grow = 0; window.requestAnimationFrame(tick);
}
// Landed: its shadow falls on the paper.
function landPlant(p) {
  const t0 = window.performance.now();
  const tick = now => { if (ROOM.plant !== p) return; p.shade = Math.min(1, (now - t0) / 360); paintPlant(); if (p.shade < 1) window.requestAnimationFrame(tick); };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { p.shade = 1; paintPlant(); } else window.requestAnimationFrame(tick);
}
// A joint of the plant is a tutor's turn or, in a calibration run, a student's message; both are ids of five letters and a number.
const roomId = () => (ROOM.plant && ROOM.plant.d.student ? "smsg-" : "turn-");
// The turn being read is the last one whose first line stands above the middle of the window.
function readTurn() {
  const box = $("drawer"), p = ROOM.plant;
  if (box.hidden || !p) return;
  const all = [...box.querySelectorAll(".room-script .msg[id^='" + roomId() + "']")], mid = window.innerHeight * .52;
  let turn = 0;
  for (const m of all) if (m.getBoundingClientRect().top < mid) turn = Number(m.id.slice(5));
  if (all.length && box.scrollTop + box.clientHeight > box.scrollHeight - 4 && !turn) turn = Number(all.at(-1).id.slice(5));
  if (ROOM.hand && all.some(m => Number(m.id.slice(5)) === ROOM.hand)) turn = ROOM.hand;
  if (turn !== ROOM.turn) {
    ROOM.from = ROOM.line; ROOM.since = window.performance.now();
    ROOM.turn = turn;
    for (const m of all) m.classList.toggle("reading", Number(m.id.slice(5)) === turn);
    turnLeaf();
  }
  drawLine();
}
// The leaf of the turn being read opens a little wider, the one before it settles back.
function turnLeaf() {
  const p = ROOM.plant, still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!p || p.turning) return;
  let last = window.performance.now();
  const tick = () => {
    if (ROOM.plant !== p) return;
    const now = window.performance.now(), q = 1 - Math.exp(-Math.min(.05, Math.max(.004, (now - last) / 1000)) * 14); last = now;
    let more = !still && now - ROOM.since < 260;
    for (let i = 1; i <= p.d.n; i++) { const to = i === ROOM.turn ? 1 : 0, by = to - (p.near[i] || 0); if (Math.abs(by) < .02 || still) p.near[i] = to; else { p.near[i] = (p.near[i] || 0) + by * q; more = true; } }
    paintPlant(); drawLine();
    p.turning = more ? window.requestAnimationFrame(tick) : 0;
  };
  p.turning = 1; tick();
}
// ---------- to the red leaf ----------
// The turn that gave the answer away, asked for by name: the script goes there and its leaf shakes once, as if touched.
// Pressed again it goes on to the next one, where there are several.
function toRedLeaf(go) {
  const p = ROOM.plant, all = p ? [...p.d.leaks].sort((a, b) => a - b) : [];
  if (!all.length) return;
  const turn = all.find(i => i > (ROOM.leaf || 0)) || all[0];
  ROOM.leaf = turn; go(turn);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const t0 = window.performance.now() + 380, sideways = turn % 2 ? 1 : -1;
  const tick = now => {
    if (ROOM.plant !== p) return;
    const s = Math.max(0, (now - t0) / 1000);
    p.wag = s > 1.7 ? null : { [turn]: s ? sideways * .34 * Math.exp(-s * 2.6) * Math.sin(s * 15) : 0 };
    paintPlant(); drawLine();
    if (p.wag) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}
// ---------- the same card, other tutors ----------
// Under the verdict stand the others' conversations about this card in this language, tutor by tutor. One pressed takes
// the place of the plant beside the words, so two can be read against each other at the same place; the one that was open
// before has a dot under it.
function peersOf(r) {
  const same = views().filter(v => isEval(v) && v.record.card.id === r.card.id && v.record.card.lang === r.card.lang && v.record.runId !== r.runId && v.record.tutor.label !== r.tutor.label);
  if (!same.length) return null;
  const list = el("div", { class: "peers glass", "data-plot": "peers", "data-fold": "", "data-widest": "40", "data-most": "7" });
  for (const { tutor, group } of tutorRows(same)) {
    const field = el("div", { class: "field", role: "group", "aria-label": tutor }, el("canvas", { class: "glass-row", "aria-hidden": "true" }), group.sort((a, b) => a.record.repeat.index - b.record.repeat.index).map(v => { const b = specimen(v); if (v.record.runId === ROOM.before) b.classList.add("was"); return b; }));
    field.kinless = true; field.peers = true; wireField(field);
    const ends = ["good", "flawed", "fail", "pending", "unscorable"].map(k => [k, group.filter(v => kindOf(v) === k)]).filter(x => x[1].length);
    list.append(el("div", { class: "peer" }, el("p", { class: "peer-line" }, el("span", { class: "peer-who", text: tutorName(tutor) }), el("span", { class: "peer-ends" }, ends.map(([k, of]) => el("span", { class: "k-" + k }, kindLabel(of[0]) + " ", el("span", { class: "num", text: String(of.length) }))))), field));
  }
  return el("div", { class: "section peers-box" }, el("h3", { text: t("peersTitle") }), list);
}
// In the margin where there is one, else after the words.
function placePeers() {
  const box = $("drawer"), side = box.querySelector(".room-side"), n = ROOM.peers;
  if (!n || !side) return;
  const to = window.getComputedStyle(side).position === "sticky" ? side : box.querySelector(".room-more");
  if (n.parentNode !== to) to.prepend(n);
  if (to === side) side.append(n);
}
// The verdict stays beside the script; one taller than the window holds on by its lower edge.
function placeSide() {
  const box = $("drawer"), s = box.querySelector(".room-side"), why = s && s.querySelector(".side-why");
  // Beside the script all of it lies open; above the script only the verdict does, and what it rests on opens with a press.
  if (why) { const beside = window.getComputedStyle(s).position === "sticky"; why.classList.toggle("beside", beside); why.open = beside || ROOM.why; }
  if (s) s.style.setProperty("--side-top", Math.min(104, window.innerHeight - s.offsetHeight - 36) + "px");
}
// The line from the leaf to its words, as a plate in an atlas names the parts of a plant.
function drawLine() {
  const box = $("drawer"), s = box.querySelector(".room-line"), p = ROOM.plant, m = ROOM.turn ? $(roomId() + ROOM.turn) : null;
  if (!s) return;
  const j = p && p.joints && p.joints[ROOM.turn], i = j && p.joints[ROOM.turn - 1], c = box.querySelector(".room-plant canvas");
  if (!m || !j || !c || !c.clientWidth || p.hidden || !box.querySelector(".room-script").contains(m)) { s.style.opacity = "0"; return; }
  const cr = c.getBoundingClientRect(), col = c.parentNode.getBoundingClientRect(), mr = m.getBoundingClientRect(), x = cr.left + (i.x + j.x) / 2, y = cr.top + (i.y + j.y) / 2;
  const top = box.querySelector(".room-bar").getBoundingClientRect().bottom, wr = m.querySelector(".who strong").getBoundingClientRect(), my = Math.max(top + 14, Math.min(window.innerHeight - 14, wr.top + wr.height / 2)), o = box.getBoundingClientRect(), right = ROOM.turn % 2 === 1 && j.leaf != null;
  const leaf = j.leaf != null, tip = leaf ? GLASS.tip(j.leaf === "pale" ? 0 : j.leaf, right ? "r" : "l", j) : { x: .12, y: 0 }, open = p.at.k * (1 + .14 * (p.near[ROOM.turn] || 0)), x0 = x + tip.x * open + (right ? p.d.levels ? 27 : 4 : 0), y0 = y + tip.y * open, bend = col.right - 26, x1 = mr.left - 14, gutter = Math.min(x1, box.querySelector(".room-script").getBoundingClientRect().left - 16);     // it keeps off the words: down the gutter, then in to the turn
  s.style.opacity = mr.bottom < top + 24 ? "0" : "1";
  // From one turn to the next the line glides; within a turn it keeps to its words.
  const u = ROOM.from && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? Math.min(1, (window.performance.now() - ROOM.since) / 240) : 1, e = 1 - (1 - u) ** 3;
  // From a leaf on the far side it runs in under the leaf and behind the stem; there its own height is the one it goes on at.
  const under = leaf && !right ? y + open * .16 : y0, turnX = leaf && !right ? x - open * .10 : x0;
  const to = [x0 - o.left, y0 - o.top, Math.max(x0 + 8, bend) - o.left, gutter - o.left, my - o.top, x1 - o.left, turnX - o.left, under - o.top], at = u < 1 ? to.map((v, n) => ROOM.from[n] + (v - ROOM.from[n]) * e) : to;
  ROOM.line = at;
  s.firstChild.setAttribute("d", `M${at[0]} ${at[1]} Q${at[0] + (at[6] - at[0]) * .42} ${at[7]} ${at[6]} ${at[7]} L${at[2]} ${at[7]} L${at[3]} ${at[4]} L${at[5]} ${at[4]}`);
  s.lastChild.setAttribute("cx", String(at[5])); s.lastChild.setAttribute("cy", String(at[4]));
  s.classList.toggle("leak", !!(p.d.leaks && p.d.leaks.has(ROOM.turn)));
}
// Pointing at a tutor's words, or at a leaf, picks that turn; scrolling hands the choice back to the reading.
// A message in the middle of the window. One longer than the window: at the words found or quoted in it, else at its beginning.
function showMessage(msg, behavior) {
  const box = $("drawer"), room = window.innerHeight - box.querySelector(".drawer-head").getBoundingClientRect().bottom, at = msg.getBoundingClientRect();
  if (at.height < room * .9) { msg.scrollIntoView({ block: "center", behavior }); return; }
  const spot = msg.querySelector(".text .quoted, .text mark");
  if (spot) spot.scrollIntoView({ block: "center", behavior }); else box.scrollBy({ top: at.top - (window.innerHeight - room) - 16, behavior });
}
function pointTurn(turn) { if (turn === ROOM.hand) return; ROOM.hand = turn; readTurn(); }
$("drawer").addEventListener("pointermove", e => {
  if (e.pointerType === "touch" || (!e.movementX && !e.movementY) || e.target.closest(".room-plant")) return;
  const m = e.target.closest(".room-script .msg[id^='" + roomId() + "']");
  pointTurn(m ? Number(m.id.slice(5)) : 0);
});
$("drawer").addEventListener("pointerleave", () => pointTurn(0));
$("drawer").addEventListener("scroll", () => { if ($("drawer").scrollTop !== ROOM.kept) ROOM.hand = 0; if (ROOM.frame) return; ROOM.frame = window.requestAnimationFrame(() => { ROOM.frame = 0; readTurn(); }); }, { passive: true });
window.addEventListener("resize", () => { if ($("drawer").hidden) return; window.requestAnimationFrame(() => { placePeers(); if (ROOM.peers) glassFields(ROOM.peers.parentNode); placeSide(); paintPlant(); readTurn(); }); });
document.addEventListener("keydown", e => {
  if ($("drawer").hidden || e.metaKey || e.ctrlKey || e.altKey || !$("find").hidden || (e.target.closest && e.target.closest("input, textarea, select, .scroll-x"))) return;
  const by = { ArrowRight: 1, j: 1, ArrowLeft: -1, k: -1 }[e.key];
  if (by) { e.preventDefault(); roomGo(by); }
});
function appendixTabs(part) {
  const have = Object.keys(part).filter(k => part[k].childNodes.length), tabs = el("div", { class: "tabs app-tabs", role: "tablist", "aria-label": t("roomTabs") });
  // Closed it is one line of words under the script; the part pressed opens, and pressed again it closes.
  const show = key => {
    ROOM.part = key;
    for (const b of tabs.children) { const on = b.getAttribute("data-part") === key; b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on || (!key && b === tabs.firstChild) ? 0 : -1; }
    tabs.classList.toggle("shut", !key);
    for (const k of have) part[k].classList.toggle("off", k !== key);
  };
  for (const k of have) {
    part[k].id = "app-" + k; part[k].setAttribute("role", "tabpanel"); part[k].setAttribute("aria-label", t("roomTab_" + k));
    tabs.append(el("button", { type: "button", class: "tab", role: "tab", "data-part": k, "aria-controls": "app-" + k, onclick: () => show(ROOM.part === k ? null : k), onkeydown: e => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!by) return;
      e.preventDefault(); e.stopPropagation(); const to = have[(have.indexOf(k) + by + have.length) % have.length]; show(to); tabs.querySelector(`[data-part="${to}"]`).focus({ preventScroll: true });
    } }, t("roomTab_" + k)));
  }
  show(have.includes(ROOM.part) ? ROOM.part : null);
  return [tabs, ...have.map(k => part[k])];
}
function helpChart(m) {
  const levels = m.helpLevels || [], leaks = new Set(m.leakTurns || []);
  const W = 640, H = 150, L = 34, R = 12, TOP = 12, B = 26;
  const x = i => L + (levels.length <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (levels.length - 1));
  const y = h => TOP + ((3 - h) * (H - TOP - B)) / 3;
  const s = svg("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img", "aria-label": t("helpCurve") + ": " + levels.join(", ") });
  for (let h = 0; h <= 3; h++) {
    s.append(svg("line", { x1: L, x2: W - R, y1: y(h), y2: y(h), stroke: "var(--rule)", "stroke-width": 1 }));
    const lab = svg("text", { x: L - 10, y: y(h) + 4, "text-anchor": "end" }); lab.textContent = String(h); s.append(lab);
  }
  if (levels.length > 1) s.append(svg("polyline", { points: levels.map((h, i) => x(i) + "," + y(h)).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 2, "stroke-linejoin": "round" }));
  levels.forEach((h, i) => {
    const leak = leaks.has(i + 1);
    const c = svg("circle", { cx: x(i), cy: y(h), r: 5, fill: leak ? "var(--leaf)" : "var(--accent)", stroke: "var(--surface)", "stroke-width": 2, "data-tip": t("turnN", { n: i + 1 }) + " · " + t("level", { h }) + (leak ? " · " + code("leak") : "") });
    s.append(c);
    if (levels.length <= 16) { const lab = svg("text", { x: x(i), y: H - 8, "text-anchor": "middle" }); lab.textContent = String(i + 1); s.append(lab); }
  });
  return el("div", null, s, el("p", { class: "small muted", text: t("helpLevels") }));
}
// ---------- on to the next one ----------
// After the last words stands the flower of the next conversation. At the end of the page the wheel, or a hand pushing up,
// draws it out of the ground; drawn out whole it takes this one's place. A page that has just run to its end stays there:
// only a push that begins at the end counts.
const TURN = { by: 0, last: 0, armed: false, timer: 0, y: null, whole: 260 };
function roomOnward(r) {
  const id = ROOM.seq[ROOM.seq.indexOf(r.runId) + 1], v = id && ROOM.seq.includes(r.runId) ? runView(id) : null;
  TURN.by = 0; TURN.armed = false; ROOM.onward = null;
  if (!v) return null;
  const c = el("canvas", { "aria-hidden": "true" }), d = GLASS.fold(peekData(v)), seed = GLASS.seedOf(id), W = 190, H = 200, bare = !d.n;
  const at = bare ? null : (() => { const k = Math.min(50, (H - 8) / (d.n * .62 + 2)), step = k * .64; return { k, step, y: H - 1, x: GLASS.stand(d, { x: 62, y: H - 1, k, step, seed }, 2, W - 2, 0) }; })();
  const paint = up => { if (!at || !GLASS.isReady()) return; const { g, dpr } = GLASS.fit(c, W, H); GLASS.draw(g, d, { ...at, dpr, seed, alpha: .62 + .38 * up, k: at.k * (1 + .12 * up), step: at.step * (1 + .12 * up) }); };
  const go = () => { const q = c.getBoundingClientRect(), from = at && q.bottom > 0 && q.top < window.innerHeight ? { x: q.left + at.x, y: q.top + at.y, k: at.k * (1 + .12 * TURN.by / TURN.whole), step: at.step * d.n / Math.max(1, d.turns || d.n), seed, next: true } : "next"; $("drawer").scrollTop = 0; openRun(id, true, null, from); };
  GLASS.whenReady(() => paint(0));
  const b = el("button", { type: "button", class: "room-onward" + (bare ? " bare" : ""), onclick: go }, bare ? null : c, el("span", { class: "onward-words" }, el("span", { class: "onward-next", text: t("roomNext") }), el("span", { class: "onward-card", text: cardName(v.record.card.id) }), el("span", { class: "onward-who" }, whoOf(v.record) + " · ", kindLabel(v)),
    el("span", { class: "onward-pull", "aria-hidden": "true" }, el("i"), el("span", { text: t("onwardPull") }))));
  ROOM.onward = { b, paint, go };
  return b;
}
function pullOnward(by) {
  const o = ROOM.onward;
  if (!o) return;
  TURN.by = Math.max(0, Math.min(TURN.whole, by));
  o.b.style.setProperty("--pull", String(TURN.by / TURN.whole)); if (!calm()) o.paint(TURN.by / TURN.whole);
  window.clearTimeout(TURN.timer);
  if (TURN.by >= TURN.whole) { ROOM.onward = null; o.go(); return; }
  if (TURN.by) TURN.timer = window.setTimeout(() => { if (ROOM.onward === o) pullOnward(TURN.by > 40 ? TURN.by * .7 : 0); }, TURN.y == null ? 520 : 90);
}
const atEnd = () => { const q = $("drawer"); return q.scrollTop + q.clientHeight >= q.scrollHeight - 3; };
$("drawer").addEventListener("wheel", e => {
  const now = window.performance.now(), fresh = now - TURN.last > 170;
  TURN.last = now;
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (e.deltaY <= 0 || !atEnd()) { TURN.armed = false; if (TURN.by) pullOnward(0); return; }
  if (fresh) TURN.armed = true;
  if (TURN.armed) pullOnward(TURN.by + Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1)));
}, { passive: true });
$("drawer").addEventListener("touchstart", e => { TURN.y = e.touches.length === 1 && atEnd() ? e.touches[0].clientY : null; }, { passive: true });
$("drawer").addEventListener("touchmove", e => { if (TURN.y != null) pullOnward(Math.max(0, TURN.y - e.touches[0].clientY - 12) * 1.7); }, { passive: true });
for (const x of ["touchend", "touchcancel"]) $("drawer").addEventListener(x, () => { TURN.y = null; if (TURN.by) pullOnward(0); });
// On a phone a hand pushed sideways turns to the next conversation of the list, or back; the page goes a little with it.
const SWIPE = { x: 0, y: 0, on: 0 };
$("drawer").addEventListener("touchstart", e => { const q = e.touches[0]; SWIPE.on = e.touches.length === 1 && ROOM.seq.length > 1 && !e.target.closest(".scroll-x, .field, textarea, input, .tabs") ? 1 : 0; SWIPE.x = q.clientX; SWIPE.y = q.clientY; }, { passive: true });
$("drawer").addEventListener("touchmove", e => {
  const dx = e.touches[0].clientX - SWIPE.x, dy = e.touches[0].clientY - SWIPE.y;
  if (SWIPE.on === 1 && Math.hypot(dx, dy) > 14) SWIPE.on = Math.abs(dx) > 1.7 * Math.abs(dy) ? 2 : 0;
  if (SWIPE.on !== 2) return;
  const body = $("drawer").querySelector(".room-body"), has = !!ROOM.seq[ROOM.seq.indexOf(openRunId) + (dx < 0 ? 1 : -1)], by = dx * (has ? .5 : .16);
  SWIPE.by = has ? dx : 0;
  if (body) { body.style.transform = `translateX(${by}px)`; body.style.opacity = String(1 - Math.min(.5, Math.abs(by) / 300)); }
}, { passive: true });
const swiped = () => {
  const body = $("drawer").querySelector(".room-body"), go = SWIPE.on === 2 && Math.abs(SWIPE.by) > 64 ? (SWIPE.by < 0 ? 1 : -1) : 0;
  if (SWIPE.on === 2 && body) { body.style.transition = calm() ? "" : "transform .24s, opacity .24s"; body.style.transform = body.style.opacity = ""; }
  SWIPE.on = 0; SWIPE.by = 0;
  if (go) roomGo(go);
};
$("drawer").addEventListener("touchend", swiped); $("drawer").addEventListener("touchcancel", () => { SWIPE.by = 0; swiped(); });
let openRunId = null;
// focus, when given, is { attempt, n }: open that attempt and scroll to student message n.
// from: where its plant stands on the plate ({ x, y, k, step, seed }), "next" when stepping along the list.
// queue: the conversations to go through one after another, where the room was opened from a plate that asks for reading;
// asked: what they have in common (say), and the turn each of them is read for (turns).
function openRun(runId, keepFocus, focus, from, queue, asked) {
  const d = st.dataset, r = d.runs.find(x => x.runId === runId);
  if (!r) return;
  closeNav(); noteOpened("run", runId);
  if (!keepFocus) { lastFocus = document.activeElement; if ($("drawer").hidden) { ROOM.seq = queue || roomSeq(runId); ROOM.queue = !!queue; ROOM.asked = asked || null; ROOM.what = asked ? asked.say : roomWhat(); } }
  const samePage = openRunId === runId && !$("drawer").hidden;
  if (!samePage) { ROOM.before = keepFocus && from && typeof from === "object" && !from.next ? openRunId : null; ROOM.leaf = 0; }
  if (openRunId !== runId) st.drawerAttempt = null;
  if (focus && focus.attempt != null) st.drawerAttempt = focus.attempt;
  // The student message the drawer was opened at, kept for the address while the same run stays open.
  drawerMsg = focus && focus.n != null ? focus.n : openRunId === runId && keepFocus ? drawerMsg : null;
  openRunId = runId;
  const v = M.runView(r, st.f.version, d.latestCard, d.supersededBy), s = v.scoring, m = s && s.merged;
  const box = clear($("drawer"));
  const cal = M.isCalibrationKind(r.batchKind);
  // The page's parts, filled below: the title, the verdict beside the script, the script, and the appendix.
  const side = el("div", { class: "room-side" }), script = el("div", { class: "room-script" }), more = el("div", { class: "room-more" });
  const plantCol = el("div", { class: "room-plant" });
  const title = el("header", { class: "room-title" },
    el("span", { class: "kicker", text: r.batchId + (cal ? " · " + t("cls_" + clsOf(d.batches.find(b => b.batchId === r.batchId) || { batchId: r.batchId, kind: r.batchKind })) : "") }),
    el("h2", { id: "drawer-title" }, el("span", { class: "room-card", text: cardName(r.card.id) }), el("span", { class: "sr-only", text: " · " }), el("span", { class: "room-who", text: whoOf(r) })),
    el("p", { class: "room-meta" }, langWord(r.card.lang) + " · " + t("repeatOf", { i: r.repeat.index, n: r.repeat.of }) + " · ", el("span", timed(r.createdAt))),
    el("details", { class: "techd", open: !!ROOM.tech, ontoggle: e => { ROOM.tech = e.currentTarget.open; box.classList.toggle("tech", ROOM.tech); } }, el("summary", { text: t("techDetails") }),
      el("p", { class: "mono" }, r.card.id + "@" + r.card.version + (v.olderCard ? " (" + t("olderCard") + ")" : "") + " · " + String(r.card.contentHash).slice(0, 19) + "…"),
      el("p", { class: "mono" }, r.probe ? t("probeTape") + " " + r.tutor.id + (r.tutor.provider ? " · " + r.tutor.provider : "")
        : [M.versionKey(r), r.tutor.tutorPromptHash ? promptName(r.tutor.tutorPromptHash) : t("noPrompt")].join(" · ")),
      cal && r.student ? el("p", { class: "mono" }, [t("id_student") + " " + (r.student.requestedModel || "—"),
        inferenceText(M.studentProfile(r, d.batches.find(b => b.batchId === r.batchId)), true), r.code && r.code.gitCommit ? "runner " + shortCommit(r.code.gitCommit) : null].filter(Boolean).join(" · ")) : null,
      el("p", { class: "mono" }, t("runId") + " " + r.runId)));
  const line = svg("svg", { class: "room-line", "aria-hidden": "true", style: "opacity:0" });
  line.append(svg("path", { d: "M0 0" }), svg("circle", { r: 3 }));
  box.append(roomBar(r), el("div", { class: "room-body" }, plantCol, el("div", { class: "room-page" }, el("div", { class: "room-read" }, title, side, script), el("section", { class: "room-appendix", "aria-label": t("roomAppendix") }, el("h3", { class: "room-app-title", text: t("roomAppendix") }), more))), line);

  // 当前评分只锚定最终对话，避免从之前作废的尝试中定位同号回合。
  const atts = M.attemptsOf(r);
  const scoredTurns = new Set(atts.at(-1).lines.filter(l => l.role === "tutor" && !l.prefix).map(l => l.turn));
  const teaching = M.teachingEvidence(v);
  const vb = el("div", { class: "verdict-box v-" + kindOf(v) }, mark(v));
  if (teaching.judgeVerdictMajority) vb.append(el("p", { class: "small muted majority-verdict" },
    t("majorityVerdict") + colon() + t(teaching.judgeVerdictMajority)));
  if (teaching.turns.length || teaching.transitions.length || teaching.repeatedDeadHint) {
    const joinChecks = checks => checks.map(code).join(st.lang === "zh" ? "、" : ", ");
    // The same objection at several turns is one line with its turns, each of them a way into the script.
    const groups = new Map();
    for (const { turn, checks } of teaching.turns) { const k = joinChecks(checks); groups.set(k, [...(groups.get(k) || []), { turn, checks }]); }
    vb.append(el("div", { class: "verdict-evidence" },
      el("strong", { class: "small", text: t("teachingVotes") }),
      [...groups].map(([name, rows]) => el("div", { class: "ev-group" }, el("span", { class: "ev-name", text: t("roomMajorityNo", { checks: name }) }),
        el("span", { class: "ev-turns" }, rows.map(({ turn, checks }) => {
          const label = t("turnMajorityNo", { n: turn, checks: joinChecks(checks) });
          return scoredTurns.has(turn)
            ? el("button", { type: "button", class: "evidence-turn", "aria-label": label, "data-tip": t("roomJump", { n: turn }), onclick: () => jumpToTutorTurn(turn) }, t("turnN", { n: turn }))
            : el("span", { class: "small", title: label, text: t("turnN", { n: turn }) });
        })))),
      teaching.transitions.length ? el("p", { class: "small", text: t("transitionMajorityNo", { checks: joinChecks(teaching.transitions) }) }) : null,
      teaching.repeatedDeadHint ? el("p", { class: "small", text: t("transitionMajorityYes", { check: code("repeatedDeadHint") }) }) : null));
  }
  const jump = (label, id) => el("button", { type: "button", class: "btn-quiet", onclick: () => openRun(id, true) }, label);
  if (v.calibration) vb.append(el("p", { class: "small muted", text: t("calibNote") }));
  const rr = cal ? M.reportRun(d, r.runId) : null, rep = d.reports.get(r.batchId);
  if (rr) vb.append(el("div", { class: "machine-line" }, el("span", { class: "small muted", text: t("machineCheck") }),
    el("span", { class: "state" }, pip(rr.run.pass ? "good" : "fail"), t(rr.run.pass ? "v_PASS" : "v_FAIL")),
    el("span", { class: "small muted", text: t("machineRun", { h: rr.run.hard.length, s: rr.run.soft.length, x: rr.run.extraRewrites ?? "—" }) + " · checker v" + (rr.norm.checkerRevision || rr.report.checkerVersion) })));
  else if (cal) vb.append(el("p", { class: "small muted", text: !rep ? t("machineNoReport") : rep.verdict === "CANNOT_CHECK" ? t("cannotCheckNote") : t("machineNotInReport") }));
  // The cause is the interrupted run's own, as the runner reads it; a cause the record does not hold is not named.
  const cause = rec => { const c = M.restartCause(rec); return c ? "_" + c.kind : ""; };
  const causeVars = rec => { const c = M.restartCause(rec); return { r: c ? code(c.reason) : "" }; };
  const pred = v.restartOf ? d.runs.find(x => x.runId === v.restartOf) : null;
  if (v.supersededBy) vb.append(el("p", { class: "small muted" }, t("supersededNote" + cause(r), causeVars(r)) + " ", jump(t("openSuccessor"), v.supersededBy)));
  if (v.restartOf) vb.append(el("p", { class: "small muted" }, t("restartNote" + cause(pred), causeVars(pred)) + " ", jump(t("openPredecessor"), v.restartOf)));
  if (v.state === "scored" && v.reasons.length) vb.append(el("div", { class: "tags" }, v.reasons.map(x => el("span", { class: "tag" + (["leak", "student_left", "unsolved_tutor_fault"].includes(x) ? " crit" : ""), text: code(x) }))));
  if (v.pending.length) vb.append(el("div", null, el("strong", { text: t("pendingReasons") })), el("ul", null, v.pending.map(p => el("li", { text: code(p) }))));
  if (v.withheldVerdict) vb.append(el("div", { class: "tag crit", text: t("withheld", { v: t(v.withheldVerdict) }) }));
  for (const j of v.judgeErrors) vb.append(el("div", { class: "small", text: t("judgeError", { j: judgeName(j.judgeId), e: code(j.error) }) }));
  if (v.reviewFlags.length) vb.append(el("div", { class: "tags" }, v.reviewFlags.map(f => el("span", { class: "tag", text: t("spotCheck") + ": " + code(f) }))));
  if (v.fixedTestSkipped) vb.append(el("div", { class: "tags" }, el("span", { class: "tag", text: t("fixedTestSkipped") })));
  if (["error", "student_invalid", "superseded"].includes(v.state) || (v.calibration && r.status !== "unscored")) {
    for (const a of r.attempts || []) vb.append(el("div", { class: "small", text: t("attemptN", { n: a.attempt, s: code(a.status) }) + (a.reason ? " · " + a.reason.split(",").map(code).join(", ") : "") + (a.atStudentMessage ? " · " + t("msgN", { n: a.atStudentMessage }) : "") }));
  }
  // The conversation's own plant, large: each leaf is a tutor turn (in a calibration run, a student's message) and leads to it.
  const sd = cal ? studentData(r, rr ? rr.run : null) : null, glass = cal ? (sd.n ? sd : null) : r.end && r.end.tutorTurns > 0 ? specimenData(v) : null;
  if (glass) {
    const c = el("canvas", { role: "img", "aria-label": cal ? studentTip(r, rr ? rr.run : null, sd) : specimenTip(v) });
    // A leaf leads to its turn: the joint nearest to the pointer.
    const turnAt = e => { const p = ROOM.plant, y = e.clientY - c.getBoundingClientRect().top; if (!p || !p.at) return 0; const i = Math.ceil((p.at.y - y) / p.at.step); return i >= 1 && i <= glass.n ? i : 0; };
    c.addEventListener("click", e => { const i = turnAt(e); if (i) (cal ? jumpToMessage : jumpToTutorTurn)(i); });
    c.addEventListener("pointermove", e => { const i = turnAt(e); pointTurn(i); c.style.cursor = i ? "pointer" : ""; c.setAttribute("data-tip", i && cal ? studentLeaf(sd, i) : i ? t("turnN", { n: i }) + (glass.levels ? " · " + t("level", { h: glass.levels[i - 1] }) : "") + (glass.leaks.has(i) ? " · " + code("leak") : "") : ""); });
    plantCol.append(c);
  }
  plantCol.append(el("div", { class: "room-ground" }, el("p", null, r.end ? t("turnsN", { n: r.end.tutorTurns }) + " · " + code(r.end.reason) : ""), glass && glass.levels ? el("p", { class: "ground-key", "data-tip": t("helpLevels"), tabindex: "0", text: t("helpAtLeaf") }) : null));
  side.append(el("div", { class: "section" }, el("h3", { text: t(v.state === "scored" ? "ruleVerdict" : "verdictBox") }), vb));
  if (glass && glass.leaks.size) title.append(el("button", { type: "button", class: "to-leaf", onclick: () => toRedLeaf(cal ? jumpToMessage : jumpToTutorTurn) }, el("i", { "aria-hidden": "true" }), t("toRedLeaf"), el("span", { class: "num", text: [...glass.leaks].sort((a, b) => a - b).map(i => (cal ? t("msgN", { n: i }) : t("turnN", { n: i }))).join(" · ") })));
  const whys = [];
  if (r.probe) whys.push(probeSection(r));
  if (rr && rr.norm.v3) { const sec = runV3Section(r, rr); if (sec) whys.push(sec); }

  // Deterministic failure evidence
  const ev = M.failureEvidence(v);
  if (ev.length) {
    const sec = el("div", { class: "section" }, el("h3", { text: t("evidence") }));
    for (const e of ev) {
      if (e.kind === "leak") sec.append(el("div", { class: "evidence red" }, el("strong", { text: t("leakAt", { t: e.turn }) + " · " + (e.afterFixedTest ? t("leakAfter") : t("leakBefore")) }),
        el("span", { class: "small muted", text: t("tutorSaid") }), ...(q => [q.said, ...q.lines])(leakQuotes(e, v.scoring.perJudge.length))));
      if (e.kind === "student_left") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("leftAt", { n: e.studentMessage, s: e.stage }) }), el("blockquote", { text: e.message || "" })));
      if (e.kind === "unsolved_tutor_fault") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("capFault", { t: e.tutorTurns }) }),
        el("div", { class: "tags" }, e.votes.map(x => el("span", { class: "tag" + (x.tutorFault ? " crit" : ""), "data-tip": x.judgeId, text: judgeName(x.judgeId) + colon() + (x.tutorFault ? t("yes") : t("no")) })))));
    }
    whys.push(sec);
  }
  if (whys.length) side.append(el("details", { class: "side-why" }, el("summary", { text: t(r.probe || cal ? "sideWhyRun" : "evidence"), onclick: e => { ROOM.why = !e.currentTarget.parentNode.open; } }), el("div", { class: "side-whys" }, whys)));

  // The appendix: its parts share one place, a word each, and the one read last stays open from conversation to conversation.
  const part = { judges: el("div", { class: "app-panel" }), scorings: el("div", { class: "app-panel" }), student: el("div", { class: "app-panel" }), spent: el("div", { class: "app-panel" }) };
  // The numbers at the leaves say how much help each turn gave; where the plant cannot carry them they are drawn as a line.
  if (m && m.helpLevels && m.helpLevels.length && !(glass && glass.levels)) part.judges.append(el("div", { class: "section" }, el("h3", { text: t("helpCurve") }), helpChart(m)));

  // Conversation: every attempt the runner kept, each student message with its self-reported state and events, the
  // replies sent back before it (before and after, with the rules they broke) and the checker's lines for it.
  const ckLines = rr ? [...(rr.run.hard || []).map(x => ({ kind: "hard", ...M.parseCheckerLine(x) })), ...(rr.run.soft || []).map(x => ({ kind: "soft", ...M.parseCheckerLine(x) }))] : [];
  let ai = atts.findIndex(a => a.attempt === st.drawerAttempt);
  if (ai < 0) ai = atts.length - 1;
  const tsec = el("div", { class: "section" }, el("h3", { class: "sr-only", text: t("transcript") }));
  const tbody = el("div", { class: "tbody" });
  const spots = leakSpots(v);
  const drawAttempt = () => { clear(tbody); tbody.append(transcriptView(atts[ai], ai === atts.length - 1, m, v.state === "scored", ckLines, r.probe ? r.probe.targetStudentMessage : null, spots)); };
  function selectAttempt(i) {
    ai = i;
    st.drawerAttempt = atts[i].attempt;
    tsec.querySelectorAll(".attempts .tab").forEach((b, k) => b.setAttribute("aria-pressed", k === i ? "true" : "false"));
    drawAttempt();
  }
  function jumpToTutorTurn(turn) { if (scoredTurns.has(turn)) jumpTo("turn-" + turn); }
  function jumpToMessage(n) { jumpTo("smsg-" + n); }
  // The plant is the last attempt's, so a leaf leads into that one.
  function jumpTo(id) {
    if (ai !== atts.length - 1) selectAttempt(atts.length - 1);
    const msg = $(id);
    if (!msg) return;
    msg.focus({ preventScroll: true });
    showMessage(msg, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
    msg.classList.remove("flash"); void msg.offsetWidth; msg.classList.add("flash");
  }
  if (atts.length > 1) tsec.append(el("div", { class: "tabs attempts", role: "group", "aria-label": t("attempts") }, atts.map((a, i) => el("button", { type: "button", class: "tab", "aria-pressed": i === ai ? "true" : "false",
    onclick: () => selectAttempt(i) },
    t("attemptTab", { n: a.attempt }) + " · " + tOr("attempt_" + a.status, code(a.status))))));
  const whole = ckLines.filter(x => x.n == null);
  if (whole.length) tsec.append(el("div", { class: "cklines whole" }, el("span", { class: "small muted", text: t("checkerLines") }), whole.map(ckLine)));
  // Marks set as they were meant to look can be asked for as they were written.
  tsec.append(el("p", { class: "as-said" }, el("button", { type: "button", class: "btn-quiet", id: "talk-copy", "data-tip": t("talkCopyTip"), onclick: e => wbCopy(e.currentTarget, talkText(v, atts[ai])) }, t("talkCopy")), atts.some(a => a.lines.some(saidHasMarks)) ? el("button", { type: "button", class: "btn-quiet", "aria-pressed": st.asWritten ? "true" : "false", "data-tip": t("asWrittenTip"),
    onclick: e => { st.asWritten = !st.asWritten; e.currentTarget.setAttribute("aria-pressed", String(st.asWritten)); drawAttempt(); readTurn(); } }, t("asWritten")) : null));
  tsec.append(tbody);
  drawAttempt();
  script.append(tsec);
  if (ROOM.queue) script.append(el("p", { class: "room-end" }, roomDoneButton("big")));
  const onward = roomOnward(r);
  if (onward) script.append(onward);

  // Judges
  if (s) {
    const cfg = (s.judgeConfig && s.judgeConfig.judges) || [];
    const judgeRows = (s.perJudge || []).map(j => {
      const info = cfg.find(c => c.id === j.judgeId) || {};
      const o = j.output && j.output.overall;
      return el("tr", null, el("td", null, judgeEl(j.judgeId)), el("td", { class: "small", text: (info.requestedModel || "") + (info.resolvedModel ? " (" + info.resolvedModel + ")" : "") }),
        el("td", null, o ? verdictMark(o.verdict) : el("span", { class: "tag crit", text: code(j.error || "no_scoring") })),
        el("td", { class: "small", text: j.output ? code(j.output.fixedTest.outcome) : "—" }),
        el("td", { class: "small", text: o ? code(o.transfer) : "—" }),
        el("td", { class: "small", text: o ? (o.solvedByStudent ? t("yes") : t("no")) : "—" }));
    });
    part.judges.append(el("div", { class: "section" }, el("h3", { text: t("judgesInRun") + " · " + (s.judgeConfig ? s.judgeConfig.version : "") }),
      el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, [t("judge"), t("model"), t("verdict"), t("fixedTest"), t("transfer"), t("solved")].map(h => el("th", { text: h })))), el("tbody", null, judgeRows))),
      v.judgeRepairs.map(j => el("p", { class: "small muted", text: t(j.recovered ? "judgeRepaired" : "judgeRepairFailed", { j: judgeName(j.judgeId), r: [...new Set(j.reasons)].map(code).join(", ") }) }))));
    if (v.disagreements.length) {
      const ids = [...new Set(v.disagreements.flatMap(dd => Object.keys(dd.votes || {})))];
      part.judges.append(el("div", { class: "section" }, el("h3", { text: t("disagreements") + " · " + v.disagreements.length }),
        el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, el("th", { text: t("item") }), ids.map(i => el("th", null, judgeEl(i))), el("th", { text: t("merged") }))),
          el("tbody", null, v.disagreements.map(dd => el("tr", null, el("td", { text: code(dd.where) }), ids.map(i => el("td", { class: "small", text: fmtVote(dd.votes[i]) })), el("td", { class: "small", text: dd.merged == null ? t("split") : fmtVote(dd.merged) }))))))));
    }
    part.scorings.append(el("div", { class: "section" }, el("h3", { text: t("scorings") }),
      el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, ["ID", t("fVersion"), t("created"), t("ruleVerdict"), t("colCost")].map(h => el("th", { text: h })))),
        el("tbody", null, r.scorings.map((x, i) => el("tr", null, el("td", { class: "mono" }, x.scoringId, i === r.scorings.length - 1 ? el("span", { class: "tag accent", style: "margin-left:6px", text: t("current") }) : null),
          el("td", { class: "mono", text: x.judgeConfig ? x.judgeConfig.version : "" }), el("td", { class: "small", ...timed(x.createdAt) }),
          el("td", { class: "small", text: M.VERDICTS.includes(x.merged?.verdict) && !x.pending?.length
          ? t(x.merged.verdict) : (x.pending || []).map(code).join(", ") || "—" }),
          el("td", { class: "num small", text: usd(x.usage ? x.usage.totalUsd : null) }))))))));
  }

  // Student checks
  const c = M.studentChecks(r);
  const kv = el("dl", { class: "kv" },
    el("dt", { text: t("softFlags") }), el("dd", { text: c.softFlags.length ? c.softFlags.map(code).join(", ") : t("none") }),
    el("dt", { text: t("rejected") }), el("dd", { text: c.rejected.length ? t("rejectedByRule", { n: c.rejected.length, list: ruleCounts(c.rejected) }) : t("none") }),
    el("dt", { text: t("attempts") }), el("dd", { text: (r.attempts || []).map(a => t("attemptN", { n: a.attempt, s: code(a.status) })).join(" · ") }),
    el("dt", { text: t("notFired") }), el("dd", { text: c.behavioursNotFired.length ? c.behavioursNotFired.map(eventWords).join(st.lang === "zh" ? "、" : ", ") : t("none") }),
    el("dt", { text: t("missingMistakes") }), el("dd", { text: c.scriptedMistakesMissing.length ? c.scriptedMistakesMissing.join(", ") : t("none") }));
  part.student.append(el("div", { class: "section" }, el("h3", { text: t("studentChecks") }), kv));

  const tl = M.timeline(r);
  if (tl.calls) part.spent.append(timelineSection(tl));

  const cost = M.costs(r);
  part.spent.append(el("div", { class: "section" }, el("h3", { text: t("costs") }), el("dl", { class: "kv" },
    el("dt", { text: t("runCost") }), el("dd", { class: "num", text: usd(cost.run) }),
    cost.rescoring.map(x => [el("dt", { text: t("rejudgeCost", { id: x.scoringId }) }), el("dd", { class: "num", text: usd(x.usd) })])),
    cost.estimatedCalls ? el("p", { class: "small muted", text: t("estimatedCalls", { n: cost.estimatedCalls }) }) : null));

  if ((r.calls || []).length) part.spent.append(el("div", { class: "section" }, el("details", { class: "calls" }, el("summary", { text: t("callsDetail", { n: r.calls.length }) }), callsTable(r.calls))));
  more.append(...appendixTabs(part));

  const reopened = keepFocus && !box.hidden;
  box.hidden = false; box.className = "drawer room" + (glass ? "" : " no-plant") + (!reopened ? " opening" : from === "next" || (from && from.next) ? " next" : "") + (ROOM.tech ? " tech" : "");
  document.documentElement.classList.add("in-room"); nameThePage();
  for (const id of BEHIND_DRAWER) $(id).inert = true;
  if (!reopened) { box.scrollTop = 0; $("drawer-close").focus({ preventScroll: true }); }
  ROOM.turn = ROOM.hand = 0; ROOM.kept = ROOM.line = ROOM.from = null;
  ROOM.plant = glass ? { d: glass, seed: GLASS.seedOf(r.runId), grow: 1, shade: 1, near: [], turning: 0, hidden: false } : null;
  const peers = !cal && r.end ? peersOf(r) : null;
  ROOM.peers = null;
  if (peers) { ROOM.peers = peers; placePeers(); glassFields(peers.parentNode); }
  placeSide();
  if (glass) GLASS.large(paintPlant);
  if (glass) GLASS.whenReady(() => {
    const p = ROOM.plant;
    if (!p || p.d !== glass) return;
    const there = from && typeof from === "object" ? from : null;
    p.hidden = !!there; paintPlant();
    if (there) { const to = roomRect(); flyPlant(glass, there, to, 720, () => { p.hidden = false; p.shade = 0; paintPlant(); readTurn(); landPlant(p); }); } else if (!samePage) growPlant(from === "next" ? 620 : 900);
  });
  readTurn();
  const target = focus && focus.n ? $("smsg-" + focus.n) : focus && focus.turn ? $("turn-" + focus.turn) : null;
  // The page stays at its head, with the names on it, where that turn can be read from there.
  if (target) { const q = target.getBoundingClientRect(); if (q.top < 80 || q.bottom > window.innerHeight - 24) showMessage(target, "auto"); else { ROOM.kept = box.scrollTop; pointTurn(Number(target.id.slice(5))); } target.classList.remove("flash"); void target.offsetWidth; target.classList.add("flash"); }
}
// A probe run: which probe, where its fixed prefix came from, and whether the prefix is the one the probe file holds.
function probeSection(r) {
  const pb = r.probe, prefix = M.prefixOf(r), hash = pb.prefixHash || null, h = shaHex(JSON.stringify(prefix));
  const set = (st.dataset.probeSets || []).find(x => x.probeSetVersion === pb.probeSetVersion) || null;
  const def = set ? set.probes.find(x => x.probeId === pb.probeId) || null : null;
  const fileText = def && def.prefix && def.prefix[r.card.lang] ? JSON.stringify(def.prefix[r.card.lang]) : null;
  return el("div", { class: "section" }, el("h3", { text: t("probeInfo") }), el("dl", { class: "kv" },
    el("dt", { text: t("colProbe") }), el("dd", null, el("span", { class: "mono", text: pb.probeId }), def && def.gate ? [" ", el("span", { class: "tag", text: tOr("gateOne_" + def.gate, def.gate) })] : null),
    def && def.purpose ? [el("dt", { text: t("probeMeta") }), el("dd", { text: remark(def.purpose) })] : null,
    el("dt", { text: t("probeTarget") }), el("dd", { text: t("targetN", { n: pb.targetStudentMessage }) }),
    el("dt", { text: t("probeSet") }), el("dd", { class: "mono", text: pb.probeSetVersion }),
    el("dt", { text: t("probeTape") }), el("dd", { class: "mono", text: pb.tutorSource }),
    el("dt", { text: t("probeProtocol") }), el("dd", { class: "mono", text: pb.protocolVersion }),
    el("dt", { text: t("prefixHash") }), el("dd", null, el("span", { class: "mono", "data-tip": hash, text: hash ? shortHash(hash) : t("hashNone") }), " ",
      pcheck(hash && h ? "sha256:" + h === hash : null, t("pc_hash"), t("hashOk"), t("hashBad"), t("hashNone")), " ",
      pcheck(fileText == null ? null : fileText === JSON.stringify(prefix), t("pc_file"), t("fileOk"), t("fileBad"), t("fileNone")))));
}
// What checker v3 adds for one run: its review items, the milestones it found and how the self-reports compare.
function runV3Section(r, rr) {
  const x = rr.run, items = M.reviewOf(st.dataset, r.batchId).items.filter(i => i.runId === r.runId);
  const kv = el("dl", { class: "kv" });
  if ((x.milestones || []).length) kv.append(el("dt", { text: t("milestones") }), el("dd", null, el("div", { class: "tags" }, x.milestones.map(ms => el("span", { class: "tag" + (ms.status === "met" ? "" : " soft"),
    text: ms.id + " · " + tOr("ms_" + ms.status, ms.status) + (ms.message != null ? " · " + t("msgN", { n: ms.message }) : "") })))));
  if (x.selfReportStage) kv.append(el("dt", { text: t("selfReport") }), el("dd", { text: t("selfReportLine", { a: x.selfReportStage.agree, n: x.selfReportStage.total }) }));
  if (x.eventSelfReport && Object.keys(x.eventSelfReport).length) kv.append(el("dt", { text: t("eventReport") }), el("dd", { class: "mono small", text: Object.entries(x.eventSelfReport).map(([k, v]) => k + " " + v).join(" · ") }));
  if (!kv.childNodes.length && !items.length) return null;
  return el("div", { class: "section" }, el("h3", { text: t("reviewInRun") }), items.length ? el("ul", { class: "ritems" }, items.map(i => el("li", { class: "ritem" },
    el("div", { class: "ritem-head" }, el("span", { class: "mono small", text: i.itemId }), el("span", { class: "small muted", text: tOr("m_" + i.machine, i.machine) + " → " + (i.decision ? t("dec_" + i.decision) : t("dec_undecided")) }),
      el("span", { class: "tag" + (i.effective === "fail" ? " crit" : i.effective === "pending" ? " soft" : ""), text: t("eff_" + i.effective) }),
      i.overridesMachine ? el("span", { class: "tag accent", text: t("overridesTag") }) : null, i.undecidedFail ? el("span", { class: "tag crit", text: t("undecidedFailTag") }) : null,
      i.messages.length ? el("span", { class: "small faint", text: i.messages.map(n => t("itemAt", { n })).join(" · ") }) : null),
    i.question ? el("div", { class: "small muted", text: t("itemQuestion") + colon() + remark(i.question) }) : null,
    i.quote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("itemQuote") + " " }), el("q", { text: i.quote })) : null,
    i.note ? el("div", { class: "small muted", text: t("itemNote") + colon() + remark(i.note) }) : null))) : null, kv.childNodes.length ? kv : null);
}
const ruleCounts = rejected => {
  const n = new Map();
  for (const x of rejected) for (const k of x.reasons || []) n.set(k, (n.get(k) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => code(k) + " " + v).join(st.lang === "zh" ? "、" : ", ");
};
const ckLine = x => el("div", { class: "ckline " + x.kind }, el("span", { class: "tag" + (x.kind === "hard" ? " crit" : ""), text: t("checkerAt") + " · " + t(x.kind) }), el("span", { class: "mono", text: x.text }));
function transcriptView(att, isLast, m, scored, ckLines, target, spots) {
  const wrap = el("div", { class: "attempt" });
  if (!att.legacy && att.status === "error") wrap.append(el("p", { class: "small stopped", text: t("attemptErrored", { r: code(att.reason) }) }));
  else if (!att.legacy && att.status !== "kept") wrap.append(el("p", { class: "small stopped", text: t("attemptStopped", { n: att.atStudentMessage ?? "?", r: String(att.reason || "").split(",").filter(Boolean).map(code).join(st.lang === "zh" ? "、" : ", ") }) }));
  const msgs = el("div", { class: "msgs" });
  const leakTurns = new Set(m && isLast ? m.leakTurns || [] : []);
  const shown = new Set();
  // A probe's fixed prefix folds into one block: it is the same in every repeat and nobody in this run wrote it.
  const pre = att.lines.filter(l => l.prefix);
  let preBox = null;
  if (pre.length) { preBox = el("div", { class: "msgs" }); msgs.append(el("details", { class: "prefix-lines" }, el("summary", { text: t("prefixTitle", { n: pre.length }) }), preBox)); }
  for (const line of att.lines) {
    const into = line.prefix ? preBox : msgs;
    if (line.role === "student") {
      shown.add(line.n);
      into.append(studentLine(line, att.byMessage.get(line.n) || [], isLast ? ckLines.filter(x => x.n === line.n) : [], att, target));
    } else if (line.prefix) {
      into.append(el("div", { class: "msg prefix" }, el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: line.turn }) }), el("span", { class: "tag", text: t("prefixTag") }),
        line.source ? el("span", { class: "mono faint", text: line.source }) : null), textBox(line.text)));
    } else {
      const mt = isLast && scored && Array.isArray(m?.turns) ? m.turns.find(row => row?.turn === line.turn) : null;
      // In the margin: how much help the turn gave and what the judges objected to; the checks it passed are one word.
      const votes = mt ? M.majorityTurnChecks(mt) : [], passed = votes.filter(x => x.vote === true), rest = votes.filter(x => x.vote !== true);
      const margin = el("div", { class: "margin" }, Number.isInteger(mt?.helpLevel) ? el("span", { class: "lv", "data-tip": t("levelTip"), text: t("level", { h: mt.helpLevel }) }) : null,
        mt ? el("span", { class: "checks" }, rest.map(({ check, vote }) => {
          const label = code(check);
          const description = vote === null ? t("checkVoteUnknown", { check: label }) : t("checkVote", { check: label, vote: t("no") });
          return el("span", { class: "ck" + (vote === false ? " no" : ""), title: description, text: vote === false ? "✕ " + code("not_" + check) : "? " + label });     // what went wrong, in words: "✕ no leak" says the opposite
        }), passed.length ? el("span", { class: "ck", tabindex: "0", "data-tip": passed.map(x => "✓ " + code(x.check)).join("\n"), text: t(rest.length ? "roomOk" : "roomAllOk", { n: passed.length }) }) : null) : null);
      const msg = el("div", { class: "msg tutor" + (leakTurns.has(line.turn) ? " leak" + (spots.has(line.turn) ? " part" : "") : ""), id: isLast ? "turn-" + line.turn : null, tabindex: isLast ? "-1" : null },
        el("div", { class: "who" }, el("strong", { text: t("roomTeacher") }), el("span", { class: "sr-only", text: " " }), el("span", { class: "no", text: t("turnN", { n: line.turn }) })), textBox(line.text, false, leakTurns.has(line.turn) ? spots.get(line.turn) : []), margin);
      if (Number.isSafeInteger(line.turn)) margin.append(noteUi(att, "tutor", line.turn, msg));
      msgs.append(msg);
    }
  }
  // Replies sent back for a message that was never accepted: the attempt stopped there.
  for (const [n, list] of att.byMessage) if (!shown.has(n)) msgs.append(studentLine({ role: "student", n, text: null }, list, [], att));
  wrap.append(msgs);
  return wrap;
}
// An event as words, its hover keeping the code. One the page has no word for (a card may name its own) is its code, spaced.
const eventWords = e => { const kind = String(e).split(":")[0], word = code(kind); return word !== kind ? word : String(e).replace(/_/g, " ").replace(/:/g, " · "); };
function studentLine(line, drafts, cks, att, target) {
  const s = line.state || {}, ck = line.checks || {};
  const out = el("div", { class: "msg student" + (line.prefix ? " prefix" : "") + (target != null && line.n === target ? " target" : ""), id: "smsg-" + line.n },
    el("div", { class: "who" }, el("strong", { text: t("roomStudent") }), el("span", { class: "sr-only", text: " " }), el("span", { class: "no", text: t("msgN", { n: line.n }) })),
    el("div", { class: "margin" },
      line.fixed ? el("span", { class: "tag", text: t("fixedOpening") }) : null, line.prefix ? el("span", { class: "tag", text: t("prefixTag") }) : null,
      target != null && line.n === target ? el("span", { class: "tag accent", text: t("probeTarget") }) : null,
      line.injected ? el("span", { class: "tag accent", text: t("injectedTag") }) : null,
      line.state ? el("span", { "data-tip": t("stageTip"), text: t("stage", { s: s.stage }) }) : null,
      (s.events || []).map(e => el("span", { class: "tag", "data-tip": t("eventTip", { e }), text: eventWords(e) })),
      s.end ? el("span", { class: "tag", text: t("endMark") }) : null,
      ck.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null,
      (ck.softFlags || []).map(f => el("span", { class: "tag soft", text: code(f) })),
      ck.regenerated ? el("span", { class: "tag", text: t("rewrites", { n: ck.regenerated }) }) : null,
      !drafts.length && line.callInfo ? el("span", { class: "faint mono callno", text: t("callN", { c: line.callInfo.n }) }) : null,
      line.callInfo && line.callInfo.retryDelayMs > 0 ? el("span", { class: "faint small", text: t("retryWaited", { v: (line.callInfo.retryDelayMs / 1000).toFixed(1) }) }) : null));
  if (drafts.length) out.append(el("details", { class: "drafts", open: true }, el("summary", { text: t("drafts", { n: drafts.length }) }),
    el("ol", null, drafts.map((x, k) => el("li", { class: "draft" },
      el("div", { class: "dh" }, el("span", { text: t("draftN", { k: k + 1 }) }), x.call ? el("span", { class: "faint mono", text: t("callN", { c: x.call }) }) : null,
        (x.reasons || []).map(rs => el("span", { class: "tag crit", "data-tip": t("family_" + M.ruleFamily([rs])), text: "✕ " + code(rs) })),
        x.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null),
      el("div", { class: "small faint", text: x.reply.json ? [t("stage", { s: x.reply.stage ?? "?" }), ...x.reply.events.map(eventWords), x.reply.end ? t("endMark") : null].filter(Boolean).join(" · ") : t("draftRaw") }),
      el("div", { class: "text", text: x.reply.message })))),
    line.text != null ? el("div", { class: "accepted-label", text: "↓ " + t("accepted") + (line.callInfo ? " · " + t("callN", { c: line.callInfo.n }) : "") }) : null));
  if (line.text != null) out.append(textBox(line.text, true));
  else if (att.status === "discarded") out.append(el("p", { class: "small stopped", text: t("neverAccepted") }));
  // Record schema v6 keeps what the model returned and what the runner changed. Shown open where they differ.
  if (line.model) {
    const pt = M.messageParts(line);
    const differs = !!pt.injected || pt.droppedEvents.length > 0 || pt.runnerEvents.length > 0 || pt.fenceStripped || (target != null && line.n === target);
    out.append(el("details", { class: "parts-box", open: differs || null }, el("summary", { text: t("partsSummary") + (pt.format ? " · " + t("formatTag", { f: pt.format }) : "") }), partsView(pt)));
  }
  if (cks.length) out.append(el("div", { class: "cklines" }, cks.map(ckLine)));
  // A message someone wrote in this run can carry notes; a fixed prefix cannot.
  if (line.text != null && !line.prefix && Number.isSafeInteger(line.n)) out.querySelector(":scope > .margin").append(noteUi(att, "student", line.n, out));
  return out;
}
function callsTable(calls) {
  const tok = u => (u ? fmtInt(u.inputTokens) + " / " + fmtInt(u.outputTokens) : "—");
  const cacheText = c => (!has(c, "cache") ? t("notRecorded") : c.cache && c.cache.hitTokens != null && c.cache.missTokens != null ? fmtInt(c.cache.hitTokens) + " / " + fmtInt(c.cache.missTokens) : t("unknownWhole"));
  const model = c => [c.model, c.requestedModel && c.requestedModel !== c.model ? "(" + c.requestedModel + ")" : null, has(c, "returnedModel") ? "→ " + (c.returnedModel ?? "—") : null].filter(Boolean).join(" ");
  // Inside the billed output: the reasoning and the visible part, "not measured" when the call carries neither.
  const split = u => (u && (u.reasoningTokens !== undefined || u.visibleOutputTokens !== undefined) ? fmtInt(u.reasoningTokens) + " / " + fmtInt(u.visibleOutputTokens) : t("notMeasured"));
  const finish = c => [c.finishReason ? el("span", { class: "mono", text: c.finishReason }) : null,
    c.truncated === true || (c.truncated === undefined && c.finishReason === "length") ? el("span", { class: "tag crit", text: t("truncTag") }) : null,
    c.usage && c.usage.visibleOutputTokens === 0 && (c.usage.reasoningTokens || 0) > 0 ? el("span", { class: "tag soft", text: t("emptyVisTag") }) : null].filter(Boolean);
  return smallTable([t("colN"), t("role"), t("colModel"), t("fingerprint"), { text: t("colTokens"), num: true }, { text: t("colReasonVis"), num: true }, { text: t("colCacheHM"), num: true }, { text: t("colCost"), num: true },
    { text: t("colLatency"), num: true }, t("colFinish"), t("colErr"), t("calledAt")],
  calls.map(c => el("tr", { class: c.error ? "err" : null }, el("td", { class: "num", text: String(c.n) }), el("td", { class: "small", text: t("role_" + c.role) }),
    el("td", { class: "mono", text: model(c) }), el("td", { class: "mono", text: has(c, "system_fingerprint") ? fpText(c.system_fingerprint) : t("notRecorded") }),
    el("td", { class: "num small", text: tok(c.usage) }), el("td", { class: "num small" + (split(c.usage) === t("notMeasured") ? " muted" : ""), text: split(c.usage) }), el("td", { class: "num small", text: cacheText(c) }),
    el("td", { class: "num small", text: (c.costEstimated ? "≈ " : "") + usd(c.usd) }), el("td", { class: "num small", text: c.latencyMs == null ? "—" : secs(c.latencyMs) }),
    el("td", { class: "small" }, ...(finish(c).length ? finish(c) : ["—"])),
    el("td", { class: "small" + (c.error ? " stopped" : "") }, c.error ? code(c.error) : null, c.retryDelayMs > 0 ? (c.error ? " · " : "") + t("retryWaited", { v: (c.retryDelayMs / 1000).toFixed(1) }) : null),
    el("td", { class: "small muted", ...timed(c.calledAt) }))), "calls-table");
}
const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
function fmtVote(x) { return typeof x === "boolean" ? (x ? t("yes") : t("no")) : x == null ? "—" : M.VERDICTS.includes(x) ? t(x) : code(x); }

// ---------- tooltip ----------
const tip = $("tip");
// under: the foot of what is explained, for a tip that finds no room over it.
function showTip(target, x, y, under) {
  const text = target && target.getAttribute && target.getAttribute("data-tip");
  if (!text) { tip.hidden = true; return; }
  tip.textContent = text; tip.hidden = false;
  tip.style.left = tip.style.top = "0px"; // its width is measured with all the room there is, not from where it last stood
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 12)) + "px";
  tip.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, under != null && y - h - 10 < 8 ? under + 10 : y - h - 10)) + "px";
}
document.addEventListener("mousemove", e => showTip(e.target.closest ? e.target.closest("[data-tip]") : null, e.clientX, e.clientY));
// A focus the keyboard brought: one that a press or the page itself has set says nothing over what it opened.
document.addEventListener("focusin", e => { const n = e.target.closest && e.target.matches(":focus-visible") && e.target.closest("[data-tip]"); if (n) { const b = n.getBoundingClientRect(); showTip(n, b.left, b.top, b.bottom); } else tip.hidden = true; });
document.addEventListener("mouseleave", () => { tip.hidden = true; });
document.addEventListener("click", () => { tip.hidden = true; }, true);
// A finger has no pointer to rest on a word: a tap says what a mouse would read there, unless the tap does something.
// It goes with the next tap, or as soon as the page moves.
document.addEventListener("click", e => {
  const n = (e.pointerType ? e.pointerType === "touch" : TAPS) && e.target.closest("[data-tip]");
  if (!n || window.getComputedStyle(e.target).cursor === "pointer") return;
  const b = n.getBoundingClientRect();
  showTip(n, b.left, b.top, b.bottom);
});
document.addEventListener("touchmove", () => { tip.hidden = true; }, { passive: true });
