import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { batchSpec, budgetStop, checkBindings, jobs, totals } from "./batch.js";
import { batchCache } from "./cache-summary.js";
import { hash, loadCards } from "./cards.js";
import { configHash } from "./materials.js";
import { exists, openLedger } from "./plan-ledger.js";
import { configSchema, dollars, Session } from "./provider.js";
import { replayProvider } from "./replay.js";
import { runJob, type RunRecord } from "./runner.js";
import { id, invalid, obj, shape, str } from "./schema.js";
import { readSpec } from "./spec-reader.js";
import { safeJson } from "./store.js";

const envelope = { schema: "tutorbench.evidence-authorization", schemaVersion: "0.1" } as const;
const request = shape({ out: str, batchId: id, sourceSha256: str });
// Helper 在本机同步核验。读取前限制整批大小，避免超大账本耗尽内存。
const maxRecordBytes = 32 * 1024 * 1024;
const profile = "synthetic-tiles";
// 与研究上下文 0.1 使用同一份已审查 B5 登记。不能从请求或批次中选择材料目录。
const registrationPin = "sha256:ad482276b47757d6f4ac9898bed249bff76a6ff7f9abb9898144bc654afdefb0";

function check(ok: unknown): asserts ok {
  if (!ok) invalid("evidence");
}

function file(root: string, path: string) {
  let current = root;
  for (const part of path.split("/")) {
    current = join(current, part);
    const stat = lstatSync(current);
    check(!stat.isSymbolicLink() && (stat.isDirectory() || (stat.isFile() && stat.nlink === 1)));
  }
  return current;
}

function reviewed(root: string, name: string, pin: string) {
  const text = readFileSync(file(root, "examples/premium/" + name), "utf8");
  check(configHash(text) === pin);
  return text;
}

function timestamp(value: unknown) {
  check(typeof value === "string" && new Date(value).toISOString() === value);
  return value;
}

function materials(root: string, batch: Record<string, unknown>, db: DatabaseSync) {
  const spec = readSpec(reviewed(root, "evaluation-spec.v0.1.json", registrationPin));
  const { configSha256, tapeSha256, lockSha256 } = spec.materials;
  check(spec.materials.profile === profile && spec.materials.judgePrompts === "fixture");
  const base = configSchema(JSON.parse(reviewed(root, "config.json", configSha256)), "config");
  const tape: unknown = JSON.parse(reviewed(root, "tape.json", tapeSha256));
  reviewed(root, "cards/cards.lock.json", lockSha256);
  for (const name of ["rules.en.md", "rules.zh-CN.md", "synthetic-tiles/card.json",
    "synthetic-tiles/student.en.md", "synthetic-tiles/student.zh-CN.md"]) file(root, "examples/premium/cards/" + name);
  const assets = loadCards(join(root, "examples/premium/cards"));
  check(assets.length === 1 && assets[0]!.contentHash === spec.cases[0]!.contentHash);
  const { batchId, purpose, languages, repeats, budgetUsd, reserveUsd, hardCapUsd, gitCommit } = batch;
  check(typeof gitCommit === "string" && /^[a-f0-9]{40}$/u.test(gitCommit));
  const config = configSchema({ ...base, batchId, purpose, languages, repeats, budgetUsd, reserveUsd, hardCapUsd }, "config");
  const inputs = { config, assets, tapeHash: tapeSha256, gitCommit };
  const prepared = batchSpec(inputs);
  check(prepared.spec.planned === batch.planned && prepared.spec.planned <= 100000);
  const binding = db.prepare("SELECT identity FROM bindings WHERE key=?");
  checkBindings(inputs, prepared, [], (key, value) => check(binding.get(key)?.identity === value));
  return { inputs, tape, manifest: prepared.spec };
}

function published(root: string, path: string, value: unknown) {
  const pathOnDisk = file(root, path);
  const expected = safeJson(value) + "\n";
  check(lstatSync(pathOnDisk).size === Buffer.byteLength(expected) && readFileSync(pathOnDisk, "utf8") === expected);
}

// 一次只读事务内核对原始提交和归属。不把独立重评拼接为原始回放。
function originals(db: DatabaseSync, batchId: string) {
  const size = db.prepare("SELECT sum(length(CAST(body AS BLOB))) AS bytes FROM originals WHERE batch=?").get(batchId);
  check(size && typeof size.bytes === "number" && size.bytes > 0 && size.bytes <= maxRecordBytes);
  const rows = db.prepare(`SELECT o.id,o.body,m.logical,i.batch AS owner FROM originals o
    LEFT JOIN run_owners m ON m.run=o.id LEFT JOIN invocations i ON i.id=m.invocation
    WHERE o.batch=? ORDER BY o.id`).all(batchId);
  const counts = db.prepare("SELECT i.committed, count(m.run) AS actual FROM invocations i " +
    "LEFT JOIN run_owners m ON i.id=m.invocation WHERE i.batch=? GROUP BY i.id").all(batchId);
  check(counts.every(c => c.committed === c.actual) &&
    counts.reduce((n, c) => n + Number(c.actual), 0) === rows.length);
  const scores = db.prepare("SELECT 1 FROM scores WHERE run=? LIMIT 1");
  const records = new Map<string, RunRecord>();
  for (const row of rows) {
    check(typeof row.id === "string" && row.id === row.logical && row.owner === batchId && !scores.get(row.id));
    const r: RunRecord = JSON.parse(String(row.body));
    check(r.runId === row.id && r.batchId === batchId && safeJson(r) === row.body && !records.has(row.id));
    records.set(row.id, r);
  }
  return records;
}

function verifyReplay(out: string, batch: Record<string, unknown>, records: Map<string, RunRecord>,
  { inputs, tape, manifest }: ReturnType<typeof materials>) {
  check(records.size === manifest.planned);
  const { config } = inputs;
  let spent = 0;
  for (const job of jobs(inputs)) {
    const record = records.get(job.runId);
    check(record && record.status === "scored");
    const session = new Session(replayProvider(tape, job), config.prices, dollars(config.budgetUsd - spent)!,
      config.reserveUsd, config.maxOfflineAttempts);
    const expected = runJob(config, job, session, inputs.gitCommit, timestamp(record.createdAt));
    // 调用时刻来自原始账本。其余字段（包括失败尝试、嵌套评分和对话）必须由回放逐字复现。
    for (const [i, call] of expected.calls.entries()) call.calledAt = timestamp(record.calls[i]?.calledAt);
    check(safeJson(expected) === safeJson(record));
    published(out, "records/" + job.runId + ".json", record);
    const cost = totals([record]).spentUsd;
    check(cost !== null);
    spent = dollars(spent + cost) ?? invalid("cost");
  }
  const all = [...records.values()];
  const { spentUsd, ...counts } = totals(all);
  check(spent === spentUsd && !budgetStop(config, spentUsd));
  const expected = { ...manifest, servingIdentity: "unknown", createdAt: timestamp(batch.createdAt),
    budgetHistory: [], reconciledUsd: {}, spentUsd, cache: batchCache(all), budgetStopReason: null,
    hardCapReached: false, status: "complete", runs: { planned: manifest.planned, ...counts } };
  check(safeJson(expected) === safeJson(batch));
  published(out, "batches/" + config.batchId + ".json", batch);
  return hash(safeJson([batch, all]));
}

export function evidenceAuthorization(checkout: string, body: unknown) {
  let input;
  try {
    input = request(body, "");
    check(input.out.startsWith("runs/") && input.out.length <= 1000 && /^sha256:[a-f0-9]{64}$/u.test(input.sourceSha256));
    for (const part of input.out.split("/")) id(part, "out");
  } catch { return null; }
  const { batchId, sourceSha256 } = input;
  let code = "ledger_unverified";
  try {
    const root = realpathSync(checkout);
    const out = file(root, input.out);
    file(out, ".premium.sqlite");
    check(!exists(join(out, ".inflight-" + batchId)));
    const db = openLedger(out);
    check(db);
    try {
      db.exec("PRAGMA trusted_schema=OFF; BEGIN");
      const raw = db.prepare("SELECT body FROM batches WHERE id=? AND length(CAST(body AS BLOB))<=?")
        .get(batchId, 256 * 1024)?.body;
      const batch = obj(JSON.parse(String(raw)), "batch");
      check(batch.batchId === batchId && safeJson(batch) === raw && batch.status === "complete");
      check(batch.mode === "offline_replay" && batch.kind === "evaluation");
      const records = originals(db, batchId);
      code = "material_unverified";
      const registration = materials(root, batch, db);
      code = "record_unverified";
      const digest = verifyReplay(out, batch, records, registration);
      code = "source_mismatch";
      check(digest === sourceSha256);
      return { ...envelope, status: "authorized", code: "verified", maxTier: "case",
        profile, visibility: "synthetic", sourceSha256: digest };
    } finally { db.close(); }
  } catch {
    return { ...envelope, status: "denied", code, maxTier: null, profile: null, visibility: null, sourceSha256: null };
  }
}
