import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { hash } from "../src/premium/cards.js";
import { evaluationSpec } from "../src/premium/evaluation-spec.js";
import { validateConfig } from "../src/premium/materials.js";

const example = "examples/premium/evaluation-spec.v0.1.json";
const source = readFileSync(example, "utf8");
const spec = JSON.parse(source);
const check = (patch: object) => evaluationSpec(".", JSON.stringify({ ...spec, ...patch }), false);

test("strict offline design, deterministic diagnostics and no execution authority", () => {
  const valid = evaluationSpec(".", source, false);
  assert.deepEqual(valid, evaluationSpec(".", source, false));
  assert.equal(valid.valid, true);
  assert.equal(valid.artifact, null);
  assert.equal(valid.sourceSha256, hash(source));
  const cases: [object, string, string][] = [
    [{ schemaVersion: "0.1-proposal" }, "version", "/schemaVersion"],
    [{ protocol: "live" }, "unsupported", "/protocol"],
    [{ execution: { authorize: true } }, "authorization", "/execution"],
    [{ planId: "fake" }, "authorization", "/planId"],
    [{ subjects: [{ ...spec.subjects[0], authorize: true }] }, "unsupported", "/subjects/0"],
    [{ claims: [] }, "unsupported", ""],
    [{ question: "password: synthetic" }, "sensitive", ""],
    [{ languages: ["en", "en"] }, "field", "/languages"],
    [{ repeats: "1" }, "size", "/repeats"],
    [{ repeats: 1.2 }, "size", "/repeats"],
    [{ repeats: 0 }, "size", "/repeats"],
    [{ repeats: 50001, languages: ["en","zh-CN"] }, "size", "/repeats"],
    [{ materials: { ...spec.materials, profile: "../cards" } }, "field", "/materials/profile"],
    [{ materials: { ...spec.materials, profile: "unknown-test-pack-000" } }, "reference", "/materials/profile"],
    [{ materials: { ...spec.materials, judgePrompts: hash("unknown") } }, "scoring", "/materials/judgePrompts"],
    [{ subjects: [{ id: "unknown", version: "v1" }] }, "model", "/subjects/0/id"],
    [{ subjects: [{ id: "tiles", version: "other" }] }, "model", "/subjects/0/version"],
    [{ subjects: [...spec.subjects, ...spec.subjects] }, "model", "/subjects/1/id"],
    [{ cases: [...spec.cases, ...spec.cases] }, "case", "/cases"],
    [{ cases: [{ ...spec.cases[0], version: "2" }] }, "case", "/cases/0/version"],
    [{ cases: [{ ...spec.cases[0], id: "missing" }] }, "case", "/cases/0/id"],
    [{ scoring: { ...spec.scoring, criteria: "custom" } }, "scoring", "/scoring/criteria"],
    [{ scoring: { ...spec.scoring, judgeConfig: "unknown" } }, "scoring", "/scoring/judgeConfig"],
    [{ scoring: { ...spec.scoring, rulesVersion: "2" } }, "scoring", "/scoring/rulesVersion"],
  ];
  for (const [key, value] of Object.entries({ usd: 0, reserveUsd: 2, hardCapUsd: 0.5 }))
    cases.push([{ budget: { ...spec.budget, [key]: value } }, "budget", "/budget/" + key]);
  for (const usd of [-1, 1e-10, 1e30, "1", null])
    cases.push([{ budget: { ...spec.budget, usd } }, "budget", "/budget/usd"]);
  for (const [patch, code, path] of cases) {
    const result = check(patch);
    assert.deepEqual(result, check(patch));
    assert.equal(result.valid, false);
    const row = result.checks[0]!;
    assert.deepEqual([row.status, row.code, row.path], ["block", code, path], JSON.stringify(patch));
    assert.ok(row.suggestion);
  }
  const duplicate = '{"\\u0072epeats": 2,' + JSON.stringify(spec).slice(1);
  assert.deepEqual(JSON.parse(duplicate), spec);
  for (const bad of ["{", duplicate, "\uFEFF" + source])
    assert.equal(evaluationSpec(".", bad, false).checks[0]!.code, "json");
});

test("exact source, deterministic config and sidecar, drift and path confinement", t => {
  const root = mkdtempSync(join(tmpdir(), "spec-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const profile = join(root, "examples/premium");
  cpSync("examples/premium", profile, { recursive: true });
  const raw = source.trim() + "\r\n";
  const compile = () => evaluationSpec(root, raw, true);
  assert.equal(evaluationSpec(root, raw, false).valid, true);
  assert.equal(existsSync(join(root, "runs")), false);
  const result = compile(), a = result.artifact!;
  assert.deepEqual(result, compile());
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  assert.equal(read(a.sourcePath), raw);
  const value = JSON.parse(read(a.configPath));
  validateConfig(value);
  assert.throws(() => validateConfig({ ...value, sourceSha256: hash(raw) }));
  assert.equal(value.purpose, spec.question);
  assert.deepEqual(JSON.parse(read(a.provenancePath)), { schemaVersion: 1, sourceSha256: hash(raw),
    configSha256: hash(read(a.configPath)), materials: spec.materials, options: a.options });
  writeFileSync(join(root, a.configPath), "{}");
  assert.throws(compile);
  assert.equal(read(a.configPath), "{}");
  for (const file of ["config.json", "cards/cards.lock.json", "cards/rules.en.md", "tape.json"]) {
    const path = join(profile, file), original = readFileSync(path);
    writeFileSync(path, Buffer.concat([original, Buffer.from(" ")]));
    assert.equal(compile().checks[0]!.code, "drift", file);
    writeFileSync(path, original);
  }
  mkdirSync(join(root, "runs/workbench/profiles"));
  symlinkSync(profile, join(root, "runs/workbench/profiles/linked"), "junction");
  const linked = source.replace('"profile": "synthetic-tiles"', '"profile": "linked"');
  assert.equal(evaluationSpec(root, linked, true).valid, false);
});

test("CLI check-spec accepts only an in-root source and no execution flags", () => {
  for (const args of [[example], ["../outside.json"], [example, "--live"], [example, "--out", "config.json"]]) {
    const r = spawnSync(process.execPath, ["--import", "./scripts/test-network-guard.mjs", "dist/src/cli/premium.js", "check-spec", ...args], { encoding: "utf8" });
    if (args.length === 1 && args[0] === example) {
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(JSON.parse(r.stdout), evaluationSpec(".", source, false));
    } else assert.equal(r.status, 1);
  }
});
