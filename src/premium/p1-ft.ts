import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { hash } from "./cards.js";
import { evaluationTransportV1 } from "./evaluation-transport.js";
import { p1FileDigest } from "./p1-r1.js";
import type { p1R1Binding } from "./pilot.js";
import { invalid } from "./schema.js";

export const p1FTVersion = "pq01-p1-v5-ft1";
export const p1FTContract = "ft/contract.json";
export const p1FTScorer = new URL("../../../tools/pq01/score_judges_ft.py", import.meta.url);
const originalFiles = ["stop.json", "partial-1.json", "partial-2.json", "r1/contract.json", "r1/stop.json",
  "r1/original-status.json", "r1/config.json", "r1/original.sqlite", "ft/original-r1-status.json"];
const evidenceDirs = ["raw", "ballot-originals", "rejected-ballots", "syntax-recovery"];
const allowedHistoryFile = /^(?:raw|ballot-originals|rejected-ballots|syntax-recovery)\/[A-Za-z0-9-]+\.json$/u;
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
type Binding = ReturnType<typeof p1R1Binding>;
export type P1FT = Binding & {
  version: typeof p1FTVersion; policy: typeof evaluationTransportV1; sha256: string;
  ledgerSha256: string; inheritedR1Sha256: string; runnerSha256: string; scorerSha256: string;
  history: Record<string, string>;
};
export type P1FTReceipt = { taskId: string; grantSha256: string; claimSha256: string; ftSha256?: string; effectiveAt?: string };

export function p1FTCodeDigest() {
  const files = ["../cli/premium.js", "pilot.js", "p1-ledger.js", "p1-ft.js", "p1-authorization.js", "provider.js",
    "evaluation-transport.js", "scoring.js", "judge.js", "pilot-http.js", "pilot-transport.js", "p1-matrix.js",
    "child-environment.js", "pq01-execution.js", "pq01-judge-contract.js", "p1-syntax.js", "p1-rejected.js"];
  return hash(JSON.stringify(files.map(name => [name, p1FileDigest(new URL(name, import.meta.url))])));
}

export function p1FTHistory(root: string) {
  const names = [...originalFiles];
  for (const dir of evidenceDirs) if (existsSync(join(root, dir)))
    names.push(...readdirSync(join(root, dir)).sort().map(name => dir + "/" + name));
  return Object.fromEntries(names.map(name => [name, p1FileDigest(join(root, name))]));
}

export function readP1FT(root: string, binding: Binding, initial: boolean): P1FT {
  const path = join(root, p1FTContract);
  const ft = read(path);
  const keys = ["version", "policy", "ledgerSha256", "inheritedR1Sha256", "runnerSha256", "scorerSha256",
    "history", ...Object.keys(binding)];
  if (!ft || Object.keys(ft).length !== keys.length || keys.some(key => !Object.hasOwn(ft, key)) ||
      ft.version !== p1FTVersion || JSON.stringify(ft.policy) !== JSON.stringify(evaluationTransportV1) ||
      Object.entries(binding).some(([key, value]) => ft[key] !== value) ||
      ft.runnerSha256 !== p1FTCodeDigest() || ft.scorerSha256 !== p1FileDigest(p1FTScorer) ||
      ft.inheritedR1Sha256 !== p1FileDigest(join(root, "r1/contract.json")) ||
      ft.ledgerSha256 !== p1FileDigest(join(root, "ft/original.sqlite")) ||
      (initial && ft.ledgerSha256 !== p1FileDigest(join(root, ".p1.sqlite"))))
    invalid("pilot.p1_ft_binding");
  const r1Status = read(join(root, "ft/original-r1-status.json"));
  const r1Stop = read(join(root, "r1/stop.json"));
  if (r1Status.originalVerdict !== "CANNOT_CHECK" || r1Status.verdict !== "CANNOT_CHECK" ||
      r1Status.extension !== "pq01-p1-v5-r1" || r1Stop.reason !== "provider_error" ||
      r1Status.stop?.goldId !== r1Stop.goldId || r1Status.stop?.spentUsd !== r1Stop.spentUsd ||
      r1Status.stop?.reason !== r1Stop.reason) invalid("pilot.p1_ft_original_stop");
  const history = ft.history;
  if (!history || typeof history !== "object" || Array.isArray(history) ||
      !originalFiles.every(name => Object.hasOwn(history, name)) ||
      Object.keys(history).filter(name => name.startsWith("raw/")).length !== 9 ||
      Object.entries(history).some(([name, wanted]) =>
        (!originalFiles.includes(name) && !allowedHistoryFile.test(name)) || p1FileDigest(join(root, name)) !== wanted) ||
      (initial && JSON.stringify(history) !== JSON.stringify(p1FTHistory(root))))
    invalid("pilot.p1_ft_history");
  return { ...ft, sha256: p1FileDigest(path) };
}

const claimDirectory = () => join(homedir(), ".tutorbench", "pq01-p1-ft-claims");
export function recordFTClaim(ft: P1FT, receipt: P1FTReceipt, directory = claimDirectory()) {
  if (receipt.ftSha256 !== ft.sha256 || !receipt.effectiveAt) invalid("pilot.p1_ft_grant");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  try { writeFileSync(join(directory, ft.ledgerSha256.slice(7)), JSON.stringify(receipt), { flag: "wx", mode: 0o600, flush: true }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") invalid("pilot.p1_ft_claimed");
    throw error;
  }
}
export function verifyFTClaim(ft: P1FT, receipt: P1FTReceipt) {
  const path = join(claimDirectory(), ft.ledgerSha256.slice(7));
  if (receipt?.ftSha256 !== ft.sha256 || !existsSync(path) || readFileSync(path, "utf8") !== JSON.stringify(receipt))
    invalid("pilot.p1_ft_custody");
}
