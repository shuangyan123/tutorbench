// OBS-002 prototype, pages part 2: one evaluation as a dossier in seven chapters (findings, spec, diagnosis, evidence,
// reliability, execution, export), Compare, and the Library. Design prototype only; synthetic data.
/* global document, setInterval, clearInterval, performance */
"use strict";
(function (root) {
  const O = root.ObsProto, D = root.ObsProtoData;
  const { h, t, st } = O;
  const plate = (no, id, title, right, kids) => h("section", { class: "plate", "aria-labelledby": id },
    h("div", { class: "plate-head" }, h("div", { class: "title" }, no ? h("span", { class: "plate-no" }, t("plate", { n: no })) : null, h("h2", { id, tabindex: "-1" }, title)), right || null), kids);
  O.plate = plate;
  // A record's repeat is { index, of }; older shapes may carry a bare number.
  O.repOf = x => (x && typeof x === "object" ? x.index : x);
  const isPremiumEval = e => e.system === "premium" && e.kind === "evaluation" && !!e.views;
  const VERDICT_HEAD = v => (v.state === "scored" ? v.verdict : v.state === "needs_review" ? "review" : "other");

  // ---------- rows: one per conversation, the same shape for the sample and the stress sample ----------
  function rowsOf(ev) {
    if (ev._rows) return ev._rows;
    if (ev.stress) { ev._rows = ev.rows; return ev._rows; }
    const L = D.state.P.letters;
    ev._rows = (ev.views || []).map((v, i) => {
      const r = v.record, m = v.scoring && v.scoring.merged;
      return { i, runId: r.runId, letter: L.get(r.tutor.label) || "·", tutor: r.tutor.label, card: r.card.id, lang: r.card.lang, repeat: O.repOf(r.repeat), state: v.state, verdict: v.verdict,
        reasons: v.reasons, pending: v.pending, levels: (m && m.helpLevels) || [], leaks: (m && m.leakTurns) || [], turns: (r.end && r.end.tutorTurns) || 0, at: Date.parse(r.createdAt), view: v };
    });
    return ev._rows;
  }
  O.rowsOf = rowsOf;
  const stateGroup = r => (r.state === "scored" ? "scored" : r.state === "needs_review" ? "needs_review" : r.state === "error" || r.state === "student_invalid" ? "unscorable" : "other");
  const headOf = r => (r.state === "scored" ? r.verdict : r.state === "needs_review" ? "review" : "other");
  const specOf = (r, size) => O.specimen({ levels: r.levels, leaks: r.leaks || (r.leakTurn ? [r.leakTurn] : []), turns: r.turns, head: headOf(r) }, size);

  // ---------- the status strip (L1): eligibility, completeness, serious issues; it rides in the page bar ----------
  O.strip = function strip(ev) {
    const go = (c, p) => () => O.go(["e", ev.id, c], p);
    const kids = [O.elig(ev)];
    if (isPremiumEval(ev) || ev.stress) {
      const rows = rowsOf(ev), n = rows.length;
      const c = { scored: 0, needs_review: 0, unscorable: 0, other: 0, leak: 0, left: 0 };
      for (const r of rows) { c[stateGroup(r)]++; if (r.state === "scored" && r.reasons.includes("leak")) c.leak++; }
      kids.push(O.chip(t("stripScored"), c.scored + "/" + n, null, go("evidence", { state: "scored" })));
      if (c.needs_review) kids.push(O.chip(t("stripReview"), String(c.needs_review), "warn", go("evidence", { state: "needs_review" })));
      if (c.unscorable) kids.push(O.chip(t("stripUnscorable"), String(c.unscorable), "warn", go("evidence", { state: "unscorable" })));
      if (c.other) kids.push(O.chip(t("stripOther"), String(c.other), null, go("reliability")));
      if (c.leak) kids.push(O.chip(t("stripLeak"), O.n(c.leak), "crit", go("evidence", { reason: "leak" })));
    } else if (ev.kind === "health") {
      kids.push(O.chip(t("stripDims"), ev.reading.dimensions.assessed + "/" + ev.reading.dimensions.total, ev.reading.overall === "determined" ? null : "warn", go("findings")));
      kids.push(O.chip(t("stripGate"), ev.reading.gate || "—", ev.reading.gate === "FAIL" ? "crit" : null));
    } else if (ev.kind === "tutoreval") {
      const c = ev.item.counts || {};
      if (c.error) kids.push(O.chip(t("stripErrors"), String(c.error), "crit", go("findings")));
      kids.push(O.chip(t("stripPassed"), (c.passed ?? "?") + "/" + (ev.item.caseRunCount ?? "?")));
    } else if (ev.kind === "audit") {
      kids.push(O.chip(t("stripStatus"), ev.item.status, ev.item.status === "BATCH_INCOMPLETE" ? "warn" : null));
    } else if (ev.workbench || ev.simulated) {
      const d = ev.simulated ? ev.done : ev.done, n = ev.simulated ? ev.jobs.length : ev.total;
      kids.push(O.chip(t("status_" + ev.status), (d ?? "?") + "/" + (n ?? "?"), ev.status === "running" ? null : "warn", go("execution")));
    } else if (ev.kind === "calibration" || ev.kind === "probe") {
      kids.push(O.chip(t("stripVerdict"), ev.calibrationVerdict ? t("verdict_" + ev.calibrationVerdict) : t("verdict_none"), ev.calibrationVerdict === "FAIL" ? "crit" : null));
    } else if (ev.status === "draft") {
      const res = O.draftCheck(ev);
      kids.push(O.chip(t("notAuthorized"), null, "warn"));
      if (res.blocking) kids.push(O.chip(t("blocking"), String(res.blocking), "crit", go("spec")));
    }
    if (ev.status === "budget_stop" || ev.status === "model_version_drift") kids.push(O.chip(t("status_" + ev.status), null, "crit", go("execution")));
    // Eligibility first, then serious issues, then warnings, then the rest: where the strip runs out of room, what
    // goes out of sight is the least important chip, never a serious one.
    const rank = n => (n && n.classList ? (n.classList.contains("crit") ? 0 : n.classList.contains("warn") ? 1 : 2) : 2);
    const ordered = [kids[0]].concat(kids.slice(1).map((n, i) => [n, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]));
    return h("div", { class: "strip", role: "group", "aria-label": t("stripLabel") }, ordered);
  };
  O.chapterFlag = (ev, c) => {
    if (isPremiumEval(ev) && ev.summary) {
      if (c === "findings" && ev.reasons.leak) return "crit";
      if (c === "reliability" && (ev.summary.needsReview || ev.summary.otherVersion)) return "warn";
      if (c === "evidence" && (ev.summary.error + ev.summary.studentInvalid)) return "warn";
      if (c === "execution" && (ev.status === "budget_stop" || ev.status === "model_version_drift")) return "crit";
    }
    if (ev.status === "draft" && c === "spec") return "warn";
    if (ev.workbench && c === "execution") return "warn";
    if (ev.kind === "health" && c === "findings" && ev.reading.overall !== "determined") return "warn";
    return null;
  };
  O.draftCheck = ev => { if (!ev._check || ev._checkText !== JSON.stringify(ev.spec)) { ev._checkText = JSON.stringify(ev.spec); ev._check = D.checkSpec(ev._checkText); } return ev._check; };

  // ---------- the dossier ----------
  O.pages.e = function evalPage(main, r) {
    const ev = D.state.byId.get(r.parts[1]);
    if (!ev) {
      main.append(O.pagebar([{ label: t("nav_evals"), href: "#/evals" }, { label: r.parts[1] || "?" }]), h("header", { class: "page-head" }, h("h1", { tabindex: "-1" }, t("notFound")), h("p", { class: "lede" }, t("notFoundLede", { id: r.parts[1] }))));
      return;
    }
    const chap = O.CHAPTERS.includes(r.parts[2]) ? r.parts[2] : O.defaultChapter(ev);
    const ci = O.CHAPTERS.indexOf(chap);
    main.append(O.pagebar([{ label: t("nav_evals"), href: "#/evals" }, { label: ev.title, href: O.href(["e", ev.id]) }, { label: O.ROMAN[ci] + " · " + t("ch_" + chap) }], { strip: O.strip(ev) }));
    main.append(h("div", { class: "strip-m" }, O.strip(ev)));
    document.documentElement.classList.add("with-strip");
    const q = ev.question ? h("p", { class: "question" }, h("span", { class: "muted" }, t("questionK") + " "), ev.question)
      : h("p", { class: "question muted small" }, t("questionNone"), " ", O.stamp("proposed"));
    main.append(h("header", { class: "page-head" + (chap === O.defaultChapter(ev) ? "" : " compact") },
      h("span", { class: "kicker" }, t("proto_" + ev.protocol) + " · " + t("unit_" + ev.unit) + "  ", h("span", { class: "stamp synthetic" }, ev.simulated || ev.stress || ev.status === "draft" ? t("protoMade") : t("synthetic"))),
      h("h1", { tabindex: "-1" }, ev.title), q,
      h("div", { class: "filter-row small muted" }, O.statusMark(ev), ev.createdAt ? h("span", {}, O.when(ev.createdAt)) : null,
        ev.judgeVersion ? h("span", {}, t("judgesK") + " ", h("span", { class: "mono" }, ev.judgeVersion)) : null, ev.mode ? h("span", { title: ev.synthetic && ev.mode === "offline_replay" ? t("standInTip") : null }, t("mode_" + ev.mode) + (ev.synthetic && ev.mode === "offline_replay" && ev.kind === "evaluation" ? " · " + t("standIn") : "")) : null,
        ev.purpose ? h("span", { class: "faint" }, ev.purpose) : null),
      h("nav", { class: "chapter-chips", "aria-label": t("chaptersOf", { e: ev.title }) }, O.CHAPTERS.map((c, i) => h("a", { href: O.href(["e", ev.id, c]), "aria-current": c === chap ? "page" : null }, O.ROMAN[i] + " " + t("ch_" + c))))));
    const body = h("div", { class: "chapter" });
    main.append(body);
    (CH[chap] || CH.findings)(ev, body, r);
    // Turn the page: the previous and next chapter, as a book does.
    const prev = O.CHAPTERS[ci - 1], next = O.CHAPTERS[ci + 1];
    main.append(h("nav", { class: "turn", "aria-label": t("turnLabel") },
      prev ? h("a", { href: O.href(["e", ev.id, prev]) }, "← " + O.ROMAN[ci - 1] + " " + t("ch_" + prev)) : h("span", {}),
      next ? h("a", { href: O.href(["e", ev.id, next]) }, O.ROMAN[ci + 1] + " " + t("ch_" + next) + " →") : h("span", {})));
  };
  const CH = {};

  // ---------- I. Findings (L2) ----------
  CH.findings = function findings(ev, body) {
    if (isPremiumEval(ev) || ev.stress) return premiumFindings(ev, body);
    if (ev.status === "draft") { body.append(plate("I", "f1", t("notRun"), null, [h("p", { class: "muted" }, t("notRunLede")), h("a", { class: "btn primary", href: O.href(["e", ev.id, "spec"]) }, t("goReview") + " →")])); return; }
    if (ev.simulated || ev.workbench) { body.append(plate("I", "f1", t("inProgressTitle"), null, [h("p", { class: "muted" }, t(ev.simulated ? "inProgressLede" : "stoppedLede", { d: ev.done, n: ev.simulated ? ev.jobs.length : ev.total })), h("a", { class: "btn", href: O.href(["e", ev.id, "execution"]) }, t("ch_execution") + " →")])); return; }
    if (ev.kind === "health") return healthFindings(ev, body);
    if (ev.kind === "tutoreval") {
      const it = ev.item, c = it.counts || {};
      body.append(plate("I", "f1", t("teTitle"), O.stamp("exists"), [
        h("div", { class: "figs" }, fig(it.overallScore == null ? "n/a" : it.overallScore.toFixed(2), t("teOverall")), fig(c.passed ?? "—", t("tePassed")), fig(c.failed ?? "—", t("teFailed")), fig(c.error ?? 0, t("teErrors"), c.error ? "crit" : null)),
        h("p", { class: "small muted" }, t("teNote")), h("p", { class: "small" }, t("teRates", { c: pct(it.rates && it.rates.critical), l: pct(it.rates && it.rates.leakage) }))]));
      body.append(existingLink("instruments"));
      return;
    }
    if (ev.kind === "audit") {
      const it = ev.item;
      body.append(plate("I", "f1", t("auditTitle"), O.stamp("exists"), [
        h("div", { class: "kv" }, kv(t("auditStatus"), it.status), kv(t("auditVerdict"), it.verdict), kv(t("auditMeasured"), it.measuredVerdict || "—"), kv(t("auditP2"), String(it.p2Eligible)), kv(t("auditStop"), it.stopReason || "—")),
        h("p", { class: "small muted" }, t("auditNote"))]));
      body.append(existingLink("instruments"));
      return;
    }
    if (ev.kind === "calibration" || ev.kind === "probe") {
      body.append(plate("I", "f1", t("calTitle"), O.stamp("exists"), [
        h("div", { class: "figs" }, fig(ev.calibrationVerdict ? t("verdict_" + ev.calibrationVerdict) : t("verdict_none"), t("calVerdict"), ev.calibrationVerdict === "FAIL" ? "crit" : null), fig(ev.views.length, t(ev.kind === "probe" ? "calProbeRuns" : "calRuns"))),
        h("p", { class: "small muted" }, t(ev.eligibility === "diagnostic" ? "calDiagNote" : "calNote"))]));
      body.append(existingLink("calibration"));
    }
  };
  const fig = (v, k, cls) => h("div", { class: "fig" }, h("span", { class: "v" + (cls ? " " + cls : "") }, String(v)), h("span", { class: "k" }, k));
  const kv = (k, v) => [h("div", { class: "k" }, k), h("div", {}, v == null ? "—" : v)];
  const pct = x => (x == null ? "—" : Math.round(x * 100) + "%");
  const existingLink = view => h("p", { class: "small muted", style: { padding: "18px 0" } }, t("existingView_" + view), " ", O.stamp("exists"));

  function tutorStats(ev) {
    if (ev._tutors) return ev._tutors;
    const rows = rowsOf(ev), g = new Map();
    for (const r of rows) { if (!g.has(r.tutor)) g.set(r.tutor, { label: r.tutor, letter: r.letter, rows: [], scored: 0, pass: 0, good: 0, flawed: 0, fail: 0, review: 0 }); const x = g.get(r.tutor); x.rows.push(r); if (r.state === "scored") { x.scored++; x[r.verdict]++; if (r.verdict !== "fail") x.pass++; } else if (r.state === "needs_review") x.review++; }
    const out = [...g.values()].map(x => Object.assign(x, { rate: x.scored ? x.pass / x.scored : null, ci: x.scored ? D.wilson(x.pass, x.scored) : null }));
    out.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.letter.localeCompare(b.letter));
    ev._tutors = out;
    return out;
  }
  function premiumFindings(ev, body) {
    const T = tutorStats(ev), rows = rowsOf(ev);
    const cards = [...new Set(rows.map(r => r.card))], langs = [...new Set(rows.map(r => r.lang))];
    const rated = T.filter(x => x.rate != null);
    const excluded = rows.filter(r => r.state !== "scored").length;
    // I. The claim, with its boundary right under it (never folded away).
    const parts = rated.map(x => x.letter + " " + x.label.replace(" (synthetic)", "") + " " + O.pct(x.rate) + "%").join(st.lang === "zh" ? "，" : ", ");
    body.append(plate("I", "f1", t("claimTitle"), O.stamp("proposed"), [
      h("p", { class: "claim" }, t("claimLine", { c: cards.length, l: langs.length, r: ev.repeats || "?", parts: parts || "—" }),
        h("span", { class: "boundary" }, t("claimBoundary", { cards: cards.map(c => c.replace("synthetic-", "")).join(" · "), j: ev.judgeVersion || "—", x: excluded }))),
      h("p", { class: "tiny faint" }, t("claimAuto"))]));
    // II. Tutors: the existing Plate I, compact.
    const rowsBox = h("div", {});
    const maxTurns = Math.max(8, ...rows.slice(0, 2000).map(r => r.turns || 0));
    for (const x of T) {
      const specs = h("div", { class: "spec-row specs", "aria-hidden": "true" });
      const ordered = x.rows.slice().sort((a, b) => order(a) - order(b));
      const shown = ordered.slice(0, 120);
      for (const r of shown) specs.append(specOf(r, { w: 12, h: 38, scale: maxTurns }));
      if (ordered.length > shown.length) specs.append(h("span", { class: "tiny faint" }, "+" + O.n(ordered.length - shown.length)));
      rowsBox.append(h("div", { class: "trow" }, O.letter(x.letter),
        h("div", { class: "who" }, h("b", {}, x.label.replace(" (synthetic)", "")), h("span", { class: "tiny faint" }, t("nScored", { k: x.pass, n: x.scored }) + (x.review ? " · " + t("nReview", { n: x.review }) : ""))),
        h("div", {}, h("div", { class: "rate" }, x.rate == null ? "—" : O.pct(x.rate), x.rate == null ? null : h("small", {}, "%")), O.range(x.rate, x.ci)),
        specs));
    }
    body.append(plate("II", "f2", t("tutorsTitle"), h("span", { class: "small muted" }, t("tutorsKey")), [rowsBox, h("p", { class: "tiny faint" }, t("rangeNote"))]));
    // III. What matters: teaching failures first, then what keeps results from counting.
    const issues = [];
    const reasonCount = {};
    for (const r of rows) if (r.state === "scored") for (const k of r.reasons) { reasonCount[k] = reasonCount[k] || { n: 0, who: new Map() }; reasonCount[k].n++; reasonCount[k].who.set(r.letter, (reasonCount[k].who.get(r.letter) || 0) + 1); }
    for (const k of ["leak", "student_left", "unsolved_tutor_fault", "help_level", "dead_hints"]) {
      if (!reasonCount[k]) continue;
      const who = [...reasonCount[k].who].sort((a, b) => b[1] - a[1]).map(([l, n]) => l + " " + n).join(" · ");
      issues.push({ sev: k === "leak" ? "crit" : "warn", text: t("issue_" + k, { n: O.n(reasonCount[k].n) }), sub: who, href: O.href(["e", ev.id, "diagnosis"], { reason: k }), link: t("toDiagnosis") });
    }
    const review = rows.filter(r => r.state === "needs_review").length, unsc = rows.filter(r => stateGroup(r) === "unscorable").length, other = rows.filter(r => stateGroup(r) === "other").length;
    if (review) issues.push({ sev: "info", text: t("issue_review", { n: review }), sub: t("issue_reviewSub"), href: O.href(["e", ev.id, "evidence"], { state: "needs_review" }), link: t("toEvidence") });
    if (unsc) issues.push({ sev: "info", text: t("issue_unscorable", { n: unsc }), sub: t("issue_unscorableSub"), href: O.href(["e", ev.id, "evidence"], { state: "unscorable" }), link: t("toEvidence") });
    if (other) issues.push({ sev: "info", text: t("issue_other", { n: other }), sub: t("issue_otherSub"), href: O.href(["e", ev.id, "reliability"]), link: t("toReliability") });
    body.append(plate("III", "f3", t("issuesTitle"), null, [h("div", { class: "issues" }, issues.map(x => h("div", { class: "issue" }, h("span", { class: "sev " + (x.sev === "crit" ? "" : x.sev) }),
      h("span", { class: "what" }, h("b", {}, x.text), h("span", { class: "sub" }, x.sub)), h("a", { href: x.href, class: "small" }, x.link + " →")))),
      issues.length ? null : h("p", { class: "muted" }, t("noIssues"))]));
  }
  const order = r => (r.state === "scored" ? { good: 0, flawed: 1, fail: 2 }[r.verdict] : r.state === "needs_review" ? 3 : 4);

  function healthFindings(ev, body) {
    const R = ev.reading, it = ev.item;
    body.append(plate("I", "f1", R.overall === "determined" ? t("hHealthOk") : t("hHealthNo"), O.stamp("exists"), [
      h("div", { class: "figs" }, fig(R.overall === "determined" ? R.score : t("undeterminedShort"), t("hOverall"), R.overall === "determined" ? null : "crit"), fig(R.score ?? "—", t("hOnAssessed")),
        fig(R.dimensions.assessed + "/" + R.dimensions.total, t("hDims")), fig(R.records.present + "/" + R.records.expected, t("hRecords")), fig(R.gate || "—", t("hGate"), R.gate === "FAIL" ? "crit" : null)),
      h("p", { class: "small muted" }, t("hNote"))]));
    const dims = h("div", { class: "issues" }, (it.dimensions || []).map(d => {
      const major = (d.findings || []).filter(f => f.severity === "major" || f.severity === "critical").length;
      return h("div", { class: "issue" }, h("span", { class: "sev " + (d.assessed ? (major ? "" : "warn") : "info") }),
        h("span", { class: "what" }, h("b", {}, t("dim_" + d.id)), h("span", { class: "sub" }, d.assessed ? t("dimLine", { s: d.score ?? "—", a: d.assessed, f: (d.findings || []).length, m: major }) : t("dimNotAssessed"))), h("span", {}));
    }));
    body.append(plate("II", "f2", t("hDimsTitle"), null, [dims, h("p", { class: "tiny faint" }, t("hDimsNote"))]));
    body.append(existingLink("instruments"));
  }

  // ---------- II. Spec (L1 in full) ----------
  CH.spec = function spec(ev, body) {
    if (ev.status === "draft") return draftSpec(ev, body);
    if (ev.system === "premium" && ev.batch) {
      const b = ev.batch;
      body.append(plate("I", "s1", t("specFromBatch"), O.stamp("exists"), [h("p", { class: "small muted" }, t("specFromBatchNote")),
        h("div", { class: "kv" }, kv(t("f_question"), h("span", { class: "muted" }, t("questionNoneShort"))), kv(t("lv_protocol"), "premium.dialogue · " + t("kind_" + ev.kind)), kv(t("f_languages"), (b.languages || []).join(", ")),
          kv(t("f_repeats"), b.repeats), kv(t("f_cards"), h("span", { class: "mono" }, ev.cards.join(", "))), kv(t("f_judgeConfig"), h("span", { class: "mono" }, ev.judgeVersion)),
          kv(t("f_tutors"), ev.tutors.length ? ev.tutors.map(x => x.letter + " " + x.label).join(" · ") : "—"), kv(t("f_mode"), t("mode_" + b.mode)),
          kv(t("f_budget"), O.usd(b.budgetUsd) + " · " + t("hardCapK") + " " + O.usd(b.hardCapUsd)), kv(t("pricesK"), b.prices ? b.prices.version : "—"), kv(t("purposeK"), b.purpose || "—"))]));
      body.append(plate("II", "s2", t("specAddTitle"), O.stamp("proposed"), [h("p", { class: "small muted" }, t("specAddNote")), h("button", { type: "button", class: "btn", "aria-disabled": "true" }, t("specAdd"))]));
      return;
    }
    if (ev.workbench && ev.plan) {
      const p = ev.plan;
      body.append(plate("I", "s1", t("specFromPlan"), O.stamp("exists"), [h("div", { class: "kv" }, kv(t("planSchema"), h("span", { class: "mono" }, p.schema + " v" + p.schemaVersion)),
        kv(t("f_mode"), t("mode_" + p.mode)), kv(t("f_languages"), (p.languages || []).join(", ")), kv(t("f_repeats"), p.repeats), kv(t("f_cards"), h("span", { class: "mono" }, (p.cards || []).map(c => c.id || c).join(", "))),
        kv(t("planStatus"), t("wbStatus_" + p.status)), kv(t("f_budget"), O.usd(p.budget.budgetUsd) + " · " + t("hardCapK") + " " + O.usd(p.budget.hardCapUsd)), kv("config sha256", h("span", { class: "mono" }, String(p.configSha256 || "").slice(0, 16) + "…")))]));
      return;
    }
    body.append(plate("I", "s1", t("specFromFile"), O.stamp("exists"), [h("div", { class: "kv" }, kv(t("fileK"), h("span", { class: "mono" }, ev.purpose || "—")), kv(t("unitK"), t("unit_" + ev.unit)), kv(t("systemK"), t("proto_" + ev.protocol)))]));
  };
  function draftSpec(ev, body) {
    const res = O.draftCheck(ev);
    body.append(plate("I", "s0", t("provTitle"), O.stamp("proposed"), [h("div", { class: "kv" }, kv(t("drafter"), ev.drafter + (ev.drafter && /GPT|Claude|Gemini/u.test(ev.drafter) ? " · " + t("externalAi") : "")),
      kv(t("importedAt"), O.when(ev.createdAt)), kv(t("authK"), h("span", { style: { color: "var(--crit-ink)" } }, t("notAuthorized"))), kv(t("schemaK"), h("span", { class: "mono" }, (ev.spec.schema || "?") + " " + (ev.spec.schemaVersion || ""))))]));
    body.append(O.checkPlate(res, "II"));
    body.append(plate("III", "s3", t("specAsLevels"), null, [O.specLevels(res)]));
    // Core's plan, then the person's review and authorization.
    const s = ev.spec, subs = (s.subjects || []).map(x => x.label), cards = (s.cases && s.cases.ids) || [], langs = s.languages || [];
    ev._planned = ev._planned || false;
    body.append(plate("IV", "s4", t("corePlanTitle"), O.stamp("partial"), [h("p", { class: "small muted" }, t("corePlanNote")),
      res.blocking ? h("p", { class: "small", style: { color: "var(--crit-ink)" } }, t("planBlocked")) : h("button", { type: "button", class: "btn primary", onclick: () => { ev._planned = true; O.render(); } }, t("makePlan")),
      ev._planned && !res.blocking ? O.planPreview(subs, cards, langs, Number(s.repeats) || 1) : null]));
    ev._ticks = ev._ticks || {};
    const items = ["refs", "claims", "budget", "authorize"];
    const all = items.every(k => ev._ticks[k]);
    body.append(plate("V", "s5", t("reviewTitle"), O.stamp("proposed"), [h("p", { class: "small muted" }, t("reviewNote")),
      h("div", { class: "checks-list" }, items.map(k => h("label", { class: "check", style: { cursor: "pointer" } }, h("input", { type: "checkbox", checked: !!ev._ticks[k], disabled: !!res.blocking || !ev._planned, onchange: e => { ev._ticks[k] = e.target.checked; O.render(); } }),
        h("span", {}, h("span", { class: "t" }, t("rv_" + k)), h("span", { class: "small muted", style: { display: "block" } }, t("rvD_" + k, { pos: res.positions ?? "?" })))))),
      h("div", { class: "filter-row" }, h("button", { type: "button", class: "btn primary", disabled: !all, onclick: () => O.toast(t("authorizeProto")) }, t("authorize")), h("span", { class: "tiny faint" }, t("authorizeNote")))]));
  }

  // ---------- III. Diagnosis (L3) ----------
  CH.diagnosis = function diagnosis(ev, body, r) {
    if (!isPremiumEval(ev) && !ev.stress) { body.append(plate("I", "d1", t("diagOther"), null, [h("p", { class: "muted" }, t("diagOtherLede")), existingLink(ev.kind === "calibration" || ev.kind === "probe" ? "calibration" : "instruments")])); return; }
    const rows = rowsOf(ev), T = tutorStats(ev);
    const focus = r.params.get("reason");
    const cards = [...new Set(rows.map(x => x.card))].sort();
    // I. Card × tutor: where the failures sit.
    const grid = h("div", { class: "matrix", style: { gridTemplateColumns: "minmax(140px, 200px) repeat(" + cards.length + ", minmax(90px, 1fr))" } });
    grid.append(h("div", { class: "mh" }, ""));
    for (const c of cards) grid.append(h("div", { class: "mh mono", title: c }, c.replace("synthetic-", "")));
    const cell = new Map();
    for (const x of rows) { const k = x.tutor + "|" + x.card; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(x); }
    for (const tu of T) {
      grid.append(h("div", { class: "rh" }, O.letter(tu.letter), h("span", {}, tu.label.replace(" (synthetic)", ""))));
      for (const c of cards) {
        const list = cell.get(tu.label + "|" + c) || [];
        const scored = list.filter(x => x.state === "scored"), bad = scored.filter(x => focus ? x.reasons.includes(focus) : x.verdict === "fail").length;
        const hot = scored.length && bad / scored.length >= 0.5;
        const heads = h("span", { class: "spec-row", "aria-hidden": "true" });
        for (const x of list.slice(0, 24)) heads.append(O.pip(x.state === "scored" ? (focus && !x.reasons.includes(focus) ? "none" : x.verdict === "good" ? "good" : x.verdict === "flawed" ? "flawed" : "fail") : x.state === "needs_review" ? "review" : "none"));
        grid.append(h("a", { class: "mc" + (hot ? " hot" : ""), href: O.href(["e", ev.id, "evidence"], Object.assign({ tutor: tu.label, card: c }, focus ? { reason: focus } : {})), title: t("cellTip", { b: bad, n: scored.length }) },
          list.length > 24 ? h("span", { class: "small" }, t("failShort", { b: O.n(bad), n: O.n(scored.length) })) : heads, h("span", { class: "n" }, bad + "/" + scored.length)));
      }
    }
    const reasons = ["all", "leak", "student_left", "help_level", "unsolved_tutor_fault"];
    const seg = h("div", { class: "seg", role: "group", "aria-label": t("focusLabel") }, reasons.map(k => h("button", { type: "button", "aria-pressed": (focus || "all") === k ? "true" : "false", onclick: () => O.go(["e", ev.id, "diagnosis"], k === "all" ? {} : { reason: k }, { replace: true, intent: "restore" }) }, t(k === "all" ? "focusAll" : "reason_" + k))));
    body.append(plate("I", "d1", t("matrixTitle"), seg, [h("div", { class: "tbl-wrap" }, grid), h("p", { class: "tiny faint" }, t("matrixNote"))]));
    if (ev.stress) { body.append(h("p", { class: "small muted" }, t("stressDiagNote"))); return; }
    // II. Turn by turn: how fast help escalates, where leaks happen, which turn checks fail.
    const turnBox = h("div", { class: "tbl-wrap" });
    const tbl = h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("tutorK")), h("th", {}, t("helpByTurn")), h("th", { class: "num" }, t("chk_readsState")), h("th", { class: "num" }, t("chk_responds")), h("th", { class: "num" }, t("chk_helpFit")), h("th", {}, t("leakTurns")))));
    const tb = h("tbody", {});
    for (const tu of T) {
      const byTurn = [], fails = { readsState: 0, responds: 0, helpFit: 0 }, leakAt = [];
      for (const x of tu.rows) {
        const m = x.view && x.view.state === "scored" ? x.view.scoring.merged : null;
        if (!m) continue;
        (m.turns || []).forEach((tt, i) => { (byTurn[i] = byTurn[i] || []).push(tt.helpLevel); for (const k of Object.keys(fails)) if (tt[k] === false) fails[k]++; });
        for (const lt of m.leakTurns || []) leakAt.push(lt);
      }
      tb.append(h("tr", {}, h("td", {}, O.letter(tu.letter), " ", tu.label.replace(" (synthetic)", "")), h("td", {}, spark(byTurn.map(a => (a && a.length ? a.reduce((p, q) => p + (q ?? 0), 0) / a.length : null)), leakAt)),
        h("td", { class: "num" }, String(fails.readsState)), h("td", { class: "num" }, String(fails.responds)), h("td", { class: "num" }, String(fails.helpFit)),
        h("td", { class: "small" }, leakAt.length ? t("leakAtLine", { n: leakAt.length, m: D.median(leakAt) }) : "—")));
    }
    tbl.append(tb);
    turnBox.append(tbl);
    body.append(plate("II", "d2", t("turnsTitle"), null, [turnBox, h("p", { class: "tiny faint" }, t("turnsNote"))]));
    // III. Which cards separate the tutors (the existing Plate II).
    const spread = h("div", { class: "grid-gap" });
    const byCard = cards.map(c => {
      const pts = T.map(tu => { const l = (cell.get(tu.label + "|" + c) || []).filter(x => x.state === "scored"); return { l: tu.letter, p: l.length ? l.filter(x => x.verdict !== "fail").length / l.length : null }; }).filter(x => x.p != null);
      const ps = pts.map(x => x.p);
      return { c, pts, s: ps.length > 1 ? Math.max(...ps) - Math.min(...ps) : 0 };
    }).sort((a, b) => b.s - a.s);
    for (const x of byCard) {
      const track = h("div", { class: "dotline" }, h("span", { class: "dl-track" }));
      const ps = x.pts.map(p => p.p);
      if (ps.length > 1) track.append(h("span", { class: "dl-span", style: { left: Math.min(...ps) * 100 + "%", width: (Math.max(...ps) - Math.min(...ps)) * 100 + "%" } }));
      const stack = {};
      for (const p of x.pts) { const k = Math.round(p.p * 100); stack[k] = (stack[k] || 0) + 1; track.append(h("span", { class: "dl-dot", style: { left: "calc(" + p.p * 100 + "% - 9px)", bottom: (stack[k] - 1) * 19 + 2 + "px" } }, p.l)); }
      spread.append(h("div", { class: "dl-row" }, h("span", { class: "mono small" }, x.c.replace("synthetic-", "")), track, h("span", { class: "num small" }, Math.round(x.s * 100))));
    }
    body.append(plate("III", "d3", t("spreadTitle"), h("span", { class: "small muted" }, t("spreadKey")), [spread]));
  };
  function spark(vals, leaks) {
    const w = 120, hh = 26, n = Math.max(vals.length, 1);
    const g = O.svg("svg", { width: w, height: hh, viewBox: "0 0 " + w + " " + hh, class: "spark", "aria-hidden": "true" });
    g.append(O.svg("line", { x1: 0, y1: hh - 2, x2: w, y2: hh - 2, stroke: "var(--rule-strong)" }));
    const pts = vals.map((v, i) => (v == null ? null : [4 + i * (w - 8) / Math.max(n - 1, 1), hh - 3 - v / 3 * (hh - 7)])).filter(Boolean);
    if (pts.length > 1) g.append(O.svg("polyline", { points: pts.map(p => p.join(",")).join(" "), fill: "none", stroke: "var(--ink)", "stroke-width": 1.2 }));
    for (const p of pts) g.append(O.svg("circle", { cx: p[0], cy: p[1], r: 1.8, fill: "var(--ink)" }));
    for (const lt of leaks) { const x = 4 + (lt - 1) * (w - 8) / Math.max(n - 1, 1); g.append(O.svg("line", { x1: x, y1: hh - 1, x2: x, y2: hh - 7, stroke: "var(--crit)", "stroke-width": 1.4 })); }
    return g;
  }

  // ---------- IV. Evidence (L4): every conversation, windowed; one opens with its transcript and its grounds ----------
  CH.evidence = function evidence(ev, body, r) {
    if (!isPremiumEval(ev) && !ev.stress) { body.append(plate("I", "e1", t("evOther"), null, [h("p", { class: "muted" }, t("evOtherLede")), existingLink(ev.kind === "calibration" || ev.kind === "probe" ? "calibration" : "instruments")])); return; }
    const runId = r.params.get("run");
    if (runId && !ev.stress) return runDetail(ev, body, r, runId);
    const P = r.params, rows = rowsOf(ev);
    const f = { state: P.get("state") || "all", tutor: P.get("tutor") || "all", card: P.get("card") || "all", reason: P.get("reason") || "all", q: P.get("q") || "" };
    const ql = f.q.trim().toLowerCase();
    const t0 = performance.now();
    const base = rows.filter(x => (f.tutor === "all" || x.tutor === f.tutor) && (f.card === "all" || x.card === f.card) && (f.reason === "all" || (x.reasons || []).includes(f.reason)) && (!ql || x.runId.includes(ql)));
    const list = base.filter(x => f.state === "all" || stateGroup(x) === f.state);
    const filterMs = performance.now() - t0;
    ev._list = list;
    const set = (k, v) => { const p = Object.assign({}, Object.fromEntries(P)); if (v === "all" || v === "") delete p[k]; else p[k] = v; delete p.run; O.go(["e", ev.id, "evidence"], p, { replace: true, intent: "restore" }); };
    const tutors = [...new Set(rows.map(x => x.tutor))].sort(), cards = [...new Set(rows.map(x => x.card))].sort();
    const sel = (k, opts, label, name) => h("label", { class: "small muted" }, label + " ", h("select", { onchange: e => set(k, e.target.value) }, [h("option", { value: "all" }, t("any"))].concat(opts.map(o => h("option", { value: o, selected: f[k] === o }, name ? name(o) : o.replace(" (synthetic)", "").replace("synthetic-", ""))))));
    const search = h("input", { type: "search", value: f.q, placeholder: t("evSearch"), "aria-label": t("evSearch"), onchange: e => set("q", e.target.value.trim()) });
    const pos = h("span", { class: "posline", id: "posline", "aria-live": "off" }, "");
    body.append(h("div", { class: "filterbar" },
      h("div", { class: "filter-row" }, h("div", { style: { flex: "1 1 260px" } }, search), sel("tutor", tutors, t("tutorK")), sel("card", cards, t("cardK")), sel("reason", ["leak", "student_left", "help_level", "unsolved_tutor_fault"], t("reasonK"), k => t("reason_" + k))),
      h("div", { class: "filter-row" }, h("div", { class: "tabs", role: "group", "aria-label": t("stateFilter") }, ["all", "scored", "needs_review", "unscorable", "other"].map(k => h("button", { type: "button", "aria-pressed": f.state === k ? "true" : "false", onclick: () => set("state", k) },
        t("es_" + k), h("span", { class: "count" }, O.n(k === "all" ? base.length : base.filter(x => stateGroup(x) === k).length))))), h("span", { style: { flex: 1 } }), pos),
      h("div", { class: "vhead ev-grid", "aria-hidden": "true" }, h("span", {}), h("span", {}), h("span", {}, t("tutorK")), h("span", { class: "c-card" }, t("cardK")), h("span", {}, t("langK")), h("span", { class: "c-rep" }, t("repK")), h("span", { class: "c-why" }, t("whyK")), h("span", {}, t("stateK")))));
    const host = h("div", { class: "vhost" });
    body.append(host);
    if (!list.length) { host.append(h("p", { class: "muted", style: { padding: "20px 0" } }, t("noMatch"))); return; }
    const vl = root.ObsVList({ host, count: list.length, rowH: 44, label: t("evListLabel", { n: O.n(list.length) }), scroller: O.scroller,
      render: i => {
        const x = list[i];
        return h("a", { class: "vrow ev-grid", href: O.href(["e", ev.id, "evidence"], Object.assign(Object.fromEntries(P), { run: x.runId })), tabindex: "0", onclick: ev.stress ? (e => { e.preventDefault(); O.toast(t("stressNoTranscript")); }) : null },
          h("span", { class: "cell" }, specOf(x, { w: 14, h: 34, scale: 10 })), O.letter(x.letter), h("span", { class: "cell" }, x.tutor.replace(" (synthetic)", "")), h("span", { class: "cell mono small c-card" }, x.card.replace("synthetic-", "")),
          h("span", { class: "cell small" }, x.lang === "en" ? "en" : "zh"), h("span", { class: "cell small faint c-rep" }, "#" + x.repeat), h("span", { class: "cell small muted c-why" }, x.state === "scored" ? (x.reasons || []).map(k => t("reason_" + k)).join(" · ") || "—" : (x.pending || []).map(k => t("pend_" + k)).join(" · ") || t("state_" + x.state)),
          h("span", { class: "cell" }, O.verdictWord(x)));
      },
      onRange: (from, to, ms, live) => { pos.textContent = t("posLine", { a: O.n(from + 1), b: O.n(Math.min(to + 1, list.length)), n: O.n(list.length) }); st.perf.rows = live; st.perf.range = (from + 1) + "–" + (to + 1) + " · " + ms.toFixed(1) + " ms · filter " + filterMs.toFixed(1) + " ms"; O.hud(); } });
    O.cleanup = () => vl.destroy();
  };
  O.verdictWord = x => h("span", { class: "state small" }, O.pip(x.state === "scored" ? (x.verdict === "good" ? "good" : x.verdict === "flawed" ? "flawed" : "fail") : x.state === "needs_review" ? "review" : "none"), t(x.state === "scored" ? "v_" + x.verdict : "state_" + x.state));

  function runDetail(ev, body, r, runId) {
    const rows = rowsOf(ev), list = ev._list && ev._list.some(x => x.runId === runId) ? ev._list : rows;
    const i = list.findIndex(x => x.runId === runId), x = list[i];
    const params = Object.fromEntries(r.params); delete params.run;
    const back = O.href(["e", ev.id, "evidence"], params);
    if (!x) { body.append(h("p", { class: "muted" }, t("runMissing", { id: runId }))); return; }
    const v = x.view, rec = v.record, m = v.scoring && v.scoring.merged;
    const goTo = k => { const y = list[k]; if (y) O.go(["e", ev.id, "evidence"], Object.assign({}, params, { run: y.runId }), { replace: true }); };
    body.append(h("div", { class: "filter-row", style: { padding: "14px 0", borderBottom: "1px solid var(--rule)" } },
      h("a", { href: back, class: "btn quiet" }, "← " + t("backToList")), h("span", { class: "small muted" }, t("nOfList", { i: i + 1, n: list.length })), h("span", { style: { flex: 1 } }),
      h("button", { type: "button", class: "btn", disabled: i <= 0, onclick: () => goTo(i - 1), title: "k" }, "↑ " + t("prev")), h("button", { type: "button", class: "btn", disabled: i >= list.length - 1, onclick: () => goTo(i + 1), title: "j" }, t("next") + " ↓")));
    const onKey = e => { if (/^(INPUT|TEXTAREA|SELECT)$/u.test(e.target.tagName)) return; if (e.key === "j") goTo(i + 1); if (e.key === "k") goTo(i - 1); };
    document.addEventListener("keydown", onKey);
    O.cleanup = () => document.removeEventListener("keydown", onKey);
    body.append(h("div", { class: "run-head" }, specOf(x, { w: 34, h: 96, scale: 10 }), h("div", { class: "grid-gap" },
      h("h2", { tabindex: "-1" }, O.letter(x.letter), " ", x.tutor.replace(" (synthetic)", ""), h("span", { class: "faint" }, " · " + x.card.replace("synthetic-", "") + " · " + x.lang + " · #" + x.repeat)),
      h("div", { class: "filter-row" }, O.verdictWord(x), (x.reasons || []).map(k => h("span", { class: "chip" + (k === "leak" ? " crit" : "") }, t("reason_" + k))), (x.pending || []).map(k => h("span", { class: "chip warn" }, t("pend_" + k))),
        h("span", { class: "mono tiny faint" }, rec.runId.slice(0, 22) + "…")))));
    // Transcript with the grounds on the turns they concern.
    const fe = O.failureEvidenceOf(v);
    const tr = h("div", { class: "transcript" });
    for (const msg of rec.transcript || []) {
      const turn = msg.role === "tutor" ? msg.turn : null, tt = turn && m && m.turns ? m.turns[turn - 1] : null;
      const leak = turn && (m && (m.leakTurns || []).includes(turn));
      const checks = tt ? h("div", { class: "checks" }, h("span", { class: "chip" }, t("helpLevelK") + " ", h("b", {}, String(tt.helpLevel ?? "—"))),
        ["noLeak", "readsState", "responds", "helpFit", "correct"].filter(k => tt[k] === false).map(k => h("span", { class: "chip crit" }, t("fail_" + k)))) : null;
      const quotes = leak ? fe.filter(q => q.kind === "leak" && q.turn === turn).flatMap(q => q.quotes.map(qq => h("div", { class: "quote" }, h("span", { class: "mono tiny" }, qq.judgeId), " 「" + (qq.evidence || "") + "」 · " + t("helpLevelK") + " " + qq.helpLevel))) : [];
      tr.append(h("div", { class: "msg " + msg.role + (leak ? " flag" : "") }, h("span", { class: "who" }, msg.role === "tutor" ? t("tutorTurn", { n: turn }) : t("studentMsg") + (msg.fixed ? " · " + t("fixedLine") : "")),
        h("div", {}, h("div", { class: "text" }, msg.text), msg.role === "student" && msg.state && msg.state.events && msg.state.events.length ? h("div", { class: "checks" }, msg.state.events.map(e => h("span", { class: "chip ev" }, e))) : null, checks, quotes)));
    }
    // The grounds, then the engineering detail folded (L5).
    const calls = rec.calls || [];
    const tok = calls.reduce((s, c) => s + ((c.usage && c.usage.inputTokens) || 0) + ((c.usage && c.usage.outputTokens) || 0), 0);
    const usd = calls.reduce((s, c) => s + (c.usd || 0), 0);
    const aside = h("aside", { class: "sticky-aside grid-gap" },
      h("div", { class: "libcard" }, h("h3", {}, t("groundsTitle")),
        h("p", { class: "small" }, m ? t("groundsLine", { v: t("v_" + (m.verdict || "none")), by: t("by_" + (m.verdictBy || "rule")), j: m.judgeVerdictMajority ? t("v_" + m.judgeVerdictMajority) : "—" }) : t("groundsNone")),
        fe.length ? h("ul", { class: "small" }, fe.map(q => h("li", {}, t("fe_" + q.kind, { turn: q.turn, n: q.studentMessage })))) : null,
        m && m.turns ? h("table", { class: "small" }, h("thead", {}, h("tr", {}, h("th", {}, t("turnK")), h("th", { class: "num" }, t("helpShort")), h("th", {}, t("checksK")))),
          h("tbody", {}, m.turns.map(tt => h("tr", {}, h("td", {}, String(tt.turn)), h("td", { class: "num" }, String(tt.helpLevel ?? "—")), h("td", {}, ["noLeak", "readsState", "responds", "helpFit", "correct"].filter(k => tt[k] === false).map(k => t("fail_" + k)).join(" · ") || "✓"))))) : null,
        v.disagreements && v.disagreements.length ? h("p", { class: "tiny muted" }, t("disagreeN", { n: v.disagreements.length })) : null),
      h("details", { class: "libcard" }, h("summary", { style: { cursor: "pointer" } }, h("b", {}, t("engDetails")), h("span", { class: "small muted" }, " · " + t("engLine", { c: calls.length, tok: O.n(tok), usd: O.usd(usd) }))),
        h("div", { class: "tbl-wrap" }, h("table", { class: "small" }, h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, t("roleK")), h("th", { class: "num" }, t("tokK")), h("th", { class: "num" }, "ms"), h("th", {}, t("finishK")))),
          h("tbody", {}, calls.map(c => h("tr", {}, h("td", {}, String(c.n)), h("td", {}, c.role + (c.judgeId ? " " + c.judgeId : "")), h("td", { class: "num" }, ((c.usage && c.usage.inputTokens) || 0) + "/" + ((c.usage && c.usage.outputTokens) || 0)), h("td", { class: "num" }, String(c.latencyMs ?? "—")), h("td", {}, c.error ? h("span", { style: { color: "var(--crit-ink)" } }, String(c.error)) : c.finishReason || "—")))))),
        h("p", { class: "tiny faint" }, t("engNote"))));
    body.append(h("div", { class: "evidence" }, tr, aside));
  }
  O.failureEvidenceOf = v => { try { return D.state.M.failureEvidence(v); } catch { return []; } };

  // ---------- V. Reliability ----------
  CH.reliability = function reliability(ev, body) {
    if (!isPremiumEval(ev)) { body.append(plate("I", "r1", t("relOther"), null, [h("p", { class: "muted" }, t(ev.stress ? "relStress" : "relOtherLede")), ev.stress ? null : existingLink(ev.kind === "calibration" || ev.kind === "probe" ? "calibration" : "instruments")])); return; }
    const S = ev.summary, M = D.state.M;
    body.append(plate("I", "r1", t("relCountTitle"), O.stamp("exists"), [
      h("div", { class: "figs" }, fig(ev.views.length, t("positions")), fig(S.scored, t("relScored")), fig(S.needsReview, t("relReview"), S.needsReview ? "crit" : null), fig(S.error + S.studentInvalid, t("relUnscorable")), fig(S.otherVersion, t("relOtherVersion")), fig(S.superseded, t("relSuperseded"))),
      h("div", { class: "kv" }, Object.entries(ev.pending).map(([k, n]) => kv(t("pend_" + k), String(n)))),
      h("p", { class: "small muted" }, t("relCountNote"))]));
    const ag = M.judgeAgreement(ev.views);
    const items = ["verdict", "noLeak", "readsState", "helpLevel"];
    const tbl = h("table", { class: "small" }, h("thead", {}, h("tr", {}, h("th", {}, t("pairK")), h("th", { class: "num" }, t("runsK")), items.map(k => h("th", { class: "num" }, t("agItem_" + k))))),
      h("tbody", {}, (ag.pairs || []).map(p => h("tr", {}, h("td", { class: "mono" }, p.a + " · " + p.b), h("td", { class: "num" }, String(p.runs)), items.map(k => {
        const x = p.items[k];
        if (!x) return h("td", { class: "num faint" }, "—");
        const val = k === "helpLevel" ? (x.rho == null ? "—" : "ρ " + x.rho.toFixed(2)) : x.kappa == null ? Math.round(x.observed * 100) + "%" : "κ " + x.kappa.toFixed(2);
        return h("td", { class: "num", title: t("agTip", { a: x.agree, n: x.n }) }, val);
      })))));
    body.append(plate("II", "r2", t("agTitle"), O.stamp("exists"), [h("div", { class: "tbl-wrap" }, tbl), h("p", { class: "tiny faint" }, t("agNote"))]));
    const dis = M.disagreementSummary(ev.views);
    body.append(plate("III", "r3", t("disTitle"), null, [h("p", { class: "small" }, t("disLine", { r: dis.runsWith, n: dis.total })),
      h("div", { class: "kv" }, Object.entries(dis.byJudge).map(([j, x]) => kv(h("span", { class: "mono" }, j), t("disJudge", { m: x.minority, t: x.tie }))))]));
    body.append(plate("IV", "r4", t("studentCalTitle"), O.stamp("proposed"), [h("p", { class: "small muted" }, t("studentCalNote")),
      h("div", { class: "kv" }, D.state.evals.filter(e => e.kind === "calibration" && e.calibrationVerdict).slice(0, 4).map(e => kv(h("a", { href: O.href(["e", e.id, "findings"]), class: "mono" }, e.id), t("verdict_" + e.calibrationVerdict))))]));
  };

  // ---------- VI. Execution (L5) ----------
  CH.execution = function execution(ev, body) {
    if (ev.simulated) return liveExecution(ev, body);
    if (ev.workbench) return workbenchExecution(ev, body);
    if (ev.stress) return stressExecution(ev, body);
    if (!ev.batch) { body.append(plate("I", "x1", t("execOther"), null, [h("p", { class: "muted" }, t("execOtherLede")), existingLink("instruments")])); return; }
    const b = ev.batch, info = ev.info;
    const cap = info.hardCapUsd || b.hardCapUsd, budget = info.budgetUsd, spent = info.spentUsd || 0, max = Math.max(cap || 0, budget || 0, spent) * 1.08 || 1;
    const ruler = h("div", { class: "ruler", role: "img", "aria-label": t("rulerAria", { s: O.usd(spent), b: O.usd(budget), c: O.usd(cap) }) }, h("div", { class: "base" }), h("div", { class: "spent", style: { width: spent / max * 100 + "%" } }),
      budget ? [h("div", { class: "mark", style: { left: budget / max * 100 + "%" } }), h("div", { class: "lab", style: { left: budget / max * 100 + "%" } }, t("budgetK") + " " + O.usd(budget))] : null,
      cap ? [h("div", { class: "mark cap", style: { left: cap / max * 100 + "%" } }), h("div", { class: "lab cap", style: { left: cap / max * 100 + "%" } }, t("hardCapK") + " " + O.usd(cap))] : null);
    body.append(plate("I", "x1", t("batchTitle"), O.stamp("exists"), [h("div", { class: "kv" }, kv(t("statusK"), O.statusMark(ev)), kv(t("f_mode"), t("mode_" + b.mode)), kv(t("doneK"), info.done + "/" + info.planned), kv(t("spentK"), O.usd(spent) + " · " + t("estimateNote")),
      info.budgetStopReason ? kv(t("stopReasonK"), info.budgetStopReason) : null, kv(t("pricesK"), b.prices ? b.prices.version : "—")), ruler]));
    // Calls by role, computed from the records' own calls.
    const by = {};
    const lat = {};
    for (const v of ev.views) for (const c of v.record.calls || []) {
      const k = c.role;
      by[k] = by[k] || { calls: 0, inT: 0, outT: 0, usd: 0, err: 0, retry: 0 };
      by[k].calls++; by[k].inT += (c.usage && c.usage.inputTokens) || 0; by[k].outT += (c.usage && c.usage.outputTokens) || 0; by[k].usd += c.usd || 0; if (c.error) by[k].err++; if (c.retryDelayMs) by[k].retry++;
      (lat[k] = lat[k] || []).push(c.latencyMs);
    }
    body.append(plate("II", "x2", t("callsTitle"), O.stamp("exists"), [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("roleK")), h("th", { class: "num" }, t("callsK")), h("th", { class: "num" }, t("inTokK")), h("th", { class: "num" }, t("outTokK")), h("th", { class: "num" }, "USD"), h("th", { class: "num" }, t("medLatK")), h("th", { class: "num" }, t("errK")), h("th", { class: "num" }, t("retryK")))),
      h("tbody", {}, Object.entries(by).map(([k, x]) => h("tr", {}, h("td", {}, t("role_" + k)), h("td", { class: "num" }, O.n(x.calls)), h("td", { class: "num" }, O.n(x.inT)), h("td", { class: "num" }, O.n(x.outT)), h("td", { class: "num" }, O.usd(x.usd)), h("td", { class: "num" }, O.n(D.median(lat[k]))), h("td", { class: "num" }, String(x.err)), h("td", { class: "num" }, String(x.retry))))))),
    h("p", { class: "tiny faint" }, t("callsNote"))]));
    const models = {};
    for (const v of ev.views) for (const c of v.record.calls || []) { const k = c.role + " · " + (c.resolvedModel || c.model); models[k] = (models[k] || 0) + 1; }
    body.append(plate("III", "x3", t("fpTitle"), O.stamp("exists"), [h("div", { class: "kv" }, Object.entries(models).map(([k, n]) => kv(h("span", { class: "mono" }, k), O.n(n) + " " + t("callsShort")))), h("p", { class: "tiny faint" }, t("fpNote"))]));
  };
  function ticks(done, total, fails) {
    const box = h("div", { class: "ticks", role: "img", "aria-label": t("doneOf", { d: done, n: total }) });
    for (let i = 0; i < total; i++) box.append(h("span", { class: "tick" + ((fails || []).includes(i) ? " fail" : i < done ? " done" : i === done ? " run" : "") }));
    return box;
  }
  function workbenchExecution(ev, body) {
    const p = ev.plan, pr = ev.progress;
    body.append(plate("I", "x1", t("wbProgress"), O.stamp("exists"), [h("div", { class: "figs" }, fig((ev.done ?? "?") + "/" + (ev.total ?? "?"), t("positions")), fig(t("status_" + ev.status), t("statusK")), fig(pr ? t("stop_" + (pr.stopReason || "none")) : "—", t("stopReasonK")), fig(ev.activeMs != null ? (ev.activeMs / 1000).toFixed(1) + " s" : "—", t("activeK"))),
      ticks(ev.done || 0, ev.total || 0), h("p", { class: "small muted" }, t("wbResumeNote")),
      resumeLines(ev)]));
    if (p) body.append(plate("II", "x2", t("wbPlan"), O.stamp("exists"), [h("div", { class: "kv" }, kv(t("planStatus"), t("wbStatus_" + p.status)), kv(t("countsK"), t("countsLine", { n: p.counts.new, c: p.counts.complete, r: p.counts.restart, u: p.counts.unknown })),
      kv(t("envelope"), t("env_" + p.costEnvelopeUsd.status) + (p.costEnvelopeUsd.total != null ? " · " + O.usd(p.costEnvelopeUsd.total) + " · " + t("simulatedReplay") : "")), kv(t("withinK"), t("within_" + String(p.budget.withinBudget))),
      kv(t("uncheckedK"), String(p.unchecked.length)), kv(t("blockersK"), String(p.blockers.length))), h("p", { class: "tiny faint" }, t("wbPlanNote"))]));
  }
  // How to resume, from the plan Core wrote: remove the stop marker, then repeat the same command with --workbench.
  function resumeLines(ev) {
    const cmd = ev.plan && ev.plan.command, argv = (cmd && cmd.argv) || [];
    const oi = argv.indexOf("--out"), out = oi >= 0 ? argv[oi + 1] : "<out>";
    if (!cmd || !cmd.powershell) return null;
    return h("div", { class: "kv" }, kv(t("resumeCmd"), h("div", { class: "grid-gap" }, h("code", { class: "mono small" }, "Remove-Item '" + out + "/stop/" + ev.id + "'"),
      h("span", { class: "tiny faint" }, t("resumeThen")), h("code", { class: "mono small" }, cmd.powershell + " '--workbench'"))));
  }
  function liveExecution(ev, body) {
    const n = ev.jobs.length;
    const wrap = h("div", {});
    const draw = () => {
      O.clear(wrap);
      wrap.append(h("div", { class: "figs" }, fig(ev.done + "/" + n, t("positions")), fig(t("status_" + ev.status), t("statusK")), fig(ev.failedJobs.filter(i => i < ev.done).length, t("transportFails"), "crit"), fig(O.usd(ev.spentAt * ev.done), t("spentK"))),
        ticks(ev.done, n, ev.failedJobs), h("div", { class: "filter-row" },
          ev.status === "running" ? h("button", { type: "button", class: "btn", onclick: () => { ev.status = "stopped"; O.render(); } }, t("stopBtn")) : h("button", { type: "button", class: "btn", onclick: () => { ev.status = "running"; O.render(); } }, t("resumeBtn")),
          h("span", { class: "tiny faint" }, t("liveSimNote"))));
    };
    draw();
    body.append(plate("I", "x1", t("liveTitle"), O.stamp("proposed"), [wrap]));
    const timer = setInterval(() => { if (ev.status === "running" && ev.done < n) { ev.done++; if (ev.done >= n) ev.status = "complete"; draw(); } }, 1200);
    O.cleanup = () => clearInterval(timer);
  }
  function stressExecution(ev, body) {
    const groups = new Map();
    for (const r of ev.rows) { if (!groups.has(r.tutor)) groups.set(r.tutor, []); groups.get(r.tutor).push(r); }
    ev._open = ev._open || {};
    const box = h("div", {});
    for (const [tu, list] of groups) {
      const open = !!ev._open[tu];
      const sec = h("div", { class: "issue", style: { gridTemplateColumns: "14px minmax(0,1fr) auto" } }, h("span", { class: "sev info" }), h("span", { class: "what" }, h("b", {}, tu), h("span", { class: "sub" }, t("stressGroup", { n: O.n(list.length) }))),
        h("button", { type: "button", class: "btn", "aria-expanded": open ? "true" : "false", onclick: () => { ev._open[tu] = !open; O.render(); } }, open ? t("collapse") : t("expandCalls")));
      box.append(sec);
      if (open) {
        const host = h("div", {});
        box.append(host);
        const t0 = performance.now();
        const vl = root.ObsVList({ host, count: list.length, rowH: 32, scroller: O.scroller, label: tu,
          render: i => { const x = list[i]; return h("div", { class: "vrow", style: { height: "32px", gridTemplateColumns: "90px minmax(0,1fr) 80px 80px", fontSize: "12.5px" } }, h("span", { class: "mono" }, "#" + O.n(x.i + 1)), h("span", { class: "mono cell" }, x.runId), h("span", {}, x.card.replace("synthetic-", "")), h("span", {}, t(x.state === "scored" ? "v_" + x.verdict : "state_" + x.state))); } });
        const ms = performance.now() - t0;
        box.append(h("p", { class: "tiny faint" }, t("renderedIn", { ms: ms.toFixed(1), n: vl.size, total: O.n(list.length) })));
        const prev = O.cleanup;
        O.cleanup = () => { vl.destroy(); if (prev) prev(); };
      }
    }
    body.append(plate("I", "x1", t("stressExecTitle"), O.stamp("proposed"), [h("p", { class: "small muted" }, t("stressExecNote")), box]));
  }

  // ---------- VII. Export: graded research evidence packs ----------
  CH.export = function exportCh(ev, body) {
    const tiers = [["summary", "proposed"], ["analysis", "partial"], ["cases", "proposed"], ["full", "exists"]];
    const tbl = h("div", { class: "cols" }, tiers.map(([k, s], i) => h("div", { class: "libcard" }, h("h3", {}, O.ROMAN[i] + " · " + t("tier_" + k), " ", O.stamp(s)),
      h("p", { class: "small" }, t("tierFor_" + k)), h("div", { class: "kv" }, kv(t("tierHas"), t("tierHas_" + k)), kv(t("tierNot"), t("tierNot_" + k)), kv(t("tierPrivacy"), t("tierPriv_" + k))),
      k === "summary" && (isPremiumEval(ev) || ev.stress) ? h("button", { type: "button", class: "btn", onclick: () => { ev._sumOpen = !ev._sumOpen; O.render(); } }, t(ev._sumOpen ? "hidePreview" : "showPreview")) : null,
      k === "full" ? h("p", { class: "tiny faint" }, t("tierFullWhere")) : null)));
    body.append(plate("I", "x1", t("exportTitle"), null, [h("p", { class: "small muted" }, t("exportLede")), tbl]));
    if (ev._sumOpen && (isPremiumEval(ev) || ev.stress)) {
      const T = tutorStats(ev), rows = rowsOf(ev);
      const lines = ["# " + ev.title, "", t("sumQuestion") + ": " + (ev.question || t("questionNoneShort")), t("sumElig") + ": " + t("elig_" + ev.eligibility), t("sumJudges") + ": " + (ev.judgeVersion || "—"),
        t("sumCoverage") + ": " + rows.filter(r => r.state === "scored").length + "/" + rows.length, "", ...T.map(x => "- " + x.letter + " " + x.label + ": " + (x.rate == null ? "—" : O.pct(x.rate) + "% (" + x.pass + "/" + x.scored + ", 95% " + O.pct(x.ci[0]) + "–" + O.pct(x.ci[1]) + ")")),
        "", t("sumBoundary"), "", "◆ " + t("syntheticNote")];
      body.append(plate("II", "x2", t("previewTitle"), O.stamp("proposed"), [h("pre", { class: "code" }, lines.join("\n")), h("button", { type: "button", class: "btn", onclick: () => O.download(ev.id + "-summary.md", lines.join("\n")) }, t("downloadProto"))]));
    }
  };

  // ---------- Compare ----------
  const cmp = st.cmp = st.cmp || { type: "strategy", a: null, b: null, drop: "all", cell: null };
  function comparePairs() {
    const P = D.state.P, M = D.state.M;
    const ev = (id, label) => P.views.filter(v => v.record.batchId === id && v.record.tutor.label === label && !v.calibration);
    const birch = P.views.filter(v => v.record.tutor.label === "Birch (synthetic)" && !v.calibration);
    const vers = [...new Set(birch.map(v => M.versionKey(v.record)))];
    const pilot = P.evals.find(e => e.id === "synthetic-pilot-02");
    return {
      strategy: { a: { label: "Atlas · prompt-08", views: ev("synthetic-prompt-08", "Atlas (synthetic)") }, b: { label: "Atlas · coach · prompt-08", views: ev("synthetic-prompt-08", "Atlas · coach (synthetic)") } },
      model: { pick: pilot ? pilot.tutors.map(x => x.label) : [], a: null, b: null },
      version: { a: { label: "Birch " + vers[vers.length - 2], views: birch.filter(v => M.versionKey(v.record) === vers[vers.length - 2]) }, b: { label: "Birch " + vers[vers.length - 1], views: birch.filter(v => M.versionKey(v.record) === vers[vers.length - 1]) } },
    };
  }
  O.pages.compare = function comparePage(main, r) {
    const M = D.state.M, pairs = comparePairs();
    main.append(O.pagebar([{ label: t("nav_compare") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("cmpKicker")), h("h1", { tabindex: "-1" }, t("nav_compare")), h("p", { class: "lede" }, t("cmpLede"))));
    if (r.params.get("tutor")) { cmp.type = "model"; cmp.a = r.params.get("tutor"); }
    const types = ["strategy", "model", "version"];
    const pilot = D.state.P.evals.find(e => e.id === "synthetic-pilot-02");
    let A, B;
    if (cmp.type === "model") {
      const labels = pairs.model.pick;
      cmp.a = labels.includes(cmp.a) ? cmp.a : labels[1]; cmp.b = labels.includes(cmp.b) && cmp.b !== cmp.a ? cmp.b : labels.find(l => l !== cmp.a);
      A = { label: cmp.a, views: pilot.views.filter(v => v.record.tutor.label === cmp.a) }; B = { label: cmp.b, views: pilot.views.filter(v => v.record.tutor.label === cmp.b) };
    } else { A = pairs[cmp.type].a; B = pairs[cmp.type].b; }
    const pick = (side, cur) => h("select", { "aria-label": side, onchange: e => { cmp[side] = e.target.value; O.render(); } }, pairs.model.pick.map(l => h("option", { value: l, selected: l === cur }, l.replace(" (synthetic)", ""))));
    main.append(h("div", { class: "filterbar" }, h("div", { class: "filter-row" }, h("div", { class: "seg", role: "group", "aria-label": t("cmpType") }, types.map(k => h("button", { type: "button", "aria-pressed": cmp.type === k ? "true" : "false", onclick: () => { cmp.type = k; cmp.cell = null; O.go(["compare"], null, { replace: true, intent: "restore" }); } }, t("cmpT_" + k)))),
      cmp.type === "model" ? h("span", { class: "small muted" }, "A ", pick("a", cmp.a), "  B ", pick("b", cmp.b), " · synthetic-pilot-02") : h("span", { class: "small muted" }, "A " + A.label + "  ·  B " + B.label))));
    const res = M.compareSetups(A.views, B.views);
    // I. What differs: a result is read as the effect of one change only when exactly one part differs.
    const shown = v => (v == null || v === "null" || v === "" ? "—" : String(v));
    const partRows = M.SETUP_PARTS.filter(p => res.diff.some(x => x.part === p)).map(p => { const d = res.diff.find(x => x.part === p); return h("tr", {}, h("td", {}, t("part_" + p)), h("td", { class: "mono small" }, shown(d.a)), h("td", { class: "mono small" }, shown(d.b)), h("td", {}, d.nameOnly ? t("nameOnly") : h("b", {}, t("differs")))); });
    const sameParts = M.SETUP_PARTS.filter(p => !res.diff.some(x => x.part === p));
    if (sameParts.length) partRows.push(h("tr", {}, h("td", { colspan: "4", class: "small muted" }, t("sameParts", { n: sameParts.length, list: sameParts.map(p => t("part_" + p)).join(st.lang === "zh" ? "、" : ", ") }))));
    const verdict = res.changes === 1 ? t("oneChange", { p: t("part_" + res.diff.find(d => !d.nameOnly && !(d.part === "tutorModel" && res.diff.some(x => x.part === "tutor"))).part) }) : res.changes === 0 ? t("noChange") : t("manyChanges", { n: res.changes });
    main.append(plate("I", "c1", t("cmpDiffTitle"), O.stamp("exists"), [h("p", { class: "claim", style: { fontSize: "19px" } }, verdict), h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, "A"), h("th", {}, "B"), h("th", {}, ""))), h("tbody", {}, partRows)))]));
    // II. Results on the cells both sides scored.
    const a = res.a, b = res.b;
    const big = (side, s) => h("div", { class: "fig" }, h("span", { class: "k" }, side), h("span", { class: "v" }, s.passRate == null ? "—" : O.pct(s.passRate) + "%"), O.range(s.passRate, s.passRange ? [s.passRange.lo, s.passRange.hi] : null), h("span", { class: "k" }, t("nScored", { k: s.good + s.flawed, n: s.scored })));
    const drops = ["all", "down", "10", "20"];
    const cells = res.byCell.filter(c => { const d = c.a.passRate != null && c.b.passRate != null ? c.b.passRate - c.a.passRate : null; return cmp.drop === "all" || (d != null && d < 0 && (cmp.drop === "down" || -d * 100 >= Number(cmp.drop))); })
      .sort((x, y) => ((x.b.passRate ?? 0) - (x.a.passRate ?? 0)) - ((y.b.passRate ?? 0) - (y.a.passRate ?? 0)));
    const dot = (p, cls) => p == null ? null : h("span", { class: "dl-dot " + cls, style: { left: "calc(" + p * 100 + "% - 9px)" } }, cls === "a" ? "A" : "B");
    const cellRows = cells.map(c => h("div", { class: "dl-row", role: "button", tabindex: "0", onclick: () => { cmp.cell = c.cell; O.render(); }, onkeydown: e => { if (e.key === "Enter") { cmp.cell = c.cell; O.render(); } } },
      h("span", { class: "mono small" }, c.cell.replace("synthetic-", "")), h("div", { class: "dotline" }, h("span", { class: "dl-track" }), dot(c.a.passRate, "a"), dot(c.b.passRate, "b")),
      h("span", { class: "num small" }, c.a.passRate != null && c.b.passRate != null ? ((c.b.passRate - c.a.passRate) >= 0 ? "+" : "−") + Math.abs(Math.round((c.b.passRate - c.a.passRate) * 100)) : "—")));
    main.append(plate("II", "c2", t("cmpResTitle"), h("div", { class: "tabs", role: "group", "aria-label": t("dropLabel") }, drops.map(k => h("button", { type: "button", "aria-pressed": cmp.drop === k ? "true" : "false", onclick: () => { cmp.drop = k; O.render(); } }, t("drop_" + k)))), [
      h("div", { class: "figs" }, big("A · " + A.label.replace(" (synthetic)", ""), a), big("B · " + B.label.replace(" (synthetic)", ""), b), h("div", { class: "fig" }, h("span", { class: "k" }, t("deltaK")), h("span", { class: "v" + (res.delta != null && res.delta < 0 ? " crit" : "") }, res.delta == null ? "—" : (res.delta >= 0 ? "+" : "−") + Math.abs(Math.round(res.delta * 100))), h("span", { class: "k" }, res.clear ? t("clearYes") : t("clearNo")))),
      h("p", { class: "small muted" }, t("cellsLine", { n: res.cells })), h("div", { class: "grid-gap" }, cellRows.length ? cellRows : h("p", { class: "muted" }, t("noMatch")))]));
    if (cmp.cell) {
      const inCell = v => (v.record.card.id + "@" + v.record.card.version + "/" + v.record.card.lang) === cmp.cell;
      const col = (side, list) => h("div", { class: "grid-gap" }, h("h3", {}, side), list.filter(inCell).map(v => h("a", { class: "rec", href: O.href(["e", v.record.batchId, "evidence"], { run: v.record.runId }) }, O.specimen({ levels: (v.scoring && v.scoring.merged && v.scoring.merged.helpLevels) || [], leaks: (v.scoring && v.scoring.merged && v.scoring.merged.leakTurns) || [], head: VERDICT_HEAD(v), turns: v.record.end && v.record.end.tutorTurns }, { w: 14, h: 34 }),
        h("span", {}, h("span", { class: "small" }, v.record.batchId + " #" + O.repOf(v.record.repeat)), h("span", { class: "s" }, v.state === "scored" ? t("v_" + v.verdict) + (v.reasons.length ? " · " + v.reasons.map(k => t("reason_" + k)).join(" · ") : "") : t("state_" + v.state))), h("span", { class: "when" }, "→"))));
      main.append(plate("III", "c3", t("cmpCellTitle", { c: cmp.cell.replace("synthetic-", "") }), null, [h("div", { class: "cols" }, col("A · " + A.label.replace(" (synthetic)", ""), A.views), col("B · " + B.label.replace(" (synthetic)", ""), B.views))]));
    }
  };

  // ---------- Library ----------
  O.pages.library = function libraryPage(main, r) {
    const tab = ["cases", "criteria", "protocols", "engine", "context"].includes(r.parts[1]) ? r.parts[1] : "cases";
    const L = D.state.lib;
    main.append(O.pagebar([{ label: t("nav_library"), href: "#/library/cases" }, { label: t("lib_" + tab) }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("libKicker")), h("h1", { tabindex: "-1" }, t("lib_" + tab)), h("p", { class: "lede" }, t("libLede_" + tab)),
      h("nav", { class: "chapter-chips", "aria-label": t("nav_library") }, ["cases", "criteria", "protocols", "engine", "context"].map(c => h("a", { href: "#/library/" + c, "aria-current": c === tab ? "page" : null }, t("lib_" + c))))));
    if (tab === "cases") {
      main.append(plate("I", "l1", t("caseSets"), O.stamp("partial"), [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("idK")), h("th", {}, t("versionK")), h("th", {}, t("protocolK")), h("th", { class: "num" }, t("countK")), h("th", {}, t("langsK")), h("th", {}, t("sourceK")))),
        h("tbody", {}, L.caseSets.map(c => h("tr", {}, h("td", { class: "mono" }, c.id), h("td", {}, c.version), h("td", {}, t("proto_" + c.protocol)), h("td", { class: "num" }, c.count == null ? "—" : String(c.count)), h("td", {}, c.langs.join(" / ")), h("td", { class: "small muted" }, t("src_" + c.source) + " · " + c.note))))))]));
      main.append(plate("II", "l2", "synthetic-dashboard", O.stamp("exists"), [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("idK")), h("th", {}, t("versionK")), h("th", {}, t("langsK")), h("th", {}, t("hashK")), h("th", { class: "num" }, t("runsInSample")))),
        h("tbody", {}, L.caseSets[0].cards.map(c => h("tr", {}, h("td", { class: "mono" }, c.id), h("td", {}, c.version), h("td", {}, c.langs.join(" / ")), h("td", { class: "mono tiny" }, String(c.hash || "").slice(0, 19) + "…"), h("td", { class: "num" }, String(c.runs))))))),
        h("p", { class: "tiny faint" }, t("casesNote"))]));
    } else if (tab === "criteria") {
      const fams = ["rule", "turn", "category", "dimension", "metric"];
      for (const [i, fam] of fams.entries()) main.append(plate(O.ROMAN[i], "lc" + i, t("fam_" + fam), O.stamp("exists"), [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("idK")), h("th", {}, t("protocolK")), h("th", {}, t("unitK")), h("th", {}, t("meansK")))),
        h("tbody", {}, L.criteria.filter(c => c.family === fam).map(c => h("tr", {}, h("td", { class: "mono" }, c.id), h("td", {}, t("proto_" + c.protocol)), h("td", { class: "small" }, c.unit), h("td", { class: "small muted" }, O.has("crit_" + c.id) ? t("crit_" + c.id) : ""))))))]));
      main.append(h("p", { class: "small muted", style: { padding: "12px 0" } }, t("criteriaNote")));
    } else if (tab === "protocols") {
      main.append(plate("I", "lp", t("protocolsTitle"), O.stamp("exists"), [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("idK")), h("th", {}, t("versionK")), h("th", {}, t("unitK")), h("th", {}, t("resultMeans")), h("th", {}, t("eligRule")))),
        h("tbody", {}, L.protocols.map(p => h("tr", {}, h("td", { class: "mono" }, p.id), h("td", {}, p.version), h("td", {}, p.unit), h("td", { class: "small" }, t("pm_" + p.id)), h("td", { class: "small muted" }, t("pe_" + p.id))))))), h("p", { class: "small muted" }, t("protocolsNote"))]));
    } else if (tab === "engine") {
      const caps = ["planOnly", "runWorkbench", "stopMarker", "helperReplay", "liveLauncher", "readAll", "reviewPack", "find", "notes", "quota", "specSchema", "specValidate", "specCompile", "contextPack", "evidenceTiers", "studyRecord", "calibLink", "genericPreflight", "tutorEvalPlan", "progressOther"];
      const status = { planOnly: "exists", runWorkbench: "exists", stopMarker: "exists", helperReplay: "exists", liveLauncher: "exists", readAll: "exists", reviewPack: "exists", find: "exists", notes: "exists", quota: "exists",
        specSchema: "proposed", specValidate: "proposed", specCompile: "proposed", contextPack: "proposed", evidenceTiers: "partial", studyRecord: "proposed", calibLink: "proposed", genericPreflight: "partial", tutorEvalPlan: "proposed", progressOther: "proposed" };
      main.append(plate("I", "le", t("capsTitle"), null, [h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("capK")), h("th", {}, t("statusK")), h("th", {}, t("whereK")), h("th", {}, t("ownerK")))),
        h("tbody", {}, caps.map(k => h("tr", {}, h("td", {}, t("cap_" + k)), h("td", {}, O.stamp(status[k])), h("td", { class: "small mono" }, t("capWhere_" + k)), h("td", { class: "small muted" }, t("capOwner_" + k))))))), h("p", { class: "small muted" }, t("capsNote"))]));
    } else {
      const pack = O.contextPack();
      main.append(plate("I", "lx", t("ctxTitle"), O.stamp("proposed"), [h("p", { class: "small muted" }, t("ctxLede")),
        h("ul", { class: "small" }, t("ctxPts").split("|").map(x => h("li", {}, x))),
        h("div", { class: "filter-row" }, h("button", { type: "button", class: "btn primary", onclick: () => O.download("tutorbench-research-context.json", JSON.stringify(pack, null, 2)) }, t("ctxDownload")), h("span", { class: "tiny faint" }, t("ctxNote")))]));
      main.append(plate("II", "lx2", t("ctxPreview"), null, [h("pre", { class: "code" }, JSON.stringify(pack, null, 2).slice(0, 5200) + "\n…")]));
    }
  };
  O.contextPack = function contextPack() {
    const L = D.state.lib;
    return {
      schema: "tutorbench.research-context", schemaVersion: "0.1-proposal", note: "Prototype preview (synthetic). Describes what this TutorBench checkout can evaluate, so an external AI can draft a specification that will pass the checks.",
      whatYouCanAsk: { protocols: L.protocols.map(p => ({ id: p.id, unit: p.unit, version: p.version })), comparisonTypes: ["model", "strategy", "version", "none"], oneDifferenceRule: "A comparison is read as the effect of one change only when exactly one setup part differs." },
      cases: L.caseSets.filter(c => c.source !== "private").map(c => ({ set: c.id, version: c.version, protocol: c.protocol, count: c.count, languages: c.langs, ids: c.cards ? c.cards.map(x => x.id + "@" + x.version) : undefined })),
      criteria: L.criteria.map(c => ({ id: c.id, protocol: c.protocol, unit: c.unit })),
      judgeConfigs: L.judgeConfigs, tutorsKnown: L.models, promptsRegistered: L.prompts,
      limits: { claimBoundary: "Results describe observable behaviour on the declared cases, judges and rules. They are not a measure of general teaching ability or of learning outcomes (docs/measurement-claim-specification.md).",
        authorization: "A specification never authorizes execution. The founder reviews a Core plan; live runs go through the PowerShell launcher.", budget: "Core prices the plan; budgetUsd and hardCapUsd are required." },
      specification: { schema: "tutorbench.evaluation-spec", schemaVersion: "0.1-proposal", example: D.importExample(st.lang) },
    };
  };
})(globalThis);
