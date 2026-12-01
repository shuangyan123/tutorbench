import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBoundedJson, cancelResponseBody } from "../transport/response-body.js";
import { liveStudent } from "./calibration.js";
import { childEnvironment } from "./child-environment.js";
import { CallError, TransportError, type Request, type Reply, type Provider } from "./provider.js";
import { judgeRequestReceipt } from "./pq01-judge-contract.js";
import { invalid } from "./schema.js";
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
  if (limit !== 8192) invalid("pilot.params");
  if (req.role === "judge") {
    const { request } = judgeRequestReceipt(req);
    return {
      model, messages: [{ role: "system", content: req.system }, ...req.messages],
      [request.outputLimitField]: request.maxOutputTokens,
      ...(request.temperature === null ? {} : { temperature: request.temperature }),
      ...(request.reasoningSetting === "adaptive" ?
        { thinking: { type: "adaptive" }, reasoning_split: true } : { reasoning_effort: request.reasoningSetting }),
      ...(provider === "alibaba" ? { enable_thinking: true } : {}),
      ...(request.jsonObject ? { response_format: { type: "json_object" } } : {}),
    };
  }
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
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      system: req.system,
      messages: req.messages,
    };
  return {
    model,
    messages: [{ role: "system", content: req.system }, ...req.messages],
    ...(provider === "openai" ? { max_completion_tokens: limit } : { max_tokens: limit }),
    reasoning_effort: "high",
    ...(provider === "zhipu" ? { thinking: { type: "enabled" } } : {}),
  };
}
const record = (v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : undefined;
const word = (v: unknown) => typeof v === "string" && v.trim() ? v : undefined;
const parts = (v: unknown) => Array.isArray(v) ? v.map(record) : [];
const textParts = (v: unknown, visible: (b: Record<string, unknown>) => boolean) =>
  parts(v).filter(visible).map(b => typeof b.text === "string" ? b.text : "").join("") || null;

function bill(input?: number, output?: number, hit?: number, reasoning?: number, visible?: number, writes?: number): Reply["usage"] {
  if (input === undefined || output === undefined) return null;
  const splitReasoning = reasoning !== undefined && reasoning <= output ? reasoning : undefined;
  return {
    inputTokens: input,
    outputTokens: output,
    ...(hit !== undefined && hit <= input ? { cacheHitTokens: hit, cacheMissTokens: input - hit } : {}),
    ...(splitReasoning === undefined ? {} : { reasoningTokens: splitReasoning }),
    ...(visible !== undefined && visible + (splitReasoning ?? 0) <= output ? { visibleOutputTokens: visible } : {}),
    ...(writes === undefined ? {} : { cacheWriteTokens: writes }),
  };
}
function parse(req: Request, value: unknown, latencyMs: number): Reply {
  const data = record(value), provider = req.model.provider;
  const model = word(provider === "google" ? data.modelVersion : data.model);
  let text: string | null,
    finish: string | undefined,
    usage: Reply["usage"];
  if (provider === "google") {
    const choice = parts(data.candidates)[0] ?? {};
    text = textParts(record(choice.content).parts, p => p.thought !== true);
    finish = word(choice.finishReason ?? record(data.promptFeedback).blockReason);
    const u = record(data.usageMetadata),
      input = count(u.promptTokenCount),
      total = count(u.totalTokenCount),
      reasoning = count(u.thoughtsTokenCount),
      visible = count(u.candidatesTokenCount),
      outputs = visible !== undefined && reasoning !== undefined ? visible + reasoning : undefined;
    const fromTotal = total === undefined || input === undefined ? undefined : count(total - input);
    // 无工具的请求以上游总量与明细中较大的值计费，保留可核验的分项。
    usage = bill(input, count(Math.max(fromTotal ?? -1, outputs ?? -1)), count(u.cachedContentTokenCount), reasoning, visible);
  } else if (provider === "anthropic") {
    text = textParts(data.content, b => b.type === "text");
    finish = word(data.stop_reason);
    const u = record(data.usage),
      hit = count(u.cache_read_input_tokens) ?? 0,
      input = count(u.input_tokens),
      writes = count(u.cache_creation_input_tokens);
    // 思考摘要的文本长度不能反推实际计费的推理或可见 tokens。
    usage = bill(input === undefined ? undefined : count(input + hit + (writes ?? 0)), count(u.output_tokens), hit, undefined, undefined, writes);
  } else {
    const choice = parts(data.choices)[0] ?? {};
    const content = record(choice.message).content;
    text = Array.isArray(content) ? textParts(content, b => b.type === "text") : typeof content === "string" ? content : null;
    finish = word(choice.finish_reason);
    const u = record(data.usage),
      inputDetails = record(u.prompt_tokens_details),
      outputDetails = record(u.completion_tokens_details),
      output = count(u.completion_tokens),
      reasoning = count(outputDetails.reasoning_tokens),
      textTokens = count(outputDetails.text_tokens),
      visible = textTokens !== undefined && reasoning !== undefined
        ? count(textTokens - reasoning)
        : provider === "openai" && output !== undefined && reasoning !== undefined
          ? count(output - reasoning - (count(outputDetails.audio_tokens) ?? 0) - (count(outputDetails.rejected_prediction_tokens) ?? 0))
          : undefined;
    usage = bill(
      count(u.prompt_tokens), output,
      count(inputDetails.cached_tokens ?? u.cached_tokens ?? u.prompt_cache_hit_tokens), reasoning, visible,
      count(inputDetails.cache_write_tokens ?? inputDetails.cache_creation_input_tokens ?? inputDetails.cache_creation_tokens)
        ?? (provider === "alibaba" ? 0 : undefined),
    );
  }
  const normalized = ["MAX_TOKENS", "max_tokens", "length", "model_length", "model_context_window_exceeded"].includes(finish ?? "") ? "length"
    : ["STOP", "end_turn", "stop_sequence", "stop"].includes(finish ?? "") ? "stop"
    : ["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY", "refusal", "content_filter", "sensitive"].includes(finish ?? "")
      ? "content_filter" : "unknown";
  return {
    text, finishReason: normalized, ...(finish === undefined ? {} : { providerFinishReason: finish }),
    returnedModel: model ?? null, resolvedModel: model ?? "",
    system_fingerprint: word(data.system_fingerprint) ?? null, usage, latencyMs,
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
    if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length)
      throw new TransportError("invalid_response");
    return parse(req, value, Date.now() - start);
  } catch {
    throw new TransportError(signal.aborted ? "timeout" : "invalid_response");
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
export const pilotWireBytes = (req: Request) => Buffer.byteLength(JSON.stringify(pilotPayload(req)));
export const pilotInputBound = (req: Request) => pilotWireBytes(req) + 32 * (req.messages.length + 1);

export function pilotProvider(student: Provider = liveStudent, other: Provider = worker): Provider {
  let drift = false;
  const route: Provider = (req) => {
    if (drift) throw new TransportError("model_version_drift");
    const reply = req.role === "student" ? student(req) : other(req);
    if (
      ((reply.resolvedModel && reply.resolvedModel !== req.model.pinnedVersion) ||
        (reply.returnedModel != null && reply.returnedModel !== req.model.pinnedVersion))
    )
      drift = true;
    return reply;
  };
  route.pilot = true;
  route.requestBytes = (req) => {
    if (req.role === "student") return Buffer.byteLength(studentPayload(req));
    const bound = pilotInputBound(req);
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
