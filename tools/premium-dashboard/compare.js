// The comparison of two setups (OBS-002 B7-B, Phase A design §11 B-7): the page's pure part behind app/21-compare.js.
//
// Whether a comparison is single-variable, zero, multiple, unknown or incomparable is Codex's B7-A contract alone
// (M.compareControls in model.js, B7-A.zh-CN.md): the page passes each side's complete views and shows what comes back.
// It never classifies a comparison itself, never uses the older compareSetups' changes or clear for it, and never grants
// research eligibility or a causal reading (the contract keeps researchEligible and causal false whatever the status).
//
// What is here: the contract's labels in the page's language (the contract writes zh-CN, the page says zh), a strict
// reading of the contract's answer before anything of it is shown, how the page may read the numbers, the sides the
// person picks from (the contract's own, M.controlSides), how each came to be and where its runs came from, the evidence
// eligibility the dossier already states for each batch, and two conversations' messages lined up by their numbers. Runs
// are never paired by position or repeat: each side's run in a case is picked on its own. Nothing here reads files, goes
// on the network, scores or rescores.
(function (root) {
  "use strict";
  const M = () => root.PremiumDashboardModel;
  const STATUSES = ["single", "zero", "multiple", "unknown", "incomparable"];
  const CELL_STATUSES = ["matched", "only_a", "only_b", "unscored", "unknown", "conflict"];
  // The contract's words for a case's status (B7-A.zh-CN.md, the cell.status table), as it writes them.
  const CELL_LABELS = {
    matched: { "zh-CN": "双侧均有评分", en: "Scored on both sides" },
    only_a: { "zh-CN": "仅 A 侧有记录", en: "A only" },
    only_b: { "zh-CN": "仅 B 侧有记录", en: "B only" },
    unscored: { "zh-CN": "至少一侧无可用评分", en: "Missing score on either side" },
    unknown: { "zh-CN": "案例条件未知", en: "Unknown case identity" },
    conflict: { "zh-CN": "案例身份冲突", en: "Conflicting case identity" },
  };
  const ELIGIBILITY = ["synthetic", "excluded", "unknown"];
  const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const names = xs => Array.isArray(xs) && xs.every(x => typeof x === "string" && x.length > 0 && x.length <= 64) && new Set(xs).size === xs.length;

  // The page's language as the contract names it: zh is zh-CN, en is en.
  const apiLang = lang => (lang === "zh" ? "zh-CN" : "en");
  const statusLabel = (status, lang) => (M().CONTROL_STATUS[status] || {})[apiLang(lang)] || null;
  const cellLabel = (status, lang) => (CELL_LABELS[status] || {})[apiLang(lang)] || null;

  // The contract's answer, read strictly before the page shows any of it. Returns { ok: true } or { ok: false, rule }.
  //
  // The answer's own form: version 1, a known status, the three lists of dimension names, and the status the lists give
  // (conflicts first, then unknowns, then the number of confirmed changes); research eligibility and causation false.
  //
  // Every count and rate, wherever it stands (each side's whole, each case's two sides, the common scored cases), is the
  // contract's summarize and nothing else: exactly its fields; whole non-negative counts; good + flawed + fail = scored;
  // every state counted once, so the states add up to the total; the pass, good and fail rates and the 95% Wilson range
  // (M.wilson) recomputed from those counts, or all null when nothing was scored. A side's and a case's whole also
  // carry repeats, runs with no scoring and the evidence eligibility, each within what the counts allow.
  //
  // And it must hold together: the cases in order, each case's status the one its two sides give (A only: runs on A
  // alone; matched: scored runs on both; …), every whole count the sum of the cases', the common scored cases' counts the
  // sum of the matched cases', the case statuses agreeing with the lists (a conflicting case is a "cell" conflict, an
  // unknown one an unknown cell or content hash, no common scored case "noCommonScore"), and the difference exactly B's
  // pass rate less A's on the common cases, or null when anything is unknown or conflicting. An answer that fails any
  // of this is shown as unreadable, and none of its numbers is drawn.
  const COUNTS = ["total", "scored", "good", "flawed", "fail", "needsReview", "scoringIncomplete", "otherVersion", "error", "studentInvalid", "calibration", "superseded"];
  const STATES = ["scored", "needsReview", "otherVersion", "error", "studentInvalid", "calibration", "superseded"];
  const SUMMARY = [...COUNTS, "passRate", "passRange", "goodRate", "failRate"];
  const CONTROL = [...SUMMARY, "repeats", "missingScoring", "evidence"];
  const RESULT = ["version", "status", "changes", "unknown", "conflicts", "a", "b", "cells", "matched", "researchEligible", "causal"];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const exactly = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every(k => has(o, k));
  const near = (x, y) => typeof x === "number" && Number.isFinite(x) && Math.abs(x - y) <= 1e-9;
  const sorted = xs => xs.every((x, i) => i === 0 || xs[i - 1] < x);
  // What is wrong with one summary, or null: "fields", "counts", "rates", "range", "repeats" or "evidence".
  function summaryFault(s, keys) {
    if (!exactly(s, keys)) return "fields";
    if (!COUNTS.every(k => count(s[k])) || s.good + s.flawed + s.fail !== s.scored || s.scoringIncomplete > s.needsReview ||
      STATES.reduce((n, k) => n + s[k], 0) !== s.total) return "counts";
    if (!s.scored) {
      if (s.passRate !== null || s.goodRate !== null || s.failRate !== null) return "rates";
      if (s.passRange !== null) return "range";
    } else {
      if (!near(s.passRate, (s.good + s.flawed) / s.scored) || !near(s.goodRate, s.good / s.scored) || !near(s.failRate, s.fail / s.scored)) return "rates";
      const w = M().wilson(s.good + s.flawed, s.scored), g = s.passRange;
      if (!exactly(g, ["lo", "hi"]) || !near(g.lo, w.lo) || !near(g.hi, w.hi) || g.lo > s.passRate || g.hi < s.passRate) return "range";
    }
    if (keys === CONTROL) {
      if (!count(s.repeats) || !count(s.missingScoring) || s.repeats > Math.max(0, s.total - 1) || s.missingScoring > s.total - s.scored) return "repeats";
      if (!Array.isArray(s.evidence) || !s.evidence.every(x => ELIGIBILITY.includes(x)) || !sorted(s.evidence) || (s.total > 0) !== (s.evidence.length > 0)) return "evidence";
    }
    return null;
  }
  // The sum of one count over some cases' one side.
  const sumOf = (cells, side, k) => cells.reduce((n, c) => n + c[side][k], 0);
  function checkResult(r) {
    const no = rule => ({ ok: false, rule });
    if (!isObj(r) || r.version !== 1) return no("version");
    if (!STATUSES.includes(r.status)) return no("status");
    if (!names(r.changes) || !names(r.unknown) || !names(r.conflicts)) return no("lists");
    const expect = r.conflicts.length ? "incomparable" : r.unknown.length ? "unknown" : r.changes.length === 0 ? "zero" : r.changes.length === 1 ? "single" : "multiple";
    if (r.status !== expect) return no("status-lists");
    if (r.researchEligible !== false || r.causal !== false) return no("eligibility");
    if (!exactly(r, RESULT)) return no("fields");
    for (const side of ["a", "b"]) { const f = summaryFault(r[side], CONTROL); if (f) return no(side + "/" + f); }
    // The cases: each one well formed, in order, its status the one its two sides give.
    if (!Array.isArray(r.cells)) return no("cells");
    for (let i = 0; i < r.cells.length; i++) {
      const c = r.cells[i];
      if (!exactly(c, ["cell", "status", "a", "b"]) || typeof c.cell !== "string" || !c.cell || (i > 0 && !(r.cells[i - 1].cell < c.cell)) || !CELL_STATUSES.includes(c.status)) return no("cell");
      for (const side of ["a", "b"]) { const f = summaryFault(c[side], CONTROL); if (f) return no("cells." + side + "/" + f); }
      const { a, b } = c;
      const fits = { only_a: a.total > 0 && b.total === 0, only_b: a.total === 0 && b.total > 0, matched: a.scored > 0 && b.scored > 0,
        unscored: a.total > 0 && b.total > 0 && (a.scored === 0 || b.scored === 0), unknown: a.total + b.total > 0, conflict: a.total + b.total > 0 };
      if (!fits[c.status]) return no("cell-status");
    }
    // Every whole count is the sum of its cases'; the eligibility, theirs together.
    for (const side of ["a", "b"]) {
      if (![...COUNTS, "repeats", "missingScoring"].every(k => sumOf(r.cells, side, k) === r[side][k])) return no("cells-sum");
      if ([...new Set(r.cells.flatMap(c => c[side].evidence))].sort().join() !== r[side].evidence.join()) return no("cells-sum");
    }
    // The case statuses agree with the lists.
    const some = st => r.cells.some(c => c.status === st), matched = r.cells.filter(c => c.status === "matched");
    const noCommon = !r.a.total || !r.b.total || (!matched.length && !some("unknown"));
    if (some("conflict") !== r.conflicts.includes("cell") || (some("unknown") && !r.unknown.includes("cell") && !r.unknown.includes("contentHash")) ||
      noCommon !== r.conflicts.includes("noCommonScore")) return no("cell-lists");
    // The common scored cases: their count, their two summaries, each count the sum of the matched cases'.
    const m = r.matched;
    if (!exactly(m, ["cells", "a", "b", "delta"]) || !count(m.cells) || m.cells !== matched.length) return no("matched");
    for (const side of ["a", "b"]) { const f = summaryFault(m[side], SUMMARY); if (f) return no("matched." + side + "/" + f); }
    if (!["a", "b"].every(side => COUNTS.every(k => sumOf(matched, side, k) === m[side][k]))) return no("matched-sum");
    // The difference: a number in -1..1, null once anything is unknown or conflicting, else exactly B less A.
    if (m.delta !== null && !(typeof m.delta === "number" && Number.isFinite(m.delta) && m.delta >= -1 && m.delta <= 1)) return no("delta");
    if (r.status === "unknown" || r.status === "incomparable") return m.delta === null ? { ok: true } : no("delta-state");
    if (!m.cells || !near(m.delta, m.b.passRate - m.a.passRate)) return no("delta-value");
    return { ok: true };
  }

  // How the page reads a checked answer: "single" (one confirmed change; the difference describes these runs, it is no
  // effect estimate and no research evidence), "zero" (nothing recorded changed), "descriptive" (more than one change,
  // or conditions not all recorded: a descriptive comparison only) and "none" (incomparable, or an answer the page could
  // not use: no difference at all).
  function reading(r, check) {
    if (!r || !check || !check.ok) return "none";
    return r.status === "single" ? "single" : r.status === "zero" ? "zero" : r.status === "incomparable" ? "none" : "descriptive";
  }

  // The sides to pick from are the contract's own (B7-A R01, M.controlSides): groups by batch, each run in exactly one.
  // A run with no scoring joins a group only where the contract proves where it belongs (attached, "Assigned to setup");
  // otherwise it stands alone ("Unassigned"), and ambiguous counts the groups it could belong to ("Multiple possible
  // setups"). The page adds no grouping of its own, and a group's key is only an identifier.
  function sides(views) {
    return M().controlSides(views);
  }

  // How a group came to be, read from the contract's fields: a group of scored runs (setup), one that took in runs with
  // no scoring (assigned), or a run with no judge configuration that the contract kept apart (unassigned, or ambiguous
  // when more than one group could be its home). The key is never read.
  function grouping(g) {
    if (!g || !g.setup) return null;
    const jc = g.setup.judgeConfig;
    // The contract's own test for a recorded value: only runs without one are kept apart.
    if (!(typeof jc === "string" && jc.trim() && jc !== "unknown")) return g.ambiguous > 1 ? "ambiguous" : "unassigned";
    return g.attached > 0 ? "assigned" : "setup";
  }

  // Where a group's conversations came from, as the records say (B7-A R03, record.comparison v1): "offline_replay" (both
  // roles replayed from the recorded tape, no model inference), "unknown" (the record says it cannot tell), or
  // "unrecorded" (an older record without the field). What was requested is a separate thing (requested): it never
  // stands for what ran. The page only shows these; the contract decides what they mean for the comparison.
  function execution(views) {
    const actual = new Set(), tutor = new Set(), student = new Set();
    for (const v of views || []) {
      const c = v.record && v.record.comparison;
      if (!c || typeof c !== "object") { actual.add("unrecorded"); continue; }
      actual.add(c.version === 1 && c.actual === "offline_replay" ? "offline_replay" : "unknown");
      const tr = c.tutorRequested, sr = c.studentRequested;
      tutor.add(tr && typeof tr === "object" && typeof tr.reasoningSetting === "string" ? tr.reasoningSetting : null);
      student.add(sr && typeof sr === "object" ? [sr.thinking, sr.effort].filter(x => typeof x === "string").join(" · ") || null : null);
    }
    const list = set => [...set].sort((x, y) => String(x).localeCompare(String(y)));
    return { actual: list(actual), tutorRequested: list(tutor), studentRequested: list(student) };
  }

  // Each Premium batch's evidence eligibility as its dossier states it (the catalogue's entries): the contract's third
  // argument. Other systems' entries are left out.
  function evidenceOf(entries) {
    return new Map((entries || []).filter(e => e && e.system === "premium" && typeof e.batchId === "string" && e.eligibility)
      .map(e => [e.batchId, e.eligibility.value]));
  }

  // The runs a restart took over whose newest successor is on this side: the dataset's supersededBy map, followed to its
  // end. They are not in the side (the contract counts a superseded run as another population); the page says how many.
  function replacedOn(views, superseded) {
    const ids = new Set(views.map(v => v.record.runId));
    const next = new Map(superseded.map(v => [v.record.runId, v.supersededBy]));
    return superseded.filter(v => {
      let id = v.supersededBy;
      for (let i = 0; i < 64 && next.has(id); i++) id = next.get(id);
      return ids.has(id);
    }).length;
  }

  // One side's runs in one case, every one kept, in the order they were made (then by run id): a list to pick from,
  // never a pairing with the other side.
  function runsIn(views, cell) {
    return views.filter(v => M().cellKey(v) === cell)
      .sort((x, y) => String(x.record.createdAt || "").localeCompare(String(y.record.createdAt || "")) || x.record.runId.localeCompare(y.record.runId));
  }

  // Two conversations' lines side by side: student message n beside student message n, tutor turn t beside tutor turn
  // t, in conversation order (a student message before the tutor's reply of the same number). It lines up two runs the
  // person picked, one per side; it does not pair runs. A probe's fixed prefix is left out. Rows [{ key, a, b }], a side
  // without the line null.
  function laneRows(aLines, bLines) {
    const keyOf = l => (l.role === "student" ? { k: "s" + l.n, n: l.n, r: 0 } : l.role === "tutor" ? { k: "t" + l.turn, n: l.turn, r: 1 } : null);
    const rows = new Map();
    for (const [side, lines] of [["a", aLines || []], ["b", bLines || []]]) {
      for (const l of lines) {
        if (l.prefix) continue;
        const k = keyOf(l);
        if (!k || !Number.isSafeInteger(k.n)) continue;
        if (!rows.has(k.k)) rows.set(k.k, { key: k.k, n: k.n, r: k.r, a: null, b: null });
        const row = rows.get(k.k);
        if (!row[side]) row[side] = l;
      }
    }
    return [...rows.values()].sort((x, y) => x.n - y.n || x.r - y.r).map(({ key, a, b }) => ({ key, a, b }));
  }

  root.ObservatoryCompare = { STATUSES, CELL_STATUSES, CELL_LABELS, apiLang, statusLabel, cellLabel, checkResult, reading, sides, grouping, execution, evidenceOf, replacedOn, runsIn, laneRows };
})(globalThis);
