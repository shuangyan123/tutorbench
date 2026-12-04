import type { Call, Failure } from "./provider.js";

export const evaluationTransportV1 = Object.freeze({
  version: "evaluation-transport-v1",
  maxAttemptsPerWire: 2,
  backoffMs: 2_000,
  maxRetryAfterMs: 60_000,
  consecutiveExhaustedPerProvider: 2,
});

const temporaryConnection = new Set([
  "EAI_AGAIN", "ENOTFOUND", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ECONNRESET",
  "ETIMEDOUT", "EPIPE", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET",
]);
const networkStages = new Set(["connect_failure", "connect_timeout", "tls_handshake", "headers_wait", "body_read", "pre_response"]);
const transientStatus = new Set<Failure>(["http_408", "http_429", "http_502", "http_503", "http_504", "http_520"]);

export function transportDisposition(code: Failure, call: Pick<Call, "transportCause" | "transportDiagnostic">) {
  if (code === "output_truncated" || code === "invalid_ballot_text" || code === "content_filter") return "content";
  const stage = call.transportDiagnostic;
  const cause = call.transportCause;
  if (transientStatus.has(code)) return "recover";
  if ((code === "provider_error" || code === "not_dispatched" || code === "timeout" || code === "invalid_response") &&
      stage && networkStages.has(stage) && ((cause && temporaryConnection.has(cause)) ||
        (code === "timeout" && (!cause || cause === "ABORT_ERR"))))
    return "recover";
  // A complete HTTP rejection can close a slot without granting another paid dispatch.
  if (code === "http_500") return "close";
  return "stop";
}

export function transportRecoveryDelay(retryAfterMs: number | undefined): number | undefined {
  const delay = retryAfterMs ?? 0;
  if (!Number.isSafeInteger(delay) || delay < 0 || delay > evaluationTransportV1.maxRetryAfterMs) return;
  return Math.max(delay, evaluationTransportV1.backoffMs);
}

// The caller reconstructs this circuit by replaying the ordered journal. No wall-clock probe is dispatched.
export class EvaluationTransport {
  private readonly exhausted = new Map<string, number>();
  constructor(readonly firstOrdinal = 1) {
    if (!Number.isSafeInteger(firstOrdinal) || firstOrdinal < 1) throw new Error("Invalid transport boundary");
  }
  isOpen(provider: string) {
    return (this.exhausted.get(provider) ?? 0) >= evaluationTransportV1.consecutiveExhaustedPerProvider;
  }
  fail(provider: string) {
    this.exhausted.set(provider, (this.exhausted.get(provider) ?? 0) + 1);
  }
  received(provider: string) {
    this.exhausted.delete(provider);
  }
}
