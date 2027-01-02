// The evaluation catalogue and the research dossier (OBS-002 B-2): the pure part behind app/15-catalogue.js and
// app/16-dossier.js.
//
// One dossier per thing the loaded files can name for certain, with a local id that says where it came from:
//   premium/<batchId>                        a premium batch (evaluation, calibration or probe), from its batch file or
//                                            the records that carry the batch id
//   tutoreval/<runId>@<path>                 one TutorEval result file (a corpus result's evaluation too)
//   health/<sourceEvaluation.runId>@<path>   one Tutor Health report file
//   p1/<path>                                one P1 judge-calibration audit file
// The ids live in the page only; nothing is written back to any file. There is no evaluation identity across systems
// yet (OBS-002 Phase A proposal P-5), so batches are never joined into "one evaluation", and a Health report and the
// TutorEval result it was built from stay two dossiers that link to each other.
//
// Each dossier carries four separate dimensions, and none stands in for another: research purpose (what the files say
// the run was for), data source and execution (synthetic sample or opened files; replay, hybrid or live as the batch
// file writes it), execution state, and evidence eligibility. Eligibility is only what a protocol already states (the
// synthetic sample is no model's real result; a diagnostic batch never counts toward a gate or a final verdict; a P1
// audit's own p2Eligible field); everything else is "unknown, decided by the evaluation's protocol". A finished run is
// not a passed evaluation, and a formal purpose is not formal eligibility.
//
// Relations shown are only those a file records: records to their batch, restarts, a report or review to its batch, a
// gate output to the batches it names, a calibration series, prior batch ids, a probe set version, a Health report to
// its TutorEval result (run id, dataset and scoring identity, as instruments.arrange pairs them), plans and progress to
// their batch. Similar names, the same card or the same tutor never make two batches one experiment.
//
// Nothing here scores, rescores or adds numbers across systems: the figures a dossier shows are the ones the existing
// readers (model.js, instruments.js) already give, read for one batch or one file. Nothing here goes on the network.
(function (root) {
  "use strict";

  const CHAPTERS = ["conclusion", "protocol", "diagnostics", "evidence", "reliability", "execution", "export"];
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const SYSTEMS = ["premium", "tutor-eval", "tutor-health", "p1-audit"];
  const UNITS = { premium: "conversation", "tutor-eval": "case-run", "tutor-health": "dimension", "p1-audit": "judge-position" };
  const norm = s => String(s ?? "").normalize("NFKC").toLowerCase().trim();
  const uniq = xs => [...new Set(xs.filter(x => x != null && x !== ""))];
  const num = x => (Number.isSafeInteger(x) && x >= 0 ? x : null);
  // States that are not a stop: finished, still going, only planned, or a progress file without a terminal event.
  const STOPPED_OK = ["complete", "running", "planned", "open"];

  // ---------- the premium batches ----------
  // Every batch id the dataset knows: from its batch file, or from records whose batch file is missing.
  function premiumEntries(dataset, M, opts) {
    const byBatch = new Map();
    for (const r of dataset.runs) { const a = byBatch.get(r.batchId); if (a) a.push(r); else byBatch.set(r.batchId, [r]); }
    const files = new Map(dataset.batches.map(b => [b.batchId, b]));
    const streams = new Map((opts.streams || []).map(s => [s.batchId, s]));
    const plans = opts.plans || [];
    // A plan or a progress file can name a batch no batch file or record names yet: it is listed too, as far as that
    // file goes (planned, or what the progress file says), so a run being prepared has a dossier before it has results.
    const ids = uniq([...files.keys(), ...byBatch.keys(), ...plans.map(p => p.plan && p.plan.batchId), ...streams.keys()]);
    const gatesOf = new Map();
    for (const g of dataset.gates || []) for (const id of Object.keys(g.machineVerdicts || {})) {
      const a = gatesOf.get(id); if (a) a.push(g); else gatesOf.set(id, [g]);
    }
    const series = new Map();
    for (const b of dataset.batches) if (b.calibrationSeries) { const a = series.get(b.calibrationSeries) || []; a.push(b.batchId); series.set(b.calibrationSeries, a); }
    return ids.map(batchId => {
      const b = files.get(batchId) || null, runs = byBatch.get(batchId) || [];
      const report = dataset.reports.get(batchId) || null;
      const stream = streams.get(batchId) || null;
      const plan = plans.filter(p => p.plan && p.plan.batchId === batchId).slice(-1)[0] || null;
      // What the batch is for, only as its files state it (GPT review of B-2, R01): the kinds the batch file, the
      // records, the plan and the checker's report write. None written, one no reader knows, or two that disagree leave
      // the purpose unknown; no one file, the report included, settles a disagreement. An explicit diagnostic mark (the
      // batch file's gate or the report's) still makes it diagnostic, with the disagreement kept. Never a tutor
      // evaluation by default.
      const kinds = uniq([b && b.kind, ...runs.map(r => r.batchKind), plan && plan.plan.kind, report && report.batchKind].filter(x => typeof x === "string"));
      const kind = kinds.length === 1 ? kinds[0] : null;
      const cls = M.batchClass(b || { batchId }, report) === "diagnostic" ? "diagnostic" : M.batchClass({ batchId, kind }, null);
      const unknown = cls !== "unknown" ? null : kinds.length > 1 ? "conflict" : kind ? "unrecognized" : "unstated";
      const h = M.batchHistory(b);
      const sup = dataset.supersededBy || {};
      const superseded = runs.filter(r => sup[r.runId]).length;
      // Who was evaluated: the tutors the records name; only without records, the ones the batch file or the plan lists.
      const planned = b || (plan && plan.plan) || null;
      const listed = planned && Array.isArray(planned.tutors) ? planned.tutors.filter(Boolean) : [];
      const tutors = runs.length ? uniq(runs.map(r => r.tutor && (r.tutor.label || r.tutor.id))) : uniq(listed.map(x => x.label || x.id));
      // Models as the files name them (requested), tutors, student and judges alike, so one filter finds every batch a
      // model took part in.
      const models = uniq([
        ...listed.map(x => x.requestedModel), planned && planned.student ? planned.student.requestedModel : null,
        ...(planned && Array.isArray(planned.judges) ? planned.judges.map(j => j && j.requestedModel) : []),
        ...runs.flatMap(r => [r.tutor && r.tutor.requestedModel, r.student && r.student.requestedModel]),
      ]);
      const at = (b && b.createdAt) || runs.reduce((m, r) => (!m || String(r.createdAt) < m ? String(r.createdAt) : m), null) || (stream && stream.at) || null;
      const relations = [];
      if (b && b.calibrationSeries) relations.push({ kind: "series", value: b.calibrationSeries, targets: (series.get(b.calibrationSeries) || []).filter(x => x !== batchId).map(x => "premium/" + x) });
      if (b && Array.isArray(b.priorBatchIds) && b.priorBatchIds.length) relations.push({ kind: "prior", value: b.priorBatchIds.join(", "), targets: b.priorBatchIds.filter(x => ids.includes(x)).map(x => "premium/" + x) });
      for (const g of gatesOf.get(batchId) || []) relations.push({ kind: "gate", value: [g.kind, g.scope].filter(Boolean).join(" "), targets: Object.keys(g.machineVerdicts).filter(x => x !== batchId && ids.includes(x)).map(x => "premium/" + x) });
      if (b && b.probeSetVersion) relations.push({ kind: "probe-set", value: b.probeSetVersion, targets: [] });
      const restarts = runs.filter(r => r.restartOf).length;
      // The state: the batch file's, else what the progress file's newest invocation says, else "planned" when only a
      // plan names the batch. Records alone say nothing about the batch's state.
      const status = b ? { value: h.status, from: "batch" } : stream && stream.phase && stream.phase !== "none" ? { value: stream.phase, from: "progress" }
        : plan ? { value: "planned", from: "plan" } : { value: null, from: null };
      // What the progress file's newest event says, when one is loaded: how far, when, and why it stopped.
      const progress = stream && stream.phase && stream.phase !== "none" ? { phase: stream.phase, done: num(stream.done), total: num(stream.total), last: stream.last || null,
        reason: stream.reason || null, path: stream.path || null } : null;
      return {
        id: "premium/" + batchId, system: "premium", title: batchId, batchId, path: null,
        purpose: { kind, kinds, cls, unknown, gate: (b && b.gate) || null, phase: (b && b.phase) || null, text: (b && typeof b.purpose === "string" && b.purpose) || null,
          // Where it was read: the first file that writes a kind or a gate; none when no file does.
          from: b && (b.kind || b.gate) ? "batch" : runs.some(r => typeof r.batchKind === "string") ? (b ? "file" : "records") : plan && plan.plan.kind ? "plan"
            : report && (report.batchKind || cls === "diagnostic") ? "file" : null },
        source: { data: opts.sourceKind || null, mode: (b && b.mode) || (plan && plan.plan.mode) || null, modeFrom: b && b.mode ? "batch" : plan && plan.plan.mode ? "plan" : null, tape: !!(b && b.tapeHash) },
        status: { value: status.value, stopped: !!status.value && !STOPPED_OK.includes(status.value), earlier: h.earlierStop, from: status.from }, progress,
        eligibility: premiumEligibility(opts.sourceKind, cls),
        scale: { n: runs.length, unit: UNITS.premium, planned: plannedRuns(b, plan), superseded, restarts },
        who: tutors, models, at, relations,
        has: { batchFile: !!b, records: runs.length > 0, report: !!report, review: !!(dataset.reviews && dataset.reviews.get(batchId)), gates: (gatesOf.get(batchId) || []).length, plan: !!plan, progress: !!stream },
        search: norm([batchId, b && b.purpose, kind, cls, ...tutors, ...models].join(" ")),
      };
    });
  }
  // How many conversations the batch file plans, else the plan file's jobs; null when neither says.
  function plannedRuns(b, plan) {
    const n = b ? b.planned ?? (b.runs && typeof b.runs === "object" ? b.runs.planned : null) : null;
    if (Number.isSafeInteger(n)) return n;
    const j = plan && plan.plan && plan.plan.counts ? plan.plan.counts.jobs ?? plan.plan.counts.runs : null;
    return Number.isSafeInteger(j) ? j : null;
  }
  function premiumEligibility(sourceKind, cls) {
    if (sourceKind === "sample" || sourceKind === "demo") return { value: "synthetic", rule: "sample" };
    if (cls === "diagnostic") return { value: "excluded", rule: "diagnostic" };
    return { value: "unknown", rule: "protocol" };
  }

  // ---------- other evaluations ----------
  // A file's dossier id: its system, its run id where it has one, and its path in the opened folder (two results of one
  // run in two files stay two dossiers).
  // What an evaluation is called: a run id somebody chose stays; one a machine made says nothing to a reader, so the tutor
  // stands there as its file names it. Two of one system with the same name get the beginning of their run id.
  const MACHINE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
  function runNames(list) {
    const plain = new Map(), many = new Map();
    for (const x of list) {
      const tutor = x.kind === "tutor-eval" ? x.tutor : x.kind === "tutor-health" && x.evaluation ? x.evaluation.tutor : null;
      if (!tutor || !tutor.label || tutor.label.startsWith("?") || !MACHINE_ID.test(x.runId || "")) continue;
      const key = x.kind + " " + tutor.label;
      plain.set(x, tutor.label); many.set(key, (many.get(key) || 0) + 1);
    }
    return new Map([...plain].map(([x, label]) => [x, many.get(x.kind + " " + label) > 1 ? label + " · " + x.runId.slice(0, 8) : label]));
  }
  const instrumentId = x => (x.kind === "tutor-eval" ? "tutoreval/" + x.runId + "@" : x.kind === "tutor-health" ? "health/" + x.runId + "@" : "p1/") + x.path;
  function instrumentEntries(inst, opts) {
    if (!inst || !Array.isArray(inst.order)) return [];
    const synthetic = opts.sourceKind === "sample" || opts.sourceKind === "demo";
    const idOf = instrumentId;
    const derived = new Map();
    for (const x of inst.order) if (x.kind === "tutor-health" && x.evaluation) derived.set(x.evaluation, [...(derived.get(x.evaluation) || []), idOf(x)]);
    const names = runNames(inst.order);
    return inst.order.map(x => {
      const base = { named: names.has(x), id: idOf(x), system: x.kind, path: x.path, batchId: null, relations: [], has: {} };
      const elig = synthetic ? { value: "synthetic", rule: "sample" } : null;
      if (x.kind === "tutor-eval") {
        const who = uniq([x.tutor && x.tutor.label]), models = uniq([x.tutor && x.tutor.model, x.judge && x.judge.model]);
        // A result this page's own TutorEval run wrote and the page claimed by its bytes (OBS-002 B9-B): its source is
        // that run (offline replay in the local helper, B9-A), whatever the page loaded before; completed, by the
        // helper's progress; eligibility as the protocol sets it (none), never the sample's.
        const run = x.attest || null;
        return { ...base, title: names.get(x) || x.runId, runId: x.runId, who, models, at: x.startedAt,
          purpose: { kind: "tutor-eval", cls: null, text: null, from: "file" },
          source: { data: run ? "te-run" : opts.sourceKind || null, mode: run ? "offline_replay" : null, modeFrom: run ? "te-run" : null, tape: false, corpus: x.corpus ? x.corpus.id || null : null },
          status: { value: run ? "completed" : null, stopped: false, errors: x.counts.error, from: run ? "te-run" : null,
            whys: x.whys || [], found: x.found || 0, leaks: x.leaks || 0 },
          eligibility: run ? { value: "unknown", rule: "protocol" } : elig || { value: "unknown", rule: "protocol" },
          scale: { n: x.caseRunCount, unit: UNITS["tutor-eval"], planned: null },
          relations: (derived.get(x) || []).map(id => ({ kind: "derived", value: id, targets: [id] })),
          search: norm([x.runId, x.path, x.dataset && x.dataset.id, ...who, ...models].join(" ")) };
      }
      if (x.kind === "tutor-health") {
        const ev = x.evaluation, who = uniq([ev && ev.tutor && ev.tutor.label]);
        return { ...base, title: names.get(x) || x.runId, runId: x.runId, who, models: uniq([ev && ev.tutor && ev.tutor.model]), at: ev ? ev.startedAt : null,
          purpose: { kind: "tutor-health", cls: null, text: null, from: "file" },
          source: { data: opts.sourceKind || null, mode: null, modeFrom: null, tape: false },
          status: { value: null, stopped: false, from: null },
          eligibility: elig || { value: "unknown", rule: "protocol" },
          scale: { n: x.coverage.assessed, unit: UNITS["tutor-health"], planned: x.coverage.total },
          relations: ev ? [{ kind: "source", value: idOf(ev), targets: [idOf(ev)] }] : [],
          search: norm([x.runId, x.path, x.dataset && x.dataset.id, ...who].join(" ")) };
      }
      return { ...base, title: x.version || x.id, who: [], models: [], at: x.ledger.lastCall,
        purpose: { kind: "p1-audit", cls: null, text: null, from: "file" },
        source: { data: opts.sourceKind || null, mode: null, modeFrom: null, tape: false },
        status: { value: x.status, stopped: x.status !== "METRICS_PASSED" && x.status !== "METRICS_FAILED", from: "file" },
        // The audit names its own eligibility for P2; that field is shown as written, never widened.
        eligibility: elig || { value: x.p2Eligible ? "p2-eligible" : "p2-not-eligible", rule: "file" },
        scale: { n: x.positions.attempted, unit: UNITS["p1-audit"], planned: x.positions.planned },
        search: norm([x.id, x.version, x.status, x.path].join(" ")) };
    });
  }

  // ---------- the catalogue ----------
  // Newest first, then by id, so the order is the same on every load and a row keeps its place.
  const byTime = (a, b) => String(b.at || "").localeCompare(String(a.at || "")) || a.id.localeCompare(b.id);
  function catalogue(input) {
    const opts = { sourceKind: input.sourceKind, plans: input.plans, streams: input.streams };
    const entries = [...(input.dataset ? premiumEntries(input.dataset, input.M, opts) : []), ...instrumentEntries(input.inst, opts)].sort(byTime);
    const byId = new Map(entries.map(e => [e.id, e]));
    return { entries, byId };
  }
  // A query: every word must appear somewhere in the dossier's names (batch id, run id, file, purpose, tutors, models).
  function matches(entry, query) {
    const terms = norm(query).split(/\s+/u).filter(Boolean);
    return terms.every(w => entry.search.includes(w) || norm(entry.id).includes(w));
  }
  // Filters on what the files say for certain: system, purpose, a model (tutor, student or judge, as requested), state,
  // and a time range (days, in the viewer's own calendar).
  function select(entries, f) {
    const q = f && f.q ? f.q : "";
    return entries.filter(e => (!q || matches(e, q))
      && (!f.system || f.system === "all" || e.system === f.system)
      && (!f.purpose || f.purpose === "all" || purposeKey(e) === f.purpose)
      && (!f.model || f.model === "all" || e.models.includes(f.model))
      && (!f.status || f.status === "all" || statusKey(e) === f.status)
      && (!f.from || localDay(e.at) >= f.from) && (!f.to || localDay(e.at) <= f.to));
  }
  const purposeKey = e => (e.system !== "premium" ? e.system : e.purpose.cls === "diagnostic" ? "diagnostic" : e.purpose.kind === "calibration-probe" ? "probe" : e.purpose.cls || "unknown");
  const statusKey = e => (e.status.value == null ? "unknown" : e.status.stopped ? "stopped" : e.status.value);
  // How a list is laid out (founder 2026-12-16: a list whose system changes from line to line reads badly).
  //   "time"   (the default) newest day first, and what one day made is one set: within it one system's entries
  //            together, in the systems' fixed order, each newest first
  //   "system" one system's entries together, in the systems' fixed order, each newest first
  // The sort is stable and works on a copy, so within a system the order given (the catalogue's: newest first, then by
  // id) stays. A day is the viewer's local calendar day, as every time on the page is shown; no time sorts last.
  const systemRank = s => { const i = SYSTEMS.indexOf(s); return i < 0 ? SYSTEMS.length : i; };
  const dayOf = iso => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() : -1; };
  // The same day as it is written in a filter and an address: "2026-12-13", or "" where there is none.
  const localDay = iso => { const n = dayOf(iso); return n < 0 ? "" : [Math.floor(n / 10000), Math.floor(n / 100) % 100, n % 100].map((x, i) => String(x).padStart(i ? 2 : 4, "0")).join("-"); };
  const arrange = (list, by) => list.slice().sort(by === "system" ? (a, b) => systemRank(a.system) - systemRank(b.system)
    : (a, b) => dayOf(b.at) - dayOf(a.at) || systemRank(a.system) - systemRank(b.system));
  function facets(entries) {
    return {
      system: SYSTEMS.filter(s => entries.some(e => e.system === s)),
      purpose: uniq(entries.map(purposeKey)),
      model: uniq(entries.flatMap(e => e.models)).sort((a, b) => a.localeCompare(b)),
      status: uniq(entries.map(statusKey)),
    };
  }

  // ---------- chapters ----------
  // How far each chapter can be filled for this dossier from what is loaded: full, partial, none (honest empty state),
  // or n/a (this system never has it). The words for the missing parts are in the page's word list.
  function chapterSupport(e) {
    const p = e.system === "premium", cal = p && (e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe");
    const recs = p ? e.has.records : true;
    const lvl = (ch) => {
      switch (ch) {
        case "conclusion": return p ? (cal ? (e.has.report ? "full" : "partial") : recs ? "partial" : "none") : "full";
        // The protocol is never "full": the planned configuration is the batch or plan file's, and what was run is what
        // the records say; neither is a protocol document (OBS-002 P-1).
        case "protocol": return p ? (e.has.batchFile || recs || e.has.plan ? "partial" : "none") : "partial";
        case "diagnostics": return p ? (recs ? (cal ? (e.has.report ? "full" : "partial") : "partial") : "none") : "full";
        case "evidence": return p ? (recs ? "full" : "none") : "partial";
        case "reliability": return p ? (cal ? "full" : recs ? "partial" : "none") : e.system === "p1-audit" ? "full" : "partial";
        case "execution": return p ? (recs || e.has.batchFile ? "full" : e.has.plan || e.has.progress ? "partial" : "none") : "partial";
        case "export": return p ? (recs || e.has.batchFile ? "full" : "none") : "none";
        default: return "none";
      }
    };
    return CHAPTERS.map((ch, i) => ({ ch, no: ROMAN[i], level: lvl(ch) }));
  }

  // ---------- conclusion figures for a premium evaluation batch ----------
  // Per tutor, under one judge configuration: scored runs, passes and the Wilson range, as the overview computes them
  // (model.summarize). Runs that do not count are named with their reason, never dropped from the denominator silently.
  function premiumConclusion(views, M) {
    const evalViews = views.filter(v => !M.NOT_EVALUATION.includes(v.state));
    const all = M.summarize(views);
    const tutors = [...M.groupBy(evalViews, v => v.record.tutor.label)].map(([tutor, group]) => ({ tutor, g: M.summarize(group) }))
      .sort((a, b) => (b.g.passRate ?? -1) - (a.g.passRate ?? -1) || b.g.scored - a.g.scored || a.tutor.localeCompare(b.tutor));
    const recs = views.map(v => v.record);
    return {
      all, tutors,
      cards: uniq(recs.map(r => r.card && r.card.id + "@" + r.card.version)),
      langs: uniq(recs.map(r => r.card && r.card.lang)),
      // Repeats as the records number them (index from 1), the most any of them reached.
      repeats: Math.max(0, ...recs.map(r => (r.repeat && Number.isInteger(r.repeat.index) ? r.repeat.index : 0))) || null,
      judgeVersions: uniq(views.map(v => v.judgeVersion)),
      // Nothing to conclude from: no run in this dossier is scored under the chosen configuration.
      undecidable: !all.scored,
    };
  }
  // The judge configuration a dossier reads: the one its own runs used first (the same rule the page uses for a whole
  // folder, applied to this batch alone), so another batch's configuration never decides what this one counts.
  function batchJudgeVersions(runs) {
    const seen = new Map();
    for (const r of runs) for (const s of r.scorings || []) {
      const v = s.judgeConfig && s.judgeConfig.version;
      if (v && (!seen.has(v) || String(s.createdAt) < seen.get(v))) seen.set(v, String(s.createdAt));
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([v]) => v);
  }

  // ---------- reading problems ----------
  // Which problems found while reading the files concern this dossier, by the keys the readers wrote when they found
  // them (model.buildDataset and the instrument reader's "about"), never by matching text: batch-1 is not batch-10 and
  // run r-1 is not r-12 (GPT review of B-2, R02).
  //   own         names this batch (or, naming no batch, one of its runs), or this file
  //   shared      names a card version or tutor prompt this batch's records use, which other batches may use too
  //   unassigned  names nothing: a file that could not be read, a quota or plan problem. It may concern this dossier;
  //               it is said as "cannot be placed", never taken as "no problem"
  //   elsewhere   names only other batches or files
  function warningsFor(e, warnings, runs) {
    const own = [], shared = [], unassigned = [];
    let elsewhere = 0;
    const set = xs => new Set(xs.filter(Boolean));
    const runIds = set((runs || []).map(r => r.runId));
    const cards = set((runs || []).map(r => (r.card ? r.card.id + "@" + r.card.version : null)));
    const prompts = set((runs || []).map(r => (r.tutor && r.tutor.tutorPromptHash ? r.tutor.tutorPromptId + "@" + r.tutor.tutorPromptVersion : null)));
    const any = (xs, s) => Array.isArray(xs) && xs.some(x => s.has(x));
    for (const w of warnings || []) {
      const a = w && w.about;
      if (!a || !Object.keys(a).length) { unassigned.push(w); continue; }
      const mine = e.system === "premium"
        ? (Array.isArray(a.batchIds) && a.batchIds.length ? a.batchIds.includes(e.batchId) : any(a.runIds, runIds))
        : Array.isArray(a.paths) && a.paths.includes(e.path);
      if (mine) own.push(w);
      else if (e.system === "premium" && (any(a.cards, cards) || any(a.prompts, prompts))) shared.push(w);
      else elsewhere++;
    }
    return { own, shared, unassigned, elsewhere };
  }

  // ---------- calibration dependency ----------
  // Which simulated-student calibration an evaluation depends on. A calibration or probe batch is its own. For any other
  // batch no file states such a dependency yet (the explicit calibration link is OBS-002 P-6), so it is "unset": the same
  // calibration series and prior batch ids are relations of their own, listed as not being a dependency (GPT review of
  // B-2, R03).
  function calibrationLink(e) {
    const cal = e.system === "premium" && (e.purpose.cls === "calibration" || e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe");
    return { state: cal ? "self" : "unset", notDependency: cal ? [] : e.relations.filter(r => r.kind === "series" || r.kind === "prior") };
  }

  // ---------- the desk (OBS-002 B-3) ----------
  // The home of the Observatory: what waits for a person, what is running, and what finished last, made from the
  // catalogue's own entries and only from what their files state, as of the moment the files were read. Each item names
  // the dossier and the chapter it opens on. Nothing is predicted, weighed or summed across systems: an item says what
  // one file says about one evaluation.
  //   needs    stopped (its state is a stop: a batch file's stop, a progress file's terminal stop, a P1 audit that
  //            ended short), conversations waiting for review (under the batch's own first judge configuration, as
  //            its dossier counts them), a calibration's content review still open, TutorEval case runs without a score
  //            (and why: the tutor gave no answer, the judge failed, or none was there) or with a serious failure found
  //            in the tutor's answer, reading problems that are this evaluation's own (by the readers' keys, as warningsFor places
  //            them), and plans not run yet
  //   running  a batch file that says running, a progress file with no end recorded, or the run the local helper says
  //            it is running now
  //   recent   the newest entries that are none of these (no date limit, as the founder decided for B-1)
  //   unplaced reading problems that name nothing: said once, never taken as "no problem"
  const LEVELS = { crit: 0, warn: 1, info: 2 };
  // A calibration's content review, as its report and review file write it (model.reviewOf, read without the records):
  // "flag" the report waits for a person and lists no items; "nofile" items to review and no review file yet; "open"
  // a review file not complete, with items nobody decided that are not settled by the machine either.
  function reviewWaiting(report, file) {
    if (!report || report.verdict === "CANNOT_CHECK" || !Array.isArray(report.runs)) return null;
    const items = [];
    for (const x of report.runs) for (const it of (x && Array.isArray(x.reviewItems) ? x.reviewItems : [])) items.push({ runId: x.runId, itemId: it.itemId, machine: it.machine || null });
    if (!items.length && !file) return report.humanReviewPending === true ? { state: "flag", n: null } : null;
    if (!file) { const n = items.filter(x => x.machine === "needs_review" || x.machine === "auto_fail").length; return n ? { state: "nofile", n } : null; }
    if (file.status === "complete") return null;
    const decided = new Set((Array.isArray(file.items) ? file.items : []).filter(i => i && (i.decision === "pass" || i.decision === "fail")).map(i => i.recordId + "/" + i.itemId));
    const n = items.filter(x => !decided.has(x.runId + "/" + x.itemId) && x.machine !== "auto_pass" && x.machine !== "auto_fail").length;
    return { state: "open", n };
  }
  // Reading problems by the dossier they belong to (the "own" of warningsFor, built once for every entry), and those
  // that name nothing.
  function problemsByEntry(entries, warnings, runsByBatch) {
    const own = new Map(), batchOfRun = new Map(), premium = new Map(), byPath = new Map();
    for (const [batchId, runs] of runsByBatch) for (const r of runs) batchOfRun.set(r.runId, batchId);
    for (const e of entries) if (e.system === "premium") premium.set(e.batchId, e.id); else if (e.path) byPath.set(e.path, [...(byPath.get(e.path) || []), e.id]);
    let unplaced = 0;
    const add = (id, w) => { if (!id) return; const m = own.get(id) || new Map(); m.set(w.code + " " + w.detail, w); own.set(id, m); };
    for (const w of warnings || []) {
      const a = w && w.about;
      if (!a || !Object.keys(a).length) { unplaced++; continue; }
      const ids = new Set();
      if (Array.isArray(a.batchIds) && a.batchIds.length) for (const b of a.batchIds) ids.add(premium.get(b));
      else if (Array.isArray(a.runIds)) for (const r of a.runIds) ids.add(premium.get(batchOfRun.get(r)));
      if (Array.isArray(a.paths)) for (const p of a.paths) for (const id of byPath.get(p) || []) ids.add(id);
      for (const id of ids) add(id, w);
    }
    return { own, unplaced };
  }
  function desk(input) {
    const entries = input.entries || [], d = input.dataset, M = input.M, live = input.live || null;
    const runsByBatch = new Map();
    for (const r of d ? d.runs : []) { const a = runsByBatch.get(r.batchId); if (a) a.push(r); else runsByBatch.set(r.batchId, [r]); }
    const P = problemsByEntry(entries, d ? d.warnings : [], runsByBatch);
    const needs = [], running = [], busy = new Set();
    const need = (e, kind, level, ch, extra) => needs.push({ kind, level, id: e.id, system: e.system, ch, at: e.at, ...extra });
    for (const e of entries) {
      const isLive = !!live && e.system === "premium" && live.batchId === e.batchId;
      const s = e.status;
      if (isLive || s.value === "running" || s.value === "open") {
        running.push({ id: e.id, system: e.system, from: isLive ? "helper" : s.from, value: isLive ? "running" : s.value,
          done: e.progress ? e.progress.done : null, total: e.progress ? e.progress.total : null, last: e.progress ? e.progress.last : null, at: e.at });
        busy.add(e.id);
      } else if (s.stopped) {
        need(e, "stopped", "crit", "execution", { value: s.value, from: s.from, reason: e.progress ? e.progress.reason : null });
        busy.add(e.id);
      } else if (s.value === "planned") {
        need(e, "planned", "info", "execution", {});
        busy.add(e.id);
      }
      if (e.system === "premium") {
        const runs = runsByBatch.get(e.batchId) || [];
        if (runs.length && M) {
          const version = batchJudgeVersions(runs)[0] || null, sup = d.supersededBy || {};
          const n = runs.filter(r => M.runView(r, version, null, sup).state === "needs_review").length;
          if (n) need(e, "review", "warn", "evidence", { n, filter: { state: "needs_review" } });
        }
        const cal = e.purpose.cls === "calibration" || e.purpose.kind === "calibration" || e.purpose.kind === "calibration-probe";
        if (cal && e.purpose.cls !== "diagnostic" && d) {
          const w = reviewWaiting(d.reports.get(e.batchId) || null, (d.reviews && d.reviews.get(e.batchId)) || null);
          if (w) need(e, "calib-review", "warn", "reliability", w);
        }
      } else if (e.system === "tutor-eval" && (s.errors || s.found)) {
        // A serious failure found in an answer opens on the conclusion, which shows the answer; so does a run where only a
        // judge is missing, for nothing broke there.
        const whys = s.whys || [], found = s.found || 0, calm = whys.length > 0 && whys.every(w => w.why === "nojudge");
        need(e, s.errors ? "errors" : "found", "warn", found || calm ? "conclusion" : "reliability", { n: s.errors || found, of: e.scale.n, whys, found, leaks: s.leaks || 0 });
      }
      const own = P.own.get(e.id);
      if (own && own.size) need(e, "problems", "warn", "reliability", { n: own.size, codes: uniq([...own.values()].map(w => w.code)) });
    }
    // Heaviest first, and within one weight what was found in a tutor's answers; then as the catalogue lays a list out by time: newest day first, one system's lines
    // of a day together, newest first.
    needs.sort((a, b) => LEVELS[a.level] - LEVELS[b.level] || (b.found ? 1 : 0) - (a.found ? 1 : 0) || dayOf(b.at) - dayOf(a.at) || systemRank(a.system) - systemRank(b.system)
      || String(b.at || "").localeCompare(String(a.at || "")) || a.id.localeCompare(b.id) || a.kind.localeCompare(b.kind));
    // The newest few are chosen by time, then laid out as the catalogue lays them out.
    const recent = arrange(entries.filter(e => !busy.has(e.id)).slice(0, input.recent ?? 5), "time");
    return { needs, running: arrange(running, "time"), recent, unplaced: P.unplaced, total: entries.length };
  }

  root.ObservatoryDossier = { CHAPTERS, ROMAN, SYSTEMS, UNITS, catalogue, matches, select, facets, purposeKey, statusKey, chapterSupport, premiumConclusion, warningsFor, calibrationLink,
    batchJudgeVersions, premiumEligibility, instrumentId, desk, reviewWaiting, arrange, dayOf, localDay };
})(globalThis);
