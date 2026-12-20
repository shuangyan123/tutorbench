import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { batchSpec, checkBindings, jobs, type BatchInputs } from "./batch.js";
import { hash } from "./cards.js";
import { compiledInputs } from "./evaluation-spec.js";
import { originals } from "./evidence-authorization.js";
import { studentPrompt } from "./student.js";
import { openLedger } from "./plan-ledger.js";
import { sensitive } from "./provider.js";
import { choices, id, invalid, list, nullable, obj, shape, str, unique, type Reader } from "./schema.js";
import { rejectDuplicates } from "./spec-reader.js";

const pin: Reader<string> = (v, f) => /^sha256:[a-f0-9]{64}$/u.test(str(v, f)) ? String(v) : invalid(f);
const read = shape({
  schema: choices("tutorbench.research-record"), schemaVersion: choices("0.1"),
  evaluationId: str, question: str, design: choices("single", "paired", "descriptive"),
  batches: list(shape({ batchId: id, sourceSha256: pin, calibration: nullable(shape({ batchId: id, batchSha256: pin })) })),
});

export function readResearchRecord(source: string) {
  if (Buffer.byteLength(source) > 256 * 1024 || Buffer.from(source).toString() !== source) invalid("source");
  const value: unknown = JSON.parse(source);
  rejectDuplicates(source);
  const record = read(value, "record");
  const { evaluationId, question, batches, design } = record;
  if (!/^eval-[a-f0-9]{32}$/u.test(evaluationId) || [...question].length > 500 ||
      sensitive(source) || sensitive(JSON.stringify(record))) invalid("record");
  if (batches.length > 16 || (design === "single" ? batches.length !== 1 :
      design === "paired" ? batches.length !== 2 : batches.length < 2)) invalid("design");
  const ids = unique([evaluationId, ...batches.map(b => b.batchId)], "batchId");
  unique(batches.map(b => b.sourceSha256), "sourceSha256");
  for (const { calibration } of batches)
    if (calibration && ids.includes(calibration.batchId)) invalid("calibration");
  return record;
}

type Link = ReturnType<typeof read>["batches"][number];

// 只承认同一只读快照中的绑定。校准可更换批次名和用途，不能扩大材料和适用范围。
function verify(db: DatabaseSync | null, out: string, inputs: BatchInputs, batchId: string, calibrationPin?: string) {
  if (!db) return "unknown";
  const row = db.prepare("SELECT body FROM batches WHERE id=? AND length(CAST(body AS BLOB))<=262144").get(batchId);
  if (!row || typeof row.body !== "string") return "unknown";
  const batch = obj(JSON.parse(row.body), "batch");
  if (typeof batch.gitCommit !== "string" || !/^[0-9a-f]{40,64}$/u.test(batch.gitCommit)) return "unknown";
  const config = { ...inputs.config };
  if (calibrationPin) {
    const dir = join(out, "batches"), file = join(dir, batchId + ".json");
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return "unknown";
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > 262145) return "unknown";
    const bytes = readFileSync(file);
    if (!bytes.equals(Buffer.from(row.body + "\n")) || hash(row.body + "\n") !== calibrationPin ||
        batch.status !== "complete" || batch.mockTapeHash !== undefined || batch.gate !== undefined ||
        obj(batch.runs, "runs").unscored !== batch.planned) return "mismatch";
    config.kind = "calibration";
    config.batchId = batchId;
    config.purpose = str(batch.purpose, "purpose");
  }
  const execution = { ...inputs, config, gitCommit: batch.gitCommit };
  const prepared = batchSpec(execution);
  // Runner 将 servingIdentity 更新为观测值。配置值由 configuredServingIdentity 和批次绑定共同核验。
  for (const [key, value] of Object.entries(prepared.spec))
    if (key !== "servingIdentity" && JSON.stringify(batch[key]) !== JSON.stringify(value)) return "mismatch";
  const binding = db.prepare("SELECT identity FROM bindings WHERE key=?");
  let matches = true;
  checkBindings(execution, prepared, [], (key, value) => {
    if (binding.get(key)?.identity !== value) matches = false;
  });
  if (!matches) return "mismatch";
  if (calibrationPin) {
    // 复用 B6 的提交归属和大小限制；这里不授予外发或评分资格。
    const records = originals(db, batchId);
    if (records.size !== prepared.spec.planned) return "mismatch";
    for (const job of jobs(execution)) {
      const r = records.get(job.runId);
      if (!r || r.schema !== "tutorbench.premium-run-record" || r.batchKind !== "calibration" ||
          r.status !== "unscored" || r.code.gitCommit !== execution.gitCommit ||
          r.card.id !== job.asset.card.id || r.card.version !== job.asset.card.version ||
          r.card.contentHash !== job.asset.contentHash || r.card.rulesVersion !== job.asset.rulesVersion ||
          r.card.lang !== job.lang || r.repeat.index !== job.repeatIndex || r.tutor.id !== job.tutor.id ||
          r.student.id !== config.student.id || r.student.pinnedVersion !== config.student.pinnedVersion ||
          r.student.promptHash !== hash(studentPrompt(job.asset, job.lang))) return "mismatch";
    }
  }
  return "verified";
}

function inspect(root: string, out: string, db: DatabaseSync | null, question: string, link: Link) {
  const { batchId, calibration } = link;
  const result = { batchId, spec: "unknown", batch: "unknown", calibration: calibration ? "unknown" : "unlinked" };
  try {
    const inputs = compiledInputs(root, link.sourceSha256);
    if (inputs.config.batchId !== batchId || inputs.config.purpose !== question) return { ...result, spec: "mismatch" };
    result.spec = "verified";
    result.batch = verify(db, out, inputs, batchId);
    if (calibration && result.batch !== "mismatch")
      result.calibration = verify(db, out, inputs, calibration.batchId, calibration.batchSha256);
  } catch {
    // 缺少可复核的材料或旧账本字段时保留未知，不向页面返回本机异常。
  }
  return result;
}

export function researchRecord(root: string, out: string, source: string) {
  let record;
  try { record = readResearchRecord(source); } catch { return null; }
  const db = openLedger(out);
  try {
    db?.exec("BEGIN");
    return { schemaVersion: record.schemaVersion, evaluationId: record.evaluationId, recordSha256: hash(source),
      batches: record.batches.map(link => inspect(root, out, db, record.question, link)), qualification: "unknown" };
  } finally { db?.close(); }
}
