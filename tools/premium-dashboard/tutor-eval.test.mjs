/* global fetch, URL, URLSearchParams */
import { setImmediate as yieldTurn } from "node:timers/promises";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { deriveTutorResponseId } from "../../dist/src/corpus/identity.js";
import { loadTutorEvalDataset } from "../../dist/src/datasets/index.js";
import { createWorkbench } from "./workbench-server.mjs";
import { tutorEvalApi } from "./tutor-eval-server.mjs";

const root = join(import.meta.dirname, "../..");

test("B9 frozen evaluation binds selection, confirmation, invocation and complete output", async t => {
  const dataset = await loadTutorEvalDataset();
  const file = randomUUID() + ".json";
  const source = join(root, "artifacts", file);
  mkdirSync(dirname(source), { recursive: true });
  const ids = ["weak-foundation-fractions-001", "fraction-misconception-001"];
  const base = { schemaVersion: 1, corpusId: "synthetic", corpusVersion: "1",
    datasetId: dataset.id, datasetVersion: dataset.version, coverage: "partial", runsPerCase: 2,
    tutor: { provider: "review_workspace", model: "synthetic", promptVersion: "1" },
    createdAt: "2026-08-13T00:00:00.000Z", provenance: "review_workspace" };
  const responses = ids.flatMap(caseId => [2, 1].map(runIndex => {
    const caseVersion = dataset.cases.find(item => item.id === caseId).version;
    const responseId = deriveTutorResponseId({ ...base, caseId, caseVersion, runIndex });
    return { schemaVersion: 1, responseId, caseId, caseVersion, runIndex,
      responseText: "Synthetic private text", provenance: base.provenance };
  }));
  const bytes = JSON.stringify({ ...base, responses });
  const wb = createWorkbench({ root });
  const url = await wb.listen();
  const outputs = new Set();
  t.after(async () => {
    await wb.close();
    rmSync(source, { force: true });
    for (const dir of outputs) rmSync(dir, { recursive: true, force: true });
  });
  async function post(op, body, expected = 200) {
    const response = await fetch(new URL("/api/tutor-eval/" + op, url), {
      method: "POST", headers: { "x-observatory-token": wb.token, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data));
    assert.ok(!JSON.stringify(data).includes("Synthetic private text"));
    return data;
  }
  const form = { file, attempt: 1, caseIds: ids, limit: 1 };
  const confirm = ({ planId, plan }) => ({ planId, planHash: plan.planHash, confirm: true });
  await post("plan", { ...form, judge: {} }, 400);
  await post("plan", { ...form, file: "../bad.json" }, 400);
  writeFileSync(source, bytes.replace(responses[0].responseId, "wrong"));
  await post("plan", form, 409);
  writeFileSync(source, JSON.stringify({ ...base, responses: responses.slice(0, -1) }));
  await post("plan", form, 409);
  writeFileSync(source, bytes);
  const first = await post("plan", form);
  writeFileSync(source, bytes.replace("private", "changed"));
  assert.equal((await post("run", confirm(first), 409)).error, "plan_changed");
  writeFileSync(source, bytes);
  const wrong = await post("plan", form);
  await post("run", { ...confirm(wrong), confirm: false }, 400);
  assert.equal((await post("run", { ...confirm(wrong), planHash: "wrong" }, 409)).error, "plan_changed");
  const fresh = await post("plan", form);
  assert.deepEqual(fresh.plan, first.plan);
  assert.deepEqual(fresh.plan.tasks.map(r => r.runIndex), [1, 2]);
  assert.ok(fresh.plan.tasks.every(r => r.caseId === ids[1] && r.requiresJudge));
  const { planHash, protocol, output } = fresh.plan;
  const path = join(root, output);
  assert.equal(existsSync(dirname(path)), false);
  outputs.add(dirname(path));
  const run = await post("run", confirm(fresh));
  await post("run", confirm(fresh), 404);
  const key = { planHash, protocol, invocationId: run.invocationId };
  await post("stop", { ...key, protocol: "premium" }, 404);
  await post("progress", { ...key, invocationId: randomUUID() }, 404);
  let progress = run;
  for (let i = 0; i < 100 && progress.state === "running"; i++) {
    await sleep(5);
    progress = await post("progress", key);
  }
  assert.equal(progress.state, "completed");
  const { evaluation } = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(evaluation.runId, key.invocationId);
  assert.equal(evaluation.overallScore, null);
  assert.deepEqual(evaluation.caseResults.map(r => [r.caseId, r.runIndex, r.overallScore, r.status]),
    fresh.plan.tasks.map(r => [r.caseId, r.runIndex, null, "error"]));
  assert.equal((await post("run", confirm(await post("plan", form)), 409)).error, "output_exists");
  const original = readFileSync(path);
  writeFileSync(path, "{}");
  assert.equal((await post("progress", key, 409)).error, "integrity");
  writeFileSync(path, original);
  writeFileSync(join(dirname(path), "ledger.jsonl"), "");
  assert.equal((await post("progress", key, 409)).error, "integrity");

  // 直接调同一路由，保证在首个任务后、第二个任务前请求停止。
  const api = tutorEvalApi(root, () => false);
  const invoke = (op, body) => api.routes["POST /api/tutor-eval/" + op](body, new URLSearchParams());
  const next = await invoke("plan", { file, attempt: 2 });
  const target = join(root, next.plan.output);
  assert.equal(existsSync(dirname(target)), false);
  outputs.add(dirname(target));
  const pending = invoke("run", confirm(next));
  assert.equal((await invoke("run", confirm(next)))[1].error, "plan_unknown");
  const started = await pending;
  await yieldTurn();
  const identity = { protocol, invocationId: started.invocationId, planHash: started.planHash };
  assert.equal(invoke("progress", identity).completed, 1);
  assert.equal(invoke("stop", identity).state, "stopping");
  await api.close();
  assert.equal(invoke("progress", identity).state, "stopped");
  assert.equal(existsSync(target), false);
  await post("plan", { ...form, resume: true }, 400);
  const retry = await post("plan", { file, attempt: 3 });
  assert.equal(retry.plan.tasks.length, 4);
  const retryPath = join(root, retry.plan.output);
  assert.equal(existsSync(dirname(retryPath)), false);
  outputs.add(dirname(retryPath));
  const restarted = await post("run", confirm(retry));
  assert.equal(restarted.completed, 0);
  const retryKey = { protocol, invocationId: restarted.invocationId, planHash: restarted.planHash };
  for (let i = 0; i < 100 && (await post("progress", retryKey)).state === "running"; i++) await sleep(5);
  assert.equal((await post("progress", retryKey)).completed, 4);
  assert.equal(JSON.parse(readFileSync(retryPath, "utf8")).evaluation.caseRunCount, 4);
});
