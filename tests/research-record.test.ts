import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hash } from "../src/premium/cards.js";
import { readResearchRecord } from "../src/premium/research-record.js";
import { preflight } from "../src/premium/plan-contract.js";

const source = readFileSync("examples/premium/research-record.v0.1.json", "utf8");
const record = readResearchRecord(source);
const link = record.batches[0]!;

test("record contract binds B5 example, distinct ordered arms and explicit calibration", () => {
  assert.equal(link.sourceSha256, hash(readFileSync("examples/premium/evaluation-spec.v0.1.json", "utf8")));
  const schema = JSON.parse(readFileSync("docs/research-record.v0.1.schema.json", "utf8"));
  assert.deepEqual(schema.required, Object.keys(record));
  assert.deepEqual(schema.properties.batches.items.required, Object.keys(link));
  const other = { batchId: "other", sourceSha256: hash("other"), calibration: null };
  const pair = { ...record, design: "paired", batches: [link, other] };
  assert.deepEqual(readResearchRecord(JSON.stringify(pair)), pair);
  for (const bad of [
    { ...pair, batches: [link, link] }, { ...pair, batches: [link, { ...other, sourceSha256: link.sourceSha256 }] },
    { ...pair, design: "single" }, { design: "paired" }, { batches: [] }, { evaluationId: link.batchId },
    { schemaVersion: "0.2" }, { question: "password: synthetic" }, { canRun: true }, { qualification: "pass" },
    ...[{ batchId: record.evaluationId }, { batchId: "../file" }, { sourceSha256: "invalid" },
      { calibration: { batchId: link.batchId, batchSha256: hash("self") } },
      { calibration: { calibrationSeries: "same" } }, { invocationId: "legacy" }]
      .map(change => ({ batches: [{ ...link, ...change }] })),
  ]) assert.throws(() => readResearchRecord(JSON.stringify({ ...record, ...bad })));
  assert.throws(() => readResearchRecord(source.replace("{", '{"question":"duplicate",')));
});

test("no plan cannot yield authorization or positive evidence", () => {
  const checks = preflight(null, true).checks;
  assert.equal(checks.authorization, "blocked");
  assert.ok(Object.values(checks).every(state => state === "blocked" || state === "unknown"));
});
