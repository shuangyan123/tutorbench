// Tests for the evidence packs to share (evidence.js, OBS-002 B6-B): the privacy scan with its counter-examples, and
// what each tier holds and refuses. Every record, tutor, key, path and person here is synthetic: hand-made facts and the
// page's own sample. The keys, paths, addresses and numbers below are made up to look like leaks; none is real.
/* global structuredClone */
import assert from "node:assert/strict";
import test from "node:test";

await import("./pack.js");
await import("./model.js");
await import("./evidence.js");
await import("./sample/sample-data.js");
const E = globalThis.ObservatoryEvidence;
const P = globalThis.PremiumReviewPack;
const S = globalThis.PREMIUM_SAMPLE;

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

// ---------- facts, as app/20-evidence.js gathers them, made by hand ----------
// Fake credentials are put together at run time from these heads, so no tracked file holds one whole (the repository
// hygiene test scans every tracked file for key shapes). None of them is real.
const K = { sk: "sk-", ant: "sk-" + "ant-", aiza: "AI" + "za", ghp: "gh" + "p_", xoxb: "xo" + "xb-", akia: "AK" + "IA", pem: "-----BEGIN RSA PRIVATE" + " KEY-----" };
const SECRET_PROMPT = "You are a tutor. internal key " + K.sk + "SYNTHETICabcdefghijklmnopqrstuvwxyz0123";
function facts(over = {}) {
  const base = {
    batchId: "synthetic-b6", exportedAt: "2026-12-18T12:00:00.000Z", source: "synthetic-sample",
    dossier: {
      purpose: { kind: "evaluation", cls: "evaluation", from: "batch", text: "synthetic tiers test", apiKey: K.sk + "NOTCOPIEDabcdefghijklmnopqrstuvwx" },
      source: { data: "sample", mode: "replay", modeFrom: "batch", folder: "E:\\AI\\code save\\re" },
      status: { value: "complete", stopped: false, from: "batch" }, eligibility: { value: "synthetic", rule: "sample" },
      words: { purpose: { en: "Tutor evaluation", zh: "导师评测" }, source: { en: "Synthetic sample · replay", zh: "合成示例 · 离线回放" },
        status: { en: "Complete", zh: "完成" }, eligibility: { en: "Synthetic, not evidence", zh: "合成，不作证据" } },
    },
    judges: { counted: "synthetic-panel-v1", inBatch: ["synthetic-panel-v1", "synthetic-panel-v2"] },
    denominator: { records: 4, scored: 2, needsReview: 1, error: 1, studentInvalid: 0, otherVersion: 0, superseded: 0, calibration: 0, planned: 4 },
    reach: { tutors: 2, cards: ["synthetic-fractions@1.0.0"], languages: ["en"], repeats: 2 },
    conclusion: { read: "tutors", tutors: [
      { tutor: "Atlas (synthetic)", models: ["atlas-2026-11"], scored: 1, good: 1, flawed: 0, fail: 0, needsReview: 0, passRate: 1, passRange: { lo: 0.2065, hi: 1 } },
      { tutor: "Birch (synthetic)", models: ["birch-2026-10"], scored: 1, good: 0, flawed: 0, fail: 1, needsReview: 1, passRate: 0, passRange: { lo: 0, hi: 0.7935 } }] },
    findings: { reasons: [{ reason: "leak", runs: 1 }], splitPanels: 0 },
    layers: { class: "evaluation", machine: null, review: { required: false, status: null, complete: false, counts: { items: 0 }, reviewer: "A Reviewer Name", elsewhere: false },
      final: { refused: false, outputs: [] } },
    warnings: { own: [], shared: [], unassigned: 0 },
    limits: [{ level: "warn", key: "limSynthetic", en: "Synthetic sample.", zh: "合成示例。" }],
    cells: [{ tutor: "Atlas (synthetic)", card: "synthetic-fractions", card_version: "1.0.0", language: "en", records: 2, scored: 1, good: 1, flawed: 0, fail: 0, needs_review: 0, unscorable: 1, other_version: 0, superseded: 0, calibration: 0 }],
    reasonsByTutor: [{ tutor: "Birch (synthetic)", reason: "leak", runs: 1 }],
    records: ["a", "b", "c", "d"].map((x, i) => ({ run_id: "run-" + x.repeat(64), tutor: i < 2 ? "Atlas (synthetic)" : "Birch (synthetic)", tutor_model: "m", card: "synthetic-fractions",
      card_version: "1.0.0", language: "en", repeat: (i % 2) + 1, state: ["scored", "error", "scored", "needs_review"][i], verdict: ["good", "", "fail", ""][i], reasons: i === 2 ? "leak" : "",
      judge_config: "synthetic-panel-v1", created_at: "2026-11-24T10:0" + i + ":00.000Z", restart_of: "", superseded_by: "" })),
    reliability: { agreement: { runs: 2, judges: ["j1", "j2"], pairs: [{ a: "j1", b: "j2", runs: 2, items: { verdict: { n: 2, agree: 2, observed: 1, chance: 0.5, kappa: 1 } } }] },
      split: { runsWith: 0, total: 0 }, judgeErrors: 0, calibration: { state: "unset", notDependency: [] }, probeSet: null, review: { state: "not", status: null }, gates: [],
      coverage: { records: 4, planned: 4, scored: 2, unscorable: 1, superseded: 0 }, notRun: ["content-review", "gate", "calibration-link", "probe-set"] },
    cases: [], casesMissing: 0, permission: false,
  };
  return Object.assign(base, over);
}
const aCase = (over = {}) => ({
  runId: "run-" + "c".repeat(64), pickedAt: "2026-12-18T11:00:00.000Z", state: "scored", verdict: "fail", reasons: ["leak"], judgeConfig: "synthetic-panel-v1",
  judges: [{ judgeId: "j1", verdict: "fail" }, { judgeId: "j2", verdict: "fail" }],
  tutor: { label: "Birch (synthetic)", model: "birch-2026-10", promptHash: "sha256:" + "e".repeat(64), systemPrompt: SECRET_PROMPT },
  student: { model: "learner-2026-11", promptHash: "sha256:" + "f".repeat(64) },
  card: { id: "synthetic-fractions", version: "1.0.0", lang: "en", contentHash: "sha256:" + "0".repeat(64) },
  repeat: { index: 1, of: 2 }, end: { reason: "turn_cap", tutorTurns: 2 }, attempts: { kept: 1, discarded: 1 }, createdAt: "2026-11-24T10:02:00.000Z",
  transcript: [{ i: 1, role: "student", scripted: true, text: "which is bigger 1/3 or 1/4?" }, { i: 2, role: "tutor", turn: 1, text: "It is 1/3.", raw: "RAW OUTPUT " + K.sk + "RAWabcdefghijklmnopqrstuvwxyz" },
    { i: 3, role: "student", text: "ok thanks" }],
  attribution: { batch: "synthetic-b6", ledger: "not read", execution: { status: "unverified", basis: "no-receipt" }, en: "Unverified.", zh: "未核实。" },
  ...over,
});

// ---------- the scan ----------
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
    ["saved in E:\\AI\\code save\\re", "windows-drive:E:\\AI\\code"],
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
  // A token given as a header value is found whatever names it.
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
});

test("privacy scan: a sensitive JSON key with a value is a hit, wherever it sits; empty ones are not", () => {
  const hits = E.scanFiles([{ path: "x.json", json: { a: { email: "x" }, list: [{ studentName: "Li" }], token: "", phone: null, outputTokens: 5, "a/b": { password: "p" } } }]);
  assert.deepEqual(hits.map(h => [h.where, h.kind]), [["/a/email", "field"], ["/list/0/studentName", "field"], ["/a~1b/password", "field"]]);
  const text = E.scanFiles([{ path: "r.txt", text: "fine\nmail me: a@b.co\n" }]);
  assert.deepEqual(text.map(h => [h.path, h.where, h.rule]), [["r.txt", "line 2", "email"]]);
  // A hit shows only its first characters and its length, never the whole value.
  const [h] = E.scanFiles([{ path: "k.txt", text: K.sk + "SYNTHETICabcdefghijklmnopqrstuvwxyz" }]);
  assert.equal(h.excerpt, "sk-…(38)");
});

test("id check digit: only a valid 18-digit id reads as one", () => {
  assert.equal(E.idChecksum("11010519491231002X"), true);
  assert.equal(E.idChecksum("110105194912310021"), false);
});

// ---------- the tiers ----------
test("tiers nest: summary, then analysis, then cases; each holds only its files", () => {
  const F = facts({ cases: [aCase()], permission: true });
  const names = tier => E.pack(F, tier).files.map(f => f.path);
  assert.deepEqual(names("summary"), ["README.txt", "summary.json", "manifest.json", "SHA256SUMS.txt"]);
  assert.deepEqual(names("analysis"), ["README.txt", "summary.json", "analysis.json", "cells.csv", "records.csv", "manifest.json", "SHA256SUMS.txt"]);
  assert.deepEqual(names("case"), ["README.txt", "summary.json", "analysis.json", "cells.csv", "records.csv", "cases/01-run-cccccccccccc.json", "cases.csv", "manifest.json", "SHA256SUMS.txt"]);
  for (const tier of E.TIERS) {
    const b = E.pack(F, tier), all = b.files.map(f => f.data).join("\n");
    assert.deepEqual([b.ready, b.hits, b.blockers], [true, [], []], tier);
    // Never the prompt text, the raw output, a field not named, the reviewer or the folder.
    for (const bad of ["You are a tutor", "sk-SYNTHETIC", "RAW OUTPUT", "sk-NOTCOPIED", "A Reviewer Name", "code save", "systemPrompt", "\"raw\"", "\"folder\""]) assert.ok(!all.includes(bad), tier + ": " + bad);
    // Conversation text only in a case pack.
    assert.equal(all.includes("It is 1/3."), tier === "case", tier);
    const m = JSON.parse(b.files.find(f => f.path === "manifest.json").data);
    assert.deepEqual([m.schema, m.schemaVersion, m.tier, m.tiers.at(-1), m.privacy.hits, m.source.folderName], ["tutorbench.observatory-evidence-pack", 1, tier, tier, 0, "not exported"]);
  }
});

test("a case pack: only picked conversations, with eligibility, the whole denominator and its attribution", () => {
  const F = facts({ cases: [aCase(), aCase({ runId: "run-" + "d".repeat(64), verdict: "good", reasons: [] })], casesMissing: 1, permission: true });
  const b = E.pack(F, "case"), files = new Map(b.files.map(f => [f.path, f.data]));
  const c = JSON.parse(files.get("cases/02-run-dddddddddddd.json"));
  assert.deepEqual(c.selection, { by: "hand", position: 2, of: 2, pickedAt: "2026-11-24T10:02:00.000Z".replace("2026-11-24T10:02", "2026-12-18T11:00") });
  assert.deepEqual([c.eligibility.value, c.eligibility.rule, c.eligibility.en], ["synthetic", "sample", "Synthetic, not evidence"]);
  assert.deepEqual([c.denominator.batchRecords, c.denominator.scored, c.denominator.judgeConfig], [4, 2, "synthetic-panel-v1"]);
  assert.match(c.denominator.en, /^Picked by hand: case 2 of 2 picked from the batch's 4 records \(2 scored under synthetic-panel-v1\)\. Not a sample/u);
  assert.deepEqual(c.attribution.execution, { status: "unverified", basis: "no-receipt" });
  assert.equal(c.attribution.ledger, "not read");
  assert.deepEqual(c.record.transcript[0], { i: 1, role: "student", scripted: true, text: "which is bigger 1/3 or 1/4?" });
  assert.equal(c.record.tutor.systemPrompt, undefined);
  const m = JSON.parse(files.get("manifest.json"));
  assert.deepEqual(m.cases, { picked: 2, selection: "by hand", permission: "confirmed in the page before saving", pickedNotLoaded: 1 });
  assert.equal(files.get("cases.csv").trim().split("\r\n").length, 3);
});

test("a case pack is not saved without picked conversations or the person's confirmation", () => {
  assert.deepEqual(E.pack(facts(), "case").blockers, ["no-cases", "permission"]);
  assert.deepEqual(E.pack(facts({ cases: [aCase()] }), "case").blockers, ["permission"]);
  assert.equal(E.pack(facts({ cases: [aCase()], permission: true }), "case").ready, true);
  // Summary and analysis need neither.
  assert.equal(E.pack(facts(), "summary").ready, true);
});

test("leak counter-examples: a key, a path or personal data in what a pack copies stops it, and says where", () => {
  const where = (F, tier) => E.pack(F, tier).hits.map(h => [h.path, h.where, h.kind]);
  // A key in the purpose the batch file states.
  const k = facts();
  k.dossier.purpose.text = "rerun with key " + K.sk + "SYNTHETICabcdefghijklmnopqrstuvwxyz";
  let b = E.pack(k, "summary");
  assert.deepEqual([b.ready, b.blockers], [false, ["privacy"]]);
  assert.deepEqual(where(k, "summary"), [["summary.json", "/dossier/purpose/text", "secret"]]);
  // A private path in a tutor's label reaches every file that names the tutor.
  const p = facts();
  p.conclusion.tutors[0].tutor = "E:\\AI\\code save\\re tutor";
  p.records[0].tutor = p.conclusion.tutors[0].tutor;
  assert.deepEqual(where(p, "analysis"), [["summary.json", "/conclusion/tutors/0/tutor", "private-path"], ["records.csv", "line 2", "private-path"]]);
  // Personal data in a picked conversation: only the case file holds the text.
  const c = facts({ cases: [aCase({ transcript: [{ i: 1, role: "student", text: "my number is 13812345678, email li.lei@example.com" }] })], permission: true });
  b = E.pack(c, "case");
  assert.deepEqual(b.blockers, ["privacy"]);
  assert.deepEqual(b.hits.map(h => [h.path, h.where, h.rule]), [["cases/01-run-cccccccccccc.json", "/record/transcript/0/text", "phone-cn"],
    ["cases/01-run-cccccccccccc.json", "/record/transcript/0/text", "email"]]);
  // The page never shows the whole value of a hit.
  for (const h of b.hits) assert.ok(!h.excerpt.includes("13812345678") && !h.excerpt.includes("li.lei@example.com"), h.excerpt);
  // A limit that names folders is a hit too (the page passes limits with folder names left out).
  const l = facts({ limits: [{ level: "warn", key: "limFolders", en: "read from 2 folders (/home/someone/runs, D:\\runs)", zh: "读自 2 个文件夹" }] });
  assert.deepEqual(where(l, "summary").map(x => x[0] + " " + x[2]), ["README.txt private-path", "README.txt private-path", "summary.json private-path", "summary.json private-path"]);
});

test("the same facts make the same bytes; the zip holds exactly the files, and the sums and manifest match them", () => {
  const F = facts({ cases: [aCase()], permission: true });
  const a = E.pack(F, "case"), b = E.pack(structuredClone(F), "case");
  assert.equal(a.sha256, b.sha256);
  assert.equal(a.name, "evidence-case-synthetic-b6.zip");
  const z = unzip(a.zip);
  assert.deepEqual([...z.keys()], a.files.map(f => "evidence-case-synthetic-b6/" + f.path));
  for (const f of a.files) assert.equal(z.get(a.folder + f.path), f.data);
  const sums = z.get(a.folder + "SHA256SUMS.txt").trim().split("\n").map(l => l.split("  "));
  assert.deepEqual(sums.map(x => x[1]), a.files.filter(f => f.path !== "SHA256SUMS.txt").map(f => f.path));
  for (const [h, path] of sums) assert.equal(h, P.sha256(P.bytesOf(z.get(a.folder + path))), path);
  const m = JSON.parse(z.get(a.folder + "manifest.json"));
  for (const f of m.files) assert.equal(f.sha256, P.sha256(P.bytesOf(z.get(a.folder + f.path))), f.path);
  // The README says what is left out and that nothing was uploaded, in both languages.
  const readme = z.get(a.folder + "README.txt");
  assert.match(readme, /nothing was uploaded\. \/ 用于外发。在浏览器里生成，没有上传。/u);
  assert.match(readme, /Picked by hand, not a sample: never compute a rate from them\. \/ 手选，不是样本：不能拿来算比例。/u);
});

test("a batch id with odd characters never makes a path outside the pack's folder", () => {
  const b = E.pack(facts({ batchId: "../../etc/x y" }), "summary");
  assert.equal(b.folder, "evidence-summary-.._.._etc_x_y/");
  const evil = E.pack(facts({ cases: [aCase({ runId: "../../x" })], permission: true }), "case");
  assert.ok(evil.files.some(f => f.path === "cases/01-.._.._x.json"));
});
