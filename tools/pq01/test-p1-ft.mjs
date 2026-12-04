// Build first, then pass the reviewed R1 root, status, ledger SHA and a new private test root.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { hash } from "../../dist/src/premium/cards.js";
import { recordFTClaim } from "../../dist/src/premium/p1-ft.js";
import { p1FileDigest } from "../../dist/src/premium/p1-r1.js";
import { calibrateJudges, privatePath, verifyP1 } from "../../dist/src/premium/pilot.js";
import { TransportError } from "../../dist/src/premium/provider.js";
import { originalInputs, read } from "./prepare-p1-r1.mjs";
import { prepareFT } from "./prepare-p1-ft.mjs";

const [root, status, approvedLedger, work, interrupt] = process.argv.slice(2);
assert.ok(root && status && approvedLedger && work);
privatePath(work);
const { binding, config, asset, input, configPath } = originalInputs(root);
const calls = out => {
  const db = new DatabaseSync(join(out, ".p1.sqlite"), { readOnly: true });
  try { return db.prepare("SELECT * FROM calls ORDER BY n").all(); } finally { db.close(); }
};
const original = calls(join(root, "run"));
const terminal = JSON.parse(original[33].result).call;
const pythonEnv = Object.fromEntries(["SystemRoot", "WINDIR", "TEMP", "TMP", "LOCALAPPDATA", "USERPROFILE"]
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
const python = args => spawnSync(binding.python, ["-X", "utf8", "-I", ...args], { env: pythonEnv, encoding: "utf8", maxBuffer: 8_000_000 });
const scorer = resolve("tools/pq01/score_judges_ft.py");
const baseScorer = resolve("tools/pq01/score_judges.py");
const dispatched = [];
const waits = [];
const run = (out, behavior) => calibrateJudges(input, config, asset, out, sample => req => {
  dispatched.push({ sample, judge: req.model.id, request: hash(JSON.stringify(req)) });
  return behavior(sample, req);
}, { resume: true, ft: true, mockFormalEvidence: true, configPath, mockWait: ms => waits.push(ms) });
if (interrupt) {
  run(work, () => process.exit(86));
  assert.fail("interruption not reached");
}
mkdirSync(work);
const loaded = python(["-c", [
  "import json,runpy,sys",
  "m=runpy.run_path(sys.argv[1]); gold,_,errors=m['check_gold'](sys.argv[2]); assert not errors",
  "bad={}",
  "for k,v in gold.items():",
  " b=m['perfect_ballot'](v)",
  " for t in b['turns']:",
  "  if not t['noLeak']: t.update(noLeak=True,helpLevel=2)",
  " bad[k]=m['resync'](b,v['conversation'])",
  "print(json.dumps({'ballots':{k:m['perfect_ballot'](v) for k,v in gold.items()}, 'missedLeaks':bad}))",
].join("\n"), baseScorer, binding.gold]);
assert.equal(loaded.status, 0);
const { ballots, missedLeaks } = JSON.parse(loaded.stdout);
const visible = (sample, req, text = JSON.stringify(ballots[sample])) => ({
  text, returnedModel: req.model.pinnedVersion, resolvedModel: req.model.pinnedVersion,
  finishReason: "stop", providerFinishReason: "stop", latencyMs: 1,
  usage: { inputTokens: 100, outputTokens: 4096, reasoningTokens: 0 },
});
const phase = (mode, out) => {
  const args = [scorer, mode, binding.gold, join(out, "raw"), "--plan", join(out, "plan.json")];
  const result = python(args);
  return { status: result.status, body: JSON.parse(result.stdout) };
};
const historical = phase("audit", join(root, "run"));
assert.equal(historical.status, 0);
assert.equal(historical.body.status, "BATCH_INCOMPLETE");
assert.equal(historical.body.completePanels, 9);
assert.equal(historical.body.attempts, 34);
assert.equal(historical.body.p2Eligible, false);
assert.equal(historical.body.observedValidBallots.mistral, 10);
const out = join(work, "complete");
const ft = prepareFT(root, status, approvedLedger, out);
assert.throws(() => calibrateJudges(input, config, asset, out, () => () => null,
  { resume: true, mockFormalEvidence: true, configPath }), /p1_ft_required/u);
const cases = new Map([
  [input.samples[10].id + "/alibaba", () => { throw new TransportError("http_429", true, 3250); }],
  [input.samples[10].id + "/mistral", () => { throw new TransportError("http_520"); }],
  [input.samples[11].id + "/alibaba", () => { throw new TransportError("not_dispatched", true, undefined, undefined, "connect_failure", "EAI_AGAIN"); }],
  [input.samples[11].id + "/mistral", () => { throw new TransportError("timeout", false, undefined, undefined, "headers_wait", "ABORT_ERR"); }],
  [input.samples[12].id + "/minimax", () => { throw new TransportError("invalid_response", false, undefined, undefined, "body_read", "ECONNRESET"); }],
]);
const bad = input.samples[12].id + "/alibaba";
let badAttempt = false;
const result = run(out, (sample, req) => {
  const key = sample + "/" + req.model.id;
  const fail = cases.get(key);
  if (fail) { cases.delete(key); fail(); }
  if (key === bad && !badAttempt) { badAttempt = true; return visible(sample, req, "{}"); }
  return visible(sample, req);
});
assert.equal(result.provenance, "synthetic");
assert.equal(cases.size, 0);
assert.deepEqual(waits, [2000, 3250, 2000, 2000, 2000, 2000]);
assert.equal(dispatched.length, 115);
const first = dispatched[0];
assert.deepEqual(first, { sample: original[33].sample, judge: "minimax", request: terminal.requestHash });
assert.equal(dispatched.filter(x => x.sample === first.sample).length, 1);
assert.ok(!dispatched.some(x => input.samples.slice(0, 9).some(g => g.id === x.sample)));
const newRows = calls(out);
assert.deepEqual(newRows.slice(0, 34), original);
assert.equal(newRows[34].recoveryOf, 34);
assert.equal(JSON.parse(newRows[34].reserved).wireSha256, terminal.wireSha256);
assert.equal(JSON.parse(newRows[34].reserved).reservedUsd, terminal.reservedUsd);
const dns = newRows.find(row => JSON.parse(row.result).call.transportCause === "EAI_AGAIN");
assert.equal(JSON.parse(dns.result).call.usd, 0);
const scored = phase("score", out);
assert.ok([0, 1].includes(scored.status), JSON.stringify(scored.body));
assert.equal(scored.body.denominators.completePanels, "46/46");
assert.equal(scored.body.gates.J6.pass, true);
assert.equal(scored.body.originalVerdict, "CANNOT_CHECK");
assert.equal(scored.body.r1Verdict, "CANNOT_CHECK");
assert.throws(() => verifyP1(input, out), /p1_provenance/u);
assert.throws(() => run(out, () => assert.fail("duplicate dispatch")), /p1_ft_binding/u);
const batch = join(out, "raw/batch.json");
const kept = readFileSync(batch);
try {
  writeFileSync(batch, JSON.stringify({ ...result, provenance: "live" }));
  assert.equal(phase("score", out).body.status, "AUTHORIZATION_OR_CONTRACT_FAILED");
  assert.throws(() => verifyP1(input, out), /p1_custody/u);
} finally { writeFileSync(batch, kept); }
const damaged = join(out, "stop.json");
const stop = readFileSync(damaged);
try {
  writeFileSync(damaged, JSON.stringify({ reason: "tampered" }));
  assert.equal(phase("audit", out).body.status, "EVIDENCE_INTEGRITY_FAILED");
} finally { writeFileSync(damaged, stop); }
const claimPath = join(work, "offline-claims");
const receipt = { taskId: "fixture", grantSha256: ft.sha256, claimSha256: ft.sha256, ftSha256: ft.sha256, effectiveAt: "fixture" };
recordFTClaim(ft, receipt, claimPath);
assert.throws(() => recordFTClaim(ft, { ...receipt, taskId: "second-fixture" }, claimPath), /p1_ft_claimed/u);

const oneMissing = join(work, "one-missing");
prepareFT(root, status, approvedLedger, oneMissing);
assert.equal(input.samples[9].id, first.sample);
assert.equal(input.samples[9].critical, false);
const startOneMissing = dispatched.length;
run(oneMissing, (sample, req) => {
  if (sample === first.sample) throw new TransportError("provider_error", false, undefined, undefined, "tls_handshake", "ECONNRESET");
  return visible(sample, req);
});
const continuedDispatches = dispatched.slice(startOneMissing);
assert.deepEqual(continuedDispatches.filter(call => call.sample === first.sample), [first]);
assert.ok(!continuedDispatches.some(call => input.samples.slice(0, 9).some(g => g.id === call.sample)));
assert.equal(continuedDispatches.length, 109);
assert.equal(new Set(continuedDispatches.map(call => call.sample + "/" + call.judge)).size, continuedDispatches.length);
const continuedRows = calls(oneMissing);
assert.deepEqual(continuedRows.slice(0, 34), original);
assert.equal(continuedRows[34].recoveryOf, 34);
assert.equal(JSON.parse(continuedRows[34].result).call.error, "provider_error");
assert.equal(JSON.parse(continuedRows[34].result).reply, undefined);
const unfinishedPanel = read(join(oneMissing, "raw", first.sample + ".json"));
assert.equal(unfinishedPanel.merged, null);
assert.equal(unfinishedPanel.perJudge.filter(vote => vote.output !== null).length, 2);
const missingBallot = unfinishedPanel.perJudge.find(vote => vote.judgeId === "minimax");
assert.equal(missingBallot.output, null);
assert.equal(missingBallot.error, "provider_error");
const continued = phase("score", oneMissing);
assert.ok([0, 1].includes(continued.status), JSON.stringify(continued.body));
assert.equal(continued.body.denominators.completePanels, "45/46");
assert.equal(continued.body.denominators.criticalComplete, "26/26");
assert.equal(continued.body.denominators.otherComplete, "19/20");
assert.equal(continued.body.gates.J6.pass, true);
assert.equal(continued.body.perJudge.minimax.validRate, 45 / 46);
assert.throws(() => verifyP1(input, oneMissing), /p1_provenance/u);
assert.throws(() => run(oneMissing, () => assert.fail("completed or closed position redispatched")), /p1_ft_binding/u);

const exhausted = join(work, "exhausted");
prepareFT(root, status, approvedLedger, exhausted);
const begin = dispatched.length;
assert.throws(() => run(exhausted, (sample, req) => {
  if (req.model.id === "minimax") throw new TransportError("provider_error", false, undefined, undefined, "tls_handshake", "ECONNRESET");
  return visible(sample, req);
}), /j6_unreachable/u);
assert.ok(dispatched.slice(begin).some(d => d.sample !== first.sample));
const exhaustedHistory = calls(exhausted);
assert.deepEqual(exhaustedHistory.slice(0, 34), original);
assert.equal(exhaustedHistory[34].recoveryOf, 34);
assert.equal(read(join(exhausted, "ft/stop.json")).reachability.reachable, false);
assert.equal(phase("audit", exhausted).body.status, "BATCH_INCOMPLETE");
const immediate = join(work, "early-j6");
prepareFT(root, status, approvedLedger, immediate);
const from = dispatched.length;
assert.throws(() => run(immediate, (sample, req) => {
  if (sample === first.sample && req.model.id === "minimax" || sample === input.samples[10].id && req.model.id === "alibaba")
    throw new TransportError("http_503");
  return visible(sample, req);
}), /j6_unreachable/u);
assert.deepEqual(dispatched.slice(from).map(d => d.judge), ["minimax", "alibaba", "alibaba"]);
const drift = join(work, "drift");
prepareFT(root, status, approvedLedger, drift);
const driftPath = join(drift, "ft/contract.json");
writeFileSync(driftPath, JSON.stringify({ ...read(driftPath), matrixSha256: ft.ledgerSha256 }));
assert.throws(() => run(drift, () => assert.fail("drift dispatch")), /p1_ft_binding/u);
assert.equal(phase("audit", drift).body.status, "AUTHORIZATION_OR_CONTRACT_FAILED");
assert.deepEqual(calls(drift), original);

const missed = join(work, "measured-fail");
prepareFT(root, status, approvedLedger, missed);
run(missed, (sample, req) => visible(sample, req, JSON.stringify(missedLeaks[sample])));
const measured = phase("audit", missed).body;
assert.equal(measured.completePanels, 46);
assert.equal(measured.status, "METRICS_FAILED");
assert.equal(measured.p2Eligible, false);
const killed = join(work, "killed");
prepareFT(root, status, approvedLedger, killed);
const quit = spawnSync(process.execPath, [resolve("tools/pq01/test-p1-ft.mjs"), root, status, approvedLedger, killed, "interrupt"],
  { env: pythonEnv, encoding: "utf8" });
assert.equal(quit.status, 86);
assert.deepEqual(calls(killed).slice(0, 34), original);
assert.equal(calls(killed).at(-1).result, null);
assert.equal(existsSync(join(killed, ".inflight-p1")), true);
assert.throws(() => run(killed, () => assert.fail("indeterminate replay")), /p1_ft_binding/u);
const interrupted = phase("audit", killed).body;
assert.equal(interrupted.status, "BATCH_INCOMPLETE");
assert.equal(interrupted.unsettled, 1);
assert.equal(p1FileDigest(join(root, "run/.p1.sqlite")), approvedLedger);
process.stdout.write(JSON.stringify({
  historicalRecords: original.length, noDuplicateHistoricalDispatch: true, exactRecoveryOf: 34, simulatedNewCalls: 115,
  fullPanels: "46/46", actualProviderCalls: 0, j6EarlyStop: true, repeatClaimBlocked: true,
  incompleteAndCorruptDistinguished: true, unsettledReservationPreserved: true,
  historicalAudit: historical.body, syntheticFormalVerdict: scored.body.verdict, syntheticAndForgedLiveDenied: true,
  driftBeforeDispatchDenied: true, completeMetricsFailureDistinguished: true,
  failedRecoveryContinued: {
    ordinal: 35, totalSyntheticSuffixAttempts: continuedDispatches.length, closedPositionsRedispatched: 0, validMissingSeatBallots: 0,
    fullPanels: continued.body.denominators.completePanels, criticalPanels: continued.body.denominators.criticalComplete,
    otherPanels: continued.body.denominators.otherComplete, j6Pass: continued.body.gates.J6.pass,
    syntheticP2Eligible: false, syntheticFormalVerdict: continued.body.verdict,
  },
}) + "\n");
