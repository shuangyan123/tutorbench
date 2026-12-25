// Observatory, part 3 of 24: The Quota view: what each provider has left, where the money went, readings against the estimate.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, clear, colon, el, plateHead, render, setView, st, svg, t, tOr, when, whenShort */
/* exported quotaChip, renderQuota */

// ---------- Quota ----------
// Three plates: what each provider has left (least first, with its water line), where the money went since each
// provider's 100% point, and how each new reading compared with the estimate. All amounts in dollars.
const QDAYS = 21;
const money = x => (x == null ? "—" : (x < -0.005 ? "−$" : "$") + Math.abs(x).toFixed(2));
const moneySigned = x => (x == null ? "—" : (x < -0.005 ? "−" : x > 0.005 ? "+" : "") + "$" + Math.abs(x).toFixed(2));
const nativeMoney = (x, cur) => (x == null ? "—" : (x < -0.005 ? "−" : "") + (cur === "CNY" ? "¥" : cur === "EUR" ? "€" : "$") + Math.abs(x).toFixed(2));
const pname = id => { const p = globalThis.PremiumQuota.providerOf(id); return p ? p.name : id; };
const dayText = ms => new Date(ms).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { month: "short", day: "numeric" });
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
  const words = q.alerts.map(say), n = words.length;
  return el("button", { type: "button", class: "st-chip stays quota" + (q.alerts.some(a => a.kind === "red") ? " red" : ""), "data-tip": n > 1 ? words.join("\n") : null,
    "aria-label": [t("qaLead") + colon() + words[0], ...words.slice(1), t("qaOpen")].join(". "), onclick: () => { setView("quota"); window.scrollTo({ top: 0 }); } },
  el("span", { class: "chip-l", text: words[0] + (n > 1 ? t("qaMore", { n: n - 1 }) : "") }), el("span", { class: "chip-m", text: words[0].replace(/\s*[（(].*$/u, "") }), el("span", { class: "chip-s", text: t("qaShort", { n }) }));
}

function renderQuota() {
  const q = st.q;
  if (!q) return;
  renderQuotaNow(q); renderQuotaWhere(q); renderQuotaCheck(q);
}
// The key to the water lines: reading dot, dashed estimate, top-up rise, 20% line.
function waterKey() {
  const item = (draw, label) => { const s = svg("svg", { class: "qkey-mark", viewBox: "0 0 22 14", "aria-hidden": "true" }); draw(s); return el("span", null, s, label); };
  return el("div", { class: "qkey" },
    item(s => s.append(svg("path", { class: "dot", d: "M11 7 h0" })), t("qKeyReading")),
    item(s => s.append(svg("path", { class: "est", d: "M1 4 H21" })), t("qKeyEst")),
    item(s => s.append(svg("path", { class: "jump", d: "M11 13 V1" })), t("qKeyTopup")),
    item(s => s.append(svg("path", { class: "lvl", d: "M1 10 H21" })), t("qKeyWarn")));
}
function waterLine(line, dots, rises, base, dom, tip) {
  const W = 240, H = 46, PAD = 5;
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
  s.append(svg("path", { class: "est", d: pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + " " + Y(p.v).toFixed(2)).join(" ") }));
  // A top-up, and a reading that looks like an unrecorded one, rise as a solid line.
  for (const u of rises) if (u.t > dom.from) s.append(svg("path", { class: "jump", d: `M${X(u.t).toFixed(2)} ${Y(u.from).toFixed(2)} V${Y(u.to).toFixed(2)}` }));
  for (const d of dots) if (d.t > dom.from) s.append(svg("path", { class: "dot", d: `M${X(d.t).toFixed(2)} ${Y(d.v).toFixed(2)} h0` }));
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
function quotaRow(p, q, dom) {
  const none = p.state === "none";
  const src = [p.readingSource === "snapshot" ? t("qSrcSnapshot") : p.readingSource === "ledger" ? t("qSrcLedger") : t("qSrcNone"),
    p.costSource === "official" ? t("qCostOfficial") : t("qCostReceipts")].join(" · ");
  const pctTip = none ? null : t("qPctTip", { e: money(p.estUsd), b: money(p.baseUsd), k: t("qBase_" + p.baseKind), w: when(p.baseAt) });
  const nat = p.currency !== "USD" && !none ? [t("qNativeTip", { e: nativeMoney(p.estNative, p.currency), b: nativeMoney(p.baseNative, p.currency), d: q.fx.date })] : [];
  if (p.lastReading && p.lastReading.granted != null && p.lastReading.toppedUp != null) nat.push(t("qGranted", { g: nativeMoney(p.lastReading.granted, p.lastReading.currency), p: nativeMoney(p.lastReading.toppedUp, p.lastReading.currency) }));
  return el("div", { class: "qrow " + p.state },
    el("div", { class: "qname" }, el("strong", { text: pname(p.id) }), el("span", { class: "faint", text: src })),
    el("div", { class: "qpct", "data-tip": pctTip }, none ? el("span", { class: "none", text: "—" })
      : [el("span", { class: "n", text: String(Math.max(0, Math.round(p.pct * 100))) }), el("small", { text: "%" })]),
    el("div", { class: "qamt", "data-tip": nat.join(st.lang === "zh" ? "。" : ". ") || null },
      none ? [el("span", { class: "usd", text: t("qSpentOnly", { s: money(p.spentSinceUsd) }) }), el("span", { class: "age", text: t("qBalanceUnknown") })]
        : [el("span", { class: "usd", text: money(p.estUsd) }), el("span", { class: "of", text: " / " + money(p.baseUsd) }), el("span", { class: "age", text: ageText(p, q.asOf) })]),
    waterLine(p.line, p.dots, p.rises, p.baseUsd, dom, t("qChartTip", { n: QDAYS })),
    quotaNotes(p));
}
function renderQuotaNow(q) {
  const box = $("quota-now");
  box.append(plateHead("I", "quota-now-title", t("qNowTitle"), el("div", { class: "qhead" }, el("p", { class: "plate-note", text: t("qAsOf", { t: when(q.asOf) }) }), waterKey()),
    t("qNowFoot", { d: q.fx.date, r: (q.fx.cnyPerEur / q.fx.usdPerEur).toFixed(4) })));
  if (!q.hasData) {
    box.append(el("div", { class: "qempty" }, el("p", { text: t("qEmpty") }), el("p", { class: "small muted", text: t("qEmptyFormat") }),
      el("pre", { class: "mono qcsv", text: "at,provider,kind,amount,currency,expires,note\n2026-12-04 16:30,zhipu,balance,100.00,CNY,,\n2026-12-04 16:32,gemini,balance,20.00,USD,,\n2026-12-05 09:10,gemini,topup,10.00,USD,2027-12-05,\n" }),
      el("p", { class: "small muted pre", text: t("qEmptyProviders") })));
  }
  const dom = { from: q.asOf - QDAYS * 86400000, to: q.asOf };
  const rows = el("div", { class: "qrows" });
  const tot = q.total;
  if (tot.counted) {
    const missing = tot.missing.map(pname);
    rows.append(el("div", { class: "qrow total " + tot.state },
      el("div", { class: "qname" }, el("strong", { text: t("qTotal") }), el("span", { class: "faint", text: t("qTotalSub", { n: tot.counted }) })),
      el("div", { class: "qpct" }, el("span", { class: "n", text: String(Math.max(0, Math.round(tot.pct * 100))) }), el("small", { text: "%" })),
      el("div", { class: "qamt" }, el("span", { class: "usd", text: money(tot.estUsd) }), el("span", { class: "of", text: " / " + money(tot.baseUsd) })),
      waterLine(tot.line, [], [], tot.baseUsd, dom, t("qChartTip", { n: QDAYS })),
      missing.length ? el("div", { class: "qnotes" }, el("span", { class: "qn", text: t("qTotalMissing", { p: listText(missing) }) })) : null));
    const mid = dom.from + (dom.to - dom.from) / 2;
    rows.append(el("div", { class: "qrow qaxis", "aria-hidden": "true" }, el("span"), el("span"), el("span"),
      el("div", { class: "qticks" }, el("span", { text: dayText(dom.from) }), el("span", { text: dayText(mid) }), el("span", { text: t("qNow") }))));
  }
  const order = [...q.providers].sort((a, b) => (a.pct == null) - (b.pct == null) || (a.pct ?? 0) - (b.pct ?? 0) || a.id.localeCompare(b.id));
  for (const p of order) if (p.state !== "none" || p.spentSinceUsd > 0 || q.hasData) rows.append(quotaRow(p, q, dom));
  box.append(rows);
}

function renderQuotaWhere(q) {
  const box = $("quota-where"), sp = q.spend;
  const noBase = q.providers.filter(p => p.state === "none" && sp.columns.includes(p.id)).map(p => pname(p.id));
  box.append(plateHead("II", "quota-where-title", t("qWhereTitle"), null,
    [t("qWhereNote"), t("qWhereFoot"), noBase.length ? t("qWhereFootNone", { p: listText(noBase) }) : null].filter(Boolean).join("\n")));
  if (!sp.columns.length) { box.append(el("p", { class: "empty-note", text: t("qWhereNone") })); return; }
  const figs = [["tutor", t("qRoleTutor"), t("qRoleTutorSub")], ["student", t("qRoleStudent"), t("qRoleByTable")], ["judge", t("qRoleJudge"), t("qRoleByTable")],
    ["outside", t("qOutside"), t("qOutsideSub")]];
  box.append(el("div", { class: "rates qroles" }, figs.map(([k, label, sub]) => el("div", { class: "rate-fig" },
    el("span", { class: "rf-label", text: label }), el("span", { class: "rf-num", text: money(sp.byRole[k]) }), el("span", { class: "rf-sub", text: sub })))));
  const cols = sp.columns;
  const max = Math.max(0.01, ...sp.batches.flatMap(b => cols.map(id => (b.cells[id] ? b.cells[id].usd : 0))));
  const roleWord = { tutor: t("qRoleTutor"), student: t("qRoleStudent"), judge: t("qRoleJudge"), other: "?" };
  const cell = (usd, id, tip, bar) => el("td", { class: usd == null || Math.abs(usd) < 0.005 ? "num nil" : "num", "data-col": pname(id), "data-tip": tip },
    usd == null || Math.abs(usd) < 0.005 ? el("span", { class: "faint", text: "·" }) : money(usd),
    bar && usd > 0.005 ? el("span", { class: "qbar", style: "width:" + Math.max(4, Math.round((usd / max) * 100)) + "%" }) : null);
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
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "qspend" },
    el("thead", null, el("tr", null, el("th", { scope: "col", text: t("qBatch") }), cols.map(id => el("th", { scope: "col", class: "num", text: pname(id) })), el("th", { scope: "col", class: "num", text: t("qSum") }))),
    body, foot)));
  const notes = [sp.others.length ? t("qOthers", { s: money(sp.others.reduce((a, o) => a + o.usd, 0)), list: listText(sp.others.map(o => o.provider + " " + money(o.usd))) }) : null,
    sp.undated ? t("qUndated", { n: sp.undated }) : null].filter(Boolean);
  if (notes.length) box.append(el("p", { class: "plate-foot", text: notes.join(st.lang === "zh" ? "" : " ") }));
}

function renderQuotaCheck(q) {
  const box = $("quota-check");
  box.append(plateHead("III", "quota-check-title", t("qCheckTitle"), null, t("qCheckNote", { g: Math.round(q.limits.gap * 100) })));
  if (!q.checks.length) { box.append(el("p", { class: "empty-note", text: t("qCheckNone") })); return; }
  const LIMIT = 20, list = st.qAllChecks ? q.checks : q.checks.slice(0, LIMIT);
  const why = c => {
    const d = money(Math.abs(c.diffUsd ?? 0));
    return t("qv_" + c.verdict, { d });
  };
  const rows = list.map(c => el("tr", { class: c.flagged ? "flagged " + c.verdict : null },
    el("td", { "data-col": t("qColWhen"), class: "qwhen-cell", text: whenShort(c.at) }),
    el("th", { scope: "row", "data-col": t("qColProvider"), text: pname(c.provider) }),
    el("td", { class: "qsrc", "data-col": t("qColSource"), "data-tip": c.where, text: t("qSource_" + c.source) }),
    el("td", { class: "num qexp", "data-col": t("qColExpected"), text: money(c.expectedUsd) }),
    el("td", { class: "num qread", "data-col": t("qColReading"), "data-tip": c.currency !== "USD" ? nativeMoney(c.amount, c.currency) : null, text: money(c.readingUsd) }),
    el("td", { class: "num gap", "data-col": t("qColGap") }, c.diffUsd == null ? "—" : moneySigned(c.diffUsd),
      c.gapShare == null ? null : el("span", { class: "share", text: (c.gapShare < 0 ? "−" : "+") + (Math.abs(c.gapShare) * 100).toFixed(1) + "%" })),
    el("td", { class: "why", "data-col": t("qColWhy") }, c.flagged ? el("span", { class: "qflag", "aria-hidden": "true" }) : null, why(c))));
  box.append(el("div", { class: "scroll-x" }, el("table", { class: "qchecks" },
    el("thead", null, el("tr", null, ["qColWhen", "qColProvider", "qColSource", "qColExpected", "qColReading", "qColGap", "qColWhy"].map((k, i) => el("th", { scope: "col", class: i >= 3 && i <= 5 ? "num" : null, text: t(k) })))),
    el("tbody", null, rows))));
  if (q.checks.length > LIMIT && !st.qAllChecks) box.append(el("button", { type: "button", class: "more", onclick: () => { st.qAllChecks = true; render(); }, text: t("qCheckMore", { n: q.checks.length }) }));
}
