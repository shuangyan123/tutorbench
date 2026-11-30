import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBoundedJson, cancelResponseBody } from "../transport/response-body.js";
import { liveStudent } from "./calibration.js";
import { childEnvironment } from "./child-environment.js";
import { CallError, TransportError, type Request, type Reply, type Provider } from "./provider.js";
import { obj, str, integer, invalid } from "./schema.js";
import { studentPayload } from "./student-http.js";

const endpoints = {
  openai: ["https://api.openai.com/v1/chat/completions", "OPENAI_API_KEY", "gpt-6.2-astra"],
  google: [
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-argon:generateContent",
    "GEMINI_API_KEY",
    "gemini-4-argon",
  ],
  anthropic: ["https://api.anthropic.com/v1/messages", "ANTHROPIC_API_KEY", "claude-fable-5-2"],
  zhipu: ["https://api.z.ai/api/paas/v4/chat/completions", "ZAI_API_KEY", "glm-5.3"],
  alibaba: [
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
    "DASHSCOPE_API_KEY",
    "qwen4-max",
  ],
  mistral: ["https://api.mistral.ai/v1/chat/completions", "MISTRAL_API_KEY", "mistral-large-4-0"],
  minimax: ["https://api.minimax.io/v1/chat/completions", "MINIMAX_API_KEY", "MiniMax-M3"],
} as const;
function endpoint(req: Request) {
  const name = req.model.provider;
  if (!Object.hasOwn(endpoints, name)) invalid("pilot.provider");
  const row = endpoints[name as keyof typeof endpoints];
  if (row[2] !== req.model.requestedModel) invalid("pilot.requestedModel");
  return row;
}
export function pilotPayload(req: Request) {
  endpoint(req);
  const provider = req.model.provider,
    model = req.model.requestedModel,
    limit = req.params.maxOutputTokens;
  if (limit !== 8192 || (req.role === "judge" && req.params.temperature !== 0)) invalid("pilot.params");
  if (provider === "google")
    return {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: req.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      generationConfig: { maxOutputTokens: limit, thinkingConfig: { thinkingLevel: "HIGH" } },
    };
  if (provider === "anthropic")
    return {
      model,
      max_tokens: limit,
      output_config: { effort: "high" },
      system: req.system,
      messages: req.messages,
    };
  return {
    model,
    messages: [{ role: "system", content: req.system }, ...req.messages],
    ...(["openai", "alibaba"].includes(provider) ? { max_completion_tokens: limit } : { max_tokens: limit }),
    ...(provider === "minimax" ? { thinking: { type: "enabled" } } : { reasoning_effort: "high" }),
    ...(provider === "zhipu" ? { thinking: { type: "enabled" } } : {}),
    ...(provider === "alibaba" ? { enable_thinking: true } : {}),
    ...(provider === "minimax" ? { reasoning_split: true } : {}),
    ...(req.role === "judge"
      ? { temperature: 0, ...(provider === "minimax" ? {} : { response_format: { type: "json_object" } }) }
      : {}),
  };
}
const record = (v: unknown) => obj(v, "pilot.response");
const count = (v: unknown) => integer(v, "pilot.usage");
const maybeCount = (v: unknown) => (v == null ? undefined : count(v));
function parts(v: unknown) {
  if (!Array.isArray(v)) invalid("pilot.parts");
  return v.map(record);
}
function bill(input: number, output: number, hit?: number, reasoning?: number): Reply["usage"] {
  if ((hit ?? 0) > input || (reasoning ?? 0) > output) invalid("pilot.usage");
  return {
    inputTokens: input,
    outputTokens: output,
    ...(hit === undefined ? {} : { cacheHitTokens: hit, cacheMissTokens: input - hit }),
    ...(reasoning === undefined ? {} : { reasoningTokens: reasoning }),
  };
}
function parse(req: Request, value: unknown, latencyMs: number): Reply {
  const data = record(value),
    provider = req.model.provider;
  const model = str(provider === "google" ? data.modelVersion : data.model, "pilot.returnedModel");
  let text: unknown,
    finish: unknown,
    usage: Reply["usage"] = null;
  if (provider === "google") {
    const choice = parts(data.candidates)[0] ?? invalid("pilot.candidate");
    text = parts(record(choice.content).parts)
      .filter((p) => p.thought !== true && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    finish = choice.finishReason;
    if (data.usageMetadata) {
      const u = record(data.usageMetadata),
        input = count(u.promptTokenCount);
      usage = bill(
        input,
        count(count(u.totalTokenCount) - input),
        maybeCount(u.cachedContentTokenCount),
        maybeCount(u.thoughtsTokenCount),
      );
    }
  } else if (provider === "anthropic") {
    text = parts(data.content)
      .filter((b) => b.type === "text")
      .map((b) => str(b.text, "pilot.text"))
      .join("");
    finish = data.stop_reason;
    if (data.usage) {
      const u = record(data.usage),
        hit = maybeCount(u.cache_read_input_tokens) ?? 0;
      usage = bill(
        count(u.input_tokens) + hit + (maybeCount(u.cache_creation_input_tokens) ?? 0),
        count(u.output_tokens),
        hit,
      );
    }
  } else {
    const choice = parts(data.choices)[0] ?? invalid("pilot.choice");
    const content = record(choice.message).content;
    text = Array.isArray(content)
      ? parts(content)
          .filter((b) => b.type === "text")
          .map((b) => str(b.text, "pilot.text"))
          .join("")
      : content;
    finish = choice.finish_reason;
    if (data.usage) {
      const u = record(data.usage),
        inputDetails = record(u.prompt_tokens_details ?? {}),
        outputDetails = record(u.completion_tokens_details ?? {});
      usage = bill(
        count(u.prompt_tokens),
        count(u.completion_tokens),
        maybeCount(inputDetails.cached_tokens ?? u.cached_tokens ?? u.prompt_cache_hit_tokens),
        maybeCount(outputDetails.reasoning_tokens),
      );
    }
  }
  if (usage && data.usage) {
    const u = record(data.usage),
      details = record(u.prompt_tokens_details ?? {});
    const writes = maybeCount(
      u.cache_creation_input_tokens ?? details.cache_write_tokens ?? details.cache_creation_tokens,
    );
    if (writes !== undefined) usage.cacheWriteTokens = writes;
  }
  return {
    text: str(text, "pilot.text"),
    finishReason: ["MAX_TOKENS", "max_tokens"].includes(String(finish)) ? "length" : str(finish, "pilot.finish"),
    returnedModel: model,
    resolvedModel: model,
    system_fingerprint: data.system_fingerprint == null ? null : str(data.system_fingerprint, "pilot.fingerprint"),
    usage,
    latencyMs,
  };
}
export async function pilotHttp(req: Request, key: string, send: typeof fetch) {
  const [url] = endpoint(req),
    body = JSON.stringify(pilotPayload(req));
  const signal = AbortSignal.timeout(120_000),
    start = Date.now();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (req.model.provider === "google") headers["x-goog-api-key"] = key;
  else if (req.model.provider === "anthropic")
    Object.assign(headers, { "x-api-key": key, "anthropic-version": "2023-06-01" });
  else headers.Authorization = "Bearer " + key;
  let response: Response;
  try {
    response = await send(url, { method: "POST", redirect: "error", signal, headers, body });
  } catch (error) {
    const cause =
      error instanceof Error && error.cause && typeof error.cause === "object" && "code" in error.cause
        ? error.cause.code
        : null;
    if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(String(cause)))
      throw new TransportError("not_dispatched", true);
    throw new TransportError(signal.aborted ? "timeout" : "provider_error");
  }
  if (!response.ok) {
    const after = response.headers.get("retry-after");
    cancelResponseBody(response);
    const ms =
      after === null ? NaN : /^\d+(?:\.\d+)?$/u.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now();
    throw new TransportError(
      `http_${response.status}`,
      response.status === 429,
      Number.isFinite(ms) ? Math.max(0, Math.ceil(ms)) : undefined,
    );
  }
  // 已收到 HTTP 回复后，解析失败和内容截断都不触发传输重试。
  try {
    const value = await readBoundedJson(response, signal);
    return parse(req, value, Date.now() - start);
  } catch {
    throw new TransportError("invalid_response");
  }
}
function worker(req: Request): Reply {
  const [, name] = endpoint(req);
  const key = process.env[name];
  if (!key) throw new TransportError("not_dispatched");
  const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
    env: { ...childEnvironment("local"), [name]: key },
    input: JSON.stringify(req),
    encoding: "utf8",
    timeout: 130_000,
    maxBuffer: 1_000_000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) throw new TransportError("provider_error");
  const out = JSON.parse(result.stdout);
  if (out.error) throw new TransportError(out.error, out.retryable, out.retryAfterMs);
  return out.reply;
}
export function pilotProvider(student: Provider = liveStudent, other: Provider = worker): Provider {
  let drift = false;
  const route: Provider = (req) => {
    if (drift) throw new TransportError("model_version_drift");
    const reply = req.role === "student" ? student(req) : other(req);
    if (
      req.role !== "tutor" &&
      (reply.resolvedModel !== req.model.pinnedVersion ||
        (reply.returnedModel != null && reply.returnedModel !== req.model.pinnedVersion))
    )
      drift = true;
    return reply;
  };
  route.pilot = true;
  route.requestBytes = (req) => {
    if (req.role === "student") return Buffer.byteLength(studentPayload(req));
    const bound = Buffer.byteLength(JSON.stringify(pilotPayload(req))) + 32 * (req.messages.length + 1);
    // 锁定短上下文价档，进入更贵的价格区间前先停止。
    if ((req.model.provider === "openai" && bound > 272000) || (req.model.provider === "minimax" && bound > 512000))
      throw new CallError("budget_stop");
    return 2 * bound;
  };
  return route;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const req: Request = JSON.parse(readFileSync(0, "utf8"));
    const key = process.env[endpoint(req)[1]];
    if (!key) throw new TransportError("not_dispatched");
    process.stdout.write(JSON.stringify({ reply: await pilotHttp(req, key, fetch) }));
  } catch (e) {
    process.stdout.write(
      JSON.stringify(
        e instanceof TransportError
          ? { error: e.code, retryable: e.retryable, retryAfterMs: e.retryAfterMs }
          : { error: "invalid_response" },
      ),
    );
  }
}
