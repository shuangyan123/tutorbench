// Observatory workbench helper. A small local server that serves the Observatory page and lets it do, on this
// machine, check the checkout against public main, run `premium plan`, start an offline replay run with
// --workbench, read the progress file while it grows, and create or remove the operator's stop marker.
//
//   npm run build
//   node tools/premium-dashboard/workbench-server.mjs [--root <checkout>] [--port <n>]
//
// Then open the address it prints. The page also works without it, opened as a file (read-only, commands to copy).
//
// Boundaries, all enforced here:
//   * Listens on 127.0.0.1 only. Every request must name this host and port (no DNS rebinding); every API call must
//     carry the token this process puts in the page it serves, and a POST must be JSON, so another site in the same
//     browser cannot drive it.
//   * Runs Core's CLI and read-only Git queries without a shell. Only GET /api/version checks public GitHub.
//   * Never reads credentials. Children get a short allow-list of environment variables (no *_API_KEY, no tokens), and
//     runs are started under scripts/test-network-guard.mjs, so they cannot reach any host but this one.
//   * Starts only offline replay runs from a plan this process made and Core's isPremiumPlan accepted, with no blocker
//     and no authorization requirement. Anything live or paid goes through the existing PowerShell launcher.
//   * Reads and writes only inside the checkout: the progress file, the stop marker, and edited configs under
//     runs/workbench/configs/. Premium plans go to a private temporary folder.
//   * TutorEval uses in-process RecordedTutor only, reading artifacts/*.json and writing runs/tutor-eval/.
// Core decides everything else: what a plan contains, whether it is blocked, how a run behaves and when it stops.
import { tutorEvalApi } from "./tutor-eval-server.mjs";
import { spawn } from "node:child_process";
import { versionReader } from "./workbench-version.mjs";
import { randomBytes, createHash } from "node:crypto";
import { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
/* global Buffer, URL, clearTimeout, setTimeout */

const here = dirname(fileURLToPath(import.meta.url));
await import(pathToFileURL(join(here, "workbench.js")).href);
const W = globalThis.ObservatoryWorkbench;

const ENV_ALLOW = ["PATH", "Path", "PATHEXT", "SystemRoot", "SYSTEMROOT", "windir", "WINDIR", "ComSpec", "COMSPEC", "HOME", "USERPROFILE",
  "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "TZ"];
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const BINARY = new Set([".webp", ".woff2"]);
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const MAX_BODY = 1024 * 1024, MAX_CHUNK = 2 * 1024 * 1024, MAX_OUTPUT = 256 * 1024, PLAN_TIMEOUT_MS = 120000;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "coverage", ".venv", "__pycache__"]);

// The environment a child process gets: enough to find node and git, nothing that holds a credential. Windows reads
// names without case (PATH and Path are one variable), so each is passed once.
export function childEnv(env = process.env) {
  const out = {}, seen = new Set();
  for (const k of ENV_ALLOW) {
    if (typeof env[k] !== "string" || seen.has(k.toUpperCase())) continue;
    seen.add(k.toUpperCase());
    out[k] = env[k];
  }
  return out;
}
// A path from the page, relative to the checkout, resolved and kept inside it (symbolic links included).
export function inside(root, p) {
  if (typeof p !== "string" || !p.trim() || p.includes("\0") || isAbsolute(p) || /^[a-zA-Z]:/u.test(p)) return null;
  const abs = resolve(root, p);
  const rel = relative(root, abs);
  if (rel.startsWith(".." + sep) || rel === ".." || isAbsolute(rel)) return null;
  let probe = abs;
  while (!existsSync(probe) && probe !== root) probe = dirname(probe);
  const real = realpathSync(probe), realRel = relative(realpathSync(root), real);
  if (realRel.startsWith(".." + sep) || realRel === ".." || isAbsolute(realRel)) return null;
  return abs;
}
const slash = p => p.split(sep).join("/");
// The commit the checkout is at, read from its own git files (HEAD, then the branch's ref or packed-refs), so the page
// can say which version it is; null when it is not a git checkout. Nothing is run and nothing is written.
export function gitHead(root) {
  try {
    let dir = join(root, ".git");
    if (statSync(dir).isFile()) {
      const m = /^gitdir:\s*(.+)$/mu.exec(readFileSync(dir, "utf8"));
      if (!m) return null;
      dir = resolve(root, m[1].trim());
    }
    const head = readFileSync(join(dir, "HEAD"), "utf8").trim();
    if (/^[0-9a-f]{40}$/u.test(head)) return head;
    const ref = /^ref:\s*(\S+)$/u.exec(head);
    if (!ref) return null;
    // A linked worktree keeps its own HEAD; branches live in the main repository (commondir).
    let common = dir;
    try { common = resolve(dir, readFileSync(join(dir, "commondir"), "utf8").trim()); } catch { /* not a linked worktree */ }
    for (const base of [dir, common]) {
      try { const v = readFileSync(join(base, ...ref[1].split("/")), "utf8").trim(); if (/^[0-9a-f]{40}$/u.test(v)) return v; } catch { /* try packed refs */ }
    }
    const packed = readFileSync(join(common, "packed-refs"), "utf8");
    const line = packed.split("\n").find(l => l.endsWith(" " + ref[1]));
    return line && /^[0-9a-f]{40}/u.test(line) ? line.slice(0, 40) : null;
  } catch { return null; }
}
const packageVersion = root => { try { return JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version || null; } catch { return null; } };

export function createWorkbench({ root, port = 0, log = () => {}, versionFetch }) {
  root = realpathSync(resolve(root));
  const version = versionReader(root, childEnv(), versionFetch);
  const token = randomBytes(24).toString("hex");
  const cli = join(root, "dist", "src", "cli", "premium.js");
  const guard = join(root, "scripts", "test-network-guard.mjs");
  const scratch = mkdtempSync(join(tmpdir(), "tutorbench-observatory-"));
  let current = null;
  const planning = new Set();
  let planCount = 0, child = null, server = null, origin = null, closing = null;

  const contract = async name => {
    const p = join(root, "dist", "src", "premium", name);
    if (!existsSync(p)) return null;
    try {
      // 构建产物被替换时不能复用 Node 已缓存的旧验证器。
      const url = pathToFileURL(p);
      url.searchParams.set("sha", createHash("sha256").update(readFileSync(p)).digest("hex"));
      return await import(url.href);
    } catch { return null; }
  };
  const capped = s => (s.length > MAX_OUTPUT ? s.slice(-MAX_OUTPUT) : s);
  // Node prints an experimental notice for node:sqlite on every run; it is noise in a status line.
  const quiet = s => s.split("\n").filter(l => !/ExperimentalWarning: SQLite|--trace-warnings/u.test(l)).join("\n").trim();
  const lastJson = s => { const t = s.trim(); const i = t.lastIndexOf("\n{"); try { return JSON.parse(i >= 0 ? t.slice(i + 1) : t); } catch { try { return JSON.parse(t.slice(t.indexOf("{"))); } catch { return null; } } };

  function runCli(args, { timeout } = {}) {
    return new Promise(done => {
      const p = spawn(process.execPath, [cli, ...args], { cwd: root, env: { ...childEnv(), TUTORBENCH_WORKBENCH_PLAN: "1" }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      planning.add(p);
      p.on("close", () => planning.delete(p));
      let out = "", err = "";
      const timer = timeout ? setTimeout(() => p.kill(), timeout) : null;
      p.stdout.setEncoding("utf8").on("data", d => { out = capped(out + d); });
      p.stderr.setEncoding("utf8").on("data", d => { err = capped(err + d); });
      p.on("error", e => { if (timer) clearTimeout(timer); done({ code: null, out, err: err + String(e.message) }); });
      p.on("close", code => { if (timer) clearTimeout(timer); done({ code, out, err }); });
    });
  }

  function readConfig(core, path) {
    const p = inside(root, path);
    if (!p || !/\.json$/iu.test(p) || !lstatSync(p).isFile() || statSync(p).size > MAX_BODY) throw new Error("config_path");
    const text = readFileSync(p, "utf8");
    const value = JSON.parse(text);
    try { core.validateConfig(value); } catch { throw new Error("config_invalid"); }
    return { path: slash(relative(root, p)), value, config: W.readConfig(value),
      configSha256: core.configHash(text) };
  }

  // ---------- API ----------
  async function spec(body, compile) {
    if (compile) {
      current = null;
      planCount++;
    }
    if (Object.keys(body).length !== 1 || typeof body.source !== "string") return [400, { error: "spec_request" }];
    const core = await contract("evaluation-spec.js");
    if (typeof core?.evaluationSpec !== "function") return [409, { error: "spec_missing" }];
    try { return core.evaluationSpec(root, body.source, compile); }
    catch { return [409, { error: "spec_storage" }]; }
  }

  const tutorEval = tutorEvalApi(root, () => child && child.exitCode === undefined);
  const api = {
    ...tutorEval.routes,
    async "POST /api/research-record"(body, query) {
      const out = inside(root, body.out);
      if (query.size || !out || Object.keys(body).length !== 2 || typeof body.source !== "string")
        return [400, { error: "research_request" }];
      const core = await contract("research-record.js");
      if (!core?.researchRecord) return [409, { error: "research_missing" }];
      try { return core.researchRecord(root, out, body.source) ?? [400, { error: "research_request" }]; }
      catch { return [409, { error: "research_unavailable" }]; }
    },
    async "GET /api/research-context"(_, query) {
      if (query.size) return [400, { error: "context_request" }];
      const core = await contract("research-context.js");
      if (typeof core?.researchContext !== "function") return [409, { error: "context_missing" }];
      try { return core.researchContext(root); }
      catch { return [409, { error: "context_blocked" }]; }
    },
    "POST /api/check-spec": body => spec(body, false),
    "POST /api/compile-spec": body => spec(body, true),
    async "GET /api/version"() {
      const snapshot = await version();
      return { ...snapshot, runCommit: child && child.exitCode === undefined ? child.runCommit : null };
    },
    async "POST /api/evidence-authorization"(body, query) {
      if (query.size) return [400, { error: "evidence_request" }];
      const core = await contract("evidence-authorization.js");
      if (typeof core?.evidenceAuthorization !== "function") return [409, { error: "evidence_missing" }];
      return core.evidenceAuthorization(root, body) ?? [400, { error: "evidence_request" }];
    },
    async "GET /api/hello"() {
      return { root, cli: existsSync(cli), plan: !!(await contract("plan-contract.js")), progress: !!(await contract("progress.js")),
        node: process.version, platform: process.platform, commit: gitHead(root), version: packageVersion(root), run: runState() };
    },
    // Files the setup form can offer: configs, card folders and tapes in the checkout, found by name, depth four at most.
    async "GET /api/suggest"() {
      const found = { configs: [], cards: [], tapes: [], judgePrompts: [] };
      let seen = 0;
      const walk = (dir, depth) => {
        if (depth > 4 || seen > 4000) return;
        let entries;
        try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of entries) {
          seen++;
          const p = join(dir, e.name), rel = slash(relative(root, p));
          if (e.isDirectory()) {
            if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
            if (e.name === "cards") found.cards.push(rel);
            walk(p, depth + 1);
          } else if (e.isFile() && /\.json$/iu.test(e.name)) {
            if (/tape/iu.test(e.name)) found.tapes.push(rel);
            else if (/config/iu.test(e.name)) found.configs.push(rel);
          } else if (e.isFile() && /judge.*prompt.*\.md$/iu.test(e.name)) found.judgePrompts.push(rel);
        }
      };
      walk(root, 0);
      for (const k of Object.keys(found)) found[k] = found[k].sort().slice(0, 200);
      return found;
    },
    async "POST /api/materials"(body) {
      const { configs = [], cards = [] } = body;
      if (Array.isArray(body) || ![configs, cards].every(a => Array.isArray(a) && a.length <= 200 &&
          a.every(path => typeof path === "string" && path.length <= 1000 && inside(root, path))))
        return [400, { error: "material_paths" }];
      const core = await contract("materials.js");
      if (!core) return [409, { error: "materials_missing" }];
      const inspect = (paths, read) => paths.map(path => {
        try { return { path, valid: true, ...read(path) }; }
        catch { return { path, valid: false }; }
      });
      return { compatibility: "plan_required", qualification: "unassessed",
        configs: inspect(configs, path => {
          const { configSha256, config } = readConfig(core, path);
          return { configSha256, config };
        }),
        cards: inspect(cards, path => ({ cards: core.cardInventory(inside(root, path)) })) };
    },
    async "POST /api/read-config"(body) {
      const core = await contract("materials.js");
      if (!core) return [409, { error: "materials_missing" }];
      try { return readConfig(core, body.path); }
      catch (e) { return [400, { error: e instanceof SyntaxError ? "config_json" : e.message === "config_invalid" ? "config_invalid" : "config_path" }]; }
    },
    // An edited config, written once under a name made of its batch id and content hash, never over another file.
    async "POST /api/write-config"(body) {
      current = null;
      planCount++;
      const core = await contract("materials.js");
      if (!core) return [409, { error: "materials_missing" }];
      try { core.validateConfig(body.config); } catch { return [400, { error: "config_shape" }]; }
      const text = JSON.stringify(body.config, null, 2) + "\n";
      if (Buffer.byteLength(text) > MAX_BODY) return [400, { error: "config_size" }];
      const name = (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/u.test(body.config.batchId) ? body.config.batchId : "config") + "-" +
        createHash("sha256").update(text).digest("hex").slice(0, 10) + ".json";
      const dir = join(root, "runs", "workbench", "configs"), p = join(dir, name);
      if (!inside(root, slash(relative(root, p)))) return [400, { error: "config_path" }];
      mkdirSync(dir, { recursive: true });
      if (!existsSync(p)) writeFileSync(p, text, { flag: "wx" });
      else if (readFileSync(p, "utf8") !== text) return [409, { error: "config_exists" }];
      return { path: slash(relative(root, p)) };
    },
    // `premium plan`, exactly as a person would type it, into a private file; then Core's own contract check.
    async "POST /api/plan"(body) {
      current = null;
      const generation = ++planCount;
      if (!existsSync(cli)) return [409, { error: "cli_missing" }];
      if (!["run", "calibrate"].includes(body.target) || !Array.isArray(body.options)) return [400, { error: "plan_arguments" }];
      const paths = ["config", "cards", "judge-prompts", "tape", "student-tape", "expectations", "probes", "checker", "calibration", "report", "review", "out"];
      const options = [];
      for (const pair of body.options) {
        if (!Array.isArray(pair) || pair.length !== 2 || !W.PLAN_OPTIONS.includes(pair[0])) return [400, { error: "plan_option", detail: String(pair && pair[0]) }];
        const [k, v] = pair;
        if (v === true && k !== "live-student") return [400, { error: "plan_option" }];
        if (v === true || v === false || v === null || v === "") { if (v === true) options.push([k, true]); continue; }
        if (typeof v !== "string" || k === "live-student" || v.startsWith("-") || v.length > 1000) return [400, { error: "plan_option", detail: k }];
        if (paths.includes(k) && !inside(root, v)) return [400, { error: "plan_path", detail: k }];
        options.push([k, v]);
      }
      const output = join(scratch, "plan-" + generation + ".json");
      const argv = W.planArgv(body.target, options, output);
      const r = await runCli(argv.slice(2), { timeout: PLAN_TIMEOUT_MS });
      let plan = null, coreVerified = null;
      if (existsSync(output)) {
        try { plan = JSON.parse(readFileSync(output, "utf8")); } catch { plan = null; }
        rmSync(output, { force: true });
      }
      const pc = await contract("plan-contract.js");
      if (plan && pc) coreVerified = pc.isPremiumPlan?.(plan) === true;
      const read = plan ? W.readPlan(plan, "plan") : null;
      const result = lastJson(r.out);
      const confirmation = result?.confirmation;
      if (result) delete result.confirmation;
      const planId = generation === planCount && coreVerified && read?.plan ? randomBytes(24).toString("hex") : null;
      const expected = [...W.CLI, body.target, ...argv.slice(5, -2)];
      if (!options.some(([key]) => key === "out")) expected.push("--out", "runs/premium");
      const canRun = !!planId && r.code === 0 && W.runCommand(plan).runnable &&
        JSON.stringify(expected) === JSON.stringify(plan.command.argv) &&
        typeof confirmation === "string" && /^sha256:[a-f0-9]{64}$/u.test(confirmation);
      if (planId) current = { planId, plan, form: body, confirmation, canRun, paths, generation };
      return { exitCode: r.code, result, stderr: quiet(r.err), plan, coreVerified, readError: read?.error ?? null, planId, canRun,
        preflight: pc?.preflight?.(coreVerified ? plan : null, canRun && (!child || child.exitCode !== undefined) && existsSync(guard)) ?? null,
        planArgv: argv.slice(0, -2) };
    },
    async "POST /api/run"(body) {
      const entry = current;
      if (!entry || entry.planId !== body.planId) return [404, { error: "plan_unknown" }];
      if (child && child.exitCode === undefined) return [409, { error: "run_busy" }];
      // 在第一个 await 前消费，两个并发请求不能共享确认。
      current = null;
      if (Object.keys(body).some(k => !["planId", "target", "options"].includes(k)) ||
          (("target" in body || "options" in body) && (body.target !== entry.form.target ||
            JSON.stringify(body.options) !== JSON.stringify(entry.form.options)))) return [409, { error: "plan_changed" }];
      const cmd = W.runCommand(entry.plan);
      if (!entry.canRun || !cmd.runnable || cmd.argv.some(a => a === "--live" || a === "--live-student"))
        return [409, { error: "run_not_offline" }];
      const [pc, ledger] = await Promise.all([contract("plan-contract.js"), contract("plan-ledger.js")]);
      if (!pc || pc.isPremiumPlan?.(entry.plan) !== true) return [409, { error: "plan_unverified" }];
      if (tutorEval.busy() || entry.generation !== planCount || (child && child.exitCode === undefined)) return [409, { error: "run_busy" }];
      if (entry.form.options.some(([k, v]) => v && entry.paths.includes(k) && !inside(root, v)))
        return [409, { error: "plan_path" }];
      if (!existsSync(guard)) return [409, { error: "guard_missing" }];
      const out = (() => { const i = cmd.argv.indexOf("--out"); return i >= 0 ? cmd.argv[i + 1] : "runs/premium"; })();
      if (!inside(root, out)) return [400, { error: "run_out" }];
      const args = ["--import=" + pathToFileURL(guard).href, ...cmd.argv.slice(1, 3), "--workbench-confirmation", entry.confirmation, ...cmd.argv.slice(3)];
      const p = spawn(process.execPath, args, { cwd: root, env: childEnv(), windowsHide: true, stdio: ["ignore", "pipe", "pipe", "ipc"] });
      child = { p, ledger, invocationId: null, pid: p.pid, startedAt: new Date().toISOString(), endedAt: null, exitCode: undefined, signal: null, out: "", err: "",
        batchId: entry.plan.batchId, outDir: out, planId: body.planId, argv: cmd.argv,
        runCommit: entry.plan.generatedBy.gitCommit };
      const c = child;
      p.once("message", msg => {
        if (msg?.batchId === c.batchId && typeof msg.invocationId === "string" &&
            /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u.test(msg.invocationId)) c.invocationId = msg.invocationId;
      });
      p.stdout.setEncoding("utf8").on("data", d => { c.out = capped(c.out + d); });
      p.stderr.setEncoding("utf8").on("data", d => { c.err = capped(c.err + d); });
      p.on("error", e => { c.err += String(e.message); c.exitCode = null; c.endedAt = new Date().toISOString(); });
      p.on("close", (code, signal) => { c.exitCode = code; c.signal = signal; c.endedAt = new Date().toISOString(); log("run " + c.batchId + " exited " + code); });
      log("run " + c.batchId + " started, pid " + p.pid);
      return runState();
    },
    async "GET /api/run"() { return runState(); },
    // New bytes of <out>/progress/<batchId>.jsonl from an offset, up to the last complete line.
    async "GET /api/progress"(_, q) {
      const f = progressPath(q.get("out"), q.get("batch"));
      if (!f) return [400, { error: "progress_path" }];
      if (!existsSync(f)) return { exists: false, size: 0, next: 0, text: "" };
      const st = lstatSync(f);
      if (!st.isFile()) return [409, { error: "progress_not_file" }];
      const from = Math.max(0, Number.parseInt(q.get("from") || "0", 10) || 0);
      if (from > st.size) return { exists: true, reset: true, size: st.size, next: 0, text: "" };
      const len = Math.min(st.size - from, MAX_CHUNK), buf = Buffer.alloc(len);
      const fd = openSync(f, "r");
      try { readSync(fd, buf, 0, len, from); } finally { closeSync(fd); }
      const end = buf.lastIndexOf(10) + 1;
      return { exists: true, size: st.size, next: from + end, text: buf.subarray(0, end).toString("utf8") };
    },
    async "GET /api/stop"(_, q) {
      const f = stopPath(q.get("out"), q.get("batch"));
      return f ? { exists: existsSync(f), path: slash(relative(root, f)) } : [400, { error: "stop_path" }];
    },
    async "POST /api/stop"(body) {
      const f = stopPath(body.out, body.batch);
      if (!f) return [400, { error: "stop_path" }];
      mkdirSync(dirname(f), { recursive: true });
      if (!existsSync(f)) writeFileSync(f, "", { flag: "wx" });
      log("stop requested for " + body.batch);
      return { exists: true, path: slash(relative(root, f)) };
    },
    async "POST /api/unstop"(body) {
      const f = stopPath(body.out, body.batch);
      if (!f) return [400, { error: "stop_path" }];
      if (existsSync(f)) { if (!lstatSync(f).isFile()) return [409, { error: "stop_not_file" }]; unlinkSync(f); }
      log("stop marker removed for " + body.batch);
      return { exists: false, path: slash(relative(root, f)) };
    },
  };
  const batchOk = b => typeof b === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/u.test(b) && !/\.$/u.test(b);
  const progressPath = (out, batch) => (batchOk(batch) && inside(root, out) ? inside(root, slash(join(out, "progress", batch + ".jsonl"))) : null);
  const stopPath = (out, batch) => (batchOk(batch) && inside(root, out) ? inside(root, slash(join(out, "stop", batch))) : null);
  function runState() {
    if (!child) return { state: "idle" };
    const c = child;
    const dir = c.invocationId && inside(root, c.outDir);
    const attribution = (dir && c.ledger?.readAttribution?.(dir, c.batchId, c.invocationId)) ??
      { status: "unknown", records: [] };
    return { invocationId: c.invocationId, attribution, state: c.exitCode === undefined ? "running" : "exited", pid: c.pid, startedAt: c.startedAt, endedAt: c.endedAt,
      exitCode: c.exitCode === undefined ? null : c.exitCode, signal: c.signal, batchId: c.batchId, out: c.outDir, planId: c.planId, argv: c.argv,
      result: c.exitCode === undefined ? null : lastJson(c.out), stderr: quiet(c.err).slice(-4000) };
  }

  // ---------- HTTP ----------
  const send = (res, status, body, type = "application/json; charset=utf-8") => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": CSP });
    res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
  };
  const hosts = () => [origin.replace(/^http:\/\//u, ""), "localhost:" + server.address().port];
  async function handle(req, res) {
    const host = req.headers.host || "";
    if (!hosts().includes(host)) return send(res, 421, { error: "host" });
    const url = new URL(req.url, origin);
    if (url.pathname.startsWith("/api/")) {
      const o = req.headers.origin;
      if (o && o !== "http://" + host) return send(res, 403, { error: "origin" });
      if (req.headers["x-observatory-token"] !== token) return send(res, 403, { error: "token" });
      const fn = api[req.method + " " + url.pathname];
      if (!fn) return send(res, 404, { error: "not_found" });
      let body = {};
      if (req.method === "POST") {
        if (!/^application\/json\b/iu.test(req.headers["content-type"] || "")) return send(res, 415, { error: "json_only" });
        req.setEncoding("utf8");
        let raw = "";
        for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) return send(res, 413, { error: "too_large" }); }
        try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "json" }); }
        if (!body || typeof body !== "object") return send(res, 400, { error: "json" });
      }
      try {
        const r = await fn(body, url.searchParams);
        return Array.isArray(r) ? send(res, r[0], r[1]) : send(res, 200, r);
      } catch (e) { log("error: " + (e && e.message)); return send(res, 500, { error: "internal" }); }
    }
    if (req.method !== "GET") return send(res, 405, { error: "method" });
    // Static files: the page and its scripts, from this folder only.
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname).slice(1);
    const type = MIME[extname(rel).toLowerCase()];
    const file = resolve(here, rel), fromHere = relative(here, file);
    // A Windows drive or share in the address resolves to an absolute path; relative() then returns it absolute.
    if (!type || rel.includes("\0") || isAbsolute(rel) || /^[a-zA-Z]:/u.test(rel) || fromHere.startsWith("..") || isAbsolute(fromHere) || !existsSync(file) || !statSync(file).isFile() || /\.(test|server)\b/u.test(rel)) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    if (BINARY.has(extname(rel).toLowerCase())) return send(res, 200, readFileSync(file), type);
    let text = readFileSync(file, "utf8");
    if (rel === "index.html") text = text.replace("<head>", '<head>\n<meta name="observatory-workbench" content="' + token + '">');
    return send(res, 200, text, type);
  }

  return {
    token, root, scratch,
    listen: () => new Promise((ok, fail) => {
      server = createServer((req, res) => { handle(req, res).catch(() => send(res, 500, { error: "internal" })); });
      server.on("error", fail);
      server.listen(port, "127.0.0.1", () => { origin = "http://127.0.0.1:" + server.address().port; ok(origin + "/"); });
    }),
    // Stops whatever it started (a plan being made, an offline run), waits briefly for them to let go of their files,
    // removes the scratch folder and closes every connection, idle or not. Calling it twice is calling it once.
    // Resolves to { interrupted: the batch of a run it stopped, or null; scratchRemoved }.
    close: () => closing || (closing = (async () => {
      await tutorEval.close();
      const running = child && child.exitCode === undefined ? child : null;
      const exits = [...planning, ...(running ? [running.p] : [])].map(p => new Promise(done => { p.once("close", done); p.kill(); }));
      if (exits.length) await Promise.race([Promise.all(exits), new Promise(done => setTimeout(done, 3000))]);
      let scratchRemoved = true;
      try { rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { scratchRemoved = false; log("scratch folder not removed: " + scratch + " (" + (e.code || e.message) + ")"); }
      if (server) await new Promise(done => { server.close(() => done()); server.closeAllConnections(); });
      return { interrupted: running ? running.batchId : null, scratchRemoved };
    })()),
  };
}

// `npm run observatory`: start the helper, print where it is, and on Ctrl+C (or the console window closing, or a
// SIGTERM) stop what it started, remove its scratch folder and exit 0.
export async function serve(args = [], print = console.log) {
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const wb = createWorkbench({ root: opt("--root") || resolve(here, "../.."), port: Number(opt("--port") || 0), log: m => print(new Date().toISOString() + " " + m) });
  const url = await wb.listen();
  print("Observatory workbench: " + url);
  print("Checkout: " + wb.root);
  if (!existsSync(join(wb.root, "dist", "src", "cli", "premium.js"))) print("Core is not built yet: run npm run build, then start this again to make plans. Opening runs folders works now.");
  print("Offline replay only. Paid and live runs go through the PowerShell launcher. Ctrl+C to stop.");
  const stop = async () => {
    const r = await wb.close();
    if (r.interrupted) print("Run " + r.interrupted + " was stopped mid-job. Run the same plan again to resume it.");
    print(r.scratchRemoved ? "Observatory workbench stopped." : "Observatory workbench stopped; its scratch folder is left behind (see above).");
    return r;
  };
  return { url, wb, stop };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { stop } = await serve(process.argv.slice(2));
  let stopping = false;
  const onSignal = () => { if (stopping) return; stopping = true; stop().then(() => process.exit(0), () => process.exit(1)); };
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, onSignal);
}
