import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { invalid } from "./schema.js";

export const p1R1Version = "pq01-p1-v5-r1";
export const p1R1Contract = "r1/contract.json";
export const p1R1Snapshot = "r1/original.sqlite";
export const p1R1OriginalStatus = "r1/original-status.json";
export const p1R1Config = "r1/config.json";
export const p1R1Scorer = new URL("../../../tools/pq01/score_judges_r1.py", import.meta.url);
export const p1R1Call = 32;
const historicalDirectories = ["raw", "ballot-originals", "rejected-ballots", "syntax-recovery"];
const currentCode = ["../cli/premium.js", "p1-r1.js", "pilot.js", "p1-ledger.js", "p1-authorization.js", "provider.js",
  "pilot-http.js", "pilot-transport.js", "p1-matrix.js", "scoring.js", "judge.js", "p1-syntax.js", "p1-rejected.js",
  "pq01-execution.js", "pq01-judge-contract.js", "child-environment.js", "schema.js", "store.js"];
export const p1FileDigest = (path: string | URL) =>
  "sha256:" + createHash("sha256").update(readFileSync(path)).digest("hex");
const validDigest = (value: unknown): value is string => typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value);
const validUsd = (value: unknown) => typeof value === "number" && value > 0 && value <= 22 &&
  Number(value.toFixed(9)) === value;
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
export function p1R1CodeDigest() {
  return "sha256:" + createHash("sha256").update(JSON.stringify(currentCode.map(name =>
    [name, p1FileDigest(new URL(name, import.meta.url))]))).digest("hex");
}
export function p1R1History(root: string) {
  const files = ["stop.json", "partial-1.json", p1R1OriginalStatus];
  for (const directory of historicalDirectories) {
    const path = join(root, directory);
    if (existsSync(path)) files.push(...readdirSync(path).sort().map(name => directory + "/" + name));
  }
  return Object.fromEntries(files.map(path => [path, p1FileDigest(join(root, path))]));
}

type R1Binding = {
  planSha256: string; matrixSha256: string; configSha256: string; modelLockSha256: string;
  judgeContractSha256: string; baseScorerSha256: string;
};
export type P1R1 = R1Binding & {
  version: typeof p1R1Version; sha256: string; runnerSha256: string; scorerSha256: string;
  ledgerSha256: string; history: Record<string, string>;
  sample: string; requestHash: string; wireSha256: string; occupiedUsd: number; reservedUsd: number;
};
export type P1R1Receipt = {
  taskId: string; grantSha256: string; claimSha256: string; effectiveAt: string; r1Sha256: string;
};
const custody = () => join(homedir(), ".tutorbench", "pq01-p1-r1-claims");
const claimPath = (r1: P1R1, directory: string) => join(directory, r1.ledgerSha256.slice(7));

export function claimP1R1(r1: P1R1, receipt: P1R1Receipt, directory = custody()) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  try { writeFileSync(claimPath(r1, directory), JSON.stringify(receipt), { flag: "wx", mode: 0o600, flush: true }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") invalid("pilot.p1_r1_claimed");
    throw error;
  }
}

export function verifyP1R1Claim(r1: P1R1, receipt: P1R1Receipt) {
  const path = claimPath(r1, custody());
  if (!existsSync(path) || readFileSync(path, "utf8") !== JSON.stringify(receipt))
    invalid("pilot.p1_r1_custody");
}

export function readP1R1(root: string, binding: R1Binding, initial: boolean): P1R1 {
  const path = join(root, p1R1Contract);
  const contract = json(path);
  const keys = ["version", ...Object.keys(binding), "runnerSha256", "scorerSha256", "ledgerSha256",
    "history", "sample", "requestHash", "wireSha256", "occupiedUsd", "reservedUsd"];
  if (!contract || Object.keys(contract).length !== keys.length || keys.some(key => !Object.hasOwn(contract, key)) ||
      contract.version !== p1R1Version || Object.entries(binding).some(([k, v]) => contract[k] !== v) ||
      contract.runnerSha256 !== p1R1CodeDigest() || contract.scorerSha256 !== p1FileDigest(p1R1Scorer) ||
      !validDigest(contract.requestHash) || !validDigest(contract.wireSha256) || !validDigest(contract.ledgerSha256) ||
      typeof contract.sample !== "string" || !/^[a-z0-9-]+$/iu.test(contract.sample) ||
      !validUsd(contract.occupiedUsd) || !validUsd(contract.reservedUsd) ||
      contract.ledgerSha256 !== p1FileDigest(join(root, p1R1Snapshot)) ||
      (initial && contract.ledgerSha256 !== p1FileDigest(join(root, ".p1.sqlite"))))
    invalid("pilot.p1_r1_binding");
  const status = json(join(root, p1R1OriginalStatus));
  const stop = json(join(root, "stop.json"));
  if (status.verdict !== "CANNOT_CHECK" || status.action !== "new" || status.runnerExit !== 1 ||
      status.stop?.reason !== "http_520" || stop.reason !== "http_520" || stop.goldId !== contract.sample ||
      status.stop.goldId !== stop.goldId || status.stop.spentUsd !== stop.spentUsd || stop.spentUsd !== contract.occupiedUsd)
    invalid("pilot.p1_r1_stop");
  const history = contract.history;
  if (!history || Array.isArray(history) || typeof history !== "object" ||
      !["stop.json", "partial-1.json", p1R1OriginalStatus].every(name => Object.hasOwn(history, name)) ||
      Object.keys(history).filter(name => name.startsWith("raw/")).length !== 9 ||
      Object.entries(history).some(([name, checksum]) =>
        (!["stop.json", "partial-1.json", p1R1OriginalStatus].includes(name) &&
          !/^(?:raw|ballot-originals|rejected-ballots|syntax-recovery)\/[A-Za-z0-9-]+\.json$/u.test(name)) ||
        !validDigest(checksum) || checksum !== p1FileDigest(join(root, name))) ||
      (initial && JSON.stringify(history) !== JSON.stringify(p1R1History(root))))
    invalid("pilot.p1_r1_history");
  return { ...contract, sha256: p1FileDigest(path) };
}
