import assert from "node:assert/strict";
import test from "node:test";
import { runBatch } from "../src/premium/batch.js";
import { configSchema, type Provider } from "../src/premium/provider.js";
import type { RunRecord } from "../src/premium/runner.js";
import { fixture, storage } from "./premium-fixture.js";

const path = "../../tools/premium-dashboard/model.js";
await import(path);
type View = { record: RunRecord };
const { PremiumDashboardModel: model } = globalThis as typeof globalThis & { PremiumDashboardModel: {
  runView(record: RunRecord): View;
  controlSides(views: View[]): { views: View[] }[];
  compareControls(a: View[], b: View[], evidence: Map<string, string>): {
    status: string; changes: string[]; unknown: string[]; matched: { cells: number }; researchEligible: boolean; causal: boolean;
  };
} };

test("B7 R03: persisted bilingual Runner replay distinguishes requests without inferring live settings", t => {
  const { e, job } = fixture();
  const evidence = new Map<string, string>();
  function run(batchId: string, options = {}, wrap?: (p: Provider) => Provider) {
    const { store } = storage(t);
    const config = configSchema({ ...e.config, batchId, tutors: [{ ...job.tutor, ...options }] }, "config");
    const batch = runBatch(store, { ...e, config, provider: j => wrap ? wrap(e.provider(j)) : e.provider(j) });
    assert.equal(batch.status, "complete");
    evidence.set(batchId, "synthetic");
    const records = store.records(batchId);
    assert.equal(records.length, 2);
    assert.ok(records.every(r => r.status === "scored"));
    return records.map(r => model.runView(r));
  }
  const params = { temperature: 0, maxOutputTokens: 512 };
  const prompt = { id: "coach", version: "v1", text: { en: "Compare tiles.", "zh-CN": "比较瓷砖。" } };
  const a = run("control-a");
  const cases = [
    ["zero", run("control-b", { label: "Renamed" }), []],
    ["single", run("control-c", { prompt }), ["tutorPrompt"]],
    ["multiple", run("control-d", { prompt, params }), ["tutorParams", "tutorPrompt"]],
    // 模拟一个不提供实际执行证明的适配器。只改变输入端，不改账本产物。
    ["unknown", run("control-e", {}, p => request => ({ ...p(request) })), []],
  ] as const;
  for (const [status, b, changes] of cases) {
    const sides = model.controlSides([...a, ...b]);
    assert.equal(sides.length, 2);
    const result = model.compareControls(sides[0]!.views, sides[1]!.views, evidence);
    assert.equal(result.status, status, JSON.stringify(result));
    assert.deepEqual(result.changes, changes);
    assert.equal(result.matched.cells, 2);
    assert.equal(result.researchEligible, false);
    assert.equal(result.causal, false);
    if (status === "unknown") assert.ok(result.unknown.includes("tutorInference"));
    t.diagnostic(JSON.stringify({ status, changes, unknown: result.unknown, cells: result.matched.cells }));
  }
});
