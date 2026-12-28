// Observatory, part 4b of 24: What the plates say in one sentence, the turns where things go wrong, and one tutor's own page.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, afterReview, batchIll, ciBar, clear, code, colon, CX, dimName, el, flowerMark, foreignFolders, GLASS, isEval,
  judgeName, keyExchange, kindOf, langWord, M, openRun, pct, plainSaid, plateHead, rateSays, render, SAID, saidBody,
  saidLong, secs, setView, sortRows, st, svg, t, tutorKeys, usd, views, whyText, yearIn */
/* exported answerAgreement, answerBatches, answerBoard, answerCalibration, answerCards, answerCatalogue, answerCompare, answerJudges, answerLine, answerProbes, answerRuns, answerTrends, answerValue, cardName, layTurns, renderTurns, renderTutorPage, sampleMark, tutorName, leakQuotes, leakSpots */

// ---------- names ----------
// The sample marks every tutor and card of its own as synthetic. The page says so once, beside the number of every plate and
// in its bar; the names themselves are read without it. Files, exports and saved pictures keep the full names.
const sampleOn = () => !!(st.source && st.source.kind === "sample");
const tutorName = label => (sampleOn() ? String(label).replace(/ \(synthetic(?: demo)?\)$/u, "").replace(" · synthetic-", " · ") : String(label));
const cardName = id => (sampleOn() ? String(id).replace(/^synthetic-/u, "") : String(id));
const sampleMark = () => (sampleOn() ? " · " + t("sampleMark") : "");
// Two or three names in a sentence, or the first two and how many more.
function nameList(names, most = 3) {
  const zh = st.lang === "zh", few = names.length > most ? names.slice(0, 2) : names;
  if (names.length > most) return t("nameMore", { l: few.join(t("nameAnd")) + (zh ? " " : ""), n: zh ? names.length : names.length - 2 });
  return zh || few.length < 2 ? few.join(t("nameAnd")) : few.slice(0, -1).join(t("nameAnd")) + t("turnAnd") + few.at(-1);
}
const capital = s => (st.lang === "en" ? s.replace(/^[a-z]/u, c => c.toUpperCase()) : s);
// Filled in, a Chinese sentence has a space beside Latin words and none between its own characters; an English one starts with a capital.
const tidy = s => (st.lang === "zh" ? s.replace(/([\u3000-\u9fff\uff00-\uffef]) +(?=[\u3000-\u9fff\uff00-\uffef])/gu, "$1").replace(/(\d) (?=[\u4e00-\u9fff])/gu, "$1\u00a0") : capital(s).replace(/(\d) (?=[a-z])/gu, "$1\u00a0")).trim();
const sayIt = (key, vars) => tidy(t(key, vars));

// ---------- the answer under a title ----------
// A plate's title asks; this line answers it from the numbers on the plate, and says no more than their error ranges allow.
// It can be taken along: the sentence with what it was read from and the address that shows it.
function answerScope() {
  const f = st.f, parts = [sampleOn() ? t("ansScopeSample") : st.source && st.source.name, f.version ? t("ansScopeJudge", { v: f.version }) : null, f.batch !== "all" ? t("ansScopeBatch", { v: f.batch }) : null, f.lang !== "all" ? t("ansScopeLang", { v: langWord(f.lang) }) : null];
  return t("ansBar", { x: parts.filter(Boolean).join(t("listComma")) });
}
async function answerCopy(b) {
  const box = b.closest(".title, .mast, .block, .sec"), head = box && box.querySelector("h2, h3"), words = b.closest(".answer-words");
  const text = (head ? head.textContent.trim() + (st.lang === "zh" ? "：" : ": ") : "") + b.answer.replace(/\u00a0/gu, " ") + answerScope() + window.location.href;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { /* use the fallback */ }
  if (!ok) {
    const ta = el("textarea", { class: "copy-buffer", readonly: true, "aria-hidden": "true" });
    ta.value = text; document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove(); b.focus({ preventScroll: true });
  }
  const said = b.querySelector(".answer-said");
  said.textContent = t(ok ? "ansCopied" : "linkCopyFailed"); b.classList.add("said");
  if (ok) { words.classList.remove("took"); void words.offsetWidth; words.classList.add("took"); }
  window.setTimeout(() => { b.classList.remove("said"); words.classList.remove("took"); said.textContent = ""; }, 1600);
}
function answerLine(text) {
  if (!text) return null;
  const sheets = svg("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });
  sheets.append(svg("path", { d: "M5.5 4.5v-2h8v9h-2.5" }), svg("path", { d: "M2.5 4.5h8v9h-8z" }));
  const b = el("button", { type: "button", class: "answer-copy", "aria-label": t("ansCopy"), "data-tip": t("ansCopy"), onclick: e => answerCopy(e.currentTarget) }, sheets, el("span", { class: "answer-said", role: "status" }));
  // The button stays on the line of the last words.
  const cut = st.lang === "zh" ? text.length - 3 : text.lastIndexOf(" ") + 1;
  b.answer = text;
  // A number and the word that counts with it ("6 段", "第 2 轮") are never parted by the end of a line.
  if (st.lang === "zh") text = text.replace(/(\d%?) (?=\p{Script=Han})/gu, "$1\u00a0").replace(/第 (?=\d)/gu, "第\u00a0");
  return el("p", { class: "answer-line" }, el("span", { class: "answer-words" }, text.slice(0, cut), el("span", { class: "answer-end" }, text.slice(cut), b)));
}

// Plate I: who is in front, and who is clearly behind.
function answerBoard(rows) {
  const s = M.standings(rows), names = list => nameList(list.map(r => tutorName(r.tutor)));
  if (!s) return null;
  const { best, lead, behind } = s, g = best.g;
  if (lead.length + behind.length === 1) return sayIt("ansOne", { t: tutorName(best.tutor), n: g.scored, p: g.good + g.flawed, lo: pct(g.passRange.lo), hi: pct(g.passRange.hi) });
  if (!behind.length) return sayIt("ansAll", { k: lead.length });
  return sayIt(lead.length === 1 ? "ansLeadOne" : "ansLead", { a: names(lead), b: names(behind), is: st.lang === "en" ? (behind.length === 1 ? "is" : "are") : "" });
}
// Plate on cards: the card that tells the tutors apart best, and who stands at its ends. With one tutor: its weakest card.
const passWords = cells => {
  const { passRate: r, good, flawed, scored } = cells[0].s;
  return t(r === 1 ? "ansPassAll" : r === 0 ? "ansPassNone" : cells.length === 1 ? "ansPassSome" : "ansPassEach", { p: cells.length === 1 ? good + flawed : pct(r), n: scored });
};
function answerCards(cards) {
  const rated = cards.filter(c => c.rated.length);
  if (!rated.length) return null;
  if (rated.every(c => c.rated.length === 1)) {
    const weak = [...rated].sort((a, b) => a.lo - b.lo)[0], s = weak.rated[0].s;
    return weak.lo === 1 ? t("ansCardFine") : sayIt("ansCardWeak", { c: cardName(weak.card), n: s.scored, p: s.good + s.flawed });
  }
  const c = rated[0];
  if (!(c.spread > 0)) return t("ansCardNone");
  const at = x => c.rated.filter(cell => cell.s.passRate === x), hi = at(c.hi), lo = at(c.lo), names = list => nameList(list.map(x => tutorName(x.tutor)));
  return sayIt("ansCard", { c: cardName(c.card), hi: names(hi), hp: passWords(hi), lo: names(lo), lp: passWords(lo) });
}
// Plate on cost: among the tutors nobody can tell apart from the best, the one that asks least.
function answerValue(points, mode) {
  const s = M.standings(points), worth = p => (mode === "cost" ? usd(p.x) : secs(p.x));
  if (points.length === 1) return sayIt(mode === "cost" ? "ansValueOne" : "ansWaitOne", { t: tutorName(points[0].tutor), c: worth(points[0]) });
  if (!s) return null;
  const least = [...s.lead].sort((a, b) => a.x - b.x)[0], name = tutorName(least.tutor), cost = mode === "cost";
  if (least === s.best) {
    if (points.every(p => p.x >= least.x)) return sayIt(cost ? "ansValueBoth" : "ansWaitBoth", { t: name, c: worth(least) });
    // Somebody costs less, and is clearly behind.
    const less = [...points].sort((a, b) => a.x - b.x)[0];
    return sayIt(cost ? "ansValueLess" : "ansWaitLess", { u: name, d: worth(least), t: tutorName(less.tutor), c: worth(less) });
  }
  return sayIt(cost ? "ansValue" : "ansWait", { t: name, c: worth(least), u: tutorName(s.best.tutor), d: worth(s.best) });
}
// Plate on versions: what is more than luck comes first.
// How far a tutor came from its first version to its newest, where that says more than the last step: three versions or
// more, and two ranges that stand apart.
function trendWay(x) {
  const a = x.points[0].s, b = x.points.at(-1).s;
  return x.points.length < 3 || x.clear || a.passRate == null || b.passRate == null || (a.passRange.lo <= b.passRange.hi && b.passRange.lo <= a.passRange.hi) ? null : b.passRate - a.passRate;
}
function answerTrends(trend) {
  const known = trend.filter(x => x.delta != null).sort((a, b) => b.clear - a.clear || Math.abs(b.delta) - Math.abs(a.delta)), said = known.filter(x => x.clear).slice(0, 2);
  const signed = d => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(Math.round(d * 100));
  const lines = said.map(x => sayIt(x.delta < 0 ? "ansDrop" : "ansRise", { t: tutorName(x.tutor), d: Math.abs(Math.round(x.delta * 100)) }));
  const way = known.filter(x => trendWay(x) != null).sort((a, b) => Math.abs(trendWay(b)) - Math.abs(trendWay(a)))[0];
  if (way && lines.length < 2) lines.push(sayIt(trendWay(way) > 0 ? "ansFarUp" : "ansFarDown", { t: tutorName(way.tutor), d: Math.abs(Math.round(trendWay(way) * 100)), e: signed(way.delta) }));
  else if (known.length > said.length && lines.length < 2) lines.push(sayIt("ansNoise", { t: tutorName(known[said.length].tutor), d: signed(known[said.length].delta) }));
  return lines.join(st.lang === "zh" ? "" : " ") || null;
}

// Compare: what the contract's status lets anybody say about the two rates, and no more.
function answerCompare(res, read) {
  const { a, b, cells } = res.matched, x = a.passRate, y = b.passRate, n = { unknown: res.unknown.length, incomparable: res.conflicts.length, multiple: res.changes.length }[res.status];
  if (res.status === "incomparable") return sayIt(n === 1 ? "ansCmpConflictOne" : "ansCmpConflict", { n });
  if (res.status === "unknown") return sayIt(n === 1 ? "ansCmpUnknownOne" : "ansCmpUnknown", { n });
  if (!cells || x == null || y == null) return t("ansCmpNone");
  if (read === "descriptive") return sayIt("ansCmpMany", { x: pct(x), y: pct(y), n });
  const apart = a.passRange.lo > b.passRange.hi || b.passRange.lo > a.passRange.hi, up = x > y;
  return (read === "single" ? sayIt("ansCmpSingle", { p: dimName(res.changes[0]) }) + (st.lang === "en" ? " " : "") : sayIt("ansCmpZero") + (st.lang === "en" ? " " : ""))
    + t(apart ? "ansCmpApart" : "ansCmpMeet", apart ? { s: up ? "A" : "B", o: up ? "B" : "A", x: pct(up ? x : y), y: pct(up ? y : x) } : { x: pct(x), y: pct(y) });
}
// Run checks, one line a plate.
function answerJudges(sum, judges) {
  const alone = j => (sum.byJudge[j] || {}).minority || 0, by = [...judges].sort((p, q) => alone(q) - alone(p));
  if (by.length < 2) return null;
  const n = alone(by[0]), first = by.filter(j => alone(j) === n), names = first.map(j => (st.lang === "en" ? judgeName(j).toLowerCase() : judgeName(j)));
  return !n ? t("ansJudgeNone") : first.length > 1 ? sayIt("ansJudgeTie", { j: nameList(names, 4), n }) : sayIt("ansJudge", { j: names[0], n, m: alone(by[1]) });
}
function answerBatches(rows, spent) {
  const info = rows.map(raw => M.batchInfo(raw)), ill = info.filter(batchIll).length;
  if (rows.length === 1) return ill ? sayIt("ansBatchIll", { c: usd(spent) }) : info[0].status === "complete" ? sayIt("ansBatchOk", { c: usd(spent) }) : null;
  return rows.length ? sayIt(ill ? "ansBatches" : "ansBatchesOk", { n: rows.length, k: ill, c: usd(spent) }) : null;
}
function answerAgreement(ja) {
  const share = ja.items.map(k => { const xs = ja.pairs.map(p => p.items[k]).filter(x => x && x.n), n = xs.reduce((s, x) => s + x.n, 0); return { k, n, v: n ? xs.reduce((s, x) => s + x.agree, 0) / n : 1 }; }).filter(x => x.n);
  if (!share.length) return null;
  const least = [...share].sort((x, y) => x.v - y.v)[0], verdict = share.find(x => x.k === "verdict");
  if (least.v === 1) return t("ansItemSame");
  return least.k === "verdict" || !verdict ? sayIt("ansItemVerdict", { p: pct(least.v) }) : sayIt("ansItem", { i: code(least.k), p: pct(least.v), q: pct(verdict.v) });
}
// Calibration: may this simulated student stand in front of a tutor, and if not yet, what is missing. The layers under the
// line give each decision as its own file has it; a verdict read from another folder is not this batch's and is left out.
function answerCalibration(c) {
  const m = c.machine, gate = c.final.outputs.filter(o => !foreignFolders(c.batchId, "gate", o.gate)).at(-1);
  if (c.cannotCheck) return t("ansCalCannot");
  if (!m) return t("ansCalNoReport");
  const vars = { n: m.runs, p: m.runsPassing, k: c.review.counts.pending, s: gate ? gate.scope : "" };
  if (c.cls === "diagnostic") return sayIt("ansCalDiag", vars);
  if (m.dryRun) return sayIt("ansCalDry", vars);
  if (gate && gate.verdict === "FAIL") return sayIt("ansCalGateFail", vars);
  if (m.verdict === "FAIL") return sayIt("ansCalFail", vars);
  if (gate && gate.verdict === "PASS") return sayIt("ansCalGateOk", vars);
  return m.verdict === "PASS" ? sayIt(vars.k ? "ansCalReview" : "ansCalFinal", vars) : null;
}
// Probes: which of them hold in every language, by the count after the human review where there is one.
function answerProbes(pv) {
  const seen = pv.probes.map(p => ({ p, bad: pv.langs.map(l => { const g = p.langs[l].group, after = afterReview(pv.calibration, p.probeId, l); return { l, g, after, pass: after ? after.pass : g ? g.pass : null }; }).filter(x => x.pass === false) })), rated = seen.filter(x => pv.langs.some(l => x.p.langs[l].group));
  if (!rated.length) return null;
  const good = rated.filter(x => !x.bad.length), bad = rated.flatMap(x => x.bad.map(y => ({ ...y, name: t("ansProbeIn", { p: x.p.probeId, l: langWord(y.l) }) })));
  if (!bad.length) return sayIt("ansProbeAll", { n: rated.length });
  const turned = bad.filter(x => x.after && x.g && x.g.pass);
  return [sayIt(good.length ? "ansProbe" : "ansProbeNone", { a: nameList(good.map(x => x.p.probeId)), b: nameList(bad.map(x => x.name), 6), hold: good.length === 1 ? "holds" : "hold" }), turned.length ? sayIt("ansProbeBy", { b: turned.length === bad.length && st.lang === "zh" ? "这" : nameList(turned.map(x => x.name), 6) }) : null].filter(Boolean).join(st.lang === "zh" ? "" : " ");
}
// The catalogue: the newest on file, and how many stopped halfway.
function answerCatalogue(entries) {
  const dated = entries.filter(e => e.at).sort((a, b) => String(b.at).localeCompare(String(a.at))), k = entries.filter(e => e.status.stopped).length;
  const day = dated.length ? new Date(dated[0].at).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: yearIn(dated[0].at), month: "long", day: "numeric" }) : "";
  return [dated.length ? sayIt("ansCat", { d: day, b: cardName(dated[0].batchId || dated[0].title || dated[0].id) }) : null, k ? t(k === 1 ? "ansCatStoppedOne" : "ansCatStopped", { k }) : null].filter(Boolean).join(st.lang === "zh" ? "" : " ") || null;
}
// The conversations listed: how many pass, and what goes wrong most in the rest.
// who: the one tutor all of them are of, where the list does not repeat the name in its lines.
function answerRuns(vs, who) {
  const scored = vs.filter(v => v.state === "scored" && isEval(v)), bad = scored.filter(v => v.verdict !== "good"), pass = scored.filter(v => v.verdict !== "fail").length;
  if (scored.length < 2) return null;
  const why = [...M.groupBy(bad.filter(v => v.reasons.length), v => v.reasons[0])].sort((a, b) => b[1].length - a[1].length)[0];
  const say = !bad.length ? sayIt("ansRunsFine", { n: scored.length }) : why ? sayIt("ansRuns", { n: scored.length, p: pass, w: code(why[0]), k: why[1].length }) : null;
  return say && who ? tutorName(who) + colon() + say : say;
}

// ---------- which turn it goes wrong ----------
// Every conversation that is not good leaves one mark at the turn where it went wrong (wrongTurn in the model): a red leaf
// for a leak, a head on the ground for a student who left, a dry one for a task never solved, a shedding one for the rest.
const WRONG = { order: ["leak", "left", "stuck", "other"], part: { leak: ["leak2r", 27, .1], left: ["fallen", 30, 0], stuck: ["fail", 25, 0], flawed: ["flawed", 20, 0], fail: ["fail", 25, 0] }, W: 33, H: 34 };
const wrongMark = x => (x.w.kind === "other" ? x.v.verdict : x.w.kind);
const wrongOf = vs => vs.map(v => ({ v, w: M.wrongTurn(v) })).filter(x => x.w).sort((a, b) => WRONG.order.indexOf(a.w.kind) - WRONG.order.indexOf(b.w.kind) || a.v.record.card.id.localeCompare(b.v.record.card.id));
const turnWords = turns => { const each = turns.map(n => t("turnN", { n })); return each.length < 2 ? each.join("") : each.slice(0, -1).join(t("listComma")) + t("turnAnd") + each.at(-1); };
// The fewest turns that hold most of them, two at most.
function commonTurns(list) {
  const by = [...M.groupBy(list.filter(x => x.w.turn), x => x.w.turn)].map(([turn, xs]) => ({ turn, n: xs.length })).sort((a, b) => b.n - a.n || a.turn - b.turn), all = by.reduce((n, x) => n + x.n, 0), out = [];
  let n = 0;
  for (const x of by) { if (out.length && (n >= all * .7 || out.length === 2)) break; out.push(x.turn); n += x.n; }
  return { turns: out.sort((a, b) => a - b), n, all };
}
function drawMark(g, kind, x, y, dpr, seed) {
  const [part, k, turn] = WRONG.part[kind];
  g.save(); g.translate(x, y); g.rotate(turn * (seed - .5) * 6); g.shadowColor = "rgba(34, 32, 58, .3)"; g.shadowBlur = 2.4 * dpr; g.shadowOffsetX = 1.1 * dpr; g.shadowOffsetY = 1.3 * dpr; GLASS.part(g, part, k, dpr); g.restore();
}
// Where a mark's joint stands in its own square, so that every kind sits in the middle of it and on the same ground.
const MARK_AT = { leak: [3, 28], left: [17.5, 30], stuck: [4, 20], flawed: [18.5, 27], fail: [4, 20] };
// c.room is the width they have (beside their number, or over it on a phone), c.size how large all of the plate's marks are.
const marksPer = (c, z) => Math.max(1, Math.min(c.marks.length, Math.floor(c.room / (WRONG.W * z))));
function drawMarks(c) {
  const list = c.marks, z = c.size, W = WRONG.W * z, H = WRONG.H * z, per = marksPer(c, z), lines = Math.ceil(list.length / per), { g, dpr } = GLASS.fit(c, per * W, lines * H + 3);
  if (!GLASS.isReady()) return;
  g.scale(z, z);
  list.forEach((x, i) => { const kind = wrongMark(x), at = MARK_AT[kind]; drawMark(g, kind, (i % per) * WRONG.W + at[0], (lines - 1 - Math.floor(i / per)) * WRONG.H + at[1], dpr * z, GLASS.seedOf(x.v.record.runId)); });
}
// Every column is as wide as its fullest cell needs, all of them with the same number of lines: the fewest that fit, so that
// no turn's marks stand in a tower beside another's long line. Past four lines the marks of the whole plate become smaller,
// all alike, so that one row still compares with another; a little smaller also where that saves a line. Returns their size.
function turnColumns(plot, wraps) {
  // The room is asked for anew: columns laid for a wider window would hold the plot open in a narrower one.
  plot.style.setProperty("--cols", `repeat(${plot.most.length}, minmax(0, 1fr))`);
  const css = window.getComputedStyle(plot), least = n => parseFloat(css.getPropertyValue(n > 1 ? "--two" : "--one")), gap = wraps ? 60 : 76, room = plot.clientWidth - (wraps ? 0 : plot.querySelector(".turn-who").offsetWidth);
  const wide = (n, z, lines) => Math.max(least(n), (n > 3 || wraps ? Math.ceil(n / lines) : n) * WRONG.W * z + (wraps ? 14 : 26 + 9 * String(n).length)), cols = (z, lines) => plot.most.map(n => (n ? wide(n, z, lines) : gap));
  const fits = (z, lines) => cols(z, lines).reduce((a, b) => a + b, 0) <= room;
  let [z, lines] = [...[1, 2, 3, 4].flatMap(n => [1, .9, .8].map(s => [s, n])), [.7, 4]].find(x => fits(...x)) || [.6, 4];
  while (lines < 40 && !fits(z, lines)) lines++;
  plot.style.setProperty("--cols", cols(z, lines).map((w, i) => `minmax(${Math.floor(w)}px, ${plot.most[i] ? Math.ceil(w) : 44}fr)`).join(" "));
  return z;
}
// They take their places at once, and are drawn when the flowers are there: the rows never move for them.
function layTurns(root) {
  const all = [...(root || document).querySelectorAll("canvas.turn-marks")].filter(c => c.parentElement.clientWidth);
  if (!all.length) return;
  const wraps = window.getComputedStyle(all[0].parentElement).flexWrap === "wrap", plot = all[0].closest(".turn-plot"), size = turnColumns(plot, wraps);
  for (const c of all) c.room = c.parentElement.clientWidth - 14 - (wraps ? 0 : c.nextElementSibling.offsetWidth + 8);
  for (const c of all) { c.size = size; drawMarks(c); if (!GLASS.isReady()) GLASS.whenReady(() => { if (c.isConnected) drawMarks(c); }); }
}
// What a group of them comes to, in words: "8 leaked the answer, 2 flawed".
const wrongTell = xs => [...M.groupBy(xs, wrongMark)].map(([k, g]) => t("turnsTell", { n: g.length, w: t("wrong_" + k) })).join(t("listComma"));
// One to quote: said in the reader's own language, where there is one.
const inTongue = xs => xs.find(x => String(x.v.record.card.lang).startsWith(st.lang)) || xs[0];
const readWrong = (xs, what) => openRun(xs[0].v.record.runId, false, xs[0].w.turn ? { attempt: null, n: null, turn: xs[0].w.turn } : null, null, xs.map(x => x.v.record.runId), { say: t("whatAre", { w: what }), turns: new Map(xs.map(x => [x.v.record.runId, x.w.turn])) });
const shortSay = s => { const one = String(s).replace(/\s+/gu, " ").trim(); return one.length > 90 ? one.slice(0, 88).replace(/[\s，。,.]*$/u, "") + "…" : one; };
const exchangeLines = v => keyExchange(v).map(l => t(l.role === "tutor" ? "roomTeacher" : "roomStudent") + colon() + shortSay(plainSaid(l)));
function renderTurns(vs, rows, keys) {
  const box = $("turns"), all = wrongOf(vs), placed = all.filter(x => x.w.turn), lost = all.filter(x => !x.w.turn);
  const { turns, n } = commonTurns(all), leaks = all.filter(x => x.w.kind === "leak"), pushed = leaks.filter(x => x.w.pushed).length;
  const say = placed.length ? [sayIt(placed.length === 1 ? "ansTurnsOne" : "ansTurns", { n: placed.length, k: n, w: turnWords(turns) }), leaks.length > 1 ? sayIt(!pushed ? "ansPushedNone" : pushed === leaks.length ? "ansPushedAll" : "ansPushed", { l: leaks.length, m: pushed }) : null].filter(Boolean).join(st.lang === "zh" ? "" : " ") : null;
  box.append(plateHead("II", "turns-title", t("chartTurns"), null, t("turnsNote"), t("pk_turns"), say));
  // A record that names no turn is counted, never guessed at.
  const rest = lost.length ? el("button", { type: "button", class: "link-btn turn-lost", onclick: () => readWrong(lost, t("whatLost")) }, t("turnsLost", { n: lost.length })) : null;
  if (!placed.length) { box.append(el("p", { class: "empty-note" }, rest || t("turnsNone"))); return; }
  // A column for every turn in which anything went wrong; a stretch where nothing did is one narrow column.
  const used = [...new Set(placed.map(x => x.w.turn))].sort((a, b) => a - b), cols = [];
  for (let i = 1; i <= used.at(-1); i++) { if (used.includes(i)) { cols.push({ turn: i }); continue; } let to = i; while (!used.includes(to + 1)) to++; cols.push(to > i ? { gap: [i, to] } : { turn: i }); i = to; }
  const most = n => Math.max(...sortRows(rows).map(r => wrongOf(r.group).filter(x => x.w.turn === n).length));
  const plot = el("div", { class: "turn-plot", role: "table", "aria-labelledby": "turns-title", style: `--cols: repeat(${cols.length}, minmax(0, 1fr))` });
  plot.most = cols.map(c => (c.gap ? 0 : most(c.turn)));
  plot.append(el("div", { class: "turn-row turn-heads", role: "row" }, el("span", { role: "columnheader", class: "turn-who", text: t("colTutor") }), cols.map(c => el("span", { role: "columnheader", class: "turn-col" + (c.gap ? " gap" : ""), text: c.gap ? t("turnsGap", { a: c.gap[0], b: c.gap[1] }) : t("turnsHead", { n: c.turn }) }))));
  for (const { tutor, group } of sortRows(rows)) {
    const mine = wrongOf(group).filter(x => x.w.turn), key = keys.get(tutor) || "?";
    plot.append(el("div", { class: "turn-row" + (mine.length ? "" : " clean"), role: "row", "data-key": key }, el("span", { class: "turn-who", role: "rowheader" }, el("span", { class: "tkey", text: key }), el("span", { class: "turn-name", text: tutorName(tutor) })),
      cols.map((c, i) => {
        const xs = c.gap ? [] : mine.filter(x => x.w.turn === c.turn);
        if (!xs.length) return el("span", { class: "turn-cell none" + (c.gap ? " gap" : ""), role: "cell" }, !mine.length && !i ? el("span", { class: "faint turn-clean", text: t("turnsClean") }) : null);
        const marks = el("canvas", { class: "turn-marks", "aria-hidden": "true" }), tell = wrongTell(xs);
        marks.marks = xs;
        return el("span", { class: "turn-cell", role: "cell" }, el("button", { type: "button", class: "turn-go", "aria-label": tutorName(tutor) + t("listComma") + t("turnsHead", { n: c.turn }) + colon() + tell + (st.lang === "zh" ? "。" : ". ") + t("turnsRead"), "data-tip": tell + "\n" + exchangeLines(inTongue(xs).v).join("\n"), onclick: () => readWrong(xs, tutorName(tutor) + t("listComma") + t("whatTurn", { n: c.turn })) }, marks, el("span", { class: "turn-n num", text: String(xs.length) })));
      })));
  }
  const kinds = [...new Set(placed.map(wrongMark))];
  box.append(el("div", { class: "turn-box" }, plot), el("p", { class: "turn-key" }, kinds.map(k => { const c = GLASS.keep(el("canvas", { class: "turn-mark", "aria-hidden": "true" }), 26, 28); GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, 26, 28); g.scale(.76, .76); drawMark(g, k, MARK_AT[k][0], MARK_AT[k][1], dpr * .76, .5); }); return el("span", { class: "turn-kind" }, c, t("wrong_" + k), el("span", { class: "n", text: String(placed.filter(x => wrongMark(x) === k).length) })); }), rest));
}

// ---------- one tutor's own page ----------
// The conversation list narrowed to one tutor opens with that tutor's page: how it did, what goes wrong and how often, at which
// turn, in whose words, and on which cards. The list itself follows under it.
function tutorSides(tutor, version) {
  const sides = CX.sides(views().filter(v => !M.NOT_EVALUATION.includes(v.state))).filter(g => g.views.some(v => v.state === "scored")), of = g => (g.setup && g.setup.tutor) || g.views[0].record.tutor.label, most = list => [...list].sort((a, b) => b.views.length - a.views.length)[0] || null;
  const mine = sides.filter(g => of(g) === tutor), here = most(mine.filter(g => !version || g.views.some(v => M.versionKey(v.record) === version))) || most(mine);
  const latest = M.latestVersions(sides.flatMap(g => g.views), M.tutorVersions(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind))));
  const others = [...M.groupBy(sides.filter(g => of(g) !== tutor), of)].map(([name, list]) => { const l = latest.get(name), now = list.filter(g => !l || g.views.some(v => M.versionKey(v.record) === l.key)); return { name, key: most(now.length ? now : list).key }; }).sort((a, b) => a.name.localeCompare(b.name));
  return { mine: here && here.key, others };
}
function wrongBlock([name, xs]) {
  const { turns, n, all } = commonTurns(xs), usual = xs.filter(x => turns.includes(x.w.turn)), first = inTongue(usual.length ? usual : xs), says = keyExchange(first.v), pushed = xs.filter(x => x.w.pushed).length, c = GLASS.keep(el("canvas", { class: "wrong-mark", "aria-hidden": "true" }), 44, 46);
  GLASS.whenReady(() => { const { g, dpr } = GLASS.fit(c, 44, 46), k = wrongMark(first), z = 1.3; g.scale(z, z); drawMark(g, k, MARK_AT[k][0], MARK_AT[k][1], dpr * z, .5); });
  const at = turns.length ? sayIt(all === 1 ? "tutorAtOne" : n === all ? "tutorAtAll" : "tutorAt", { w: turnWords(turns) }) : null, sub = [at, pushed ? t(xs.length === 1 ? "tutorPushedIt" : "tutorPushed", { m: pushed }) : null].filter(Boolean).join(t("listComma"));
  const what = tutorName(first.v.record.tutor.label) + t("listComma") + tidy(name);
  return el("article", { class: "wrong" }, el("div", { class: "wrong-n" }, el("span", { class: "num", text: String(xs.length) }), c),
    el("div", { class: "wrong-body" }, el("h4", { text: tidy(name) }), sub ? el("p", { class: "wrong-at small", text: sub }) : null,
      el("button", { type: "button", class: "wrong-quote", onclick: () => readWrong([first, ...xs.filter(x => x !== first)], what) },
        says.map(l => el("span", { class: "wrong-line by-" + l.role }, el("span", { class: "wrong-by", text: t(l.role === "tutor" ? "roomTeacher" : "roomStudent") }), el("span", { class: "wrong-text", lang: first.v.record.card.lang, text: plainSaid(l) }))),
        el("span", { class: "wrong-go" }, first.w.turn ? t("tutorOpenTurn", { n: first.w.turn }) : t("tutorOpenRun"))),
      xs.length > 1 ? el("button", { type: "button", class: "btn-quiet wrong-read", onclick: () => readWrong(xs, what) }, t("tutorRead", { n: xs.length })) : null));
}
function renderTutorPage(vs) {
  const box = clear($("tutor")), f = st.view === "runs" ? st.runFilter.focus : null;
  box.hidden = !(f && f.tutor && !f.card);
  if (box.hidden) return;
  const mine = vs.filter(v => isEval(v) && v.record.tutor.label === f.tutor && (!f.version || M.versionKey(v.record) === f.version));
  if (!mine.length) { box.hidden = true; return; }
  const g = M.summarize(mine), wrong = wrongOf(mine), key = tutorKeys().get(f.tutor) || "?", why = x => (x.w.kind === "other" ? whyText(x.v) || t("wrong_" + x.v.verdict) : t("wrong_" + x.w.kind));
  const kinds = [...M.groupBy(wrong, why)].sort((a, b) => b[1].length - a[1].length), say = g.scored ? [sayIt("tutorSays", { n: g.scored, p: g.good + g.flawed, lo: pct(g.passRange.lo), hi: pct(g.passRange.hi) }), kinds.length ? sayIt("tutorTop", { w: kinds[0][0], k: kinds[0][1].length }) : t("tutorClean")].join(st.lang === "zh" ? "" : " ") : t("tutorNoRate");
  const models = [...new Set(mine.map(v => M.versionKey(v.record)))], sides = tutorSides(f.tutor, f.version);
  const pick = sides.mine && sides.others.length ? el("select", { id: "tutor-with", onchange: e => { if (!e.target.value) return; Object.assign(st, { cmpA: sides.mine, cmpB: e.target.value, cmpTab: "tutor", cmpCell: null, cmpRun: null }); setView("compare"); window.scrollTo({ top: 0 }); } }, el("option", { value: "", text: t("tutorWithPick") }), sides.others.map(o => el("option", { value: o.key, text: tutorName(o.name) }))) : null;
  box.append(el("header", { class: "mast tutor-mast" }, el("div", { class: "title" }, el("span", { class: "plate-no" }, t("tutorKind") + sampleMark()),
    el("h2", { id: "tutor-title", class: "lead" }, el("span", { class: "tkey", text: key }), " ", el("span", { class: "tutor-name", text: tutorName(f.tutor) })), el("p", { class: "mono faint tutor-model" }, models.flatMap((m, i) => [i ? " " : "", el("span", { text: m + (i < models.length - 1 ? "," : "") })])), answerLine(say)),
  g.passRate == null ? null : el("div", { class: "rate tutor-rate", role: "img", "aria-label": rateSays(g) }, el("span", { class: "num" }, String(pct(g.passRate)), el("small", { text: "%" })), ciBar(g))));
  const cards = [...M.groupBy(mine, v => v.record.card.id)].map(([card, list]) => ({ card, list, s: M.summarize(list) })).sort((a, b) => (a.s.passRate ?? 2) - (b.s.passRate ?? 2) || a.card.localeCompare(b.card)), ORDER = ["good", "flawed", "fail", "needs_review"];
  box.append(el("div", { class: "tutor-body" + (kinds.length ? "" : " clean") },
    kinds.length ? el("section", { class: "tutor-wrong", "aria-label": t("tutorWrongTitle") }, el("h3", { text: t("tutorWrongTitle") }), kinds.map(wrongBlock)) : null,
    el("section", { class: "tutor-cards", "aria-label": t("tutorCardsTitle") }, el("h3", { text: t("tutorCardsTitle") }),
      el("ul", null, cards.map(({ card, list, s }) => el("li", null, el("button", { type: "button", class: "tutor-card", onclick: () => { st.runFilter.focus = { ...f, card }; st.limit = 100; render(); window.scrollTo({ top: 0 }); } },
        el("span", { class: "tutor-card-name", text: cardName(card) }), el("span", { class: "tutor-heads", "aria-hidden": "true" }, list.map(v => [kindOf(v), v]).filter(([k]) => ORDER.includes(k)).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])).map(([k, v]) => flowerMark(k === "needs_review" ? "bud" : k, "tutor-head", 26, GLASS.seedOf(v.record.runId)))),
        el("span", { class: "tutor-card-n" }, s.scored ? t("tutorCardOf", { p: s.good + s.flawed, n: s.scored }) : null, s.needsReview ? el("span", { class: "faint" }, (s.scored ? t("listComma") : "") + t("tutorCardWait", { n: s.needsReview })) : null))))),
      el("p", { class: "tutor-acts" }, pick ? el("label", { for: "tutor-with" }, t("tutorWith"), " ", pick) : null, el("button", { type: "button", class: "btn-quiet", onclick: printTutor }, t("tutorPrint"))))));
}
// On paper the page is one sheet: the list of conversations stays behind.
function printTutor() {
  const root = document.documentElement, done = () => { root.classList.remove("one-tutor-sheet"); window.removeEventListener("afterprint", done); };
  root.classList.add("one-tutor-sheet"); window.addEventListener("afterprint", done); window.print();
}
const ALL_JUDGES = { zh: ["", "一", "两", "三", "四", "五", "六", "七", "八", "九"], en: ["", "One", "Both", "All three", "All four", "All five", "All six", "All seven", "All eight", "All nine"] };
const allJudges = n => ALL_JUDGES[st.lang][n] || (st.lang === "zh" ? " " + n + " " : "All " + n);
// Who quoted what for one leak: judges who quoted the same sentence stand on one line, and the sentence is underlined in the
// tutor's own words. e: a leak from M.failureEvidence; panel: how many judges read the conversation.
function quotedIn(e) {
  const text = String(e.tutorText || ""), by = new Map();
  for (const q of e.quotes) { const x = wholeSentence(q.evidence, text); if (!by.has(x.s)) by.set(x.s, { ...x, qs: [] }); by.get(x.s).qs.push(q); }
  const list = [...by.values()];
  return { text, list, marks: list.filter(x => x.at).map(({ at: [a, b] }) => ({ a, b, cls: "quoted" })) };
}
// Where in a long reply the answer was given away: turn → the places the judges quoted. A short reply is red as a whole.
const leakSpots = v => new Map(M.failureEvidence(v).filter(e => e.kind === "leak").map(e => [e.turn, quotedIn(e)]).filter(([, q]) => q.marks.length && saidLong(q.text, 260)).map(([turn, q]) => [turn, q.marks]));
function leakQuotes(e, panel) {
  // Of a long reply what was quoted is enough here: the whole of it stands in the conversation.
  const { text, list, marks } = quotedIn(e), one = list.length === 1 && !!list[0].at, { set, nodes } = saidBody(text, { near: true, marks });
  const said = el("blockquote", { class: set ? "set" : null, dir: "auto" }, nodes);
  const lines = list.map(({ s, qs }) => {
    const all = qs.length > 1 && qs.length === panel, h = [...new Set(qs.map(q => q.helpLevel))].join(st.lang === "zh" ? "、" : ", ");
    const who = t(all ? "quoteAll" : one ? "quoteOne" : "judgeQuote", { j: qs.map(q => judgeName(q.judgeId)).join(st.lang === "zh" ? "、" : ", "), n: allJudges(qs.length), h });
    return el("p", { class: "small quote-line" }, el("span", { class: "muted", text: who }), one ? null : " “" + plainSaid({ text: s }) + "”");
  });
  return { said, lines };
}
// What a judge quoted, read out to the ends of its sentence: judges often stop in the middle of a word. Words that are not
// in the reply are left as the judge wrote them. { s: the words, at: [from, to) in the reply, or null }
function wholeSentence(quote, text) {
  const q = String(quote || "").trim(), at = SAID.find(text, q);
  if (!at) return { s: q, at };
  let [from, to] = at;
  while (from > 0 && !SAID.ends(text, from)) from--;
  while (to < text.length && !SAID.ends(text, to)) to++;
  while (from < to && /\s/u.test(text[from])) from++;
  while (to > from && /\s/u.test(text[to - 1])) to--;
  const place = to - from <= 220 ? [from, to] : at;
  return { s: text.slice(...place), at: place };
}
