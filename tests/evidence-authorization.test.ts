import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, linkSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { hash } from "../src/premium/cards.js";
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
