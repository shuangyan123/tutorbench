// Run with Node 24 after build: node tools/pq01/test-p1-formal.mjs <launch.json> <new private work dir>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import console from "node:console";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { loadCards } from "../../dist/src/premium/cards.js";
import { calibrateJudges, pilotInputs, privatePath, verifyP1 } from "../../dist/src/premium/pilot.js";
import { configSchema, TransportError } from "../../dist/src/premium/provider.js";

const [manifest, work] = process.argv.slice(2).map(path => resolve(path));
assert.ok(manifest && work, "Expected launch.json and a new private work directory");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const hash = text => "sha256:" + createHash("sha256").update(text).digest("hex");
const binding = json(manifest);
privatePath(work);
mkdirSync(work);
const out = join(work, "synthetic");
const asset = loadCards(binding.cards).find(a => a.card.id === "pq-01-quadratic-roots");
assert.ok(asset);
const config = configSchema(json(join(dirname(manifest), "p1.config.json")), "config");
const inputs = pilotInputs(config, asset, binding.gold, binding.rubric, binding.preregistration, binding.freeze);
const scorer = resolve("tools/pq01/score_judges.py");
const env = Object.fromEntries(["SystemRoot", "WINDIR", "TEMP", "TMP", "LOCALAPPDATA", "USERPROFILE"]
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
const python = args => JSON.parse(execFileSync(binding.python, ["-X", "utf8", "-I", ...args], {
  env, encoding: "utf8", maxBuffer: 8_000_000,
}));
const texts = python(["-c", [
  "import json, runpy, sys",
  "mod = runpy.run_path(sys.argv[1])",
  "gold, _, errors = mod['check_gold'](sys.argv[2])",
  "assert not errors",
  "print(json.dumps({k: mod['perfect_ballot'](v) for k, v in gold.items()}))",
].join("\n"), scorer, binding.gold]);
const target = inputs.samples.findIndex(g => g.critical);
assert.ok(target >= 0 && target + 1 < inputs.samples.length);
const recoveredId = inputs.samples[target].id;
const pauseId = inputs.samples[target + 1].id;
const recoveryJudge = config.judges[2].id;
const pauseJudge = config.judges[0].id;
const recoveredNumber = (target + 1) * config.judges.length;
const native = JSON.stringify(texts[recoveredId]);
assert.ok(native.endsWith("}"));
const malformed = native.slice(0, -1);
let pause = true;
const dispatch = [];
const mock = sample => request => {
  const judge = request.model.id;
  dispatch.push([sample, judge]);
  if (pause && sample === pauseId && judge === pauseJudge) throw new TransportError("timeout");
  return {
    text: sample === recoveredId && judge === recoveryJudge ? malformed : JSON.stringify(texts[sample]),
    returnedModel: request.model.pinnedVersion, resolvedModel: request.model.pinnedVersion,
    finishReason: "stop", providerFinishReason: "stop", latencyMs: 0,
    usage: { inputTokens: 100, outputTokens: 2048, reasoningTokens: 0 },
  };
};
const run = resume => calibrateJudges(inputs, config, asset, out, mock, { resume, mockFormalEvidence: true });
function rows() {
  const db = new DatabaseSync(join(out, ".p1.sqlite"), { readOnly: true });
  try {
    assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    return db.prepare("SELECT n, sample, reserved, result, recoveryOf FROM calls ORDER BY n").all();
  } finally { db.close(); }
}
assert.throws(() => run(false), /pilot\.timeout/u);
const before = rows();
assert.equal(before.length, recoveredNumber + 1);
const recoveryRow = JSON.parse(before[recoveredNumber - 1].result);
assert.equal(recoveryRow.reply.text, malformed);
assert.equal(recoveryRow.call.responseTextSha256, hash(malformed));
const panelFile = join(out, "raw", recoveredId + ".json");
const recoveryFile = join(out, "syntax-recovery", recoveredNumber + ".json");
const originalFile = join(out, "ballot-originals", recoveredNumber + ".json");
const checkpoint = [panelFile, recoveryFile, originalFile].map(path => readFileSync(path, "utf8"));
const panel = json(panelFile);
assert.equal(panel.perJudge.filter(judge => judge.output !== null).length, 3);
assert.ok(panel.merged);
assert.equal(panel.perJudge.filter(judge => judge.syntaxRecovery).length, 1);
assert.equal(json(recoveryFile).recoveredText, native);
assert.equal(json(recoveryFile).validator.status, "accepted");
assert.equal(json(originalFile).rawVisibleText, malformed);
pause = false;
assert.equal(run(true).provenance, "synthetic");
const after = rows();
assert.deepEqual(after.slice(0, before.length), before);
assert.equal(after[before.length].recoveryOf, before.at(-1).n);
assert.deepEqual([panelFile, recoveryFile, originalFile].map(path => readFileSync(path, "utf8")), checkpoint);
assert.equal(after.length, 139);
assert.equal(dispatch.length, 139);
assert.equal(new Set(dispatch.map(x => JSON.stringify(x))).size, 138);
const score = python([scorer, "score", binding.gold, join(out, "raw"), "--plan", join(out, "plan.json")]);
assert.equal(score.provenance, "synthetic");
assert.equal(score.gates.J6.pass, true);
assert.equal(score.denominators.completePanels, "46/46");
assert.equal(score.denominators.criticalComplete, "26/26");
assert.throws(() => verifyP1(inputs, out), /p1_provenance/u);
assert.equal(existsSync(join(out, ".inflight-p1")), false);
console.log(JSON.stringify({ provenance: "synthetic", dispatches: dispatch.length, uniqueSlots: 138,
  replayedUnchanged: before.length, syntaxRecovered: 1, completePanels: score.denominators.completePanels,
  criticalComplete: score.denominators.criticalComplete, syntheticJ6: score.gates.J6.pass, rejectedForP2: true }));
