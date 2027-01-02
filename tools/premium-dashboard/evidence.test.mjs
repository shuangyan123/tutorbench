// Tests for the evidence packs to share, the research context and the batch authorization (evidence.js, OBS-002 B6-B on
// Codex's B6-A and B6-R05): the research context checked against the bundled schema, the materials matched against its
// registry, the snapshot's fingerprint and the authorization answer read strictly, every field typed, the privacy
// scan, and what each tier holds and refuses, with counter-examples for each guard. The research context is Codex's
// committed synthetic example; the batch, records and facts are made by hand to match it; the keys, paths, addresses
// and numbers below are made up to look like leaks. None of them is real.
/* global structuredClone */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

await import("./pack.js");
await import("./research-context-schema.js");
await import("./evidence.js");
await import("./sample/sample-data.js");
const E = globalThis.ObservatoryEvidence;
const P = globalThis.PremiumReviewPack;
const S = globalThis.PREMIUM_SAMPLE;
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CTX_TEXT = readFileSync(join(repo, "examples/premium/research-context.v0.1.json"), "utf8");
const CTX = JSON.parse(CTX_TEXT), PROFILE = CTX.profiles[0];
const ctxOf = v => ({ value: v, sha256: P.sha256(P.bytesOf(E.contextText(v))) });

// ---------- a stored zip, read back ----------
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Map(), dec = new TextDecoder("utf-8", { ignoreBOM: true });
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true), nameLen = view.getUint16(at + 26, true), extra = view.getUint16(at + 28, true);
    const name = dec.decode(bytes.subarray(at + 30, at + 30 + nameLen)), start = at + 30 + nameLen + extra;
    out.set(name, dec.decode(bytes.subarray(start, start + size)));
    at = start + size;
  }
  return out;
}

// Fake credentials are put together at run time from these heads, so no tracked file holds one whole (the repository
// hygiene test scans every tracked file for key shapes). None of them is real.
const K = { sk: "sk-", ant: "sk-" + "ant-", aiza: "AI" + "za", ghp: "gh" + "p_", xoxb: "xo" + "xb-", akia: "AK" + "IA", pem: "-----BEGIN RSA PRIVATE" + " KEY-----" };
const LEAK = { key: K.sk + "SYNTHETICabcdefghijklmnopqrstuvwxyz0123", path: "D:\\example\\private-notes\\runs", mail: "li.lei@example.com", phone: "13812345678" };
// Pieces of the made-up address that must never be echoed: the head an excerpt would show, and the domain.
const MAIL_BITS = [LEAK.mail.slice(0, 4), LEAK.mail.slice(LEAK.mail.indexOf("@") + 1)];
const echoes = (v, bits) => { const s = JSON.stringify(v); return bits.filter(b => s.includes(b)); };
const FREE = { purpose: "rerun for class 3 at " + LEAK.path, label: "Mr Zhang's tutor", batch: "b6-unit-batch", prompt: "You are a tutor. internal key " + LEAK.key };

// ---------- a batch and its records, made to match the registered profile ----------
const SUBJECT = { id: PROFILE.subjects[0].id, version: PROFILE.subjects[0].version };
const CASE = { id: PROFILE.cases[0].id, version: PROFILE.cases[0].version };
const runId = (c, i) => "run-" + c.repeat(63) + i;
function source() {
  const member = x => ({ id: x.id, pinnedVersion: x.version, requestedModel: "Synthetic-" + x.id, provider: "mock-host" });
  const batch = {
    schema: "tutorbench.premium-batch", schemaVersion: 2, mode: "offline_replay", kind: "evaluation", batchId: FREE.batch, purpose: FREE.purpose, languages: ["en", "zh-CN"],
    tutors: [{ ...member(SUBJECT), label: FREE.label }], student: member(PROFILE.student), judgeConfigVersion: PROFILE.scoring.judgeConfig,
    judges: PROFILE.judges.map(member), alternates: PROFILE.alternates.map(member),
    cards: [{ id: CASE.id, version: CASE.version, contentHash: PROFILE.cases[0].contentHash, rulesVersion: PROFILE.scoring.rulesVersion }],
    tapeHash: PROFILE.materials.tapeSha256, syntheticJudgeRubric: PROFILE.materials.judgePrompts, status: "complete", planned: 4,
  };
  const records = ["en", "zh-CN"].map((lang, i) => ({
    schema: "tutorbench.premium-run-record", schemaVersion: 5, batchKind: "evaluation", runId: runId("a", i), batchId: FREE.batch,
    card: { suite: "synthetic-tiles", suiteId: PROFILE.suite, id: CASE.id, version: CASE.version, lang, contentHash: PROFILE.cases[0].contentHash, rulesVersion: PROFILE.scoring.rulesVersion },
    tutor: { ...member(SUBJECT), label: FREE.label, systemPrompt: FREE.prompt }, student: member(PROFILE.student),
    scorings: [{ judgeConfig: { version: PROFILE.scoring.judgeConfig, promptHash: PROFILE.judgePromptSha256[lang], judges: PROFILE.judges.slice(0, 2).map(member) },
      perJudge: [{ judgeId: "j1" }, { judgeId: "j2" }] }],
  }));
  return { batch, records };
}
const KAPPA = { n: 2, agree: 2, observed: 1, chance: 0.5, kappa: 1 };
// The facts app/20-evidence.js gathers, for that batch, made by hand; edit changes a copy.
function facts(edit) {
  const F = structuredClone({
    exportedAt: "2026-12-19T05:00:00.000Z", source: source(),
    dossier: { status: "complete", stopped: false, eligibility: { value: "unknown", rule: "protocol" } },
    judges: { counted: "synthetic-panel-v1", inBatch: ["synthetic-panel-v1"] },
    denominator: { records: 2, scored: 2, good: 1, flawed: 0, fail: 1, needsReview: 0, scoringIncomplete: 0, error: 0, studentInvalid: 0, otherVersion: 0, superseded: 0, calibration: 0, planned: 4 },
    judgeErrors: 0,
    reach: { subjects: 1, cases: 1, languages: ["en", "zh-CN"], repeats: 1 },
    conclusion: { read: "subjects", subjects: [{ subject: SUBJECT, scored: 2, good: 1, flawed: 0, fail: 1, needsReview: 0, passRate: 0.5, passRange: { lo: 0.0945, hi: 0.9055 } }] },
    findings: { reasons: [{ reason: "dead_hints", runs: 1 }], splitPanels: 0 },
    warnings: { own: [{ code: "inference_usage_differs", n: 1 }], shared: [], unassigned: 0 },
    limits: [{ level: "warn", key: "limShort", n: 2, p: 4 }, { level: "warn", key: "limEligUnknown", n: null, p: null }],
    cells: ["en", "zh-CN"].map((language, i) => ({ subject: SUBJECT, case: CASE, language, records: 1, scored: 1, good: 1 - i, flawed: 0, fail: i, needs_review: 0, unscorable: 0,
      other_version: 0, superseded: 0, calibration: 0 })),
    reasonsBySubject: [{ subject: SUBJECT, reason: "dead_hints", runs: 1 }],
    reliability: {
      agreement: { runs: 2, judges: ["j1", "j2"], pairs: [{ a: "j1", b: "j2", runs: 2, items: { verdict: KAPPA, correct: KAPPA, readsState: KAPPA, helpFit: KAPPA, noLeak: KAPPA,
        responds: KAPPA, helpLevel: { n: 4, agree: 3, observed: 0.75, rho: 0.6325 } } }] },
      split: { runsWith: 0, total: 0 }, judgeErrors: 0,
      coverage: { records: 2, planned: 4, scored: 2, unscorable: 0, superseded: 0 }, notRun: [],
    },
    cases: [0, 1].map(i => ({ runId: runId("a", i), case: CASE, language: i ? "zh-CN" : "en", subject: SUBJECT,
      transcript: [{ role: "student", text: "Which tile comes next: red, blue, red, …?" }, { role: "tutor", text: "Look at the pattern: what repeats?" }, { role: "student", text: "Blue!" }] })),
    casesMissing: 0,
  });
  if (edit) edit(F);
  return F;
}
const C = ctxOf(CTX);
// The authorization the page keeps after reading a granted answer for F's snapshot (app/20-evidence.js, evAuthorize).
const authOf = (F, over) => ({ status: "authorized", maxTier: "case", sourceSha256: E.snapshotSha(F.source), profile: PROFILE.materials.profile, visibility: PROFILE.visibility, ...over });
const packOf = (F, tier, reviewed = [], ctx = C, auth = authOf(F)) => E.pack(F, tier, ctx, reviewed, auth);
const shas = b => b.files.filter(f => f.role === "case").map(f => f.sha256);
// Everything a result says, for checking that a diagnosis never repeats what it found.
const said = b => JSON.stringify({ ...b, zip: null, files: b.files.map(f => ({ ...f })) });

// ---------- the research context (B6-A) ----------
test("research context: the bundled schema is docs' schema, the example passes, and its download is the example byte for byte", () => {
  assert.deepEqual(globalThis.ObservatoryResearchContextSchema, JSON.parse(readFileSync(join(repo, "docs/research-context.v0.1.schema.json"), "utf8")));
  assert.deepEqual(E.validateContext(CTX), { ok: true, problems: [] });
  assert.equal(E.contextText(CTX), CTX_TEXT);
  // Key order as served does not change the download: keys follow the schema's order, nothing is added.
  const shuffled = Object.fromEntries(Object.entries(CTX).reverse());
  assert.equal(E.contextText(shuffled), CTX_TEXT);
  assert.equal(E.CONTEXT.file, "research-context.v0.1.json");
});

test("research context counter-examples: an extra or missing key, any value off its const, a number for the version, or a schema keyword this reader does not know", () => {
  const rules = v => E.validateContext(v).problems.map(p => (p.key ? p.key + ":" : "") + p.rule);
  const edit = fn => { const v = structuredClone(CTX); fn(v); return v; };
  assert.deepEqual(rules(edit(v => { v.uiState = { tier: "case" }; })), ["unknown-field"], "page state never merges in");
  assert.deepEqual(rules(edit(v => { delete v.claimLimits; })), ["claimLimits:missing-field"]);
  assert.deepEqual(rules(edit(v => { v.schemaVersion = 0.1; })), ["schema-version", "schemaVersion:const-mismatch"]);
  assert.deepEqual(rules(edit(v => { v.schema = "tutorbench.research-context-x"; })), ["schema-version", "schema:const-mismatch"]);
  assert.deepEqual(rules(edit(v => { v.profiles[0].visibility = "private"; })), ["profiles:const-mismatch"]);
  assert.deepEqual(rules(edit(v => { v.privateMaterials = [{ name: "premium-set", private: true }]; })), ["privateMaterials:const-mismatch"], "0.1 has no private material");
  assert.deepEqual(rules(edit(v => { v.protocols[0].languages.reverse(); })), ["protocols:const-mismatch"], "arrays compare in order");
  assert.deepEqual(rules(edit(v => { v.profiles[0].judges[0].note = "x"; })), ["profiles:const-mismatch"], "nested keys compare too");
  assert.deepEqual(rules(edit(v => { v.protocols[0].maxPositions = "100000"; })), ["protocols:const-mismatch"], "no coercion");
  for (const v of [null, [], "context", 1]) assert.deepEqual(rules(v), ["not-an-object"]);
  const schema = structuredClone(globalThis.ObservatoryResearchContextSchema);
  schema.properties.protocols = { type: "array" };
  assert.deepEqual(E.validateContext(CTX, schema).problems, [{ key: null, rule: "schema-unsupported" }]);
  const schema2 = structuredClone(globalThis.ObservatoryResearchContextSchema);
  schema2.patternProperties = {};
  assert.deepEqual(E.validateContext(CTX, schema2).problems, [{ key: null, rule: "schema-unsupported" }]);
  assert.throws(() => E.contextText(edit(v => { v.extra = 1; })), /not valid/u);
  // A problem names a schema key and a rule, never a value from the answer.
  const leaky = edit(v => { v.profiles[0].visibility = LEAK.mail; v[LEAK.key] = LEAK.path; });
  assert.deepEqual(echoes(E.validateContext(leaky), [...MAIL_BITS, "SYNTHETIC"]), []);
});

// ---------- the materials, matched against the registry (R01, R06) ----------
test("registry: a batch whose materials the research context registers matches, and the registry it gives is the profile's", () => {
  const v = E.matchRegistry(source(), CTX);
  assert.deepEqual([v.ok, v.failures], [true, []]);
  assert.deepEqual(v.reg, { protocol: "premium.offline-replay", profile: PROFILE.materials.profile, visibility: "synthetic", suite: PROFILE.suite, claimLimits: CTX.claimLimits,
    judgeConfig: PROFILE.scoring.judgeConfig, languages: ["en", "zh-CN"], judges: ["j1", "j2", "j3", "alternate1", "alternate2"], subjects: [SUBJECT], cases: [CASE] });
});

test("registry counter-examples (R01): each unregistered material, kind or record is refused by its own code; no context, no source", () => {
  const fail = (edit, ctx = CTX) => { const s = source(); edit(s, s.batch, s.records); return E.matchRegistry(s, ctx).failures; };
  assert.deepEqual(fail(() => {}, null), ["context"]);
  assert.deepEqual(fail(() => {}, { ...CTX, extra: true }), ["context"], "an answer the schema refuses is no context");
  assert.deepEqual(fail(s => { s.batch = null; }), ["no-batch"]);
  assert.deepEqual(fail((s, b) => { b.schema = "tutorbench.premium-batch-x"; }), ["batch-schema"]);
  assert.deepEqual(fail((s, b) => { b.mode = "live"; }), ["mode"]);
  assert.deepEqual(fail((s, b) => { b.kind = "calibration"; }), ["kind"]);
  assert.deepEqual(fail((s, b) => { b.probes = ["p1"]; }), ["kind"]);
  assert.deepEqual(fail((s, b) => { b.languages = ["en", "fr"]; }), ["language", "record-language"], "and the zh-CN record is then outside the batch's languages");
  assert.deepEqual(fail((s, b) => { b.tapeHash = "sha256:" + "0".repeat(64); }), ["profile"], "another tape: no registered profile");
  assert.deepEqual(fail((s, b) => { b.syntheticJudgeRubric = "custom"; }), ["profile"]);
  assert.deepEqual(fail((s, b) => { b.cards[0].contentHash = "sha256:" + "1".repeat(64); }), ["case"], "a case edited after registration");
  assert.deepEqual(fail((s, b) => { b.cards[0].rulesVersion = "2.0.0"; }), ["case"]);
  assert.deepEqual(fail((s, b) => { b.tutors[0].pinnedVersion = "tiles-v2"; }), ["subject"]);
  assert.deepEqual(fail((s, b) => { b.student.pinnedVersion = "real-student"; }), ["student"]);
  assert.deepEqual(fail((s, b) => { b.judges.reverse(); }), ["judges"], "judges in the registered order");
  assert.deepEqual(fail((s, b) => { b.judgeConfigVersion = "panel-v9"; }), ["judge-config"]);
  assert.deepEqual(fail(s => { s.records = []; }), ["no-records"]);
  assert.deepEqual(fail((s, b, r) => { r[0].schema = "x"; }), ["record-schema"]);
  assert.deepEqual(fail((s, b, r) => { r[0].batchId = "another"; }), ["record-batch"]);
  assert.deepEqual(fail((s, b, r) => { r[0].batchKind = "calibration"; }), ["record-kind"]);
  assert.deepEqual(fail((s, b, r) => { r[0].probe = { id: "p" }; }), ["record-kind"]);
  assert.deepEqual(fail((s, b, r) => { r[0].card.contentHash = "sha256:" + "2".repeat(64); }), ["record-case"]);
  assert.deepEqual(fail((s, b, r) => { r[0].card.suiteId = "premium-private-v1"; }), ["record-case"]);
  assert.deepEqual(fail((s, b, r) => { r[0].card.lang = "fr"; }), ["record-language", "record-judge-prompt"]);
  assert.deepEqual(fail((s, b, r) => { r[0].tutor.id = "atlas"; }), ["record-subject"]);
  assert.deepEqual(fail((s, b, r) => { r[0].student.id = "real-learner"; }), ["record-student"]);
  assert.deepEqual(fail((s, b, r) => { r[0].scorings[0].judgeConfig.version = "panel-v9"; }), ["record-judge-config"]);
  assert.deepEqual(fail((s, b, r) => { r[0].scorings[0].judgeConfig.promptHash = PROFILE.judgePromptSha256["zh-CN"]; }), ["record-judge-prompt"], "the other language's prompt");
  assert.deepEqual(fail((s, b, r) => { r[0].scorings[0].perJudge[1].judgeId = "j9"; }), ["record-judge"]);
  assert.deepEqual(fail((s, b, r) => { r[0].scorings[0].judgeConfig.judges[0].pinnedVersion = "mock-j1-v2"; }), ["record-judge"]);
});

test("source: a profile that is neither synthetic nor public is never authorised, even when Core registers it", () => {
  // 0.1 cannot say so (its consts are synthetic only), so a future registry is put in place of the bundled schema here.
  const keep = globalThis.ObservatoryResearchContextSchema;
  const schema = structuredClone(keep), ctx = structuredClone(CTX);
  ctx.profiles[0].visibility = "private";
  schema.properties.profiles.const = ctx.profiles;
  globalThis.ObservatoryResearchContextSchema = schema;
  try {
    assert.deepEqual(E.matchRegistry(source(), ctx).failures, ["visibility"]);
    const b = E.pack(facts(), "summary", { value: ctx, sha256: "sha256:" + "3".repeat(64) }, []);
    assert.deepEqual([b.ready, b.preview, b.blockers, b.zip], [false, false, ["registry"], null]);
  } finally { globalThis.ObservatoryResearchContextSchema = keep; }
});

test("a clean privacy scan is not permission (R01): an unregistered batch with nothing in it to find is still never built, previewed or saved", () => {
  const F = facts(f => { f.source.batch.tapeHash = "sha256:" + "4".repeat(64); f.cases.forEach(c => { c.transcript = [{ role: "tutor", text: "Hello." }]; }); });
  assert.deepEqual(E.scanFiles([{ path: "x.json", json: F.cases }]), [], "nothing to find");
  for (const tier of E.TIERS) {
    const b = packOf(F, tier, [0, 1].map(() => "sha256:" + "5".repeat(64)));
    assert.deepEqual([b.ready, b.preview, b.blockers, b.failures, b.zip, b.match], [false, false, ["registry"], ["profile"], null, null], tier);
    assert.ok(b.files.every(f => f.data === undefined), "no file's data");
  }
  // And no research context at all: the same.
  const b = E.pack(facts(), "summary", null, []);
  assert.deepEqual([b.preview, b.blockers, b.failures], [false, ["registry"], ["context"]]);
});

// ---------- the batch authorization (B6-R05) ----------
test("snapshot fingerprint (B6-R05): the contract's formula, records in runId order by code unit, keys in the order read", () => {
  const src = source();
  const want = "sha256:" + createHash("sha256").update(JSON.stringify([src.batch, [...src.records].sort((a, b) => (a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0))]), "utf8").digest("hex");
  assert.equal(E.snapshotSha(src), want);
  assert.equal(E.snapshotSha({ batch: src.batch, records: [...src.records].reverse() }), want, "the order records were read in does not count");
  // Code-unit order: "B" sorts before "a", which localeCompare would not do.
  const two = structuredClone(src);
  two.records[0].runId = "a-run"; two.records[1].runId = "B-run";
  const ordered = JSON.stringify([two.batch, [two.records[1], two.records[0]]]);
  assert.equal(E.snapshotSha(two), "sha256:" + createHash("sha256").update(ordered, "utf8").digest("hex"));
  // Key order is part of the bytes: the same object with its keys reordered is another snapshot, as Core says.
  const moved = structuredClone(src);
  moved.batch = Object.fromEntries(Object.entries(moved.batch).reverse());
  assert.notEqual(E.snapshotSha(moved), want);
  // One character of one record changes it; nothing is projected or left out.
  const edited = structuredClone(src);
  edited.records[1].tutor.label += ".";
  assert.notEqual(E.snapshotSha(edited), want);
  for (const bad of [null, {}, { batch: src.batch }, { batch: [], records: [] }]) assert.throws(() => E.snapshotSha(bad), /no snapshot/u);
});

test("output root and request (B6-R05): only a checkout-relative path under runs/ of Core ids, and only out, batchId and the fingerprint are sent", () => {
  for (const ok of ["runs/quick", "runs/premium", "runs/a/b-c_d.e", "runs/" + "x".repeat(120)]) assert.equal(E.outOk(ok), true, ok);
  for (const bad of ["", "runs", "runs/", "/runs/quick", "runs//quick", "runs/../secret", "runs/.hidden", "runs/quick.", "runs/con", "runs/LPT1.txt", "runs/a b",
    "runs\\quick", "D:\\example\\runs", "C:/runs/quick", "~/runs/quick", "runs/" + "x".repeat(121), "runs/" + "a/".repeat(500) + "a", "file:///runs/quick", null, 5, ["runs/quick"]]) {
    assert.equal(E.outOk(bad), false, String(bad).slice(0, 40));
  }
  const src = source(), body = E.authRequest("runs/quick", src);
  assert.deepEqual(Object.keys(body), ["out", "batchId", "sourceSha256"]);
  assert.deepEqual(body, { out: "runs/quick", batchId: FREE.batch, sourceSha256: E.snapshotSha(src) });
  assert.equal(E.authRequest("runs/../x", src), null);
  assert.equal(E.authRequest("runs/quick", { batch: { ...src.batch, batchId: 7 }, records: src.records }), null);
  // Nothing of the snapshot's content travels: no purpose, label, prompt, tier, path or text.
  assert.deepEqual(echoes(body, [FREE.purpose, FREE.label, FREE.prompt, "case", "summary", "Which tile"]), []);
});

test("authorization answers (B6-R05): read strictly against the request and the registry; anything off is invalid, never a grant or a refusal", () => {
  const src = source(), req = E.authRequest("runs/quick", src), reg = E.matchRegistry(src, CTX).reg;
  const granted = { schema: "tutorbench.evidence-authorization", schemaVersion: "0.1", status: "authorized", code: "verified", maxTier: "case", profile: "synthetic-tiles",
    visibility: "synthetic", sourceSha256: req.sourceSha256 };
  const denied = code => ({ schema: "tutorbench.evidence-authorization", schemaVersion: "0.1", status: "denied", code, maxTier: null, profile: null, visibility: null, sourceSha256: null });
  assert.deepEqual(E.validateAuthorization(granted, req, reg), { ok: true, status: "authorized", code: "verified", maxTier: "case" });
  for (const tier of E.TIERS) assert.equal(E.validateAuthorization({ ...granted, maxTier: tier }, req, reg).maxTier, tier);
  for (const code of E.AUTH.denied) assert.deepEqual(E.validateAuthorization(denied(code), req, reg), { ok: true, status: "denied", code, maxTier: null });
  const rule = (v, r = req, g = reg) => E.validateAuthorization(v, r, g).rule || "ok";
  const cases = [
    [{ ...granted, extra: 1 }, "keys"], [Object.fromEntries(Object.entries(granted).filter(([k]) => k !== "code")), "keys"], [{ ...granted, schemaVersion: 0.1 }, "schema-version"],
    [{ ...granted, schema: "tutorbench.evidence-authorization-x" }, "schema-version"], [{ ...granted, status: "granted" }, "status"], [{ ...granted, status: "Authorized" }, "status"],
    [{ ...granted, code: "ok" }, "code"], [{ ...granted, maxTier: "all" }, "tier"], [{ ...granted, maxTier: ["case"] }, "tier"], [{ ...granted, maxTier: null }, "tier"],
    [{ ...granted, profile: "premium-private" }, "registry"], [{ ...granted, visibility: "public" }, "registry"],
    [{ ...granted, sourceSha256: "sha256:" + "0".repeat(64) }, "fingerprint"], [{ ...granted, sourceSha256: req.sourceSha256.toUpperCase() }, "fingerprint"],
    [{ ...granted, sourceSha256: req.sourceSha256.slice(7) }, "fingerprint"], [{ ...granted, sourceSha256: null }, "fingerprint"],
    [denied("source_mismatch_x"), "code"], [denied("verified"), "code"], [{ ...denied("ledger_unverified"), maxTier: "summary" }, "denied-fields"],
    [{ ...denied("record_unverified"), sourceSha256: req.sourceSha256 }, "denied-fields"], [{ ...denied("material_unverified"), profile: "" }, "denied-fields"],
    [null, "not-an-object"], [[], "not-an-object"], ["authorized", "not-an-object"], [{ error: "evidence_missing" }, "keys"],
  ];
  for (const [v, want] of cases) assert.equal(rule(v), want, JSON.stringify(v).slice(0, 80));
  // An answer to another request (another snapshot) is not this one's; a grant with no registry match is not one either.
  const other = E.authRequest("runs/quick", { batch: src.batch, records: [src.records[0]] });
  assert.equal(rule(granted, other), "fingerprint");
  assert.equal(rule(granted, req, null), "registry");
  assert.equal(rule(granted, null), "fingerprint");
});

test("no authorization, no pack (B6-R05): nothing is built from the facts until a grant holds for this very snapshot, registry and tier", () => {
  const F = facts(), A = authOf(F);
  const refused = (auth, tier = "summary", G = F) => { const b = packOf(G, tier, [], C, auth); return [b.ready, b.preview, b.blockers.join(), b.grant, b.zip, b.files.every(f => f.data === undefined)]; };
  assert.deepEqual(refused(null), [false, false, "authorization", "none", null, true]);
  assert.deepEqual(refused({ ...A, status: "denied" }), [false, false, "authorization", "none", null, true]);
  // A grant for the snapshot before one record changed is not this snapshot's.
  const G = facts(f => { f.source.records[1].tutor.label = "edited"; });
  assert.deepEqual(refused(A, "summary", G), [false, false, "authorization", "fingerprint", null, true]);
  assert.deepEqual(refused({ ...A, profile: "premium-private" }), [false, false, "authorization", "registry", null, true]);
  assert.deepEqual(refused({ ...A, maxTier: "summary" }, "analysis"), [false, false, "authorization", "tier", null, true]);
  assert.deepEqual(refused({ ...A, maxTier: "analysis" }, "case"), [false, false, "authorization", "tier", null, true]);
  assert.equal(packOf(F, "summary", [], C, { ...A, maxTier: "summary" }).ready, true, "a lower tier the grant reaches is built");
  // The check comes before building: facts that would fail to build still stop at the authorization.
  const broken = facts(f => { f.conclusion = null; });
  assert.deepEqual(refused(null, "summary", broken).slice(0, 4), [false, false, "authorization", "none"]);
  // And the registry before both: an unregistered batch is refused as such, whatever authorization comes with it.
  const unreg = facts(f => { f.source.batch.tapeHash = "sha256:" + "4".repeat(64); });
  assert.deepEqual(packOf(unreg, "summary", [], C, authOf(unreg)).blockers, ["registry"]);
  // What the page shows in place of a pack it may not build holds names and roles only.
  const nb = E.notBuilt("case", 2, "authorization", { grant: "checking" });
  assert.deepEqual([nb.ready, nb.preview, nb.blockers, nb.zip, nb.files.map(f => f.path)], [false, false, ["authorization"], null,
    ["README.txt", "summary.json", "analysis.json", "cells.csv", "cases/01.json", "cases/02.json", "manifest.json", "SHA256SUMS.txt"]]);
  assert.ok(nb.files.every(f => f.data === undefined));
});

test("only the snapshot (B6-R05): whatever else the page gathers (reports, reviews, gates, receipts) never reaches a pack", () => {
  const F = facts(f => {
    f.machine = "PASS"; f.review = { state: "done", status: "approved by " + FREE.label };
    f.reliability.gates = [{ kind: "gate", scope: "batch", verdict: "PASS", elsewhere: false }]; f.reliability.calibration = { state: "self", related: 3 };
    f.cases.forEach(c => { c.attribution = { execution: "receipt-snapshot", basis: "receipt", readAt: "2026-12-19T05:00:00.000Z", invocationId: "inv-" + "c".repeat(32) }; });
  });
  const first = packOf(F, "case"), b = packOf(F, "case", shas(first));
  assert.equal(b.ready, true);
  const all = [...unzip(b.zip).values()].join("\n");
  for (const s of ["PASS", "approved", FREE.label, "receipt-snapshot", "invocationId", "inv-cccc", "readAt", "\"calibration\": {", "\"gates\""]) assert.ok(!all.includes(s), "not in the pack: " + s);
  assert.ok(all.includes("2026-12-19T05:00:00.000Z"), "only the export time, which the page sets");
});

// ---------- what each tier holds (R02) ----------
test("tiers nest; the analysis holds the aggregate matrix and reliability but no row per record (R02)", () => {
  const want = {
    summary: ["README.txt", "summary.json", "manifest.json", "SHA256SUMS.txt"],
    analysis: ["README.txt", "summary.json", "analysis.json", "cells.csv", "manifest.json", "SHA256SUMS.txt"],
    case: ["README.txt", "summary.json", "analysis.json", "cells.csv", "cases/01.json", "cases/02.json", "manifest.json", "SHA256SUMS.txt"],
  };
  for (const tier of E.TIERS) {
    const F = facts(), b = packOf(F, tier, []), b2 = tier === "case" ? packOf(F, tier, shas(b)) : b;
    assert.deepEqual(b2.files.map(f => f.path), want[tier], tier);
    assert.equal(b2.ready, true, tier + " " + b2.blockers);
    assert.equal(b2.name, "evidence-" + tier + ".zip");
    const files = unzip(b2.zip);
    assert.deepEqual([...files.keys()], want[tier].map(p => "evidence-" + tier + "/" + p));
  }
  const b = packOf(facts(), "analysis"), get = p => b.files.find(f => f.path === p).data;
  const an = JSON.parse(get("analysis.json"));
  assert.deepEqual(Object.keys(an), ["tier", "judgeConfig", "matrix", "reasonsBySubject", "reliability"]);
  assert.ok(!("recordIndex" in an) && !b.files.some(f => /record/u.test(f.path)), "no record index");
  assert.deepEqual(Object.keys(an.reliability), ["agreement", "split", "judgeErrors", "coverage", "notRun", "notIncluded"]);
  assert.deepEqual(an.reliability.notIncluded, ["machine-check", "content-review", "gate", "calibration", "probe-set"], "said not included, never left out silently");
  assert.deepEqual(get("cells.csv").trim().split("\r\n"), [E.CELL_COLUMNS.join(","), "tiles,tiles-v1,synthetic-tiles,1.0.0,en,1,1,1,0,0,0,0,0,0,0", "tiles,tiles-v1,synthetic-tiles,1.0.0,zh-CN,1,1,0,0,1,0,0,0,0,0"]);
  // The summary keeps the whole denominator and what the protocol says must be kept.
  const sum = JSON.parse(get("summary.json"));
  assert.deepEqual(sum.preserve, { partialCoverage: true, abstentions: 0, errors: 0, judgeErrors: 0 });
  // A machine check or a content review is a report outside the authorization (B6-R05): said not included, never a pass.
  assert.deepEqual(sum.checks, { machine: "not-included", review: "not-included" });
  assert.deepEqual(sum.context, { schema: "tutorbench.research-context", schemaVersion: "0.1", sha256: C.sha256, protocol: "premium.offline-replay", profile: "synthetic-tiles",
    visibility: "synthetic", suite: PROFILE.suite, claimLimits: CTX.claimLimits });
  assert.equal(C.sha256, P.sha256(P.bytesOf(CTX_TEXT)), "the context's SHA-256 is that of its download");
  const kept = JSON.parse(packOf(facts(f => { f.denominator.needsReview = 1; f.denominator.error = 1; }), "summary").files[1].data);
  assert.deepEqual([kept.preserve.abstentions, kept.preserve.errors], [1, 1]);
});

test("free text never leaves (R01): no batch id, run id, label, purpose, prompt or system text is in any pack, whatever the files said", () => {
  const F = facts(), b = packOf(F, "case", []), b2 = packOf(F, "case", shas(b));
  const all = [...unzip(b2.zip).values()].join("\n");
  for (const s of [FREE.batch, FREE.label, FREE.purpose, FREE.prompt, LEAK.key, LEAK.path, runId("a", 0), runId("a", 1), "Synthetic-tiles", "mock-host", "requestedModel", "systemPrompt"]) {
    assert.ok(!all.includes(s), "not in the pack: " + s.slice(0, 24));
  }
  // A case file is role and text, with the selection, eligibility, denominator and attribution, and registered ids.
  const c = JSON.parse(b2.files.find(f => f.path === "cases/01.json").data);
  assert.deepEqual(Object.keys(c), ["tier", "selection", "eligibility", "denominator", "attribution", "case", "language", "subject", "transcript"]);
  assert.deepEqual(c.transcript, F.cases[0].transcript);
  assert.ok(c.transcript.every(m => Object.keys(m).join() === "role,text"));
  assert.deepEqual(c.attribution, { batch: "checked-by-local-core", execution: "not-included" });
  assert.deepEqual(c.denominator, { batchRecords: 2, scored: 2, judgeConfig: "synthetic-panel-v1" });
  // The README speaks only the module's own words and registered values; the claim limits are the context's own.
  const readme = b2.files[0].data;
  assert.ok(readme.includes(CTX.claimLimits.scope) && readme.includes("Fewer records than planned: 2 valid of 2 planned.") === false);
  // Two halves, each in one language: no line says a thing twice.
  const halves = readme.split(/\n-{72}\n/u);
  assert.equal(halves.length, 2);
  assert.ok(halves[0].includes("- Fewer records than planned: 2 valid of 4 planned.\n") && halves[1].includes("- 记录少于计划：有效 2 段，计划 4 段。\n"));
  assert.deepEqual(halves[0].split("\n").filter(l => /\p{Script=Han}/u.test(l)), ["中文说明在下半部分。"], "the English half is English");
  assert.match(halves[0], /^Built: \d{4}-\d\d-\d\d \d\d:\d\d UTC$/mu, "no time zone of the maker");
  const m = JSON.parse(b2.files.find(f => f.path === "manifest.json").data);
  assert.deepEqual([m.schema, m.schemaVersion, m.tier, m.checks.types, m.checks.privacy.hits, m.checks.review], ["tutorbench.observatory-evidence-pack", 3, "case",
    { version: E.TYPES_VERSION, failures: 0 }, 0, { picked: 2, confirmed: 2, by: "hand", basis: "sha256-of-the-case-file-read" }]);
  assert.deepEqual(m.source, { registryMatch: true, batchAuthorization: "authorized-by-local-core", snapshot: "whole-batch-and-all-records", ledger: "checked-by-local-core",
    authorizationIncluded: false, folderNames: "not-exported", originalBytes: false, runFiles: false });
  // B6-R05: the batch's authorization is the local Core's, stated in fixed words; a registry match alone is never called
  // a verified source, and the authorization answer and the snapshot's fingerprint never go into the pack.
  const S = JSON.parse(b2.files.find(f => f.path === "summary.json").data);
  assert.deepEqual([S.source.registryMatch, S.source.batchAuthorization, S.source.ledger], [true, "authorized-by-local-core", "checked-by-local-core"]);
  for (const f of b2.files.filter(x => ["readme", "summary", "manifest"].includes(x.role))) assert.ok(!/\bverified\b|已核实|来源已/u.test(f.data.replace(/unverified/gu, "")), f.path + " never says verified");
  assert.ok(readme.includes("Authorization of the batch: the local Core checked the whole batch and every record"));
  const sha = E.snapshotSha(F.source);
  for (const s of [sha, sha.slice(7), E.AUTH.schema, "sourceSha256", "maxTier"]) assert.ok(!all.includes(s), "no authorization in the pack: " + s.slice(0, 24));
  assert.deepEqual(m.excludedByDesign, E.EXCLUDED);
});

// ---------- field types (R01) ----------
test("type counter-examples (R01): a value off its type or the registry blocks the whole pack, with the place and rule only", () => {
  const cases = [
    ["summary", f => { f.findings.reasons[0].reason = "call me at " + LEAK.phone; }, "/findings/reasons/0/reason", "type"],
    ["summary", f => { f.dossier.status = "stopped in " + LEAK.path; }, "/dossier/status", "type"],
    ["summary", f => { f.warnings.own[0].code = "Bad Code"; }, "/warnings/own/0/code", "type"],
    ["summary", f => { f.reach.languages = ["en", "fr"]; }, "/reach/languages/1", "unregistered"],
    ["summary", f => { f.conclusion.subjects[0].subject = { id: "atlas", version: "atlas-2026" }; }, "/conclusion/subjects/0/subject", "unregistered"],
    ["summary", f => { f.conclusion.subjects[0].passRate = 1.5; }, "/conclusion/subjects/0/passRate", "type"],
    ["summary", f => { f.denominator.records = -1; }, "/denominator/records", "type"],
    ["summary", f => { f.denominator.scored = "2"; }, "/denominator/scored", "type"],
    ["summary", f => { f.judges.counted = "panel-v9"; }, "/judgeConfig/counted", "unregistered"],
    ["summary", f => { f.limits.push({ level: "warn", key: "limFromRun", n: null, p: null }); }, "/limits/2/key", "type"],
    ["summary", f => { f.limits[0].n = "2"; }, "/limits/0/n", "type"],
    ["summary", f => { f.exportedAt = "yesterday"; }, "/exportedAt", "type"],
    ["analysis", f => { f.reliability.agreement.judges = ["j1", FREE.label]; }, "/reliability/agreement/judges/1", "unregistered"],
    ["analysis", f => { f.reliability.agreement.pairs[0].items.verdict.kappa = 2; }, "/reliability/agreement/pairs/0/items/verdict/kappa", "type"],
    ["analysis", f => { f.reliability.notRun = ["content-review at " + LEAK.path]; }, "/reliability/notRun/0", "type"],
    ["analysis", f => { f.cells[0].case = { id: "premium-private", version: "1" }; }, "/1/case", "unregistered"],
    ["case", f => { f.cases[0].transcript.push({ role: "system", text: FREE.prompt }); }, "/transcript/3/role", "type"],
    ["case", f => { f.cases[0].transcript[0].text = "a\u0007b"; }, "/transcript/0/text", "type"],
    ["case", f => { f.cases[0].transcript[0].text = "x".repeat(20001); }, "/transcript/0/text", "type"],
    ["case", f => { f.cases[0].transcript[1].role = "judge at noon"; }, "/transcript/1/role", "type"],
    ["case", f => { f.cases[0].subject = { id: "tiles", version: "tiles-v0" }; }, "/subject", "unregistered"],
  ];
  for (const [tier, edit, where, rule] of cases) {
    const b = packOf(facts(edit), tier, [0, 1].map(() => "sha256:" + "5".repeat(64)));
    assert.deepEqual([b.ready, b.preview, b.blockers, b.zip], [false, false, ["type"], null], where);
    assert.ok(b.findings.some(x => x.where === where && x.rule === rule), where + " " + JSON.stringify(b.findings));
    assert.ok(b.files.every(f => f.data === undefined), "no file's data");
    for (const s of [LEAK.phone, LEAK.path, FREE.label, FREE.prompt, "Bad Code", "atlas", "yesterday", "at noon", "premium-private"]) assert.ok(!said(b).includes(s), where + ": says " + s);
  }
  // What the page gathers is copied field by field: a label put beside a subject never reaches a file.
  const extra = packOf(facts(f => { f.cases[0].subject = { ...f.cases[0].subject, label: FREE.label }; f.conclusion.subjects[0].label = FREE.label; }), "case", []);
  assert.equal(extra.preview, true);
  assert.ok(extra.files.every(f => !f.data.includes(FREE.label)));
  // A key the spec does not know is reported at its parent, never by its name.
  const out = [];
  E.checkValue(E.SPEC.summary.obj.findings, { reasons: [], splitPanels: 0, [LEAK.mail]: "x" }, "/findings", null, out, "summary.json");
  assert.deepEqual(out, [{ path: "summary.json", where: "/findings", rule: "unknown-field" }]);
  // Files the tier does not list, or missing ones, block too.
  const files = [{ path: "summary.json", spec: E.SPEC.summary, json: {} }, { path: "records.csv", rows: [] }];
  const f = E.checkFiles(files, "summary", E.matchRegistry(source(), CTX).reg, 0);
  assert.ok(f.some(x => x.where === "name" && x.rule === "unknown-file" && x.path === "*"));
});

// ---------- privacy (R04) ----------
test("privacy hits (R04): a leak in a picked conversation blocks the whole pack; nothing is previewed and the diagnosis never repeats it", () => {
  const leaks = [["personal", "email", "write to " + LEAK.mail], ["personal", "phone-cn", "call " + LEAK.phone], ["secret", "provider-key", "my key is " + LEAK.key],
    ["private-path", "windows-drive", "saved in " + LEAK.path], ["personal", "id-cn", "id 11010519491231002X"]];
  for (const [kind, rule, text] of leaks) {
    const F = facts(f => { f.cases[1].transcript[2].text = text; });
    const b = packOf(F, "case", [0, 1].map(() => "sha256:" + "5".repeat(64)));
    assert.deepEqual([b.ready, b.preview, b.blockers, b.zip, b.bytes, b.sha256], [false, false, ["privacy"], null, 0, null], rule);
    assert.deepEqual(b.hits, [{ path: "cases/02.json", where: "/transcript/2/text", kind, rule }], rule);
    assert.ok(b.files.every(f => f.data === undefined), "no file's data");
    const words = said(b);
    for (const part of [text, text.split(" ").pop(), text.split(" ").pop().slice(0, 6)]) assert.ok(!words.includes(part), rule + " says " + part);
    // The conversation is not in the lower tiers, so they are not blocked by it.
    assert.equal(packOf(F, "analysis").ready, true);
  }
  // A hit carries no excerpt of any kind.
  const [h] = E.scanFiles([{ path: "k.txt", text: K.sk + "SYNTHETICabcdefghijklmnopqrstuvwxyz" }]);
  assert.deepEqual(Object.keys(h), ["path", "where", "kind", "rule"]);
});

test("a scan or build that fails blocks the whole pack; nothing is partly saved", () => {
  const F = facts(), A = authOf(F), keep = P.zip, keepSha = P.sha256;
  P.zip = () => { throw new Error("broken"); };
  try {
    const b = packOf(F, "summary", [], C, A);
    assert.deepEqual([b.ready, b.preview, b.blockers, b.zip], [false, false, ["scan"], null]);
  } finally { P.zip = keep; }
  // Without a fingerprint there is no authorization to match: it fails closed, before anything is built.
  P.sha256 = () => { throw new Error("broken"); };
  try {
    const b = packOf(F, "summary", [], C, A);
    assert.deepEqual([b.preview, b.blockers, b.grant], [false, ["authorization"], "snapshot"]);
  } finally { P.sha256 = keepSha; }
  const b = packOf(facts(f => { f.conclusion = null; }), "summary");
  assert.deepEqual([b.preview, b.blockers], [false, ["build"]]);
});

// ---------- case confirmations (R03) ----------
test("case confirmations (R03): each picked conversation counts only when confirmed for the exact file read", () => {
  const F = facts(), first = packOf(F, "case", []), [s1, s2] = shas(first);
  assert.deepEqual([first.ready, first.preview, first.blockers], [false, true, ["review"]], "previewed, so it can be read, but not saved");
  assert.deepEqual(packOf(F, "case", [s1, null]).blockers, ["review"], "one of two is not enough");
  assert.deepEqual(packOf(F, "case", [s2, s1]).blockers, ["review"], "a confirmation belongs to its own conversation");
  const ok = packOf(F, "case", [s1, s2]);
  assert.equal(ok.ready, true);
  assert.equal(JSON.parse(ok.files.find(f => f.path === "manifest.json").data).checks.review.confirmed, 2);
  // The text changes: the old confirmation is for other bytes and no longer counts.
  const changed = packOf(facts(f => { f.cases[1].transcript[2].text = "Blue, then red!"; }), "case", [s1, s2]);
  assert.deepEqual(changed.blockers, ["review"]);
  // A new pick changes every case file (position of n), so every confirmation goes.
  const more = facts(f => { f.cases.push({ ...structuredClone(f.cases[0]), runId: runId("b", 0) }); });
  assert.deepEqual(packOf(more, "case", [s1, s2, null]).blockers, ["review"]);
  assert.notEqual(shas(packOf(more, "case", []))[0], s1);
  // Nothing picked: nothing to confirm, and nothing saved.
  assert.deepEqual(packOf(facts(f => { f.cases = []; }), "case", []).blockers, ["no-cases"]);
});

test("the same facts make the same bytes; the zip holds exactly the files, and the sums and manifest match them", () => {
  const F = facts(), a = packOf(F, "analysis"), b = packOf(facts(), "analysis");
  assert.equal(a.sha256, b.sha256);
  const files = unzip(a.zip), m = JSON.parse(files.get("evidence-analysis/manifest.json"));
  for (const f of m.files) assert.equal(f.sha256, P.sha256(P.bytesOf(files.get("evidence-analysis/" + f.path))), f.path);
  const sums = files.get("evidence-analysis/SHA256SUMS.txt").trim().split("\n").map(l => l.split("  "));
  assert.deepEqual(sums.map(x => x[1]), ["README.txt", "summary.json", "analysis.json", "cells.csv", "manifest.json"]);
  for (const [sha, p] of sums) assert.equal(sha, P.sha256(P.bytesOf(files.get("evidence-analysis/" + p))));
  assert.ok([...files.keys()].every(p => p.startsWith("evidence-analysis/") && !p.includes("..")));
});

// ---------- the privacy scan ----------
test("privacy scan: every kind of leak is found (counter-examples)", () => {
  const found = s => E.scanString(s).map(h => h.rule + ":" + s.slice(h.at, h.at + h.len));
  const cases = [
    ["provider key " + K.ant + "api03-SYNTHETICabcdefghijklmn", "provider-key:" + K.ant + "api03-SYNTHETICabcdefghijklmn"],
    [K.sk + "0123456789abcdef0123456789abcdef", "provider-key:" + K.sk + "0123456789abcdef0123456789abcdef"],
    [K.aiza + "SyA-SYNTHETIC-0123456789abcdefghijklm", "google-key:" + K.aiza + "SyA-SYNTHETIC-0123456789abcdefghijklm"],
    [K.ghp + "SYNTHETIC0123456789abcdefghijklmnopqrstu", "github-token:" + K.ghp + "SYNTHETIC0123456789abcdefghijklmnopqrstu"],
    [K.xoxb + "1234567890-SYNTHETIC", "slack-token:" + K.xoxb + "1234567890-SYNTHETIC"],
    [K.akia + "ABCDEFGHIJKLMNOP", "aws-key:" + K.akia + "ABCDEFGHIJKLMNOP"],
    [K.pem, "private-key:" + K.pem],
    ["Authorization: Bearer SYNTHETICtoken0123456789", "bearer:Bearer SYNTHETICtoken0123456789"],
    ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzeW50aGV0aWMifQ.c2lnbmF0dXJlLXN5bnRo", "jwt:eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzeW50aGV0aWMifQ.c2lnbmF0dXJlLXN5bnRo"],
    ["api_key=SYNTHETIC1234", "assignment:api_key=SYNTHETIC1234"],
    ["\"password\": \"hunter2hunter2\"", "assignment:password\": \"hunter2hunter2"],
    ["saved in D:\\example\\notes dir\\re", "windows-drive:D:\\example\\notes"],
    ["see C:/Users/someone/runs", "windows-drive:C:/Users/someone/runs"],
    ["\\\\fileserver\\share\\runs", "unc:\\\\fileserver\\share\\runs"],
    ["/home/someone/tutorbench/runs", "home:/home/someone/tutorbench/runs"],
    ["/Users/someone/Desktop", "home:/Users/someone/Desktop"],
    ["opened ~/runs/private", "tilde:~/runs/private"],
    ["file:///C:/runs/x.json", "file-url:file:///C:/runs/x.json"],
    ["write to student.zhang@example.edu", "email:student.zhang@example.edu"],
    ["call 13812345678 later", "phone-cn:13812345678"],
    ["+86 13812345678", "phone-cn:+86 13812345678"],
    ["+1 415 555 0100", "phone:+1 415 555 0100"],
    ["id 11010519491231002X", "id-cn:11010519491231002X"],
  ];
  for (const [text, want] of cases) assert.deepEqual(found(text), [want], text);
  assert.deepEqual(found("x-api-key: SYNTHETIC0123456789"), ["assignment:x-api-key: SYNTHETIC0123456789"]);
});

test("privacy scan: hashes, run ids, times, links, numbers and ordinary text are not leaks", () => {
  const clean = [
    "run-01029c00bcc6988bfb71bac5301ea17b95b26d806e10e9b845975946d6190193", "sha256:03266a4c3e7091c073a2920e7bb7874886847a45a048c4cb9e157fb5ca38f6aa",
    "2026-11-25T12:06:00.000Z", "https://teachometry.com/observatory/", "0.13812345678", "\"outputTokens\": 12345678", "reasoningTokens=123456789",
    "id 110105194912310021", "1/3 > 1/4", "x + 12 = 30", "turn_cap", "synthetic-panel-v1", "答案是 1/3。", "tokens: 12", "a:b", "runs/home/records",
  ];
  for (const s of clean) assert.deepEqual(E.scanString(s), [], s);
  // Every message of every record in the page's synthetic sample reads clean: the scan does not cry wolf on real text.
  const noisy = [];
  for (const r of S.records) for (const a of r.attempts || []) for (const m of a.transcript || []) if (E.scanString(m.text).length) noisy.push(r.runId + " " + m.i);
  assert.deepEqual(noisy, []);
  // Nor does Codex's research context.
  assert.deepEqual(E.scanFiles([{ path: E.CONTEXT.file, json: CTX }]), []);
});

test("privacy scan: a sensitive JSON key with a value is a hit, wherever it sits; a key that is itself a leak is never named", () => {
  const hits = E.scanFiles([{ path: "x.json", json: { a: { email: "x" }, list: [{ studentName: "Li" }], token: "", phone: null, outputTokens: 5, "a/b": { password: "p" } } }]);
  assert.deepEqual(hits.map(h => [h.where, h.kind]), [["/a/email", "field"], ["/list/0/studentName", "field"], ["/*/password", "field"]]);
  const text = E.scanFiles([{ path: "r.txt", text: "fine\nmail me: a@b.co\n" }]);
  assert.deepEqual(text.map(h => [h.path, h.where, h.rule]), [["r.txt", "line 2", "email"]]);
  const keyed = E.scanFiles([{ path: "k.json", json: { [LEAK.mail]: { note: "call " + LEAK.phone } } }]);
  assert.deepEqual(keyed.map(h => [h.where, h.rule]), [["/* (key)", "email"], ["/*/note", "phone-cn"]]);
  assert.deepEqual(echoes(keyed, [...MAIL_BITS, LEAK.phone]), []);
});

test("id check digit: only a valid 18-digit id reads as one", () => {
  assert.equal(E.idChecksum("11010519491231002X"), true);
  assert.equal(E.idChecksum("110105194912310021"), false);
});
