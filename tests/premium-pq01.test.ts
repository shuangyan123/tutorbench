import assert from "node:assert/strict";
import { test } from "node:test";
import { pilotTransportPolicy, preResponseFailure, safeTransportCause } from "../src/premium/pilot-transport.js";
import { pilotHttp, pilotPayload, pilotProvider } from "../src/premium/pilot-http.js";
import { approvedJudgeRequest, judgeContract, judgeRequestReceipt } from "../src/premium/pq01-judge-contract.js";
import { executionConfigVersion, pilotPriceTable, validatePilotPrices } from "../src/premium/pq01-execution.js";
import { budgetPreflight, allowDispatch } from "../src/premium/pilot.js";
import { Session, TransportError, type Request, type Provider } from "../src/premium/provider.js";
import lock from "../src/premium/pq01-p1-v4.lock.json" with { type: "json" };
import { fixture, reply, storage } from "./premium-fixture.js";
import { safeJson } from "../src/premium/store.js";
import { j6Reachability, p1Reservation } from "../src/premium/p1-matrix.js";
import { describeRejectedBallot } from "../src/premium/p1-rejected.js";
import { p1JudgeRequest } from "../src/premium/scoring.js";
import { runBatch } from "../src/premium/batch.js";

const expectedRoutes = {
  openai: ["https://api.openai.com/v1/chat/completions", "gpt-6.2-sol", "Authorization"],
  google: ["https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent", "gemini-4-neon", "x-goog-api-key"],
  anthropic: ["https://api.anthropic.com/v1/messages", "claude-opus-5-5", "x-api-key"],
  zhipu: ["https://open.bigmodel.cn/api/paas/v4/chat/completions", "glm-5.4", "Authorization"],
  alibaba: ["https://maas.qianwenaiapi.com/compatible-mode/v1/chat/completions", "qwen4-max", "Authorization"],
  mistral: ["https://api.mistral.ai/v1/chat/completions", "mistral-large-4-0", "Authorization"],
  minimax: ["https://api.minimax.cn/v1/chat/completions", "MiniMax-M3.1-Flash", "Authorization"],
} as const;

for (const m of lock.models.filter((m) => m.role !== "student"))
  test("PQ-01 offline wire and receipt: " + m.id, async () => {
    const req: Request = {
      role: m.role === "tutor" ? "tutor" : "judge",
      model: { ...m, label: undefined },
      system: "setup only",
      messages: [{ role: "user", content: "question" }],
      ...(m.role === "judge" ? approvedJudgeRequest({ ...m, label: undefined }) :
        { params: { temperature: null, maxOutputTokens: 8192 } }),
    };
    const [endpoint, model, auth] = expectedRoutes[m.id as keyof typeof expectedRoutes];
    assert.equal(req.model.requestedModel, model);
    assert.equal(req.model.pinnedVersion, model);
    const body = pilotPayload(req);
    const res =
      m.provider === "anthropic"
        ? {
            model: m.requestedModel,
            content: [
              { type: "thinking", thinking: "hidden" },
              { type: "text", text: "visible" },
            ],
            stop_reason: "max_tokens",
            usage: { input_tokens: 6, cache_creation_input_tokens: 1, cache_read_input_tokens: 3, output_tokens: 7 },
          }
        : m.provider === "google"
          ? {
              modelVersion: m.requestedModel,
              candidates: [
                {
                  finishReason: "MAX_TOKENS",
                  content: { parts: [{ thought: true, text: "hidden" }, { text: "visible" }] },
                },
              ],
              usageMetadata: {
                promptTokenCount: 10,
                totalTokenCount: 17,
                thoughtsTokenCount: 3,
                candidatesTokenCount: 4,
                cachedContentTokenCount: 3,
              },
            }
          : {
              model: m.requestedModel,
              system_fingerprint: "rev",
              choices: [{ message: { content: "visible", reasoning_content: "hidden" }, finish_reason: "length" }],
              usage: {
                prompt_tokens: 10,
                completion_tokens: 7,
                prompt_tokens_details: { cached_tokens: 3, cache_write_tokens: 1 },
                completion_tokens_details: { reasoning_tokens: 3, text_tokens: 7 },
              },
            };
    const api = await pilotHttp(req, "fixture", async (url, init) => {
      assert.equal(String(url), endpoint);
      assert.equal(init?.redirect, "error");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get(auth), auth === "Authorization" ? "Bearer fixture" : "fixture");
      for (const other of ["Authorization", "x-api-key", "x-goog-api-key"].filter(h => h !== auth))
        assert.equal(headers.get(other), null);
      const b = JSON.parse(String(init?.body));
      if (m.provider === "google") {
        assert.match(String(url), /:generateContent$/u);
        assert.equal(b.systemInstruction.parts[0].text, req.system);
        assert.equal(b.contents[0].parts[0].text, "question");
        assert.deepEqual(b.generationConfig, { maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: "HIGH" } });
      } else if (m.provider === "anthropic") {
        assert.equal(b.system, req.system);
        assert.deepEqual(b.messages, req.messages);
        assert.equal(b.output_config.effort, "high");
        assert.equal(b.max_tokens, 8192);
        assert.equal(b.service_tier, "standard_only");
        assert.equal(headers.get("anthropic-version"), "2023-06-01");
        assert.deepEqual(b.thinking, { type: "adaptive" });
      } else {
        assert.equal(b.model, m.requestedModel);
        assert.deepEqual(b.messages, [{ role: "system", content: req.system }, ...req.messages]);
        assert.equal(b.max_tokens ?? b.max_completion_tokens, req.params.maxOutputTokens);
        if (m.id === "minimax") {
          assert.equal(b.thinking, undefined);
          assert.equal(b.reasoning_split, true);
          assert.equal(b.max_completion_tokens, 16384);
          assert.equal(b.max_tokens, undefined);
          assert.equal(b.temperature, undefined);
          assert.equal(b.reasoning_effort, "medium");
          assert.equal(b.service_tier, undefined);
        } else if (m.id === "alibaba") {
          assert.equal(b.reasoning_effort, undefined);
          assert.equal(b.enable_thinking, true);
          assert.equal(b.thinking_budget, 5120);
          assert.equal(b.temperature, 0);
        } else {
          assert.equal(b.reasoning_effort, "high");
          if (req.role === "judge") {
            assert.equal(b.temperature, 0);
            assert.equal(b.service_tier, "standard_only");
          }
        }
        if (m.id === "openai") {
          assert.equal(b.service_tier, "default");
          assert.equal(b.store, false);
          assert.equal(b.max_completion_tokens, 8192);
        }
        if (m.id === "zhipu") {
          assert.deepEqual(b.thinking, { type: "enabled" });
          assert.equal(b.max_tokens, 8192);
        }
        if (m.id === "alibaba") {
          assert.equal(b.enable_thinking, true);
          assert.equal(b.max_completion_tokens, 8192);
        }
        if (["mistral", "alibaba"].includes(m.id)) {
          assert.equal(b.response_format.type, "json_schema");
          assert.equal(b.response_format.json_schema.strict, true);
          assert.deepEqual(b.response_format.json_schema.schema.properties.overall.properties.transfer,
            { type: "string", enum: ["not_offered", "declined", "solved", "solved_after_hint", "unsolved"] });
        } else assert.equal(b.response_format, undefined);
      }
      assert.deepEqual(b, body);
      return Response.json(res);
    });
    assert.equal(api.text, "visible");
    assert.equal(api.finishReason, "length");
    assert.equal(api.returnedModel, m.requestedModel);
    assert.deepEqual(
      [api.usage?.inputTokens, api.usage?.outputTokens, api.usage?.cacheHitTokens, api.usage?.cacheMissTokens],
      [10, 7, 3, 7],
    );
    if (m.id !== "anthropic") {
      assert.equal(api.usage?.reasoningTokens, 3);
      assert.equal(api.usage?.visibleOutputTokens, 4);
    } else {
      assert.equal(api.usage?.reasoningTokens, undefined);
      assert.equal(api.usage?.visibleOutputTokens, undefined);
    }
    const truncated = new Session(Object.assign(() => api, { pilot: true }), fixture().e.config.prices, 100, 0);
    assert.throws(() => truncated.call(req), /output_truncated/u);
    assert.equal(truncated.calls[0]?.truncated, true);
    assert.equal(truncated.calls[0]?.providerFinishReason,
      m.id === "google" ? "MAX_TOKENS" : m.id === "anthropic" ? "max_tokens" : "length");
    assert.ok(truncated.calls[0]?.usd);
    const cfg = fixture().e.config;
    let calls = 0;
    const session = new Session(
      Object.assign(() => ({ ...api, finishReason: "stop", resolvedModel: calls++ ? "different" : m.requestedModel }), { pilot: true }),
      cfg.prices,
      100,
      0,
    );
    session.call(req);
    if (req.role === "judge") assert.deepEqual(session.calls[0]?.pilotParameters, judgeRequestReceipt(req));
    assert.doesNotThrow(() => safeJson(session.calls));
    assert.equal(session.calls[0]?.pilotRoute?.endpoint, endpoint);
    assert.equal(session.calls[0]?.pilotRoute?.executionConfigVersion, executionConfigVersion);
    assert.equal(session.calls[0]?.truncated, false);
    assert.throws(() => session.call(req), /model_version_drift/u);
    assert.equal(calls, 2);
    for (const [status, canRetry] of [
      [400, false],
      [429, true],
      [503, false],
    ] as const)
      await assert.rejects(
        pilotHttp(req, "fixture", async () => new Response(null, { status })),
        (e: unknown) => e instanceof TransportError && e.code === "http_" + status && e.retryable === canRetry,
      );
    await assert.rejects(
      pilotHttp(req, "fixture", async () => Response.json({})),
      (e: unknown) => e instanceof TransportError && !e.retryable,
    );
  });
test("PQ-01 phase reservations retain the exact caps under the approved Judge contract", () => {
  const { config } = fixture().e;
  config.prices = pilotPriceTable();
  for (const phase of ["P1", "P2"] as const) {
    config.budgetUsd = config.hardCapUsd = lock.caps[phase];
    const report = budgetPreflight(phase, config);
    assert.equal(report.withinCap, false);
    assert.ok(report.outputAllowanceUsd! > 0);
    assert.ok(report.allJudgeRepairsOutputAllowanceUsd! > report.outputAllowanceUsd!);
    assert.ok(report.envelopeUsd > report.outputAllowanceUsd!);
    assert.equal(report.callsPerModel.judge, phase === "P1" ? 46 : 24);
    config.judgeConfigVersion = "pq01-draft2";
    assert.throws(() => allowDispatch(phase, config), /judge_contract_version/u);
    config.judgeConfigVersion = judgeContract.version;
    assert.doesNotThrow(() => allowDispatch(phase, config));
    if (phase === "P1") {
      config.budgetUsd--;
      assert.throws(() => allowDispatch(phase, config), /p1_fixed_budget/u);
    }
    config.hardCapUsd++;
    assert.throws(() => budgetPreflight(phase, config), /hard_cap/u);
  }
});
test("PQ-01 confirmed nondispatch retries once, cache writes are reserved and billed", () => {
  const model = fixture().e.config.tutors[0]!;
  const req: Request = { role: "tutor", model, system: "s", messages: [], params: { maxOutputTokens: 8192 } };
  let attempts = 0;
  const mock: Provider = () => {
    if (!attempts++) throw new TransportError("not_dispatched", true, 0);
    return {
      ...reply("visible", model.pinnedVersion),
      usage: { inputTokens: 10, cacheHitTokens: 2, cacheMissTokens: 8, cacheWriteTokens: 5, outputTokens: 2 },
    };
  };
  const cfg = fixture().e.config;
  const s = new Session(
    mock,
    {
      ...cfg.prices,
      models: [
        {
          model: model.id,
          cacheHitInputUsdPerMillion: 1,
          inputUsdPerMillion: 2,
          cacheWriteUsdPerMillion: 4,
          outputUsdPerMillion: 8,
          date: "2026-11-30",
          source: "https://example.org",
        },
      ],
    },
    1,
    0,
    1,
    () => {},
  );
  s.call(req);
  assert.equal(s.calls[0]?.usd, 0);
  assert.equal(s.calls[1]?.usd, (2 + 16 + 10 + 16) / 1e6);
});
test("a pilot budget stop survives restart and resumes only with an explicit top-up", (t) => {
  const { e } = fixture(),
    { store } = storage(t);
  e.config.budgetUsd = 0.01;
  e.config.hardCapUsd = 25;
  const execution = { ...e, mode: "live_evaluation" as const };
  assert.equal(runBatch(store, execution).status, "budget_stop");
  assert.ok(store.records(e.config.batchId)[0]!.calls.some((c) => c.role === "student"));
  assert.equal(runBatch(store, execution).status, "budget_stop");
  e.config.budgetUsd = 1;
  assert.throws(() => runBatch(store, execution), /top_up/u);
  assert.equal(runBatch(store, { ...execution, topUp: true }).status, "complete");
  const roles = new Set(store.records(e.config.batchId).flatMap((r) => r.calls.map((c) => c.role)));
  assert.deepEqual(roles, new Set(["student", "tutor", "judge"]));
});

test("PQ-01 tutor identity drift stops across dialogues and after reopening the batch", (t) => {
  const { e } = fixture(), { store } = storage(t);
  let jobs = 0, dispatches = 0;
  const execution = { ...e, mode: "live_evaluation" as const, provider(job: Parameters<typeof e.provider>[0]) {
    const base = e.provider(job), current = ++jobs;
    const route = pilotProvider(base, req => {
      dispatches++;
      if (current === 2 && req.role === "tutor")
        return { ...reply("wrong deployment", "other-version"), returnedModel: "other-version", providerFinishReason: "stop" };
      const stable = base(req);
      return { ...stable, returnedModel: stable.resolvedModel };
    });
    route.requestBytes = () => 200;
    return route;
  } };
  assert.equal(runBatch(store, execution).status, "model_version_drift");
  assert.equal(jobs, 2);
  const rows = store.records(e.config.batchId);
  assert.equal(rows.length, 2);
  const failed = rows.find(r => r.calls.some(c => c.error === "model_version_drift"))!;
  assert.equal(failed.calls.length, 1);
  assert.equal(failed.attempts[0]?.reason, "model_version_drift");
  const call = failed.calls[0]!;
  assert.equal(call.returnedModel, "other-version");
  assert.equal(call.resolvedModel, "other-version");
  assert.equal(call.providerFinishReason, "stop");
  assert.deepEqual(call.usage, { inputTokens: 10, outputTokens: 5 });
  assert.equal(call.usd, 0.00002);
  assert.ok(call.reservedUsd > call.usd!);
  assert.equal(call.costEstimated, true);
  assert.equal(call.costReconciliation, "pending");
  assert.ok(call.responseTextSha256);
  const spent = dispatches;
  assert.equal(runBatch(store, execution).status, "model_version_drift");
  assert.equal(dispatches, spent);
  assert.equal(jobs, 2);
});

test("PQ-01 Qianwen CNY tariff reconciles known hits and keeps unknown cache usage conservative", async () => {
  const model = lock.models.find(m => m.id === "alibaba")!;
  const req: Request = { role: "judge", model: { ...model, label: undefined }, system: "s", messages: [], ...approvedJudgeRequest({ ...model, label: undefined }) };
  const parse = (promptDetails: object) => pilotHttp(req, "fixture", async () => Response.json({
    model: model.requestedModel, choices: [{ message: { content: "{}", reasoning_content: "hidden" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 4, prompt_tokens_details: promptDetails,
      completion_tokens_details: { reasoning_tokens: 1, text_tokens: 4 } },
  }));
  const prices = pilotPriceTable();
  const rate = prices.models!.find(m => m.model === "alibaba")!;
  const measured = await parse({ cached_tokens: 3, cache_write_tokens: 0 });
  const unknown = await parse({});
  for (const [response, estimated] of [[measured, false], [unknown, true]] as const) {
    const session = new Session(Object.assign(() => response, { pilot: true }), prices, 1, 0);
    session.call(req);
    const call = session.calls[0]!;
    const expectedCny = (estimated ? 10 * 12.5 : 3 * 0.5 + 7 * 10) / 1e6 + 4 * 30 / 1e6;
    assert.equal(call.cache?.hitTokens, estimated ? null : 3);
    assert.equal(call.cache?.hitUsdPerMillion, rate.cacheHitInputUsdPerMillion);
    assert.equal(call.usage?.visibleOutputTokens, 3);
    assert.ok(Math.abs(call.nativeCost!.amount - expectedCny) < 0.00000001);
    assert.equal(call.nativeCost?.tariff.currency, "CNY");
    assert.equal(call.costEstimated, estimated);
    assert.equal(call.costReconciliation, estimated ? "pending" : undefined);
    assert.doesNotThrow(() => safeJson(call));
  }
});

test("PQ-01 rejects accepted price table details drifting in either direction", () => {
  const change = (fn: (rate: NonNullable<ReturnType<typeof pilotPriceTable>["models"]>[number]) => void) => {
    const prices = pilotPriceTable();
    fn(prices.models!.find(m => m.model === "alibaba")!);
    assert.throws(() => validatePilotPrices(prices), /pilot.prices/u);
  };
  assert.doesNotThrow(() => validatePilotPrices(pilotPriceTable()));
  change(r => { r.outputUsdPerMillion++; });
  change(r => { r.inputUsdPerMillion--; });
  change(r => { r.cacheHitInputUsdPerMillion = undefined; });
  change(r => { r.native!.read = 1; });
  change(r => { r.native!.fx.usdPerEur = 1; });
  change(r => { r.native = undefined; });
  change(r => { r.source = "https://example.org"; });
});

test("PQ-01 preserves empty cap stops and refuses more dispatch after a billed cap violation", async () => {
  const model = lock.models.find(m => m.id === "google")!;
  const req: Request = { role: "tutor", model: { ...model, label: undefined }, system: "s", messages: [], params: { maxOutputTokens: 8192 } };
  const callWith = (output: number) => pilotHttp(req, "fixture", async () => Response.json({
    modelVersion: model.requestedModel, candidates: [{ finishReason: "MAX_TOKENS" }],
    usageMetadata: { promptTokenCount: 10, totalTokenCount: 10 + output, thoughtsTokenCount: output, candidatesTokenCount: 0 },
  }));
  const empty = await callWith(8192), exceeded = await callWith(8193);
  assert.equal(empty.text, null);
  const prices = fixture().e.config.prices;
  const truncated = new Session(Object.assign(() => empty, { pilot: true }), prices, 1, 0);
  assert.throws(() => truncated.call(req), /output_truncated/u);
  assert.equal(truncated.calls[0]?.usage?.visibleOutputTokens, 0);
  let dispatched = 0;
  const cap = new Session(Object.assign(() => { dispatched++; return exceeded; }, { pilot: true }), prices, 1, 0);
  assert.throws(() => cap.call(req), /output_limit_exceeded/u);
  assert.equal(cap.calls[0]?.usage?.outputTokens, 8193);
  assert.ok(cap.calls[0]!.usd! > 8192 * 2 / 1e6);
  assert.throws(() => cap.call(req), /output_limit_exceeded/u);
  assert.equal(dispatched, 1);
});

test("PQ-01 Mistral context cutoff cannot be accepted as a Judge ballot", async () => {
  const model = lock.models.find(m => m.id === "mistral")!;
  const req: Request = { role: "judge", model: { ...model, label: undefined }, system: "s", messages: [], ...approvedJudgeRequest({ ...model, label: undefined }) };
  const parsed = await pilotHttp(req, "fixture", async () => Response.json({
    model: model.requestedModel, choices: [{ message: { content: "{}" }, finish_reason: "model_length" }],
    usage: { prompt_tokens: 10, completion_tokens: 6 },
  }));
  const session = new Session(Object.assign(() => parsed, { pilot: true }), fixture().e.config.prices, 1, 0);
  assert.throws(() => session.call(req), /output_truncated/u);
  assert.equal(session.calls[0]?.providerFinishReason, "model_length");
  assert.deepEqual(session.calls[0]?.usage, { inputTokens: 10, outputTokens: 6 });
});

test("PQ-01 Judge contract rejects incorrect temperature, version, model identity, and output budget before transport", () => {
  for (const m of lock.models.filter(m => m.role === "judge")) {
    const model = { ...m, label: undefined };
    const req: Request = { role: "judge", model, system: "fixture", messages: [], ...approvedJudgeRequest(model) };
    assert.doesNotThrow(() => pilotPayload(req));
    assert.throws(() => pilotPayload({ ...req, params: { ...req.params, temperature: 1 } }), /judge_parameters/u);
    assert.throws(() => pilotPayload({ ...req, params: { ...req.params, maxOutputTokens: 4096 } }), /judge_parameters/u);
    assert.throws(() => pilotPayload({ ...req, judgeContractVersion: "pq01-draft2-provider-params-v2" }), /judge_parameters/u);
    assert.throws(() => pilotPayload({ ...req, model: { ...model, pinnedVersion: "other" } }), /model_or_route/u);
  }
});

test("PQ-01 pins each Judge's HTTPS transport budget", () => {
  const long = { nativeHttps: true, httpMs: 600_000, workerMs: 630_000 };
  const standard = { nativeHttps: false, httpMs: 120_000, workerMs: 130_000 };
  for (const m of lock.models.filter(m => m.role === "judge"))
    assert.deepEqual(pilotTransportPolicy(m.provider, true), m.provider === "mistral"
      ? { nativeHttps: true, httpMs: 1_200_000, workerMs: 1_230_000 } : long);
  assert.deepEqual(pilotTransportPolicy("mistral"), long);
  for (const provider of ["alibaba", "minimax", "openai", "google", "anthropic", "zhipu"])
    assert.deepEqual(pilotTransportPolicy(provider), standard);
});

test("PQ-01 transport diagnostics keep only allowlisted causes and preserve conservative retry behavior", async () => {
  const m = lock.models.find(m => m.id === "mistral")!;
  const model = { ...m, label: undefined };
  const req: Request = { role: "judge", model, system: "fixture", messages: [], ...approvedJudgeRequest(model) };
  for (const [causeCode, code, diagnostic, retryable] of [
    ["UND_ERR_CONNECT_TIMEOUT", "timeout", "connect_timeout", false],
    ["ECONNREFUSED", "not_dispatched", "connect_failure", true],
    ["ERR_TLS_CERT_ALTNAME_INVALID", "provider_error", "tls_handshake", false],
    ["UND_ERR_HEADERS_TIMEOUT", "timeout", "headers_wait", false],
    ["untrusted error text", "provider_error", "pre_response", false],
  ] as const) {
    const cause = Object.assign(new Error("private context"), { code: causeCode });
    await assert.rejects(pilotHttp(req, "fixture", async () => { throw new TypeError("private URL", { cause }); }),
      (e: unknown) => e instanceof TransportError && e.code === code && e.diagnostic === diagnostic &&
        e.causeCode === safeTransportCause(cause) && e.retryable === retryable && !e.message.includes("private"));
  }
  const aborted = new AbortController();
  aborted.abort();
  assert.equal(preResponseFailure(aborted.signal.reason, true, "headers_wait").diagnostic, "headers_wait");
  await assert.rejects(pilotHttp(req, "fixture", async () => new Response(new ReadableStream({
    start(controller) { controller.error(Object.assign(new Error("body content"), { code: "UND_ERR_BODY_TIMEOUT" })); },
  }))), (e: unknown) => e instanceof TransportError && e.code === "timeout" && e.diagnostic === "body_read" &&
    e.causeCode === "UND_ERR_BODY_TIMEOUT" && !e.retryable);
});

test("P1 v4 locks separate initial and repair wire bytes without mutating the user JSON", () => {
  const m = lock.models.find(m => m.id === "alibaba")!;
  const model = { ...m, label: undefined };
  const initial = p1JudgeRequest(model, "en", "Authorized rubric", '{"frozen":true}');
  const repair = p1JudgeRequest(model, "en", "Authorized rubric", '{"frozen":true}', true);
  assert.deepEqual(initial.messages, repair.messages);
  assert.match(repair.system, /previous ballot failed/u);
  assert.notEqual(p1Reservation(initial).wireSha256, p1Reservation(repair).wireSha256);
  assert.equal(p1Reservation(initial).outputBound, 8202);
  assert.equal(Reflect.get(pilotPayload(initial), "max_completion_tokens"), 8192);
  const path = "Invalid premium field: judge.overall.transfer";
  assert.equal(describeRejectedBallot('{"overall":{}}', path).actualType, "missing");
  assert.deepEqual(describeRejectedBallot('{"overall":{"transfer":["solved"]}}', path).actualValue, ["solved"]);
});

test("P1 v4 treats a known cutoff as local and an unknown authorization response as global", () => {
  const model = { ...lock.models.find(m => m.id === "minimax")!, label: undefined };
  const req = p1JudgeRequest(model, "en", "fixture", "{}");
  const seen: number[] = [];
  let attempted = 0;
  const route: Provider = Object.assign(() => {
    attempted++;
    if (attempted === 2) throw new TransportError("http_401");
    return { ...reply({}, model.pinnedVersion), finishReason: "length", usage: {inputTokens: 120, outputTokens: 500, reasoningTokens: 100} };
  }, { pilot: true, p1Reservation, p1Rejected: (_raw: string, _reason: string, n: number) => seen.push(n) });
  const session = new Session(route, pilotPriceTable(), 1, 0);
  assert.throws(() => session.call(req), /output_truncated/u);
  assert.deepEqual(seen, [1]);
  assert.equal(session.stopReason, null);
  assert.throws(() => session.call(req), /http_401/u);
  assert.throws(() => session.call(req), /http_401/u);
  assert.equal(attempted, 2);
  assert.equal(session.calls[1]?.usd, session.calls[1]?.reservedUsd);
});

test("P1 J6 keeps frozen denominators and stops only when the optimistic bound fails", () => {
  const samples = Array.from({ length: 46 }, (_, i) => ({ critical: i < 26 }));
  const judges = ["alibaba", "mistral", "minimax"];
  const incomplete = { critical: false, validJudges: new Set(["alibaba", "mistral"]) };
  const initial = j6Reachability(samples, judges, []);
  assert.deepEqual(initial.criticalPanels, { upperBound: 26, required: 26 });
  assert.deepEqual(initial.otherPanels, { upperBound: 20, required: 19 });
  assert.equal(initial.perJudge.minimax!.required, 44);
  assert.equal(j6Reachability(samples, judges, [incomplete]).reachable, true);
  assert.equal(j6Reachability(samples, judges, [incomplete, incomplete]).reachable, false);
  assert.equal(j6Reachability(samples, judges, [{ ...incomplete, critical: true }]).reachable, false);
});

test("P1 v5 Mistral headers timeout is exercised without waiting or sending network traffic", async () => {
  assert.deepEqual(pilotTransportPolicy("mistral", true), { nativeHttps: true, httpMs: 1_200_000, workerMs: 1_230_000 });
  assert.deepEqual(pilotTransportPolicy("alibaba", true), { nativeHttps: true, httpMs: 600_000, workerMs: 630_000 });
  assert.deepEqual(pilotTransportPolicy("minimax", true), { nativeHttps: true, httpMs: 600_000, workerMs: 630_000 });
  const model = { ...lock.models.find(m => m.id === "mistral")!, label: undefined };
  const request = p1JudgeRequest(model, "en", "fixture", "{}");
  const clock = new AbortController();
  const offline = async (_url: string, init: RequestInit): Promise<never> => {
    assert.equal(init.signal, clock.signal);
    clock.abort();
    throw preResponseFailure(clock.signal.reason, clock.signal.aborted, "headers_wait");
  };
  await assert.rejects(pilotHttp(request, "offline-only", offline, clock.signal), (error: unknown) =>
    error instanceof TransportError && error.code === "timeout" && error.diagnostic === "headers_wait" && !error.retryable);
});
