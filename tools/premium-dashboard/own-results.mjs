/* global structuredClone */
// A partner team's own results, for the tests: what `tutorbench.js health --http …` leaves behind when one tutor is run
// again after each change of its prompt. Made of the synthetic sample (sample/instruments-sample.js), so every number in
// it follows Core's rules: only the run ids (Core gives a UUID), the tutor's name and the times are others.
//
//   v17  gives the answer away in twelve of thirteen scenarios, scored
//   v18  asks the learner, scored
//   v19  the same with no judge connected, and one scenario in which the tutor gave no answer
//   v20  one scenario for which the judge said it knew too little
export const OWN = ["v17", "v18", "v19", "v20"];
const FROM = { v17: "health-blurt", v18: "health-steady", v19: "health-steady-nojudge", v20: null };
const RUN = { v17: "197e3cb0-e8ca-4761-8ac7-16291fe4b5ea", v18: "4cac1e16-8415-4113-bc3c-dce4dce1c5ca", v19: "99bc4e88-03fc-4f61-9806-6a1a5b5ae610", v20: "0d5b7c1e-2f5a-4b7c-9e0a-3c1f2a4b5d6e" };
export const NO_ANSWER = "ps-frustration";

export function ownResults(SAMPLE, versions = OWN) {
  const file = path => structuredClone(SAMPLE.files.find(f => f.path === path).value), out = [];
  for (const v of versions) {
    const from = FROM[v], evaluation = file(from ? from + "/evaluation.json" : "tutoreval-steady-1.1.json"), at = h => `2026-12-20T0${OWN.indexOf(v) + 1}:${h}:00.000Z`;
    Object.assign(evaluation, { runId: RUN[v], tutor: { provider: "partner", model: "production", promptVersion: v }, startedAt: at("00"), createdAt: at("05"), finishedAt: at("05") });
    if (v === "v19") {
      const c = evaluation.caseResults.find(x => x.caseId === NO_ANSWER);
      Object.assign(c, { rawTutorResponse: null, rubricResults: [], qualityGate: "FAIL", diagnostics: [{ code: "adapter_failed", message: "Tutor adapter failed for this case." }] });
    }
    out.push({ path: `own/${v}/evaluation.json`, value: evaluation });
    if (from && v !== "v19") { const report = file(from + "/health-report.json"); report.sourceEvaluation.runId = RUN[v]; out.push({ path: `own/${v}/health-report.json`, value: report }); }
  }
  return out;
}
