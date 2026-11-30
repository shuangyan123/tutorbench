import assert from "node:assert/strict";
import { test } from "node:test";
import { pilotHttp, pilotPayload } from "../src/premium/pilot-http.js";
import { budgetPreflight, allowDispatch } from "../src/premium/pilot.js";
import { Session, TransportError, type Request, type Provider } from "../src/premium/provider.js";
import lock from "../src/premium/pq01.lock.json" with { type: "json" };
import { fixture, reply, storage } from "./premium-fixture.js";
import { safeJson } from "../src/premium/store.js";
import { runBatch } from "../src/premium/batch.js";

for (const m of lock.models.filter((m) => m.role !== "student"))
  test("PQ-01 offline wire and receipt: " + m.id, async () => {
    const req: Request = {
      role: m.role === "tutor" ? "tutor" : "judge",
      model: { ...m, label: undefined },
      system: "setup only",
      messages: [{ role: "user", content: "question" }],
      params: { temperature: m.role === "judge" ? 0 : null, maxOutputTokens: 8192 },
    };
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
                completion_tokens_details: { reasoning_tokens: 3 },
              },
            };
    const api = await pilotHttp(req, "fixture", async (url, init) => {
      assert.equal(init?.redirect, "error");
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
      } else {
        assert.equal(b.model, m.requestedModel);
        assert.deepEqual(b.messages, [{ role: "system", content: req.system }, ...req.messages]);
        assert.equal(b.max_tokens ?? b.max_completion_tokens, 8192);
        if (m.id !== "minimax") assert.equal(b.reasoning_effort, "high");
        if (req.role === "judge") assert.equal(b.temperature, 0);
        if (["mistral", "alibaba"].includes(m.id)) assert.deepEqual(b.response_format, { type: "json_object" });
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
    if (m.id !== "anthropic") assert.equal(api.usage?.reasoningTokens, 3);
    const cfg = fixture().e.config;
    let calls = 0;
    const session = new Session(
      Object.assign(() => ({ ...api, resolvedModel: calls++ ? "different" : m.requestedModel }), { pilot: true }),
      cfg.prices,
      100,
      0,
    );
    session.call(req);
    assert.doesNotThrow(() => safeJson(session.calls));
    if (req.role === "tutor") assert.equal(session.calls[0]?.truncated, true);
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
test("PQ-01 conservative phase reservations and incompatible judge prevent dispatch", () => {
  const { config } = fixture().e;
  for (const phase of ["P1", "P2"] as const) {
    config.budgetUsd = config.hardCapUsd = lock.caps[phase];
    const report = budgetPreflight(phase, config);
    assert.ok(report.outputAllowanceUsd > report.hardCapUsd);
    assert.ok(report.envelopeUsd > report.outputAllowanceUsd);
    assert.throws(() => allowDispatch(phase, config), /blocked/u);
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
