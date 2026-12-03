import { parseBallot, type Ballot } from "./judge.js";
import type { Conversation } from "./dialogue.js";
import { unwrapJson } from "./schema.js";

export const syntaxRecoveryVersion = "pq01-deterministic-root-brace-v1";

export type SyntaxCandidate = { raw: string; insertionByte: number };
export type P1BallotEvaluation =
  | { kind: "native"; ballot: Ballot }
  | { kind: "recovered"; ballot: Ballot; candidate: SyntaxCandidate }
  | { kind: "rejected"; error: unknown; candidate?: SyntaxCandidate };

export function missingRootBrace(raw: string): SyntaxCandidate | undefined {
  const parts = unwrapJson(raw);
  const payload = parts.text.trimEnd();
  if (payload.trimStart()[0] !== "{") return;

  // 只允许根对象仍在栈中。字符串、转义和所有内部容器须先完整闭合。
  const stack: string[] = [];
  let inString = false, escape = false;
  for (const ch of payload) {
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      if (stack.pop() !== (ch === "}" ? "{" : "[")) return;
      if (stack.length === 0) return;
    }
  }
  if (inString || escape || stack.length !== 1 || stack[0] !== "{") return;

  const trimmed = raw.trim();
  const at = raw.indexOf(trimmed) + (parts.unwrapped ? trimmed.indexOf("\n") + 1 : 0) + payload.length;
  const candidate = raw.slice(0, at) + "}" + raw.slice(at);
  // 例如尾逗号、残缺数字、缺失值不能仅凭容器计数判定为可恢复。
  try { JSON.parse(unwrapJson(candidate).text); }
  catch { return; }
  return { raw: candidate, insertionByte: Buffer.byteLength(raw.slice(0, at)) };
}

export function evaluateP1Ballot(raw: string, conversation: Conversation, fixedMessage: number): P1BallotEvaluation {
  try { return { kind: "native", ballot: parseBallot(raw, conversation, fixedMessage) }; }
  catch (error) {
    if (!(error instanceof SyntaxError)) return { kind: "rejected", error };
    const candidate = missingRootBrace(raw);
    if (!candidate) return { kind: "rejected", error };
    try {
      return { kind: "recovered", ballot: parseBallot(candidate.raw, conversation, fixedMessage), candidate };
    } catch (validationError) {
      return { kind: "rejected", error: validationError, candidate };
    }
  }
}
