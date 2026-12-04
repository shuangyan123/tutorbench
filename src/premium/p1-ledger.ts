import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hash } from "./cards.js";
import { dollars, pilotTransportFailure, sumUsd, type Call, type CallJournal, type JournaledCall, type Request } from "./provider.js";
import { id, invalid, positive, shape, str, type Reader } from "./schema.js";
import { safeJson } from "./store.js";
import { p1FileDigest, p1R1Call, type P1R1 } from "./p1-r1.js";
import { transportDisposition, transportRecoveryDelay } from "./evaluation-transport.js";

interface SavedCall {
  n: number;
  sample: string;
  reserved: string;
  result: string | null;
  recoveryOf: number | null;
}
interface BatchState { identity: string; startedAt: string; budgetUsd: number }

export type P1RecoveryPermit = NonNullable<Call["operatorRecovery"]>;
const digest: Reader<string> = (value, field) =>
  /^sha256:[0-9a-f]{64}$/u.test(str(value, field)) ? String(value) : invalid(field);
export const readP1RecoveryPermit: Reader<P1RecoveryPermit> = shape({
  taskId: (v, f) => /^pq01-p1-recover-[0-9a-f]{32}$/u.test(id(v, f)) ? String(v) : invalid(f),
  terminalCall: positive, requestHash: digest, ledgerSha256: digest,
});

// 持久化预留先于派发。未知在途调用保留全额预留并阻塞续跑。
export class P1Ledger implements CallJournal {
  private readonly db: DatabaseSync;
  private readonly guard: string;
  private readonly saved: SavedCall[];
  readonly startedAt: string;
  readonly spentUsd: number;
  private sample = "";
  private reject: ((text: string, call: number) => { file: string; sha256: string } | undefined) | undefined;
  private readonly root: string;

  constructor(root: string, identity: string, budgetUsd: number, resume: boolean, topUp: boolean,
    private readonly permit?: P1RecoveryPermit, private readonly r1?: P1R1,
    private readonly fault?: { ledgerSha256: string; inheritedR1Sha256: string }) {
    this.root = root;
    this.guard = join(root, ".inflight-p1");
    const file = join(root, ".p1.sqlite");
    if (existsSync(file) !== resume || (topUp && !resume)) invalid("pilot.p1_resume");
    if (existsSync(this.guard)) invalid("pilot.p1_unreconciled_inflight");
    writeFileSync(this.guard, "p1", { flag: "wx", mode: 0o600, flush: true });
    let db: DatabaseSync | undefined;
    try {
      if (fault && (!resume || topUp || permit || r1 || budgetUsd !== 22 || p1FileDigest(file) !== fault.ledgerSha256))
        invalid("pilot.p1_ft_snapshot");
      if (r1 && (!resume || topUp || permit || budgetUsd !== 22 || p1FileDigest(file) !== r1.ledgerSha256))
        invalid("pilot.p1_r1_snapshot");
      if (permit && (!resume || topUp || budgetUsd !== 5 ||
          "sha256:" + createHash("sha256").update(readFileSync(file)).digest("hex") !== permit.ledgerSha256))
        invalid("pilot.p1_recovery_snapshot");
      this.db = db = new DatabaseSync(file);
      db.exec(`PRAGMA synchronous=FULL;
        PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS metadata (n INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS calls (
          n INTEGER PRIMARY KEY, sample TEXT NOT NULL, reserved TEXT NOT NULL, result TEXT,
          recoveryOf INTEGER REFERENCES calls(n)
        );
        CREATE TABLE IF NOT EXISTS stops (n INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS authorizations (task TEXT PRIMARY KEY, body TEXT NOT NULL);`);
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
      if (fault) {
        const last = this.saved.at(-1);
        if (this.saved.length !== 34 || !last || last.recoveryOf !== null) invalid("pilot.p1_ft_snapshot");
        const call = this.result(last).call;
        const previous = this.result(this.saved[32]!).call;
        if (call.model !== "minimax" || call.error !== "provider_error" || call.transportDiagnostic !== "tls_handshake" ||
            call.transportCause !== "ECONNRESET" || call.usage !== null || !call.costEstimated || call.usd !== call.reservedUsd ||
            previous.model !== "mistral" || previous.error !== null || this.saved[32]!.sample !== last.sample ||
            previous.transportRecovery?.originalCall !== 32 || previous.transportRecovery.contractSha256 !== fault.inheritedR1Sha256)
          invalid("pilot.p1_ft_target");
      }
      if (r1) {
        const row = this.saved.at(-1);
        const initial = this.saved[p1R1Call - 2];
        if (this.saved.length !== p1R1Call || !row || !initial || row.sample !== r1.sample ||
            initial.sample !== row.sample || row.recoveryOf !== null || initial.recoveryOf !== null ||
            spent !== r1.occupiedUsd) invalid("pilot.p1_r1_target");
        const last = this.result(row), first = this.result(initial);
        if (last.call.error !== "http_520" || last.call.usage !== null || last.reply || !last.transport ||
            last.transport.retryable || last.call.model !== "mistral" || !last.call.costEstimated ||
            last.call.usd !== r1.reservedUsd || last.call.reservedUsd !== r1.reservedUsd ||
            last.call.requestHash !== r1.requestHash || last.call.wireSha256 !== r1.wireSha256 ||
            first.call.model !== "mistral" || first.call.wireSha256 === r1.wireSha256 ||
            !first.reply || !JSON.parse(initial.result!).isolatedResponse)
          invalid("pilot.p1_r1_target");
      }
      if (permit) {
        const last = this.saved.at(-1);
        const parent = last?.recoveryOf && this.saved[last.recoveryOf - 1];
        if (!last || !parent || parent.recoveryOf !== null || last.n !== permit.terminalCall ||
            parent.sample !== last.sample || this.result(last).call.model !== "mistral" ||
            this.result(last).call.requestHash !== permit.requestHash ||
            this.result(parent).call.requestHash !== permit.requestHash ||
            !this.transportFailed(last) || !this.transportFailed(parent) ||
            this.saved.some(row => this.result(row).call.operatorRecovery?.taskId === permit.taskId))
          invalid("pilot.p1_recovery_target");
      }
      if (!resume || topUp)
        db.prepare("INSERT INTO metadata(body) VALUES (?)").run(safeJson({ ...state, budgetUsd }));
    } catch (error) {
      try { db?.close(); } finally { rmSync(this.guard); }
      throw error;
    }
  }
  authorize(record: { taskId: string; grantSha256: string; claimSha256: string; r1Sha256?: string; ftSha256?: string; effectiveAt?: string }) {
    this.db.prepare("INSERT INTO authorizations(task,body) VALUES (?,?)").run(record.taskId, safeJson(record));
  }
  close() {
    try { this.db.close(); } finally { rmSync(this.guard); }
  }
  select(sample: string, reject?: typeof this.reject) {
    this.sample = sample;
    this.reject = reject;
  }
  get priorCallCount() { return this.saved.length; }
  private result(row: SavedCall): JournaledCall {
    const value: JournaledCall & { isolatedResponse?: { file: string; sha256: string } } = JSON.parse(row.result!);
    if (value.isolatedResponse) {
      const { file, sha256 } = value.isolatedResponse;
      if (file !== "rejected-ballots/" + row.n + ".json" || !value.reply || value.reply.text !== null)
        invalid("pilot.p1_rejected_reference");
      const evidence = JSON.parse(readFileSync(join(this.root, file), "utf8"));
      if (evidence.call !== row.n || typeof evidence.rawVisibleText !== "string" || evidence.sha256 !== sha256 ||
          hash(evidence.rawVisibleText) !== sha256) invalid("pilot.p1_rejected_reference");
      value.reply.text = evidence.rawVisibleText;
    }
    const reserve: Call = JSON.parse(row.reserved);
    const { call, reply } = value;
    if (call.n !== row.n || reserve.n !== row.n || call.requestHash !== reserve.requestHash ||
        call.role !== "judge" || call.model !== reserve.model ||
        JSON.stringify(call.operatorRecovery) !== JSON.stringify(reserve.operatorRecovery) || (call.error === null) !== !!reply ||
        JSON.stringify(call.transportRecovery) !== JSON.stringify(reserve.transportRecovery) ||
        call.usd === null || call.usd < 0 || dollars(call.usd) !== call.usd ||
        (reply && (typeof reply.text !== "string" || hash(reply.text) !== call.responseTextSha256)))
      invalid("pilot.p1_ledger_entry");
    return value;
  }
  read(n: number, req: Request, expectedParent?: number | null) {
    const row = this.saved[n - 1];
    if (!row) return undefined;
    const entry = this.result(row);
    if (row.sample !== this.sample || entry.call.requestHash !== hash(JSON.stringify(req)) ||
        expectedParent !== undefined && row.recoveryOf !== expectedParent)
      invalid("pilot.p1_ledger_request");
    return entry;
  }
  reserve(call: Call, recoveryOf?: number) {
    if (this.fault && call.n === 35 && recoveryOf !== 34) invalid("pilot.p1_ft_recovery_link");
    if (this.fault && call.n >= 35 && recoveryOf !== undefined) {
      const previous = this.db.prepare("SELECT * FROM calls WHERE n=?").get(recoveryOf) as unknown as SavedCall | undefined;
      if (!previous || !previous.result || previous.recoveryOf !== null || previous.sample !== this.sample ||
          previous.n + 1 !== call.n) invalid("pilot.p1_ft_recovery_link");
      const parent = this.result(previous);
      if (parent.reply || !parent.call.error || parent.call.requestHash !== call.requestHash ||
          parent.call.wireSha256 !== call.wireSha256 || parent.call.reservedUsd !== call.reservedUsd ||
          transportDisposition(parent.call.error, parent.call) !== "recover" ||
          transportRecoveryDelay(parent.transport?.retryAfterMs) !== call.retryDelayMs)
        invalid("pilot.p1_ft_recovery_link");
    }
    if (this.r1 && call.n === p1R1Call + 1) {
      const r1 = this.r1;
      if (recoveryOf !== p1R1Call || this.sample !== r1.sample || call.model !== "mistral" ||
          call.requestHash !== r1.requestHash || call.wireSha256 !== r1.wireSha256 || call.reservedUsd !== r1.reservedUsd)
        invalid("pilot.p1_r1_request");
      call.transportRecovery = { originalCall: p1R1Call, contractSha256: r1.sha256 };
    }
    if (recoveryOf !== undefined && this.saved[recoveryOf - 1]?.recoveryOf != null) {
      const permit = this.permit;
      if (!permit || permit.terminalCall !== recoveryOf || permit.requestHash !== call.requestHash ||
          call.n !== this.saved.length + 1) invalid("pilot.p1_recovery_authorization");
      // 授权和派发预留由同一条追加记录持久化，恢复槽位不能重置。
      call.operatorRecovery = permit;
    }
    this.db.prepare("INSERT INTO calls(n,sample,reserved,recoveryOf) VALUES (?,?,?,?)")
      .run(call.n, this.sample, safeJson(call), recoveryOf ?? null);
  }
  settle(entry: JournaledCall) {
    const raw = entry.reply?.text;
    const isolatedResponse = typeof raw === "string" ? this.reject?.(raw, entry.call.n) : undefined;
    const stored = isolatedResponse ? { ...entry, reply: { ...entry.reply!, text: null }, isolatedResponse } : entry;
    const updated = this.db.prepare("UPDATE calls SET result=? WHERE n=? AND result IS NULL")
      .run(safeJson(stored), entry.call.n);
    if (updated.changes !== 1) invalid("pilot.p1_ledger_settle");
  }
  private transportFailed(row: SavedCall) {
    const { call } = this.result(row);
    return call.error !== null && pilotTransportFailure(call.error);
  }
  canRecover(n: number) {
    const current = this.saved[n - 1];
    if (this.fault && n === p1R1Call && current) {
      const next = this.saved[n];
      return this.result(current).call.error === "http_520" && next?.recoveryOf === n &&
        this.result(next).call.requestHash === this.result(current).call.requestHash;
    }
    if (this.r1 && n === p1R1Call && current && n === this.saved.length &&
        this.result(current).call.error === "http_520") return true;
    if (!current || !this.transportFailed(current)) return false;
    const next = this.saved[n];
    if (next) {
      if (next.recoveryOf !== n) return false;
      const { call } = this.result(next);
      return current.recoveryOf === null || (
        call.operatorRecovery?.terminalCall === n &&
        call.operatorRecovery.requestHash === this.result(current).call.requestHash &&
        call.requestHash === call.operatorRecovery.requestHash);
    }
    return current.recoveryOf === null || this.permit?.terminalCall === n;
  }
  stop(evidence: object) {
    return this.db.prepare("INSERT INTO stops(body) VALUES (?)").run(safeJson(evidence)).lastInsertRowid;
  }
}
