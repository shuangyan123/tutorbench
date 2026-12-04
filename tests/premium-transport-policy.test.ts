import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { EvaluationTransport, transportDisposition, transportRecoveryDelay } from "../src/premium/evaluation-transport.js";
import { P1Ledger } from "../src/premium/p1-ledger.js";
import { dollars, Session, TransportError, type Provider, type Request } from "../src/premium/provider.js";
import { reply } from "./premium-fixture.js";

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "tutorbench-ft-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const journal = (resume = false) => new P1Ledger(root, "ft-test", 22, resume, false);
  const request = (id: string, input: string): Request => ({
    role: "judge", model: { id, label: undefined, provider: id, developer: id, requestedModel: id, pinnedVersion: id },
    system: "fixture", params: { maxOutputTokens: 64 }, messages: [{ role: "user", content: input }],
  });
  const prices = { version: "fixture", models: undefined, inputUsdPerMillion: 1, outputUsdPerMillion: 1, cacheHitInputUsdPerMillion: undefined };
  const makeSession = (log: P1Ledger, provider: Provider, budget = 22, delays: number[] = []) => {
    provider.p1Reservation = () => ({ usd: 0.1, wireSha256: "fixture", inputBound: 100, outputBound: 64 });
    return new Session(provider, prices, budget, 0, 1, ms => delays.push(ms), log, new EvaluationTransport());
  };
  return { request, journal, makeSession };
}

test("bounded policy distinguishes transient, local, semantic and global failure", () => {
  assert.equal(transportDisposition("provider_error", { transportDiagnostic: "tls_handshake", transportCause: "ECONNRESET" }), "recover");
  assert.equal(transportDisposition("provider_error", { transportDiagnostic: "tls_handshake", transportCause: "CERT_HAS_EXPIRED" }), "stop");
  assert.equal(transportDisposition("invalid_response", { transportDiagnostic: "body_limit" }), "stop");
  assert.equal(transportDisposition("timeout", { transportDiagnostic: "headers_wait" }), "recover");
  assert.equal(transportDisposition("timeout", { transportDiagnostic: "headers_wait", transportCause: "ABORT_ERR" }), "recover");
  assert.equal(transportDisposition("timeout", { transportDiagnostic: "body_read", transportCause: "ABORT_ERR" }), "recover");
  assert.equal(transportDisposition("provider_error", { transportDiagnostic: "headers_wait", transportCause: "ABORT_ERR" }), "stop");
  assert.equal(transportDisposition("timeout", { transportDiagnostic: "worker_deadline" }), "stop");
  assert.equal(transportDisposition("http_520", {}), "recover");
  assert.equal(transportDisposition("http_500", {}), "close");
  assert.equal(transportDisposition("http_501", {}), "stop");
  assert.equal(transportDisposition("http_401", {}), "stop");
  assert.equal(transportDisposition("model_version_drift", {}), "stop");
  assert.equal(transportDisposition("invalid_ballot_text", {}), "content");
  assert.equal(transportRecoveryDelay(250), 2000);
  assert.equal(transportRecoveryDelay(4500), 4500);
  assert.equal(transportRecoveryDelay(60001), undefined);
});

test("two exhausted slots open the provider circuit and clean resume reconstructs it without dispatch", t => {
  const f = fixture(t);
  const a = ["first", "second", "third"].map(text => f.request("seat-a", text));
  const other = f.request("seat-b", "next position");
  const log = f.journal();
  const delivered: string[] = [];
  const delays: number[] = [];
  const provider = (request: Request) => {
    delivered.push(request.model.id);
    if (request.model.id === "seat-a") throw new TransportError("http_503");
    return { ...reply("{}", request.model.pinnedVersion), usage: { inputTokens: 1, outputTokens: 1, reasoningTokens: 0 } };
  };
  try {
    const session = f.makeSession(log, provider, 22, delays);
    log.select("fixture");
    assert.throws(() => session.call(a[0]!), /http_503/u);
    assert.throws(() => session.call(a[1]!), /http_503/u);
    assert.throws(() => session.call(a[2]!), /provider_circuit_open/u);
    assert.equal(session.call(other).text, "{}");
    assert.equal(session.stopReason, null);
    assert.equal(session.calls.length, 5);
  } finally { log.close(); }
  assert.deepEqual(delays, [2000, 2000]);
  assert.deepEqual(delivered, ["seat-a", "seat-a", "seat-a", "seat-a", "seat-b"]);
  const resumed = f.journal(true);
  try {
    const session = f.makeSession(resumed, () => assert.fail("replay must not dispatch"), dollars(22 - resumed.spentUsd)!);
    resumed.select("fixture");
    assert.throws(() => session.call(a[0]!), /http_503/u);
    assert.throws(() => session.call(a[1]!), /http_503/u);
    assert.throws(() => session.call(a[2]!), /provider_circuit_open/u);
    assert.equal(session.call(other).text, "{}");
    assert.equal(session.calls.length, resumed.priorCallCount);
  } finally { resumed.close(); }
});

test("Retry-After outside the envelope and budget exhaustion never dispatch a second attempt", t => {
  const f = fixture(t);
  const log = f.journal();
  const a = f.request("seat-a", "rate limit");
  const b = f.request("seat-b", "cap");
  let dispatched = 0;
  const provider = (request: Request) => {
    dispatched++;
    if (request.model.id === "seat-a") throw new TransportError("http_429", true, 60001);
    throw new TransportError("provider_error", false, undefined, undefined, "tls_handshake", "ECONNRESET");
  };
  try {
    log.select("fixture");
    const session = f.makeSession(log, provider, 0.2);
    assert.throws(() => session.call(a), /http_429/u);
    assert.throws(() => session.call(b), /budget_stop/u);
    assert.equal(session.stopReason, "budget_stop");
    assert.equal(dispatched, 2);
    assert.deepEqual(session.calls.map(call => call.usd), [0.1, 0.1]);
  } finally { log.close(); }
});
