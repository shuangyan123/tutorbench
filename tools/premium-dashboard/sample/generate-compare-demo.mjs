// Generates the synthetic single-variable comparison demonstration for the Observatory's Compare view (OBS-002 B7-B).
//
// Why it exists: the Compare view reads a comparison only through Codex's B7-A contract (M.compareControls), and that
// contract calls a comparison single-variable only when every condition is recorded. The current runner does not record
// how the tutor was asked to think, so every record it writes leaves the tutor's reasoning mode unknown and no pair it
// produces can read as single-variable. A demonstration of that state therefore cannot come from the runner. This script
// builds one, in the open:
//
// - The conversations, judge ballots and scores are the synthetic sample's own (sample-data.js, itself synthetic
//   offline replays): the "Atlas · coach" tutor with version 1.0.0 of its teaching prompt (batch synthetic-prompt-08)
//   for side A and version 1.1.0 (batch synthetic-prompt-09) for side B. Nothing is rescored, and no verdict changes.
// - Each record is rewritten into the current record layout (schema 6) with every condition the contract checks stated
//   by this scenario, the same for both sides: the student protocol, the student's response format and inference, and
//   the tutor's reasoning mode (thinking disabled). These values are the scenario's design, not something a runner
//   recorded; the page says so wherever the demonstration shows.
// - Side A never ran one case in Chinese, so the comparison also shows a case only one side has.
// - New run ids and batch ids, so no demonstration record can be mistaken for a sample record.
//
// The result is synthetic from end to end and gives no research evidence (the contract keeps researchEligible and
// causal false whatever the status). It is not a template for real batches: a real batch that did not record a
// condition stays unknown, and nothing fills it in.
//
// Usage: node tools/premium-dashboard/sample/generate-compare-demo.mjs [--check]
//   --check  compare with the committed compare-demo.js and fail if it is out of date
/* global structuredClone */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
export const DEMO_FILE = join(here, "compare-demo.js");
export const DEMO_BATCHES = { a: "synthetic-demo-coach-1-0", b: "synthetic-demo-coach-1-1" };
const SOURCE = { a: "synthetic-prompt-08", b: "synthetic-prompt-09" };
const TUTOR_ID = "atlas-coach";
const LABEL = "Atlas · coach (synthetic demo)";
const DAY = { a: "2026-12-01", b: "2026-12-02" };
// Side A never ran this case in this language: an "only B" case.
const LEFT_OUT = { side: "a", id: "synthetic-loops", lang: "zh-CN" };
const sha = text => createHash("sha256").update(text).digest("hex");
const PROTOCOL = { protocolVersion: "1.0.0", protocolHash: "sha256:" + sha("synthetic-demo-student-protocol@1.0.0") };
const NOTE = "Synthetic comparison demonstration: conversations and scores from the synthetic sample, every condition stated by the scenario (the tutor's reasoning mode included), not runner output. Not real results; no research evidence.";

// The synthetic sample as the page loads it (sample-data.js sets globalThis.PREMIUM_SAMPLE), read once.
function loadSample() {
  if (!globalThis.PREMIUM_SAMPLE) createRequire(import.meta.url)(join(here, "sample-data.js"));
  return globalThis.PREMIUM_SAMPLE;
}

const shift = (side, iso) => DAY[side] + String(iso).slice(10);

function demoRecord(side, source) {
  const r = structuredClone(source);
  r.schemaVersion = 6;
  r.runId = "run-" + sha("compare-demo/" + side + "/" + source.runId);
  r.batchId = DEMO_BATCHES[side];
  r.createdAt = shift(side, source.createdAt);
  r.code = { gitCommit: "synthetic-demo", runnerVersion: "synthetic-demo" };
  Object.assign(r.card, PROTOCOL);
  r.tutor = { ...r.tutor, label: LABEL, thinking: "disabled", reasoningEffort: "none" };
  r.student = { ...r.student, responseFormat: { type: "json_object" }, thinking: "disabled",
    studentInference: { ...r.student.params, thinking: "disabled", reasoningEffort: "none" } };
  // The student's calls name the same inference as the record and the batch, as the runner writes them.
  r.calls = (r.calls || []).map(c => (c && c.role === "student" ? { ...c, studentInference: { ...r.student.studentInference } } : c));
  r.scorings = r.scorings.map(s => ({ ...s, createdAt: shift(side, s.createdAt) }));
  return r;
}

function demoBatch(side, source, records) {
  const b = structuredClone(source);
  const scored = records.filter(r => r.status === "scored").length;
  return { ...b, batchId: DEMO_BATCHES[side], createdAt: shift(side, b.createdAt), gitCommit: "synthetic-demo",
    purpose: "Synthetic comparison demonstration, side " + side.toUpperCase() + ": teaching prompt " + b.tutors.find(t => t.id === TUTOR_ID).prompt.version + ". Not real results.",
    tutors: b.tutors.filter(t => t.id === TUTOR_ID).map(t => ({ ...t, label: LABEL, thinking: "disabled", reasoningEffort: "none" })),
    studentInference: { ...records[0].student.studentInference },
    planned: records.length, spentUsd: Number(records.reduce((s, r) => s + (r.usage && r.usage.totalUsd || 0), 0).toFixed(6)),
    runs: { planned: records.length, superseded: 0, scored, error: 0, unscored: 0, studentInvalid: 0, needsReview: records.length - scored } };
}

export function buildDemo(sample = loadSample()) {
  const records = [], batches = [];
  for (const side of ["a", "b"]) {
    const source = sample.records
      .filter(r => r.batchId === SOURCE[side] && r.tutor && r.tutor.id === TUTOR_ID)
      .filter(r => !(side === LEFT_OUT.side && r.card.id === LEFT_OUT.id && r.card.lang === LEFT_OUT.lang))
      .sort((x, y) => String(x.createdAt).localeCompare(String(y.createdAt)) || x.runId.localeCompare(y.runId));
    if (!source.length) throw new Error("the synthetic sample has no " + TUTOR_ID + " runs in " + SOURCE[side]);
    const mine = source.map(r => demoRecord(side, r));
    records.push(...mine);
    batches.push(demoBatch(side, sample.batches.find(b => b.batchId === SOURCE[side]), mine));
  }
  return { source: "synthetic", demo: "compare", note: NOTE, batches, records };
}

export function demoText(demo = buildDemo()) {
  return "// Generated by generate-compare-demo.mjs. Synthetic data only; do not edit by hand.\n" +
    "// " + NOTE + "\n" +
    "globalThis.PREMIUM_COMPARE_DEMO = " + JSON.stringify(demo) + ";\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { check: { type: "boolean" } } });
  const text = demoText();
  if (values.check) {
    if (readFileSync(DEMO_FILE, "utf8") !== text) { console.error("compare-demo.js is out of date: run node tools/premium-dashboard/sample/generate-compare-demo.mjs"); process.exit(1); }
    console.log("compare-demo.js is up to date");
  } else {
    writeFileSync(DEMO_FILE, text);
    console.log("wrote " + DEMO_FILE + " (" + text.length + " bytes)");
  }
}
