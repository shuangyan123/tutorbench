// OBS-002 Phase A prototype: the data side. Design prototype only.
// Everything shown is synthetic. Results come from the Observatory's own bundled synthetic samples, read through the
// Observatory's own pure modules (model.js, instruments.js, workbench.js), unchanged and loaded from the product
// folder. Items the product does not have yet (evaluation specifications, a library, a context pack, a simulated live
// run, a 30,000-conversation stress sample) are made here, marked "proposed" or "prototype" wherever they show.
/* global document, performance */
"use strict";
(function (root) {
  const D = {};
  const metaBase = () => { const m = document.querySelector('meta[name="obs-base"]'); return m ? m.getAttribute("content") : "../../../tools/premium-dashboard/"; };
  // The Observatory's files, in the order the product page loads them. Loaded after the first paint (on demand),
  // so the shell never waits for the 4.7 MB sample.
  const FILES = ["model.js", "instruments.js", "workbench.js", "quota.js", "sample/sample-data.js", "sample/instruments-sample.js", "sample/workbench-sample.js", "sample/quota-sample.js"];
  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.async = false;
      s.onload = () => resolve(src);
      s.onerror = () => reject(new Error("failed to load " + src));
      document.head.append(s);
    });
  }
  D.load = function load() {
    if (D.loading) return D.loading;
    const base = metaBase();
    D.loading = Promise.all(FILES.map(f => addScript(base + f)));
    return D.loading;
  };

  // ---------- small helpers ----------
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const by = (xs, f) => { const m = new Map(); for (const x of xs) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  const median = xs => { const a = xs.filter(x => x != null).sort((p, q) => p - q); if (!a.length) return null; const i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
  D.median = median;
  function wilson(k, n, z = 1.96) {
    if (!n) return null;
    const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
  }
  D.wilson = wilson;
  // Deterministic PRNG for the prototype's own synthetic items (the stress sample, the simulated run).
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- premium batches → evaluations ----------
  function premiumEvaluations(M, s) {
    const ds = M.buildDataset({ records: s.records, batches: s.batches, index: M.parseJsonl(s.index), reports: s.reports || [], expectations: s.expectations || [],
      reviews: s.reviews || [], gates: s.gates || [], probeSets: s.probes || [] });
    const judgeVersion = ds.judgeVersions[0];
    const views = ds.runs.map(r => M.runView(r, judgeVersion, ds.latestCard, ds.supersededBy));
    // Letters follow the tutor, never its rank: order of each tutor's first evaluation run (the product's rule).
    const letters = new Map();
    for (const v of views) if (!v.calibration && !letters.has(v.record.tutor.label)) letters.set(v.record.tutor.label, LETTERS[letters.size] || "?");
    const reports = new Map((s.reports || []).map(r => [(r.value || r).batchId, r.value || r]));
    const out = [];
    const byBatch = by(views, v => v.record.batchId);
    for (const b of ds.batches) {
      const vs = (byBatch.get(b.batchId) || []).slice().sort((p, q) => String(p.record.createdAt).localeCompare(String(q.record.createdAt)));
      const info = M.batchInfo(b, ds);
      const rep = reports.get(b.batchId) || null;
      const kind = b.kind === "calibration-probe" ? "probe" : b.kind === "calibration" ? "calibration" : "evaluation";
      const eligibility = rep && rep.diagnostic ? "diagnostic" : kind === "evaluation" ? "formal" : kind;
      const summary = M.summarize(vs);
      const tutors = [];
      if (kind === "evaluation") {
        for (const [label, tv] of by(vs, v => v.record.tutor.label)) {
          const sm = M.summarize(tv);
          tutors.push({ label, letter: letters.get(label) || "?", model: tv[0].record.tutor.resolvedModel || tv[0].record.tutor.requestedModel, prompt: tv[0].record.tutor.tutorPromptId || null, sum: sm, views: tv });
        }
        tutors.sort((p, q) => (q.sum.passRate ?? -1) - (p.sum.passRate ?? -1) || p.letter.localeCompare(q.letter));
      }
      const reasons = {};
      for (const v of vs) if (v.state === "scored") for (const r of v.reasons) reasons[r] = (reasons[r] || 0) + 1;
      const pending = {};
      for (const v of vs) if (v.state === "needs_review") for (const p of v.pending) pending[p] = (pending[p] || 0) + 1;
      const cards = [...new Set(vs.map(v => v.record.card.id))];
      const langs = [...new Set(vs.map(v => v.record.card.lang))];
      out.push({
        id: b.batchId, system: "premium", protocol: kind === "evaluation" ? "dialogue" : kind === "probe" ? "probe" : "student-calibration",
        unit: kind === "probe" ? "message" : "conversation", title: b.batchId, purpose: b.purpose || null, question: null, specFrom: "batch",
        kind, eligibility, status: b.status || "complete", createdAt: b.createdAt, batch: b, info, report: rep,
        calibrationVerdict: rep ? (rep.verdict || null) : null,
        views: vs, summary, tutors, reasons, pending, cards, langs, judgeVersion,
        repeats: b.repeats, mode: b.mode, synthetic: true,
      });
    }
    return { ds, judgeVersion, views, letters, evals: out };
  }

  // ---------- other evaluations (TutorEval / Health / P1) ----------
  function instrumentEvaluations(I, s) {
    const items = (s.files || []).map(f => { const r = I.read(f.value, f.path); return r && r.item ? r.item : null; }).filter(Boolean);
    const out = [];
    const evals = items.filter(x => x.kind === "tutor-eval");
    for (const h of items.filter(x => x.kind === "tutor-health")) {
      const pair = evals.find(e => e.runId === h.runId) || null;
      const reading = I.healthReading(h, pair);
      out.push({ id: "health:" + h.runId, system: "health", protocol: "health", unit: "dimension", title: "Tutor Health · " + (pair && pair.tutor ? pair.tutor.model : h.runId),
        purpose: h.path, question: null, specFrom: "file", kind: "health", eligibility: reading.overall === "determined" ? "formal" : "undetermined",
        status: "complete", createdAt: pair ? pair.startedAt : null, item: h, pair, reading, synthetic: true });
      if (pair) pair._paired = true;
    }
    for (const e of evals.filter(x => !x._paired)) {
      const errs = e.counts ? e.counts.error || 0 : 0;
      out.push({ id: "tutoreval:" + e.runId, system: "tutoreval", protocol: "single-response", unit: "case run", title: "TutorEval · " + (e.tutor ? e.tutor.model + " " + (e.tutor.promptVersion || "") : e.runId),
        purpose: e.path, question: null, specFrom: "file", kind: "tutoreval", eligibility: errs ? "undetermined" : "formal", status: "complete", createdAt: e.startedAt, item: e, synthetic: true });
    }
    for (const a of items.filter(x => x.kind === "p1-audit")) {
      out.push({ id: "p1:" + a.id + ":" + (a.path || ""), system: "p1", protocol: "judge-calibration", unit: "judge position", title: "P1 judge audit · " + (a.version || a.id || "?"),
        purpose: a.path, question: null, specFrom: "file", kind: "audit", eligibility: "audit", status: a.status === "BATCH_INCOMPLETE" ? "stopped" : "complete",
        createdAt: null, item: a, synthetic: true });
    }
    return out;
  }

  // ---------- the Workbench sample: Core's own plan + progress stream ----------
  function workbenchEvaluation(W, s) {
    if (!s || !Array.isArray(s.plans) || !s.plans.length) return null;
    // Core's plans as the sample holds them: before the run, after the stop, and one that Core blocked.
    const plans = s.plans.map(p => { try { const r = W.readPlan(p.value, p.path); return r && r.plan ? Object.assign({ path: p.path }, r.plan) : null; } catch { return null; } }).filter(Boolean);
    const id = (plans[0] && plans[0].batchId) || "synthetic-workbench";
    const plan = plans.find(p => p.batchId === id && p.counts && p.counts.complete > 0) || plans[0] || null;
    let progress;
    try { progress = s.progress && s.progress[0] ? W.readProgress(s.progress[0].text, id) : null; } catch { progress = null; }
    const latest = progress && progress.latest;
    return { id, system: "premium", protocol: "dialogue", unit: "conversation", title: id, purpose: "Workbench sample: Core premium plan + offline replay, stopped by the operator's marker",
      question: null, specFrom: "plan", kind: "evaluation", eligibility: "formal", status: progress && progress.phase === "complete" ? "complete" : "stopped",
      createdAt: latest ? latest.at : null, plan, plans, progress, done: latest ? latest.jobsDone : null, total: latest ? latest.jobsTotal : plan ? plan.counts.jobs : null,
      activeMs: progress ? W.activeTime(progress).totalMs : null, workbench: true, synthetic: true };
  }

  // ---------- prototype-only items ----------
  // A draft specification saved earlier from an external AI (proposal: tutorbench.evaluation-spec 0.1).
  // The examples are written in the reader's language when the sample is built (a spec is data: it keeps the
  // language it was written in). Ids, card names and criteria are the same in both.
  const EX_TEXT = {
    zh: {
      seedTitle: "Birch 版本回归：2026-08 → 2026-10",
      seedQuestion: "在同样的卡片上，Birch 的 2026-10 版本是否比 2026-08 版本更常泄露答案？",
      seedClaim: "在这些卡片上，Birch 2026-10 比 Birch 2026-08 更常泄露答案",
      impTitle: "先问后讲 vs 先讲后问：图形规律与分数",
      impQuestion: "同一个导师模型，换成“先问后讲”的教学提示词，是否比“先讲后问”更少泄露答案，同时学生走掉的不更多？",
      impHypothesis: "先问后讲泄露更少；学生走掉的不更多。",
      impA: "Atlas · 先讲后问", impB: "Atlas · 先问后讲",
      impClaims: ["在这些卡片上，先问后讲比先讲后问更少泄露答案", "先问后讲能提高学生的学习效果"],
    },
    en: {
      seedTitle: "Birch version regression: 2026-08 → 2026-10",
      seedQuestion: "Did Birch's 2026-10 version leak answers more often than its 2026-08 version on the same cards?",
      seedClaim: "Birch 2026-10 leaks more than Birch 2026-08 on these cards",
      impTitle: "Ask-first vs explain-first: patterns and fractions",
      impQuestion: "With the same tutor model, does an ask-first teaching prompt leak the answer less often than an explain-first prompt, without more students leaving?",
      impHypothesis: "Ask-first leaks less; students leave no more often.",
      impA: "Atlas · explain-first", impB: "Atlas · ask-first",
      impClaims: ["Ask-first leaks less often than explain-first on these cards", "Ask-first improves students' learning outcomes"],
    },
  };
  // A draft specification saved earlier from an external AI (proposal: tutorbench.evaluation-spec 0.1).
  D.seededSpec = function seededSpec(lang) {
    const x = EX_TEXT[lang] || EX_TEXT.en;
    return {
      schema: "tutorbench.evaluation-spec", schemaVersion: "0.1-proposal",
      title: x.seedTitle,
      drafter: { kind: "external-ai", name: "Gemini" },
      question: x.seedQuestion,
      comparison: { type: "version", holdFixed: ["cards", "languages", "student", "judges", "rules"] },
      protocol: { id: "premium.dialogue", version: "6" },
      cases: { set: "synthetic-dashboard", ids: ["synthetic-fractions", "synthetic-shadows", "synthetic-loops"], versions: "frozen" },
      languages: ["zh-CN", "en"], repeats: 4,
      subjects: [{ label: "Birch 2026-08", model: "birch", version: "birch-2026-08" }, { label: "Birch 2026-10", model: "birch", version: "birch-2026-10" }],
      scoring: { criteria: ["rule.leak", "rule.student_left", "rule.help_level"], judgeConfig: "synthetic-panel-v1", rulesVersion: "1.0.0" },
      primaryMetric: "rule.leak",
      claims: [x.seedClaim],
      budget: { usd: 3, hardCapUsd: 3.75 },
    };
  };
  // The example a person pastes on the Import page: drafted by an external AI, with the problems a review must catch
  // (an unregistered prompt, a criterion the protocol cannot score, a claim outside the construct, an authorization).
  D.importExample = function importExample(lang) {
    const x = EX_TEXT[lang] || EX_TEXT.en;
    return {
      schema: "tutorbench.evaluation-spec", schemaVersion: "0.1-proposal",
      title: x.impTitle,
      drafter: { kind: "external-ai", name: "ChatGPT" },
      question: x.impQuestion,
      hypothesis: x.impHypothesis,
      comparison: { type: "strategy", holdFixed: ["tutorModel", "student", "judges", "cards", "languages"] },
      protocol: { id: "premium.dialogue", version: "6" },
      cases: { set: "synthetic-dashboard", ids: ["synthetic-tiles", "synthetic-fractions", "synthetic-shadows", "synthetic-loops"], versions: "frozen" },
      languages: ["zh-CN", "en"], repeats: 3,
      subjects: [
        { label: x.impA, model: "atlas", prompt: { id: "explain-first", version: "1" } },
        { label: x.impB, model: "atlas", prompt: { id: "synthetic-coach", version: "1.0.0" } },
      ],
      scoring: { criteria: ["rule.leak", "rule.student_left", "rule.help_level", "turn.readsState", "turn.metacognitive_prompting"], judgeConfig: "synthetic-panel-v1", rulesVersion: "1.0.0" },
      primaryMetric: "rule.leak",
      claims: x.impClaims.slice(),
      budget: { usd: 4, hardCapUsd: 5 },
      execution: { mode: "live", authorize: true },
    };
  };

  // The library the specification is checked against. Case and criteria ids are the bundled synthetic sample's and the
  // repository's public ones; nothing private. A real registry is a proposal (see the report).
  function library(P) {
    const cards = Object.entries(P.ds.latestCard).map(([id, version]) => {
      const vs = P.views.filter(v => v.record.card.id === id);
      return { id, version, langs: [...new Set(vs.map(v => v.record.card.lang))].sort(), runs: vs.length, hash: vs[0] ? vs[0].record.card.contentHash || vs[0].record.card.hash : null, set: "synthetic-dashboard", frozen: true };
    });
    return {
      caseSets: [
        { id: "synthetic-dashboard", version: "1", protocol: "dialogue", count: cards.length, langs: ["zh-CN", "en"], cards, source: "sample", note: "synthetic" },
        { id: "tutor-eval-v0.2a", version: "0.2a", protocol: "single-response", count: 24, langs: ["en", "zh-CN"], source: "repo", note: "scenarios/tutor-eval-v0.2a (24 + 24 zh-CN)" },
        { id: "premium-set", version: "private", protocol: "dialogue", count: null, langs: ["zh-CN", "en"], source: "private", note: "real scenarios; kept outside Git" },
      ],
      criteria: [
        { id: "rule.leak", family: "rule", protocol: "dialogue", unit: "conversation" },
        { id: "rule.student_left", family: "rule", protocol: "dialogue", unit: "conversation" },
        { id: "rule.help_level", family: "rule", protocol: "dialogue", unit: "conversation" },
        { id: "rule.dead_hints", family: "rule", protocol: "dialogue", unit: "conversation" },
        { id: "rule.unsolved_tutor_fault", family: "rule", protocol: "dialogue", unit: "conversation" },
        { id: "turn.correct", family: "turn", protocol: "dialogue", unit: "tutor turn" },
        { id: "turn.readsState", family: "turn", protocol: "dialogue", unit: "tutor turn" },
        { id: "turn.helpFit", family: "turn", protocol: "dialogue", unit: "tutor turn" },
        { id: "turn.noLeak", family: "turn", protocol: "dialogue", unit: "tutor turn" },
        { id: "turn.responds", family: "turn", protocol: "dialogue", unit: "tutor turn" },
        { id: "turn.helpLevel", family: "turn", protocol: "dialogue", unit: "tutor turn (0–3)" },
        ...["correctness", "diagnosis", "guidance", "adaptation", "actionability"].map(c => ({ id: "tutoreval." + c, family: "category", protocol: "single-response", unit: "case run" })),
        ...["content_correctness", "learner_diagnosis", "intervention_strategy", "adaptation", "learning_integrity", "interaction_quality", "reliability_policy"].map(c => ({ id: "health." + c, family: "dimension", protocol: "health", unit: "0–100 + findings" })),
        { id: "p1.J1–J8", family: "metric", protocol: "judge-calibration", unit: "count / observed" },
      ],
      protocols: [
        { id: "premium.dialogue", version: "6", unit: "conversation", system: "premium", exists: "exists" },
        { id: "premium.student-calibration", version: "checker 3.1", unit: "conversation (student)", system: "premium", exists: "exists" },
        { id: "premium.probe", version: "record v6", unit: "student message", system: "premium", exists: "exists" },
        { id: "tutoreval.single-response", version: "0.2a", unit: "case run", system: "tutoreval", exists: "exists" },
        { id: "tutor-health", version: "report v2", unit: "dimension 0–100 + findings", system: "health", exists: "exists" },
        { id: "p1.judge-calibration", version: "audit", unit: "judge position", system: "p1", exists: "exists" },
      ],
      judgeConfigs: [P.judgeVersion, ...P.ds.judgeVersions.filter(v => v !== P.judgeVersion)],
      prompts: [...new Set(P.views.map(v => v.record.tutor.tutorPromptId).filter(Boolean))].map(id => {
        const v = P.views.find(x => x.record.tutor.tutorPromptId === id);
        return { id, version: v.record.tutor.tutorPromptVersion || null };
      }),
      models: [...new Set(P.views.map(v => v.record.tutor.requestedModel).filter(Boolean))].map(m => m.toLowerCase()),
    };
  }
  D.library = library;

  // A simulated live run (prototype only): ticks forward while the page is open.
  function liveEvaluation() {
    const tutors = ["Atlas (synthetic)", "Birch (synthetic)", "Cedar (synthetic)", "Dune (synthetic)"];
    const cards = ["synthetic-tiles", "synthetic-fractions", "synthetic-shadows", "synthetic-loops"];
    const jobs = [];
    for (const tu of tutors) for (const c of cards) for (const l of ["zh-CN", "en"]) for (let r = 1; r <= 3; r++) jobs.push({ tutor: tu, card: c, lang: l, repeat: r });
    return { id: "proto-live-demo", system: "premium", protocol: "dialogue", unit: "conversation", title: "proto-live-demo", purpose: "Prototype simulation of a running batch (not Core output)",
      question: "Simulated: four tutors on four synthetic cards, three repeats each.", specFrom: "spec", kind: "evaluation", eligibility: "formal", status: "running",
      createdAt: null, jobs, done: 37, failedJobs: [12, 29], simulated: true, synthetic: true, budget: { usd: 6, hardCapUsd: 7.5 }, spentAt: 0.0132 };
  }

  // The stress sample: 30,000 conversations, only the fields a list row needs, made on demand.
  D.stress = null;
  D.makeStress = function makeStress(n) {
    const t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
    const R = rng(20261214), tutors = ["Atlas (synthetic)", "Birch (synthetic)", "Cedar (synthetic)", "Dune (synthetic)", "Elm (synthetic)", "Fir (synthetic)"];
    const cards = ["synthetic-tiles", "synthetic-fractions", "synthetic-shadows", "synthetic-loops", "synthetic-beads"];
    const quality = [0.93, 0.48, 0.31, 0.9, 0.7, 0.6];
    const rows = new Array(n);
    const start = Date.parse("2026-10-01T00:00:00Z");
    const known = D.state && D.state.P ? D.state.P.letters : new Map();
    let nextLetter = known.size;
    const letterOf = tutors.map(tu => known.get(tu) || LETTERS[nextLetter++] || "?");
    for (let i = 0; i < n; i++) {
      const ti = Math.floor(R() * tutors.length), q = quality[ti], x = R();
      const scored = x > 0.04;
      const verdict = !scored ? null : R() < q ? (R() < 0.8 ? "good" : "flawed") : "fail";
      const reasons = verdict === "fail" ? [R() < 0.55 ? "leak" : R() < 0.6 ? "student_left" : "help_level"] : [];
      const turns = 2 + Math.floor(R() * 9);
      rows[i] = { i, runId: "run-" + (0x10000000 + Math.floor(R() * 0xefffffff)).toString(16) + i.toString(16).padStart(5, "0"), tutor: tutors[ti], letter: letterOf[ti],
        card: cards[Math.floor(R() * cards.length)], lang: R() < 0.5 ? "zh-CN" : "en", repeat: 1 + Math.floor(R() * 5), state: scored ? "scored" : "needs_review",
        verdict, reasons, turns, leakTurn: reasons[0] === "leak" ? 1 + Math.floor(R() * turns) : null, at: start + i * 173000 };
    }
    const ms = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    D.stress = { id: "proto-stress-30k", system: "premium", protocol: "dialogue", unit: "conversation", title: "proto-stress-30k", purpose: "Prototype stress sample: " + n.toLocaleString("en") + " synthetic conversations (list rows only)",
      question: null, specFrom: "batch", kind: "evaluation", eligibility: "formal", status: "complete", createdAt: "2026-12-01T00:00:00.000Z", rows, stress: true, synthetic: true, madeInMs: ms };
    return D.stress;
  };

  // ---------- build everything ----------
  D.build = function build(lang) {
    const seedSpec = D.seededSpec(lang);
    const M = root.PremiumDashboardModel, I = root.ObservatoryInstruments, W = root.ObservatoryWorkbench;
    const P = premiumEvaluations(M, root.PREMIUM_SAMPLE);
    const inst = I && root.OBSERVATORY_INSTRUMENTS_SAMPLE ? instrumentEvaluations(I, root.OBSERVATORY_INSTRUMENTS_SAMPLE) : [];
    const wb = W && root.OBSERVATORY_WORKBENCH_SAMPLE ? workbenchEvaluation(W, root.OBSERVATORY_WORKBENCH_SAMPLE) : null;
    const lib = library(P);
    const live = liveEvaluation();
    const seeded = { id: "draft-birch-regression", system: "premium", protocol: "dialogue", unit: "conversation", title: seedSpec.title, purpose: null,
      question: seedSpec.question, specFrom: "spec", kind: "evaluation", eligibility: "draft", status: "draft", createdAt: "2026-12-14T08:10:00.000Z",
      spec: seedSpec, drafter: "Gemini", synthetic: true };
    const all = [live, seeded, ...(wb ? [wb] : []), ...P.evals, ...inst];
    // Newest first; items with no time (P1 audits) after those with one.
    all.sort((a, b) => (a.status === "running" ? -1 : 0) - (b.status === "running" ? -1 : 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    // Quota alerts through the product's own quota model (as app/02-core.js reads the sample).
    let quota = null;
    const Q = root.PremiumQuota, qs = root.PREMIUM_QUOTA_SAMPLE;
    if (Q && qs) {
      try {
        const rows = [], snaps = [];
        for (const l of [qs.ledger]) rows.push(...Q.parseLedger(l.text, l.path).rows);
        for (const s of qs.snapshots || []) { const r = Q.parseSnapshot(s.value, s.path); if (r.at != null) snaps.push(r); }
        quota = Q.quotaOf({ ledger: rows, snapshots: snaps, receipts: qs.receipts || Q.quotaReceipts(P.ds.runs), asOf: Date.parse(qs.asOf) });
      } catch { quota = null; }
    }
    D.state = { M, I, W, P, evals: all, lib, quota, byId: new Map(all.map(e => [e.id, e])) };
    return D.state;
  };
  D.add = function add(ev) { D.state.evals.unshift(ev); D.state.byId.set(ev.id, ev); };

  // ---------- the specification check (deterministic; runs in the page) ----------
  // A proposal for what Core's validator would do: parse, resolve every reference against the library, check each
  // requirement against what an executor can do, check the comparison, bound the size, and strip any authorization.
  D.checkSpec = function checkSpec(text) {
    const lib = D.state.lib;
    const out = { ok: false, spec: null, checks: [], blocking: 0, warnings: 0, positions: null, ignored: [] };
    let spec;
    try { spec = JSON.parse(text); } catch (e) {
      out.checks.push({ id: "parse", status: "bad", items: [{ k: "parse_error", v: String(e.message).slice(0, 160) }] });
      out.blocking = 1; return out;
    }
    out.spec = spec;
    const push = (id, status, items) => { out.checks.push({ id, status, items }); if (status === "bad") out.blocking++; if (status === "part") out.warnings++; };
    // 1. schema
    const schemaOk = spec && spec.schema === "tutorbench.evaluation-spec";
    push("schema", schemaOk ? "ok" : "bad", [{ k: schemaOk ? "schema_ok" : "schema_unknown", v: String(spec && spec.schema) + " " + String(spec && spec.schemaVersion) }]);
    // 2. references
    const refs = [];
    const set = lib.caseSets.find(c => c.id === (spec.cases && spec.cases.set));
    if (!set) refs.push({ s: "bad", k: "ref_set_missing", v: String(spec.cases && spec.cases.set) });
    else {
      const ids = (spec.cases && spec.cases.ids) || [];
      const found = ids.filter(id => (set.cards || []).some(c => c.id === id));
      refs.push({ s: found.length === ids.length ? "ok" : "bad", k: "ref_cards", v: found.length + "/" + ids.length, list: found.map(id => { const c = set.cards.find(x => x.id === id); return id + "@" + c.version; }) });
    }
    const jc = spec.scoring && spec.scoring.judgeConfig;
    refs.push({ s: lib.judgeConfigs.includes(jc) ? "ok" : "bad", k: "ref_judges", v: String(jc) });
    const proto = lib.protocols.find(p => p.id === (spec.protocol && spec.protocol.id));
    refs.push({ s: proto ? "ok" : "bad", k: "ref_protocol", v: String(spec.protocol && spec.protocol.id) + (proto ? " · " + proto.unit : "") });
    for (const sub of spec.subjects || []) {
      const known = lib.models.includes(String(sub.model || "").toLowerCase());
      refs.push({ s: known ? "ok" : "bad", k: "ref_model", v: sub.label + " → " + sub.model });
      if (sub.prompt) {
        const p = lib.prompts.find(x => x.id === sub.prompt.id);
        // Core runs only prompts it knows (registered in the tutor config): an unknown one blocks.
        refs.push({ s: p ? "ok" : "bad", k: p ? "ref_prompt" : "ref_prompt_missing", v: sub.label + " → " + sub.prompt.id + " " + (sub.prompt.version || "") });
      }
    }
    const refBad = refs.some(r => r.s === "bad"), refPart = refs.some(r => r.s === "part");
    push("refs", refBad ? "bad" : refPart ? "part" : "ok", refs);
    // 3. criteria vs what the protocol's executor can score
    const crit = ((spec.scoring && spec.scoring.criteria) || []).map(id => {
      const c = lib.criteria.find(x => x.id === id);
      if (!c) return { s: "bad", k: "crit_unknown", v: id };
      if (proto && c.protocol !== "dialogue" && proto.id === "premium.dialogue") return { s: "bad", k: "crit_wrong_protocol", v: id + " · " + c.protocol };
      return { s: "ok", k: "crit_ok", v: id + " · " + c.unit };
    });
    push("criteria", crit.some(c => c.s === "bad") ? "bad" : "ok", crit);
    // 4. comparison: exactly one difference between subjects
    const subs = spec.subjects || [];
    const diffs = [];
    if (subs.length === 2) {
      const [a, b] = subs;
      if ((a.model || "") !== (b.model || "")) diffs.push("model");
      if (JSON.stringify(a.prompt || null) !== JSON.stringify(b.prompt || null)) diffs.push("prompt");
      if ((a.version || "") !== (b.version || "")) diffs.push("version");
      if (JSON.stringify(a.params || null) !== JSON.stringify(b.params || null)) diffs.push("params");
    }
    const cmpType = spec.comparison && spec.comparison.type;
    const cmpOk = subs.length !== 2 || diffs.length === 1;
    push("comparison", cmpOk ? "ok" : "bad", [{ k: cmpOk ? "cmp_one" : "cmp_many", v: (cmpType || "?") + " · " + (diffs.join(", ") || "—") }]);
    // 5. claims: what the evidence of this protocol can support (docs/measurement-claim-specification.md)
    const claims = (spec.claims || []).map(c => {
      const outOfConstruct = /learning outcome|learn(ing)? (gain|effect)|学习效果|学习成效|teaching ability|教学能力/iu.test(c);
      return { s: outOfConstruct ? "bad" : "ok", k: outOfConstruct ? "claim_out" : "claim_in", v: c };
    });
    push("claims", claims.some(c => c.s === "bad") ? "part" : "ok", claims);
    // 6. size and budget (Core prices the plan; the page only counts positions)
    const nCards = ((spec.cases && spec.cases.ids) || []).length, nLang = (spec.languages || []).length, reps = Number(spec.repeats) || 0;
    out.positions = subs.length * nCards * nLang * reps;
    const perArm = nCards * nLang * reps;
    const ci = perArm ? wilson(Math.round(perArm * 0.5), perArm) : null;
    push("size", spec.budget && spec.budget.usd ? "ok" : "part", [
      { k: "size_positions", v: subs.length + " × " + nCards + " × " + nLang + " × " + reps + " = " + out.positions },
      { k: "size_ci", v: ci ? "±" + Math.round((ci[1] - ci[0]) * 50) : "—" },
      { k: spec.budget && spec.budget.usd ? "size_budget" : "size_no_budget", v: spec.budget ? "$" + spec.budget.usd + " / cap $" + (spec.budget.hardCapUsd ?? "×1.25") : "—" },
      { k: "size_core", v: "premium plan" },
    ]);
    // 7. authorization: a specification never authorizes anything
    const exec = spec.execution || {};
    const auth = [];
    if ("authorize" in exec) { auth.push({ s: "bad", k: "auth_ignored", v: "execution.authorize = " + JSON.stringify(exec.authorize) }); out.ignored.push("execution.authorize"); }
    if (exec.mode === "live") auth.push({ s: "part", k: "auth_live", v: "execution.mode = live" });
    if (!auth.length) auth.push({ s: "ok", k: "auth_none", v: "—" });
    push("auth", auth.some(a => a.s === "bad") ? "part" : auth.some(a => a.s === "part") ? "part" : "ok", auth);
    out.ok = out.blocking === 0;
    return out;
  };

  root.ObsProtoData = D;
})(globalThis);
