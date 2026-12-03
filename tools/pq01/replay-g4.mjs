// Offline only. Inputs are private frozen materials and the original formal G4 export.
import process from "node:process";
import console from "node:console";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadCards, hash } from "../../dist/src/premium/cards.js";
import { hybridProvider } from "../../dist/src/premium/calibration.js";
import { configSchema, Session } from "../../dist/src/premium/provider.js";
import { runJob } from "../../dist/src/premium/runner.js";
import { replayProvider } from "../../dist/src/premium/replay.js";
import { studentHttp, studentPayload } from "../../dist/src/premium/student-http.js";
import { judgeContract } from "../../dist/src/premium/pq01-judge-contract.js";
import lock from "../../src/premium/pq01-p1-v4.lock.json" with { type: "json" };
import { pilotProvider } from "../../dist/src/premium/pilot-http.js";

const [cards, tapePath, cfg, ledger] = process.argv.slice(2);
const json = (path) => JSON.parse(readFileSync(path));
const asset = loadCards(cards).find(a => a.card.id === "pq-01-quadratic-roots");
assert.ok(asset);
const config = configSchema(json(cfg), "config");
assert.equal(asset.contentHash, "sha256:49abd44e40ae2b2c7d696e0a513767a1ee5a79292e57384f67551196851ed046");
assert.equal(
  hash(readFileSync(tapePath, "utf8")),
  "sha256:5713db085391c9e526fda641c6c3192ac986a950d858c0d0efffeb3f5ed844c1",
);
const tape = json(tapePath);
const records = readdirSync(ledger)
  .filter((n) => n.endsWith(".json"))
  .map((n) => json(join(ledger, n)))
  .filter((r) => r.batchId === "pq01-v1.2.2-pro-g4");
assert.equal(new Set(records.map((r) => r.runId)).size, 30);
const material = [];
let rejected = 0,
  requests = 0;
const judges = lock.models.filter(model => model.role === "judge")
  .map(({ id, provider, developer, requestedModel, pinnedVersion }) => ({ id, provider, developer, requestedModel, pinnedVersion }));
for (const record of records) {
  const evidence = new Map();
  for (const attempt of record.attempts) {
    for (const line of attempt.transcript) if (line.model) evidence.set(line.checks.call, line.model.raw);
    for (const entry of attempt.rejected) {
      evidence.set(entry.call, entry.text);
      rejected++;
    }
  }
  const tutor = config.tutors.find((t) => t.id === record.tutor.id);
  const job = { asset, lang: record.card.lang, tutor, runId: record.runId, repeatIndex: record.repeat.index };
  const calls = record.calls.filter((c) => c.role === "student");
  const bodies = [];
  for (const evaluation of [false, true]) {
    let cursor = 0;
    const pending = [];
    const student = (req) => {
      const c = calls[cursor++];
      // Historical requestHash covers the complete request, including system and every history message.
      assert.equal(hash(JSON.stringify(req)), c.requestHash);
      assert.equal(req.historyHash, c.historyHash);
      const raw = evidence.get(c.n);
      assert.equal(typeof raw, "string");
      const body = studentPayload(req);
      if (!evaluation) bodies.push(body);
      else assert.equal(body, bodies[cursor - 1]);
      const parsed = JSON.parse(body);
      assert.deepEqual(
        [parsed.model, parsed.response_format, parsed.thinking, parsed.reasoning_effort, parsed.max_tokens],
        ["deepseek-v4-pro", { type: "json_object" }, { type: "enabled" }, "high", 8192],
      );
      pending.push(
        studentHttp(req, "offline-placeholder", async (_url, options) => {
          assert.equal(options.body, body);
          return globalThis.Response.json({
            model: c.returnedModel,
            choices: [{ message: { content: raw }, finish_reason: c.finishReason }],
          });
        }).then((out) => assert.equal(out.reply?.text, raw)),
      );
      return {
        text: raw,
        resolvedModel: c.resolvedModel,
        returnedModel: c.returnedModel,
        finishReason: c.finishReason,
        system_fingerprint: c.system_fingerprint,
        latencyMs: c.latencyMs,
        usage: c.usage,
      };
    };
    const frames = replayProvider(tape, job, true);
    const evalTutor = {
      id: "openai",
      provider: "openai",
      developer: "openai",
      requestedModel: "gpt-6.2-sol",
      pinnedVersion: "gpt-6.2-sol",
      params: { maxOutputTokens: 8192 },
    };
    const route = evaluation
      ? pilotProvider(student, (req) =>
          req.role === "judge"
            ? { text: "{}", resolvedModel: req.model.pinnedVersion, finishReason: "stop", latencyMs: 0, usage: null }
            : {
                ...frames({ ...req, model: tutor }),
                returnedModel: evalTutor.pinnedVersion,
                resolvedModel: evalTutor.pinnedVersion,
              },
        )
      : hybridProvider(tape, job, student);
    const runConfig = evaluation ? { ...config, kind: "evaluation", judges, tutors: [evalTutor], judgeConfigVersion: judgeContract.version } : config;
    const session = new Session(route, { inputUsdPerMillion: 1, outputUsdPerMillion: 1 }, 100, 0);
    const result = runJob(
      runConfig,
      evaluation ? { ...job, tutor: evalTutor } : job,
      session,
      record.code.gitCommit,
      record.createdAt,
    );
    await Promise.all(pending);
    assert.equal(cursor, calls.length);
    assert.deepEqual(result.attempts, record.attempts);
    assert.deepEqual(result.transcript, record.transcript);
    assert.deepEqual(result.end, record.end);
    const check = session.calls.filter((c) => c.role === "student");
    assert.deepEqual(
      check.map((c) => [c.requestHash, c.historyHash, c.requestParametersHash, c.responseFormat, c.truncated]),
      calls.map((c) => [c.requestHash, c.historyHash, c.requestParametersHash, c.responseFormat, c.truncated]),
    );
  }
  requests += calls.length;
  material.push([record.runId, bodies.map(hash)]);
}
assert.equal(requests, 161);
assert.equal(rejected, 1);
console.log(
  JSON.stringify(
    {
      dialogues: records.length,
      studentRequestsPerMode: requests,
      rejected,
      modes: ["calibration", "evaluation"],
      requestBodyCommitment: hash(JSON.stringify(material.sort())),
      originalWireBytesAvailable: false,
      stateCompared: ["attempts", "transcript", "end"],
      stateFieldsNormalized: [],
      transportFieldsOutsideRequestComparison: [
        "calledAt",
        "latencyMs",
        "usage",
        "cache",
        "reservedUsd",
        "costEstimated",
        "usd",
        "retryDelayMs",
        "system_fingerprint",
      ],
      differences: 0,
    },
    null,
    2,
  ),
);
