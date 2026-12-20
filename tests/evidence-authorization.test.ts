import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, linkSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { hash } from "../src/premium/cards.js";
import { runBatch } from "../src/premium/batch.js";
import { Store } from "../src/premium/store.js";
import { fixture as replayFixture } from "./premium-fixture.js";
import { evidenceAuthorization } from "../src/premium/evidence-authorization.js";
import type { RunRecord } from "../src/premium/runner.js";

const out = "runs/quick", batchId = "r05-offline", base = "examples/premium";
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "r05-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, out), ledger = join(dir, ".premium.sqlite");
  cpSync(base, join(root, base), { recursive: true });
  const config = join(root, "quick.json");
  writeFileSync(config, JSON.stringify({ ...read(base + "/config.json"), batchId, purpose: "R05 fixture" }));
  const run = spawnSync(process.execPath, ["--import", "./scripts/test-network-guard.mjs",
    "dist/src/cli/premium.js", "run", "--config", config, "--cards", base + "/cards",
    "--tape", base + "/tape.json", "--out", dir], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const batchFile = join(dir, "batches", batchId + ".json");
  const batch = read(batchFile);
  const files = readdirSync(join(dir, "records")).sort().map(f => join(dir, "records", f));
  const records: RunRecord[] = files.map(read);
  assert.equal(records.length, 2);
  const source = (b = batch, rows = records) => hash(JSON.stringify([b, rows]));
  const body = { out, batchId, sourceSha256: source() };
  const authorize = (patch = {}) => evidenceAuthorization(root, { ...body, ...patch });
  const deny = (code: string, patch = {}) => assert.deepEqual(authorize(patch), {
    schema: "tutorbench.evidence-authorization", schemaVersion: "0.1", status: "denied",
    code, maxTier: null, profile: null, visibility: null, sourceSha256: null,
  });
  const sql = (command: string, ...args: string[]) => {
    const db = new DatabaseSync(ledger);
    try { db.prepare(command).run(...args); } finally { db.close(); }
  };
  return { root, dir, ledger, files, batchFile, batch, records, source, body, authorize, deny, sql };
}

test("read-only authorization covers the exact exported batch and every record, never a subset or metadata alone", t => {
  const { dir, ledger, files, batch, records, source, body, authorize, deny } = fixture(t);
  const snapshot = () => [readdirSync(dir), ...[ledger, ...files].map(p => readFileSync(p))];
  const before = snapshot();
  assert.deepEqual(authorize(), { schema: "tutorbench.evidence-authorization", schemaVersion: "0.1",
    status: "authorized", code: "verified", maxTier: "case", profile: "synthetic-tiles",
    visibility: "synthetic", sourceSha256: body.sourceSha256 });
  const changed = structuredClone(records);
  changed[0]!.attempts[0]!.transcript[0]!.text = "unapproved synthetic text";
  for (const sourceSha256 of [source(batch, changed), source(batch, records.slice(1)),
    source(batch, [...records, records[0]!]), source({ ...batch, mode: "live_evaluation" })])
    deny("source_mismatch", { sourceSha256 });
  for (const patch of [{ sourceSha256: "fake" }, { batchId: "../other" }, { out: "runs/../private" },
    { out: "C:/private" }, { out: "/tmp" }, { out: "runs\\quick" }, { records }, { maxTier: "case" }])
    assert.equal(authorize(patch), null);
  deny("ledger_unverified", { batchId: "unknown" });
  assert.deepEqual(snapshot(), before);
  const link = join(dir, "linked-ledger");
  linkSync(ledger, link);
  deny("ledger_unverified");
  rmSync(link);
  const journal = ledger + "-wal";
  writeFileSync(journal, "");
  deny("ledger_unverified");
  rmSync(journal);
  writeFileSync(files[0]!, "{}");
  deny("record_unverified");
  rmSync(files[0]!);
  deny("record_unverified");
  rmSync(ledger);
  deny("ledger_unverified");
  assert.ok(!readdirSync(dir).includes(".premium.sqlite"));
});

test("even matching ledger, JSON and request hashes cannot authorize substituted dialogue or scoring", t => {
  const { files, records, source, deny, sql } = fixture(t);
  const r = records[0]!;
  const forge = () => {
    const text = JSON.stringify(r);
    sql("UPDATE originals SET body=? WHERE id=?", text, r.runId);
    writeFileSync(files[0]!, text + "\n");
    deny("record_unverified", { sourceSha256: source() });
  };
  const original = r.transcript[0]!.text;
  r.transcript[0]!.text = r.attempts[0]!.transcript[0]!.text = "synthetic unauthorized private material";
  forge();
  r.transcript[0]!.text = r.attempts[0]!.transcript[0]!.text = original;
  r.scorings.length = 0;
  forge();
});

test("refuse private or online manifests, unbound materials, orphaned commits and appended scores", t => {
  const { root, batch, batchFile, source, deny, sql, records, authorize } = fixture(t);
  const setBatch = (b: object) => {
    sql("UPDATE batches SET body=? WHERE id=?", JSON.stringify(b), batchId);
    writeFileSync(batchFile, JSON.stringify(b) + "\n");
  };
  for (const patch of [{ mode: "live_evaluation" }, { kind: "calibration" }, { status: "running" }]) {
    const b = { ...batch, ...patch };
    setBatch(b);
    deny("ledger_unverified", { sourceSha256: source(b) });
  }
  const privateBatch = { ...batch, tapeHash: hash("private tape") };
  setBatch(privateBatch);
  deny("record_unverified", { sourceSha256: source(privateBatch) });
  setBatch(batch);
  assert.equal(authorize()?.status, "authorized");
  const tape = join(root, base, "tape.json");
  writeFileSync(tape, "{}");
  deny("material_unverified");
  cpSync(base + "/tape.json", tape);
  const card = "card/synthetic-tiles/1.0.0";
  sql("UPDATE bindings SET identity=? WHERE key=?", hash("changed"), card);
  deny("material_unverified");
  sql("UPDATE bindings SET identity=? WHERE key=?", records[0]!.card.contentHash, card);
  assert.equal(authorize()?.status, "authorized");
  sql("DELETE FROM bindings WHERE key=?", "batch/" + batchId);
  deny("material_unverified");
  sql("INSERT INTO scores VALUES (?,1,'{}')", records[0]!.runId);
  deny("ledger_unverified");
  sql("DELETE FROM scores");
  sql("DELETE FROM run_owners");
  deny("ledger_unverified");
});

const oldCommit = "3460253847039634cd535d71a409f8c00a867bf7";
const newCommit = "cf34a7f44caa2963051d5b97ca95d8dd52858e8a";

// 模拟旧写入器，只在临时库首次 INSERT 前序列化。下方固定指纹来自 34602538 原版 Runner。
class LegacyWriter extends Store {
  override insert(r: RunRecord, owner?: Parameters<Store["insert"]>[1]) {
    const { comparison, ...legacy } = r;
    assert.equal(comparison?.actual, "offline_replay");
    super.insert(legacy, owner);
  }
}

function versioned(t: TestContext, gitCommit: string, Writer: typeof Store, interrupt = false) {
  const root = mkdtempSync(join(tmpdir(), "b6-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(base, join(root, base), { recursive: true });
  const dir = join(root, out);
  const { e } = replayFixture();
  const inputs = { ...e, gitCommit, now: () => "2026-01-01T00:00:00.000Z" };
  const store = new Writer(dir);
  const id = inputs.config.batchId;
  try {
    if (interrupt) {
      let started = 0;
      assert.throws(() => runBatch(store, { ...inputs, provider: job => {
        if (++started === 2) throw new Error("fixture stop");
        return e.provider(job);
      } }), /fixture stop/u);
      assert.equal(store.records(id).length, 1);
    } else runBatch(store, inputs);
  } finally { store.close(); }
  const snapshot = () => [read(join(dir, "batches", id + ".json")),
    readdirSync(join(dir, "records")).sort().map(file => read(join(dir, "records", file)))];
  const authorize = () => evidenceAuthorization(root, { out, batchId: id, sourceSha256: hash(JSON.stringify(snapshot())) });
  return { dir, inputs, snapshot, authorize };
}

test("B6 legacy replay matches the original Runner fingerprint without rewriting the historical snapshot", t => {
  const { dir, snapshot, authorize } = versioned(t, oldCommit, LegacyWriter);
  const before = snapshot();
  // 只有此跨运行测试指纹排除墙钟差异。授权请求始终覆盖原始 calledAt。
  assert.equal(hash(JSON.stringify(before, (k, v) => k === "calledAt" ? null : v)),
    "sha256:c7e5ec6083df3d95532050f5b86ce6e866b52079ac41efd70bdab39118c3ea2a");
  const ledger = join(dir, ".premium.sqlite");
  const bytes = readFileSync(ledger);
  assert.equal(authorize()?.code, "verified");
  assert.deepEqual(readFileSync(ledger), bytes);
  assert.deepEqual(snapshot(), before);
  assert.equal(versioned(t, newCommit, Store).authorize()?.code, "verified");
  assert.equal(versioned(t, "a".repeat(40), LegacyWriter).authorize()?.code, "record_unverified");
  assert.equal(versioned(t, oldCommit, Store).authorize()?.code, "record_unverified");
});

test("B6 rejects removal, replacement or addition of comparison even with matching publications and digest", t => {
  for (const attack of ["strip", "inject", "legacy-text"]) {
    const { dir, snapshot, authorize } = attack !== "strip" ? versioned(t, oldCommit, LegacyWriter) : versioned(t, newCommit, Store);
    const [, rows] = snapshot();
    const db = new DatabaseSync(join(dir, ".premium.sqlite"));
    try {
      for (const row of rows) {
        if (attack === "strip") delete row.comparison;
        if (attack === "inject") row.comparison = null;
        if (attack === "legacy-text") row.transcript[0].text = "synthetic substitution";
        const text = JSON.stringify(row);
        db.prepare("UPDATE originals SET body=? WHERE id=?").run(text, row.runId);
        writeFileSync(join(dir, "records", row.runId + ".json"), text + "\n");
      }
    } finally { db.close(); }
    assert.equal(authorize()?.code, "record_unverified");
  }
  const { records, files, sql, deny, source } = fixture(t);
  const r = records[0]!;
  assert.ok(r.comparison);
  r.comparison.trackHash = hash("substitution");
  const text = JSON.stringify(r);
  sql("UPDATE originals SET body=? WHERE id=?", text, r.runId);
  writeFileSync(files[0]!, text + "\n");
  deny("record_unverified", { sourceSha256: source() });
});

test("B6 resume preserves commit binding and rejects mixed writers even under one declared commit", t => {
  for (const [commit, First, Next, expected] of [
    [oldCommit, LegacyWriter, LegacyWriter, "verified"],
    [newCommit, Store, Store, "verified"],
    [oldCommit, LegacyWriter, Store, "record_unverified"],
    [newCommit, Store, LegacyWriter, "record_unverified"],
  ] as const) {
    const { dir, inputs, authorize, snapshot } = versioned(t, commit, First, true);
    const store = new Next(dir);
    const gitCommit = commit === oldCommit ? newCommit : oldCommit;
    try {
      assert.throws(() => runBatch(store, { ...inputs, gitCommit }), /drift: batch/u);
      assert.equal(store.records(inputs.config.batchId).length, 1);
      assert.equal(runBatch(store, inputs).status, "complete");
    } finally { store.close(); }
    const [, rows] = snapshot();
    assert.equal(rows.length, 2);
    assert.equal(rows.filter((r: object) => Object.hasOwn(r, "comparison")).length, Number(First === Store) + Number(Next === Store));
    assert.equal(authorize()?.code, expected);
  }
});
