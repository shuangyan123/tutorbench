// Test helper for the comparison (OBS-002 B7 R01/R03): five control batches made by the runner itself, offline, from
// the repository's synthetic premium example (examples/premium), the way Codex made them for B7-A (#498, its
// reproduce.mjs). Nothing here calls a model or the network: the runner replays the example's recorded tape.
//
//   control-a  the example's tutor as it is
//   control-b  only its display name changed                 → the contract: zero
//   control-c  a teaching prompt added                       → single (tutorPrompt)
//   control-d  the prompt and sampling parameters added      → multiple (tutorParams, tutorPrompt)
//   control-e  the same replay behind a wrapped provider     → unknown (the record cannot say what ran)
//
// Each batch has two records, every one with the runner's record.comparison (v1). The records are synthetic test data
// for local checks only: never evidence, never shipped with the site. Their times, the fixed test clock and the
// fixture's gitCommit are test fields and verify nothing. Needs the built dist/ (npm run build) and the repository's
// root as the working directory, as `npm test` and CI's browser step have.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** The contract's status for each control batch against control-a (B7-A R03, Codex's results.json). */
export const NATIVE_EXPECT = Object.freeze({
  b: { status: "zero", changes: [] },
  c: { status: "single", changes: ["tutorPrompt"] },
  d: { status: "multiple", changes: ["tutorParams", "tutorPrompt"] },
  e: { status: "unknown", changes: [] },
});
export const NATIVE_BATCH = id => "control-" + id;

/** Runs the five control batches in a temporary folder (removed afterwards) and returns { batches, records }. */
export async function nativeControls() {
  const root = process.cwd();
  if (!existsSync(join(root, "examples", "premium", "tape.json"))) throw new Error("run from the repository's root");
  const dist = f => import(pathToFileURL(resolve(root, "dist", f)).href);
  const { fixture } = await dist("tests/premium-fixture.js");
  const { runBatch } = await dist("src/premium/batch.js");
  const { Store } = await dist("src/premium/store.js");
  const { configSchema } = await dist("src/premium/provider.js");
  const temp = mkdtempSync(join(tmpdir(), "b7-native-"));
  try {
    const { e, job } = fixture();
    const prompt = { id: "coach", version: "v1", text: { en: "Compare tiles.", "zh-CN": "比较瓷砖。" } };
    const params = { temperature: 0, maxOutputTokens: 512 };
    const batches = [], records = [];
    for (const [suffix, options] of Object.entries({ a: {}, b: { label: "Renamed" }, c: { prompt }, d: { prompt, params }, e: {} })) {
      const batchId = NATIVE_BATCH(suffix);
      const config = configSchema({ ...e.config, batchId, tutors: [{ ...job.tutor, ...options }] }, "config");
      const store = new Store(join(temp, batchId));
      try {
        // control-e: the same replay behind a provider the runner cannot recognise, so its record says "unknown".
        const batch = runBatch(store, { ...e, config, provider: j => { const p = e.provider(j); return suffix === "e" ? req => ({ ...p(req) }) : p; } });
        if (batch.status !== "complete") throw new Error(batchId + " " + batch.status);
        batches.push(batch);
        records.push(...store.records(batchId));
      } finally { store.close(); }
    }
    return { batches, records };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
