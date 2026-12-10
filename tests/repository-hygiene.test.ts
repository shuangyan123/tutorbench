import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

// Privacy rules from AGENTS.md, enforced as tests instead of prose.

const repositoryRoot = process.cwd();

function git(args: readonly string[]): { readonly status: number | null; readonly stdout: string } {
  const result = spawnSync("git", args, { cwd: repositoryRoot, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout ?? "" };
}

const tracked = git(["ls-files", "-z"]);
const trackedFiles = tracked.status === 0 ? tracked.stdout.split("\0").filter(Boolean) : [];
const noGit = trackedFiles.length === 0 ? "needs a git checkout" : false;

const credentialPatterns: ReadonlyArray<readonly [string, RegExp]> = [
  ["OpenAI/Anthropic/DeepSeek-style API key", /(?<![A-Za-z0-9_-])sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/u],
  ["AWS access key", /(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])/u],
  ["GitHub token", /(?<![A-Za-z0-9_])(?:ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/u],
  ["Google API key", /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}/u],
  ["Slack token", /(?<![A-Za-z0-9])xox[abprs]-[A-Za-z0-9-]{10,}/u],
  ["private key", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/u],
];

const binaryExtension =
  /\.(?:png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|mp4|webm|mov|mp3|wav|flac|ogg|pdf|zip|gz|glb|gltf|blend|exr|hdr)$/iu;

test("no tracked file contains a credential", { skip: noGit }, async () => {
  const findings: string[] = [];
  for (const path of trackedFiles) {
    if (binaryExtension.test(path) || path.endsWith("package-lock.json")) {
      continue;
    }
    const absolute = resolve(repositoryRoot, path);
    const info = await stat(absolute).catch(() => undefined);
    if (info === undefined || !info.isFile() || info.size > 5_000_000) {
      continue;
    }
    const text = await readFile(absolute, "utf8");
    for (const [label, pattern] of credentialPatterns) {
      if (pattern.test(text)) {
        findings.push(`${path}: looks like a ${label}`);
      }
    }
  }
  assert.deepEqual(findings, [], "Remove the credential and rotate it. Fake keys in tests must be shorter than a real key.");
});

test("local secrets, private data and run output are never tracked", { skip: noGit }, () => {
  const forbidden =
    /(?:^|\/)\.env(?:\.(?!example$)[^/]*)?$|\.(?:pem|key|p12|pfx)$|(?:^|\/)id_(?:rsa|ed25519)$|^(?:data\/private|results|runs|artifacts|dist)\//u;
  assert.deepEqual(trackedFiles.filter((path) => forbidden.test(path)), []);
});

test(".gitignore keeps secrets, private data, run output and builds out of commits", { skip: noGit }, () => {
  for (const path of [
    ".env",
    ".env.local",
    "data/private/example.json",
    "results/example.json",
    "runs/example/run.json",
    "artifacts/example.json",
    "dist/index.js",
    "benchmark-result.json",
  ]) {
    assert.equal(git(["check-ignore", "-q", "--no-index", path]).status, 0, `${path} must stay ignored`);
  }
});

test("text files check out with LF on every platform, so Windows matches the committed bytes", { skip: noGit }, () => {
  const eol = (path: string) => git(["check-attr", "eol", "--", path]).stdout.trim().split(": ").at(-1);
  for (const path of ["CHARTER.md", "CHARTER.zh-CN.md", "website/prototypes/spectrum/404.html", "src/site/charter.ts", "archive/records/research-001.json"]) {
    assert.equal(eol(path), "lf", `${path} must check out with LF (see .gitattributes)`);
  }
  const committedWithCrlf = git(["ls-files", "--eol"]).stdout
    .split("\n")
    .filter((line) => /^i\/crlf\b/u.test(line));
  assert.deepEqual(committedWithCrlf, [], "Commit text with LF line endings.");
});

test("no Review Workspace runtime dependency", async () => {
  for (const manifest of ["package.json", "services/community-review-service/package.json"]) {
    const parsed = JSON.parse(await readFile(resolve(repositoryRoot, manifest), "utf8")) as Record<string, unknown>;
    const names = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]
      .flatMap((field) => Object.keys((parsed[field] ?? {}) as Record<string, unknown>));
    assert.deepEqual(names.filter((name) => /^(?:dexie|electron)(?:$|[-/])/u.test(name)), [], manifest);
  }
});
