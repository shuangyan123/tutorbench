// Tests for the workbench readers (workbench.js) and the local helper (workbench-server.mjs). Every plan, stream and
// config here is synthetic: the sample was written by Core's own `premium plan` and an offline replay run.
/* global Buffer, URL, structuredClone, setTimeout */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { versionReader } from "./workbench-version.mjs";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

await import("./workbench.js");
await import("./sample/workbench-sample.js");
const W = globalThis.ObservatoryWorkbench;
const S = globalThis.OBSERVATORY_WORKBENCH_SAMPLE;
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const planOf = name => structuredClone(S.plans.find(p => p.path.includes(name)).value);
const stream = () => S.progress[0].text;
const fromDist = p => import(pathToFileURL(join(repo, "dist/src", p)).href);

// ---------- plans ----------
test("the sample is synthetic and Core's three plans read as written", () => {
  assert.equal(S.source, "synthetic");
  const [before, after, blocked] = ["1-before-run", "2-after-stop", "3-blocked"].map(n => W.readPlan(planOf(n), n));
  assert.equal(before.plan.status, "partial");
  assert.deepEqual(before.plan.counts, { jobs: 48, new: 48, complete: 0, restart: 0, unknown: 0 });
  assert.equal(after.plan.counts.complete, 10);
  assert.equal(blocked.plan.status, "blocked");
  assert.deepEqual(blocked.plan.blockers, [{ code: "card-id", stage: "materials" }]);
  assert.equal(W.readPlan({ schema: "something-else" }), null);
});

test("a plan Core would refuse is refused, and the reason names the field", () => {
  const cases = {
    "plan.extra (unexpected)": p => { p.extra = 1; },
    "plan.counts.new": p => { p.counts.new = 1; },
    "plan.status (blockers)": p => { p.status = "blocked"; },
    "plan.command.argv": p => { p.command.argv[1] = "other.js"; },
    "plan.costEnvelopeUsd.total": p => { p.costEnvelopeUsd.total = null; },
    "plan.budget.budgetUsd": p => { p.budget.budgetUsd = -1; },
    "plan.languages[0]": p => { p.languages = ["fr"]; },
    "plan.jobs[0].runId": p => { p.jobs[0].runId = "run-x"; },
    "plan.callUpperBound (pairs)": p => { p.callUpperBound.pop(); },
    "plan.command.executionRequiresAuthorization": p => { p.mode = "hybrid_calibration"; },
  };
  for (const [field, mutate] of Object.entries(cases)) {
    const p = planOf("2-after-stop");
    mutate(p);
    const r = W.readPlan(p, "x.json");
    assert.ok(r.error, field);
    assert.equal(r.error.code, "workbench_plan_invalid");
    assert.equal(r.error.detail, "x.json: " + field);
  }
});

test("positions, calls and the budget line are the plan's own, never summed across kinds", () => {
  const p = W.readPlan(planOf("2-after-stop")).plan;
  const m = W.planMatrix(p);
  assert.deepEqual(m.seats, ["tiles", "tiles-b"]);
  assert.deepEqual(m.cols.map(c => c.lang), ["en", "zh-CN"]);
  assert.equal(m.cell("tiles", m.cols[0]).length, 12);
  assert.equal(m.seats.flatMap(s => m.cols.flatMap(c => m.cell(s, c))).length, p.counts.jobs);
  const rows = W.callRows(p);
  assert.equal(rows.length, p.callUpperBound.length / 2);
  for (const r of rows) assert.ok(r.logical !== undefined && r.transport !== undefined && !("total" in r));
  const b = W.budgetLine(p);
  assert.equal(b.envelope, p.costEnvelopeUsd.total);
  assert.equal(b.spent, p.budget.spentUsd);
  assert.equal(b.simulated, true);
  // A shared budget shows the shared spend, which already includes the batch: the two are not added.
  const shared = W.budgetLine({ ...p, budget: { ...p.budget, sharedSpentUsd: 0.5 } });
  assert.deepEqual([shared.spent, shared.batchSpent, shared.shared], [0.5, p.budget.spentUsd, true]);  // A replan after the batch finished has no calls left, and is still a replay: the note must not fall away.
  assert.equal(W.budgetLine({ ...p, callUpperBound: [] }).simulated, true);
  assert.equal(W.budgetLine({ ...p, mode: "hybrid_calibration", callUpperBound: [] }).simulated, false);
});

test("commands: the plan's argv plus --workbench, PowerShell lines by Core's quoting rule, stop marker lines", () => {
  const p = W.readPlan(planOf("2-after-stop")).plan;
  const run = W.runCommand(p);
  assert.deepEqual(run.argv, [...p.command.argv, "--workbench"]);
  assert.equal(run.powershell, p.command.powershell + " '--workbench'");
  assert.equal(run.runnable, true);
  assert.equal(W.runCommand(W.readPlan(planOf("3-blocked")).plan).runnable, false);
  assert.equal(W.psLine(["node", "a b\\", "it's", "C:\\Program Files\\x"]), "& 'node' 'a b\\\\' 'it''s' 'C:\\Program Files\\x'");
  for (const bad of [["a\"b"], ["--%"], [""], ["x\ny"], ["\u201cq\u201d"]]) assert.equal(W.psLine(bad), null, JSON.stringify(bad));
  assert.deepEqual(W.stopCommands("runs/x/", "b-1"), {
    create: "New-Item -ItemType Directory -Force -Path 'runs/x/stop' | Out-Null; New-Item -ItemType File -Path 'runs/x/stop/b-1'",
    remove: "Remove-Item -LiteralPath 'runs/x/stop/b-1'", path: "runs/x/stop/b-1" });
  assert.deepEqual(W.planArgv("run", [["config", "c.json"], ["cards", "cards"], ["tape", "t.json"], ["evil", "x"], ["card-id", ""], ["out", "runs/o"]], "p.json"),
    ["node", "dist/src/cli/premium.js", "plan", "--target", "run", "--config", "c.json", "--cards", "cards", "--tape", "t.json", "--out", "runs/o", "--output", "p.json"]);
  assert.equal(W.planArgv("rejudge", [], "p.json"), null);
});

// ---------- progress ----------
test("the sample stream: one invocation, stopped by the operator at 10 of 48, with no problems", () => {
  const s = W.readProgress(stream(), "synthetic-workbench");
  assert.equal(s.phase, "stopped");
  assert.equal(s.stopReason, "operator_stop");
  assert.equal(s.invocations.length, 1);
  assert.deepEqual([s.latest.jobsDone, s.latest.jobsTotal], [10, 48]);
  assert.deepEqual(s.issues, []);
  assert.deepEqual(s.invocations[0].issues, []);
  assert.equal([...s.positions.values()].filter(x => x.status === "scored").length, 10);
});

test("framing: CRLF accepted, pieces joined, a torn last line held back and never read as an event", () => {
  const text = stream().replace(/\n/gu, "\r\n");
  const torn = text.slice(0, text.length - 30);
  const r = W.progressReader("synthetic-workbench");
  for (let i = 0; i < torn.length; i += 97) r.feed(torn.slice(i, i + 97));
  const s = r.state();
  assert.equal(s.events.length, stream().trim().split("\n").length - 1);
  assert.equal(s.partialLine, true);
  assert.deepEqual(s.issues, [{ code: "progress_partial_line" }]);
  assert.equal(s.phase, "open");
});

test("gaps and anomalies are reported, not repaired; a resumed invocation starts a new baseline", () => {
  const lines = stream().trim().split("\n");
  const bad = [...lines];
  bad.splice(2, 0, "{not json");
  bad[4] = bad[4].replace(/"seq":(\d+)/u, (_, n) => '"seq":' + (Number(n) + 5));
  const s = W.readProgress(bad.join("\n") + "\n", "synthetic-workbench");
  assert.deepEqual(s.issues, [{ code: "progress_gap", lines: [3], n: 1 }]);
  assert.ok(s.invocations[0].issues.includes("progress_seq_gap"));
  // Another batch's lines are counted, not mixed in.
  assert.equal(W.readProgress(stream(), "other-batch").events.length, 0);
  // A second invocation (a resume) after the stop: its own seq from 1, counts from the committed baseline.
  const resumed = lines.map(l => JSON.parse(l)).slice(0, 3).map((e, i) => ({ ...e, invocationId: "00000000-0000-4000-8000-000000000001", seq: i + 1,
    jobsDone: e.event === "batch_start" ? 10 : e.event === "job_end" ? 11 : 10 }));
  resumed[0] = { ...resumed[0], event: "batch_start" };
  const s2 = W.readProgress(stream() + resumed.map(e => JSON.stringify(e)).join("\n") + "\n", "synthetic-workbench");
  assert.equal(s2.invocations.length, 2);
  assert.equal(s2.phase, "open");
  assert.equal(s2.latest.jobsDone, 11);
});

test("active time: each execution from its first event to its end, stop gaps left out, an open one marked", () => {
  const s = W.readProgress(stream(), "synthetic-workbench");
  const one = W.activeTime(s);
  const inv = s.invocations[0];
  assert.equal(one.runs.length, 1);
  assert.equal(one.runs[0].ms, Date.parse(inv.terminal.at) - Date.parse(inv.first.at));
  assert.equal(one.totalMs, one.runs[0].ms);
  assert.deepEqual([one.open, one.unknown], [0, 0]);
  // A resume an hour after the stop: the hour is not counted; the resumed execution has no end event yet, so it is open
  // and counts up to its last event only.
  const lines = stream().trim().split("\n").map(l => JSON.parse(l));
  const later = iso => new Date(Date.parse(iso) + 3600e3).toISOString();
  const resumed = lines.slice(0, 3).map((e, i) => ({ ...e, at: later(lines[i].at), invocationId: "00000000-0000-4000-8000-000000000001", seq: i + 1,
    jobsDone: e.event === "batch_start" ? 10 : e.event === "job_end" ? 11 : 10 }));
  resumed[0] = { ...resumed[0], event: "batch_start" };
  const s2 = W.readProgress(stream() + resumed.map(e => JSON.stringify(e)).join("\n") + "\n", "synthetic-workbench");
  const two = W.activeTime(s2);
  assert.equal(two.runs.length, 2);
  assert.equal(two.runs[1].open, true);
  assert.equal(two.runs[1].ms, Date.parse(resumed[2].at) - Date.parse(resumed[0].at));
  assert.equal(two.totalMs, two.runs[0].ms + two.runs[1].ms);
  assert.ok(two.totalMs < 3600e3);
  assert.equal(two.open, 1);
  // Times that cannot be read are unknown, never zero.
  const odd = W.activeTime({ invocations: [{ id: "x", first: { at: "not a time" }, last: { at: "2026-12-13T04:06:21.978Z" }, terminal: null }] });
  assert.deepEqual([odd.runs[0].ms, odd.totalMs, odd.unknown], [null, null, 1]);
  assert.deepEqual(W.activeTime(null), { runs: [], totalMs: null, open: 0, unknown: 0 });
});

test("the helper reads this checkout's commit from .git without running git: a branch, a worktree, packed refs, a detached head", async () => {
  const { gitHead } = await import("./workbench-server.mjs");
  const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40), D = "d".repeat(40);
  const dir = mkdtempSync(join(tmpdir(), "observatory-git-"));
  try {
    const main = join(dir, "main"), git = join(main, ".git");
    mkdirSync(join(git, "refs", "heads", "feature"), { recursive: true });
    writeFileSync(join(git, "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(join(git, "refs", "heads", "main"), A + "\n");
    assert.equal(gitHead(main), A);
    // A branch only in packed-refs.
    writeFileSync(join(git, "HEAD"), "ref: refs/heads/feature/x\n");
    writeFileSync(join(git, "packed-refs"), "# pack-refs with: peeled fully-peeled sorted\n" + B + " refs/heads/feature/x\n");
    assert.equal(gitHead(main), B);
    // A linked worktree: .git is a file naming its gitdir, which names the main repository in commondir.
    const wt = join(dir, "wt"), wtGit = join(git, "worktrees", "wt");
    mkdirSync(wt); mkdirSync(wtGit, { recursive: true });
    writeFileSync(join(wt, ".git"), "gitdir: " + wtGit + "\n");
    writeFileSync(join(wtGit, "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(join(wtGit, "commondir"), "../..\n");
    assert.equal(gitHead(wt), A);
    writeFileSync(join(wtGit, "HEAD"), C + "\n");
    assert.equal(gitHead(wt), C, "detached");
    writeFileSync(join(git, "refs", "heads", "main"), D + "\n");
    writeFileSync(join(wtGit, "HEAD"), "ref: refs/heads/main\n");
    assert.equal(gitHead(wt), D);
    // Not a checkout, or a HEAD it cannot read: null, never a guess.
    assert.equal(gitHead(join(dir, "nowhere")), null);
    writeFileSync(join(git, "HEAD"), "ref: refs/heads/gone\n");
    assert.equal(gitHead(main), null);
    writeFileSync(join(git, "HEAD"), "garbage\n");
    assert.equal(gitHead(main), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("an event Core's guard would refuse is a gap", () => {
  const first = JSON.parse(stream().split("\n")[0]);
  const bad = [{ ...first, seq: 2 }, { ...first, jobsDone: 99 }, { ...first, extra: 1 }, { ...first, at: "yesterday" }, { ...first, event: "batch_end", status: "complete" }];
  for (const e of bad) assert.equal(W.readEvent(e), null, JSON.stringify(e).slice(0, 80));
  assert.ok(W.readEvent(first));
});

// ---------- config ----------
test("editing a config changes the named variables and nothing else", () => {
  const base = S.config.value;
  assert.ok(W.readConfig(base));
  assert.equal(W.readConfig({ batchId: "x" }), null);
  const { config, changed } = W.editConfig(base, { batchId: "next", repeats: 2, languages: ["en"], tutors: ["tiles-b"], budgetUsd: base.budgetUsd });
  assert.deepEqual(changed.sort(), ["batchId", "languages", "repeats", "tutors"]);
  assert.equal(config.tutors.length, 1);
  assert.equal(config.tutors[0].id, "tiles-b");
  const strip = c => Object.fromEntries(Object.entries(c).filter(([k]) => !["batchId", "repeats", "languages", "tutors"].includes(k)));
  assert.deepEqual(strip(config), strip(base));
  assert.equal(S.config.value.batchId, "synthetic-workbench", "the base config is not touched");
});

// ---------- agreement with Core ----------
// The page reads Core's files with readers of its own (a file:// page cannot import Core). These tests hold them to
// Core's own guards and quoting, built into dist/ by `npm run build`, on Core's examples and on the sample.
test("plans: the page accepts and rejects exactly what Core's isPremiumPlan does", async () => {
  const { isPremiumPlan } = await fromDist("premium/plan-contract.js");
  const example = JSON.parse(readFileSync(join(repo, "examples/premium/premium-plan.v1.example.json"), "utf8"));
  for (const p of [example, ...S.plans.map(x => x.value)]) {
    assert.equal(isPremiumPlan(p), true);
    assert.ok(W.readPlan(structuredClone(p)).plan, "the page reads what Core accepts");
  }
  const mutations = {
    unexpectedField: p => { p.extra = 1; },
    countsDisagree: p => { p.counts.new += 1; },
    statusWithoutBlockers: p => { p.status = "blocked"; },
    foreignCli: p => { p.command.argv[1] = "x.js"; },
    blockedWithCommand: p => { p.status = "blocked"; p.blockers = [{ code: "x", stage: "config" }]; },
    negativeBudget: p => { p.budget.budgetUsd = -1; },
    unknownLanguage: p => { p.languages = ["fr"]; },
    restartWithoutLink: p => { p.jobs[0].state = "restart"; p.counts.new -= 1; p.counts.restart += 1; },
    foreignRunId: p => { p.jobs[0].runId = "run-x"; },
    unpairedCallRows: p => { p.callUpperBound.pop(); },
    unknownEnvelopeStatus: p => { p.costEnvelopeUsd.status = "guessed"; },
  };
  for (const base of [example, planOf("2-after-stop")]) {
    for (const [name, mutate] of Object.entries(mutations)) {
      const p = structuredClone(base);
      mutate(p);
      const page = W.readPlan(structuredClone(p));
      assert.equal(!!page.plan, isPremiumPlan(p), name + ": page and Core disagree");
      assert.equal(isPremiumPlan(p), false, name + " should be rejected");
      assert.equal(page.error.code, "workbench_plan_invalid");
    }
  }
});

test("progress: every event agrees with Core's isPremiumProgressEvent, and Core's two-invocation example reads clean", async () => {
  const { isPremiumProgressEvent } = await fromDist("premium/progress.js");
  const text = readFileSync(join(repo, "examples/premium/premium-progress.v1.example.jsonl"), "utf8");
  const events = [...text.split("\n"), ...stream().split("\n")].filter(Boolean).map(l => JSON.parse(l));
  for (const e of events) {
    assert.equal(!!W.readEvent(e), isPremiumProgressEvent(e));
    for (const mutate of [x => { x.extra = 1; }, x => { x.seq = -1; }, x => { x.event = "job_pause"; }, x => { x.schemaVersion = 2; }, x => { delete x.invocationId; }]) {
      const m = structuredClone(e);
      mutate(m);
      assert.equal(!!W.readEvent(m), isPremiumProgressEvent(m), JSON.stringify(m));
    }
  }
  const batch = events[0].batchId;
  const s = W.readProgress(text, batch);
  assert.equal(s.invocations.length, 2);
  assert.deepEqual(s.issues, []);
  assert.ok(s.invocations.every(i => i.issues.length === 0));
});

test("commands are quoted exactly as Core's powershell() quotes them", async () => {
  const { powershell } = await fromDist("premium/planning.js");
  for (const argv of [["node", "a b\\", "it's"], ["x", "é ü", "C:\\Program Files\\"], ['a"b'], ["--%"], [""], ["node", "dist/src/cli/premium.js", "run", "--out", "runs/o p"]]) {
    assert.equal(W.psLine(argv), powershell(argv), JSON.stringify(argv));
  }
  const example = JSON.parse(readFileSync(join(repo, "examples/premium/premium-plan.v1.example.json"), "utf8"));
  for (const p of [example, planOf("2-after-stop")]) {
    const plan = W.readPlan(p).plan;
    assert.equal(plan.command.powershell, powershell(plan.command.argv), "the plan's own line is Core's quoting");
    assert.equal(W.runCommand(plan).powershell, powershell([...plan.command.argv, "--workbench"]));
  }
});

// ---------- the helper ----------
// A stand-in checkout: a fake Core CLI that writes the sample plan and stream, the real network guard, and materials.
function fakeCheckout() {
  const root = mkdtempSync(join(tmpdir(), "observatory-wb-test-"));
  for (const d of ["dist/src/cli", "dist/src/premium", "scripts", "m/cards", "runs"]) mkdirSync(join(root, d), { recursive: true });
  copyFileSync(join(repo, "scripts/test-network-guard.mjs"), join(root, "scripts/test-network-guard.mjs"));
  writeFileSync(join(root, "m/config.json"), JSON.stringify(S.config.value));
  writeFileSync(join(root, "m/tape.json"), "{}");
  const plan = planOf("2-after-stop");
  plan.command.argv = [...W.CLI, "run", "--config", "m/config.json", "--cards", "m/cards", "--tape", "m/tape.json", "--out", "runs/o"];
  plan.command.powershell = W.psLine(plan.command.argv);
  writeFileSync(join(root, "plan.fixture.json"), JSON.stringify(plan));
  const hybrid = planOf("2-after-stop");
  Object.assign(hybrid, { target: "calibrate", mode: "hybrid_calibration" });
  hybrid.command = { ...hybrid.command, argv: ["node", "dist/src/cli/premium.js", "calibrate", "--live-student"], powershell: null, executionRequiresAuthorization: true };
  writeFileSync(join(root, "hybrid.fixture.json"), JSON.stringify(hybrid));
  writeFileSync(join(root, "stream.fixture.jsonl"), stream() + '{"torn":');
  writeFileSync(join(root, "dist/src/premium/materials.js"),
    "export * from " + JSON.stringify(pathToFileURL(join(repo, "dist/src/premium/materials.js")).href));
  writeFileSync(join(root, "dist/src/premium/plan-contract.js"), "export const isPremiumPlan = p => !!p && p.schema === 'tutorbench.premium-plan';\n");
  writeFileSync(join(root, "dist/src/cli/premium.js"), `
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [cmd, ...a] = process.argv.slice(2);
const opt = k => { const i = a.indexOf("--" + k); return i >= 0 ? a[i + 1] : undefined; };
writeFileSync(join(process.cwd(), "env." + cmd + ".json"), JSON.stringify(Object.keys(process.env)));
if (cmd === "plan") {
  writeFileSync(opt("output"), readFileSync(opt("config").includes("hybrid") ? "hybrid.fixture.json" : "plan.fixture.json"));
  console.log(JSON.stringify({ status: "partial", confirmation: "sha256:" + "a".repeat(64) }));
} else if (cmd === "run") {
  const out = opt("out");
  mkdirSync(join(out, "progress"), { recursive: true });
  writeFileSync(join(out, "progress", "synthetic-workbench.jsonl"), readFileSync("stream.fixture.jsonl"));
  console.log(JSON.stringify({ batchId: "synthetic-workbench", status: "running", stopReason: "operator_stop" }));
}
`);
  writeFileSync(join(root, "m/hybrid-config.json"), JSON.stringify(S.config.value));
  return root;
}
function raw(port, path, { method = "GET", headers = {}, body } = {}) {
  return new Promise((done, fail) => {
    const r = request({ host: "127.0.0.1", port, path, method, headers }, res => {
      let text = ""; res.setEncoding("utf8"); res.on("data", d => { text += d; }); res.on("end", () => done({ status: res.statusCode, text }));
    });
    r.on("error", fail);
    if (body) r.write(body);
    r.end();
  });
}

test("a child's environment keeps the path, temp and locale, drops every credential, and names each variable once", async () => {
  const { childEnv } = await import("./workbench-server.mjs");
  const env = childEnv({ PATH: "/bin", Path: "C:\\Windows", TEMP: "/t", LANG: "C", OPENAI_API_KEY: "k", GITHUB_TOKEN: "t", NODE_OPTIONS: "--x" });
  assert.deepEqual(env, { PATH: "/bin", TEMP: "/t", LANG: "C" });
});
test("the helper: local host only, token and JSON required, paths kept in the checkout, static files from its own folder", async () => {
  const { createWorkbench } = await import("./workbench-server.mjs");
  const root = fakeCheckout();
  const wb = createWorkbench({ root });
  const url = await wb.listen();
  const port = Number(new URL(url).port);
  const H = { "x-observatory-token": wb.token, "content-type": "application/json", host: "127.0.0.1:" + port };
  try {
    assert.equal((await raw(port, "/api/hello", { headers: { ...H, host: "evil.test:" + port } })).status, 421, "DNS rebinding is refused");
    assert.equal((await raw(port, "/api/hello", { headers: { host: H.host } })).status, 403, "no token");
    assert.equal((await raw(port, "/api/version", { headers: { host: H.host } })).status, 403);
    assert.equal((await raw(port, "/api/version", { headers: { ...H, origin: "https://example.org" } })).status, 403);
    assert.equal((await raw(port, "/api/hello", { headers: { ...H, origin: "http://evil.test" } })).status, 403, "foreign origin");
    assert.equal((await raw(port, "/api/stop", { method: "POST", headers: { ...H, "content-type": "text/plain" }, body: "{}" })).status, 415, "a form post cannot drive it");
    const hello = JSON.parse((await raw(port, "/api/hello", { headers: H })).text);
    assert.deepEqual([hello.cli, hello.plan], [true, true]);
    // The stand-in checkout is not a git checkout and has no package.json: both unknown, never guessed.
    assert.deepEqual([hello.commit, hello.version], [null, null]);
    const page = await raw(port, "/", { headers: { host: H.host } });
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('<meta name="observatory-workbench" content="' + wb.token + '">'));
    for (const p of ["/workbench-server.mjs", "/workbench.test.mjs", "/../../package.json", "/%2e%2e/%2e%2e/package.json", "//etc/hosts.js",
      "/C:/Windows/win.js", "/D:%5Cx.js", "/..%5C..%5Cpackage.json"])
      assert.equal((await raw(port, p, { headers: { host: H.host } })).status, 404, p);
    for (const config of ["../outside.json", "/etc/passwd", "C:\\x.json"]) {
      const r = await raw(port, "/api/plan", { method: "POST", headers: H, body: JSON.stringify({ target: "run", options: [["config", config], ["cards", "m/cards"], ["tape", "m/tape.json"], ["out", "runs/o"]] }) });
      assert.equal(r.status, 400, config);
    }
    const stopBad = await raw(port, "/api/stop", { method: "POST", headers: H, body: JSON.stringify({ out: "runs/o", batch: "../x" }) });
    assert.equal(stopBad.status, 400);
  } finally { await wb.close(); rmSync(root, { recursive: true, force: true }); }
});

test("the helper plans through Core, starts offline replays only, never passes a key on, and reads whole lines", async () => {
  const { createWorkbench } = await import("./workbench-server.mjs");
  const root = fakeCheckout();
  process.env.WORKBENCH_TEST_API_KEY = "sk-not-a-real-key";
  const wb = createWorkbench({ root });
  const url = await wb.listen();
  const port = Number(new URL(url).port);
  const H = { "x-observatory-token": wb.token, "content-type": "application/json", host: "127.0.0.1:" + port };
  const call = async (method, path, body) => { const r = await raw(port, path, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, v: JSON.parse(r.text) }; };
  const opts = cfg => ({ target: "run", options: [["config", cfg], ["cards", "m/cards"], ["tape", "m/tape.json"], ["out", "runs/o"]] });
  try {
    const plan = await call("POST", "/api/plan", opts("m/config.json"));
    assert.equal(plan.status, 200);
    assert.equal(plan.v.coreVerified, true);
    assert.ok(plan.v.planId);
    assert.deepEqual(plan.v.planArgv.slice(0, 5), ["node", "dist/src/cli/premium.js", "plan", "--target", "run"]);
    const planEnv = JSON.parse(readFileSync(join(root, "env.plan.json"), "utf8"));
    assert.ok(!planEnv.some(k => /API_KEY|TOKEN|SECRET/iu.test(k)), planEnv.join(","));
    // A plan that needs authorization is shown, never started.
    const hybrid = await call("POST", "/api/plan", opts("m/hybrid-config.json"));
    assert.ok(hybrid.v.planId);
    assert.equal((await call("POST", "/api/run", { planId: hybrid.v.planId })).status, 409);
    assert.equal((await call("POST", "/api/run", { planId: "p999" })).status, 404);
    // An offline replay: started under the network guard, its output read back up to the last whole line.
    assert.equal((await call("POST", "/api/run", { planId: plan.v.planId })).status, 404);
    const latest = await call("POST", "/api/plan", opts("m/config.json"));
    assert.equal(latest.v.canRun, true);
    assert.equal("confirmation" in latest.v.result, false);
    const launch = () => call("POST", "/api/run", { planId: latest.v.planId });
    const attempts = await Promise.all([launch(), launch()]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 404]);
    const started = attempts.find(r => r.status === 200);
    assert.equal(started.status, 200);
    assert.ok(started.v.argv.includes("--workbench"));
    let state = started.v;
    for (let i = 0; i < 50 && state.state !== "exited"; i++) { await new Promise(r => setTimeout(r, 100)); state = (await call("GET", "/api/run")).v; }
    assert.equal(state.state, "exited");
    assert.equal(state.exitCode, 0);
    assert.equal(state.result.stopReason, "operator_stop");
    const runEnv = JSON.parse(readFileSync(join(root, "env.run.json"), "utf8"));
    assert.ok(!runEnv.some(k => /API_KEY/iu.test(k)));
    assert.ok(runEnv.includes("TUTORBENCH_TEST_NETWORK_GUARD"), "the run is under the network guard");
    const pr = await call("GET", "/api/progress?out=runs/o&batch=synthetic-workbench&from=0");
    assert.equal(pr.v.text, stream());
    assert.equal(pr.v.next, Buffer.byteLength(stream()));
    assert.ok(pr.v.size > pr.v.next, "the torn tail is not returned");
    // The stop marker: created inside the output folder, then removed.
    assert.equal((await call("POST", "/api/stop", { out: "runs/o", batch: "synthetic-workbench" })).v.exists, true);
    assert.ok(existsSync(join(root, "runs/o/stop/synthetic-workbench")));
    assert.equal((await call("POST", "/api/unstop", { out: "runs/o", batch: "synthetic-workbench" })).v.exists, false);
    assert.ok(!existsSync(join(root, "runs/o/stop/synthetic-workbench")));
    // An edited config is written once, by batch id and content hash, under runs/workbench/configs.
    const cfg = { ...S.config.value, batchId: "edited-batch", repeats: 2 };
    const w1 = await call("POST", "/api/write-config", { config: cfg });
    assert.match(w1.v.path, /^runs\/workbench\/configs\/edited-batch-[a-f0-9]{10}\.json$/u);
    assert.equal((await call("POST", "/api/write-config", { config: cfg })).v.path, w1.v.path);
    assert.equal((await call("POST", "/api/write-config", { config: { nope: 1 } })).status, 400);
  } finally { delete process.env.WORKBENCH_TEST_API_KEY; await wb.close(); rmSync(root, { recursive: true, force: true }); }
});

test("missing, rejecting or removed Core validators cannot start a replay", async t => {
  const { createWorkbench } = await import("./workbench-server.mjs");
  for (const mode of ["missing", "rejecting", "removed", "replaced"]) {
    const root = fakeCheckout();
    const validator = join(root, "dist/src/premium/plan-contract.js");
    const wb = createWorkbench({ root });
    t.after(async () => { await wb.close(); rmSync(root, { recursive: true, force: true }); });
    const port = Number(new URL(await wb.listen()).port);
    const headers = { "x-observatory-token": wb.token, "content-type": "application/json", host: "127.0.0.1:" + port };
    const post = (path, body) => raw(port, path, { method: "POST", headers, body: JSON.stringify(body) });
    if (mode === "missing") rmSync(validator);
    if (mode === "rejecting") writeFileSync(validator, "export const isPremiumPlan = () => false;");
    const plan = JSON.parse((await post("/api/plan", { target: "run", options: [["config", "m/config.json"],
      ["cards", "m/cards"], ["tape", "m/tape.json"], ["out", "runs/o"]] })).text);
    const accepted = mode === "removed" || mode === "replaced";
    assert.equal(plan.canRun, accepted);
    if (mode === "removed") rmSync(validator);
    else if (mode === "replaced") writeFileSync(validator, "export const isPremiumPlan = () => false;");
    else assert.equal(plan.planId, null);
    assert.equal((await post("/api/run", { planId: plan.planId })).status, accepted ? 409 : 404);
    assert.equal(existsSync(join(root, "env.run.json")), false);
  }
});

function versionFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "observatory version "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.org",
    "-c", "commit.gpgSign=false", ...args], { cwd: root, encoding: "utf8", windowsHide: true }).trim();
  git("init", "-q", "-b", "main");
  git("commit", "-qm", "base", "--allow-empty");
  return { root, git, base: git("rev-parse", "HEAD") };
}

const remoteHistory = (...rows) => async () => ({ ok: true, json: async () => rows });

test("version caches only public main, refreshing branch, detached HEAD and local changes", async t => {
  const { root, base, git } = versionFixture(t);
  let calls = 0, time = 0;
  const read = versionReader(root, process.env, async url => {
    calls++;
    assert.equal(url, "https://api.github.com/repos/shuangyan123/tutorbench/commits?sha=main&per_page=30");
    return remoteHistory({ sha: base, parents: [] })();
  }, 4000, () => time);
  const [a, b] = await Promise.all([read(), read()]);
  assert.deepEqual(a, b);
  assert.deepEqual(a, { currentCommit: base, latestCommit: base, branch: "main", dirty: false,
    checkedAt: new Date(0).toISOString(), status: "latest" });
  git("switch", "-qc", "topic");
  assert.equal((await read()).status, "development");
  git("switch", "-q", "--detach");
  assert.equal((await read()).branch, null);
  git("switch", "-q", "main");
  writeFileSync(join(root, "change"), "local");
  assert.equal((await read()).dirty, true);
  git("add", "change");
  assert.equal((await read()).status, "development");
  assert.equal(calls, 1);
  time = 60001;
  assert.notEqual((await read()).checkedAt, a.checkedAt);
  assert.equal(calls, 2);
});

test("version proves ancestry by parents or local Git, never by inequality or list position", async t => {
  const { root, base, git } = versionFixture(t);
  const read = (...rows) => versionReader(root, process.env, remoteHistory(...rows))();
  const missing = "a".repeat(40);
  assert.equal((await read({ sha: missing, parents: [] }, { sha: base, parents: [] })).status, "unknown");
  assert.equal((await read({ sha: missing, parents: [{ sha: base }] })).status, "behind");
  git("switch", "-qc", "other");
  git("commit", "-qm", "other", "--allow-empty");
  const tip = { sha: git("rev-parse", "HEAD"), parents: [] };
  git("switch", "-q", "main");
  assert.equal((await read(tip)).status, "behind");
  git("commit", "-qm", "local", "--allow-empty");
  assert.equal((await read(tip)).status, "different");
  assert.equal((await read({ sha: base, parents: [] })).status, "development");
  writeFileSync(join(root, ".git", "shallow"), git("rev-parse", "HEAD") + "\n");
  assert.equal((await read(tip)).status, "unknown");
});

test("version fails closed on offline, HTTP errors, invalid history and network timeout", async t => {
  const { root, base } = versionFixture(t);
  let aborted = false;
  for (const requestVersion of [async () => { throw new Error("offline"); }, async () => ({ ok: false }),
    remoteHistory({ sha: "invalid", parents: [] }), (_, { signal }) => new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 1000);
      signal.addEventListener("abort", () => { aborted = true; globalThis.clearTimeout(timer); reject(signal.reason); });
    })]) {
    const result = await versionReader(root, process.env, requestVersion, 20)();
    assert.equal(result.status, "unknown");
    assert.equal(result.currentCommit, base);
    assert.equal(result.latestCommit, null);
  }
  assert.equal(aborted, true);
});
