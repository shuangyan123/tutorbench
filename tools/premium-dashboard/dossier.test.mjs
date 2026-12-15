// Tests for the evaluation catalogue and the research dossier (dossier.js, OBS-002 B-2). Every record, batch, tutor,
// audit and number here is synthetic: the page's own samples and small hand-made files.
/* global performance, structuredClone */
import assert from "node:assert/strict";
import test from "node:test";

await import("./model.js");
await import("./instruments.js");
await import("./workbench.js");
await import("./dossier.js");
await import("./sample/sample-data.js");
await import("./sample/instruments-sample.js");
await import("./sample/workbench-sample.js");
const M = globalThis.PremiumDashboardModel;
const I = globalThis.ObservatoryInstruments;
const WB = globalThis.ObservatoryWorkbench;
const D = globalThis.ObservatoryDossier;
const S = globalThis.PREMIUM_SAMPLE;
const IS = globalThis.OBSERVATORY_INSTRUMENTS_SAMPLE;
const WS = globalThis.OBSERVATORY_WORKBENCH_SAMPLE;

const dataset = (over = {}) => M.buildDataset({ records: S.records, batches: S.batches, reports: S.reports, expectations: S.expectations, reviews: S.reviews,
  gates: S.gates, probeSets: S.probes, ...over });
const inst = () => {
  const items = IS.files.map(f => I.read(structuredClone(f.value), f.path).item);
  const { order, warnings } = I.arrange(items);
  return { order, rows: I.register(order), warnings };
};
// As the page reads the workbench sample (app/11-workbench.js, workbenchFromSample; app/15-catalogue.js, catalogueNow).
const plans = () => WS.plans.map(p => ({ path: p.path, plan: WB.readPlan(p.value, p.path).plan, source: "sample" })).filter(p => p.plan && p.plan.batchId);
const streams = () => WS.progress.map(p => {
  const batchId = p.path.split("/").pop().replace(/\.jsonl$/u, "");
  const r = WB.readProgress(p.text, batchId);
  return { batchId, path: p.path, phase: r ? r.phase : null, at: r && r.events.length ? r.events[0].at : null };
});
const full = (sourceKind = "sample") => D.catalogue({ dataset: dataset(), M, inst: inst(), sourceKind, plans: plans(), streams: streams() });
const ids = list => list.map(e => e.id);

test("one dossier per batch and per instrument file, with ids that say where they came from", () => {
  const c = full();
  const batches = new Set([...S.batches.map(b => b.batchId), ...S.records.map(r => r.batchId)]);
  for (const id of batches) assert.ok(c.byId.get("premium/" + id), id);
  // Every instrument file has exactly one dossier; a TutorEval result and its Health report stay two.
  assert.equal(c.entries.filter(e => e.system !== "premium").length, IS.files.length);
  for (const e of c.entries.filter(e => e.system === "tutor-eval")) assert.match(e.id, /^tutoreval\/[^@]+@.+\.json$/u);
  for (const e of c.entries.filter(e => e.system === "tutor-health")) assert.match(e.id, /^health\/[^@]+@.+\.json$/u);
  for (const e of c.entries.filter(e => e.system === "p1-audit")) assert.match(e.id, /^p1\/.+\.json$/u);
  assert.equal(new Set(ids(c.entries)).size, c.entries.length, "ids are unique");
});

test("the order is stable: newest first, then by id, the same on every build whatever the input order", () => {
  const a = ids(full().entries);
  const shuffled = D.catalogue({ dataset: dataset({ records: [...S.records].reverse(), batches: [...S.batches].reverse() }), M, inst: inst(), sourceKind: "sample", plans: plans(), streams: streams() });
  assert.deepEqual(ids(shuffled.entries), a);
  const at = full().entries.map(e => String(e.at || ""));
  for (let i = 1; i < at.length; i++) assert.ok(at[i - 1] >= at[i], `${a[i - 1]} before ${a[i]}`);
});

test("a plan or progress file alone gives a dossier as far as that file goes: planned or the progress file's state", () => {
  const c = full();
  const wb = c.byId.get("premium/" + WS.config.value.batchId);
  assert.ok(wb, "the workbench batch has a dossier");
  assert.equal(wb.has.batchFile, false);
  assert.equal(wb.has.records, false);
  assert.equal(wb.has.plan, true);
  assert.ok(["progress", "plan"].includes(wb.status.from));
  assert.equal(wb.scale.n, 0);
  assert.equal(wb.scale.planned, plans().at(-1).plan.counts.jobs);
  // Only a plan: planned, never complete, never a stop.
  const onlyPlan = D.catalogue({ dataset: dataset({ records: [], batches: [] }), M, inst: null, sourceKind: "folder", plans: plans(), streams: [] });
  const p = onlyPlan.byId.get("premium/" + WS.config.value.batchId);
  assert.deepEqual([p.status.value, p.status.from, p.status.stopped], ["planned", "plan", false]);
});

test("the four dimensions never stand in for one another", () => {
  const c = full("folder");
  for (const e of c.entries) {
    assert.ok("purpose" in e && "source" in e && "status" in e && "eligibility" in e, e.id);
    // A finished run is not eligibility; a formal purpose is not eligibility either.
    if (e.status.value === "complete") assert.notEqual(e.eligibility.value, "eligible", e.id);
  }
  const formal = c.entries.filter(e => e.system === "premium" && e.purpose.cls !== "diagnostic" && e.purpose.cls !== "calibration");
  assert.ok(formal.length > 0);
  for (const e of formal) assert.deepEqual(e.eligibility, { value: "unknown", rule: "protocol" }, e.id);
});

test("evidence eligibility is only what a protocol already states: synthetic sample, diagnostic class, the P1 field", () => {
  assert.deepEqual(D.premiumEligibility("sample", "evaluation"), { value: "synthetic", rule: "sample" });
  assert.deepEqual(D.premiumEligibility("demo", "diagnostic"), { value: "synthetic", rule: "sample" });
  assert.deepEqual(D.premiumEligibility("folder", "diagnostic"), { value: "excluded", rule: "diagnostic" });
  assert.deepEqual(D.premiumEligibility("folder", "evaluation"), { value: "unknown", rule: "protocol" });
  assert.deepEqual(D.premiumEligibility("helper", "calibration"), { value: "unknown", rule: "protocol" });
  const c = full("folder");
  for (const e of c.entries.filter(e => e.system === "p1-audit")) {
    const x = inst().order.find(o => o.path === e.path);
    assert.equal(e.eligibility.value, x.p2Eligible ? "p2-eligible" : "p2-not-eligible");
    assert.equal(e.eligibility.rule, "file");
  }
  for (const e of c.entries.filter(e => e.system === "tutor-eval" || e.system === "tutor-health")) assert.equal(e.eligibility.value, "unknown");
  // In the synthetic sample every entry, of every system, is synthetic.
  for (const e of full("sample").entries) assert.equal(e.eligibility.value, "synthetic", e.id);
});

test("relations are only those a file records; similar names never join two batches", () => {
  const b1 = structuredClone(S.batches.find(b => b.batchId === "synthetic-pilot-02"));
  const twin = { ...structuredClone(b1), batchId: "synthetic-pilot-02-b", createdAt: "2026-11-25T10:00:00Z" };
  delete twin.priorBatchIds; delete twin.calibrationSeries;
  const ds = dataset({ batches: [...S.batches, twin] });
  const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams: [] });
  const a = c.byId.get("premium/synthetic-pilot-02"), b = c.byId.get("premium/synthetic-pilot-02-b");
  const linked = e => e.relations.flatMap(r => r.targets);
  assert.ok(!linked(a).includes(b.id) && !linked(b).includes(a.id), "a similar name is not a relation");
  assert.equal(b.scale.n, 0, "the twin's dossier has no records of the other batch");
  // A Health report links to the TutorEval result it was built from (instruments.arrange's pairing), both ways.
  const full0 = full();
  for (const h of full0.entries.filter(e => e.system === "tutor-health")) {
    const src = h.relations.find(r => r.kind === "source");
    const x = inst().order.find(o => o.path === h.path);
    if (!x.evaluation) { assert.equal(src, undefined, h.id); continue; }
    assert.ok(src && full0.byId.get(src.targets[0]), h.id);
    assert.ok(full0.byId.get(src.targets[0]).relations.some(r => r.kind === "derived" && r.targets.includes(h.id)));
  }
  // Every relation target is a dossier that exists.
  for (const e of full0.entries) for (const r of e.relations) for (const t of r.targets) assert.ok(full0.byId.get(t), `${e.id} → ${t}`);
});

test("find and filters: name, batch id, run id and file; system, purpose, model, state and time", () => {
  const c = full();
  assert.deepEqual(ids(D.select(c.entries, { q: "synthetic-pilot-02" })).slice(0, 1), ["premium/synthetic-pilot-02"]);
  assert.ok(D.select(c.entries, { q: "SYNTHETIC-PILOT-02" }).length >= 1, "case does not matter");
  const ev = c.entries.find(e => e.system === "tutor-eval");
  assert.ok(ids(D.select(c.entries, { q: ev.runId })).includes(ev.id), "run id");
  assert.ok(ids(D.select(c.entries, { q: ev.path.split("/").pop() })).includes(ev.id), "file name");
  for (const s of D.SYSTEMS) for (const e of D.select(c.entries, { system: s })) assert.equal(e.system, s);
  const f = D.facets(c.entries);
  assert.ok(f.system.length >= 3);
  for (const p of f.purpose) for (const e of D.select(c.entries, { purpose: p })) assert.equal(D.purposeKey(e), p);
  for (const m of f.model) { const got = D.select(c.entries, { model: m }); assert.ok(got.length > 0, m); for (const e of got) assert.ok(e.models.includes(m)); }
  for (const s of f.status) for (const e of D.select(c.entries, { status: s })) assert.equal(D.statusKey(e), s);
  assert.ok(f.purpose.includes("calibration") && f.purpose.includes("probe") && f.purpose.includes("diagnostic"), f.purpose.join());
  const day = "2026-11-24";
  for (const e of D.select(c.entries, { from: day, to: day })) assert.equal(String(e.at).slice(0, 10), day);
  // Words are ANDed; an unknown word finds nothing.
  assert.equal(D.select(c.entries, { q: "synthetic-pilot-02 zzzz-nothing" }).length, 0);
});

test("a stop is a stop; planned, running, open and complete are not", () => {
  const c = full("folder");
  for (const e of c.entries.filter(e => e.system === "premium")) {
    if (["complete", "running", "planned", "open", null].includes(e.status.value)) assert.equal(e.status.stopped, false, e.id);
    else assert.equal(e.status.stopped, true, e.id);
  }
  assert.ok(c.entries.some(e => e.status.stopped), "the sample has a stopped batch");
});

test("a dossier's figures are its own batch's: no other batch, no other system, nothing summed across systems", () => {
  const ds = dataset();
  const one = "synthetic-pilot-02";
  const runs = ds.runs.filter(r => r.batchId === one);
  const versions = D.batchJudgeVersions(runs);
  assert.ok(versions.length >= 1);
  const vs = runs.map(r => M.runView(r, versions[0], ds.latestCard, ds.supersededBy));
  const C = D.premiumConclusion(vs, M);
  assert.equal(C.all.total ?? vs.length, vs.length);
  // Recomputing over the whole folder and keeping this batch's runs gives the same numbers: nothing leaks in.
  const allViews = ds.runs.map(r => M.runView(r, versions[0], ds.latestCard, ds.supersededBy));
  const again = D.premiumConclusion(allViews.filter(v => v.record.batchId === one), M);
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(C)));
  for (const t of C.tutors) assert.ok(runs.some(r => r.tutor.label === t.tutor));
  // The judge configuration read is the batch's own first one, not the folder's.
  const firstUse = new Map();
  for (const r of runs) for (const s of r.scorings || []) { const v = s.judgeConfig.version; if (!firstUse.has(v) || s.createdAt < firstUse.get(v)) firstUse.set(v, s.createdAt); }
  assert.equal(versions[0], [...firstUse].sort((a, b) => String(a[1]).localeCompare(String(b[1])))[0][0]);
  // Each system keeps its unit.
  for (const e of full().entries) assert.equal(e.scale.unit, D.UNITS[e.system], e.id);
});

test("no scored run under the chosen configuration is undecidable, never a pass or a fail", () => {
  const ds = dataset();
  const runs = ds.runs.filter(r => r.batchId === "synthetic-pilot-02");
  const vs = runs.map(r => M.runView(r, "no-such-judge-config", ds.latestCard, ds.supersededBy));
  const C = D.premiumConclusion(vs, M);
  assert.equal(C.undecidable, true);
  assert.equal(C.all.scored, 0);
  assert.equal(C.all.passRate ?? null, null);
  assert.equal(D.premiumConclusion([], M).undecidable, true);
});

test("every chapter says how far it can be filled; a dossier without records has honest empty chapters", () => {
  const c = full();
  for (const e of c.entries) {
    const s = D.chapterSupport(e);
    assert.deepEqual(s.map(x => x.ch), D.CHAPTERS);
    assert.deepEqual(s.map(x => x.no), D.ROMAN);
    for (const x of s) assert.ok(["full", "partial", "none"].includes(x.level), `${e.id} ${x.ch} ${x.level}`);
  }
  const wb = D.chapterSupport(c.byId.get("premium/" + WS.config.value.batchId));
  const lvl = ch => wb.find(x => x.ch === ch).level;
  assert.equal(lvl("evidence"), "none");
  assert.equal(lvl("diagnostics"), "none");
  assert.equal(lvl("conclusion"), "none");
  assert.notEqual(lvl("execution"), "none");
  // Other systems are not exported by the premium review pack.
  for (const e of c.entries.filter(e => e.system !== "premium")) assert.equal(D.chapterSupport(e).find(x => x.ch === "export").level, "none");
});

test("batch judge versions: ordered by first use inside the batch, each named once", () => {
  const r = (v, at) => ({ scorings: [{ judgeConfig: { version: v }, createdAt: at }] });
  assert.deepEqual(D.batchJudgeVersions([r("b", "2026-01-02"), r("a", "2026-01-03"), r("b", "2026-01-01")]), ["b", "a"]);
  assert.deepEqual(D.batchJudgeVersions([{ scorings: [] }, {}]), []);
});

test("large catalogue: 5,000 batches build, search and filter fast, and keep their order", () => {
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-02");
  const many = Array.from({ length: 5000 }, (_, i) => ({ ...structuredClone(base), batchId: "stress-" + String(i).padStart(5, "0"),
    createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(), priorBatchIds: undefined, calibrationSeries: undefined }));
  const ds = M.buildDataset({ records: [], batches: many, reports: [], expectations: [], reviews: [], gates: [], probeSets: [] });
  let t0 = performance.now();
  const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams: [] });
  const build = performance.now() - t0;
  assert.equal(c.entries.length, 5000);
  assert.equal(c.entries[0].id, "premium/stress-04999");
  t0 = performance.now();
  const hit = D.select(c.entries, { q: "stress-01234" });
  const q = performance.now() - t0;
  assert.deepEqual(ids(hit), ["premium/stress-01234"]);
  t0 = performance.now();
  D.facets(c.entries);
  const fac = performance.now() - t0;
  assert.ok(build < 2000 && q < 200 && fac < 500, JSON.stringify({ build, q, fac }));
});
