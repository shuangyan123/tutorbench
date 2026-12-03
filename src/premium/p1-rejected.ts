import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hash } from "./cards.js";
import { judgeWireSchema } from "./judge.js";
import { invalid, unwrapJson } from "./schema.js";
import { syntaxRecoveryVersion, type SyntaxCandidate } from "./p1-syntax.js";
import { safeJson } from "./store.js";

type Evidence = { file: string; sha256: string };
type Node = { type?: string; properties?: Record<string, Node>; items?: Node; enum?: readonly string[] };

export function describeRejectedBallot(raw: string, reason: string) {
  if (reason === "output_truncated")
    return { field: "response.finish", actualType: "string", actualValue: "length", expected: { type: "string", enum: ["stop"] } };
  const field = /^Invalid premium field: (judge[A-Za-z0-9_.[\]/]*)$/u.exec(reason)?.[1] ?? "response";
  let actual: unknown;
  try { actual = JSON.parse(unwrapJson(raw).text); }
  catch { return { field, actualType: "invalid_json", expected: { type: "object" } }; }
  let schema: Node | undefined = judgeWireSchema as Node;
  for (const part of field.replace(/\[(\d+)\]/gu, ".$1").replace(/\.unexpected_field$/u, "").split(".").slice(1)) {
    schema = schema?.type === "array" ? schema.items : schema?.properties?.[part];
    actual = actual && typeof actual === "object" && Object.hasOwn(actual, part)
      ? (actual as Record<string, unknown>)[part] : undefined;
  }
  return {
    field,
    actualType: actual === undefined ? "missing" : actual === null ? "null" : Array.isArray(actual) ? "array" : typeof actual,
    expected: schema ?? { validator: "Original parseBallot cross-field validation" },
    ...(schema?.enum && actual !== undefined ? { actualValue: actual } : {}),
  };
}

// 只在固定的、非真实学生 P1 语料路径启用。文件及摘要不得进入有效票集合。
export function storeRejectedBallot(root: string, n: number, raw: string, reason: string): Evidence {
  const file = "rejected-ballots/" + n + ".json", sha256 = hash(raw);
  const path = join(root, file);
  const body = safeJson({ call: n, reason, rawVisibleText: raw, sha256, validation: describeRejectedBallot(raw, reason) });
  mkdirSync(join(root, "rejected-ballots"), { recursive: true, mode: 0o700 });
  if (!existsSync(path)) writeFileSync(path, body, { flag: "wx", mode: 0o600, flush: true });
  else if (readFileSync(path, "utf8") !== body) invalid("pilot.p1_rejected_conflict");
  return { file, sha256 };
}


function storeBallotEvidence(root: string, directory: string, n: number, body: object): Evidence {
  const file = directory + "/" + n + ".json", target = join(root, file), bytes = safeJson(body);
  mkdirSync(join(root, directory), { recursive: true, mode: 0o700 });
  if (!existsSync(target)) writeFileSync(target, bytes, { flag: "wx", mode: 0o600, flush: true });
  else if (readFileSync(target, "utf8") !== bytes) invalid("pilot.p1_ballot_evidence_conflict");
  return { file, sha256: hash(bytes) };
}

export function storeOriginalBallot(root: string, n: number, raw: string) {
  return storeBallotEvidence(root, "ballot-originals", n, { call: n, rawVisibleText: raw, originalSha256: hash(raw) });
}

export function storeSyntaxCandidate(root: string, n: number, raw: string, candidate: SyntaxCandidate,
  validator: { status: "accepted" } | { status: "rejected"; reason: string }) {
  return storeBallotEvidence(root, "syntax-recovery", n, {
    version: syntaxRecoveryVersion, call: n, insertionByte: candidate.insertionByte, originalSha256: hash(raw),
    recoveredSha256: hash(candidate.raw), recoveredText: candidate.raw, validator,
  });
}
