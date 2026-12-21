import { Buffer } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, openSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate as yieldTurn } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const error = (status, code) => [status, { error: code }];
const invalid = error(400, "request");
const exact = (body, keys) => Object.keys(body).length === keys.length && keys.every(k => Object.hasOwn(body, k));
const positive = n => Number.isSafeInteger(n) && n > 0;
const hash = data => createHash("sha256").update(data).digest("hex");

function directory(parent, name, create = false) {
  const path = join(parent, name);
  if (create) {
    try { mkdirSync(path); } catch (e) { if (e.code !== "EEXIST") throw e; }
  }
  if (!lstatSync(path).isDirectory()) throw new Error("directory");
  return path;
}

function read(path, max) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > max || stat.nlink !== 1) throw new Error("file");
  return readFileSync(path);
}

function start(dir, prepared) {
  const { plan, execute } = prepared;
  const invocationId = randomUUID();
  const ledger = join(dir, "ledger.jsonl");
  const snapshot = Buffer.from(JSON.stringify(plan));
  const planFile = join(dir, "plan.json");
  writeFileSync(planFile, snapshot, { flag: "wx" });
  const fd = openSync(ledger, "wx");
  const result = join(dir, "result.json");
  const state = { protocol: plan.protocol, schemaVersion: 1, planHash: plan.planHash,
    invocationId, state: "running", completed: 0, total: plan.tasks.length, resultSha256: null };
  let history = "", resultSize = 0;
  const active = () => ["running", "stopping"].includes(state.state);
  function verify() {
    if (!read(planFile, snapshot.length).equals(snapshot)) throw new Error("plan");
    if (read(ledger, history.length).toString() !== history) throw new Error("ledger");
    if (state.resultSha256 && hash(read(result, resultSize)) !== state.resultSha256) throw new Error("result");
  }
  function record(next) {
    state.state = next;
    const line = JSON.stringify(state) + "\n";
    writeFileSync(fd, line);
    history += line;
  }
  function stop() {
    if (state.state === "running") record("stopping");
  }
  try { record("running"); } catch (e) { closeSync(fd); throw e; }
  async function boundary() {
    await yieldTurn();
    if (state.state === "stopping") throw new Error("stopped");
  }
  async function run() {
    try {
      await boundary();
      const artifact = await execute(invocationId, async () => {
        state.completed++;
        record("running");
        await boundary();
      });
      verify();
      const data = Buffer.from(JSON.stringify(artifact));
      writeFileSync(result, data, { flag: "wx" });
      resultSize = data.length;
      state.resultSha256 = hash(data);
      verify();
      record("completed");
    } catch {
      state.resultSha256 = null;
      const terminal = state.state === "stopping" ? "stopped" : "failed";
      try { record(terminal); } catch { state.state = "failed"; }
    } finally { closeSync(fd); }
  }
  return { state, active, stop, verify, done: run() };
}

export function tutorEvalApi(root, premiumBusy) {
  let current, last, starting = false, closed = false;
  const busy = () => starting || Boolean(last?.active());
  async function prepare(body) {
    const core = join(root, "dist/src/runner/tutor-eval-offline.js");
    let url;
    try {
      url = pathToFileURL(core);
      url.searchParams.set("sha", hash(readFileSync(core)));
    } catch { return error(409, "core_missing"); }
    const { prepareOfflineEvaluation } = await import(url.href).catch(() => ({}));
    if (!prepareOfflineEvaluation) return error(409, "core_missing");
    try {
      const bytes = read(join(directory(root, "artifacts"), body.file), 16 * 1024 * 1024);
      return await prepareOfflineEvaluation(bytes, body);
    } catch { return error(409, "material_invalid"); }
  }
  async function plan(body, query) {
    if (query.size || Object.keys(body).some(k => !["file", "attempt", "caseIds", "limit"].includes(k)) ||
        typeof body.file !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/u.test(body.file) ||
        !positive(body.attempt) || ("limit" in body && !positive(body.limit)) ||
        ("caseIds" in body && !Array.isArray(body.caseIds))) return invalid;
    const prepared = await prepare(body);
    if (Array.isArray(prepared)) return prepared;
    const response = { planId: randomUUID(), plan: prepared.plan };
    current = { body, ...response };
    return response;
  }
  async function run(body, query) {
    if (query.size || !exact(body, ["planId", "planHash", "confirm"]) || body.confirm !== true) return invalid;
    if (!current || current.planId !== body.planId) return error(404, "plan_unknown");
    if (closed || busy() || premiumBusy()) return error(409, "run_busy");
    // 在第一次异步读取前消费确认，并与 Premium 共享单执行限制。
    const entry = current;
    current = undefined;
    starting = true;
    try {
      const prepared = await prepare(entry.body);
      if (Array.isArray(prepared)) return prepared;
      if (closed || premiumBusy()) return error(409, "run_busy");
      if (entry.plan.planHash !== body.planHash || prepared.plan.planHash !== body.planHash)
        return error(409, "plan_changed");
      const base = directory(directory(root, "runs", true), "tutor-eval", true);
      const dir = join(base, body.planHash);
      mkdirSync(dir);
      last = start(dir, prepared);
      return { ...last.state };
    } catch (e) { return e.code === "EEXIST" ? error(409, "output_exists") : error(500, "storage"); }
    finally { starting = false; }
  }
  const inspect = stop => (body, query) => {
    const keys = ["protocol", "planHash", "invocationId"];
    if (query.size || !exact(body, keys)) return invalid;
    if (!last || keys.some(k => last.state[k] !== body[k])) return error(404, "invocation_unknown");
    try {
      if (stop) last.stop();
      last.verify();
      return { ...last.state };
    } catch { return error(409, "integrity"); }
  };
  return {
    busy,
    async close() {
      closed = true;
      try { last?.stop(); } catch { /* 写失败仍等待 Runner 停止 */ }
      await last?.done;
    },
    routes: {
      "POST /api/tutor-eval/plan": plan,
      "POST /api/tutor-eval/run": run,
      "POST /api/tutor-eval/progress": inspect(false),
      "POST /api/tutor-eval/stop": inspect(true),
    },
  };
}
