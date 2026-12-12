// Builds the synthetic sample for the Observatory's workbench view: sample/workbench-sample.js.
// Everything in it is written by Core itself: `premium plan` and an offline replay `premium run --workbench`, over the
// synthetic cards and tape in examples/premium (two scripted tutors, mock judges). No model is called; the run goes
// under scripts/test-network-guard.mjs, so nothing can leave this machine. The run is stopped with the operator's stop
// marker part way through, as a person would, and the files are captured at that moment.
//
//   npm run build            (in a checkout whose Core has `premium plan` and `--workbench`)
//   node tools/premium-dashboard/sample/generate-workbench.mjs [--core <checkout>]
//
// Times, invocation ids and the commit come from the moment it runs, so two runs differ in those fields only.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
/* global clearInterval, setInterval */

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf("--core");
const core = resolve(at >= 0 ? args[at + 1] : join(here, "../../.."));
const cli = join(core, "dist/src/cli/premium.js");
if (!existsSync(join(core, "dist/src/premium/planning.js")) || !existsSync(join(core, "dist/src/premium/progress.js")))
  throw new Error("This needs a built Core with `premium plan` and `--workbench` (PRs #468 and #469): " + core);
const guard = "--import=" + pathToFileURL(join(core, "scripts/test-network-guard.mjs")).href;
const env = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", SystemRoot: process.env.SystemRoot ?? "" };

// Materials: the example config with a second scripted tutor and twelve repeats, and the example tape with the same
// frames for that tutor. Written under runs/ in the Core checkout, which Git ignores.
const rel = "runs/workbench-sample";
const dir = join(core, rel);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const config = JSON.parse(readFileSync(join(core, "examples/premium/config.json"), "utf8"));
config.batchId = "synthetic-workbench";
config.purpose = "Observatory workbench sample (synthetic)";
config.repeats = 12;
config.budgetUsd = 2;
config.reserveUsd = 0.05;
config.tutors.push({ ...config.tutors[0], id: "tiles-b", requestedModel: "tiles-b", pinnedVersion: "tiles-b-v1", label: "Synthetic tutor B" });
const tape = JSON.parse(readFileSync(join(core, "examples/premium/tape.json"), "utf8"));
for (const lang of ["en", "zh-CN"]) {
  const a = tape["synthetic-tiles/" + lang + "/tiles"];
  const { tiles, ...rest } = a;
  tape["synthetic-tiles/" + lang + "/tiles-b"] = { "tiles-b": tiles, ...rest };
}
writeFileSync(join(dir, "config.json"), JSON.stringify(config, null, 2) + "\n");
writeFileSync(join(dir, "tape.json"), JSON.stringify(tape, null, 2) + "\n");
const base = ["--config", rel + "/config.json", "--cards", "examples/premium/cards", "--tape", rel + "/tape.json", "--out", rel + "/out"];

const scratch = mkdtempSync(join(tmpdir(), "observatory-workbench-sample-"));
const plans = [];
function plan(name, extra = []) {
  const output = join(scratch, name + ".json");
  const r = spawnSync(process.execPath, [cli, "plan", "--target", "run", ...base, ...extra, "--output", output], { cwd: core, env, encoding: "utf8" });
  if (!existsSync(output)) throw new Error("plan " + name + " wrote nothing: " + r.stderr);
  plans.push({ path: "plans/" + name + ".json", value: JSON.parse(readFileSync(output, "utf8")) });
}
const progressFile = join(dir, "out/progress/" + config.batchId + ".jsonl");
const lines = () => (existsSync(progressFile) ? readFileSync(progressFile, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : []);

plan("1-before-run");
// Start the run, and once ten positions are done put the stop marker down; Core finishes the job in hand and stops.
await new Promise((done, fail) => {
  const p = spawn(process.execPath, [guard, cli, "run", ...base, "--workbench"], { cwd: core, env, stdio: ["ignore", "pipe", "pipe"] });
  let err = "";
  p.stderr.on("data", d => { err += d; });
  const timer = setInterval(() => {
    const last = lines().at(-1);
    if (last && last.jobsDone >= 10) {
      clearInterval(timer);
      mkdirSync(join(dir, "out/stop"), { recursive: true });
      writeFileSync(join(dir, "out/stop", config.batchId), "");
    }
  }, 5);
  p.on("close", code => { clearInterval(timer); if (code === 0) done(); else fail(new Error("run exited " + code + ": " + err)); });
});
const stream = readFileSync(progressFile, "utf8");
const last = lines().at(-1);
if (!last || last.event !== "batch_stop" || last.reason !== "operator_stop") throw new Error("the run did not stop on the marker");
plan("2-after-stop");
plan("3-blocked", ["--card-id", "no-such-card"]);
rmSync(scratch, { recursive: true, force: true });
const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: core, encoding: "utf8" }).stdout.trim();
rmSync(dir, { recursive: true, force: true });

const body = {
  source: "synthetic", core: commit,
  note: "Synthetic sample: Core's own premium plan and an offline replay run with --workbench over synthetic cards and a scripted tape, stopped by the operator's marker. Not real results.",
  config: { path: rel + "/config.json", value: config },
  plans,
  progress: [{ path: rel + "/out/progress/" + config.batchId + ".jsonl", text: stream }],
};
writeFileSync(join(here, "workbench-sample.js"),
  "// Generated by generate-workbench.mjs. Synthetic data only; do not edit by hand.\nglobalThis.OBSERVATORY_WORKBENCH_SAMPLE = " + JSON.stringify(body) + ";\n");
console.log("wrote", plans.length, "plans and", stream.split("\n").filter(Boolean).length, "progress events, stopped at", last.jobsDone + "/" + last.jobsTotal);
