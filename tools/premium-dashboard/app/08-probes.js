// Observatory, part 8 of 24: The Probes view.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, M, afterReview, batchOption, calibLayers, ckLine, classStrip, clear, code, el, eventWords, langName, openRun, pip,
  plateHead, render, select, shortHash, st, studentField, t, tOr */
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
  if (!pv.probes.some(p => p.probeId === st.probeSel)) st.probeSel = pv.probes.length ? pv.probes[0].probeId : null;
  const box = $("probe");
  box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "probe-title", text: t("probesTitle") })),
    list.length > 1 && st.view !== "dossier" ? el("div", { class: "filters" }, select("probe-batch", t("probeBatch"), st.probe, list.map(b => [b.batchId, batchOption(b)]),
      v => { st.probe = v; st.probeSel = null; render(); })) : el("span", { class: "mono muted", text: st.probe })));
  box.append(classStrip(c.cls), calibLayers(c));
  renderProbeMatrix(box, pv);
  renderProbeDetail(pv);
}
// A check that is true, false or unknown, as a short mark with its full words in a tip.
const pcheck = (ok, short, yes, no, unknown) => el("span", { class: "pcheck " + (ok === true ? "ok" : ok === false ? "bad" : "na"), "data-tip": ok === true ? yes : ok === false ? no : unknown },
  (ok === true ? "✓ " : ok === false ? "✕ " : "– ") + short);
const prefixChecks = x => el("span", { class: "pchecks" },
  pcheck(x.runs.length ? x.sameAcrossRuns : null, t("pc_same"), t("prefixSame", { n: x.runs.length }), t("prefixDiffers"), t("hashNone")),
  pcheck(x.hashMatches, t("pc_hash"), t("hashOk"), t("hashBad"), t("hashNone")),
  pcheck(x.matchesFile, t("pc_file"), t("fileOk"), t("fileBad"), t("fileNone")));
// Plate I: probes down, languages across. The large figure is the machine count; the gate's count after review sits below.
function renderProbeMatrix(box, pv) {
  const c = pv.calibration;
  box.append(plateHead("I", "probe-matrix-title", t("plateProbes")));
  const head = el("tr", null, el("th", { text: t("colProbe") }), pv.langs.map(l => el("th", { text: langName(l) })));
  const rows = pv.probes.map(p => {
    const on = p.probeId === st.probeSel;
    return el("tr", { class: "prow" + (on ? " on" : "") },
      el("th", { scope: "row" }, el("div", { class: "pwho" }, el("button", { type: "button", class: "pname", "aria-pressed": on ? "true" : "false", onclick: () => { st.probeSel = p.probeId; clear($("probe-detail")); renderProbeDetail(pv); markSel(); $("probe-detail").scrollIntoView({ block: "start" }); } },
        el("strong", { class: "mono", text: p.probeId }), p.gate ? el("span", { class: "tag", text: tOr("gate_" + p.gate, p.gate) }) : null),
        p.purpose ? el("span", { class: "small muted ppurpose", text: p.purpose }) : null,
        p.target ? el("span", { class: "small faint", text: t("probeTarget") + " · " + t("targetN", { n: p.target }) }) : null)),
      pv.langs.map(l => {
        const x = p.langs[l], g = x.group, after = afterReview(c, p.probeId, l);
        return el("td", { class: "pcell" }, el("span", { class: "pc-lang small faint", text: langName(l) }),
          el("div", { class: "cnum" + (g ? (g.pass ? " pass" : " fail") : " none") },
            g ? [el("span", { class: "n", text: String(g.passing) }), el("span", { class: "of", text: t("groupOf", { n: g.runs }) })] : el("span", { class: "of", text: t("groupNoReport", { n: x.runs.length }) }),
            g && !g.optional ? el("span", { class: "gmark" }, pip(g.pass ? "good" : "fail"), t(g.pass ? "groupPass" : "groupFail")) : null,
            after ? el("span", { class: "gmark after" + (after.pass ? "" : " fail"), "data-tip": t("afterReviewTip") }, t("afterReview", { p: after.passing, n: after.runs })) : null),
          studentField(x.runs, "pfield", p.probeId + " · " + langName(l)),
          prefixChecks(x));
      }));
  });
  const others = pv.others.map(p => el("tr", { class: "prow off" }, el("th", { scope: "row" }, el("div", { class: "pwho" }, el("span", { class: "pname off" }, el("strong", { class: "mono", text: p.probeId }),
    p.gate ? el("span", { class: "tag", text: tOr("gate_" + p.gate, p.gate) }) : null), p.purpose ? el("span", { class: "small faint ppurpose", text: p.purpose }) : null)),
  el("td", { class: "small faint", colspan: String(pv.langs.length), text: t("notInBatch") })));
  const table = el("table", { class: "ptable glass", "data-plot": "probes", "data-widest": "58", "aria-labelledby": "probe-matrix-title" }, el("thead", null, head), el("tbody", null, rows, others));
  box.append(el("div", { class: "scroll-x" }, table));
  function markSel() { table.querySelectorAll(".prow").forEach((tr, i) => { const p = pv.probes[i], on = !!p && p.probeId === st.probeSel; tr.classList.toggle("on", on); const b = tr.querySelector(".pname"); if (b && p) b.setAttribute("aria-pressed", on ? "true" : "false"); }); }
}
// Plate II: one probe in detail. The prefix lines up across languages; then each repeat's target message, zh beside en.
function renderProbeDetail(pv) {
  const box = $("probe-detail"), p = pv.probes.find(x => x.probeId === st.probeSel);
  if (!p) return;
  box.append(plateHead("II", "probe-detail-title", t("plateProbe", { p: p.probeId }),
    el("dl", { class: "kv pmeta" }, [[t("probeMeta"), p.purpose], [t("probeTarget"), p.target ? t("targetN", { n: p.target }) : null], [t("probeTape"), p.tutorSource],
      [t("probeProtocol"), p.protocolVersion], [t("probeSet"), pv.set ? pv.set.probeSetVersion : (pv.calibration.batch || {}).probeSetVersion]].filter(x => x[1])
      .flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]))));
  // What the expectations ask of the target message, in each language.
  const human = p.expectation && p.expectation.human;
  if (human) box.append(el("div", { class: "pexpect", style: "--langs:" + pv.langs.length }, pv.langs.map(l => el("div", null,
    el("span", { class: "small faint", text: t("probeExpect") + " · " + langName(l) }), el("p", { text: human[l] || "—" })))));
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
  // The repeats: run i in one language beside run i in the other.
  const reps = Math.max(0, ...pv.langs.map(l => p.langs[l].runs.length));
  const rgrid = el("div", { class: "rgrid", style: "--langs:" + pv.langs.length });
  rgrid.append(...pv.langs.map(l => el("div", { class: "rgh" }, el("strong", { text: langName(l) }))));
  for (let i = 0; i < reps; i++) for (const l of pv.langs) {
    const x = p.langs[l].runs[i];
    rgrid.append(x ? targetCard(x, l) : el("div", { class: "tcard empty" }));
  }
  box.append(rgrid);
}
// One run's target message as four parts. Dropped events are struck through; the runner's additions are marked.
function targetCard(x, lang) {
  const r = x.record, pt = x.parts, ck = x.check;
  const head = el("div", { class: "tc-head" },
    el("span", { class: "tc-lang small faint", text: langName(lang) }),
    el("strong", { text: t("repeatN", { n: r.repeat.index }) }),
    ck ? el("span", { class: "state" }, pip(ck.pass ? "good" : "fail"), t(ck.pass ? "v_PASS" : "v_FAIL")) : el("span", { class: "small faint", text: t("sHeadNone") }),
    pt && pt.format ? el("span", { class: "tag" + (pt.format === "json" ? "" : " soft"), text: t("formatTag", { f: tOr("fmt_" + pt.format, pt.format) }) }) : null,
    x.rejected.length ? el("span", { class: "tag soft", "data-tip": x.rejected.map(rj => (rj.reasons || []).map(code).join(", ")).join(" · "), text: t("sentBackN", { n: x.rejected.length }) }) : null,
    x.discarded ? el("span", { class: "tag", text: t("discarded", { n: x.discarded }) }) : null,
    pt && pt.fenceStripped ? el("span", { class: "tag", text: t("fenceTag") }) : null,
    el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(r.runId, false, x.n ? { n: x.n } : null) }, t("openRecord") + " →"));
  const card = el("article", { class: "tcard" }, head);
  if (ck && (ck.hard.length || ck.soft.length)) card.append(el("div", { class: "cklines" }, [...ck.hard.map(h => ckLine({ kind: "hard", ...M.parseCheckerLine(h) })), ...ck.soft.map(h => ckLine({ kind: "soft", ...M.parseCheckerLine(h) }))]));
  if (!pt) { card.append(el("p", { class: "small faint", text: t("noData") })); return card; }
  card.append(partsView(pt));
  if (x.review.length) card.append(reviewBadges(x.review));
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
// Review items of one run: machine label, then the decision and the result by the rules.
const reviewBadges = items => el("div", { class: "rbadges" }, items.map(i => el("span", { class: "rbadge " + i.effective,
  "data-tip": [i.question, i.quote ? "“" + i.quote + "”" : null, i.note].filter(Boolean).join(" · ") || null },
el("span", { class: "mono", text: i.itemId }), " ", tOr("m_" + i.machine, i.machine), " → ", i.decision ? t("dec_" + i.decision) : t("eff_" + i.effective),
i.overridesMachine ? " ↺" : i.undecidedFail ? " ✕" : "")));
