// Observatory, part 8 of 24: The Probes view.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global twinFields, listJoin, colon, remark, $, M, afterReview, batchOption, calibLayers, ckLine, clear, code, el, eventWords, langName, langShort, openRun, pip,
  plateHead, render, select, shortHash, st, studentField, t, tOr, answerLine, answerProbes */
/* exported renderProbes */

// ---------- Probes ----------
// One probe batch at a time: each probe in both languages, the fixed history prefix it starts from, and every repeat's
// target message as its parts (what the model returned, what it wrote, what the runner injected, what was kept).
// Machine counts come from the report and counts after review from the gate file; the page never re-judges.
const shaHex = text => { const P = globalThis.PremiumReviewPack; return P ? P.sha256(P.bytesOf(text)) : null; };
function renderProbes() {
  const d = st.dataset, list = M.probeBatches(d);
  if (!list.some(b => b.batchId === st.probe)) { st.probe = list.length ? list[0].batchId : null; st.probeSel = null; }
  if (!st.probe) return;
  const pv = M.probeView(d, st.probe, shaHex), c = pv.calibration;
  // The page opens on a probe that did not hold, as its answer names it; with none, on the first.
  if (!pv.probes.some(p => p.probeId === st.probeSel)) {
    const fell = pv.probes.find(p => pv.langs.some(l => { const g = p.langs[l].group, after = afterReview(c, p.probeId, l); return after ? !after.pass : !!g && !g.pass; }));
    st.probeSel = fell ? fell.probeId : pv.probes.length ? pv.probes[0].probeId : null; st.probeRun = null;
  }
  const box = $("probe");
  box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "probe-title", text: t("probesTitle") }), st.view === "dossier" ? null : answerLine(answerProbes(pv))),
    list.length > 1 && st.view !== "dossier" ? el("div", { class: "filters" }, select("probe-batch", t("probeBatch"), st.probe, list.map(b => [b.batchId, batchOption(b)]),
      v => { st.probe = v; st.probeSel = null; render(); })) : el("span", { class: "mono muted", text: st.probe })));
  const left = el("div", { class: "probe-left" });
  box.append(calibLayers(c), left);
  renderProbeMatrix(left, pv);
  renderProbeDetail(pv);
}
// A check that is true, false or unknown, as a short mark with its full words in a tip.
const pcheck = (ok, short, yes, no, unknown) => el("span", { class: "pcheck " + (ok === true ? "ok" : ok === false ? "bad" : "na"), "data-tip": ok === true ? yes : ok === false ? no : unknown },
  (ok === true ? "✓ " : ok === false ? "✕ " : "– ") + short);
// The fixed history was checked three ways. When all three agree one tick says so (nothing, under the flowers of the table);
// a check that failed or could not be made is always named.
function prefixChecks(x, quiet) {
  const all = [[x.runs.length ? x.sameAcrossRuns : null, t("pc_same"), t("prefixSame", { n: x.runs.length }), t("prefixDiffers"), t("hashNone")],
    [x.hashMatches, t("pc_hash"), t("hashOk"), t("hashBad"), t("hashNone")], [x.matchesFile, t("pc_file"), t("fileOk"), t("fileBad"), t("fileNone")]];
  const odd = all.filter(c => c[0] !== true);
  if (!odd.length) return quiet ? null : el("span", { class: "pchecks" }, el("span", { class: "pcheck ok", "data-tip": all.map(c => c[2]).join("\n") }, "✓ " + t("pc_all")));
  return el("span", { class: "pchecks" }, odd.map(c => pcheck(...c)));
}
// Plate I: probes down, languages across. The large figure is the machine count; the gate's count after review sits below.
function renderProbeMatrix(box, pv) {
  const c = pv.calibration;
  box.append(plateHead("I", "probe-matrix-title", t("plateProbes"), null, null, t("pk_probes")));
  const head = el("tr", null, el("th", { text: t("colProbe") }), pv.langs.map(l => el("th", { text: langName(l) })));
  const rows = pv.probes.map(p => {
    const on = p.probeId === st.probeSel;
    return el("tr", { class: "prow" + (on ? " on" : "") },
      el("th", { scope: "row" }, el("div", { class: "pwho" }, el("button", { type: "button", class: "pname", "aria-pressed": on ? "true" : "false", onclick: () => { st.probeSel = p.probeId; st.probeRun = null; clear($("probe-detail")); renderProbeDetail(pv); markSel(); if ($("probe-detail").getBoundingClientRect().top > window.innerHeight * .7) $("probe-detail").scrollIntoView({ block: "start" }); } },
        el("strong", { class: "mono", text: p.probeId }), p.gate ? el("span", { class: "tag", text: tOr("gateOne_" + p.gate, p.gate) }) : null),
        p.purpose ? el("span", { class: "small muted ppurpose", text: remark(p.purpose) }) : null,
        p.target ? el("span", { class: "small faint", text: t("probeTarget") + " · " + t("targetN", { n: p.target }) }) : null)),
      pv.langs.map(l => {
        const x = p.langs[l], g = x.group, after = afterReview(c, p.probeId, l);
        return el("td", { class: "pcell" }, el("span", { class: "pc-lang small faint", text: langName(l) }),
          el("div", { class: "cnum" + (g ? (g.pass ? " pass" : " fail") : " none") },
            g ? [el("span", { class: "n", text: String(g.passing) }), el("span", { class: "of", text: t("groupOf", { n: g.runs }) })] : el("span", { class: "of", text: t("groupNoReport", { n: x.runs.length }) }),
            g && !g.optional ? el("span", { class: "gmark" }, pip(g.pass ? "good" : "fail"), t(g.pass ? "groupPass" : "groupFail")) : null,
            after ? el("span", { class: "gmark after" + (after.pass ? "" : " fail"), "data-tip": t("afterReviewTip") }, t("afterReview", { p: after.passing, n: after.runs })) : null),
          studentField(x.runs, "pfield", p.probeId + " · " + langName(l)),
          prefixChecks(x, true));
      }));
  });
  for (const tr of rows) twinFields([...tr.querySelectorAll(".field")]);
  const others = pv.others.map(p => el("tr", { class: "prow off" }, el("th", { scope: "row" }, el("div", { class: "pwho" }, el("span", { class: "pname off" }, el("strong", { class: "mono", text: p.probeId }),
    p.gate ? el("span", { class: "tag", text: tOr("gateOne_" + p.gate, p.gate) }) : null), p.purpose ? el("span", { class: "small faint ppurpose", text: remark(p.purpose) }) : null)),
  el("td", { class: "small faint", colspan: String(pv.langs.length), text: t("notInBatch") })));
  const table = el("table", { class: "ptable glass", "data-plot": "probes", "data-widest": "58", "data-even": "", "aria-labelledby": "probe-matrix-title" }, el("thead", null, head), el("tbody", null, rows, others));
  box.append(el("div", { class: "scroll-x" }, table));
  function markSel() { table.querySelectorAll(".prow").forEach((tr, i) => { const p = pv.probes[i], on = !!p && p.probeId === st.probeSel; tr.classList.toggle("on", on); const b = tr.querySelector(".pname"); if (b && p) b.setAttribute("aria-pressed", on ? "true" : "false"); }); }
}
// Plate II: one probe in detail, beside the table that chooses it: the fixed prefix, then one repeat's target message on a
// single sheet, both languages on it.
function renderProbeDetail(pv) {
  const box = $("probe-detail"), p = pv.probes.find(x => x.probeId === st.probeSel);
  if (!p) return;
  box.append(plateHead("II", "probe-detail-title", t("plateProbe", { p: p.probeId }),
    el("dl", { class: "kv pmeta" }, [[t("probeMeta"), remark(p.purpose)], [t("probeTarget"), p.target ? t("targetN", { n: p.target }) : null], [t("probeTape"), p.tutorSource],
      [t("probeProtocol"), p.protocolVersion], [t("probeSet"), pv.set ? pv.set.probeSetVersion : (pv.calibration.batch || {}).probeSetVersion]].filter(x => x[1])
      .flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })])), null, t("pk_probe")));
  // The fixed prefix, line by line, the languages side by side.
  const lens = pv.langs.map(l => p.langs[l].prefix.length), n = Math.max(0, ...lens);
  const pre = el("details", { class: "prefix" }, el("summary", null, el("span", { text: t("prefixTitle", { n }) }), pv.langs.map(l => el("span", { class: "small faint" }, langName(l) + " ", prefixChecks(p.langs[l])))));
  const grid = el("div", { class: "pgrid", style: "--langs:" + pv.langs.length });
  grid.append(...pv.langs.map(l => el("div", { class: "pgh small faint" }, langName(l), " · ", el("span", { class: "mono", "data-tip": p.langs[l].prefixHash || null, text: p.langs[l].prefixHash ? shortHash(p.langs[l].prefixHash) : t("hashNone") }))));
  for (let i = 0; i < n; i++) for (const l of pv.langs) {
    const line = p.langs[l].prefix[i];
    // "pl-" keeps the role from colliding with the overview's .tutor rows.
    grid.append(line ? el("div", { class: "pline pl-" + line.role },
      el("div", { class: "who small" }, el("span", { class: "pl-lang faint", text: langName(l) }), el("strong", { text: line.role === "student" ? t("student") : t("tutor") }),
        line.role === "student" ? (line.fixed ? el("span", { class: "tag", text: t("fixedOpening") }) : null) : el("span", { text: t("turnN", { n: line.turn }) }),
        line.state ? el("span", { text: t("stage", { s: line.state.stage }) }) : null, line.state ? (line.state.events || []).map(e => el("span", { class: "tag", "data-tip": t("eventTip", { e }), text: eventWords(e) })) : null,
        line.source ? el("span", { class: "mono faint", text: line.source }) : null),
      el("div", { class: "text", text: line.text })) : el("div", { class: "pline empty" }));
  }
  pre.append(grid);
  box.append(pre);
  // The repeats at the left, each with how it ended in every language; the chosen one on the sheet.
  const reps = Math.max(0, ...pv.langs.map(l => p.langs[l].runs.length)), human = p.expectation && p.expectation.human;
  if (!reps) return;
  // The try to read first: one a reviewer made a fail, else one the checker failed, else the first.
  if (st.probeRun == null || !(st.probeRun < reps)) {
    const tries = Array.from({ length: reps }, (_, i) => pv.langs.map(l => p.langs[l].runs[i]).filter(Boolean));
    const at = [xs => xs.some(byHand), xs => xs.some(x => x.check && !x.check.pass)].map(f => tries.findIndex(f)).find(i => i >= 0);
    st.probeRun = at == null ? 0 : at;
  }
  const sheet = el("div", { class: "tsheet", style: "--langs:" + pv.langs.length, "aria-live": "polite" });
  const show = i => {
    st.probeRun = i;
    clear(sheet).append(...pv.langs.map(l => targetSheet(p.langs[l].runs[i], l, human && human[l])));
    for (const [n, b] of [...tries.children].entries()) b.setAttribute("aria-pressed", n === i ? "true" : "false");
    if (st.probeShown !== p.probeId + i && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) for (const n of sheet.children) n.animate({ opacity: [0, 1], transform: ["translateY(7px)", "none"] }, { duration: 240, easing: "ease-out" });
    st.probeShown = p.probeId + i;
  };
  const tries = el("div", { class: "tries", role: "group", "aria-label": t("probeTries") }, Array.from({ length: reps }, (_, i) => {
    const xs = pv.langs.map(l => [l, p.langs[l].runs[i]]).filter(x => x[1]);
    return el("button", { type: "button", class: "try", onclick: () => show(i) },
      el("span", { class: "try-n", text: t("repeatN", { n: xs.length ? xs[0][1].record.repeat.index : i + 1 }) }),
      el("span", { class: "try-ends" }, xs.map(([l, x]) => el("span", null, pip(byHand(x) ? "fail" : x.check ? (x.check.pass ? "good" : "fail") : "calibration"), langShort(l)))),
      xs.map(([l, x]) => [l, oddWords(x)]).filter(x => x[1].length).map(([l, w]) => el("span", { class: "try-odd", text: langShort(l) + colon() + listJoin(w) })));
  }));
  tries.addEventListener("keydown", e => {
    const to = { ArrowDown: 1, ArrowUp: -1 }[e.key], b = to && tries.children[st.probeRun + to];
    if (b) { e.preventDefault(); show(st.probeRun + to); b.focus(); }
  });
  box.append(el("div", { class: "probe-read" }, tries, sheet));
  show(st.probeRun);
}
// What the model returned, what it wrote and what was kept usually say the same. Where they do not, the sheet marks it:
// what the runner added is underlined, a text that was changed stands under the one kept, a dropped event is struck.
function partsOf(pt) {
  const same = (a, b) => String(a ?? "").trim() === String(b ?? "").trim(), inj = pt.injected && pt.injected.text ? pt.injected.text : null, final = pt.final ?? "";
  const added = inj && final.trimEnd().endsWith(inj.trim()) ? final.trimEnd().slice(0, -inj.trim().length) : null, own = added == null ? final : added;
  let said;
  try { said = JSON.parse(pt.raw).message; } catch { said = null; }
  return { own: own.trimEnd(), inj, joined: added != null, model: pt.v6 && !same(own, pt.modelMessage) ? pt.modelMessage ?? "" : null, raw: pt.v6 && !same(said, pt.modelMessage) ? pt.raw ?? "" : null, dropped: pt.droppedEvents || [] };
}
// What was not plain in one try, in a few words each: sent back, a text that was changed, another format, a dropped mark.
const byHand = x => x.review.find(i => i.decision === "fail" && i.machine !== "auto_fail");
const oddWords = x => { const q = x.parts && x.parts.v6 ? partsOf(x.parts) : null, no = byHand(x); return [no ? t(no.machine === "auto_pass" ? "oddTurned" : "oddHand") : null, x.rejected.length ? t("oddSent", { n: x.rejected.length }) : null, x.discarded ? t("oddDiscarded", { n: x.discarded }) : null, q && q.model != null ? t("oddText") : null, q && q.raw != null ? t("oddFormat") : null, q && q.dropped.length ? t("oddDropped") : null].filter(Boolean); };
function targetSheet(x, lang, asked) {
  if (!x) return el("div", { class: "tcard empty" });
  const r = x.record, pt = x.parts, ck = x.check, q = pt ? partsOf(pt) : null;
  const card = el("article", { class: "tcard" }, el("header", { class: "tc-head" }, el("strong", { text: langName(lang) }),
    // Where the reviewer failed what the machine let through, the head says the reviewer's word, not the machine's.
    ck && ck.pass && byHand(x) ? el("span", { class: "state", "data-tip": t("headByHandTip") }, pip("fail"), t("headByHand"))
      : ck ? el("span", { class: "state" }, pip(ck.pass ? "good" : "fail"), t(ck.pass ? "v_PASS" : "v_FAIL")) : el("span", { class: "small faint", text: t("sHeadNone") }),
    el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(r.runId, false, x.n ? { n: x.n } : null) }, t("openLeaf"))));
  if (asked) card.append(el("p", { class: "tc-asked" }, el("span", { class: "small faint", text: t("probeExpect") }), remark(asked)));
  if (!pt) { card.append(el("p", { class: "small faint", text: t("noData") })); return card; }
  card.append(el("div", { class: "tc-text" }, el("p", { class: "text", text: q.own }), q.inj && q.joined ? el("p", { class: "text by-runner" }, el("span", { text: q.inj }), el("small", { text: t("byRunner") })) : null));
  const evs = pt.state && pt.state.events || [], runner = new Set(pt.runnerEvents || []);
  if (pt.state) card.append(el("p", { class: "tc-marks" }, el("span", { text: t("stage", { s: pt.state.stage }) }),
    evs.map(e => el("span", { "data-tip": t("eventTip", { e }) }, eventWords(e), runner.has(e) ? el("small", { text: t("byRunnerMark") }) : null)),
    q.dropped.map(e => el("span", { class: "struck", "data-tip": t("droppedTag", { e }) }, el("s", { text: eventWords(e) }), el("small", { text: t("droppedMark") }))), pt.state.end ? el("span", { text: t("endMark") }) : null));
  const differ = [q.inj && !q.joined ? ["part_injected", q.inj] : null, q.model != null ? ["part_model", q.model] : null, q.raw != null ? ["part_raw", q.raw] : null].filter(Boolean);
  for (const [k, text] of differ) card.append(el("div", { class: "tc-differ" }, el("span", { class: "small", text: t("differs") + " · " + t(k) }), el("p", { class: k === "part_raw" ? "raw mono" : "text", text })));
  const odd = [pt.format && pt.format !== "json" ? t("formatTag", { f: tOr("fmt_" + pt.format, pt.format) }) : null, pt.fenceStripped ? t("fenceTag") : null,
    x.rejected.length ? el("span", { class: "hint", tabindex: "0", "data-tip": x.rejected.map(rj => (rj.reasons || []).map(code).join(", ")).join(" · "), text: t("sentBackN", { n: x.rejected.length }) }) : null, x.discarded ? t("discarded", { n: x.discarded }) : null].filter(Boolean);
  if (odd.length) card.append(el("p", { class: "tc-odd small" }, odd.map(o => (o instanceof Node ? o : el("span", { text: o })))));
  if (ck && (ck.hard.length || ck.soft.length)) card.append(el("div", { class: "cklines" }, [...ck.hard.map(h => ckLine({ kind: "hard", ...M.parseCheckerLine(h) })), ...ck.soft.map(h => ckLine({ kind: "soft", ...M.parseCheckerLine(h) }))]));
  if (x.review.length) card.append(reviewBadges(x.review));
  card.append(el("details", { class: "parts-box" }, el("summary", { text: t("partsAll") }), partsView(pt)));
  return card;
}
// The four parts of a model-written student message. A record before v6 has only the final text.
function partsView(pt) {
  const part = (k, ...body) => el("div", { class: "part part-" + k }, el("span", { class: "part-name", text: t("part_" + k) }), ...body);
  const evTags = (list, cls) => (list || []).map(e => el("span", { class: "tag" + (cls ? " " + cls : ""), "data-tip": t("eventTip", { e }), text: eventWords(e) }));
  const dropped = new Set(pt.droppedEvents || []);
  if (!pt.v6) return el("div", { class: "parts" }, part("final", el("div", { class: "text", text: pt.final ?? "" }), el("p", { class: "small faint", text: t("noV6") })));
  return el("div", { class: "parts" },
    part("raw", el("pre", { class: "raw mono", text: pt.raw ?? "" })),
    part("model", el("div", { class: "text", text: pt.modelMessage ?? "" }),
      el("div", { class: "tags" }, (pt.modelEvents || []).map(e => el("span", { class: "tag" + (dropped.has(e) ? " struck" : ""), "data-tip": t(dropped.has(e) ? "droppedTag" : "eventTip", { e }), text: eventWords(e) })),
        [...dropped].filter(e => !(pt.modelEvents || []).includes(e)).map(e => el("span", { class: "tag struck", "data-tip": t("droppedTag", { e }), text: eventWords(e) })))),
    part("injected", pt.injected ? [el("div", { class: "text inj", text: pt.injected.text ?? "" }), el("div", { class: "tags" }, el("span", { class: "tag", text: eventWords(pt.injected.kind) }), evTags(pt.runnerEvents, "accent"))]
      : (pt.runnerEvents || []).length ? el("div", { class: "tags" }, evTags(pt.runnerEvents, "accent")) : el("span", { class: "small faint", text: t("noInjection") })),
    part("final", el("div", { class: "text", text: pt.final ?? "" }),
      pt.state ? el("div", { class: "tags" }, el("span", { class: "small faint", text: t("stage", { s: pt.state.stage }) }), evTags(pt.state.events), pt.state.end ? el("span", { class: "tag", text: t("endMark") }) : null) : null));
}
// Review items of one run: the rule as the question it asks, then what the machine and the reviewer said, in words. Where the
// reviewer failed one, or turned the machine's word round, the reason stands there too.
const reviewSay = i => {
  const m = { auto_pass: "pass", auto_fail: "fail" }[i.machine], d = i.decision;
  if (m && d) return t(m === d ? "rvBoth_" + d : "rvTurned_" + d);
  if (d) return t("rvHand_" + d);
  return m ? t("rvOpen_" + m) : i.machine === "needs_review" ? t("rvOpen") : tOr("m_" + i.machine, i.machine) + " · " + t("dec_undecided");
};
const reviewBadges = items => el("ul", { class: "rules-read" }, items.map(i => el("li", { class: i.effective, "data-tip": [i.itemId, i.quote ? "“" + i.quote + "”" : null, i.note ? remark(i.note) : null].filter(Boolean).join("\n") }, el("span", { class: "rule-q", text: remark(i.question) || i.itemId }), el("span", { class: "rule-a" }, pip(i.effective === "pass" ? "good" : i.effective === "fail" ? "fail" : "needs_review"), reviewSay(i) + (i.undecidedFail ? t("rvCounts") : "")),
  i.note && (i.decision === "fail" || i.overridesMachine) ? el("span", { class: "rule-why", text: remark(i.note) }) : null)));
