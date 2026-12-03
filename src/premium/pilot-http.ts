import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBoundedJson, cancelResponseBody } from "../transport/response-body.js";
import { liveStudent } from "./calibration.js";
import { childEnvironment } from "./child-environment.js";
import { CallError, TransportError, type Request, type Reply, type Provider } from "./provider.js";
import { lockedModel } from "./pq01-execution.js";
import { judgeRequestReceipt } from "./pq01-judge-contract.js";
import { bodyFailure, pilotHttpsSend, pilotTransportPolicy, preResponseFailure, safeTransportCause, type PilotSend } from "./pilot-transport.js";
import { invalid } from "./schema.js";
import { studentPayload } from "./student-http.js";

import { judgeWireSchema } from "./judge.js";

const P1_JUDGE_WORKER = "--p1-judge";

function endpoint(req: Request) {
  const model = lockedModel(req.model);
  if (!model?.route || !model.credentialEnv || model.role !== req.role) invalid("pilot.model_or_route");
  return { ...model.route, credentialEnv: model.credentialEnv };
}
export function pilotPayload(req: Request) {
  endpoint(req);
  const provider = req.model.provider,
    model = req.model.requestedModel,
    limit = req.params.maxOutputTokens;
  if (req.role === "judge") {
    const { request } = judgeRequestReceipt(req);
    return {
      model, messages: [{ role: "system", content: req.system }, ...req.messages],
      ...("thinkingBudget" in request
        ? { enable_thinking: true, thinking_budget: request.thinkingBudget }
        : { reasoning_effort: request.reasoningSetting }),
      [request.outputLimitField]: request.maxOutputTokens,
      ...(request.temperature === null ? {} : { temperature: request.temperature }),
      ...("serviceTier" in request ? { service_tier: request.serviceTier } : {}),
      ...("reasoningSplit" in request ? { reasoning_split: request.reasoningSplit } : {}),
      ...(request.responseFormat === "json_schema" ? {
        response_format: { type: "json_schema", json_schema: { name: "judge_ballot", strict: true, schema: judgeWireSchema } },
      } : {}),
    };
  }
  if (limit !== 8192) invalid("pilot.params");
  if (req.responseFormat !== undefined || req.params.temperature != null ||
      Object.keys(req.params).some(k => k !== "maxOutputTokens" && k !== "temperature")) invalid("pilot.tutor_setup");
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
      service_tier: "standard_only",
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      system: req.system,
      messages: req.messages,
    };
  return {
    model,
    messages: [{ role: "system", content: req.system }, ...req.messages],
    ...(provider === "openai" ? { max_completion_tokens: limit, service_tier: "default", store: false } : { max_tokens: limit }),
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
  const judge = req.role === "judge";
  if (judge && provider === "mistral" && data.service_tier != null &&
      data.service_tier !== "standard" && data.service_tier !== "standard_only")
    throw new TransportError("model_version_drift");
  const model = word(data[endpoint(req).returnedIdentityField]);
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
      writes = count(u.cache_creation_input_tokens) ?? 0;
    // 思考摘要的文本长度不能反推实际计费的推理或可见 tokens。
    usage = bill(input === undefined ? undefined : count(input + hit + (writes ?? 0)), count(u.output_tokens), hit, undefined, undefined, writes);
  } else {
    const choice = parts(data.choices)[0] ?? {};
    const message = record(choice.message);
    if (judge && (parts(data.choices).length !== 1 || (Array.isArray(message.tool_calls) && message.tool_calls.length) ||
        message.function_call != null || (typeof message.refusal === "string" && message.refusal)))
      throw new TransportError("invalid_response");
    const content = message.content;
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
    const input = count(u.prompt_tokens);
    if (judge && u.total_tokens !== undefined && input !== undefined && output !== undefined &&
        u.total_tokens !== input + output) throw new TransportError("unknown_cost");
    usage = bill(
      input, output,
      count(inputDetails.cached_tokens ?? u.cached_tokens ?? u.prompt_cache_hit_tokens), reasoning, visible,
      count(inputDetails.cache_write_tokens ?? inputDetails.cache_creation_input_tokens ?? inputDetails.cache_creation_tokens),
    );
  }
  const normalized = ["MAX_TOKENS", "CONTINUATION", "max_tokens", "length", "model_length", "model_context_window_exceeded"].includes(finish ?? "") ? "length"
    : ["STOP", "end_turn", "stop_sequence", "stop"].includes(finish ?? "") ? "stop"
    : ["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY", "refusal", "content_filter", "sensitive"].includes(finish ?? "")
      ? "content_filter" : "unknown";
  return {
    text, finishReason: normalized, ...(finish === undefined ? {} : { providerFinishReason: finish }),
    returnedModel: model ?? null, resolvedModel: model ?? "",
    system_fingerprint: word(data.system_fingerprint) ?? null, usage, latencyMs,
  };
}
export async function pilotHttp(req: Request, key: string, send: PilotSend,
  signal = AbortSignal.timeout(pilotTransportPolicy(req.model.provider).httpMs)) {
  const route = endpoint(req),
    body = JSON.stringify(pilotPayload(req));
  const start = Date.now();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (route.auth === "x-goog-api-key") headers["x-goog-api-key"] = key;
  else if (route.auth === "x-api-key")
    Object.assign(headers, { "x-api-key": key, "anthropic-version": "2023-06-01" });
  else headers.Authorization = "Bearer " + key;
  let response: Awaited<ReturnType<PilotSend>>;
  try {
    response = await send(route.endpoint, { method: "POST", redirect: "error", signal, headers, body });
  } catch (error) {
    throw preResponseFailure(error, signal.aborted);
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
  } catch (error) {
    if (error instanceof TransportError) throw error;
    throw bodyFailure(error, signal.aborted);
  }
}
function worker(req: Request, p1Judge = false): Reply {
  if (p1Judge && req.role !== "judge") invalid("pilot.p1_judge_transport");
  const name = endpoint(req).credentialEnv;
  const key = process.env[name];
  if (!key) throw new TransportError("not_dispatched");
  const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...(p1Judge ? [P1_JUDGE_WORKER] : [])], {
    env: { ...childEnvironment("local"), [name]: key },
    input: JSON.stringify(req),
    encoding: "utf8",
    timeout: pilotTransportPolicy(req.model.provider, p1Judge).workerMs,
    maxBuffer: 1_000_000,
    windowsHide: true,
  });
  if (result.error) {
    const cause = safeTransportCause(result.error);
    if (cause === "ETIMEDOUT") throw new TransportError("timeout", false, undefined, undefined, "worker_deadline", cause);
    throw new TransportError("provider_error", false, undefined, undefined, "worker_spawn", cause);
  }
  if (result.status !== 0) throw new TransportError("provider_error", false, undefined, undefined, "worker_failure");
  let out;
  try { out = JSON.parse(result.stdout); }
  catch { throw new TransportError("provider_error", false, undefined, undefined, "worker_protocol"); }
  if (out?.error) throw new TransportError(out.error, out.retryable, out.retryAfterMs, undefined, out.diagnostic, out.causeCode);
  if (!out?.reply) throw new TransportError("provider_error", false, undefined, undefined, "worker_protocol");
  return out.reply;
}
export const pilotWire = (req: Request) => JSON.stringify(pilotPayload(req));
export const pilotWireBytes = (req: Request) => Buffer.byteLength(pilotWire(req));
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
    if (bound > (lockedModel(req.model)?.shortInputTokenLimit ?? Infinity))
      throw new CallError("budget_stop");
    return 2 * bound;
  };
  return route;
}
export function p1JudgeProvider(): Provider {
  return pilotProvider(liveStudent, req => worker(req, true));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const req: Request = JSON.parse(readFileSync(0, "utf8"));
    const p1Judge = process.argv[2] === P1_JUDGE_WORKER;
    if (p1Judge && req.role !== "judge") invalid("pilot.p1_judge_transport");
    const policy = pilotTransportPolicy(req.model.provider, p1Judge);
    const key = process.env[endpoint(req).credentialEnv];
    if (!key) throw new TransportError("not_dispatched");
    const send = policy.nativeHttps ? pilotHttpsSend : fetch;
    const reply = await pilotHttp(req, key, send, AbortSignal.timeout(policy.httpMs));
    process.stdout.write(JSON.stringify({ reply }));
  } catch (e) {
    process.stdout.write(
      JSON.stringify(
        e instanceof TransportError
          ? { error: e.code, retryable: e.retryable, retryAfterMs: e.retryAfterMs, diagnostic: e.diagnostic, causeCode: e.causeCode }
          : { error: "invalid_response" },
      ),
    );
  }
}
