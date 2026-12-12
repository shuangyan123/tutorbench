import { randomUUID } from "node:crypto";
import { appendFileSync, closeSync, lstatSync, mkdirSync, openSync, readSync } from "node:fs";
import { join } from "node:path";
import { amount, choices, id, integer, invalid, nullable, optional, positive, shape, str, type Reader } from "./schema.js";
import { safeJson } from "./store.js";

const run: Reader<string> = (v,f) => /^run-[a-f0-9]{64}$/u.test(str(v,f)) ? String(v) : invalid(f);
const stamp: Reader<string> = (v,f) => new Date(str(v,f)).toISOString() === v ? String(v) : invalid(f);
const uuid: Reader<string> = (v,f) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u.test(str(v,f)) ? String(v) : invalid(f);
const common = {
  schema: choices("tutorbench.premium-progress"), schemaVersion: (v: unknown): 1 => v === 1 ? 1 : invalid("version"),
  at: stamp, batchId: id, invocationId: uuid, seq: positive, jobsDone: integer, jobsTotal: positive,
  spentUsd: nullable(amount), sharedSpentUsd: optional(nullable(amount)),
};
const job = { logicalRunId: run, runId: run, restartOf: optional(run) };
const read = {
  batch_start: shape({ ...common, event: choices("batch_start") }),
  job_start: shape({ ...common, ...job, event: choices("job_start") }),
  job_end: shape({ ...common, ...job, event: choices("job_end"),
    status: choices("scored","unscored","error","student_invalid","needs_review") }),
  batch_stop: shape({ ...common, event: choices("batch_stop"), reason: choices("operator_stop","budget_stop",
    "actual_over_budget","unknown_cost","model_version_drift","provider_error","output_limit_exceeded") }),
  batch_end: shape({ ...common, event: choices("batch_end"), status: choices("complete") }),
};
type OptionalProps<T> = T extends object ? {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K]
} & { [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K],undefined> } : never;
export type PremiumProgressEvent = OptionalProps<ReturnType<(typeof read)[keyof typeof read]>>;

export function isPremiumProgressEvent(value: unknown): value is PremiumProgressEvent {
  try {
    if (!value || typeof value !== "object" || !("event" in value) ||
        typeof value.event !== "string" || !Object.hasOwn(read,value.event)) return false;
    const row = read[value.event as keyof typeof read](value,"progress");
    if (row.jobsDone > row.jobsTotal || (row.seq === 1) !== (row.event === "batch_start")) return false;
    if ("runId" in row && ((row.logicalRunId !== row.runId) !== !!row.restartOf || row.runId === row.restartOf)) return false;
    if (row.event === "batch_end") return row.jobsDone === row.jobsTotal;
    if (row.event === "job_start" || (row.event === "batch_stop" && row.reason === "operator_stop"))
      return row.jobsDone < row.jobsTotal;
    return true;
  } catch { return false; }
}

type ProgressSnapshot = Pick<PremiumProgressEvent,"jobsDone" | "spentUsd" | "sharedSpentUsd">;
// 账本读出的状态在序列化前由同一运行时契约校验。
type Position = { logicalRunId: string; runId: string; restartOf?: string };
type Event = { event: "batch_start" } | { event: "batch_stop"; reason: unknown } |
  { event: "batch_end"; status: "complete" } | (Position & ({ event: "job_start" } | { event: "job_end"; status: string }));

// 只写旁路。即使写到半行，下次也先隔开残行，不覆盖或重放任何已有事件。
function append(root: string, batch: string, line: string) {
  const dir = join(root,"progress"), path = join(dir,batch + ".jsonl");
  mkdirSync(dir,{ recursive:true, mode:0o700 });
  if (!lstatSync(dir).isDirectory()) throw new Error();
  const stat = lstatSync(path,{ throwIfNoEntry:false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error();
  if (stat?.size) {
    const fd = openSync(path,"r"), last = Buffer.alloc(1);
    try {
      if (readSync(fd,last,0,1,stat.size - 1) !== 1) throw new Error();
      if (last[0] !== 10) line = "\n" + line;
    } finally { closeSync(fd); }
  }
  appendFileSync(path,line + "\n",{ encoding:"utf8",mode:0o600 });
}

export function workbench(root: string, batchId: string, jobsTotal: number, snapshot: () => ProgressSnapshot) {
  const batch = id(batchId,"batch"), invocationId = randomUUID();
  let seq = 0;
  return {
    // 标记由操作者管理。权限错误不可当作“文件不存在”并继续派发。
    stopRequested: () => !!lstatSync(join(root,"stop",batch),{ throwIfNoEntry:false }),
    emit(event: Event) {
      try {
        const row = { schema:"tutorbench.premium-progress",schemaVersion:1,at:new Date().toISOString(),
          batchId:batch,invocationId,seq:++seq,jobsTotal,...snapshot(),...event };
        if (!isPremiumProgressEvent(row)) throw new Error();
        append(root,batch,safeJson(row));
      } catch {
        console.error("Premium progress unavailable. Check the ledger before resuming.");
      }
    },
  };
}
