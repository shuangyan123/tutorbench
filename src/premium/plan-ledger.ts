import { closeSync, lstatSync, openSync, readFileSync, readSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sharedSpend, totals, type BatchInputs } from "./batch.js";
import { hash } from "./cards.js";
import { dollars } from "./provider.js";
import type { RunRecord } from "./runner.js";

export const exists = (path: string) => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

function snapshot(root: string, batchId: string) {
  const file = join(root, ".premium.sqlite");
  const bindings = new Map<string, string>(), records = new Map<string, RunRecord>();
  const batches: Record<string, unknown>[] = [];
  const rows = { bindings, records, batches };
  // WAL 即便只读也可能创建 -shm。只接受 Store 默认的回滚日志格式。
  if (["-journal", "-wal", "-shm"].some(suffix => exists(file + suffix))) throw new Error();
  if (!exists(file)) return { ...rows, snapshotIdentity: null };
  if (!lstatSync(file).isFile()) throw new Error();
  const header = Buffer.alloc(20), fd = openSync(file, "r");
  try {
    if (readSync(fd, header) !== 20 || header[18] !== 1 || header[19] !== 1) throw new Error();
  } finally { closeSync(fd); }
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec("BEGIN");
    for (const row of db.prepare("SELECT key,identity FROM bindings ORDER BY key").all())
      bindings.set(String(row.key), String(row.identity));
    for (const row of db.prepare("SELECT id,body FROM batches ORDER BY id").all()) {
      const b = JSON.parse(String(row.body));
      if (b.status !== undefined && !["running", "complete", "budget_stop", "actual_over_budget", "unknown_cost",
          "model_version_drift", "output_limit_exceeded", "provider_error"].includes(b.status)) throw new Error();
      if (b.batchId !== row.id || b.schema !== "tutorbench.premium-batch" || !bindings.has("batch/" + row.id) ||
          (b.spentUsd !== null && (typeof b.spentUsd !== "number" || b.spentUsd < 0 || dollars(b.spentUsd) !== b.spentUsd))) throw new Error();
      batches.push(b);
    }
    const scores = db.prepare("SELECT body FROM scores WHERE run=? ORDER BY n");
    for (const row of db.prepare("SELECT id,body FROM originals WHERE batch=? ORDER BY id").all(batchId)) {
      const r: RunRecord = JSON.parse(String(row.body));
      if (r.schema !== "tutorbench.premium-run-record" || r.runId !== row.id || r.batchId !== batchId ||
          !r.attempts.length || !["scored","unscored","error","student_invalid","needs_review"].includes(r.status)) throw new Error();
      for (const score of scores.all(r.runId)) r.scorings.push(JSON.parse(String(score.body)));
      records.set(r.runId, r);
    }
    db.exec("COMMIT");
    return { ...rows, snapshotIdentity: hash(JSON.stringify([[...bindings], batches, [...records]])) };
  } finally { db.close(); }
}

export function inspectLedger(root: string, e: BatchInputs) {
  const { batchId } = e.config;
  const { batches, records, bindings, snapshotIdentity } = snapshot(root, batchId);
  const batch = batches.find(b => b.batchId === batchId);
  const spentUsd = totals([...records.values()]).spentUsd;
  if (batch ? batch.spentUsd !== spentUsd : records.size || bindings.has("batch/" + batchId)) throw new Error();
  const group = { batchId, diagnosticBudgetId: e.diagnosticBudgetId, calibrationSeries: e.series?.id };
  const sharedSpentUsd = e.diagnosticBudgetId || e.series ? sharedSpend({ batches: () => batches }, group, spentUsd) : null;
  const path = join(root, ".inflight-" + batchId);
  const inflight = exists(path) ? readFileSync(path, "utf8") : null;
  return { bindings, batches, records, batch, inflight,
    ledger: { status: snapshotIdentity ? "read_only" as const : "absent" as const, snapshotIdentity,
      batchStatus: batch?.status == null ? null : String(batch.status), spentUsd, sharedSpentUsd } };
}
