// Tests for quick find and the import summary (locate.js). Every record here is synthetic.
import assert from "node:assert/strict";
import test from "node:test";

await import("./model.js");
await import("./locate.js");
await import("./sample/sample-data.js");
const M = globalThis.PremiumDashboardModel;
const L = globalThis.ObservatoryLocate;
const S = globalThis.PREMIUM_SAMPLE;

const dataset = () => M.buildDataset({ records: S.records, batches: S.batches, reports: S.reports, expectations: S.expectations, reviews: S.reviews, gates: S.gates, probeSets: S.probes });
const index = (over = {}) => L.buildIndex({ dataset: dataset(), model: M, ...over });
const names = g => g.items.map(x => x.name);
const group = (res, kind) => res.groups.find(g => g.kind === kind);

test("parseFind: words are normalised; a pasted Observatory address is read for its run, else its batch", () => {
  assert.deepEqual(L.parseFind("  Synthetic-PILOT-02 ").terms, ["synthetic-pilot-02"]);
  assert.deepEqual(L.parseFind("atlas  zh").terms, ["atlas", "zh"]);
  assert.equal(L.parseFind("   ").empty, true);
  const run = L.parseFind("file:///x/index.html#runs?batch=synthetic-pilot-02&run=run-abc%2D1");
  assert.deepEqual(run.link, { kind: "run", value: "run-abc-1" });
  assert.deepEqual(run.terms, ["run-abc-1"]);
  assert.deepEqual(L.parseFind("#checks?batch=synthetic-pilot-02").link, { kind: "batch", value: "synthetic-pilot-02" });
  // Full-width letters typed from a Chinese keyboard match their ASCII form.
  assert.deepEqual(L.parseFind("ｓｙｎｔｈｅｔｉｃ").terms, ["synthetic"]);
});

test("find: a batch id finds that batch first, with its class, records and cards, whatever the page's filters are", () => {
  const res = L.find(index(), "synthetic-pilot-02");
  const b = group(res, "batch");
  assert.equal(b.items[0].name, "synthetic-pilot-02");
  assert.equal(b.items[0].rank, 0);
  assert.equal(b.exact, 1);
  const recs = S.records.filter(r => r.batchId === "synthetic-pilot-02");
  assert.equal(b.items[0].records, recs.length);
  assert.equal(b.items[0].cards.length, new Set(recs.map(r => r.card.id)).size);
  assert.equal(b.items[0].cls, "evaluation");
  // A batch name never lists the batch's runs: runs match on their own id only.
  assert.equal(group(res, "run"), undefined);
});

test("find: a part of a name matches by its start, then anywhere inside; several words must all match", () => {
  const ix = index();
  const pilots = group(L.find(ix, "synthetic-pilot"), "batch");
  assert.ok(pilots.total >= 2);
  assert.ok(pilots.items.every(x => x.name.startsWith("synthetic-pilot")));
  assert.ok(pilots.items.every(x => x.rank === 1));
  const inner = group(L.find(ix, "pilot-02"), "batch");
  assert.deepEqual(names(inner), ["synthetic-pilot-02"]);
  assert.equal(inner.items[0].rank, 2);
  assert.equal(L.find(ix, "pilot zzz").total, 0);
});

test("find: a run id, its start or the id without run-, opens that one run", () => {
  const ix = index(), r = S.records.find(x => x.batchId === "synthetic-pilot-02");
  const exact = group(L.find(ix, r.runId), "run");
  assert.equal(exact.total, 1);
  assert.equal(exact.items[0].runId, r.runId);
  assert.equal(exact.items[0].batchId, "synthetic-pilot-02");
  const bare = r.runId.replace(/^run-/u, "");
  assert.equal(group(L.find(ix, bare), "run").items[0].runId, r.runId);
  assert.equal(group(L.find(ix, r.runId.slice(0, -2)), "run").items[0].rank, 1);
  // A pasted address finds the run it names.
  assert.equal(group(L.find(ix, "#runs?batch=x&run=" + encodeURIComponent(r.runId)), "run").items[0].runId, r.runId);
});

test("find: a tutor is listed once per version and a card once per version, each saying how many versions there are", () => {
  const d = dataset(), ix = L.buildIndex({ dataset: d, model: M });
  const label = S.records[0].tutor.label;
  const tutors = ix.filter(e => e.kind === "tutor" && e.name === label);
  const versions = new Set(d.runs.filter(r => !r.probe && (r.tutor.label || r.tutor.id) === label).map(r => M.versionKey(r)));
  assert.equal(tutors.length, versions.size);
  assert.ok(tutors.every(e => e.data.versions === versions.size));
  const cardIds = [...new Set(d.runs.map(r => r.card.id))];
  for (const id of cardIds) {
    const cards = ix.filter(e => e.kind === "card" && e.name === id);
    const v = new Set(d.runs.filter(r => r.card.id === id).map(r => r.card.version));
    assert.equal(cards.length, v.size);
    assert.equal(cards.filter(e => e.data.latest).length, 1);
  }
  // A tutor's model name finds it too, as a weaker match than its own name.
  const m = S.records.find(r => r.tutor.requestedModel);
  if (m) {
    const hit = group(L.find(ix, m.tutor.requestedModel), "tutor");
    assert.ok(hit.items.some(x => x.models.includes(m.tutor.requestedModel)));
  }
});

test("find: two files holding the same batch are both named, with whether their content is the same", () => {
  const copies = new Map([["synthetic-pilot-02", [{ root: "a/runs/", path: "a/runs/batches/synthetic-pilot-02.json", same: true },
    { root: "b/runs/", path: "b/runs/batches/synthetic-pilot-02.json", same: false }]]]);
  const b = group(L.find(index({ copies }), "synthetic-pilot-02"), "batch").items[0];
  assert.equal(b.root, "a/runs/");
  assert.deepEqual(b.copies, [{ root: "b/runs/", path: "b/runs/batches/synthetic-pilot-02.json", same: false }]);
});

test("find: other-evaluation files, plans and progress files are found by their names and paths", () => {
  const inst = [{ kind: "result", path: "other/tutor-eval-1.json", runId: "te-run-7", tutor: { label: "Atlas", key: "atlas" }, dataset: { id: "ds", version: "1" } }];
  const plans = [{ path: "w/plan-next.json", plan: { batchId: "next-batch" }, source: "file" }];
  const streams = [{ path: "w/progress.jsonl", batchId: "next-batch" }];
  const ix = L.buildIndex({ inst, plans, streams });
  assert.equal(group(L.find(ix, "te-run-7"), "instrument").items[0].plate, 1);
  assert.equal(group(L.find(ix, "tutor-eval-1"), "instrument").items[0].path, "other/tutor-eval-1.json");
  const r = L.find(ix, "next-batch");
  assert.deepEqual(r.groups.map(g => g.kind), ["plan", "stream"]);
});

test("find: every progress file is its own result, with its index, how many files share its batch and whether its plan is loaded", () => {
  const plans = [{ path: "w/plan-a.json", plan: { batchId: "batch-a" }, source: "file" }];
  const streams = [{ path: "one/progress/batch-a.jsonl", batchId: "batch-a" }, { path: "two/progress/batch-a.jsonl", batchId: "batch-a" },
    { path: "two/progress/orphan.jsonl", batchId: "orphan" }];
  const ix = L.buildIndex({ plans, streams });
  const a = group(L.find(ix, "batch-a"), "stream");
  assert.deepEqual(a.items.map(x => [x.index, x.path, x.files, x.hasPlan]), [[0, "one/progress/batch-a.jsonl", 2, true], [1, "two/progress/batch-a.jsonl", 2, true]]);
  const o = group(L.find(ix, "orphan"), "stream").items[0];
  assert.deepEqual([o.index, o.files, o.hasPlan], [2, 1, false]);
  // The second file of a batch is found by its own path.
  assert.deepEqual(group(L.find(ix, "two batch-a"), "stream").items.map(x => x.index), [1]);
});

test("find: groups keep a fixed order, show their first few and say how many there are; nothing for an empty query", () => {
  const res = L.find(index(), "synthetic", { limit: 3 });
  const order = res.groups.map(g => L.KINDS.indexOf(g.kind));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  for (const g of res.groups) assert.ok(g.items.length <= 3 && g.total >= g.items.length);
  assert.equal(res.total, res.groups.reduce((n, g) => n + g.total, 0));
  assert.equal(L.find(index(), "  ").total, 0);
});

test("unreadMatches: a name that is only in files the page did not read is pointed to, read files are not", () => {
  const intake = { files: [
    { path: "x/runs/records/run-1.json", cls: "read" },
    { path: "x/old/runs/records/run-old-9.json", cls: "skipped", reason: "nested-copy" },
    { path: "x/notes-run-old.txt", cls: "skipped", reason: "not-json" },
    { path: "x/broken-run-old.json", cls: "invalid", reason: "not-json" }] };
  assert.deepEqual(L.unreadMatches(intake, "run-old").map(f => f.path), ["x/old/runs/records/run-old-9.json", "x/notes-run-old.txt", "x/broken-run-old.json"]);
  assert.deepEqual(L.unreadMatches(intake, "run-old 9").map(f => f.path), ["x/old/runs/records/run-old-9.json"]);
  assert.deepEqual(L.unreadMatches(intake, "run-1"), []);
  assert.deepEqual(L.unreadMatches(null, "x"), []);
});

test("skipReason: a database, an older copy inside a runs folder, unknown JSON and other files are told apart", () => {
  assert.equal(L.skipReason("a/ledger.premium.sqlite", false), "database");
  assert.equal(L.skipReason("a/p1.sqlite-wal", false), "database");
  assert.equal(L.skipReason("a/x.db", true), "database");
  assert.equal(L.skipReason("a/runs/old/runs/records/r.json", true), "nested-copy");
  assert.equal(L.skipReason("a/settings.json", false), "json-unknown");
  assert.equal(L.skipReason("a/log.jsonl", false), "jsonl-unknown");
  assert.equal(L.skipReason("a/README.md", false), "not-json");
  assert.equal(L.skipReason("a/Makefile", false), "not-json");
});

test("tally: every file in one class, read files per evaluation system and never added across systems", () => {
  const files = [
    ...Array.from({ length: 3 }, (_, i) => ({ path: "r/records/" + i + ".json", cls: "read", system: "premium", what: "record" })),
    { path: "r/batches/b.json", cls: "read", system: "premium", what: "batch" },
    { path: "r/index.jsonl", cls: "read", system: "premium", what: "index" },
    { path: "o/te.json", cls: "read", system: "tutor-eval", what: "corpus-result" },
    { path: "o/te2.json", cls: "read", system: "tutor-eval", what: "result" },
    { path: "o/h.json", cls: "read", system: "tutor-health", what: "health-report" },
    { path: "README.md", cls: "skipped", reason: "not-json" },
    { path: "a.csv", cls: "skipped", reason: "not-json" },
    { path: "b.csv", cls: "skipped", reason: "not-json" },
    { path: "x.sqlite", cls: "skipped", reason: "database" },
    { path: "bad.json", cls: "invalid", reason: "not-json" },
    { path: "r2/records/0.json", cls: "duplicate" },
    { path: "r2/batches/b.json", cls: "conflict" }];
  const t = L.tally(files);
  assert.equal(t.total, files.length);
  assert.deepEqual(t.byClass, { read: 8, skipped: 4, invalid: 1, duplicate: 1, conflict: 1 });
  assert.equal(Object.values(t.byClass).reduce((a, b) => a + b, 0), t.total);
  assert.deepEqual(t.systems.map(s => [s.system, s.files]), [["premium", 5], ["tutor-eval", 2], ["tutor-health", 1]]);
  assert.deepEqual(t.systems[0].what, [{ what: "record", n: 3 }, { what: "batch", n: 1 }, { what: "index", n: 1 }]);
  assert.deepEqual(t.systems[1].what, [{ what: "result", n: 1 }, { what: "corpus-result", n: 1 }]);
  assert.deepEqual(t.reasons, [{ reason: "not-json", n: 3 }, { reason: "database", n: 1 }]);
  assert.deepEqual(t.extensions, [{ ext: ".csv", n: 2 }, { ext: ".md", n: 1 }]);
  // A folder of other evaluations only: nothing premium, and it is not empty.
  const other = L.tally([{ path: "o/te.json", cls: "read", system: "tutor-eval", what: "corpus-result" }, { path: "README.md", cls: "skipped", reason: "not-json" }]);
  assert.deepEqual(other.systems.map(s => s.system), ["tutor-eval"]);
  assert.equal(other.byClass.read, 1);
  assert.deepEqual(L.tally([]).byClass, { read: 0, skipped: 0, invalid: 0, duplicate: 0, conflict: 0 });
});
