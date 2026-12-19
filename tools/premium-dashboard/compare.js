// The comparison of two setups (OBS-002 B7-B, Phase A design §11 B-7): the pure part behind app/21-compare.js.
//
// Whether a comparison reads as the effect of one change is the local Core's to say, from its ledger and the registered
// values (Codex's B7-A, not here yet; the page's needs are in B7-INTERFACES.zh-CN.md). Its four states are
// single_variable, multi_variable, unknown and incomparable. This module only holds a verdict the page was given in a
// fixed form, checked field by field, and says how the page reads it: as one change's difference only when the verdict
// is single_variable, otherwise descriptively, and without a difference at all when it is incomparable. It never makes
// a verdict from the records, and a page that holds none reads descriptively.
//
// The rest is counting what the page has loaded, which the page labels as its own description: one side as the Core
// would name it (one batch, one tutor id), the cells (card version × language) both sides scored and those only one
// side has, the runs of a cell paired by repeat, and two conversations lined up message by message. Nothing here reads
// files, goes on the network, scores or rescores.
(function (root) {
  "use strict";
  const STATUSES = ["single_variable", "multi_variable", "unknown", "incomparable"];
  const FACTOR_STATES = ["same", "differs", "unknown"];
  // Why a comparison has no verdict from the Core on this page: the synthetic sample (no Core ran on it), no local
  // helper (a file page, the website), a side that is not one batch and one tutor, no comparison contract in the helper
  // yet, or a request that failed or came back outside the contract.
  const NONE = ["sample", "no-helper", "side-mixed", "no-contract", "failed"];
  const own = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);
  const CODE = /^[a-z][a-z0-9_]{0,63}$/u, FACTOR_ID = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/u;
  // A registered value as the Core names it: a model id, a prompt id and version or a fingerprint, a configuration's
  // version. Short, one line, no control characters.
  // eslint-disable-next-line no-control-regex
  const valueOk = v => v === null || (typeof v === "string" && v.length > 0 && v.length <= 200 && !/[\u0000-\u001f\u007f]/u.test(v));
  const count = n => Number.isSafeInteger(n) && n >= 0;

  // A verdict as the page holds it, read strictly: { status, code, factors: [{ id, state, a, b }], varied: [id],
  // matching: { common, onlyA, onlyB } (counts) or null }. These keys and no other; varied is exactly the factors that
  // differ, in their order; single_variable has exactly one and no factor left unknown, multi_variable two or more.
  // Returns { ok: true, value } (a fresh copy) or { ok: false, rule }.
  const VERDICT_KEYS = ["status", "code", "factors", "varied", "matching"];
  function checkVerdict(v) {
    const no = rule => ({ ok: false, rule });
    if (!isObj(v)) return no("shape");
    const keys = Object.keys(v);
    if (keys.length !== VERDICT_KEYS.length || VERDICT_KEYS.some(k => !own(v, k))) return no("keys");
    if (!STATUSES.includes(v.status)) return no("status");
    if (typeof v.code !== "string" || !CODE.test(v.code)) return no("code");
    if (!Array.isArray(v.factors) || v.factors.length > 64) return no("factors");
    const ids = new Set(), factors = [];
    for (const f of v.factors) {
      if (!isObj(f) || Object.keys(f).length !== 4 || !["id", "state", "a", "b"].every(k => own(f, k))) return no("factor");
      if (typeof f.id !== "string" || !FACTOR_ID.test(f.id) || ids.has(f.id)) return no("factor-id");
      if (!FACTOR_STATES.includes(f.state) || !valueOk(f.a) || !valueOk(f.b)) return no("factor-value");
      ids.add(f.id);
      factors.push({ id: f.id, state: f.state, a: f.a, b: f.b });
    }
    const differs = factors.filter(f => f.state === "differs").map(f => f.id);
    if (!Array.isArray(v.varied) || v.varied.length !== differs.length || v.varied.some((x, i) => x !== differs[i])) return no("varied");
    if (v.status === "single_variable" && (differs.length !== 1 || factors.some(f => f.state === "unknown"))) return no("single");
    if (v.status === "multi_variable" && differs.length < 2) return no("multi");
    let matching = null;
    if (v.matching !== null) {
      const m = v.matching;
      if (!isObj(m) || Object.keys(m).length !== 3 || !["common", "onlyA", "onlyB"].every(k => own(m, k) && count(m[k]))) return no("matching");
      matching = { common: m.common, onlyA: m.onlyA, onlyB: m.onlyB };
    }
    return { ok: true, value: { status: v.status, code: v.code, factors, varied: differs.slice(), matching } };
  }

  // How the page reads a comparison: "effect" (the difference reads as the one varied factor's, on these runs) only for
  // a held single_variable verdict; "none" (no difference shown, each side's own result only) for incomparable;
  // "descriptive" for everything else, a page without a verdict included.
  function reading(core) {
    if (!core || core.kind !== "verdict" || !core.value) return "descriptive";
    return core.value.status === "single_variable" ? "effect" : core.value.status === "incomparable" ? "none" : "descriptive";
  }

  // One side as the Core would be asked about it: one batch and one tutor id (the id the run ids are made from, not the
  // label shown). Returns { ok: true, batchId, tutorId } or { ok: false, why: "empty" | "batches" | "tutors", n }.
  function sideArm(views) {
    if (!Array.isArray(views) || !views.length) return { ok: false, why: "empty", n: 0 };
    const batches = [...new Set(views.map(v => v.record.batchId))];
    if (batches.length !== 1) return { ok: false, why: "batches", n: batches.length };
    const tutors = [...new Set(views.map(v => v.record.tutor && v.record.tutor.id))];
    if (tutors.length !== 1 || typeof tutors[0] !== "string" || !tutors[0]) return { ok: false, why: "tutors", n: tutors.length };
    return { ok: true, batchId: batches[0], tutorId: tutors[0] };
  }

  // What each side holds, counted by the page: the cells both sides scored (the comparison's base, as compareSetups
  // matches them), and for each side the cells outside that base, each with its runs and whether the other side ran it
  // at all (it may have, with nothing scored). With every run of the side summarized, and the runs in the base.
  function coverage(a, b) {
    const M = root.PremiumDashboardModel;
    const cell = M.cellKey;
    const scored = list => new Set(list.filter(v => v.state === "scored").map(cell));
    const all = list => new Set(list.map(cell));
    const sa = scored(a), sb = scored(b), xa = all(a), xb = all(b);
    const common = [...sa].filter(k => sb.has(k)).sort();
    const inBase = new Set(common);
    const outside = (list, other) => [...all(list)].filter(k => !inBase.has(k)).sort().map(k => ({ cell: k, views: list.filter(v => cell(v) === k), otherRan: other.has(k) }));
    return { common, onlyA: outside(a, xb), onlyB: outside(b, xa),
      allA: M.summarize(a), allB: M.summarize(b), baseA: M.summarize(a.filter(v => inBase.has(cell(v)))), baseB: M.summarize(b.filter(v => inBase.has(cell(v)))) };
  }

  // The runs of one cell on both sides, paired by repeat (1 with 1, 2 with 2). A run that a restart took over stands
  // aside for its successor; it pairs only when its repeat has no other run. Rows in repeat order, a side without that
  // repeat null.
  function repeatPairs(a, b) {
    const pick = list => {
      const by = new Map();
      for (const v of list) {
        const i = v.record.repeat && Number.isSafeInteger(v.record.repeat.index) ? v.record.repeat.index : null;
        if (i == null) continue;
        const was = by.get(i);
        if (!was || (was.state === "superseded" && v.state !== "superseded") || (was.state === v.state && String(v.record.createdAt || "") > String(was.record.createdAt || ""))) by.set(i, v);
      }
      return by;
    };
    const pa = pick(a), pb = pick(b);
    return [...new Set([...pa.keys(), ...pb.keys()])].sort((x, y) => x - y).map(index => ({ index, a: pa.get(index) || null, b: pb.get(index) || null }));
  }

  // Two conversations' lines side by side: student message n beside student message n, tutor turn t beside tutor turn
  // t, in conversation order (a student message before the tutor's reply of the same number). A probe's fixed prefix is
  // left out. Rows [{ key, a, b }], a side without the line null.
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

  root.ObservatoryCompare = { STATUSES, FACTOR_STATES, NONE, checkVerdict, reading, sideArm, coverage, repeatPairs, laneRows };
})(globalThis);
