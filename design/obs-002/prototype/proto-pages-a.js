// OBS-002 prototype, pages part 1: Desk, New (quick test / full evaluation / import), Evaluations, Sources, Design notes.
// Design prototype only. Synthetic data; nothing here runs a model or reads a folder.
/* global document, Blob, URL, FileReader, setTimeout, clearTimeout */
"use strict";
(function (root) {
  const O = root.ObsProto, D = root.ObsProtoData;
  const { h, t, st } = O;

  // ---------- shared: one line that says what an evaluation found, in its own unit ----------
  O.headline = function headline(e) {
    if (e.status === "draft") return t("hlDraft", { who: e.drafter || "?" });
    if (e.simulated) return t("hlLive", { d: e.done, n: e.jobs.length });
    if (e.stress) return t("hlStress", { n: O.n(e.rows.length) });
    if (e.workbench) return t("hlWorkbench", { d: e.done ?? "?", n: e.total ?? "?" });
    if (e.system === "premium" && e.kind === "evaluation") {
      const rated = e.tutors.filter(x => x.sum.passRate != null);
      if (!rated.length) return t("hlNoScored");
      if (rated.length === 1) return t("hlOne", { who: rated[0].label, p: O.pct(rated[0].sum.passRate), k: rated[0].sum.good + rated[0].sum.flawed, n: rated[0].sum.scored });
      const ps = rated.map(x => x.sum.passRate);
      return t("hlMany", { n: rated.length, lo: O.pct(Math.min(...ps)), hi: O.pct(Math.max(...ps)) });
    }
    if (e.kind === "calibration" || e.kind === "probe") return t("hlCalib", { v: e.calibrationVerdict ? t("verdict_" + e.calibrationVerdict) : t("verdict_none"), n: e.views.length });
    if (e.kind === "health") return t(e.reading.overall === "determined" ? "hlHealthOk" : "hlHealth", { s: e.reading.score ?? "—", a: e.reading.dimensions.assessed, n: e.reading.dimensions.total });
    if (e.kind === "tutoreval") { const c = e.item.counts || {}; return t("hlTutorEval", { s: e.item.overallScore == null ? "n/a" : e.item.overallScore.toFixed(2), p: c.passed ?? "?", n: e.item.caseRunCount ?? "?", x: c.error ?? 0 }); }
    if (e.kind === "audit") return t("hlAudit", { s: e.item.status, v: e.item.verdict });
    return "";
  };

  // ---------- Desk ----------
  O.pages.desk = function desk(main) {
    const S = D.state;
    main.append(O.pagebar([{ label: t("nav_desk") }]));
    main.append(h("header", { class: "page-head" },
      h("span", { class: "dateline" }, O.day(O.TODAY_ISO) + " · " + t("deskAsOf")),
      h("h1", { tabindex: "-1" }, t("deskTitle")),
      h("p", { class: "lede" }, t("deskLede"))));
    // Needs you: everything that waits for a person, in one place (it used to be spread over five views).
    const needs = [];
    for (const e of S.evals.filter(x => x.status === "draft")) needs.push({ sev: "info", text: t("needDraft", { title: e.title }), sub: t("needDraftSub", { who: e.drafter }), href: O.href(["e", e.id, "spec"]) });
    for (const e of S.evals.filter(x => x.system === "premium" && x.kind === "evaluation" && x.summary && x.summary.needsReview)) needs.push({ sev: "warn", text: t("needReview", { n: e.summary.needsReview, b: e.id }), sub: t("needReviewSub"), href: O.href(["e", e.id, "evidence"], { state: "needs_review" }) });
    for (const e of S.evals.filter(x => x.status === "budget_stop" || x.status === "model_version_drift")) needs.push({ sev: "crit", text: t("needStop_" + e.status, { b: e.id }), sub: e.purpose || "", href: O.href(["e", e.id, "execution"]) });
    for (const e of S.evals.filter(x => x.workbench && x.status === "stopped")) needs.push({ sev: "warn", text: t("needResume", { b: e.id }), sub: t("needResumeSub"), href: O.href(["e", e.id, "execution"]) });
    if (S.quota && S.quota.alerts) for (const a of S.quota.alerts.filter(x => x.kind === "red" || x.kind === "expired").slice(0, 2)) needs.push({ sev: "crit", text: t("needQuota_" + a.kind, { p: a.provider, pct: a.pct == null ? "0" : Math.round(a.pct * 100) }), sub: t("needQuotaSub"), href: "#/sources" });
    const needsPlate = h("section", { class: "plate", "aria-labelledby": "need-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "I" })), h("h2", { id: "need-h" }, t("needTitle"), h("span", { class: "faint" }, " · " + needs.length)))),
      h("div", { class: "issues" }, needs.map(x => h("div", { class: "issue" }, h("span", { class: "sev " + (x.sev === "crit" ? "" : x.sev) }),
        h("span", { class: "what" }, h("a", { href: x.href }, x.text), h("span", { class: "sub" }, x.sub)), h("a", { class: "small", href: x.href }, t("open") + " →")))));
    // Running and resumable
    const running = S.evals.filter(e => e.status === "running" || (e.workbench && e.status === "stopped"));
    const runPlate = h("section", { class: "plate", "aria-labelledby": "run-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "II" })), h("h2", { id: "run-h" }, t("runTitle")))),
      h("div", { class: "recent" }, running.map(e => {
        const total = e.simulated ? e.jobs.length : O.wbTotal(e), done = e.simulated ? e.done : O.wbDone(e);
        return h("a", { class: "rec", href: O.href(["e", e.id, "execution"]) }, O.pip(e.status === "running" ? "live" : "stop"),
          h("span", {}, h("span", { class: "t" }, e.title), h("span", { class: "s" }, t("status_" + e.status) + " · " + t("doneOf", { d: done ?? "?", n: total ?? "?" }) + (e.simulated ? " · " + t("simulated") : ""), " ", e.simulated ? O.stamp("proposed") : O.stamp("exists")),
            O.miniTicks(done, total)), h("span", { class: "when" }, e.simulated ? t("now") : O.when(e.createdAt)));
      })));
    // Recent
    const recent = S.evals.filter(e => e.status !== "running" && e.status !== "draft" && !e.workbench && e.createdAt).slice(0, 7);
    const recPlate = h("section", { class: "plate", "aria-labelledby": "rec-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "III" })), h("h2", { id: "rec-h" }, t("recentTitle"))), h("a", { href: "#/evals", class: "small" }, t("allEvals", { n: S.evals.length }) + " →")),
      h("div", { class: "recent" }, recent.map(e => h("a", { class: "rec", href: O.href(["e", e.id, O.defaultChapter(e)]) }, O.statusPip(e),
        h("span", {}, h("span", { class: "t" }, e.title), h("span", { class: "s" }, O.headline(e) + " · " + t("elig_" + e.eligibility))), h("span", { class: "when" }, O.dayShort(e.createdAt))))));
    const starts = h("aside", { class: "desk-side", "aria-labelledby": "start-h" },
      h("section", { class: "plate" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("startKicker")), h("h2", { id: "start-h" }, t("startTitle")))),
        h("div", { class: "starts" },
          h("a", { class: "start", href: "#/new/quick" }, h("span", { class: "n" }, t("new_quick")), h("span", { class: "d" }, t("new_quickD"))),
          h("a", { class: "start", href: "#/new/full" }, h("span", { class: "n" }, t("new_full")), h("span", { class: "d" }, t("new_fullD"))),
          h("a", { class: "start", href: "#/new/import" }, h("span", { class: "n" }, t("new_import")), h("span", { class: "d" }, t("new_importD")))),
        h("p", { class: "small muted" }, t("orOpenFolder"), " ", O.stamp("exists"))),
      h("section", { class: "plate" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("sourceKicker")), h("h2", {}, t("sourceTitle")))),
        h("p", { class: "small muted" }, t("sourceLine", { n: O.n(S.P.ds.runs.length), b: S.P.ds.batches.length, o: S.evals.filter(e => e.system !== "premium").length })),
        h("p", { class: "small" }, h("span", { class: "stamp synthetic" }, t("synthetic")), " ", t("syntheticNote")),
        h("a", { href: "#/sources", class: "small" }, t("sourceMore") + " →")));
    main.append(h("div", { class: "desk-grid" }, h("div", {}, needsPlate, runPlate, recPlate), starts));
  };
  O.statusPip = e => O.pip({ running: "live", stopped: "stop", draft: "draft", budget_stop: "fail", model_version_drift: "fail" }[e.status] || (e.eligibility === "undetermined" ? "review" : "good"));
  O.wbTotal = e => e.total ?? null;
  O.wbDone = e => e.done ?? null;
  O.miniTicks = (done, total) => {
    if (total == null) return null;
    const n = Math.min(total, 96), k = done == null ? 0 : Math.round(done / total * n);
    const box = h("span", { class: "ticks", style: { marginTop: "8px" }, "aria-hidden": "true" });
    for (let i = 0; i < n; i++) box.append(h("span", { class: "tick" + (i < k ? " done" : i === k ? " run" : ""), style: { width: "4px", height: "10px" } }));
    return box;
  };

  // ---------- New: the three ways in, one path ----------
  const PATH = [["spec", "proposed"], ["check", "proposed"], ["plan", "exists"], ["review", "partial"], ["authorize", "exists"], ["run", "exists"]];
  O.pathLine = active => h("ol", { class: "pathline", "aria-label": t("pathLabel") }, PATH.map(([k, s], i) => h("li", { class: active === k ? "on" : null },
    h("span", { class: "pn" }, String(i + 1)), h("span", { class: "pt" }, t("path_" + k)), O.stamp(s))));
  O.pages.new = function newPage(main, r) {
    const sub = r.parts[1];
    if (sub === "quick") return O.pages.quick(main, r);
    if (sub === "full") return O.pages.full(main, r);
    if (sub === "import") return O.pages.importSpec(main, r);
    main.append(O.pagebar([{ label: t("nav_new") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("newKicker")), h("h1", { tabindex: "-1" }, t("newTitle")), h("p", { class: "lede" }, t("newLede"))));
    main.append(h("section", { class: "plate" }, O.pathLine(null)));
    main.append(h("section", { class: "plate" }, h("div", { class: "cols-3" },
      ["quick", "full", "import"].map(k => h("div", { class: "libcard" }, h("h2", {}, t("new_" + k)), h("p", { class: "small muted" }, t("new_" + k + "Long")),
        h("ul", { class: "small plain" }, t("new_" + k + "Pts").split("|").map(x => h("li", {}, x))),
        h("a", { class: "btn" + (k === "quick" ? " primary" : ""), href: "#/new/" + k }, t("new_" + k + "Go") + " →"))))));
    // Quick vs full: what is the same and what is not.
    const rows = ["scoring", "judges", "student", "cases", "repeats", "question", "eligibility", "review"];
    main.append(h("section", { class: "plate", "aria-labelledby": "qf-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "II" })), h("h2", { id: "qf-h" }, t("qfTitle"))), O.stamp("proposed")),
      h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, t("new_quick")), h("th", {}, t("new_full")))),
        h("tbody", {}, rows.map(k => h("tr", {}, h("td", { class: "muted" }, t("qf_" + k)), h("td", {}, t("qfQ_" + k)), h("td", {}, t("qfF_" + k)))))))));
  };

  // ---------- Quick test ----------
  const quick = st.quick = st.quick || { tutors: new Set(["Atlas (synthetic)", "Birch (synthetic)"]), cards: new Set(["synthetic-tiles", "synthetic-fractions"]), langs: new Set(["zh-CN", "en"]), repeats: 1, planned: false };
  function tutorsKnown() {
    const S = D.state, out = new Map();
    for (const v of S.P.views) if (!v.calibration && !out.has(v.record.tutor.label)) out.set(v.record.tutor.label, { label: v.record.tutor.label, letter: S.P.letters.get(v.record.tutor.label), model: v.record.tutor.resolvedModel || v.record.tutor.requestedModel, prompt: v.record.tutor.tutorPromptId || null });
    return [...out.values()].sort((a, b) => a.letter.localeCompare(b.letter));
  }
  O.tutorsKnown = tutorsKnown;
  O.ciHalf = n => { if (!n) return null; const w = D.wilson(Math.round(n / 2), n); return Math.round((w[1] - w[0]) * 50); };
  O.pages.quick = function quickPage(main) {
    const S = D.state, set = S.lib.caseSets[0];
    main.append(O.pagebar([{ label: t("nav_new"), href: "#/new" }, { label: t("new_quick") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("newKicker")), h("h1", { tabindex: "-1" }, t("new_quick")), h("p", { class: "lede" }, t("quickLede"))));
    const rerender = () => { quick.planned = false; O.render(); };
    const pickT = tutorsKnown().map(x => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: quick.tutors.has(x.label), onchange: e => { if (e.target.checked) quick.tutors.add(x.label); else quick.tutors.delete(x.label); rerender(); } }),
      O.letter(x.letter), h("span", {}, x.label.replace(" (synthetic)", "")), h("span", { class: "faint tiny mono" }, x.model)));
    const pickC = set.cards.map(c => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: quick.cards.has(c.id), onchange: e => { if (e.target.checked) quick.cards.add(c.id); else quick.cards.delete(c.id); rerender(); } }),
      h("span", { class: "mono" }, c.id.replace("synthetic-", "")), h("span", { class: "faint tiny" }, "v" + c.version)));
    const pickL = ["zh-CN", "en"].map(l => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: quick.langs.has(l), onchange: e => { if (e.target.checked) quick.langs.add(l); else quick.langs.delete(l); rerender(); } }), t("lang_" + l)));
    const reps = h("div", { class: "seg", role: "group", "aria-label": t("repeats") }, [1, 2, 3].map(n => h("button", { type: "button", "aria-pressed": quick.repeats === n ? "true" : "false", onclick: () => { quick.repeats = n; rerender(); } }, String(n))));
    const T = quick.tutors.size, C = quick.cards.size, L = quick.langs.size, R = quick.repeats, pos = T * C * L * R, perArm = C * L * R;
    const left = h("div", {},
      h("section", { class: "plate", "aria-labelledby": "qt-h" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "I" })), h("h2", { id: "qt-h" }, t("qTutors")))), h("div", { class: "picks" }, pickT)),
      h("section", { class: "plate", "aria-labelledby": "qc-h" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "II" })), h("h2", { id: "qc-h" }, t("qCases")))),
        h("div", { class: "field" }, h("span", { class: "lab" }, t("caseSet")), h("div", { class: "seg" }, h("button", { type: "button", "aria-pressed": "true" }, "synthetic-dashboard · " + t("proto_dialogue")),
          h("button", { type: "button", "aria-disabled": "true", title: t("caseSetOtherTip") }, "tutor-eval-v0.2a · " + t("proto_single-response"))), h("span", { class: "tiny faint" }, t("caseSetOtherTip"))),
        h("div", { class: "field" }, h("span", { class: "lab" }, t("cards")), h("div", { class: "picks" }, pickC)),
        h("div", { class: "cols" }, h("div", { class: "field" }, h("span", { class: "lab" }, t("languages")), h("div", { class: "picks" }, pickL)), h("div", { class: "field" }, h("span", { class: "lab" }, t("repeats")), reps))),
      h("section", { class: "plate", "aria-labelledby": "qf2-h" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "III" })), h("h2", { id: "qf2-h" }, t("qFixed"))), O.stamp("exists")),
        h("p", { class: "small muted" }, t("qFixedLede")),
        h("div", { class: "kv" }, h("div", { class: "k" }, t("lv_scoring")), h("div", {}, h("span", { class: "mono" }, S.P.judgeVersion), " · " + t("rules") + " 1.0.0"),
          h("div", { class: "k" }, t("lv_student")), h("div", {}, "learner · DeepSeek-V4.1-Flash ", h("span", { class: "faint" }, "(mock)")),
          h("div", { class: "k" }, t("lv_protocol")), h("div", {}, "premium.dialogue · record v6"),
          h("div", { class: "k" }, t("mode")), h("div", {}, t("mode_offline_replay")))),
      quick.planned ? O.planPreview([...quick.tutors], [...quick.cards], [...quick.langs], R) : null);
    const aside = h("aside", { class: "sticky-aside", "aria-labelledby": "qsum-h" },
      h("div", { class: "libcard" }, h("h2", { id: "qsum-h" }, t("qSummary")),
        h("div", { class: "figs" }, h("div", { class: "fig" }, h("span", { class: "v" }, O.n(pos)), h("span", { class: "k" }, t("positions"))), h("div", { class: "fig" }, h("span", { class: "v" }, perArm ? "±" + O.ciHalf(perArm) : "—"), h("span", { class: "k" }, t("ciPerTutor", { n: perArm })))),
        h("p", { class: "small" }, O.elig({ eligibility: "exploratory" }), " ", t("qElig")),
        h("p", { class: "tiny faint" }, t("qCostNote"), " ", O.stamp("exists")),
        h("button", { type: "button", class: "btn primary", disabled: !pos, onclick: () => { quick.planned = true; O.render(); setTimeout(() => { const n = document.getElementById("plan-h"); if (n) n.scrollIntoView({ block: "start" }); }, 0); } }, t("makePlan")),
        h("a", { class: "small", href: "#/new/full", onclick: () => O.seedFullFromQuick() }, t("upgradeFull") + " →")));
    main.append(h("div", { class: "aside-cols" }, left, aside));
  };
  // A plan preview: positions laid out by tutor × card × language (the page counts; Core prices and authorizes).
  O.planPreview = function planPreview(tutors, cards, langs, reps) {
    const box = h("section", { class: "plate", "aria-labelledby": "plan-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "IV" })), h("h2", { id: "plan-h" }, t("planTitle"))), h("span", {}, O.stamp("partial"))),
      h("p", { class: "small muted" }, t("planNote")));
    const grid = h("div", { class: "matrix", style: { gridTemplateColumns: "minmax(140px, 200px) repeat(" + cards.length * langs.length + ", minmax(54px, 1fr))" } });
    grid.append(h("div", { class: "mh" }, ""));
    for (const c of cards) for (const l of langs) grid.append(h("div", { class: "mh mono" }, c.replace("synthetic-", "") + " " + (l === "en" ? "en" : "zh")));
    for (const tu of tutors) {
      grid.append(h("div", { class: "rh" }, h("span", {}, tu.replace(" (synthetic)", ""))));
      for (let i = 0; i < cards.length * langs.length; i++) grid.append(h("div", { class: "mc", style: { cursor: "default" } }, Array.from({ length: reps }, () => h("span", { class: "tick", style: { height: "12px" } }))));
    }
    box.append(h("div", { class: "tbl-wrap" }, grid));
    box.append(h("div", { class: "kv" },
      h("div", { class: "k" }, t("planStatus")), h("div", {}, t("planStatusProto"), " ", O.stamp("exists")),
      h("div", { class: "k" }, t("envelope")), h("div", {}, t("envelopeProto")),
      h("div", { class: "k" }, t("runOffline")), h("div", {}, h("button", { type: "button", class: "btn", "aria-disabled": "true", title: t("needHelper") }, t("startReplay")), " ", h("span", { class: "tiny faint" }, t("needHelper"))),
      h("div", { class: "k" }, t("runLive")), h("div", {}, t("liveLauncher"), h("div", { class: "tiny faint" }, t("liveNote")))));
    return box;
  };

  // ---------- Full evaluation: the parameter hierarchy ----------
  const full = st.full = st.full || { onlyChanged: false, values: null };
  const LEVELS = ["goal", "protocol", "sample", "scoring", "subjects", "execution", "eligibility"];
  const LEVEL_KEYS = {
    goal: ["question", "comparison", "metric", "claim"], protocol: ["protocol", "student", "inference", "languages"], sample: ["caseSet", "cards", "repeats", "order"],
    scoring: ["judgeConfig", "rules", "criteria", "review"], subjects: ["tutors"], execution: ["mode", "budget", "reserve", "hardCap", "stops"],
  };
  O.LEVELS = LEVELS;
  function defaults() {
    return {
      question: "", comparison: "model", metric: "passRate", claim: "",
      protocol: "premium.dialogue v6", student: "learner · DeepSeek-V4.1-Flash", inference: "none", languages: ["zh-CN", "en"],
      caseSet: "synthetic-dashboard", cards: ["synthetic-tiles", "synthetic-fractions", "synthetic-shadows", "synthetic-loops"], repeats: 3, order: "plan order",
      judgeConfig: D.state.P.judgeVersion, rules: "1.0.0", criteria: ["rule.leak", "rule.student_left", "rule.help_level", "rule.unsolved_tutor_fault"], review: "pending-not-counted",
      tutors: ["Atlas (synthetic)", "Birch (synthetic)", "Cedar (synthetic)", "Dune (synthetic)"],
      mode: "offline_replay", budget: 5, reserve: 0.05, hardCap: "", stops: "budget · drift",
    };
  }
  O.seedFullFromQuick = () => { full.values = Object.assign(defaults(), { tutors: [...quick.tutors], cards: [...quick.cards], languages: [...quick.langs], repeats: Math.max(3, quick.repeats) }); };
  // Renders the hierarchy, editable or read-only. vals: current values; base: defaults (a changed value gets a bar).
  O.levels = function levels(vals, base, opts) {
    const ro = opts && opts.readOnly, only = opts && opts.onlyChanged, marks = (opts && opts.marks) || {};
    const changed = k => JSON.stringify(vals[k]) !== JSON.stringify(base[k]);
    const set = (k, v) => { vals[k] = v; if (opts && opts.onChange) opts.onChange(); };
    const show = v => (Array.isArray(v) ? v.join(", ") : v === "" || v == null ? "—" : String(v));
    const row = (k, input) => {
      if (only && !changed(k) && !marks[k]) return null;
      const cls = "k" + (marks[k] === "bad" ? " bad" : marks[k] === "ign" ? " ign" : changed(k) ? " mod" : "");
      return [h("div", { class: cls, title: changed(k) ? t("modifiedTip") : null }, t("f_" + k)), h("div", {}, ro || !input ? h("span", { class: /cards|criteria|judgeConfig/u.test(k) ? "mono" : null }, show(vals[k])) : input,
        marks[k] === "bad" ? h("div", { class: "tiny", style: { color: "var(--crit-ink)" } }, t("markBad_" + k)) : null, marks[k] === "ign" ? h("div", { class: "tiny faint" }, t("markIgn")) : null)];
    };
    const txt = k => h("input", { type: "text", value: vals[k], oninput: e => { vals[k] = e.target.value; }, onchange: e => set(k, e.target.value), "aria-label": t("f_" + k) });
    const area = k => h("textarea", { rows: 2, oninput: e => { vals[k] = e.target.value; }, onchange: e => set(k, e.target.value), "aria-label": t("f_" + k), style: { fontFamily: "var(--font)", fontSize: "14px" } }, vals[k]);
    const sel = (k, opts2) => h("select", { onchange: e => set(k, e.target.value), "aria-label": t("f_" + k) }, opts2.map(o => h("option", { value: o, selected: vals[k] === o }, O.has("opt_" + k + "_" + o) ? t("opt_" + k + "_" + o) : o)));
    const num = k => h("input", { type: "number", value: vals[k], min: 0, step: "any", style: { width: "110px" }, onchange: e => set(k, e.target.value === "" ? "" : Number(e.target.value)), "aria-label": t("f_" + k) });
    const multi = (k, options, label) => h("div", { class: "picks" }, options.map(o => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: vals[k].includes(o), onchange: e => set(k, e.target.checked ? [...vals[k], o] : vals[k].filter(x => x !== o)) }), label ? label(o) : o)));
    const S = D.state;
    const body = {
      goal: [row("question", area("question")), row("comparison", sel("comparison", ["model", "strategy", "version", "none"])), row("metric", sel("metric", ["passRate", "rule.leak", "rule.student_left"])), row("claim", area("claim"))],
      protocol: [row("protocol", null), row("student", null), row("inference", sel("inference", ["none", "high"])), row("languages", multi("languages", ["zh-CN", "en"], l => t("lang_" + l)))],
      sample: [row("caseSet", null), row("cards", multi("cards", S.lib.caseSets[0].cards.map(c => c.id), c => h("span", { class: "mono" }, c.replace("synthetic-", "")))), row("repeats", num("repeats")), row("order", null)],
      scoring: [row("judgeConfig", sel("judgeConfig", S.lib.judgeConfigs)), row("rules", null), row("criteria", multi("criteria", S.lib.criteria.filter(c => c.protocol === "dialogue").map(c => c.id), c => h("span", { class: "mono" }, c))), row("review", null)],
      subjects: [row("tutors", multi("tutors", tutorsKnown().map(x => x.label), l => l.replace(" (synthetic)", "")))],
      execution: [row("mode", sel("mode", ["offline_replay", "live"])), row("budget", num("budget")), row("reserve", num("reserve")), row("hardCap", txt("hardCap")), row("stops", null)],
    };
    const nT = (vals.tutors || []).length, nC = (vals.cards || []).length, nL = (vals.languages || []).length, nR = Number(vals.repeats) || 0;
    const summary = {
      goal: vals.question ? vals.question.slice(0, 80) + (vals.question.length > 80 ? "…" : "") : t("noQuestion"),
      protocol: vals.protocol + " · " + (vals.languages || []).join(" / "),
      sample: vals.caseSet + " · " + t("nCards", { n: nC }) + " × " + nR,
      scoring: vals.judgeConfig + " · " + t("nCriteria", { n: (vals.criteria || []).length }),
      subjects: t("nTutors", { n: nT }),
      execution: t("mode_" + vals.mode) + " · $" + vals.budget,
      eligibility: t(vals.mode === "live" ? "eligLive" : "eligFormalProto"),
    };
    const box = h("div", { class: "levels" });
    LEVELS.forEach((k, i) => {
      const keys = k === "eligibility" ? [] : body[k].filter(Boolean);
      const nChanged = k === "eligibility" ? 0 : LEVEL_KEYS[k].filter(changed).length;
      if (only && k !== "eligibility" && !keys.length) return;
      const d = h("details", { class: "level", open: (opts && opts.openAll) || i === 0 || (only && keys.length) ? true : null, id: "lv-" + k },
        h("summary", {}, h("span", { class: "no" }, O.ROMAN[i]), h("span", { class: "name" }, t("lv_" + k)), h("span", { class: "sum" }, summary[k]),
          h("span", { class: "meta" }, nChanged ? h("span", { class: "chip" }, t("changedN", { n: nChanged })) : null, marks["lv_" + k] ? h("span", { class: "chip crit" }, t("problem")) : null)),
        h("div", { class: "body" }, k === "eligibility" ? O.eligBlock(vals, nT, nC * nL * nR) : h("div", { class: "kv" }, keys)));
      box.append(d);
    });
    return box;
  };
  O.eligBlock = (vals, nT, perArm) => h("div", { class: "grid-gap" },
    h("p", {}, O.elig({ eligibility: vals.mode === "live" ? "formal" : "rehearsal" }), " ", t("eligStatement", { n: perArm, ci: O.ciHalf(perArm) ?? "—" })),
    vals.mode === "live" ? null : h("p", { class: "small muted" }, t("eligRehearsal")),
    h("ul", { class: "small muted" }, h("li", {}, t("eligClaimBoundary", { j: vals.judgeConfig })), h("li", {}, t("eligStudentCal"), " ", O.stamp("proposed")), h("li", {}, t("eligNotLearning"))));
  O.pages.full = function fullPage(main) {
    if (!full.values) full.values = defaults();
    const base = defaults(), vals = full.values;
    main.append(O.pagebar([{ label: t("nav_new"), href: "#/new" }, { label: t("new_full") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("newKicker")), h("h1", { tabindex: "-1" }, t("new_full")), h("p", { class: "lede" }, t("fullLede"))));
    const changedN = Object.keys(vals).filter(k => JSON.stringify(vals[k]) !== JSON.stringify(base[k])).length;
    const nT = vals.tutors.length, perArm = vals.cards.length * vals.languages.length * (Number(vals.repeats) || 0);
    const left = h("div", {},
      h("div", { class: "filter-row", style: { marginBottom: "10px" } }, h("label", { class: "pick" }, h("input", { type: "checkbox", checked: full.onlyChanged, onchange: e => { full.onlyChanged = e.target.checked; O.render(); } }), t("onlyChanged", { n: changedN })), O.stamp("proposed")),
      O.levels(vals, base, { onlyChanged: full.onlyChanged, onChange: () => O.render() }));
    const aside = h("aside", { class: "sticky-aside" }, h("div", { class: "libcard" }, h("h2", {}, t("fullSummary")),
      h("div", { class: "figs" }, h("div", { class: "fig" }, h("span", { class: "v" }, O.n(nT * perArm)), h("span", { class: "k" }, t("positions"))), h("div", { class: "fig" }, h("span", { class: "v" }, perArm ? "±" + O.ciHalf(perArm) : "—"), h("span", { class: "k" }, t("ciPerTutor", { n: perArm })))),
      h("p", { class: "small" }, t("changedN", { n: changedN }), vals.question ? "" : " · " + t("noQuestionShort")),
      h("button", { type: "button", class: "btn primary", onclick: () => { const ev = O.draftFromFull(vals); O.go(["e", ev.id, "spec"], null, {}); } }, t("saveDraft")),
      h("button", { type: "button", class: "btn", onclick: () => download("evaluation-spec.json", JSON.stringify(O.specFromFull(vals), null, 2)) }, t("exportSpec")), h("span", { class: "tiny faint" }, O.stamp("proposed"), " ", t("exportSpecNote"))));
    main.append(h("div", { class: "aside-cols" }, left, aside));
  };
  O.specFromFull = vals => ({
    schema: "tutorbench.evaluation-spec", schemaVersion: "0.1-proposal", title: vals.question ? vals.question.slice(0, 60) : "Untitled evaluation", drafter: { kind: "person" },
    question: vals.question, comparison: { type: vals.comparison }, protocol: { id: "premium.dialogue", version: "6" },
    cases: { set: vals.caseSet, ids: vals.cards, versions: "frozen" }, languages: vals.languages, repeats: Number(vals.repeats),
    subjects: vals.tutors.map(l => { const x = tutorsKnown().find(k => k.label === l); return { label: l, model: x ? String(x.model).split("-")[0] : l }; }),
    scoring: { criteria: vals.criteria, judgeConfig: vals.judgeConfig, rulesVersion: vals.rules }, primaryMetric: vals.metric, claims: vals.claim ? [vals.claim] : [],
    budget: { usd: vals.budget, hardCapUsd: vals.hardCap === "" ? undefined : Number(vals.hardCap) }, execution: { mode: vals.mode },
  });
  let draftN = 0;
  O.draftFromFull = vals => {
    const spec = O.specFromFull(vals);
    const ev = { id: "draft-full-" + (++draftN), system: "premium", protocol: "dialogue", unit: "conversation", title: spec.title, purpose: null, question: vals.question || null,
      specFrom: "spec", kind: "evaluation", eligibility: "draft", status: "draft", createdAt: new Date().toISOString(), spec, drafter: t("drafterPerson"), synthetic: true };
    D.add(ev);
    return ev;
  };
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = h("a", { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  O.download = download;

  // ---------- Import a specification ----------
  const imp = st.imp = st.imp || { text: null, drafter: "ChatGPT", result: null, registered: false };
  O.pages.importSpec = function importPage(main) {
    if (imp.text == null) imp.text = JSON.stringify(D.importExample(st.lang), null, 2);
    main.append(O.pagebar([{ label: t("nav_new"), href: "#/new" }, { label: t("new_import") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("newKicker")), h("h1", { tabindex: "-1" }, t("new_import")), h("p", { class: "lede" }, t("importLede"))));
    const ta = h("textarea", { rows: 16, spellcheck: "false", "aria-label": t("specText"), oninput: e => { imp.text = e.target.value; imp.result = null; } }, imp.text);
    const file = h("input", { type: "file", accept: ".json,application/json", class: "sr-only", id: "spec-file", onchange: e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { imp.text = String(rd.result); imp.result = D.checkSpec(imp.text); O.render(); };
      rd.readAsText(f);
    } });
    const zone = h("div", { class: "dropzone", ondragover: e => { e.preventDefault(); zone.classList.add("over"); }, ondragleave: () => zone.classList.remove("over"),
      ondrop: e => { e.preventDefault(); zone.classList.remove("over"); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) { const rd = new FileReader(); rd.onload = () => { imp.text = String(rd.result); imp.result = D.checkSpec(imp.text); O.render(); }; rd.readAsText(f); } } },
      h("div", { class: "filter-row" }, h("span", { class: "small muted" }, t("dropHere")), h("label", { class: "btn", for: "spec-file" }, t("pickFile")), file,
        h("label", { class: "small muted" }, t("drafter") + " ", h("select", { onchange: e => { imp.drafter = e.target.value; } }, ["ChatGPT", "Claude", "Gemini", t("drafterPerson"), t("drafterOther")].map(x => h("option", { selected: imp.drafter === x }, x))))),
      ta,
      h("div", { class: "filter-row" }, h("button", { type: "button", class: "btn primary", onclick: () => { imp.result = D.checkSpec(imp.text); O.render(); setTimeout(() => { const n = document.getElementById("chk-h"); if (n) n.scrollIntoView({ block: "start" }); }, 0); } }, t("checkSpec")),
        h("button", { type: "button", class: "btn quiet", onclick: () => { imp.text = JSON.stringify(D.importExample(st.lang), null, 2); imp.result = null; imp.registered = false; O.render(); } }, t("loadExample")),
        h("span", { class: "tiny faint" }, t("schemaNote"), " ", O.stamp("proposed"))));
    const left = h("div", {}, h("section", { class: "plate", "aria-labelledby": "src-h" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "I" })), h("h2", { id: "src-h" }, t("specSource")))), zone));
    const res = imp.result;
    if (res) {
      left.append(O.checkPlate(res, "II", { fixes: true }));
      if (res.spec) left.append(h("section", { class: "plate", "aria-labelledby": "lv-h" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "III" })), h("h2", { id: "lv-h" }, t("specAsLevels")))),
        h("p", { class: "small muted" }, t("specLevelsNote")), O.specLevels(res)));
    }
    const aside = h("aside", { class: "sticky-aside" }, h("div", { class: "libcard" }, h("h2", {}, t("importState")),
      h("p", {}, O.elig({ eligibility: "draft" })),
      res ? h("div", { class: "figs" }, h("div", { class: "fig" }, h("span", { class: "v" + (res.blocking ? " crit" : "") }, String(res.blocking)), h("span", { class: "k" }, t("blocking"))), h("div", { class: "fig" }, h("span", { class: "v" }, String(res.warnings)), h("span", { class: "k" }, t("warnings"))), h("div", { class: "fig" }, h("span", { class: "v" }, String(res.ignored.length)), h("span", { class: "k" }, t("ignoredFields")))) : h("p", { class: "small muted" }, t("notChecked")),
      h("p", { class: "small muted" }, t("neverAuthorizes")),
      h("button", { type: "button", class: "btn primary", disabled: !res || !res.spec || res.blocking > 0, onclick: () => { const ev = O.draftFromImport(res); O.go(["e", ev.id, "spec"]); } }, t("saveDraftReview")),
      res && res.blocking ? h("p", { class: "tiny", style: { color: "var(--crit-ink)" } }, t("fixFirst")) : null));
    main.append(h("div", { class: "aside-cols" }, left, aside));
  };
  O.draftFromImport = res => {
    const spec = res.spec;
    const ev = { id: "draft-import-" + (++draftN), system: "premium", protocol: "dialogue", unit: "conversation", title: spec.title || "Imported specification", purpose: null, question: spec.question || null,
      specFrom: "spec", kind: "evaluation", eligibility: "draft", status: "draft", createdAt: new Date().toISOString(), spec, drafter: imp.drafter, check: res, synthetic: true, imported: true };
    D.add(ev);
    return ev;
  };
  // The check results as a plate (Import page and an evaluation's Spec chapter).
  O.checkPlate = function checkPlate(res, no, opts) {
    const mk = s => h("span", { class: "mk " + (s === "ok" ? "ok" : s === "bad" ? "bad" : s === "part" ? "part" : "none"), "aria-label": t("chk_" + s) }, s === "ok" ? "✓" : s === "bad" ? "✕" : s === "part" ? "!" : "○");
    const fix = [];
    if (opts && opts.fixes && res.spec) {
      const crit = res.checks.find(c => c.id === "criteria");
      if (crit && crit.items.some(i => i.s === "bad")) fix.push(h("button", { type: "button", class: "btn", onclick: () => { const s = res.spec; s.scoring.criteria = s.scoring.criteria.filter(id => !crit.items.some(i => i.s === "bad" && i.v.startsWith(id))); imp.text = JSON.stringify(s, null, 2); imp.result = D.checkSpec(imp.text); O.render(); } }, t("fixCriteria")));
      const cl = res.checks.find(c => c.id === "claims");
      if (cl && cl.items.some(i => i.s === "bad")) fix.push(h("button", { type: "button", class: "btn", onclick: () => { const s = res.spec; s.claims = s.claims.filter(c => !cl.items.some(i => i.s === "bad" && i.v === c)); imp.text = JSON.stringify(s, null, 2); imp.result = D.checkSpec(imp.text); O.render(); } }, t("fixClaims")));
      const refs = res.checks.find(c => c.id === "refs");
      if (refs && refs.items.some(i => i.k === "ref_prompt_missing")) fix.push(h("button", { type: "button", class: "btn", onclick: () => {
        const s = res.spec;
        for (const sub of s.subjects) if (sub.prompt && !D.state.lib.prompts.some(p => p.id === sub.prompt.id)) D.state.lib.prompts.push({ id: sub.prompt.id, version: sub.prompt.version, protoRegistered: true });
        imp.registered = true; imp.result = D.checkSpec(imp.text); O.render();
      } }, t("fixPrompt")));
    }
    return h("section", { class: "plate", "aria-labelledby": "chk-h" },
      h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: no })), h("h2", { id: "chk-h", tabindex: "-1" }, t("checkTitle"))),
        h("span", { class: "small" }, t("checkSummary", { b: res.blocking, w: res.warnings, i: res.ignored.length }), " ", O.stamp("proposed"))),
      h("div", { class: "checks-list" }, res.checks.map(c => h("div", { class: "check" }, mk(c.status),
        h("div", {}, h("span", { class: "t" }, t("chkName_" + c.id)), h("span", { class: "small muted" }, " · " + t("chkWhat_" + c.id)),
          h("ul", {}, c.items.map(i => h("li", {}, (i.s && i.s !== "ok" ? (i.s === "bad" ? "✕ " : "! ") : ""), t("ci_" + i.k, { v: i.v }), i.list ? h("span", { class: "mono tiny" }, " " + i.list.join(", ")) : null))))))),
      fix.length ? h("div", { class: "filter-row" }, h("span", { class: "small muted" }, t("fixes")), fix) : null);
  };
  // A specification shown as the same hierarchy as a full evaluation, with what the spec set, what defaults, what is ignored.
  O.specLevels = function specLevels(res) {
    const s = res.spec || {}, base = defaults();
    const vals = Object.assign(defaults(), {
      question: s.question || "", comparison: (s.comparison && s.comparison.type) || "none", metric: s.primaryMetric || base.metric, claim: (s.claims || []).join(" · "),
      languages: s.languages || base.languages, caseSet: (s.cases && s.cases.set) || base.caseSet, cards: (s.cases && s.cases.ids) || base.cards, repeats: s.repeats ?? base.repeats,
      judgeConfig: (s.scoring && s.scoring.judgeConfig) || base.judgeConfig, rules: (s.scoring && s.scoring.rulesVersion) || base.rules, criteria: (s.scoring && s.scoring.criteria) || base.criteria,
      tutors: (s.subjects || []).map(x => x.label), mode: (s.execution && s.execution.mode) || "offline_replay", budget: s.budget ? s.budget.usd : base.budget, hardCap: s.budget && s.budget.hardCapUsd != null ? s.budget.hardCapUsd : "",
    });
    const marks = {};
    const crit = res.checks.find(c => c.id === "criteria");
    if (crit && crit.status === "bad") { marks.criteria = "bad"; marks.lv_scoring = true; }
    const refs = res.checks.find(c => c.id === "refs");
    if (refs && refs.items.some(i => i.s !== "ok")) { marks.tutors = refs.items.some(i => i.s === "bad") ? "bad" : null; }
    if (res.ignored.length) marks.mode = "ign";
    return O.levels(vals, base, { readOnly: true, marks, openAll: true });
  };

  // ---------- Evaluations (all of them; running, drafts, history) ----------
  const evl = st.evl = st.evl || { status: "all", kind: "all", q: "" };
  const STATUS_TABS = ["all", "running", "draft", "complete", "stopped"];
  const statusGroup = e => (e.status === "running" ? "running" : e.status === "draft" ? "draft" : e.status === "complete" ? "complete" : "stopped");
  const kindGroup = e => (e.system !== "premium" ? "other" : e.eligibility === "diagnostic" ? "diagnostic" : e.kind === "evaluation" ? "evaluation" : "calibration");
  O.pages.evals = function evalsPage(main) {
    const S = D.state;
    main.append(O.pagebar([{ label: t("nav_evals") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("evalsKicker")), h("h1", { tabindex: "-1" }, t("nav_evals"), h("span", { class: "faint" }, " " + S.evals.length)), h("p", { class: "lede" }, t("evalsLede"))));
    const q = evl.q.trim().toLowerCase();
    const matchQ = e => !q || (e.title + " " + e.id + " " + (e.purpose || "") + " " + (e.question || "") + " " + (e.views ? e.views.map(v => v.record.runId + " " + v.record.tutor.label).join(" ") : "")).toLowerCase().includes(q);
    const base = S.evals.filter(e => matchQ(e) && (evl.kind === "all" || kindGroup(e) === evl.kind));
    const list = base.filter(e => evl.status === "all" || statusGroup(e) === evl.status);
    const input = h("input", { type: "search", value: evl.q, placeholder: t("evalsSearch"), "aria-label": t("evalsSearch"), oninput: e => { evl.q = e.target.value; clearTimeout(O._evlT); O._evlT = setTimeout(() => { O.render(); const n = document.querySelector(".filterbar input[type=search]"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 160); } });
    main.append(h("div", { class: "filterbar" }, input,
      h("div", { class: "filter-row" }, h("div", { class: "tabs", role: "group", "aria-label": t("statusFilter") }, STATUS_TABS.map(k => h("button", { type: "button", "aria-pressed": evl.status === k ? "true" : "false", onclick: () => { evl.status = k; O.render(); } }, t("st_" + k), h("span", { class: "count" }, String(k === "all" ? base.length : base.filter(e => statusGroup(e) === k).length))))),
        h("span", { class: "spacer", style: { flex: 1 } }),
        h("label", { class: "small muted" }, t("kindFilter") + " ", h("select", { onchange: e => { evl.kind = e.target.value; O.render(); } }, ["all", "evaluation", "calibration", "diagnostic", "other"].map(k => h("option", { value: k, selected: evl.kind === k }, t("kg_" + k)))))),
      h("div", { class: "vhead evl-grid", "aria-hidden": "true" }, h("span", {}), h("span", {}, t("colEval")), h("span", { class: "c-q" }, t("colProtocol")), h("span", { class: "c-kind" }, t("colElig")), h("span", { class: "c-head" }, t("colHeadline")), h("span", {}, t("colWhen")))));
    const head = null;
    const rows = h("div", { role: "list", "aria-label": t("nav_evals") }, list.map(e => h("a", { role: "listitem", class: "vrow evl-grid", style: { position: "relative", height: "auto", minHeight: "56px", padding: "8px" }, href: O.href(["e", e.id, O.defaultChapter(e)]) },
      O.statusPip(e), h("span", { class: "cell" }, h("span", { style: { fontFamily: "var(--display)", fontSize: "16px" } }, e.title), h("span", { class: "tiny faint", style: { display: "block", overflow: "hidden", textOverflow: "ellipsis" } }, e.question || e.purpose || ""),
        // On a phone the eligibility and the headline move under the name rather than out of sight.
        h("span", { class: "narrow-only" }, O.elig(e), h("span", { class: "small" }, O.headline(e)))),
      h("span", { class: "cell small muted c-q" }, t("proto_" + e.protocol) + " · " + t("unit_" + e.unit)), h("span", { class: "cell c-kind" }, O.elig(e)), h("span", { class: "cell small c-head" }, O.headline(e)), h("span", { class: "cell tiny faint", title: e.createdAt ? O.day(e.createdAt) : null }, e.createdAt ? O.dayShort(e.createdAt) : "—"))));
    main.append(h("section", { class: "plate", style: { paddingTop: "8px" } }, head, list.length ? rows : h("p", { class: "muted" }, t("noMatch")),
      D.stress ? null : h("p", { class: "small muted", style: { marginTop: "18px" } }, h("button", { type: "button", class: "btn", onclick: () => { const ev = D.makeStress(30000); D.add(ev); O.render(); O.toast(t("stressMade", { ms: ev.madeInMs.toFixed(0) })); } }, t("makeStress")), " ", O.stamp("proposed"), " ", t("makeStressNote"))));
  };
  O.toast = msg => { const n = h("div", { class: "toast", role: "status" }, msg); document.body.append(n); setTimeout(() => n.remove(), 2400); };

  // ---------- Sources and prototype settings ----------
  O.pages.sources = function sourcesPage(main) {
    const S = D.state;
    main.append(O.pagebar([{ label: t("nav_sources") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("sourcesKicker")), h("h1", { tabindex: "-1" }, t("nav_sources")), h("p", { class: "lede" }, t("sourcesLede"))));
    const files = ["model.js", "instruments.js", "workbench.js", "quota.js", "sample/sample-data.js", "sample/instruments-sample.js", "sample/workbench-sample.js", "sample/quota-sample.js"];
    main.append(h("section", { class: "plate", "aria-labelledby": "s1" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "I" })), h("h2", { id: "s1" }, t("loadedTitle"))), O.stamp("exists")),
      h("div", { class: "kv" },
        h("div", { class: "k" }, t("loadedRuns")), h("div", {}, t("sourceSample", { n: O.n(S.P.ds.runs.length), b: S.P.ds.batches.length })),
        h("div", { class: "k" }, t("loadedOther")), h("div", {}, String(S.evals.filter(e => e.system !== "premium").length) + " · TutorEval / Health / P1"),
        h("div", { class: "k" }, t("loadedWb")), h("div", {}, S.evals.some(e => e.workbench) ? t("loadedWbYes") : "—"),
        h("div", { class: "k" }, t("loadedFrom")), h("div", { class: "mono" }, files.join(" · ")),
        h("div", { class: "k" }, t("intakeKey")), h("div", {}, t("intakeNote")))));
    if (S.quota) {
      main.append(h("section", { class: "plate", "aria-labelledby": "s2" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "II" })), h("h2", { id: "s2" }, t("quotaTitle"))), O.stamp("exists")),
        h("p", { class: "small muted" }, t("quotaNote")),
        h("div", { class: "issues" }, (S.quota.alerts || []).map(a => h("div", { class: "issue" }, h("span", { class: "sev " + (a.kind === "red" || a.kind === "expired" ? "" : "warn") }), h("span", { class: "what" }, a.provider + " · " + t("qa_" + a.kind, { pct: a.pct == null ? "—" : Math.round(a.pct * 100), d: a.days ?? "" })), h("span", {}))))));
    }
    const toggle = (label, on, fn) => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: on, onchange: e => fn(e.target.checked) }), label);
    main.append(h("section", { class: "plate", "aria-labelledby": "s3" }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: "III" })), h("h2", { id: "s3" }, t("protoSettings"))), O.stamp("proposed")),
      h("div", { class: "picks" },
        toggle(t("setStamps"), st.stamps, v => { st.stamps = v; O.store.set("stamps", v ? "on" : "off"); document.documentElement.dataset.stamps = v ? "on" : "off"; }),
        toggle(t("setHud"), st.hud, v => { st.hud = v; O.store.set("hud", v ? "on" : "off"); O.hud(); }),
        toggle(t("setContainer"), st.scrollMode === "container", v => { st.scrollMode = v ? "container" : "document"; O.store.set("scroll", st.scrollMode); document.documentElement.dataset.scroll = st.scrollMode; st.scroll.clear(); O.render(); })),
      h("p", { class: "small muted" }, t("setContainerNote")),
      h("div", { class: "filter-row" }, h("button", { type: "button", class: "btn", onclick: () => { st.scroll.clear(); O.toast(t("scrollCleared")); } }, t("clearScroll")))));
  };

  // A structure drawn as rows: branch marks, then the name in the display face, then what it holds. Set in a grid,
  // not in monospace, so Chinese and Latin line up alike.
  O.treeView = function treeView(text) {
    const lines = text.split("\n");
    const box = h("div", { class: "tree", role: "list" });
    lines.forEach((line, i) => {
      const m = /^([\s│├└─]*)(.*)$/u.exec(line), branch = m[1], rest = m[2];
      if (i === 0) { box.append(h("div", { class: "tree-root", role: "listitem" }, rest)); return; }
      const parts = rest.split(/\s{2,}/u);
      const cont = /^│?\s+$/u.test(branch) || !/[├└]/u.test(branch);
      box.append(h("div", { class: "tree-row" + (cont ? " cont" : ""), role: "listitem" }, h("span", { class: "br", "aria-hidden": "true" }, branch.replace(/\s+$/u, "")),
        cont ? h("span", { class: "td" }, rest.trim()) : [h("span", { class: "tn" }, parts[0]), h("span", { class: "td" }, parts.slice(1).join("  "))]));
    });
    return box;
  };

  // ---------- Design notes: the two candidate structures ----------
  O.pages.design = function designPage(main) {
    main.append(O.pagebar([{ label: t("nav_design") }]));
    main.append(h("header", { class: "page-head" }, h("span", { class: "kicker" }, t("designKicker")), h("h1", { tabindex: "-1" }, t("designTitle")), h("p", { class: "lede" }, t("designLede"))));
    const plate = (no, id, title, kids) => h("section", { class: "plate", "aria-labelledby": id }, h("div", { class: "plate-head" }, h("div", { class: "title" }, h("span", { class: "plate-no" }, t("plate", { n: no })), h("h2", { id }, title))), kids);
    main.append(plate("I", "d0", t("designNow"), [h("p", { class: "small muted" }, t("designNowNote")), O.treeView(t("treeNow"))]));
    main.append(plate("II", "d1", t("designA"), [h("p", { class: "small muted" }, t("designANote")), O.treeView(t("treeA")), h("ul", { class: "small" }, t("designAPts").split("|").map(x => h("li", {}, x)))]));
    main.append(plate("III", "d2", t("designB"), [h("p", { class: "small muted" }, t("designBNote")), O.treeView(t("treeB")), h("ul", { class: "small" }, t("designBPts").split("|").map(x => h("li", {}, x)))]));
    const paths = ["A", "B", "C", "D", "E", "F"];
    main.append(plate("IV", "d3", t("designClicks"), [h("p", { class: "small muted" }, t("designClicksNote")),
      h("div", { class: "tbl-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("taskPath")), h("th", {}, t("colNow")), h("th", {}, t("colA")), h("th", {}, t("colB")))),
        h("tbody", {}, paths.map(p => h("tr", {}, h("td", {}, t("tp_" + p)), h("td", { class: "small muted" }, t("tpNow_" + p)), h("td", { class: "small" }, t("tpA_" + p)), h("td", { class: "small" }, h("b", {}, t("tpB_" + p))))))))]));
  };
})(globalThis);
