import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { evaluationSpec } from "../src/premium/evaluation-spec.js";
import { researchContext } from "../src/premium/research-context.js";

const example = "examples/premium/evaluation-spec.v0.1.json";
const schema = "docs/evaluation-spec.v0.1.schema.json";
const fixture = JSON.parse(readFileSync("examples/premium/research-context.v0.1.json", "utf8"));

function checkout(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "context-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync("examples/premium", join(root, "examples/premium"), { recursive: true });
  cpSync(schema, join(root, schema));
  return root;
}

test("closed research-context contract matches Core, the synthetic example and B5", t => {
  const root = checkout(t);
  const context = researchContext(root);
  const contract = JSON.parse(readFileSync("docs/research-context.v0.1.schema.json", "utf8"));
  assert.equal(contract.type, "object");
  assert.equal(contract.additionalProperties, false);
  assert.deepEqual(contract.required, Object.keys(context));
  assert.deepEqual(contract.properties, Object.fromEntries(Object.entries(context).map(([k, v]) => [k, { const: v }])));
  assert.deepEqual(context, fixture);
  assert.deepEqual(context.specSchema, JSON.parse(readFileSync(schema, "utf8")));
  assert.deepEqual(context.specExample, JSON.parse(readFileSync(example, "utf8")));
  assert.equal(evaluationSpec(root, JSON.stringify(context.specExample), false).valid, true);
  assert.equal(existsSync(join(root, "runs")), false);
  assert.doesNotMatch(JSON.stringify(context), /judgeContext|referenceAnswer|firstMessage|studentCard|planId|canRun/u);
  assert.deepEqual(context.privateMaterials, []);
  const dir = join(root, "runs/workbench/profiles/private-canary");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "judge-prompts.md"), "synthetic private body");
  writeFileSync(join(root, example), readFileSync(example, "utf8").replace(/\n/gu, "\r\n"));
  assert.equal(JSON.stringify(researchContext(root)), JSON.stringify(context));
});

test("private input, credentials, paths and synthetic student identifiers block the entire projection", t => {
  const root = checkout(t);
  const blocked = () => assert.throws(() => researchContext(root), { message: "context_blocked" });
  const spec = JSON.parse(readFileSync(example, "utf8"));
  for (const question of ["private rubric canary", "sk-" + "synthetic-test-only", "C:\\private\\file",
    "/home/synthetic/student", "\\\\server\\private", "学生姓名：测试甲，学号：SYN0001", "test@example.invalid"]) {
    writeFileSync(join(root, example), JSON.stringify({ ...spec, question }));
    blocked();
  }
  writeFileSync(join(root, example), JSON.stringify({ ...spec, materials: { ...spec.materials, profile: "private-canary" } }));
  blocked();
  cpSync(example, join(root, example));
  for (const path of [schema, "examples/premium/config.json", "examples/premium/tape.json",
    "examples/premium/cards/cards.lock.json", "examples/premium/cards/synthetic-tiles/student.en.md"]) {
    const original = readFileSync(path, "utf8");
    const target = join(root, path);
    writeFileSync(target, path === schema ? JSON.stringify({ ...JSON.parse(original), description: "private body" }) : original + " ");
    blocked();
    writeFileSync(target, original);
  }
  assert.deepEqual(researchContext(root), fixture);
  rmSync(join(root, schema));
  blocked();
});
