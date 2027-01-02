// Observatory, part 6 of 24: Run checks (judge disagreement, agreement, batches, calls) and the review pack.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, allNotes, answerAgreement, answerBatches, answerJudges, answerLine, calm, clsOf, code, colon, covText,
  crossLight, el, folderWord, foreignFolders, h3, hint, inWhole, judgeEl, judgeShort, kappaText, latText, leadTitle, M,
  nameCut, openRun, pct0, plateNo, saveZip, shortHash, sortable, st, sumText, t, timed, usd, usdColumn, usdDiff, usdFine,
  usdSet, usdShort, whenShort, yearIn */
/* exported renderOps */

// ---------- Run checks ----------
// The panel's own judges first, those who stand in after them.
const standIn = id => /^alt/iu.test(id), byPanel = (a, b) => standIn(a) - standIn(b) || a.localeCompare(b, "en", { numeric: true });
function renderOps(vs) {
  const box = $("ops");
  // In a dossier this plate is the batch's execution: its own row and calls only. How the judges agreed is in the
  // dossier's reliability chapter, so it is not drawn twice (OBS-002 B-2).
  const dossier = st.view === "dossier";
  // In a dossier the chapter's own head says what this is: the heading stays for screen readers and the outline.
  if (dossier) box.append(el("header", { class: "sec-head sr-only" }, el("div", { class: "title" }, el("h2", { id: "ops-title", text: t("opsTitle") }))));
  else box.append(el("header", { class: "mast" }, leadTitle("ops-title", "opsLead")));
  const sum = M.disagreementSummary(vs.filter(v => v.state !== "other_version"));
  const invalid = {};
  for (const v of vs) for (const j of v.judgeErrors) invalid[j.judgeId] = (invalid[j.judgeId] || 0) + 1;
  const judges = [...new Set([...Object.keys(sum.byJudge), ...Object.keys(invalid)])].sort(byPanel);
  const items = Object.entries(sum.byItem).sort((a, b) => b[1] - a[1]);
  const maxMin = Math.max(0, ...judges.map(j => (sum.byJudge[j] || {}).minority || 0));
  // Every judge is a drop of ink on a line that begins where all agree: the more often a judge stood alone, the further out.
  const away = (n, max, i) => el("div", { class: "away", style: "--at:" + (max > 0 ? n / max : 0).toFixed(4) }, el("i", { class: "blot", "aria-hidden": "true", style: `--d:19px;--i:${i % 6}` }), el("span", { class: "num", text: String(n) }));
  const part = (no, kind, title, about) => [plateNo(no, dossier ? null : t("pk_" + kind)), h3(title, about)];
  const left = el("div", { class: "block plate-part" }, part("II", "judges", t("judgesTitle")), answerLine(answerJudges(sum, judges)),
    el("p", { class: "small muted", text: t("judgesSummary", { n: sum.total, runs: sum.runsWith }) + (maxMin > 0 ? " " + t("awayNote") : "") }),
    judges.length ? el("div", { class: "scroll-x" }, sortable(el("table", { class: "judges-table" },
      el("thead", null, el("tr", null, el("th", { text: t("judge") }), el("th", { class: "away-head", text: t("minority") }), el("th", { class: "num", text: t("ties") }), el("th", { class: "num", text: t("invalidOutputs") }))),
      el("tbody", null, judges.map((j, i) => el("tr", null, el("td", null, judgeEl(j)),
        el("td", null, away((sum.byJudge[j] || {}).minority || 0, maxMin, i)), el("td", { class: "num", "data-k": t("ties"), text: (sum.byJudge[j] || {}).tie || 0 }),
        el("td", { class: "num" + (invalid[j] ? " stopped" : ""), "data-k": t("invalidOutputs"), text: invalid[j] || 0 }))))), "judges")) : null,
    items.length ? el("p", { class: "small muted", text: t("topItems", { list: items.slice(0, 4).map(([k, n]) => code(k) + " " + n).join(" · ") }) }) : null);
  const rows = st.dataset.batches.filter(b => !dossier || b.batchId === st.f.batch).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const runCost = vs.reduce((n, v) => n + (M.costs(v.record).run || 0), 0);
  const reCost = vs.reduce((n, v) => n + M.costs(v.record).rescoring.reduce((m, x) => m + (x.usd || 0), 0), 0);
  // What the lines below say each batch spent, added up; where a file leaves it out, what its conversations cost.
  const own = rows.map(raw => M.batchInfo(raw).spentUsd), spent = own.every(x => x != null) ? own.reduce((n, x) => n + x, 0) : runCost + reCost;
  const right = el("div", { class: "block batches-block plate-part" }, part("I", "batches", t(dossier ? "batchesTitleOne" : "batchesTitle")), dossier ? null : answerLine(answerBatches(rows, spent)),
    el("p", { class: "small muted", text: t(reCost ? dossier ? "costLine" : "costLineRe" : dossier ? "costLineAll" : "costLineNone", { cost: usd(runCost + reCost), re: usd(reCost) }) + (dossier ? "" : " " + t("batchesOpen")) + " " + t("ruleNote") }),
    batchTable(rows));
  if (dossier) box.append(right);
  // The page asks whether the runs hold: which finished comes first, then what the judges made of them.
  else box.append(right, el("div", { class: "cols" }, left), judgeAgreementBlock(M.judgeAgreement(vs)));
}

// ---------- Run checks: the batch list (OBS-002 B1R-UX-08) ----------
// Every batch on the same columns: identifiers and words on the left, figures on the right in tabular digits. A batch
// without a value keeps its cell (an em dash, or nothing for a class it has not got), so no other field moves sideways.
// What belongs to one batch only (prompts, top-ups, invoices, stops) takes a second row under it, across the columns.
// The batch's name opens a third: its calls (who answered, fingerprints, cache, transport errors, recoveries). All are
// closed until asked for, by a press, or by a link that names one; a dossier's own batch stands open. A batch that stopped
// stands on top; the others follow day by day, a day of several as one line that names them and opens to a line each.
// Only what did not finish says so in words. What was spent is ink on a ruler of the batch's own: its two marks are the
// budget and the hard cap, whose figures show when the line is pointed at.
const DAYS_OPEN = new Set();
const batchIll = b => !!(b.status && b.status !== "complete" && b.status !== "running") || !!b.hardCapReached || !!b.alsoStopped;
const statusCell = s => {
  const stopped = s && s !== "complete" && s !== "running";
  return el("td", { class: "dt-status " + (!s ? "faint" : stopped ? "stopped" : "muted") }, s === "complete" ? el("span", { class: "sr-only", text: code(s) }) : !s ? "—" : (stopped ? "✕ " : "") + code(s));
};
const spendRule = b => {
  const top = Math.max(0, b.spentUsd || 0, b.budgetUsd || 0, b.hardCapUsd || 0), at = x => (x / top).toFixed(4), has = x => typeof x === "number";
  if (!top || (!has(b.budgetUsd) && !has(b.hardCapUsd))) return el("td", { class: "dt-rule faint", text: "—" });
  return el("td", { class: "dt-rule" + (has(b.budgetUsd) && b.spentUsd >= b.budgetUsd ? " full" : "") + (b.budgetUsd === b.hardCapUsd ? " one-mark" : "") }, el("span", { class: "spent-rule", style: `--s:${at(b.spentUsd || 0)};--b:${has(b.budgetUsd) ? at(b.budgetUsd) : 0};--c:${has(b.hardCapUsd) ? at(b.hardCapUsd) : 0}` },
    el("i", { class: "ink" }), has(b.budgetUsd) ? [el("i", { class: "mark b" }), el("span", { class: "mark-n b" }, el("span", { class: "mark-w", text: t("btBudget") + " " }), el("span", { class: "num", "data-v": b.budgetUsd, text: usdSet(b.budgetUsd) }))] : null,
    has(b.hardCapUsd) ? [el("i", { class: "mark c" }), el("span", { class: "mark-n c" }, el("span", { class: "mark-w", text: t("btCap") + " " }), el("span", { class: "num", "data-v": b.hardCapUsd, text: usdSet(b.hardCapUsd) }))] : null));
};
const classCell = raw => el("td", { class: "dt-cls" }, M.isCalibrationKind(raw.kind) ? el("span", { class: "tag cls-" + clsOf(raw), text: t("cls_" + clsOf(raw)) }) : null);
function batchTable(list) {
  const BATCH_COLS = 9, whole = st.view !== "dossier";
  const ill = whole ? list.filter(raw => batchIll(M.batchInfo(raw))) : [], rows = [...ill, ...list.filter(raw => !ill.includes(raw))];
  const head = el("thead", null, el("tr", null,
    el("th", { scope: "col", text: t("batch") }), el("th", { scope: "col", text: t("batchClassCol") }), el("th", { scope: "col", text: t("status") }),
    el("th", { scope: "col", class: "num", text: t("created") }),
    el("th", { scope: "colgroup", colspan: "3", class: "dt-donehead", text: t("progress") }),
    // Spend is the runner's price-table estimate; an invoice, when reconciled, is named in the batch's second row.
    hint(el("th", { scope: "col", class: "num", text: t("btSpent") }), t("btSpentTip")),
    el("th", { scope: "col", class: "dt-rulehead", text: t("btRule") })));
  const inCol = usdColumn(rows.flatMap(raw => { const b = M.batchInfo(raw); return [b.spentUsd]; }));
  const groups = rows.map(raw => {
    const b = M.batchInfo(raw);
    const pctDone = b.planned ? Math.min(100, Math.round(100 * b.done / b.planned)) : 0;
    const inView = st.f.batch === "all" || b.batchId === st.f.batch, open = inView && (st.callsOpen ? b.batchId === st.callsOpen : st.view === "dossier");
    const bodyId = "calls-body-" + b.batchId, calls = inView ? el("tr", { class: "bc-body", id: bodyId, hidden: open ? null : true }, el("td", { colspan: String(BATCH_COLS) }, open ? batchCalls(raw) : null)) : null;
    const toggle = inView ? el("button", { type: "button", class: "bc-toggle", "aria-expanded": open ? "true" : "false", "aria-controls": bodyId, "data-tip": t("callsTitle") }, el("span", { class: "bc-chev", "aria-hidden": "true" }), el("span", { class: "mono", text: b.batchId })) : null;
    // What the row unfolds is built when it is first asked for; a click anywhere on the row does it, text can still be selected.
    const flip = () => {
      const on = toggle.getAttribute("aria-expanded") !== "true", cell = calls.firstChild;
      if (on && !cell.firstChild) cell.append(batchCalls(raw));
      toggle.setAttribute("aria-expanded", String(on)); calls.hidden = !on; group.classList.toggle("open", on);
    };
    const h = M.batchHistory(raw), restarts = st.dataset.runs.filter(r => r.batchId === raw.batchId && r.restartOf).length;
    const main = el("tr", { class: inView ? "bc-head" : null, onclick: inView ? e => { if (e.target.closest("button") || String(window.getSelection() || "")) return; flip(); } : null },
      el("th", { scope: "row", class: "dt-id" }, toggle || el("span", { class: "mono", text: b.batchId })),
      classCell(raw),
      statusCell(b.status),
      el("td", { class: "num dt-when", "data-v": b.createdAt || "", ...timed(b.createdAt) }),
      // A bar says how far a batch got; one that did all it planned needs none.
      el("td", { class: "dt-bar" }, pctDone < 100 ? el("span", { class: "hbar", "aria-hidden": "true" }, el("span", { style: "width:" + pctDone + "%" })) : null),
      el("td", { class: "num dt-done", "data-k": t("progress"), "data-of": "/ " + (b.planned ?? "?"), text: String(b.done) }),
      el("td", { class: "dt-of", text: "/ " + (b.planned ?? "?") }),
      el("td", { class: "num dt-spent", "data-k": t("btSpent"), ...inCol(b.spentUsd) }),
      spendRule(b));
    const notes = [
      h.earlierStop ? el("span", { text: t("earlierStop", { s: code(h.earlierStop), n: restarts }) }) : null,
      b.hardCapReached ? el("span", { class: "stopped", text: "✕ " + t("hardCapReached") }) : null,
      b.alsoStopped ? el("span", { class: "stopped", text: "✕ " + t("alsoStopped", { r: code(b.alsoStopped) }) }) : null,
      b.superseded ? el("span", { text: t("supersededRuns", { n: b.superseded }) }) : null,
      ...b.topUps.map(x => el("span", { text: t("topUp", { from: usd(x.from), to: usd(x.to) }) })),
      ...b.reconciled.map(x => el("span", { "data-tip": x.reason || null, text: t("reconciled", { p: x.provider, a: usd(x.actualUsd), e: usd(x.estimatedUsd), d: usdDiff(x.diffUsd) }) })),
      ...b.tutorSetups.map(x => el("span", { "data-tip": x.prompt && x.prompt.hash ? x.prompt.hash : null,
        text: x.tutor + ": " + [x.prompt ? (x.prompt.id + " " + x.prompt.version + (x.prompt.hash ? " · " + shortHash(x.prompt.hash) : "")) : null,
          x.params ? Object.entries(x.params).map(([k, v]) => k + "=" + v).join(", ") : null].filter(Boolean).join(" · ") }))].filter(Boolean);
    const group = el("tbody", { class: "dt-group" + (inView ? " bcalls" + (open ? " open" : "") : ""), id: inView ? "calls-" + raw.batchId : null }, main,
      notes.length ? el("tr", { class: "dt-notes" }, el("td", { colspan: String(BATCH_COLS) }, el("div", { class: "dt-notelist small faint" }, notes))) : null, calls);
    if (toggle) toggle.addEventListener("click", flip);
    return group;
  });
  // The lines over what belongs together: what stopped, then every day of more than one batch, folded until it is asked for.
  const heads = [], dayOfRow = raw => (raw.createdAt ? new Date(raw.createdAt).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { year: yearIn(raw.createdAt), month: "long", day: "numeric" }) : "—");
  const cut = whole && list.length > 1 ? list.map(raw => raw.batchId).reduce((a, x) => a.slice(0, nameCut(a, x))) : "";
  // (say, spent): what the line says, and what its batches spent, under the figure of a batch's own.
  const line = (say, spent, at) => heads.push([el("tbody", { class: "dt-day" }, el("tr", { onclick: e => { const b = e.currentTarget.querySelector(".day-open"); if (b && !e.target.closest("button")) b.click(); } },
    el("th", { scope: "rowgroup", colspan: spent == null ? String(BATCH_COLS) : "7" }, say), spent == null ? null : [el("td", { class: "num", ...inCol(spent) }), el("td")])), at]);
  if (ill.length) line(el("span", { class: "day-name", text: t(ill.length === 1 ? "dayStoppedOne" : "dayStopped", { n: ill.length }) }), null, groups[0]);
  if (ill.length && rows.length > ill.length) line(el("span", { class: "day-name", text: t("dayRest", { n: rows.length - ill.length }) }), null, groups[ill.length]);
  const days = whole ? [...M.groupBy(rows.slice(ill.length), dayOfRow).entries()] : [];
  for (const [day, of] of days) {
    if (of.length < 2) continue;
    const own = of.map(raw => groups[rows.indexOf(raw)]), on = () => DAYS_OPEN.has(day);
    if (st.callsOpen && of.some(raw => raw.batchId === st.callsOpen)) DAYS_OPEN.add(day);
    const b = el("button", { type: "button", class: "day-open", "aria-controls": own.map(g => g.id).filter(Boolean).join(" ") || null, onclick: () => { if (on()) DAYS_OPEN.delete(day); else DAYS_OPEN.add(day); say(); if (on()) own.forEach((g, i) => { if (!calm()) g.animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: i * 30, easing: "ease-out", fill: "backwards" }); }); } },
      el("span", { class: "bc-chev", "aria-hidden": "true" }), el("span", { class: "day-name", text: day }), el("span", { class: "day-of" }, el("span", { class: "day-count", text: t("dayCount", { n: of.length }) }), el("span", { class: "day-ids" }, inWhole(of.map(raw => raw.batchId.slice(cut.length)).join(st.lang === "zh" ? "、" : ", ")))));
    const say = () => { b.setAttribute("aria-expanded", String(on())); own.forEach(g => g.classList.toggle("tucked", !on())); };
    say(); line(b, of.reduce((n, raw) => n + (M.batchInfo(raw).spentUsd || 0), 0), own[0]);
  }
  // One dossier's own line leaves out the columns it has nothing for, and so does a list no day divides.
  const bare = heads.length ? "" : (list.some(raw => M.isCalibrationKind(raw.kind)) ? "" : " no-cls") + (list.every(raw => M.batchInfo(raw).status === "complete") ? " no-state" : "");
  const table = el("table", { class: "aligned batch-table bcalls-table" + bare }, head, groups), place = () => { for (const [g, at] of heads) at.before(g); };
  place();
  return el("div", { class: "scroll-x" }, sortable(table, "batches", { units: () => groups.slice(), cell: { 4: 5 }, not: [6], laid: how => { if (!how) place(); } }));
}

// Each pair of judges, item by item: how often the two said the same (the figure, and how far the ring is drawn round), and in
// ink how much of that is more than chance: Cohen's kappa for the verdict and the five checks, Spearman's rho for the help
// level. Where nearly every answer is the same one, chance alone gives the agreement and the ring stays empty; one that cannot
// be worked out has no ring. Pairs that never scored the same conversation are left out.
function judgeAgreementBlock(ja) {
  const own = st.view !== "dossier", block = el("div", { class: "block agree-block" + (own ? " plate-part" : "") }, own ? plateNo("III", t("pk_agree")) : null, h3(t("jaTitle"), t("jaNote")), own ? answerLine(answerAgreement(ja)) : null);
  const pairs = ja.pairs.filter(p => p.runs).map(p => (byPanel(p.a, p.b) > 0 ? { ...p, a: p.b, b: p.a } : p)).sort((p, q) => byPanel(p.b, q.b) && (standIn(p.b) !== standIn(q.b)) ? byPanel(p.b, q.b) : byPanel(p.a, q.a) || byPanel(p.b, q.b));
  if (!pairs.length) { block.append(el("p", { class: "empty-note", text: t("jaNone") })); return block; }
  const label = k => (k === "verdict" ? t("agree_verdict") : code(k));
  const pairName = p => judgeShort(p.a) + " · " + judgeShort(p.b);
  // A drop of ink in a ring: full agreement fills it (the area is the figure), agreement by chance leaves it empty.
  const drop = (v, i, share) => el("span", { class: "ja-ring" + (share == null ? " none" : ""), style: share == null ? null : `--s:${(share * 100).toFixed(1)}%`, "aria-hidden": "true" }, v > 0 ? el("i", { class: "blot", style: `--d:${Math.round(41 * Math.sqrt(Math.min(1, v)))}px;--i:${i % 6}` }) : null);
  const cell = (p, k) => {
    const x = p.items[k], name = pairName(p) + " · " + label(k);
    if (!x.n) return el("td", { class: "ja", "data-col": label(k), "data-tip": name + colon() + t("jaNever"), tabindex: "0", "aria-label": name + colon() + t("jaNever") }, drop(null, 0));
    const rho = k === "helpLevel", v = rho ? x.rho : x.kappa;
    const tip = rho ? t("jaRhoTip", { p: name, r: kappaText(x.rho), a: x.agree, n: x.n, o: pct0(x.observed) })
      : t("jaKappaTip", { p: name, k: x.kappa == null ? t("agreeKappaNull") : kappaText(x.kappa), a: x.agree, n: x.n, o: pct0(x.observed), c: pct0(x.chance) });
    return el("td", { class: "ja", "data-col": label(k), "data-tip": tip, tabindex: "0", "aria-label": tip },
      drop(v, k.length + p.a.length, x.observed), el("span", { class: "ja-n", text: pct0(x.observed) }));
  };
  const grid = el("table", { class: "ja-table" },
    el("thead", null, el("tr", null, el("th", { text: t("jaPair") }), el("th", { class: "num", text: t("jaRuns") }), ja.items.map(k => el("th", { class: "num", text: label(k) })))),
    el("tbody", null, pairs.map(p => el("tr", null, el("th", { scope: "row", "data-tip": p.a + " · " + p.b }, el("span", { text: judgeShort(p.a) + " · " }), el("span", { text: judgeShort(p.b) })), el("td", { class: "num", "data-col": t("jaRuns"), text: String(p.runs) }),
      ja.items.map(k => cell(p, k))))));
  // One stop for the Tab key; the arrow keys go from ring to ring.
  const rings = [...grid.tBodies[0].rows].map(tr => [...tr.querySelectorAll(".ja")]);
  for (const c of rings.flat().slice(1)) c.tabIndex = -1;
  grid.addEventListener("focusin", e => { if (e.target.classList.contains("ja")) for (const c of rings.flat()) c.tabIndex = c === e.target ? 0 : -1; });
  grid.addEventListener("keydown", e => {
    const by = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key], y = rings.findIndex(r => r.includes(e.target));
    if (!by || y < 0) return;
    e.preventDefault();
    const to = (rings[y + by[0]] || [])[rings[y].indexOf(e.target) + by[1]];
    if (to) to.focus();
  });
  block.append(crossLight(el("div", { class: "scroll-x" }, grid), [...grid.querySelectorAll("tr")]),
    el("p", { class: "ja-key small muted" }, el("span", null, drop(null, 0, .7), t("jaKeyRing")), el("span", null, drop(.7, 1, .9), t("jaKey1")), el("span", null, drop(0, 0, .97), t("jaKey0"))));
  return block;
}

// ---------- Run checks: calls of each batch (record schema v4 and v5) ----------
const fmtInt = n => (n == null ? "—" : Number(n).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB"));
const pct1 = x => (x == null ? "—" : (x * 100).toFixed(1) + "%");
const shortRun = id => String(id).replace(/^run-/u, "").slice(0, 8);
const fpText = v => (v === undefined ? t("notRecorded") : v === null ? t("fpNull") : v);
// From one time to another: the day once, where both are of the same one.
const whenSpan = (a, b) => {
  const from = whenShort(a), to = b && b !== a ? whenShort(b) : from, day = to.replace(/\d\d:\d\d$/u, "");
  return to === from ? from : from.startsWith(day) ? from + "–" + to.slice(day.length) : from + " – " + to;
};
const runButton = id => el("button", { type: "button", class: "btn-quiet mono run-link", onclick: () => openRun(id), "data-tip": id }, shortRun(id));
const smallTable = (head, rows, cls) => el("div", { class: "scroll-x" }, el("table", { class: "mini" + (cls ? " " + cls : "") },
  head ? el("thead", null, el("tr", null, head.map(h => el("th", { class: h.num ? "num" : null, text: h.text || h })))) : null, el("tbody", null, rows)));
// What one batch's calls say, for the row its name unfolds.
function batchCalls(raw) {
  const d = st.dataset, recs = d.runs.filter(r => r.batchId === raw.batchId);
  const id = M.identityOf(raw, recs, d.supersededBy), cache = M.cacheOf(raw, recs), tr = M.transportOf(recs, d.supersededBy);

  // What records of an older format do not hold is said once, together, instead of tables of dashes.
  const gone = [];
  // Who answered.
  const asked = id.roles.some(g => g.requested.length), timedAt = id.roles.some(g => g.first);
  const idRows = id.roles.map(g => el("tr", null, el("td", { text: t("role_" + g.role) }),
    asked ? el("td", { class: "mono small", text: g.requested.join(", ") || "—" }) : null,
    el("td", { class: "mono small", text: g.unrecorded === g.calls ? t("notRecordedV4") : [g.returned.join(", "), g.returnedNull ? t("returnedNull", { n: g.returnedNull }) : null].filter(Boolean).join(" · ") || "—" }),
    timedAt ? el("td", { class: "small muted", text: g.first ? whenSpan(g.first, g.last) : "—" }) : null));
  const si = id.servingIdentity;
  const ev = id.evidence;
  const noId = !si && !ev && !id.configured && !asked && !timedAt && id.roles.length > 0 && id.roles.every(g => g.unrecorded === g.calls);
  if (noId) gone.push(t("identityTitle"));
  const idBlock = noId ? null : el("div", { class: "block" }, el("h4", { text: t("identityTitle") }),
    el("p", { class: "small" }, t("servingIdentity", { r: t("role_" + id.target) }) + " ", hint(el("strong", { text: si ? code(si) : t("notRecorded") }), si === "alias" ? t("aliasNote") : null),
      id.configured && id.configured !== si ? el("span", { class: "muted", text: " · " + t("configured", { v: code(id.configured) }) }) : null),
    ev ? el("p", { class: "small muted" }, t("identityEvidence") + " ", ev.url ? el("span", { class: "mono", text: ev.url }) : null, ev.retrievedAt ? " · " + ev.retrievedAt : null, ev.quote ? el("q", { text: ev.quote }) : null) : null,
    idRows.length ? smallTable([t("role"), asked ? t("requestedModel") : null, t("returnedModel"), timedAt ? t("calledAt") : null].filter(Boolean), idRows) : null);

  // Fingerprints of the observed role (the student in calibration, the tutor in evaluation).
  const target = id.roles.find(g => g.role === id.target);
  const noFp = !!target && target.fingerprints.length === 1 && target.fingerprints[0].value === undefined && !id.multipleFingerprints;
  if (noFp) gone.push(t("fingerprint"));
  const fpBlock = noFp ? null : el("div", { class: "block" }, el("h4", { text: t("fingerprintTitle", { r: t("role_" + id.target) }) }),
    !target ? el("p", { class: "small muted", text: t("none") }) :
      smallTable([t("fingerprint"), { text: t("conversations"), num: true }, { text: t("adopted"), num: true }, { text: t("supersededCol"), num: true }],
        target.fingerprints.map(f => el("tr", null, el("td", { class: "mono small", text: fpText(f.value) }), el("td", { class: "num", text: f.conversations }),
          el("td", { class: "num", text: f.adopted }), el("td", { class: "num", text: f.superseded })))),
    id.multipleFingerprints ? el("p", { class: "small stopped", text: t("multipleFingerprints") }) : null);

  // Cache: the observed calls with their denominator, and the batch's own summary as written.
  const scripted = cache.models.filter(m => m.observed === 0 && m.unknown === 0 && m.noInput > 0);
  const cRows = cache.models.filter(m => !scripted.includes(m)).map(m => el("tr", null, el("td", { class: "mono small", text: m.model }),
    el("td", { class: "num", text: m.calls === m.unrecorded ? t("notRecorded") : m.observed + " / " + m.calls }),
    el("td", { class: "num", text: m.observed ? fmtInt(m.hitTokens) : "—" }), el("td", { class: "num", text: m.observed ? fmtInt(m.missTokens) : "—" }),
    el("td", { class: "num", text: pct1(m.hitRate) }),
    el("td", { class: "num small", "data-tip": t("batchCacheTip"), text: !m.batch ? "—" : m.batch.hitRate != null ? pct1(m.batch.hitRate) : t("unknownWhole") })));
  const noCache = recs.length > 0 && !cache.recorded;
  if (noCache) gone.push(t("cacheTitle"));
  const cacheBlock = noCache ? null : el("div", { class: "block" }, el("h4", { text: t("cacheTitle") }),
    !recs.length ? el("p", { class: "small muted", text: t("noBatchRecords") }) :
      smallTable([t("model"), { text: t("observed"), num: true }, { text: t("hitTokens"), num: true }, { text: t("missTokens"), num: true }, { text: t("hitRateObserved"), num: true }, { text: t("batchSummary"), num: true }], cRows),
    scripted.length ? el("p", { class: "small faint", text: t("scriptedNoInput", { m: scripted.map(m => m.model).join(", ") }) }) : null);

  // Transport errors and retries, with what became of the conversation.
  // What went wrong and what came of it lead, in the width the plate has; the numbers of the call stand behind.
  const waited = tr.some(x => x.retry);
  const tRows = tr.map(x => el("tr", null, el("td", { class: "tr-what " + (x.error ? "stopped" : "muted"), text: x.error ? code(x.error) : t("retryOk") }),
    el("td", null, x.replacedBy ? [t("replacedBy") + " ", runButton(x.replacedBy)] : code(x.status === "unscored" ? x.endReason : x.status)),
    el("td", null, runButton(x.runId)), el("td", { class: "small", text: t("role_" + x.role) }), el("td", { class: "num small", text: "#" + x.n }),
    waited ? el("td", { class: "num small", text: x.retry ? (x.retryDelayMs / 1000).toFixed(1) + " s" : "—" }) : null,
    el("td", { class: "num small", text: x.costEstimated ? t("atReservation", { v: usd(x.usd) }) : usd(x.usd) })));
  const trBlock = el("div", { class: "block" + (tr.length ? " bc-wide" : "") }, el("h4", { text: t("transportTitle") }),
    tr.length ? smallTable([t("error"), t("then"), t("conversation"), t("role"), { text: t("call"), num: true }, waited ? { text: t("retryWait"), num: true } : null, { text: t("charged"), num: true }].filter(Boolean), tRows, "tr-table")
      : el("p", { class: "small muted", text: t("noTransport") }));

  // What the observed role's calls used (the student in calibration, the tutor in evaluation); "not measured" is never 0.
  const u = M.usageOf(recs, id.target);
  const uKv = (k, v, tip) => el("div", null, el("dt", { text: k }), el("dd", { class: "num", text: v, "data-tip": tip || null }));
  const noSplit = !u.reasoning.known && !u.visible.known;
  const useBlock = el("div", { class: "block bc-wide" }, el("h4", { text: t("u_tutorTitle", { r: t("role_" + id.target) }) }),
    !u.calls ? el("p", { class: "small muted", text: t("none") }) : el("dl", { class: "use-line" }, uKv(t("u_calls"), fmtInt(u.calls)),
      uKv(t("cu_output"), sumText(u.output), covText(u.output, u.calls)), noSplit ? null : [uKv(t("cu_reasoning"), sumText(u.reasoning), covText(u.reasoning, u.calls)),
        uKv(t("cu_visible"), sumText(u.visible), covText(u.visible, u.calls))], uKv(t("cu_truncated"), u.truncated.known ? String(u.truncated.total) : t("notMeasured"), covText(u.truncated, u.calls)),
      uKv(t("cu_usd"), usdShort(u.usd.total), [u.usd.total == null ? null : usdFine(u.usd.total), covText(u.usd, u.calls)].filter(Boolean).join(" · ")), uKv(t("cu_latency"), latText(u.latency.median), covText(u.latency, u.calls)), uKv(t("cu_p90"), latText(u.latency.p90))));
  if (u.calls && noSplit) gone.push(t("u_split"));
  return el("div", { class: "bcalls-body" }, idBlock, fpBlock, cacheBlock, trBlock, useBlock,
    gone.length ? el("p", { class: "small muted bc-wide bc-gone", text: t("goneList", { l: st.lang === "zh" ? gone.join("、") : gone.join(", ").toLowerCase() }) }) : null,
    el("div", { class: "bcalls-foot" }, el("button", { type: "button", class: "btn-quiet", "data-tip": t("exportNote"), onclick: () => exportPack(raw.batchId) }, t("exportPack") + " ↓")));
}

// ---------- review pack ----------
// Builds a .zip in this tab from the files already opened: the batch's records (superseded ones too), its batch file,
// report, expectations, content review, gate or final outputs, probe file and index lines, byte for byte, plus derived
// tables (one row per record, per review item and per student message), a manifest an agent can read first, a README
// and SHA-256 sums. Nothing is uploaded and nothing is re-run.
async function exportPack(batchId) {
  const d = st.dataset, P = globalThis.PremiumReviewPack;
  if (!d || !P) return;
  const src = st.files, synthetic = !src;
  const folder = "review-pack-" + batchId + "/";
  const files = [];
  const raw = async (s, value) => (s ? new Uint8Array(await s.file.arrayBuffer()) : JSON.stringify(value) + "\n");
  const add = (path, data, role, extra) => files.push({ path, data, role, ...(extra || {}) });
  const base = p => p.split("/").pop();
  const recs = d.runs.filter(r => r.batchId === batchId);
  const sup = d.supersededBy || {};
  for (const r of recs) add("records/" + r.runId + ".json", await raw(src && src.records.get(r.runId), r), "record", { runId: r.runId, adopted: !sup[r.runId] });
  const batch = d.batches.find(b => b.batchId === batchId);
  if (batch) add("batches/" + batchId + ".json", await raw(src && src.batches.get(batchId), batch), "batch");
  const report = d.reports.get(batchId);
  if (report) add("calibration-report-" + batchId + ".json", await raw(src && src.reports.get(batchId), report), "checker-report");
  const c = M.calibrationOf(d, batchId), L = M.packLayers(d, batchId);
  if (c.expectations) {
    const s = src && src.expectations.find(x => x.value === c.expectations);
    add(s ? base(s.path) : "expectations.json", await raw(s, c.expectations), "expectations");
  }
  // The content review and every gate or final output that names this batch, as the reviewer and the checker wrote them.
  // One read only from a folder none of the batch's own files came from goes in as written, marked as from that folder
  // and not counted as this batch's evidence (foreignFolders, app/02).
  const review = d.reviews.get(batchId), reviewAway = review ? foreignFolders(batchId, "review", review) : null;
  const awayAt = c.final.outputs.map(o => foreignFolders(batchId, "gate", o.gate)), away = { review: reviewAway, outputs: [] };
  const awayEn = f => (f ? " · read from another folder (" + f.map(folderWord).join(", ") + "), not where this batch's files are: NOT counted as this batch's evidence" : "");
  const awayZh = f => (f ? " · 读自另一个文件夹（" + f.map(folderWord).join("、") + "），不是本批次文件所在处：不计为本批次的证据" : "");
  if (review) add("content-review-" + batchId + ".json", await raw(src && src.reviews.get(batchId), review), "content-review", reviewAway ? { readFrom: reviewAway } : null);
  for (const [i, o] of c.final.outputs.entries()) {
    const s = src && src.gates.find(x => x.value === o.gate), f = awayAt[i];
    if (f) away.outputs.push({ kind: o.kind, scope: o.scope, verdict: o.verdict, readFrom: f });
    add(s ? base(s.path) : "gate-" + o.scope + ".json", await raw(s, o.gate), o.kind === "final" ? "final-output" : "gate-output", f ? { readFrom: f } : null);
  }
  if (c.probeSet) {
    const s = src && src.probeSets.find(x => x.value === c.probeSet);
    add(s ? base(s.path) : "probes.json", await raw(s, c.probeSet), "probe-set");
  }
  // index.jsonl: only this batch's lines, each line exactly as it was, from every runs folder that was opened.
  const indexTexts = src ? await Promise.all([...src.indexes.values()].map(x => x.file.text())) : globalThis.PREMIUM_SAMPLE && globalThis.PREMIUM_SAMPLE.index != null ? [globalThis.PREMIUM_SAMPLE.index] : [];
  const indexText = indexTexts.length ? indexTexts.map(text => (text.match(/[^\n]*\n|[^\n]+$/gu) || [])
    // Each line keeps its own line end. (No look-behind here: older Safari lacks it.)
    .filter(line => { try { return JSON.parse(line).batchId === batchId; } catch { return false; } }).join("")).join("") : null;
  if (indexText != null) add("index.jsonl", indexText, "index");
  const exportedAt = new Date().toISOString();
  const reviewRows = M.reviewItemRows(d, batchId), messageRows = M.messageRows(d, batchId);
  add("review-index.csv", P.csv(M.REVIEW_COLUMNS, M.reviewIndex(d, batchId)), "derived-table", { rows: recs.length, columns: M.REVIEW_COLUMNS });
  if (reviewRows.length) add("review-items.csv", P.csv(M.REVIEW_ITEM_COLUMNS, reviewRows), "derived-table", { rows: reviewRows.length, columns: M.REVIEW_ITEM_COLUMNS });
  add("messages.csv", P.csv(M.MESSAGE_COLUMNS, messageRows), "derived-table", { rows: messageRows.length, columns: M.MESSAGE_COLUMNS });
  // Notes written in this browser on these records, when there are any. They are a reader's notes, not evidence.
  const noteRows = M.noteRows(d, batchId, allNotes());
  if (noteRows.length) add("notes.csv", P.csv(M.NOTE_COLUMNS, noteRows), "reader-notes", { rows: noteRows.length, columns: M.NOTE_COLUMNS });
  const hasRole = role => files.some(f => f.role === role);
  const got = (role, what) => { const ok = hasRole(role), w = what ? " (" + what + ")" : ""; return [(ok ? "included" : "not loaded") + w, (ok ? "已附" : "未载入") + w]; };
  const m = L.machine, rv = L.review;
  const numEn = x => (x == null ? "not measured" : String(x)), numZh = x => (x == null ? "未测" : String(x));
  const readme = P.readme("TutorBench Observatory · review pack", "TutorBench Observatory · 复核包"), say = readme.say;
  const kindWord = batch && batch.kind ? " (" + batch.kind + (L.gate ? ", gate " + L.gate : "") + (L.phase ? ", " + L.phase : "") + ")" : "";
  const cardList = L.cards.map(x => x.id + "@" + x.version + " (" + x.records + ")").join(", ");
  say("Batch: " + batchId + kindWord, "批次：" + batchId + kindWord);
  say("Class: " + L.class, "类别：" + { diagnostic: "诊断", calibration: "正式校准", evaluation: "导师评测" }[L.class] + "（" + L.class + "）");
  say("Cards: " + (cardList || "none"), "题目：" + (cardList || "没有"));
  if (L.cards.length > 1) say("  manifest.card is only " + (L.cardFrom === "report" ? "the card the report names" : "the first record's card") + "; manifest.cards lists all.",
    "  manifest.card 只是" + (L.cardFrom === "report" ? "报告写的那张" : "第一条记录的那张") + "，全部见 manifest.cards。");
  say("Exported: " + P.when(exportedAt), "导出时间：" + P.when(exportedAt));
  say("Source: " + (synthetic ? "synthetic sample bundled with the page; JSON re-serialised, NOT original bytes" : "folder \"" + (st.source.name || "") + "\", original bytes"),
    "来源：" + (synthetic ? "页面自带的合成示例，JSON 重新序列化，不是原始字节" : "打开的文件夹“" + (st.source.name || "") + "”，原始字节"));
  say("");
  say("Read first: manifest.json (what is here, the three layers, every file with its role and SHA-256)", "先读：manifest.json（包里有什么、三层结论、每个文件的用途和哈希）");
  say("");
  say("INSIDE", "【包里有】");
  const over = recs.filter(r => sup[r.runId]).length;
  say("- records/: " + recs.length + " records of this batch, " + over + " superseded", "- records/：本批全部 " + recs.length + " 条记录，其中 " + over + " 条已被替代");
  if (batch) say("- batches/" + batchId + ".json: the batch file", "- batches/" + batchId + ".json：批次文件");
  if (report) say("- calibration-report-" + batchId + ".json: the checker's report", "- calibration-report-" + batchId + ".json：检查器的报告");
  if (indexText != null) say("- index.jsonl: this batch's lines, unchanged", "- index.jsonl：本批的行，原样");
  const gotExp = got("expectations"), gotRev = got("content-review", review ? review.status : null), gotProbe = got("probe-set", (batch && batch.probeSetVersion) || null);
  say("- expectations: " + gotExp[0], "- 预期（expectations）：" + gotExp[1]);
  say("- content review: " + gotRev[0] + awayEn(reviewAway), "- 内容复核：" + gotRev[1] + awayZh(reviewAway));
  say("- gate or final outputs: " + (c.final.outputs.map((o, i) => o.kind + " " + o.scope + " " + o.verdict + awayEn(awayAt[i])).join(", ") || "none"),
    "- 关口或最终结论：" + (c.final.outputs.map((o, i) => o.kind + " " + o.scope + " " + o.verdict + awayZh(awayAt[i])).join("，") || "没有"));
  say("- probe file: " + (c.probes ? gotProbe[0] : "not a probe batch"), "- 探针文件：" + (c.probes ? gotProbe[1] : "不是探针批次"));
  say("- review-index.csv: one row per record. Checker results are copied from the report; counts come from the records.", "- review-index.csv：每段对话一行。检查器结论照抄报告，计数来自记录。");
  say("  observatory_link is where the record opens in the Observatory: add it to the end of the page's address (index.html), then open the same runs folder.",
    "  observatory_link 是这段在 Observatory 里的位置：接在页面地址（index.html）后面，再打开同一个 runs 文件夹。");
  if (reviewRows.length) say("- review-items.csv: one row per checker review item, machine label beside the reviewer's decision and the result by the rules", "- review-items.csv：每个复核项一行：机器标记、复核决定、按规则的结果");
  else say("- review-items.csv: not written, the report has no review items", "- review-items.csv：没有这张表，报告里没有复核项");
  say("- messages.csv: one row per student message of every attempt, kept or sent back: raw output, model text and events, injected text, runner and dropped events, final text, and the call's tokens (reasoning and visible), latency, finish reason and truncation",
    "- messages.csv：每条学生消息一行（含退回的）：原始输出、模型原话和事件、注入、runner 加的和丢掉的事件、最终消息，以及这次调用的 Token（推理和可见）、延迟、结束原因和是否截断");
  if (noteRows.length) say("- notes.csv: " + noteRows.length + " notes written in the exporting browser on these records, each with its message and link. They are a reader's notes, kept in that browser only, and change no result.",
    "- notes.csv：导出这台浏览器里对这些记录记的 " + noteRows.length + " 条笔记，每条带消息位置和链接；只是读者笔记，不影响任何结论。");
  else say("- notes.csv: not written, no notes on these records in this browser", "- notes.csv：没有这张表，这台浏览器里没有这些记录的笔记");
  say("- In the .csv files an apostrophe (') stands before a text a spreadsheet would run as a formula or turn into a date, such as =3/4 or 3/4. records/ keeps every text as it was.",
    "- 表格软件会把 =3/4、3/4 这样的文字当成公式或日期，所以 .csv 里这种文字前面加了一个撇号（'）。records/ 里的原文没有动。");
  say("- SHA256SUMS.txt: SHA-256 of every other file here", "- SHA256SUMS.txt：包内其余文件的 SHA-256");
  say("");
  const inf = L.inference, u = L.usage;
  say("SIMULATED STUDENT", "【模拟学生】");
  if (inf.mixed) say("- Settings: records do not share one inference setting", "- 配置：各条记录的推理配置不统一");
  else say("- Settings: " + [inf.name ? "inference " + inf.name : "inference not recorded", inf.maxOutputTokens != null ? "maxOutputTokens " + inf.maxOutputTokens : null, "temperature " + (inf.temperature == null ? "not recorded" : inf.temperature), "from " + inf.source].filter(Boolean).join(" · "),
    "- 配置：" + [inf.name ? "推理配置 " + inf.name : "推理配置未记录", inf.maxOutputTokens != null ? "maxOutputTokens " + inf.maxOutputTokens : null, "temperature " + (inf.temperature == null ? "未记录" : inf.temperature), "来源 " + inf.source].filter(Boolean).join(" · "));
  say("- Usage: " + u.calls + " calls · output " + numEn(u.outputTokens) + " tokens (reasoning " + numEn(u.reasoningTokens) + ", visible " + numEn(u.visibleOutputTokens) + ") · USD " + numEn(u.usd) + " estimated · median latency " + numEn(u.latencyMs.median) + (u.latencyMs.median == null ? "" : " ms") + ". Not measured is never zero.",
    "- 用量：" + u.calls + " 次调用 · 输出 " + numZh(u.outputTokens) + " Token（推理 " + numZh(u.reasoningTokens) + "，可见 " + numZh(u.visibleOutputTokens) + "）· 估算 " + numZh(u.usd) + (u.usd == null ? "" : " 美元") + " · 延迟中位数 " + numZh(u.latencyMs.median) + (u.latencyMs.median == null ? "" : " 毫秒") + "。未测不等于 0。");
  say("");
  say("THREE LAYERS, KEPT APART", "【三层结论，分开看】");
  const mLine = z => m.verdict + (m.reportVerdict !== m.verdict ? (z ? "（报告总结论 " + m.reportVerdict + "）" : " (report verdict " + m.reportVerdict + ")") : "") + (z ? " · 检查器 " : " · checker ") + (m.checkerRevision || "v" + m.checkerVersion)
    + " · " + m.runsPassing + "/" + m.runs + (z ? " 段通过，" : " runs, ") + m.groupsPassing + "/" + m.groups + (z ? " 组通过" : " groups");
  say("- Machine verdict: " + (m ? mLine(false) : c.cannotCheck ? "CANNOT_CHECK" : "no report loaded"), "- 机器判定：" + (m ? mLine(true) : c.cannotCheck ? "CANNOT_CHECK" : "未载入报告"));
  const rev = L.class === "diagnostic" ? ["not required for a diagnostic batch", "诊断批次不需要"]
    : !rv.required && !review ? (report && report.humanReviewPending === true ? ["pending (report: humanReviewPending)", "待复核（报告：humanReviewPending）"] : ["no review items", "没有复核项"])
      : !review ? ["no review file loaded", "未载入复核文件"]
        : [rv.status + " · " + rv.counts.decided + "/" + rv.counts.items + " decided, " + rv.counts.fails + " failed, " + rv.counts.overrides + " overrides, " + rv.counts.pending + " pending" + awayEn(reviewAway),
          rv.status + " · 已决定 " + rv.counts.decided + "/" + rv.counts.items + "，不通过 " + rv.counts.fails + "，改判 " + rv.counts.overrides + "，待定 " + rv.counts.pending + awayZh(reviewAway)];
  say("- Content review: " + rev[0], "- 内容复核：" + rev[1]);
  const fin = L.final.refused ? ["refused, a final verdict never takes a diagnostic batch", "不适用，最终结论不收诊断批次"] : !L.final.outputs.length ? ["none loaded; the page never works one out", "未载入，页面不自己算"]
    : [L.final.outputs.map((o, i) => o.kind + " " + o.scope + ": " + o.verdict + (o.reviewStatus ? " (review " + o.reviewStatus + ")" : "") + awayEn(awayAt[i])).join("; "),
      L.final.outputs.map((o, i) => o.kind + " " + o.scope + "：" + o.verdict + (o.reviewStatus ? "（复核 " + o.reviewStatus + "）" : "") + awayZh(awayAt[i])).join("；")];
  say("- Final verdict: " + fin[0], "- 最终结论：" + fin[1]);
  say("");
  say("NOT INCLUDED", "【没有放进来】");
  const ignored = src ? src.ignored : [];
  for (const x of ignored) say("- " + x.path + " (" + x.size + " bytes): in the opened folder, not read by the page", "- " + x.path + "（" + x.size + " 字节）：文件夹里有，页面不读取");
  if (!ignored.length) say("- (no other files in the opened folder)", "- （打开的文件夹里没有其他文件）");
  if (!report && batch && M.isCalibrationKind(batch.kind)) say("- No calibration report was loaded for this batch", "- 这个批次没有载入校准报告");
  say("- Cards, student prompts, the checker, build outputs and launch evidence are not part of a runs folder; attach them separately if the reviewer needs them.", "- 题目、学生提示、检查器、编译产物和启动证据不在 runs 文件夹里，需要时另附。");
  say("");
  say("LIMITS", "【限制】");
  if (L.class === "diagnostic") say("- DIAGNOSTIC: for development only. Do not count these runs toward any gate or final verdict.", "- 诊断批次只用于开发，不计入任何关口或最终结论。");
  say("- The page does not read the ledger database (.premium.sqlite), re-run the checker or check provider invoices.", "- 页面不读账本数据库（.premium.sqlite），不重跑检查器，不核对厂商账单。");
  say("- Costs are the runner's price-table estimates unless an invoice was reconciled.", "- 费用是价格表估算，除非已对账。");
  say("- A SHA-256 sum shows a file has not changed since this export. It is not a signature.", "- 哈希只说明导出后没变，不是签名。");
  add("README.txt", readme.text(), "readme");
  // The manifest lists every file above with its role and hash, then the layers as the page read them.
  const manifest = {
    schema: "tutorbench.observatory-review-pack", schemaVersion: 1, exportedAt,
    source: synthetic ? { kind: "synthetic-sample", originalBytes: false } : { kind: "folder", name: st.source.name || null, runsFolders: src.roots, originalBytes: true },
    ...L,
    counts: { records: recs.length, adopted: recs.filter(r => !sup[r.runId]).length, superseded: recs.filter(r => sup[r.runId]).length, reviewItems: reviewRows.length, studentMessages: messageRows.length, readerNotes: noteRows.length },
    files: files.map(f => ({ path: f.path, role: f.role, bytes: P.bytesOf(f.data).length, sha256: P.sha256(P.bytesOf(f.data)),
      ...(f.runId ? { runId: f.runId, adopted: f.adopted } : {}), ...(f.columns ? { rows: f.rows, columns: f.columns } : {}),
      ...(f.readFrom ? { readFrom: f.readFrom, countedAsEvidence: false } : {}) })),
    ...(away.review || away.outputs.length ? { readElsewhere: away } : {}),
    notRead: ignored.map(x => ({ path: x.path, bytes: x.size })),
    rules: [
      "Machine verdict, content review and final verdict are separate layers; the page copies each from its own file and never derives one from another.",
      "A diagnostic batch needs no content review, and no gate or final verdict may count it.",
      "An undecided needs_review item counts as fail once the review is complete; auto_fail passes only with an override.",
      "Usage counts that no call carried are null (not measured), never zero; known gives how many calls carried each.",
      "card is one card: the one the checker's report names (cardFrom report), else the first record's card (cardFrom first-record). cards lists every card version the records cover, with languages and record counts.",
      "notes.csv (role reader-notes), when present, holds notes a reader wrote in the exporting browser. It is not evidence, and no layer reads it.",
      "A content review or gate output with readFrom was read only from a folder none of this batch's own files came from. It is included as written and is not counted as this batch's evidence; the layers above copy it as the file says.",
    ],
  };
  add("manifest.json", JSON.stringify(manifest, null, 2) + "\n", "manifest");
  files.push({ path: "SHA256SUMS.txt", data: files.map(f => P.sha256(P.bytesOf(f.data)) + "  " + f.path).join("\n") + "\n" });
  saveZip(P.zip(files.map(f => ({ path: folder + f.path, data: f.data })), exportedAt), "review-pack-" + batchId + ".zip");
}
