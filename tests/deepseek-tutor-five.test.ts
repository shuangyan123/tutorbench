import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTutorEvalDataset } from "../src/datasets/index.js";
import { deepseekPilot } from "./deepseek-tutor-fixture.js";

const ids = [
  "fraction-misconception-001-zh-CN",
  "hint-only-linear-equation-001-zh-CN",
  "science-density-knowledge-001-zh-CN",
  "science-force-transfer-001-zh-CN",
  "science-photosynthesis-concept-001-zh-CN",
] as const;

test("zero-call plan resolves exactly five existing source cases without Tutor/Judge calls", async (t) => {
  const { invoke } = deepseekPilot(t, "five");
  const dataset = await loadTutorEvalDataset();
  const cases = ids.map(id => dataset.cases.find(c => c.id === id));
  assert.ok(cases.every(c => c !== undefined));
  assert.deepEqual(cases.map(c => c!.version), ["1.2.0", "1.1.0", "1.1.0", "1.1.0", "1.1.0"]);
  assert.deepEqual(cases.map(c => c!.metadata.subject), [
    "mathematics", "mathematics", "science", "science", "science",
  ]);
  assert.ok(cases.every(c => c!.locale === "zh-CN"));
  assert.ok(cases.every(c => typeof c!.evaluatorOnly.disclosurePolicy === "string"));
  const plan = invoke(["plan"]);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Planned model calls: 5/u);
  assert.match(plan.stdout, /Model calls made: 0/u);
  assert.match(plan.stdout, /deepseek-flash/u);
  assert.doesNotMatch(plan.stdout, /api[_-]?key|evaluatorOnly|rubrics/iu);
});

test("a live collection always requires explicit opt-in and local separate credentials", (t) => {
  const { invoke } = deepseekPilot(t, "five");
  const noConsent = invoke(["smoke"]);
  assert.notEqual(noConsent.status, 0);
  assert.match(noConsent.stderr, /--execute-live/u);
  const missingSecret = invoke(["smoke", "--execute-live"]);
  assert.notEqual(missingSecret.status, 0);
  assert.match(missingSecret.stderr, /configuration missing or different/u);
  const unsupported = invoke(["all", "--execute-live"]);
  assert.notEqual(unsupported.status, 0);
  assert.match(unsupported.stderr, /Usage:/u);
});

test("a second live stage cannot run without its saved and verified smoke corpus", (t) => {
  const { invoke } = deepseekPilot(t, "five");
  const result = invoke(["complete", "--execute-live"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No smoke corpus on disk/u);
});
