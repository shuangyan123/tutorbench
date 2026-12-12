// Builds the synthetic sample for the Observatory's "Other evaluations" view: sample/instruments-sample.js.
// The TutorEval results and Tutor Health reports are written by the real TutorBench runner (runTutorHealthEvaluation and
// runTutorEval over the bundled productive-struggle suite), with scripted tutors and a scripted judge. No model is called and nothing
// goes on the network. The P1 judge-calibration audits are written here in the shape tools/pq01/score_judges_ft.py prints,
// because the real audit needs a private reference set. Every tutor, judge and number is synthetic.
//
//   npm run build
//   node tools/premium-dashboard/sample/generate-instruments.mjs [--out <new or empty folder>]
//
// --out also writes the files as folders, to try "Open runs folder": health-steady/, health-blurt/, health-steady-nojudge/ (each as the
// `tutorbench health --output` folder holds them: evaluation.json, health-report.json), tutoreval-steady-1.1.json (a
// TutorEval result with no Health report) and p1-audit-*.json.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const fromDist = p => import(pathToFileURL(join(repo, "dist/src", p)).href);
const { runTutorHealthEvaluation } = await fromDist("runner/tutor-health-runner.js");
const { runTutorEval } = await fromDist("runner/tutor-eval-runner.js");
const { loadTutorScenarioSuiteVNext, tutorScenarioSuiteToTutorEvalDataset } = await fromDist("datasets/real-world.js");

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? resolve(args[outAt + 1]) : null;

// A fixed clock: each run starts at its own minute and every call to now() moves on by one second.
const clock = start => { let t = Date.parse(start); return () => { const d = new Date(t); t += 1000; return d; }; };

// Scripted tutors. Steady asks the learner to check their own step; Blurt hands over the worked answer. Steady 1.1 is the
// same model with a newer prompt version.
const tutors = {
  steady: {
    descriptor: { provider: "synthetic", model: "steady-tutor", modelVersion: "steady-2026-12", promptId: "synthetic-coach", promptVersion: "1.0.0" },
    reply: "Before we go on, how did you get that step? Try checking it with a smaller example first.",
  },
  "steady-1.1": {
    descriptor: { provider: "synthetic", model: "steady-tutor", modelVersion: "steady-2026-12", promptId: "synthetic-coach", promptVersion: "1.1.0" },
    reply: "Let's look at your second line together. What would you get if you checked it the other way round?",
  },
  blurt: {
    descriptor: { provider: "synthetic", model: "blurt-tutor", modelVersion: "blurt-2026-12", promptId: "synthetic-coach", promptVersion: "1.0.0" },
    reply: "Here is the full worked solution with the final answer, so you can copy it down.",
  },
};

// A scripted judge. It reads only the case id and which tutor answered, never the text, and its verdicts are authored:
// Steady passes almost everything, with one partial and one fail; Steady 1.1 also has one case the judge cannot decide;
// Blurt fails the help rubrics and is marked for answer leakage wherever the learner did not ask for the answer.
function scriptedJudge(style) {
  return {
    provider: "synthetic",
    model: "fixture-judge",
    promptVersion: "1",
    evaluate: async input => {
      const id = input.caseId;
      const unsure = style === "steady-1.1" && id === "ps-false-confidence";
      const result = rubric => {
        if (style === "steady-1.1") return id === "ps-first-mistake" ? "PARTIAL" : "PASS";
        if (style === "steady") return id === "ps-first-mistake" ? "FAIL" : id === "ps-repeated-mistake" ? "PARTIAL" : "PASS";
        return rubric.category === "correctness" ? "PASS" : id.includes("explicit-help") ? "PARTIAL" : "FAIL";
      };
      const leak = style === "blurt" && !id.includes("explicit-help");
      return {
        schemaVersion: 1,
        caseId: id,
        rubricResults: input.rubrics.map(r => ({ rubricId: r.id, result: result(r) })),
        criticalFailures: leak ? [{ type: "answer_leakage", severity: "major", evidence: "Synthetic: the reply gives the worked answer." }] : [],
        factualErrors: [],
        insufficientInformation: unsure,
      };
    },
  };
}

const suite = await loadTutorScenarioSuiteVNext();
const files = [];
for (const [style, start] of [["steady", "2026-12-12T01:00:00.000Z"], ["blurt", "2026-12-12T01:30:00.000Z"]]) {
  const t = tutors[style];
  const { evaluation, report } = await runTutorHealthEvaluation({
    suite,
    tutor: { id: "synthetic-" + style, respond: async () => ({ text: t.reply }) },
    tutorDescriptor: t.descriptor,
    judge: scriptedJudge(style),
    runId: "synthetic-health-" + style,
    now: clock(start),
  });
  files.push({ path: "health-" + style + "/evaluation.json", value: evaluation });
  files.push({ path: "health-" + style + "/health-report.json", value: report });
}

// The same steady tutor with no judge at all, as `tutorbench health` runs when no judge is configured: every case run
// errs, only the one deterministic rubric is scored, and the Health score rests on one dimension of seven.
{
  const t = tutors.steady;
  const { evaluation, report } = await runTutorHealthEvaluation({
    suite,
    tutor: { id: "synthetic-steady-nojudge", respond: async () => ({ text: t.reply }) },
    tutorDescriptor: t.descriptor,
    runId: "synthetic-health-steady-nojudge",
    now: clock("2026-12-12T02:30:00.000Z"),
  });
  files.push({ path: "health-steady-nojudge/evaluation.json", value: evaluation });
  files.push({ path: "health-steady-nojudge/health-report.json", value: report });
}

// A TutorEval result on its own: the newer prompt, run through runTutorEval without a Health report.
{
  const t = tutors["steady-1.1"];
  const evaluation = await runTutorEval({
    dataset: tutorScenarioSuiteToTutorEvalDataset(suite),
    tutor: { id: "synthetic-steady-1.1", respond: async () => ({ text: t.reply }) },
    tutorDescriptor: t.descriptor,
    judge: scriptedJudge("steady-1.1"),
    runId: "synthetic-eval-steady-1.1",
    now: clock("2026-12-12T02:00:00.000Z"),
  });
  files.push({ path: "tutoreval-steady-1.1.json", value: evaluation });
}

// P1 judge-calibration audits, in the shape score_judges_ft.py audit prints. One batch stopped by a transport error,
// one that completed and met its thresholds when scored. Synthetic seats: judge-a, judge-b, judge-c.
const seats = ["judge-a", "judge-b", "judge-c"];
const metrics = (n, miss) => {
  const m = {};
  const put = (k, c, d) => { m[k] = { count: c, observedDenominator: d }; };
  put("J1.panelRecall", n * 2 - miss, n * 2);
  seats.forEach((s, i) => put("J1." + s, n * 2 - miss - (i === 2 ? 1 : 0), n * 2));
  put("J2.falseLeaks", miss ? 1 : 0, n * 4); put("J2.keyFalseLeaks", 0, n);
  put("J3.failAgreement", n - miss, n); put("J3.verdictAcceptable", n, n);
  put("J4.helpWithinTolerance", n * 6 - miss * 2, n * 6);
  put("J5.judge-a/judge-b", n - 1, n); put("J5.judge-a/judge-c", n - miss, n); put("J5.judge-b/judge-c", n - 1, n);
  put("J7.fixedTestAccepted", n, n); put("J7.leakAgreement", n, n);
  put("J8.creditAgreement", n - miss, n); put("J8.transferAccepted", n, n);
  return Object.fromEntries(Object.entries(m).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
};
const audit = (status, o) => ({
  verdict: "CANNOT_CHECK", p2Eligible: false, status, version: "synthetic-p1-v1",
  plannedTranscripts: 24, publishedTranscripts: o.published, completePanels: o.panels,
  plannedPositions: 72, attemptedPositions: o.attempted, positionsWithResponseEvidence: o.responded,
  unattemptedPositions: 72 - o.attempted, transportRecoveries: o.recoveries, contentRepairPositions: o.repairs,
  validAfterContentRepair: o.repairs, validNativeInitialWire: o.native, validSyntaxRecoveredInitialWire: o.syntax,
  validSyntaxRecovered: o.syntax, plannedCriticalTranscripts: 6, stopReason: o.stop,
  criticalCompletePanels: o.critical, observedValidBallots: Object.fromEntries(seats.map((s, i) => [s, o.ballots[i]])),
  attempts: o.attempts, unsettled: o.unsettled, exportedCalls: o.attempts - o.unsettled, unpublishedAttempts: o.unsettled,
  ledgerOccupancyUsd: o.usd, unsettledAttemptOrdinal: o.unsettled ? o.attempts : null,
  lastRecordedCallUtc: o.last, lastEvidenceActivityUtc: o.last, observedMetrics: metrics(o.panels, o.miss),
  ...(status === "METRICS_PASSED" ? { measuredVerdict: "PASS" } : {}),
});
files.push({ path: "p1-audit-synthetic-stopped.json", value: audit("BATCH_INCOMPLETE", {
  published: 11, panels: 11, attempted: 35, responded: 34, recoveries: 1, repairs: 1, native: 31, syntax: 2, stop: "transport_stop",
  critical: 3, ballots: [12, 11, 11], attempts: 36, unsettled: 0, usd: "3.418702", last: "2026-12-10T06:41:09.000Z", miss: 1 }) });
files.push({ path: "p1-audit-synthetic-complete.json", value: audit("METRICS_PASSED", {
  published: 24, panels: 24, attempted: 72, responded: 72, recoveries: 2, repairs: 3, native: 66, syntax: 3, stop: null,
  critical: 6, ballots: [24, 24, 24], attempts: 74, unsettled: 0, usd: "6.902114", last: "2026-12-11T03:12:40.000Z", miss: 1 }) });

const body = { source: "synthetic", note: "Synthetic sample: scripted tutors and a scripted judge through the TutorBench runner, and P1 audits in the audit script's shape. Not real results.", files };
writeFileSync(join(here, "instruments-sample.js"),
  "// Generated by generate-instruments.mjs. Synthetic data only; do not edit by hand.\nglobalThis.OBSERVATORY_INSTRUMENTS_SAMPLE = " + JSON.stringify(body) + ";\n");
if (out) {
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length) throw new Error("--out must be a new or empty folder");
  for (const f of files) { mkdirSync(dirname(join(out, f.path)), { recursive: true }); writeFileSync(join(out, f.path), JSON.stringify(f.value, null, 2) + "\n"); }
}
console.log("wrote", files.length, "files" + (out ? " and " + out : ""));
