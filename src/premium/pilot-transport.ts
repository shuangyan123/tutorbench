import { request } from "node:https";
import { Readable } from "node:stream";
import { ResponseBodyLimitError, type HttpResponseBody } from "../transport/response-body.js";
import { TransportError, type TransportDiagnostic } from "./provider.js";

export function pilotTransportPolicy(provider: string, p1Judge = false) {
  if (p1Judge && provider === "mistral") return { nativeHttps: true, httpMs: 1_200_000, workerMs: 1_230_000 };
  const nativeHttps = p1Judge || provider === "mistral";
  return nativeHttps ? { nativeHttps, httpMs: 600_000, workerMs: 630_000 } :
    { nativeHttps, httpMs: 120_000, workerMs: 130_000 };
}
const CONNECT_MS = 10_000;
const SAFE_CAUSES = new Set([
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ECONNRESET", "EPIPE",
  "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET",
  "ERR_TLS_CERT_ALTNAME_INVALID", "ERR_SSL_WRONG_VERSION_NUMBER", "CERT_HAS_EXPIRED",
  "SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "ABORT_ERR", "ECANCELED", "ENOENT", "EACCES", "ENOBUFS",
  "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
]);

export function safeTransportCause(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return;
  const cause = "cause" in error && error.cause && typeof error.cause === "object" ? error.cause : error;
  return "code" in cause && typeof cause.code === "string" && SAFE_CAUSES.has(cause.code) ? cause.code : undefined;
}

type PilotResponse = HttpResponseBody & { ok: boolean; headers: Headers };
export type PilotSend = (url: string, init: RequestInit) => Promise<PilotResponse>;

export function preResponseFailure(error: unknown, aborted: boolean, stage?: TransportDiagnostic) {
  if (error instanceof TransportError) return error;
  const cause = safeTransportCause(error);
  if (cause && ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(cause))
    return new TransportError("not_dispatched", true, undefined, undefined, "connect_failure", cause);
  const timeout = aborted || ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT"].includes(cause ?? "");
  const inferred = cause === "UND_ERR_CONNECT_TIMEOUT" ? "connect_timeout" :
    cause === "UND_ERR_HEADERS_TIMEOUT" ? "headers_wait" :
    /^(?:CERT_|ERR_TLS_|ERR_SSL_|SELF_SIGNED_|DEPTH_ZERO_|UNABLE_TO_)/u.test(cause ?? "") ? "tls_handshake" :
    cause === "EHOSTUNREACH" || cause === "ENETUNREACH" ? "connect_failure" : "pre_response";
  return new TransportError(timeout ? "timeout" : "provider_error", false, undefined, undefined, stage ?? inferred, cause);
}

export function bodyFailure(error: unknown, aborted: boolean) {
  const cause = safeTransportCause(error);
  return new TransportError(aborted || cause === "UND_ERR_BODY_TIMEOUT" ? "timeout" : "invalid_response",
    false, undefined, undefined, error instanceof ResponseBodyLimitError ? "body_limit" : "body_read", cause);
}

// 独立 HTTPS 请求由总截止时间约束，避免内置 Fetch 的 300 秒响应头及响应体空闲计时器。
export const pilotHttpsSend: PilotSend = (url, init) => new Promise((resolve, reject) => {
  const body = String(init.body);
  const headers = { ...Object.fromEntries(new Headers(init.headers)), "accept-encoding": "identity",
    "content-length": Buffer.byteLength(body) };
  let stage: TransportDiagnostic = "connect_failure";
  const signal = init.signal ?? undefined;
  const req = request(url, { method: "POST", headers, signal, agent: false }, res => {
    clearTimeout(connection);
    const status = res.statusCode!;
    if (init.redirect === "error" && [301, 302, 303, 307, 308].includes(status)) {
      res.destroy();
      reject(new TransportError("provider_error", false, undefined, undefined, "headers_wait"));
      return;
    }
    const responseHeaders = new Headers();
    for (const [name, value] of Object.entries(res.headers))
      if (value !== undefined) responseHeaders.set(name, Array.isArray(value) ? value.join(", ") : value);
    const stream = Readable.toWeb(res) as ReadableStream<Uint8Array>;
    resolve({ status, ok: status >= 200 && status < 300, headers: responseHeaders, body: stream });
  });
  const connection = setTimeout(() => {
    req.destroy(new TransportError("timeout", false, undefined, undefined,
      stage === "tls_handshake" ? stage : "connect_timeout", "ETIMEDOUT"));
  }, CONNECT_MS);
  connection.unref();
  req.once("socket", socket => {
    socket.once("connect", () => { stage = "tls_handshake"; });
    socket.once("secureConnect", () => { stage = "headers_wait"; clearTimeout(connection); });
  });
  req.once("error", error => {
    clearTimeout(connection);
    reject(preResponseFailure(error, signal?.aborted ?? false, stage));
  });
  req.end(body);
});
