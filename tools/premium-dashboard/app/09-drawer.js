// Observatory, part 9 of 23: The run drawer and the tooltip.
// index.html loads app/00 to app/23 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, HEAD, M, SPH, SPW, SP_ROOM, caseToggle, clear, clsOf, code, colon, copyLink, drawSpecimen, drawStudent, el, fmtInt,
  fpText, inferenceText, kindOf, mark, maxTurnsOf, noteUi, partsView, pcheck, pip, promptName, secs, shaHex,
  shortCommit, shortHash, smallTable, specimenData, specimenTip, st, studentData, studentTip, svg, t, tOr, textBox,
  timelineSection, usd, verdictMark, when, whenShort, whoOf, closeNav */
/* exported openRun */

// ---------- drawer ----------
// A dialog over the page: while it is open the page behind it is inert, so Tab and a screen reader stay inside it.
let lastFocus = null, drawerMsg = null;
const BEHIND_DRAWER = ["app", "skip", "totop"];
function closeDrawer() {
  $("drawer").hidden = true; $("scrim").hidden = true; openRunId = null; drawerMsg = null;
  for (const id of BEHIND_DRAWER) $(id).inert = false;
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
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
    const c = svg("circle", { cx: x(i), cy: y(h), r: 5, fill: leak ? "var(--crit)" : "var(--accent)", stroke: "var(--surface)", "stroke-width": 2, "data-tip": t("turnN", { n: i + 1 }) + " · " + t("level", { h }) + (leak ? " · " + code("leak") : "") });
    s.append(c);
    if (levels.length <= 16) { const lab = svg("text", { x: x(i), y: H - 8, "text-anchor": "middle" }); lab.textContent = String(i + 1); s.append(lab); }
  });
  return el("div", null, s, el("p", { class: "small muted", text: t("helpLevels") }));
}
let openRunId = null;
// focus, when given, is { attempt, n }: open that attempt and scroll to student message n.
function openRun(runId, keepFocus, focus) {
  const d = st.dataset, r = d.runs.find(x => x.runId === runId);
  if (!r) return;
  closeNav();
  if (!keepFocus) lastFocus = document.activeElement;
  if (openRunId !== runId) st.drawerAttempt = null;
  if (focus && focus.attempt != null) st.drawerAttempt = focus.attempt;
  // The student message the drawer was opened at, kept for the address while the same run stays open.
  drawerMsg = focus && focus.n != null ? focus.n : openRunId === runId && keepFocus ? drawerMsg : null;
  openRunId = runId;
  const v = M.runView(r, st.f.version, d.latestCard, d.supersededBy), s = v.scoring, m = s && s.merged;
  const box = clear($("drawer"));
  box.append(el("div", { class: "drawer-head" },
    el("div", { class: "ids" }, el("span", { class: "kicker", text: r.batchId + (M.isCalibrationKind(r.batchKind) ? " · " + t("cls_" + clsOf(d.batches.find(b => b.batchId === r.batchId) || { batchId: r.batchId, kind: r.batchKind })) : "") }),
      el("h2", { id: "drawer-title", text: whoOf(r) + " · " + r.card.id }),
      el("span", { class: "small muted" }, r.card.lang + " · " + t("repeatOf", { i: r.repeat.index, n: r.repeat.of }) + " · " + when(r.createdAt)),
      el("span", { class: "mono muted" }, r.card.id + "@" + r.card.version + (v.olderCard ? " (" + t("olderCard") + ")" : "") + " · " + String(r.card.contentHash).slice(0, 19) + "…"),
      el("span", { class: "mono muted" }, r.probe ? t("probeTape") + " " + r.tutor.id + (r.tutor.provider ? " · " + r.tutor.provider : "")
        : [M.versionKey(r), r.tutor.tutorPromptHash ? promptName(r.tutor.tutorPromptHash) : t("noPrompt")].join(" · ")),
      M.isCalibrationKind(r.batchKind) && r.student ? el("span", { class: "mono muted" }, [t("id_student") + " " + (r.student.requestedModel || "—"),
        inferenceText(M.studentProfile(r, d.batches.find(b => b.batchId === r.batchId)), true), r.code && r.code.gitCommit ? "runner " + shortCommit(r.code.gitCommit) : null].filter(Boolean).join(" · ")) : null,
      el("span", { class: "mono muted" }, t("runId") + " " + r.runId)),
    el("div", { class: "drawer-actions" }, caseToggle(r), el("button", { type: "button", class: "btn-quiet", "data-tip": t("copyLinkTip"), onclick: e => copyLink(e.currentTarget) }, t("copyLink")),
      el("button", { type: "button", onclick: closeDrawer, id: "drawer-close" }, t("close")))));

  // 当前评分只锚定最终对话，避免从之前作废的尝试中定位同号回合。
  const atts = M.attemptsOf(r);
  const scoredTurns = new Set(atts.at(-1).lines.filter(l => l.role === "tutor" && !l.prefix).map(l => l.turn));
  const teaching = M.teachingEvidence(v);
  const vb = el("div", { class: "verdict-box" }, mark(v));
  if (teaching.judgeVerdictMajority) vb.append(el("p", { class: "small muted majority-verdict" },
    t("majorityVerdict") + colon() + t(teaching.judgeVerdictMajority)));
  if (teaching.turns.length || teaching.transitions.length || teaching.repeatedDeadHint) {
    const joinChecks = checks => checks.map(code).join(st.lang === "zh" ? "、" : ", ");
    vb.append(el("div", { class: "verdict-evidence" },
      el("strong", { class: "small", text: t("teachingVotes") }),
      teaching.turns.map(({ turn, checks }) => {
        const label = t("turnMajorityNo", { n: turn, checks: joinChecks(checks) });
        return scoredTurns.has(turn)
          ? el("button", { type: "button", class: "btn-quiet evidence-turn", onclick: () => jumpToTutorTurn(turn) }, label)
          : el("p", { class: "small", text: label });
      }),
      teaching.transitions.length ? el("p", { class: "small", text: t("transitionMajorityNo", { checks: joinChecks(teaching.transitions) }) }) : null,
      teaching.repeatedDeadHint ? el("p", { class: "small", text: t("transitionMajorityYes", { check: code("repeatedDeadHint") }) }) : null));
  }
  const jump = (label, id) => el("button", { type: "button", class: "btn-quiet", onclick: () => openRun(id, true) }, label + " →");
  if (v.calibration) vb.append(el("p", { class: "small muted", text: t("calibNote") }));
  const cal = M.isCalibrationKind(r.batchKind), rr = cal ? M.reportRun(d, r.runId) : null, rep = d.reports.get(r.batchId);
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
  for (const j of v.judgeErrors) vb.append(el("div", { class: "small", text: t("judgeError", { j: j.judgeId, e: code(j.error) }) }));
  if (v.reviewFlags.length) vb.append(el("div", { class: "tags" }, v.reviewFlags.map(f => el("span", { class: "tag", text: t("spotCheck") + ": " + code(f) }))));
  if (v.fixedTestSkipped) vb.append(el("div", { class: "tags" }, el("span", { class: "tag", text: t("fixedTestSkipped") })));
  if (["error", "student_invalid", "superseded"].includes(v.state) || (v.calibration && r.status !== "unscored")) {
    for (const a of r.attempts || []) vb.append(el("div", { class: "small", text: t("attemptN", { n: a.attempt, s: code(a.status) }) + (a.reason ? " · " + a.reason.split(",").map(code).join(", ") : "") + (a.atStudentMessage ? " · " + t("msgN", { n: a.atStudentMessage }) : "") }));
  }
  // The conversation's own specimen, large: each leaf is a tutor turn and jumps to it in the transcript.
  let big = null;
  if (cal) {
    const sd = studentData(r, rr ? rr.run : null), maxN = Math.max(8, sd.n);
    const y0 = Math.max(0, SPH - sd.n * (SP_ROOM / maxN) - 2 * HEAD - 5.5);
    big = drawStudent(svg("svg", { class: "sp big student " + sd.kind, viewBox: `0 ${y0} ${SPW} ${SPH - y0}`, style: `height:${((SPH - y0) / SPW) * 64}px`, role: "img", "aria-label": studentTip(r, rr ? rr.run : null, sd) }), sd, maxN, true);
    big.addEventListener("click", e => {
      const g = e.target.closest("[data-msg]"), msg = g && $("smsg-" + g.getAttribute("data-msg"));
      if (!msg) return;
      msg.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      msg.classList.remove("flash"); void msg.offsetWidth; msg.classList.add("flash");
    });
  } else if (r.end && r.end.tutorTurns > 0) {
    // Same scale as Plate I, cropped to the plant so a short conversation does not float in empty space.
    const d = specimenData(v), maxTurns = maxTurnsOf([v]);
    const y0 = Math.max(0, SPH - d.n * (SP_ROOM / maxTurns) - 2 * HEAD - 5.5);
    big = drawSpecimen(svg("svg", { class: "sp big " + kindOf(v), viewBox: `0 ${y0} ${SPW} ${SPH - y0}`, style: `height:${((SPH - y0) / SPW) * 64}px`, role: "img", "aria-label": specimenTip(v) }), d, maxTurns, true);
    big.addEventListener("click", e => {
      const g = e.target.closest("[data-turn]");
      if (g) jumpToTutorTurn(Number(g.getAttribute("data-turn")));
    });
  }
  box.append(el("div", { class: "section" }, el("h3", { text: t(v.state === "scored" ? "ruleVerdict" : "verdictBox") }),
    el("div", { class: "verdict-row" }, big, vb)));
  if (r.probe) box.append(probeSection(r));
  if (rr && rr.norm.v3) { const sec = runV3Section(r, rr); if (sec) box.append(sec); }

  // Deterministic failure evidence
  const ev = M.failureEvidence(v);
  if (ev.length) {
    const sec = el("div", { class: "section" }, el("h3", { text: t("evidence") }));
    for (const e of ev) {
      if (e.kind === "leak") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("leakAt", { t: e.turn }) + " · " + (e.afterFixedTest ? t("leakAfter") : t("leakBefore")) }),
        el("span", { class: "small muted", text: t("tutorSaid") }), el("blockquote", { text: e.tutorText || "" }),
        e.quotes.map(q => el("div", { class: "small" }, el("span", { class: "muted", text: t("judgeQuote", { j: q.judgeId, h: q.helpLevel }) + " " }), el("span", { text: "“" + q.evidence + "”" })))));
      if (e.kind === "student_left") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("leftAt", { n: e.studentMessage, s: e.stage }) }), el("blockquote", { text: e.message || "" })));
      if (e.kind === "unsolved_tutor_fault") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("capFault", { t: e.tutorTurns }) }),
        el("div", { class: "tags" }, e.votes.map(x => el("span", { class: "tag" + (x.tutorFault ? " crit" : ""), text: x.judgeId + ": " + (x.tutorFault ? t("yes") : t("no")) })))));
    }
    box.append(sec);
  }

  if (m && m.helpLevels && m.helpLevels.length) box.append(el("div", { class: "section" }, el("h3", { text: t("helpCurve") }), helpChart(m)));

  // Conversation: every attempt the runner kept, each student message with its self-reported state and events, the
  // replies sent back before it (before and after, with the rules they broke) and the checker's lines for it.
  const ckLines = rr ? [...(rr.run.hard || []).map(x => ({ kind: "hard", ...M.parseCheckerLine(x) })), ...(rr.run.soft || []).map(x => ({ kind: "soft", ...M.parseCheckerLine(x) }))] : [];
  let ai = atts.findIndex(a => a.attempt === st.drawerAttempt);
  if (ai < 0) ai = atts.length - 1;
  const tsec = el("div", { class: "section" }, el("h3", { text: t("transcript") }));
  const tbody = el("div", { class: "tbody" });
  const drawAttempt = () => { clear(tbody); tbody.append(transcriptView(atts[ai], ai === atts.length - 1, m, v.state === "scored", ckLines, r.probe ? r.probe.targetStudentMessage : null)); };
  function selectAttempt(i) {
    ai = i;
    st.drawerAttempt = atts[i].attempt;
    tsec.querySelectorAll(".attempts .tab").forEach((b, k) => b.setAttribute("aria-pressed", k === i ? "true" : "false"));
    drawAttempt();
  }
  function jumpToTutorTurn(turn) {
    if (!scoredTurns.has(turn)) return;
    if (ai !== atts.length - 1) selectAttempt(atts.length - 1);
    const msg = $("turn-" + turn);
    if (!msg) return;
    msg.focus({ preventScroll: true });
    msg.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    msg.classList.remove("flash"); void msg.offsetWidth; msg.classList.add("flash");
  }
  if (atts.length > 1) tsec.append(el("div", { class: "tabs attempts", role: "group", "aria-label": t("attempts") }, atts.map((a, i) => el("button", { type: "button", class: "tab", "aria-pressed": i === ai ? "true" : "false",
    onclick: () => selectAttempt(i) },
    t("attemptTab", { n: a.attempt }) + " · " + tOr("attempt_" + a.status, code(a.status))))));
  const whole = ckLines.filter(x => x.n == null);
  if (whole.length) tsec.append(el("div", { class: "cklines whole" }, el("span", { class: "small muted", text: t("checkerLines") }), whole.map(ckLine)));
  tsec.append(tbody);
  drawAttempt();
  box.append(tsec);

  // Judges
  if (s) {
    const cfg = (s.judgeConfig && s.judgeConfig.judges) || [];
    const judgeRows = (s.perJudge || []).map(j => {
      const info = cfg.find(c => c.id === j.judgeId) || {};
      const o = j.output && j.output.overall;
      return el("tr", null, el("td", { class: "mono", text: j.judgeId }), el("td", { class: "small", text: (info.requestedModel || "") + (info.resolvedModel ? " (" + info.resolvedModel + ")" : "") }),
        el("td", null, o ? verdictMark(o.verdict) : el("span", { class: "tag crit", text: code(j.error || "no_scoring") })),
        el("td", { class: "small", text: j.output ? code(j.output.fixedTest.outcome) : "—" }),
        el("td", { class: "small", text: o ? code(o.transfer) : "—" }),
        el("td", { class: "small", text: o ? (o.solvedByStudent ? t("yes") : t("no")) : "—" }));
    });
    box.append(el("div", { class: "section" }, el("h3", { text: t("judgesInRun") + " · " + (s.judgeConfig ? s.judgeConfig.version : "") }),
      el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, [t("judge"), t("model"), t("verdict"), t("fixedTest"), t("transfer"), t("solved")].map(h => el("th", { text: h })))), el("tbody", null, judgeRows))),
      v.judgeRepairs.map(j => el("p", { class: "small muted", text: t(j.recovered ? "judgeRepaired" : "judgeRepairFailed", { j: j.judgeId, r: [...new Set(j.reasons)].map(code).join(", ") }) }))));
    if (v.disagreements.length) {
      const ids = [...new Set(v.disagreements.flatMap(dd => Object.keys(dd.votes || {})))];
      box.append(el("div", { class: "section" }, el("h3", { text: t("disagreements") + " · " + v.disagreements.length }),
        el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, el("th", { text: t("item") }), ids.map(i => el("th", { class: "mono", text: i })), el("th", { text: t("merged") }))),
          el("tbody", null, v.disagreements.map(dd => el("tr", null, el("td", { text: code(dd.where) }), ids.map(i => el("td", { class: "small", text: fmtVote(dd.votes[i]) })), el("td", { class: "small", text: dd.merged == null ? t("split") : fmtVote(dd.merged) }))))))));
    }
    box.append(el("div", { class: "section" }, el("h3", { text: t("scorings") }),
      el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, ["ID", t("fVersion"), t("created"), t("ruleVerdict"), t("colCost")].map(h => el("th", { text: h })))),
        el("tbody", null, r.scorings.map((x, i) => el("tr", null, el("td", { class: "mono" }, x.scoringId, i === r.scorings.length - 1 ? el("span", { class: "tag accent", style: "margin-left:6px", text: t("current") }) : null),
          el("td", { class: "mono", text: x.judgeConfig ? x.judgeConfig.version : "" }), el("td", { class: "small", text: when(x.createdAt) }),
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
    el("dt", { text: t("notFired") }), el("dd", { text: c.behavioursNotFired.length ? c.behavioursNotFired.join(", ") : t("none") }),
    el("dt", { text: t("missingMistakes") }), el("dd", { text: c.scriptedMistakesMissing.length ? c.scriptedMistakesMissing.join(", ") : t("none") }));
  box.append(el("div", { class: "section" }, el("h3", { text: t("studentChecks") }), kv));

  const tl = M.timeline(r);
  if (tl.calls) box.append(timelineSection(tl));

  const cost = M.costs(r);
  box.append(el("div", { class: "section" }, el("h3", { text: t("costs") }), el("dl", { class: "kv" },
    el("dt", { text: t("runCost") }), el("dd", { class: "num", text: usd(cost.run) }),
    cost.rescoring.map(x => [el("dt", { text: t("rejudgeCost", { id: x.scoringId }) }), el("dd", { class: "num", text: usd(x.usd) })])),
    cost.estimatedCalls ? el("p", { class: "small muted", text: t("estimatedCalls", { n: cost.estimatedCalls }) }) : null));

  if ((r.calls || []).length) box.append(el("div", { class: "section" }, el("details", { class: "calls" }, el("summary", { text: t("callsDetail", { n: r.calls.length }) }), callsTable(r.calls))));

  const reopened = keepFocus && !box.hidden;
  $("scrim").hidden = false; box.hidden = false;
  for (const id of BEHIND_DRAWER) $(id).inert = true;
  if (!reopened) { box.scrollTop = 0; $("drawer-close").focus(); }
  const target = focus && focus.n ? $("smsg-" + focus.n) : focus && focus.turn ? $("turn-" + focus.turn) : null;
  if (target) { target.scrollIntoView({ block: "center" }); target.classList.remove("flash"); void target.offsetWidth; target.classList.add("flash"); }
}
// A probe run: which probe, where its fixed prefix came from, and whether the prefix is the one the probe file holds.
function probeSection(r) {
  const pb = r.probe, prefix = M.prefixOf(r), hash = pb.prefixHash || null, h = shaHex(JSON.stringify(prefix));
  const set = (st.dataset.probeSets || []).find(x => x.probeSetVersion === pb.probeSetVersion) || null;
  const def = set ? set.probes.find(x => x.probeId === pb.probeId) || null : null;
  const fileText = def && def.prefix && def.prefix[r.card.lang] ? JSON.stringify(def.prefix[r.card.lang]) : null;
  return el("div", { class: "section" }, el("h3", { text: t("probeInfo") }), el("dl", { class: "kv" },
    el("dt", { text: t("colProbe") }), el("dd", null, el("span", { class: "mono", text: pb.probeId }), def && def.gate ? [" ", el("span", { class: "tag", text: tOr("gate_" + def.gate, def.gate) })] : null),
    def && def.purpose ? [el("dt", { text: t("probeMeta") }), el("dd", { text: def.purpose })] : null,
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
    i.question ? el("div", { class: "small muted", text: t("itemQuestion") + colon() + i.question }) : null,
    i.quote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("itemQuote") + " " }), el("q", { text: i.quote })) : null,
    i.note ? el("div", { class: "small muted", text: t("itemNote") + colon() + i.note }) : null))) : null, kv.childNodes.length ? kv : null);
}
const ruleCounts = rejected => {
  const n = new Map();
  for (const x of rejected) for (const k of x.reasons || []) n.set(k, (n.get(k) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => code(k) + " " + v).join(st.lang === "zh" ? "、" : ", ");
};
const ckLine = x => el("div", { class: "ckline " + x.kind }, el("span", { class: "tag" + (x.kind === "hard" ? " crit" : ""), text: t("checkerAt") + " · " + t(x.kind) }), el("span", { class: "mono", text: x.text }));
function transcriptView(att, isLast, m, scored, ckLines, target) {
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
      const who = el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: line.turn }) }), Number.isInteger(mt?.helpLevel) ? el("span", { text: t("level", { h: mt.helpLevel }) }) : null,
        mt ? el("span", { class: "checks" }, M.majorityTurnChecks(mt).map(({ check, vote }) => {
          const label = code(check);
          const description = vote === null ? t("checkVoteUnknown", { check: label }) : t("checkVote", { check: label, vote: t(vote ? "yes" : "no") });
          return el("span", { class: "ck" + (vote === false ? " no" : ""), title: description, text: (vote === true ? "✓ " : vote === false ? "✕ " : "? ") + label });
        })) : null);
      const msg = el("div", { class: "msg" + (leakTurns.has(line.turn) ? " leak" : ""), id: isLast ? "turn-" + line.turn : null, tabindex: isLast ? "-1" : null }, who, textBox(line.text));
      if (Number.isSafeInteger(line.turn)) { const nu = noteUi(att, "tutor", line.turn, msg); who.append(nu.button); msg.append(nu.box); }
      msgs.append(msg);
    }
  }
  // Replies sent back for a message that was never accepted: the attempt stopped there.
  for (const [n, list] of att.byMessage) if (!shown.has(n)) msgs.append(studentLine({ role: "student", n, text: null }, list, [], att));
  wrap.append(msgs);
  return wrap;
}
function studentLine(line, drafts, cks, att, target) {
  const s = line.state || {}, ck = line.checks || {};
  const out = el("div", { class: "msg student" + (line.prefix ? " prefix" : "") + (target != null && line.n === target ? " target" : ""), id: "smsg-" + line.n },
    el("div", { class: "who" }, el("strong", { text: t("student") + " " + t("msgN", { n: line.n }) }),
      line.fixed ? el("span", { class: "tag", text: t("fixedOpening") }) : null, line.prefix ? el("span", { class: "tag", text: t("prefixTag") }) : null,
      target != null && line.n === target ? el("span", { class: "tag accent", text: t("probeTarget") }) : null,
      line.injected ? el("span", { class: "tag accent", text: t("injectedTag") }) : null,
      line.state ? el("span", { text: t("stage", { s: s.stage }) }) : null,
      (s.events || []).map(e => el("span", { class: "tag", text: e })),
      s.end ? el("span", { class: "tag", text: t("endMark") }) : null,
      ck.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null,
      (ck.softFlags || []).map(f => el("span", { class: "tag soft", text: code(f) })),
      ck.regenerated ? el("span", { class: "tag", text: t("rewrites", { n: ck.regenerated }) }) : null,
      !drafts.length && line.callInfo ? el("span", { class: "faint mono", text: t("callN", { c: line.callInfo.n }) }) : null,
      line.callInfo && line.callInfo.retryDelayMs > 0 ? el("span", { class: "faint small", text: t("retryWaited", { v: (line.callInfo.retryDelayMs / 1000).toFixed(1) }) }) : null));
  if (drafts.length) out.append(el("details", { class: "drafts", open: true }, el("summary", { text: t("drafts", { n: drafts.length }) }),
    el("ol", null, drafts.map((x, k) => el("li", { class: "draft" },
      el("div", { class: "dh" }, el("span", { text: t("draftN", { k: k + 1 }) }), x.call ? el("span", { class: "faint mono", text: t("callN", { c: x.call }) }) : null,
        (x.reasons || []).map(rs => el("span", { class: "tag crit", "data-tip": t("family_" + M.ruleFamily([rs])), text: "✕ " + code(rs) })),
        x.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null),
      el("div", { class: "small faint", text: x.reply.json ? [t("stage", { s: x.reply.stage ?? "?" }), ...x.reply.events, x.reply.end ? t("endMark") : null].filter(Boolean).join(" · ") : t("draftRaw") }),
      el("div", { class: "text", text: x.reply.message })))),
    line.text != null ? el("div", { class: "accepted-label", text: "↓ " + t("accepted") + (line.callInfo ? " · " + t("callN", { c: line.callInfo.n }) : "") }) : null));
  if (line.text != null) out.append(textBox(line.text));
  else if (att.status === "discarded") out.append(el("p", { class: "small stopped", text: t("neverAccepted") }));
  // Record schema v6 keeps what the model returned and what the runner changed. Shown open where they differ.
  if (line.model) {
    const pt = M.messageParts(line);
    const differs = !!pt.injected || pt.droppedEvents.length > 0 || pt.runnerEvents.length > 0 || pt.fenceStripped || (target != null && line.n === target);
    out.append(el("details", { class: "parts-box", open: differs || null }, el("summary", { text: t("partsSummary") + (pt.format ? " · " + t("formatTag", { f: pt.format }) : "") }), partsView(pt)));
  }
  if (cks.length) out.append(el("div", { class: "cklines" }, cks.map(ckLine)));
  // A message someone wrote in this run can carry notes; a fixed prefix cannot.
  if (line.text != null && !line.prefix && Number.isSafeInteger(line.n)) { const nu = noteUi(att, "student", line.n, out); out.firstChild.append(nu.button); out.append(nu.box); }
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
    el("td", { class: "small muted", text: c.calledAt ? whenShort(c.calledAt) : "—" }))), "calls-table");
}
const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
function fmtVote(x) { return typeof x === "boolean" ? (x ? t("yes") : t("no")) : x == null ? "—" : code(x); }

// ---------- tooltip ----------
const tip = $("tip");
function showTip(target, x, y) {
  const text = target && target.getAttribute && target.getAttribute("data-tip");
  if (!text) { tip.hidden = true; return; }
  tip.textContent = text; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 12)) + "px";
  tip.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, y - h - 10)) + "px";
}
document.addEventListener("mousemove", e => showTip(e.target.closest ? e.target.closest("[data-tip]") : null, e.clientX, e.clientY));
document.addEventListener("focusin", e => { const n = e.target.closest && e.target.closest("[data-tip]"); if (n) { const b = n.getBoundingClientRect(); showTip(n, b.left, b.top); } else tip.hidden = true; });
document.addEventListener("mouseleave", () => { tip.hidden = true; });
document.addEventListener("click", () => { tip.hidden = true; }, true);
