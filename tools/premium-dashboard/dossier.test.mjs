// Tests for the evaluation catalogue and the research dossier (dossier.js, OBS-002 B-2). Every record, batch, tutor,
// audit and number here is synthetic: the page's own samples and small hand-made files.
/* global performance, structuredClone, URL */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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

// ---------- GPT targeted review of B-2: R01 purpose, R02 warnings, R03 calibration dependency ----------
// Hand-made boundary files, cloned from the synthetic sample's pilot batch. batch-1 / batch-10 and run r-1 / r-12 are
// chosen so that matching by text would join them; one card version is used by two batches with two contents.
function boundary() {
  const copy = v => JSON.parse(JSON.stringify(v));
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
  const src = S.records.filter(r => r.batchId === "synthetic-pilot-01");
  const batch = (batchId, over) => Object.assign(copy(base), { batchId }, over);
  const rec = (i, batchId, runId, over) => Object.assign(copy(src[i]), { batchId, runId }, over);
  const noKind = batch("fx-nokind");
  delete noKind.kind;
  const r1 = rec(0, "fx-pilot-1", "fx-r-1"), r2 = rec(1, "fx-pilot-1", "fx-r-2");
  const other = Object.assign(copy(r1.card), { contentHash: "sha256:" + "f".repeat(64), hash: "sha256:" + "f".repeat(64) });
  const r12 = rec(2, "fx-pilot-3", "fx-r-12", { card: other }), r12b = Object.assign(copy(r12), { createdAt: "2026-12-01T00:00:01.000Z" });
  const conflict = rec(3, "fx-conflict", "fx-c-1", { batchKind: "calibration" });
  return {
    records: [r1, r2, r12, r12b, conflict],
    batches: [batch("fx-pilot-1", { calibrationSeries: "fx-series", priorBatchIds: ["fx-pilot-3"] }), batch("fx-pilot-3", { calibrationSeries: "fx-series" }),
      batch("fx-pilot-10"), noKind, batch("fx-mystery", { kind: "mystery-kind" }), batch("fx-conflict", { kind: "evaluation" })],
  };
}
const boundaryCatalogue = (extraWarnings = []) => {
  const fx = boundary();
  const ds = M.buildDataset({ records: fx.records, batches: fx.batches, reports: [], expectations: [], reviews: [], gates: [], probeSets: [] });
  // As the page adds what other readers found (app/02-core.js): a file that could not be read names no batch.
  ds.warnings.unshift(...extraWarnings);
  const streams = [{ batchId: "fx-progress-only", path: "runs/progress/fx-progress-only.jsonl", phase: "running", at: "2026-12-14T00:00:00.000Z" }];
  return { ds, c: D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams }) };
};

test("R01: a purpose no file states, a kind no reader knows, or files that disagree are never a tutor evaluation", () => {
  const { c } = boundaryCatalogue();
  const p = id => c.byId.get("premium/" + id).purpose;
  for (const [id, why] of [["fx-progress-only", "unstated"], ["fx-nokind", "unstated"], ["fx-mystery", "unrecognized"], ["fx-conflict", "conflict"]]) {
    assert.equal(p(id).cls, "unknown", id + " is not classed");
    assert.equal(p(id).unknown, why, id);
    assert.equal(D.purposeKey(c.byId.get("premium/" + id)), "unknown", id + " files under unknown purpose");
    assert.equal(c.byId.get("premium/" + id).eligibility.value, "unknown", id + ": eligibility stays the protocol's to decide");
  }
  assert.equal(p("fx-mystery").kind, "mystery-kind", "the unrecognised kind is kept as written");
  assert.deepEqual(p("fx-conflict").kinds, ["evaluation", "calibration"], "both statements are kept");
  // What a file does state still counts: an explicit evaluation, a calibration, a diagnostic gate.
  assert.equal(p("fx-pilot-1").cls, "evaluation");
  const full = D.catalogue({ dataset: dataset(), M, inst: null, sourceKind: "sample", plans: [], streams: [] });
  for (const b of S.batches) {
    const e = full.byId.get("premium/" + b.batchId);
    assert.equal(e.purpose.cls, b.gate === "diagnostic" ? "diagnostic" : M.isCalibrationKind(b.kind) ? "calibration" : "evaluation", b.batchId);
  }
  // The shared reader says the same: no default class.
  assert.equal(M.batchClass({ batchId: "x" }, null), "unknown");
  assert.equal(M.batchClass({ batchId: "x", kind: "mystery-kind" }, null), "unknown");
  assert.equal(M.batchClass({ batchId: "x", kind: "evaluation" }, null), "evaluation");
  assert.equal(M.batchClass({ batchId: "x", gate: "diagnostic" }, null), "diagnostic", "a diagnostic gate is stated, whatever the kind");
});

test("R02: a loading problem belongs to a dossier by the keys its reader wrote, never by matching text", () => {
  const broken = { code: "unreadable_file", detail: "runs/records/broken.json: Unexpected token" };
  const { ds, c } = boundaryCatalogue([broken]);
  const runsOf = id => ds.runs.filter(r => r.batchId === id);
  const of = id => D.warningsFor(c.byId.get("premium/" + id), ds.warnings, runsOf(id));
  const codes = ws => [...new Set(ws.map(w => w.code))].sort();
  // The readers write what each problem is about.
  assert.deepEqual(ds.warnings.find(w => w.code === "batch_records_absent" && w.detail === "fx-pilot-10").about, { batchIds: ["fx-pilot-10"] });
  assert.deepEqual(ds.warnings.find(w => w.code === "duplicate_run_differs").about, { batchIds: ["fx-pilot-3"], runIds: ["fx-r-12"] });
  assert.deepEqual(ds.warnings.find(w => w.code === "card_hash_conflict").about, { cards: [S.records.find(r => r.batchId === "synthetic-pilot-01").card.id + "@" + S.records.find(r => r.batchId === "synthetic-pilot-01").card.version] });
  // batch-1 is not batch-10, r-1 is not r-12: neither problem is fx-pilot-1's. The card version it shares is.
  const one = of("fx-pilot-1");
  assert.deepEqual(codes(one.own), []);
  assert.deepEqual(codes(one.shared), ["card_hash_conflict"]);
  assert.deepEqual(codes(one.unassigned), ["unreadable_file"], "a file no reader could place is said, not taken as no problem");
  assert.ok(one.elsewhere >= 2, "the other batches' problems are counted as theirs");
  assert.deepEqual(codes(of("fx-pilot-3").own), ["duplicate_run_differs"]);
  assert.deepEqual(codes(of("fx-pilot-3").shared), ["card_hash_conflict"]);
  assert.deepEqual(codes(of("fx-pilot-10").own), ["batch_records_absent"]);
  assert.deepEqual(codes(of("fx-pilot-10").shared), [], "no records, so no card of its own");
  const only = of("fx-progress-only");
  assert.deepEqual([only.own.length, only.shared.length, only.unassigned.length], [0, 0, 1]);
});

test("R03: the same calibration series and prior batches are relations, not a calibration dependency", () => {
  const { c } = boundaryCatalogue();
  const e = c.byId.get("premium/fx-pilot-1");
  assert.deepEqual(e.relations.map(r => r.kind).sort(), ["prior", "series"], "both relations are still shown as written");
  const link = D.calibrationLink(e);
  assert.equal(link.state, "unset", "no file states which calibration this evaluation depends on (P-6 not yet)");
  assert.deepEqual(link.notDependency.map(r => r.kind).sort(), ["prior", "series"]);
  const full = D.catalogue({ dataset: dataset(), M, inst: null, sourceKind: "sample", plans: [], streams: [] });
  assert.equal(D.calibrationLink(full.byId.get("premium/synthetic-calibration-16")).state, "self", "a calibration batch is its own");
  assert.equal(D.calibrationLink(full.byId.get("premium/synthetic-probes-g2-14")).state, "self", "a probe batch in a series is still itself, not linked");
});

// ---------- founder's pre-merge boundaries (after R01–R03) ----------
test("B1: one run id in two records that name different batches is a problem of both batches", () => {
  const copy = v => JSON.parse(JSON.stringify(v));
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
  const src = S.records.find(r => r.batchId === "synthetic-pilot-01");
  const first = Object.assign(copy(src), { batchId: "fx-a", runId: "fx-dup-1" }), second = Object.assign(copy(src), { batchId: "fx-b", runId: "fx-dup-1" });
  for (const order of [[first, second], [second, first]]) {
    const ds = M.buildDataset({ records: order, batches: [Object.assign(copy(base), { batchId: "fx-a" }), Object.assign(copy(base), { batchId: "fx-b" })],
      reports: [], expectations: [], reviews: [], gates: [], probeSets: [] });
    const w = ds.warnings.filter(x => x.code === "duplicate_run_differs");
    assert.equal(w.length, 1, "named once");
    assert.deepEqual([...w[0].about.batchIds].sort(), ["fx-a", "fx-b"], "both batches the copies name");
    const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams: [] });
    for (const id of ["fx-a", "fx-b"]) {
      const of = D.warningsFor(c.byId.get("premium/" + id), ds.warnings, ds.runs.filter(r => r.batchId === id));
      assert.ok(of.own.some(x => x.code === "duplicate_run_differs"), id + " hears of it, whichever copy was read first");
    }
  }
});

test("B2: a report's batch kind never settles batch and record kinds that disagree; an explicit diagnostic mark still holds", () => {
  const copy = v => JSON.parse(JSON.stringify(v));
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
  const src = S.records.find(r => r.batchId === "synthetic-pilot-01");
  const rep = S.reports.find(r => r.batchId === "synthetic-calibration-16");
  const build = (batchOver, recordKind, reportOver) => {
    const id = "fx-kind";
    const ds = M.buildDataset({ records: recordKind === undefined ? [] : [Object.assign(copy(src), { batchId: id, runId: "fx-k-1", batchKind: recordKind })],
      batches: [Object.assign(copy(base), { batchId: id }, batchOver)], reports: reportOver ? [Object.assign(copy(rep), { batchId: id }, reportOver)] : [],
      expectations: [], reviews: [], gates: [], probeSets: [] });
    return D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams: [] }).byId.get("premium/" + id);
  };
  // Batch and records disagree: a report that names one side does not pick it.
  let e = build({ kind: "evaluation" }, "calibration", { batchKind: "calibration", diagnostic: false, verdict: "PASS" });
  assert.deepEqual([e.purpose.cls, e.purpose.unknown], ["unknown", "conflict"]);
  assert.deepEqual([...e.purpose.kinds].sort(), ["calibration", "evaluation"]);
  // Batch and records agree, the report says otherwise: the files disagree.
  e = build({ kind: "evaluation" }, "evaluation", { batchKind: "calibration", diagnostic: false, verdict: "PASS" });
  assert.deepEqual([e.purpose.cls, e.purpose.unknown], ["unknown", "conflict"]);
  // All agree: the kind stands; a report that names no kind changes nothing.
  assert.equal(build({ kind: "calibration" }, "calibration", { batchKind: "calibration", diagnostic: false, verdict: "PASS" }).purpose.cls, "calibration");
  assert.equal(build({ kind: "evaluation" }, "evaluation", null).purpose.cls, "evaluation");
  // Only the report states a kind (no kind on the batch file, no records): that is a statement, and it is used.
  assert.equal(build({ kind: undefined }, undefined, { batchKind: "calibration", diagnostic: false, verdict: "PASS" }).purpose.cls, "calibration");
  // An explicit diagnostic mark, on the batch file or in the report, still makes it diagnostic, kinds disagreeing or not;
  // the disagreement is kept with it.
  e = build({ kind: "evaluation", gate: "diagnostic" }, "calibration", null);
  assert.equal(e.purpose.cls, "diagnostic");
  assert.equal(e.eligibility.value, "excluded");
  assert.deepEqual([...e.purpose.kinds].sort(), ["calibration", "evaluation"]);
  assert.equal(build({ kind: "evaluation" }, "calibration", { batchKind: "calibration-probe", diagnostic: true, verdict: "DIAGNOSTIC" }).purpose.cls, "diagnostic");
  // The shared reader: a report never overrides a batch that states another kind.
  assert.equal(M.batchClass({ batchId: "x", kind: "evaluation" }, { batchKind: "calibration" }), "unknown");
  assert.equal(M.batchClass({ batchId: "x" }, { batchKind: "calibration" }), "calibration");
  assert.equal(M.batchClass({ batchId: "x", kind: "calibration" }, { batchKind: "calibration" }), "calibration");
  assert.equal(M.batchClass({ batchId: "x", kind: "evaluation", gate: "diagnostic" }, { batchKind: "calibration" }), "diagnostic");
  assert.equal(M.batchClass({ batchId: "x", kind: "evaluation" }, { batchKind: "calibration", diagnostic: true }), "diagnostic");
});

// ---------- the desk (OBS-002 B-3) ----------
// The desk's lists are made from the catalogue's entries; each line names the dossier and the chapter it opens on.
const deskOf = (c, ds, over = {}) => D.desk({ entries: c.entries, dataset: ds, M, recent: 5, ...over });
const kindsOf = (desk, id) => desk.needs.filter(x => x.id === id).map(x => x.kind).sort();

test("desk: a stop, a plan not run, a running batch and an open progress file each land in their own list, opening the execution chapter", () => {
  const copy = v => JSON.parse(JSON.stringify(v));
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-01");
  const src = S.records.filter(r => r.batchId === "synthetic-pilot-01");
  const ds = M.buildDataset({ records: [Object.assign(copy(src[0]), { batchId: "fx-run", runId: "fx-run-1" })],
    batches: [Object.assign(copy(base), { batchId: "fx-run", status: "running" }), Object.assign(copy(base), { batchId: "fx-stop", status: "budget_stop" }),
      Object.assign(copy(base), { batchId: "fx-done", status: "complete", createdAt: "2025-01-02T00:00:00.000Z" })],
    reports: [], expectations: [], reviews: [], gates: [], probeSets: [] });
  const streams = [{ batchId: "fx-open", path: "runs/progress/fx-open.jsonl", phase: "open", at: "2026-12-14T00:00:00.000Z", last: "2026-12-14T00:05:00.000Z", done: 3, total: 10 },
    { batchId: "fx-halt", path: "runs/progress/fx-halt.jsonl", phase: "stopped", at: "2026-12-13T00:00:00.000Z", reason: "operator_stop" }];
  const plan = { path: "plans/fx-plan.json", plan: { batchId: "fx-plan", kind: "evaluation", counts: { jobs: 4 } } };
  const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [plan], streams });
  const desk = deskOf(c, ds);
  const need = (id, kind) => desk.needs.find(x => x.id === "premium/" + id && x.kind === kind);
  assert.deepEqual([need("fx-stop", "stopped").level, need("fx-stop", "stopped").ch, need("fx-stop", "stopped").value], ["crit", "execution", "budget_stop"]);
  assert.deepEqual([need("fx-halt", "stopped").from, need("fx-halt", "stopped").reason], ["progress", "operator_stop"], "a progress file's stop names its reason and its file");
  assert.deepEqual([need("fx-plan", "planned").level, need("fx-plan", "planned").ch], ["info", "execution"]);
  const run = id => desk.running.find(x => x.id === "premium/" + id);
  assert.deepEqual([run("fx-run").from, run("fx-run").value], ["batch", "running"], "the batch file says running");
  assert.deepEqual([run("fx-open").from, run("fx-open").done, run("fx-open").total, run("fx-open").last], ["progress", 3, 10, "2026-12-14T00:05:00.000Z"], "no end in the progress file, how far its last line says");
  assert.equal(desk.running.length, 2);
  // Most serious first.
  assert.deepEqual(desk.needs.map(x => x.level), [...desk.needs.map(x => x.level)].sort((a, b) => ["crit", "warn", "info"].indexOf(a) - ["crit", "warn", "info"].indexOf(b)));
  // Recent: what neither waits nor runs, newest first, with no date limit (a batch from 2025 still counts).
  assert.deepEqual(desk.recent.map(e => e.id), ["premium/fx-done"]);
  // The local helper running a batch puts it in Running, whatever an earlier file says.
  const live = deskOf(c, ds, { live: { batchId: "fx-done" } });
  assert.deepEqual(live.running.find(x => x.id === "premium/fx-done").from, "helper");
  assert.equal(live.recent.length, 0);
});

test("desk: conversations waiting for review are counted under the batch's own judge configuration, as its dossier counts them", () => {
  const copy = v => JSON.parse(JSON.stringify(v));
  const ds0 = dataset();
  const waiting = ds0.runs.filter(r => r.batchId === "synthetic-pilot-02").filter(r => M.runView(r, ds0.judgeVersions[0], null, ds0.supersededBy).state === "needs_review");
  assert.ok(waiting.length >= 3);
  // The same conversations in a batch of their own, scored under the folder's second judge configuration.
  const moved = waiting.map((r, i) => Object.assign(copy(r), { batchId: "fx-jv", runId: "fx-jv-" + i, scorings: r.scorings.map(s => Object.assign(copy(s), { judgeConfig: Object.assign(copy(s.judgeConfig), { version: ds0.judgeVersions[1] }) })) }));
  const ds = dataset({ records: [...S.records, ...moved], batches: [...S.batches, Object.assign(copy(S.batches.find(b => b.batchId === "synthetic-pilot-02")), { batchId: "fx-jv" })] });
  assert.equal(ds.judgeVersions[0], ds0.judgeVersions[0], "the folder's first configuration is not this batch's");
  const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "sample", plans: [], streams: [] });
  const desk = deskOf(c, ds);
  const own = id => { const runs = ds.runs.filter(r => r.batchId === id), v = D.batchJudgeVersions(runs)[0]; return D.premiumConclusion(runs.map(r => M.runView(r, v, ds.latestCard, ds.supersededBy)), M).all.needsReview; };
  const item = id => desk.needs.find(x => x.id === "premium/" + id && x.kind === "review");
  assert.equal(item("fx-jv").n, waiting.length, "counted under its own configuration (under the folder's it would be none)");
  assert.equal(item("fx-jv").n, own("fx-jv"));
  assert.deepEqual([item("fx-jv").ch, item("fx-jv").filter], ["evidence", { state: "needs_review" }], "it opens the evidence chapter on those conversations");
  for (const e of c.entries.filter(x => x.system === "premium" && x.has.records)) assert.equal(item(e.batchId) ? item(e.batchId).n : 0, own(e.batchId), e.batchId);
});

test("desk: a calibration's content review waits as its report and review file say; a diagnostic batch's never does", () => {
  const items = machines => ({ verdict: "PENDING_REVIEW", runs: [{ runId: "r1", reviewItems: machines.map((m, i) => ({ itemId: "i" + i, machine: m })) }] });
  assert.deepEqual(D.reviewWaiting({ verdict: "PENDING_REVIEW", humanReviewPending: true, runs: [] }, null), { state: "flag", n: null });
  assert.equal(D.reviewWaiting({ verdict: "PASS", humanReviewPending: false, runs: [] }, null), null);
  assert.deepEqual(D.reviewWaiting(items(["needs_review", "auto_fail", "auto_pass"]), null), { state: "nofile", n: 2 });
  const open = { status: "open", items: [{ recordId: "r1", itemId: "i0", decision: "pass" }] };
  assert.deepEqual(D.reviewWaiting(items(["needs_review", "needs_review", "auto_fail"]), open), { state: "open", n: 1 }, "decided and machine-settled items are not pending");
  assert.deepEqual(D.reviewWaiting(items(["needs_review"]), { status: "open", items: [{ recordId: "r1", itemId: "i0", decision: "fail" }] }), { state: "open", n: 0 }, "a review not marked complete still waits");
  assert.equal(D.reviewWaiting(items(["needs_review"]), { status: "complete", items: [] }), null);
  assert.equal(D.reviewWaiting({ verdict: "CANNOT_CHECK" }, null), null);
  const ds = dataset(), c = full(), desk = deskOf(c, ds);
  for (const e of c.entries.filter(x => x.system === "premium" && x.purpose.cls === "diagnostic")) assert.deepEqual(kindsOf(desk, e.id).filter(k => k === "calib-review"), [], e.id);
  const cal = desk.needs.filter(x => x.kind === "calib-review");
  assert.ok(cal.length >= 2 && cal.every(x => x.ch === "reliability"));
});

test("desk: reading problems are this evaluation's own exactly as its dossier places them; those that name nothing are said once", () => {
  const broken = { code: "unreadable_file", detail: "runs/records/broken.json: Unexpected token" };
  for (const { ds, c } of [boundaryCatalogue([broken]), { ds: dataset(), c: D.catalogue({ dataset: dataset(), M, inst: inst(), sourceKind: "sample", plans: plans(), streams: streams() }) }]) {
    const warnings = [...ds.warnings, ...(c.entries.some(e => e.system !== "premium") ? inst().warnings : [])];
    const desk = D.desk({ entries: c.entries, dataset: { ...ds, warnings }, M });
    let unassigned = null;
    for (const e of c.entries) {
      const W = D.warningsFor(e, warnings, e.batchId ? ds.runs.filter(r => r.batchId === e.batchId) : []);
      const mine = new Set(W.own.map(w => w.code + " " + w.detail)).size;
      const item = desk.needs.find(x => x.id === e.id && x.kind === "problems");
      assert.equal(item ? item.n : 0, mine, e.id);
      if (item) assert.equal(item.ch, "reliability");
      unassigned ??= W.unassigned.length;
      assert.equal(W.unassigned.length, unassigned);
    }
    assert.equal(desk.unplaced, unassigned ?? 0);
  }
  // batch-1 is not batch-10, r-1 is not r-12.
  const { ds, c } = boundaryCatalogue([broken]);
  const desk = deskOf(c, ds);
  assert.deepEqual(kindsOf(desk, "premium/fx-pilot-1").filter(k => k === "problems"), []);
  assert.equal(desk.needs.find(x => x.id === "premium/fx-pilot-3" && x.kind === "problems").n, 1);
  assert.equal(desk.unplaced, 1);
});

test("laid out by time, a day's set keeps its systems together; by system, one system at a time; the desk lays out as the catalogue does", () => {
  const c = full();
  const rank = e => D.SYSTEMS.indexOf(e.system), day = e => D.dayOf(e.at), pos = new Map(c.entries.map((e, i) => [e.id, i]));
  const same = list => assert.deepEqual(list.map(e => e.id).sort(), c.entries.map(e => e.id).sort(), "nothing added or dropped");
  // By time (the default): newest day first; within a day one system's entries together in the systems' order, each
  // in the catalogue's own order (newest first).
  const t = D.arrange(c.entries, "time");
  same(t);
  assert.ok(t.every((e, i) => i === 0 || (() => { const p = t[i - 1];
    return day(p) > day(e) || (day(p) === day(e) && (rank(p) < rank(e) || (rank(p) === rank(e) && pos.get(p.id) < pos.get(e.id)))); })()), "day, then system, then as given");
  const days = new Map();
  for (const e of t) days.set(day(e), [...(days.get(day(e)) || []), e.system]);
  assert.ok([...days.values()].every(xs => xs.every((x, i) => i === 0 || x === xs[i - 1] || !xs.slice(0, i).includes(x))), "within a day each system comes once");
  assert.ok([...days.values()].some(xs => new Set(xs).size > 1), "the sample has a day with several systems");
  assert.notDeepEqual(t.map(e => e.id), c.entries.map(e => e.id), "and the plain order would interleave them");
  // By system: each system together, in the systems' order, each in the catalogue's own order.
  const s = D.arrange(c.entries, "system");
  same(s);
  assert.ok(s.every((e, i) => i === 0 || rank(s[i - 1]) <= rank(e)));
  for (const k of D.SYSTEMS) assert.deepEqual(s.filter(e => e.system === k).map(e => e.id), c.entries.filter(e => e.system === k).map(e => e.id), k + ": its own order kept");
  assert.notEqual(D.arrange(c.entries, "time"), c.entries, "a copy, never the catalogue's own list");
  assert.equal(D.dayOf(null), -1);
  assert.equal(D.dayOf("not a time"), -1);
  // The desk: heaviest first; within a weight what was found in a tutor's answers, then newest day first, a day's systems
  // together, newest first.
  const desk = deskOf(c, dataset()), L = { crit: 0, warn: 1, info: 2 }, F = x => (x.found ? 0 : 1);
  assert.ok(desk.needs.some(F) && !desk.needs.every(F), "the sample has both");
  assert.ok(desk.needs.every((x, i) => i === 0 || (() => { const p = desk.needs[i - 1];
    return L[p.level] < L[x.level] || (L[p.level] === L[x.level] && F(p) < F(x)) || (L[p.level] === L[x.level] && F(p) === F(x) && (D.dayOf(p.at) > D.dayOf(x.at) || (D.dayOf(p.at) === D.dayOf(x.at)
      && (D.SYSTEMS.indexOf(p.system) < D.SYSTEMS.indexOf(x.system) || (p.system === x.system && String(p.at || "") >= String(x.at || "")))))); })()),
  "heaviest first, then what was found, then by day, system and time");
  // The newest few are chosen by time and only then laid out.
  const newest = c.entries.filter(e => desk.recent.some(r => r.id === e.id));
  assert.equal(newest.length, desk.recent.length);
  assert.deepEqual(desk.recent.map(e => e.id), D.arrange(newest, "time").map(e => e.id));
  assert.notDeepEqual(desk.recent.map(e => e.id), newest.map(e => e.id), "the sample's newest few would interleave");
});

test("desk: built from the files alone, the same whatever the input order, and fast on 5,000 batches", () => {
  const a = deskOf(full(), dataset()), b = D.desk({ entries: full().entries, dataset: dataset({ records: [...S.records].reverse(), batches: [...S.batches].reverse() }), M });
  assert.deepEqual(JSON.stringify(a), JSON.stringify(b));
  for (const x of [...a.needs, ...a.running]) assert.ok(D.CHAPTERS.includes(x.ch || "execution"));
  assert.ok(a.recent.length <= 5);
  const copy = v => JSON.parse(JSON.stringify(v));
  const base = S.batches.find(b => b.batchId === "synthetic-pilot-01"), src = S.records.find(r => r.batchId === "synthetic-pilot-01");
  const batches = [], records = [];
  for (let i = 0; i < 5000; i++) {
    batches.push(Object.assign(copy(base), { batchId: "fx-many-" + i, status: i % 50 === 0 ? "budget_stop" : "complete", createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString() }));
    records.push(Object.assign(copy(src), { batchId: "fx-many-" + i, runId: "fx-many-r-" + i }));
  }
  const ds = M.buildDataset({ records, batches, reports: [], expectations: [], reviews: [], gates: [], probeSets: [] });
  const c = D.catalogue({ dataset: ds, M, inst: null, sourceKind: "folder", plans: [], streams: [] });
  const t0 = performance.now();
  const desk = deskOf(c, ds);
  const ms = performance.now() - t0;
  assert.equal(desk.needs.filter(x => x.kind === "stopped").length, 100);
  assert.ok(ms < 1500, `desk over 5,000 batches in ${Math.round(ms)} ms`);
});

test("a day in a filter is the viewer's own: a batch begun late in the evening in London is the next day's in Shanghai", () => {
  // The process has one time zone, so the same moment is asked in a child with another.
  const ask = zone => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e",
    "await import(process.argv[1]); const D = globalThis.ObservatoryDossier, at = '2026-11-30T20:30:00.000Z', e = { id: 'a', at, search: '', models: [], system: 'premium', purpose: {}, status: {} };"
    + "console.log(JSON.stringify([D.localDay(at), D.select([e], { from: '2026-12-01' }).length, D.select([e], { to: '2026-11-30' }).length, D.localDay(null), D.localDay('not a time')]))",
    new URL("./dossier.js", import.meta.url).href], { env: { ...process.env, TZ: zone }, encoding: "utf8" }));
  assert.deepEqual(ask("Europe/London"), ["2026-11-30", 0, 1, "", ""]);
  assert.deepEqual(ask("Asia/Shanghai"), ["2026-12-01", 1, 0, "", ""]);
});

// ---------- a partner's own results (cycle 8) ----------
const { ownResults } = await import("./own-results.mjs");
const ownCatalogue = (files = ownResults(IS)) => {
  const { order, warnings } = I.arrange(files.map(f => I.read(f.value, f.path).item));
  return D.catalogue({ dataset: null, M, inst: { order, rows: I.register(order), warnings }, sourceKind: "folder", plans: [], streams: [] });
};

test("a run Core named with a UUID goes by its tutor and version; the id stays where it is looked up, and two alike are told apart", () => {
  const c = ownCatalogue(), te = c.entries.filter(e => e.system === "tutor-eval"), th = c.entries.filter(e => e.system === "tutor-health");
  assert.deepEqual(te.map(e => e.title), ["v20", "v19", "v18", "v17"].map(v => "production · prompt " + v));
  assert.deepEqual(th.map(e => e.title), ["v18", "v17"].map(v => "production · prompt " + v), "a report goes by the tutor it is about");
  assert.ok(te.every(e => e.named && /^[0-9a-f]{8}-/u.test(e.runId)), "the run's own id is kept");
  assert.deepEqual(D.select(c.entries, { q: te[0].runId }).map(e => e.id), [te[0].id], "and found");
  const twice = ownResults(IS, ["v18"]).concat(ownResults(IS, ["v20"])); twice.at(-1).value.tutor.promptVersion = "v18";
  assert.deepEqual(ownCatalogue(twice).entries.filter(e => e.system === "tutor-eval").map(e => e.title).sort(), ["production · prompt v18 · 0d5b7c1e", "production · prompt v18 · 4cac1e16"]);
  assert.ok(full().entries.filter(e => e.system === "tutor-eval").every(e => !e.named && e.title === e.runId), "a run someone named keeps its name");
});

test("desk: what was found in a tutor's answers waits even when every run was scored, and a run without a judge is not called a failure", () => {
  const needs = deskOf(ownCatalogue(), dataset()).needs;
  assert.equal(needs.length, 3, JSON.stringify(needs));
  assert.deepEqual([needs[0].kind, needs[0].found, needs[0].leaks, needs[0].ch], ["found", 12, 12, "conclusion"], "the leaks first, and straight to the answers");
  assert.deepEqual(needs.slice(1).map(n => [n.kind, n.n, n.of, n.ch, n.whys.map(w => w.why).join()]).sort(), [["errors", 1, 13, "reliability", "thin"], ["errors", 13, 13, "reliability", "tutor,nojudge"]]);
});
