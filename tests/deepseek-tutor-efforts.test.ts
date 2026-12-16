import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadTutorEvalDataset } from "../src/datasets/index.js";
import { deepseekPilot } from "./deepseek-tutor-fixture.js";

test("three-effort Tutor plan is zero-call and uses five existing versioned teaching cases", async (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  const { status, stdout, stderr } = invoke(["plan"]);
  assert.equal(status, 0, stderr);
  const plan = JSON.parse(stdout);
  assert.deepEqual(plan.efforts, ["low", "high", "max"]);
  assert.equal(plan.totalPlannedProviderCalls, 15);
  assert.equal(plan.perEffortCases, 5);
  assert.equal(plan.maxOutputTokens, 32768);
  assert.equal(plan.actualCalls, 0);
  assert.equal(plan.calibration, "not_calibrated");
  assert.equal(plan.source, "tutor-eval-v0.2a@0.2a.6");
  const dataset = await loadTutorEvalDataset();
  assert.deepEqual(plan.cases.map((c: { id: string }) => c.id), [
    "fraction-misconception-001-zh-CN",
    "hint-only-linear-equation-001-zh-CN",
    "science-density-knowledge-001-zh-CN",
    "science-force-transfer-001-zh-CN",
    "science-photosynthesis-concept-001-zh-CN",
  ]);
  for (const entry of plan.cases) {
    const source = dataset.cases.find(c => c.id === entry.id);
    assert.ok(source);
    assert.equal(source.version, entry.version);
    assert.equal(source.locale, "zh-CN");
  }
  assert.doesNotMatch(stdout, /api[_-]?key|evaluatorOnly|groundTruth|knownMisconception/i);
});

test("each effort's live smoke requires explicit authorization and a private credential", (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  for (const effort of ["low", "high", "max"]) {
    const noConsent = invoke(["smoke", "--effort", effort]);
    assert.notEqual(noConsent.status, 0);
    assert.match(noConsent.stderr, /--execute-live/u);
    const noSecrets = invoke(["smoke", "--effort", effort, "--execute-live"]);
    assert.notEqual(noSecrets.status, 0);
    assert.match(noSecrets.stderr, /private credentials|Missing exact DeepSeek/u);
  }
});

test("invalid effort and unexpected options fail before any model request", (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  for (const args of [
    ["smoke", "--effort", "medium", "--execute-live"],
    ["complete", "--effort", "none", "--execute-live"],
    ["plan", "--execute-live"],
    ["plan", "--effort", "high"],
    ["inspect", "--effort", "high", "--execute-live"],
    ["smoke", "--effort", "low", "--execute-live", "--execute-live"],
  ]) {
    const result = invoke(args);
    assert.notEqual(result.status, 0, args.join(" ") + " unexpectedly passed");
  }
});

test("offline inspection never treats missing genuine corpus as real model evidence", (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  const result = invoke(["inspect", "--effort", "max"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No valid frozen one-case smoke for max/u);
});

test("offline inspection detects conflicting smoke paths in its own working directory", (t) => {
  const { cwd, invoke } = deepseekPilot(t, "efforts");
  const directory = join(cwd, "artifacts", "real-model");
  mkdirSync(directory, { recursive: true });
  for (const stage of ["smoke", "smoke-retry-1"]) {
    writeFileSync(join(directory, `research-deepseek-flash-zh-tutor-max-v0.1.${stage}.corpus.json`), "{}");
  }
  const result = invoke(["inspect", "--effort", "max"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Multiple successful smokes for same cohort/u);
});

test("a failed smoke recovery cannot be invoked without separate duplicate-charge acknowledgement", (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  for (const args of [
    ["retry-smoke", "--effort", "high"],
    ["retry-smoke", "--effort", "high", "--execute-live"],
    ["retry-smoke", "--effort", "high", "--acknowledge-possible-duplicate-charge"],
    ["retry-smoke", "--effort", "high", "--execute-live", "--acknowledge-possible-duplicate-charge",
      "--acknowledge-possible-duplicate-charge"],
    ["smoke", "--effort", "high", "--acknowledge-possible-duplicate-charge"],
    ["plan", "--acknowledge-possible-duplicate-charge"],
  ]) {
    const result = invoke(args);
    assert.notEqual(result.status, 0, args.join(" ") + " unexpectedly passed");
  }
});

test("authorized retry still fails closed without private local model credentials", (t) => {
  const { invoke } = deepseekPilot(t, "efforts");
  const result = invoke(["retry-smoke", "--effort", "high",
    "--execute-live", "--acknowledge-possible-duplicate-charge"]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private credentials|Missing exact DeepSeek/u);
});
