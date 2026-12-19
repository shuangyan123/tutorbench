// The comparison of two setups (OBS-002 B7-B, Phase A design §11 B-7): the page's pure part behind app/21-compare.js.
//
// Whether a comparison is single-variable, zero, multiple, unknown or incomparable is Codex's B7-A contract alone
// (M.compareControls in model.js, B7-A.zh-CN.md): the page passes each side's complete views and shows what comes back.
// It never classifies a comparison itself, never uses the older compareSetups' changes or clear for it, and never grants
// research eligibility or a causal reading (the contract keeps researchEligible and causal false whatever the status).
//
// What is here: the contract's labels in the page's language (the contract writes zh-CN, the page says zh), a strict
// reading of the contract's answer before anything of it is shown, how the page may read the numbers, the sides the
// person picks from (the contract's setups, with each setup's runs that were never scored kept in it), the evidence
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
  // The status must be the one its own lists give (conflicts first, then unknowns, then the number of confirmed
  // changes), no difference may stand once anything is unknown or conflicting, the matched cells must be the cases
  // marked matched, and research eligibility and causation stay false.
  const SIDE_COUNTS = ["total", "scored", "good", "flawed", "fail", "needsReview", "error", "studentInvalid", "superseded", "otherVersion", "repeats", "missingScoring"];
  const sideOk = s => isObj(s) && SIDE_COUNTS.every(k => count(s[k])) && s.good + s.flawed + s.fail === s.scored && s.scored <= s.total &&
    Array.isArray(s.evidence) && s.evidence.every(x => ELIGIBILITY.includes(x));
  const rateOk = s => isObj(s) && count(s.total) && count(s.scored) && s.scored <= s.total;
  function checkResult(r) {
    const no = rule => ({ ok: false, rule });
    if (!isObj(r) || r.version !== 1) return no("version");
    if (!STATUSES.includes(r.status)) return no("status");
    if (!names(r.changes) || !names(r.unknown) || !names(r.conflicts)) return no("lists");
    const expect = r.conflicts.length ? "incomparable" : r.unknown.length ? "unknown" : r.changes.length === 0 ? "zero" : r.changes.length === 1 ? "single" : "multiple";
    if (r.status !== expect) return no("status-lists");
    if (r.researchEligible !== false || r.causal !== false) return no("eligibility");
    if (!sideOk(r.a) || !sideOk(r.b)) return no("sides");
    if (!Array.isArray(r.cells)) return no("cells");
    const seen = new Set();
    for (const c of r.cells) {
      if (!isObj(c) || typeof c.cell !== "string" || !c.cell || seen.has(c.cell) || !CELL_STATUSES.includes(c.status) || !sideOk(c.a) || !sideOk(c.b)) return no("cell");
      seen.add(c.cell);
    }
    const m = r.matched;
    if (!isObj(m) || !count(m.cells) || m.cells !== r.cells.filter(c => c.status === "matched").length || !rateOk(m.a) || !rateOk(m.b)) return no("matched");
    if (m.delta !== null && !(Number.isFinite(m.delta) && m.delta >= -1 && m.delta <= 1)) return no("delta");
    if (m.delta !== null && (r.status === "unknown" || r.status === "incomparable" || !m.cells)) return no("delta-state");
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

  // The sides to pick from: the contract's setups (M.setups), with a setup's runs that have no judge configuration (an
  // error or a run never scored, which the setup key sets apart) put back with the one setup whose recorded settings
  // they share in every other part. Where no setup or more than one shares them, they stay a setup of their own and say
  // so. Each side keeps every run it holds: failed, unscored and repeated runs are never filtered out here.
  function sides(views) {
    const list = M().setups(views).map(g => ({ ...g, views: g.views.slice(), attached: 0, ambiguous: 0 }));
    const parts = M().SETUP_PARTS.filter(p => p !== "judgeConfig");
    const sig = s => parts.map(p => String(s[p])).join("\u0001");
    const homes = list.filter(g => g.setup.judgeConfig !== null);
    const gone = new Set();
    for (const g of list) {
      if (g.setup.judgeConfig !== null) continue;
      const fit = homes.filter(h => sig(h.setup) === sig(g.setup));
      if (fit.length !== 1) { g.ambiguous = fit.length; continue; }
      const h = fit[0];
      h.views.push(...g.views);
      h.attached += g.views.length;
      h.batches = [...new Set([...h.batches, ...g.batches])].sort();
      if (g.firstAt < h.firstAt) h.firstAt = g.firstAt;
      if (g.lastAt > h.lastAt) h.lastAt = g.lastAt;
      gone.add(g);
    }
    return list.filter(g => !gone.has(g));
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

  root.ObservatoryCompare = { STATUSES, CELL_STATUSES, CELL_LABELS, apiLang, statusLabel, cellLabel, checkResult, reading, sides, evidenceOf, replacedOn, runsIn, laneRows };
})(globalThis);
