import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const isSha = value => typeof value === "string" && /^[0-9a-f]{40}$/u.test(value);
const historyUrl = "https://api.github.com/repos/shuangyan123/tutorbench/commits?sha=main&per_page=30";

// 只请求公开历史，不发送本地提交、分支、路径或凭据，也不调用 git fetch。
async function history(request, timeoutMs) {
  const response = await request(historyUrl, {
    signal: globalThis.AbortSignal.timeout(timeoutMs), redirect: "error", credentials: "omit",
    headers: { Accept: "application/vnd.github+json", "User-Agent": "TutorBench-Observatory" },
  });
  if (!response.ok) throw new Error();
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows.length || rows.length > 30) throw new Error();
  const parents = new Map();
  for (const row of rows) {
    if (!isSha(row.sha) || !Array.isArray(row.parents) || parents.has(row.sha)) throw new Error();
    parents.set(row.sha, row.parents.map(p => {
      if (!isSha(p.sha)) throw new Error();
      return p.sha;
    }));
  }
  // 响应中的顺序不能证明祖先关系，只沿远端头提交的父边遍历。
  const latestCommit = rows[0].sha, ancestors = new Set([latestCommit]);
  for (const id of ancestors) for (const parent of parents.get(id) ?? []) ancestors.add(parent);
  return { latestCommit, ancestors };
}

async function classify(git, local, remote) {
  if (local.dirty || local.branch !== "main") return "development";
  if (!remote) return "unknown";
  const { currentCommit } = local, { latestCommit, ancestors } = remote;
  if (currentCommit === latestCommit) return "latest";
  if (ancestors.has(currentCommit)) return "behind";
  // 本机可能还没有远端对象，或只有浅克隆。只有明确的否定才表示分歧。
  const ancestor = async (a, b) => {
    try { await git("merge-base", "--is-ancestor", a, b); return true; }
    catch (error) { if (error.code === 1) return false; throw error; }
  };
  if (await ancestor(currentCommit, latestCommit)) return "behind";
  if (await ancestor(latestCommit, currentCommit)) return "development";
  return await git("rev-parse", "--is-shallow-repository") === "false" ? "different" : "unknown";
}

export function versionReader(root, env, request = globalThis.fetch, timeoutMs = 4000, now = Date.now) {
  const git = async (...args) => (await run("git", ["--no-optional-locks", "--no-replace-objects",
    "-c", "core.fsmonitor=false", "-c", "core.untrackedCache=false", ...args], {
    cwd: root, env: { ...env, GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" },
    timeout: 3000, windowsHide: true,
  })).stdout.trim();
  let cached, pending;
  return async () => {
    if (!cached || now() >= cached.expires) {
      pending ??= history(request, timeoutMs).catch(() => null).then(remote => {
        const time = now();
        cached = { remote, checkedAt: new Date(time).toISOString(), expires: time + (remote ? 60000 : 10000) };
        pending = null;
      });
      await pending;
    }
    const { remote, checkedAt } = cached;
    const result = { currentCommit: null, branch: null, dirty: null, latestCommit: remote?.latestCommit ?? null,
      status: "unknown", checkedAt };
    try {
      if (!existsSync(join(root, ".git"))) return result;
      const lines = (await git("status", "--porcelain=v2", "--branch", "--no-ahead-behind",
        "--untracked-files=normal", "--ignore-submodules=none")).split("\n");
      const oid = lines[0].match(/^# branch\.oid ([a-f0-9]{40})$/u);
      const head = lines[1]?.match(/^# branch\.head (.+)$/u);
      if (!oid || !head || head[1] === "(unknown)") return result;
      result.currentCommit = oid[1];
      result.branch = head[1] === "(detached)" ? null : head[1];
      result.dirty = lines.some(line => !line.startsWith("# "));
      result.status = await classify(git, result, remote);
    } catch { /* Git 不可用或历史不足时保留已核实字段。 */ }
    return result;
  };
}
