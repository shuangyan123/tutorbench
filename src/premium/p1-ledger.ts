import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hash } from "./cards.js";
import { dollars, pilotTransportFailure, sumUsd, type Call, type CallJournal, type JournaledCall, type Request } from "./provider.js";
import { invalid } from "./schema.js";
import { safeJson } from "./store.js";

interface SavedCall {
  n: number;
  sample: string;
  reserved: string;
  result: string | null;
  recoveryOf: number | null;
}
interface BatchState { identity: string; startedAt: string; budgetUsd: number }

// 持久化预留先于派发。未知在途调用保留全额预留并阻塞续跑。
export class P1Ledger implements CallJournal {
  private readonly db: DatabaseSync;
  private readonly guard: string;
  private readonly saved: SavedCall[];
  readonly startedAt: string;
  readonly spentUsd: number;
  private sample = "";

  constructor(root: string, identity: string, budgetUsd: number, resume: boolean, topUp: boolean) {
    this.guard = join(root, ".inflight-p1");
    const file = join(root, ".p1.sqlite");
    if (existsSync(file) !== resume || (topUp && !resume)) invalid("pilot.p1_resume");
    if (existsSync(this.guard)) invalid("pilot.p1_unreconciled_inflight");
    writeFileSync(this.guard, "p1", { flag: "wx", mode: 0o600, flush: true });
    let db: DatabaseSync | undefined;
    try {
      this.db = db = new DatabaseSync(file);
      db.exec(`PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS metadata (n INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS calls (
          n INTEGER PRIMARY KEY, sample TEXT NOT NULL, reserved TEXT NOT NULL, result TEXT,
          recoveryOf INTEGER REFERENCES calls(n)
        );
        CREATE TABLE IF NOT EXISTS stops (n INTEGER PRIMARY KEY, body TEXT NOT NULL);`);
      const states = db.prepare("SELECT body FROM metadata ORDER BY n").all();
      const state: BatchState = states.length ? JSON.parse(String(states.at(-1)!.body)) : {
        identity, startedAt: new Date().toISOString(), budgetUsd,
      };
      if (resume !== !!states.length || state.identity !== identity) invalid("pilot.p1_resume_identity");
      if (budgetUsd < state.budgetUsd || topUp !== (budgetUsd > state.budgetUsd)) invalid("pilot.p1_top_up");
      this.startedAt = state.startedAt;
      this.saved = db.prepare("SELECT * FROM calls ORDER BY n").all() as unknown as SavedCall[];
      if (this.saved.some((entry, i) => entry.n !== i + 1 || entry.result === null))
        invalid("pilot.p1_unreconciled_inflight");
      const spent = sumUsd(this.saved.map(row => this.result(row).call.usd));
      if (spent === null) invalid("pilot.p1_unknown_cost");
      this.spentUsd = spent;
      if (!resume || topUp)
        db.prepare("INSERT INTO metadata(body) VALUES (?)").run(safeJson({ ...state, budgetUsd }));
    } catch (error) {
      try { db?.close(); } finally { rmSync(this.guard); }
      throw error;
    }
  }
  close() {
    try { this.db.close(); } finally { rmSync(this.guard); }
  }
  select(sample: string) { this.sample = sample; }
  get priorCallCount() { return this.saved.length; }
  private result(row: SavedCall): JournaledCall {
    const value: JournaledCall = JSON.parse(row.result!);
    const reserve: Call = JSON.parse(row.reserved);
    const { call, reply } = value;
    if (call.n !== row.n || reserve.n !== row.n || call.requestHash !== reserve.requestHash ||
        call.role !== "judge" || call.model !== reserve.model || (call.error === null) !== !!reply ||
        call.usd === null || call.usd < 0 || dollars(call.usd) !== call.usd ||
        (reply && (typeof reply.text !== "string" || hash(reply.text) !== call.responseTextSha256)))
      invalid("pilot.p1_ledger_entry");
    return value;
  }
  read(n: number, req: Request) {
    const row = this.saved[n - 1];
    if (!row) return undefined;
    const entry = this.result(row);
    if (row.sample !== this.sample || entry.call.requestHash !== hash(JSON.stringify(req)))
      invalid("pilot.p1_ledger_request");
    return entry;
  }
  reserve(call: Call, recoveryOf?: number) {
    this.db.prepare("INSERT INTO calls(n,sample,reserved,recoveryOf) VALUES (?,?,?,?)")
      .run(call.n, this.sample, safeJson(call), recoveryOf ?? null);
  }
  settle(entry: JournaledCall) {
    const updated = this.db.prepare("UPDATE calls SET result=? WHERE n=? AND result IS NULL")
      .run(safeJson(entry), entry.call.n);
    if (updated.changes !== 1) invalid("pilot.p1_ledger_settle");
  }
  canRecover(n: number) {
    const last = this.saved[n - 1];
    if (!last || last.recoveryOf !== null ||
        (n !== this.saved.length && this.saved[n]?.recoveryOf !== n)) return false;
    const { call } = this.result(last);
    return call.error !== null && pilotTransportFailure(call.error);
  }
  stop(evidence: object) {
    return this.db.prepare("INSERT INTO stops(body) VALUES (?)").run(safeJson(evidence)).lastInsertRowid;
  }
}
