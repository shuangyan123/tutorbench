import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { TextDecoder } from "node:util";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tools = join(root, "tools", "pq01");
const utf8Bom = Buffer.from([0xef, 0xbb, 0xbf]);
const isWindows = process.platform === "win32";

test("repository PowerShell scripts use ASCII or valid UTF-8 with BOM", () => {
  const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard",
    "--", "*.ps1", "*.psm1", "*.psd1"], { cwd: root, encoding: "utf8" });
  assert.equal(git.status, 0, git.stderr);
  const paths = git.stdout.split("\0").filter(Boolean);
  assert(paths.includes("tools/pq01/Get-PairedReport.ps1"));
  for (const name of paths) {
    const bytes = readFileSync(join(root, name));
    if (!bytes.subarray(0, utf8Bom.length).equals(utf8Bom)) {
      assert(bytes.every(byte => byte > 0 && byte < 128), name);
    } else {
      assert.doesNotThrow(() => new TextDecoder("utf-8", { fatal: true })
        .decode(bytes.subarray(utf8Bom.length)), name);
    }
  }
});

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "tutorbench-powershell-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

function powershell(script, args, env = process.env) {
  const exe = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return spawnSync(exe, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
    "-File", join(tools, script), ...args], { env, encoding: "utf8", timeout: 30000 });
}

test("Windows PowerShell 5.1 report defaults to summary and preserves UTF-8 JSON", { skip: !isWindows }, t => {
  const dir = temp(t);
  const archived = join(dir, "archived study 中文");
  mkdirSync(archived);
  const nonce = randomUUID();
  writeFileSync(join(archived, "read-only-fixture"), nonce);
  const full = {
    taskId: "synthetic",
    state: "MATRIX_CLOSED",
    usedUsd: "0.235000000",
    unknownHeldUsd: "0.100000000",
    stats: { all: { attempted: 3, planned: 5, engineeringValid: 1 } },
    positions: [
      { seat: "fixture", status: "NOT_DISPATCHED_MODEL_STOP", reason: "protocol failure 中文" },
      { seat: "fixture", status: "NOT_DISPATCHED_MODEL_STOP", reason: "protocol failure 中文" },
    ],
    notes: "老师说明“正根”。 🧪 ".repeat(400),
  };
  const fixtureChecks = join(dir, "fixture-checks.json");
  writeFileSync(join(dir, "report.mjs"), [
    "import assert from 'node:assert/strict';",
    "import { readFileSync, writeFileSync } from 'node:fs';",
    "import { join } from 'node:path';",
    "const checks = { credentialOmitted: process.env.QIANWEN_CN_API_KEY === undefined,",
    "  nodeOptionsOmitted: process.env.NODE_OPTIONS === undefined, directoryPassed: Boolean(process.argv[2]) };",
    // A temporary path can have multiple spellings on hosted Windows. Check the
    // unique file delivered by the selected directory rather than its spelling.
    "try { checks.directoryMatches = readFileSync(join(process.argv[2], 'read-only-fixture'), 'utf8') === " +
      JSON.stringify(nonce) + "; }",
    "catch (error) { checks.directoryMatches = false; checks.directoryError = error.code ?? 'unknown'; }",
    "writeFileSync(" + JSON.stringify(fixtureChecks) + ", JSON.stringify(checks));",
    "assert(checks.credentialOmitted && checks.nodeOptionsOmitted && checks.directoryMatches);",
    "process.stderr.write('diagnostic'.repeat(12000));",
    "process.stdout.write(" + JSON.stringify(JSON.stringify(full) + "\n") + ");",
  ].join("\n"));
  const output = join(dir, "new.json");
  const args = ["-BindingDirectory", dir, "-RunDirectory", archived, "-NodeExecutable", process.execPath];
  const summary = powershell("Get-PairedReport.ps1", [...args, "-OutputPath", output],
    { ...process.env, QIANWEN_CN_API_KEY: "synthetic", NODE_OPTIONS: "--trace-warnings" });
  const checks = existsSync(fixtureChecks) ? readFileSync(fixtureChecks, "utf8") : "fixture not reached";
  assert.equal(summary.status, 0, summary.stderr + "\n" + checks);
  assert.match(summary.stdout, /Task synthetic \| MATRIX_CLOSED/u);
  assert.match(summary.stdout, /Calls 3\/5 \| Valid ballots 1/u);
  assert.match(summary.stdout, /USD occupied 0\.235000000 \| Unknown hold 0\.100000000/u);
  assert.match(summary.stdout, /Stop fixture, protocol failure .* \(2 positions\)/u);
  assert.doesNotMatch(summary.stdout, /"stats"|diagnostic/u);
  assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), full);
  const json = powershell("Get-PairedReport.ps1", [...args, "-Json"]);
  assert.equal(json.status, 0, json.stderr);
  assert.match(json.stdout, /"state":"MATRIX_CLOSED"/u);
  const overwrite = powershell("Get-PairedReport.ps1", [...args, "-OutputPath", output]);
  assert.notEqual(overwrite.status, 0);
  assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), full);
  writeFileSync(join(dir, "report.mjs"), "process.stderr.write('synthetic raw stderr'); process.exit(7);\n");
  const failed = powershell("Get-PairedReport.ps1", args);
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /exit code 7/u);
  assert.doesNotMatch(failed.stderr, /synthetic raw stderr/u);
});

test("launcher preflight rejects a non-ASCII BOM-free child before the entry runs", { skip: !isWindows }, t => {
  const dir = temp(t);
  const entry = join(dir, "Run-PQ01-P1.ps1");
  const launcher = join(dir, "launcher");
  const child = join(launcher, "Invoke-ProviderTask.ps1");
  const receipt = join(dir, "console.json");
  const safeReceipt = join(dir, "safe-console.json");
  const entrySource = "param([switch]$VerifyOnly,[switch]$AuthorizeLive,[switch]$Resume)\n" +
    ". (Join-Path $PSScriptRoot 'launcher/Invoke-ProviderTask.ps1')\n" +
    "if ($initialized -ne 7) { throw 'Child initialization was lost' }\nWrite-Output 'fixture entered'\n";
  const childSource = "# 中文注释。\n$initialized = 7\n";
  mkdirSync(launcher);
  writeFileSync(entry, entrySource);
  writeFileSync(child, childSource);
  const bad = powershell("Invoke-P1Console.ps1", ["-Entry", entry, "-Receipt", receipt, "-VerifyOnly"]);
  assert.notEqual(bad.status, 0);
  assert.doesNotMatch(bad.stdout, /fixture entered/u);
  assert.equal(JSON.parse(readFileSync(receipt, "utf8")).failure.script, "PowerShellEncoding.ps1");

  writeFileSync(child, Buffer.concat([utf8Bom, Buffer.from(childSource)]));
  const good = powershell("Invoke-P1Console.ps1", ["-Entry", entry, "-Receipt", safeReceipt, "-VerifyOnly"]);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /fixture entered/u);
  assert.equal(JSON.parse(readFileSync(safeReceipt, "utf8")).failure, null);
});
