// Observatory, part 3 of 24: The Quota view: what each provider has left, where the money went, readings against the estimate.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, barSlip, colon, el, fmtInt, foldRest, plateHead, railMark, render, setView, sortable, st, svg, t, tOr, when,
  whenShort, yearIn */
/* exported quotaChip, renderQuota */

// ---------- Quota ----------
// Three plates: what each provider has left (a shelf of bottles, least first, and one bottle's detail), where the money went since each
// provider's 100% point, and how each new reading compared with the estimate. All amounts in dollars.
const QDAYS = 21;
const money = x => (x == null ? "—" : (x < -0.005 ? "−$" : "$") + Math.abs(x).toFixed(2));
const moneySigned = x => (x == null ? "—" : (x < -0.005 ? "−" : x > 0.005 ? "+" : "") + "$" + Math.abs(x).toFixed(2));
const nativeMoney = (x, cur) => (x == null ? "—" : (x < -0.005 ? "−" : "") + (cur === "CNY" ? "¥" : cur === "EUR" ? "€" : "$") + Math.abs(x).toFixed(2));
const pname = id => { const p = globalThis.PremiumQuota.providerOf(id); return p ? p.name : id; };
const dayText = ms => new Date(ms).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: yearIn(ms), month: "short", day: "numeric" });
const listText = xs => xs.join(st.lang === "zh" ? "、" : ", ");
const pctWord = x => Math.max(0, Math.round(x * 100)) + "%";
const qErr = e => tOr("qErr_" + e, e);

// A provider under 20%, prepaid credit about to expire, a reading gone stale: the first in a few words in the page bar, on
// every view, the others in its hover.
function quotaChip() {
  const q = st.dataset ? st.q : null;
  if (!q || !q.alerts.length) return null;
  const say = a => {
    const p = pname(a.provider);
    if (a.kind === "red" || a.kind === "warn") return t(a.kind === "red" ? "qaRed" : "qaWarn", { p, pct: a.pct == null ? "0%" : pctWord(a.pct), usd: money(a.estUsd) });
    if (a.kind === "expiring") return t("qaExpiring", { p, usd: money(a.usd), date: dayText(a.expires) });
    if (a.kind === "expired") return t("qaExpired", { p, date: dayText(a.expires) });
    return t("qaStale", { p, d: a.days });
  };
  const words = q.alerts.map(say), n = words.length, go = a => { st.qPick = a.provider; setView("quota"); window.scrollTo({ top: 0 }); };
  const chip = el("button", { type: "button", class: "st-chip stays quota" + (q.alerts.some(a => a.kind === "red") ? " red" : ""),
    "aria-label": [t("qaLead") + colon() + words[0], ...words.slice(1), t("qaOpen")].join(". "), onclick: n > 1 ? null : () => go(q.alerts[0]) },
  el("span", { class: "chip-l", text: words[0] + (n > 1 ? t("qaMore", { n: n - 1 }) : "") }), el("span", { class: "chip-m", text: words[0].replace(/\s*[（(].*$/u, "") }), el("span", { class: "chip-s", text: t("qaShort", { n }) }), el("span", { class: "chip-x" }, railMark("quota"), fmtInt(n)));
  // More than one: a press lays them out, a line each, and each line goes to its own account.
  if (n > 1) barSlip(chip, () => q.alerts.map((a, i) => el("button", { type: "button", class: "slip-item slip-line" + (a.kind === "red" ? " red" : ""), onclick: () => go(a) }, el("span", { text: words[i] }), el("span", { class: "slip-way", text: t("qaSee") }))));
  return chip;
}

function renderQuota() {
  const q = st.q;
  if (!q) return;
  renderQuotaNow(q); renderQuotaWhere(q); renderQuotaCheck(q);
}
// The key to the water line: reading dot, dashed estimate, top-up rise. The 20% mark says so itself.
function waterKey() {
  const item = (draw, label) => { const s = svg("svg", { class: "qkey-mark", viewBox: "0 0 22 14", "aria-hidden": "true" }); draw(s); return el("span", null, s, label); };
  return el("div", { class: "qkey" },
    item(s => s.append(svg("path", { class: "dot", d: "M11 7 h.01" })), t("qKeyReading")),
    item(s => s.append(svg("path", { class: "est", d: "M1 4 H21" })), t("qKeyEst")),
    item(s => s.append(svg("path", { class: "jump", d: "M11 13 V1" })), t("qKeyTopup")));
}
function waterLine(line, dots, rises, base, dom, tip) {
  const W = 240, H = 110, PAD = 8;
  if (!line.length || base == null) return null;
  const box = el("div", { class: "qchart", "data-tip": tip });
  // The level at the left edge, then every move inside the window.
  let v0 = null;
  for (const x of line) { if (x.t <= dom.from) v0 = x.v; else break; }
  const inside = line.filter(x => x.t > dom.from);
  const pts = (v0 == null ? [] : [{ t: dom.from, v: v0 }]).concat(inside);
  if (!pts.length) return null;
  const vs = pts.map(p => p.v);
  const hi = Math.max(base, ...vs), lo = Math.min(0, ...vs);
  const X = tm => ((tm - dom.from) / (dom.to - dom.from)) * W;
  const Y = v => PAD + (1 - (v - lo) / (hi - lo || 1)) * (H - 2 * PAD);
  const s = svg("svg", { class: "qline", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  s.append(svg("line", { class: "zero", x1: 0, x2: W, y1: Y(0), y2: Y(0) }));
  s.append(svg("line", { class: "lvl", x1: 0, x2: W, y1: Y(base * 0.2), y2: Y(base * 0.2) }));
  box.append(el("span", { class: "lvl-n", "aria-hidden": "true", style: "top:" + (Y(base * 0.2) / H * 100).toFixed(2) + "%", text: "20%" }));
  const run = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + " " + Y(p.v).toFixed(2)).join(" ");
  s.append(svg("path", { class: "deep", d: run + `V${Y(0).toFixed(2)}H${X(pts[0].t).toFixed(2)}Z` }), svg("path", { class: "est", d: run }));
  // A top-up, and a reading that looks like an unrecorded one, rise as a solid line.
  for (const u of rises) if (u.t > dom.from) s.append(svg("path", { class: "jump", d: `M${X(u.t).toFixed(2)} ${Y(u.from).toFixed(2)} V${Y(u.to).toFixed(2)}` }));
  for (const d of dots) if (d.t > dom.from) s.append(svg("path", { class: "dot", d: `M${X(d.t).toFixed(2)} ${Y(d.v).toFixed(2)} h.01` }));
  box.append(s);
  return box;
}
function ageText(p, asOf) {
  if (p.lastAnchor == null) return "";
  const h = Math.max(0, (asOf - p.lastAnchor) / 3600000), read = p.lastReading && p.lastReading.at === p.lastAnchor;
  if (read && h < 1) return t("qAgeNow");
  if (h < 24) return t(read ? "qAgeHours" : "qAgeTopupHours", { h: Math.max(1, Math.floor(h)) });
  const d = Math.floor(h / 24);
  return t((read ? "qAgeDays" : "qAgeTopupDays") + (d === 1 ? "1" : ""), { d });
}
function quotaNotes(p) {
  const out = [];
  if (p.state === "red") out.push(["red", p.estUsd <= 0 ? t("qnEmpty") : t("qnRed")]);
  else if (p.state === "warn") out.push(["warn", t("qnWarn")]);
  if (p.flags.includes("stale")) out.push(["stale", t("qnStale", { d: Math.floor(p.ageDays) })]);
  for (const x of p.expiring) out.push(["expiring", t(x.expired ? "qnExpired" : "qnExpiring", { a: money(x.leftUsd), date: dayText(x.expires), n: x.daysLeft })]);
  if (p.feed && !p.feed.ok) out.push(["fetch", t("qnFetch", { e: qErr(p.feed.error) })]);
  if (p.state === "none") out.push(["none", t("qnNone", { s: money(p.spentSinceUsd) })]);
  if (p.estimatedCalls) out.push(["est", t("qnEstimated", { n: p.estimatedCalls })]);
  return out.length ? el("div", { class: "qnotes" }, out.map(([k, text]) => el("span", { class: "qn " + k, text }))) : null;
}
// A bottle of the shelf (look/bottle.webp): the water stands as high as the share that is left. One that was never read
// is a pale bottle without water, not an empty one.
// The mark cut into the glass stands at a fifth.
const quotaBottle = pct => el("span", { class: "bot" + (pct == null ? " unread" : pct <= 0 ? " dry" : ""), "aria-hidden": "true", style: pct == null ? null : "--l:" + Math.max(0, Math.min(1, pct)).toFixed(4) },
  pct == null ? null : [el("i", { class: "bot-shade" }), el("i", { class: "bot-full" }), el("i", { class: "bot-face" }), el("b", { class: "bot-mark", text: "20%" })]);
// The money a provider had left at a moment, as its line says: the last figure up to then; null before the first.
const leftAt = (line, at) => { let v = null; for (const x of line) { if (x.t <= at) v = x.v; else break; } return v; };
// Along the line with the pointer (or the arrow keys): a thread stands at the moment, its day and the money left on top,
// and the water in every bottle of the shelf goes to where it stood then. Away from it everything is as it is now.
function waterThread(chart, line, dom, q) {
  const thread = el("span", { class: "thread", hidden: "" }, el("span", { class: "thread-n" })), DAY = 86400000;
  let at = null;
  const show = tm => {
    at = tm; thread.hidden = tm === null; chart.classList.toggle("reading", tm !== null);
    const shelf = chart.closest("#quota-now").querySelector(".qshelf");
    for (const b of shelf.querySelectorAll(".qbot")) {
      const p = q.providers.find(x => x.id === b.dataset.q), bot = b.querySelector(".bot"), n = b.querySelector(".qpct .n"), usd = b.querySelector(".usd");
      if (!p || p.state === "none") continue;
      const v = tm === null ? p.estUsd : leftAt(p.line, tm), share = v === null ? null : Math.max(0, Math.min(1, v / p.baseUsd));
      bot.style.setProperty("--l", (share || 0).toFixed(4)); bot.classList.toggle("dry", !share); b.classList.toggle("not-yet", v === null);
      n.textContent = share === null ? "—" : String(Math.round(share * 100)); usd.textContent = v === null ? "\u00a0" : money(v);
    }
    shelf.classList.toggle("then", tm !== null);
    if (tm === null) return;
    const x = (tm - dom.from) / (dom.to - dom.from), v = leftAt(line, tm);
    thread.style.left = (x * 100).toFixed(2) + "%"; thread.classList.toggle("late", x > .6);
    const words = dayText(tm) + (v === null ? "" : " · " + t("qThen", { m: money(v) }));
    thread.firstChild.textContent = words; chart.setAttribute("aria-valuetext", words); chart.setAttribute("aria-valuenow", String(Math.round(x * 100)));
  };
  for (const [k, v] of Object.entries({ tabindex: "0", role: "slider", "aria-label": t("qThread"), "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "100", "aria-valuetext": dayText(dom.to) })) chart.setAttribute(k, v);
  chart.removeAttribute("data-tip"); chart.append(thread);
  const from = e => { const b = chart.getBoundingClientRect(); show(dom.from + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (dom.to - dom.from)); };
  chart.addEventListener("pointermove", from); chart.addEventListener("pointerdown", from);
  chart.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") show(null); }); chart.addEventListener("blur", () => show(null));
  chart.addEventListener("keydown", e => {
    const by = { ArrowLeft: -DAY, ArrowRight: DAY }[e.key];
    if (e.key === "Escape" && at !== null) { e.stopPropagation(); show(null); }
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); show(Math.max(dom.from, Math.min(dom.to, (at === null ? dom.to : at) + by)));
  });
}
// What a bottle's foot says of trouble, in a word or two; the sentences are in the detail under the shelf.
function quotaFlags(p) {
  const out = [];
  if (p.state === "red") out.push(["red", p.estUsd <= 0 ? t("qsEmpty") : t("qsRed")]);
  else if (p.state === "warn") out.push(["warn", t("qsWarn")]);
  if (p.flags.includes("stale")) out.push(["stale", t("qsStale", { d: Math.floor(p.ageDays) })]);
  for (const x of p.expiring) out.push(["expiring", t(x.expired ? "qsExpired" : "qsExpiring", { date: dayText(x.expires) })]);
  if (p.feed && !p.feed.ok) out.push(["fetch", t("qsFetch")]);
  if (p.state === "none") out.push(["none", t("qBalanceUnknown")]);
  return out;
}
const pctFigure = pct => [el("span", { class: "n", text: String(Math.max(0, Math.round(pct * 100))) }), el("small", { text: "%" })];
const moneyOf = (left, of) => el("span", { class: "qof" }, el("span", { class: "usd", text: money(left) }), el("span", { class: "of", text: " / " + money(of) }));
// The detail of one bottle, or of all of them together: where the figure comes from, what to know, and the last weeks.
function quotaDetail(p, q, dom) {
  const total = !p, none = !total && p.state === "none", missing = total ? q.total.missing.map(pname) : [];
  const src = total ? t("qTotalSub", { n: q.total.counted }) : [p.readingSource === "snapshot" ? t("qSrcSnapshot") : p.readingSource === "ledger" ? t("qSrcLedger") : t("qSrcNone"),
    p.costSource === "official" ? t("qCostOfficial") : t("qCostReceipts"), none ? "" : ageText(p, q.asOf)].filter(Boolean).join(" · ");
  const nat = [];
  if (!total && !none) nat.push(t("qPctTip", { e: money(p.estUsd), b: money(p.baseUsd), k: t("qBase_" + p.baseKind), w: when(p.baseAt) }));
  if (!total && !none && p.currency !== "USD") nat.push(t("qNativeTip", { e: nativeMoney(p.estNative, p.currency), b: nativeMoney(p.baseNative, p.currency), d: q.fx.date }));
  if (!total && p.lastReading && p.lastReading.granted != null && p.lastReading.toppedUp != null) nat.push(t("qGranted", { g: nativeMoney(p.lastReading.granted, p.lastReading.currency), p: nativeMoney(p.lastReading.toppedUp, p.lastReading.currency) }));
  const line = total ? waterLine(q.total.line, [], [], q.total.baseUsd, dom, t("qChartTip", { n: QDAYS })) : waterLine(p.line, p.dots, p.rises, p.baseUsd, dom, t("qChartTip", { n: QDAYS }));
  const mid = dom.from + (dom.to - dom.from) / 2;
  if (line) waterThread(line, total ? q.total.line : p.line, dom, q);
  return el("div", { class: "qdetail", id: "quota-detail", role: "group", "aria-label": total ? t("qTotal") : pname(p.id) },
    el("div", { class: "qd-text" }, el("h3", { text: total ? t("qTotal") : pname(p.id) }), el("p", { class: "small muted", text: src }),
      total ? missing.length ? el("p", { class: "qn", text: t("qTotalMissing", { p: listText(missing) }) }) : null : quotaNotes(p),
      nat.map(x => el("p", { class: "small muted qd-nat", text: x }))),
    line ? el("div", { class: "qd-line" }, line, el("div", { class: "qticks", "aria-hidden": "true" }, el("span", { text: dayText(dom.from) }), el("span", { text: dayText(mid) }), el("span", { text: t("qNow") })), waterKey()) : null);
}
function quotaShelf(q, dom) {
  const order = [...q.providers].sort((a, b) => (a.pct == null) - (b.pct == null) || (a.pct ?? 0) - (b.pct ?? 0) || a.id.localeCompare(b.id)).filter(p => p.state !== "none" || p.spentSinceUsd > 0 || q.hasData);
  if (!order.length) return null;
  const tot = q.total.counted ? q.total : null, ids = [...(tot ? ["total"] : []), ...order.map(p => p.id)];
  if (!ids.includes(st.qPick)) st.qPick = order[0].id;
  const pick = id => {
    st.qPick = id;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.q === id));
    box.style.setProperty("--sel", ids.indexOf(id) - (tot ? 1 : 0)); box.classList.toggle("on-total", id === "total");
    $("quota-detail").replaceWith(quotaDetail(order.find(p => p.id === id) || null, q, dom));
  };
  const press = (id, cls, label, ...kids) => el("button", { type: "button", class: cls, "data-q": id, "aria-pressed": String(st.qPick === id), "aria-controls": "quota-detail", "aria-label": label, onclick: () => pick(id) }, ...kids);
  const all = tot ? press("total", "qsum " + tot.state, [t("qTotal"), pctWord(tot.pct), money(tot.estUsd) + " / " + money(tot.baseUsd), t("qTotalSub", { n: tot.counted })].join(", "),
    el("span", { class: "qb-name", text: t("qTotal") }), el("span", { class: "qpct" }, pctFigure(tot.pct)), moneyOf(tot.estUsd, tot.baseUsd), el("span", { class: "age", text: t("qTotalSub", { n: tot.counted }) })) : null;
  const bottles = order.map(p => {
    const none = p.state === "none", flags = quotaFlags(p);
    return press(p.id, "qbot " + p.state, [pname(p.id), none ? t("qSpentOnly", { s: money(p.spentSinceUsd) }) : pctWord(p.pct) + ", " + money(p.estUsd) + " / " + money(p.baseUsd), ...flags.map(f => f[1])].join(", "),
      quotaBottle(none ? null : p.pct), el("span", { class: "qpct" }, none ? el("span", { class: "none", text: "—" }) : pctFigure(p.pct)), el("span", { class: "qb-name", text: pname(p.id) }),
      none ? el("span", { class: "qof", text: t("qSpentOnly", { s: money(p.spentSinceUsd) }) }) : moneyOf(p.estUsd, p.baseUsd), flags.map(([k, text]) => el("span", { class: "qn " + k, text })));
  });
  const buttons = [...(all ? [all] : []), ...bottles];
  const box = el("div", { class: "qshelf" + (st.qPick === "total" ? " on-total" : ""), role: "group", "aria-label": t("qNowTitle"), style: `--n:${order.length};--sel:${ids.indexOf(st.qPick) - (tot ? 1 : 0)}`,
    onkeydown: e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], at = buttons.indexOf(document.activeElement);
      if (!step || at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); const b = buttons[(at + step + buttons.length) % buttons.length]; b.focus(); pick(b.dataset.q);
    } }, all, el("div", { class: "qglass" }, bottles));
  return [box, quotaDetail(order.find(p => p.id === st.qPick) || null, q, dom)];
}
function renderQuotaNow(q) {
  const box = $("quota-now");
  box.append(plateHead("", "quota-now-title", t("qNowTitle"), !q.hasData ? null : el("p", { class: "plate-note", "data-tip": when(q.asOf), text: t("qAsOf", { t: whenShort(q.asOf) }) }),
    t("qNowFoot", { d: q.fx.date, r: (q.fx.cnyPerEur / q.fx.usdPerEur).toFixed(4) })));
  if (!q.hasData) {
    box.append(el("div", { class: "qempty" }, el("p", { text: t("qEmpty") }), el("p", { class: "small muted", text: t("qEmptyFormat") }),
      el("pre", { class: "mono qcsv", text: "at,provider,kind,amount,currency,expires,note\n2026-12-04 16:30,zhipu,balance,100.00,CNY,,\n2026-12-04 16:32,gemini,balance,20.00,USD,,\n2026-12-05 09:10,gemini,topup,10.00,USD,2027-12-05,\n" }),
      el("p", { class: "small muted pre", text: t("qEmptyProviders") })));
  }
  box.append(...(quotaShelf(q, { from: q.asOf - QDAYS * 86400000, to: q.asOf }) || []));
}

function renderQuotaWhere(q) {
  const box = $("quota-where"), sp = q.spend;
  const noBase = q.providers.filter(p => p.state === "none" && sp.columns.includes(p.id)).map(p => pname(p.id));
  box.append(plateHead("I", "quota-where-title", t("qWhereTitle"), null,
    [t("qWhereNote"), t("qWhereFoot"), noBase.length ? t("qWhereFootNone", { p: listText(noBase) }) : null].filter(Boolean).join("\n"), t("pk_qWhere")));
  if (!sp.columns.length) { box.append(el("p", { class: "empty-note", text: t("qWhereNone") })); return; }
  const figs = [["tutor", t("qRoleTutor")], ["student", t("qRoleStudent")], ["judge", t("qRoleJudge")], ["outside", t("qOutside")]];
  // One strip, cut where one use of the money ends and the next begins; each part's name and figure under it.
  const spent = figs.map(([k]) => Math.max(0, sp.byRole[k] || 0)), all = spent.reduce((a, x) => a + x, 0);
  const light = i => e => { strip.querySelectorAll("[data-i]").forEach(n => n.classList.toggle("aimed", e.type === "pointerenter" && n.dataset.i === String(i))); strip.classList.toggle("aims", e.type === "pointerenter"); };
  const strip = el("div", { class: "qstrip" }, all > 0 ? el("div", { class: "strip-bar", "aria-hidden": "true" }, spent.map((x, i) => (x > 0 ? el("i", { "data-i": String(i), style: "flex-grow:" + (x / all).toFixed(5) }) : null))) : null,
    el("div", { class: "strip-figs" }, figs.map(([k, label], i) => el("div", { class: "strip-fig", "data-i": String(i), onpointerenter: light(i), onpointerleave: light(i) },
      el("span", { class: "rf-label", text: label }), el("span", { class: "rf-num", text: money(sp.byRole[k]) }), all > 0 ? el("span", { class: "rf-sub", text: pctWord(spent[i] / all) }) : null))));
  // Each name begins where its part of the strip begins; the ones that would run into the next, or past the end, move left.
  const place = () => {
    const names = [...strip.querySelectorAll(".strip-fig")], W = strip.clientWidth, GAP = 22;
    if (!W || window.getComputedStyle(names[0]).position !== "absolute") { for (const n of names) n.style.left = ""; return; }
    let end = W + GAP, sum = all;
    for (let i = names.length - 1; i >= 0; i--) { sum -= spent[i]; const x = Math.max(0, Math.min(all > 0 ? sum / all * W : i * W / names.length, end - GAP - names[i].offsetWidth)); names[i].style.left = x.toFixed(1) + "px"; end = x; }
  };
  if (window.ResizeObserver) new window.ResizeObserver(place).observe(strip);
  box.append(strip, el("p", { class: "strip-note", text: t("qStripNote") }));
  const cols = sp.columns;
  const max = Math.max(0.01, ...sp.batches.flatMap(b => cols.map(id => (b.cells[id] ? b.cells[id].usd : 0))));
  const roleWord = { tutor: t("qRoleTutor"), student: t("qRoleStudent"), judge: t("qRoleJudge"), other: "?" };
  const cell = (usd, id, tip, bar) => el("td", { class: usd == null || Math.abs(usd) < 0.005 ? "num nil" : "num", "data-col": pname(id), "data-tip": tip },
    usd == null || Math.abs(usd) < 0.005 ? el("span", { class: "faint", text: "·" }) : money(usd),
    bar && usd > 0.005 ? el("span", { class: "qbar", style: "--w:" + Math.max(.05, usd / max).toFixed(3) }) : null);
  const body = el("tbody");
  for (const b of sp.batches) {
    body.append(el("tr", null,
      el("th", { scope: "row" }, el("span", { class: "mono", text: b.batchId || t("qNoBatch") }), el("span", { class: "qwhen", text: dayText(b.first) })),
      cols.map(id => { const c = b.cells[id]; return cell(c ? c.usd : null, id, c ? Object.entries(c.roles).map(([r, v]) => roleWord[r] + " " + money(v)).join(" · ") : null, true); }),
      el("td", { class: "num sum", "data-col": t("qSum") }, money(b.usd))));
  }
  const special = (label, tip, values) => el("tr", { class: "qspecial" }, el("th", { scope: "row", "data-tip": tip, text: label }),
    cols.map(id => cell(values[id], id, null, false)), el("td", { class: "num sum", "data-col": t("qSum") }, money(cols.reduce((a, id) => a + (values[id] || 0), 0))));
  if (cols.some(id => sp.outside[id] > 0.005)) body.append(special(t("qOutside"), t("qOutsideRowTip"), sp.outside));
  const gaps = Object.fromEntries(cols.map(id => [id, sp.gaps[id] ? -sp.gaps[id] : 0]));
  if (cols.some(id => Math.abs(gaps[id]) > 0.005)) body.append(special(t("qGapsRow"), t("qGapsRowTip"), gaps));
  const totals = Object.fromEntries(cols.map(id => { const p = q.providers.find(x => x.id === id); return [id, p.baseUsd != null ? p.baseUsd - p.estUsd : p.spentSinceUsd]; }));
  const foot = el("tfoot", null, el("tr", null, el("th", { scope: "row", "data-tip": t("qTotalRowTip"), text: t("qSum") }),
    cols.map(id => el("td", { class: "num", "data-col": pname(id) }, money(totals[id]))),
    el("td", { class: "num sum", "data-col": t("qSum") }, money(cols.reduce((a, id) => a + totals[id], 0)))));
  const spend = el("table", { class: "qspend" },
    el("thead", null, el("tr", null, el("th", { scope: "col", text: t("qBatch") }), cols.map(id => el("th", { scope: "col", class: "num", text: pname(id) })), el("th", { scope: "col", class: "num", text: t("qSum") }))),
    body, foot);
  box.append(el("div", { class: "scroll-x" }, sortable(spend, "qspend", { units: () => [...body.rows].filter(r => !r.classList.contains("qspecial")) })));
  const notes = [sp.others.length ? t("qOthers", { s: money(sp.others.reduce((a, o) => a + o.usd, 0)), list: listText(sp.others.map(o => o.provider + " " + money(o.usd))) }) : null,
    sp.undated ? t("qUndated", { n: sp.undated }) : null].filter(Boolean);
  if (notes.length) box.append(el("p", { class: "plate-foot", text: notes.join(st.lang === "zh" ? "" : " ") }));
}

function renderQuotaCheck(q) {
  const box = $("quota-check");
  box.append(plateHead("II", "quota-check-title", t("qCheckTitle"), null, t("qCheckNote", { g: Math.round(q.limits.gap * 100) }), t("pk_qCheck")));
  if (!q.checks.length) { box.append(el("p", { class: "empty-note", text: t("qCheckNone") })); return; }
  const LIMIT = 20, list = st.qAllChecks ? q.checks : q.checks.slice(0, LIMIT);
  const why = c => {
    const d = money(Math.abs(c.diffUsd ?? 0));
    return t("qv_" + c.verdict, { d });
  };
  const rows = list.map(c => el("tr", { class: c.flagged ? "flagged " + c.verdict : null },
    el("td", { "data-col": t("qColWhen"), class: "qwhen-cell", "data-v": c.at, text: whenShort(c.at) }),
    el("th", { scope: "row", "data-col": t("qColProvider"), text: pname(c.provider) }),
    el("td", { class: "qsrc", "data-col": t("qColSource"), "data-tip": c.where, text: t("qSource_" + c.source) }),
    el("td", { class: "num qexp", "data-col": t("qColExpected"), text: money(c.expectedUsd) }),
    el("td", { class: "num qread", "data-col": t("qColReading"), "data-tip": c.currency !== "USD" ? nativeMoney(c.amount, c.currency) : null, text: money(c.readingUsd) }),
    el("td", { class: "num gap", "data-col": t("qColGap") }, c.diffUsd == null ? "—" : moneySigned(c.diffUsd),
      c.gapShare == null ? null : el("span", { class: "share", text: (c.gapShare < 0 ? "−" : "+") + (Math.abs(c.gapShare) * 100).toFixed(1) + "%" })),
    el("td", { class: "why", "data-col": t("qColWhy") }, c.flagged ? el("span", { class: "qflag", "aria-hidden": "true" }) : null, why(c))));
  // What agreed, and where a count only began, is one sentence; the readings that did not fit stand as lines.
  const plain = rows.filter((r, i) => !list[i].flagged && ["match", "start"].includes(list[i].verdict)).map(r => [r, ""]), n = k => q.checks.filter(c => !c.flagged && c.verdict === k).length;
  const table = el("div", { class: "scroll-x qcheck-box" }, sortable(el("table", { class: "qchecks" },
    el("thead", null, el("tr", null, ["qColWhen", "qColProvider", "qColSource", "qColExpected", "qColReading", "qColGap", "qColWhy"].map((k, i) => el("th", { scope: "col", class: i >= 3 && i <= 5 ? "num" : null, text: t(k) })))),
    el("tbody", null, rows)), "qchecks", { not: [6], whole: () => { if (list.length === q.checks.length) return false; st.qAllChecks = true; render(); return true; } }));
  const rest = foldRest("qchecks", table, plain, n("start") ? (n("match") ? "qRestBoth" : "qRestStart") : "qRestMatch", { m: n("match"), s: n("start") });
  if (rest && plain.length === rows.length) box.append(rest, table); else box.append(table, rest || "");
  table.classList.toggle("none-left", !!rest && plain.length === rows.length);
  if (q.checks.length > LIMIT && !st.qAllChecks) box.append(el("button", { type: "button", class: "more", onclick: () => { st.qAllChecks = true; render(); }, text: t("qCheckMore", { n: q.checks.length }) }));
}
