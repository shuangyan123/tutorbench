import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { deflateRawSync, deflateSync } from "node:zlib";
import { evidencePackageZip, imageSize, isZipDate, loadEvidencePackage, writeZip } from "../src/site/archive-evidence.js";

// A study's public evidence is built from its internal archive ZIP by tools/archive-evidence/build-package.mjs,
// under a private policy that says what is approved, withheld and redacted (with the exact text removed) and
// what may never appear. These checks run the builder on a small synthetic archive. Besides the ordinary path
// they keep, as regression tests, the three defects GPT found in the joint review of 2026-12-11 (the private
// policy shipping inside the package, a SHA-256 list naming a file the archive does not hold, rewritten totals
// passing verify.mjs) and the refusals that close them and the other points of that review: publication only
// of approved contents, withholding by content, a public mapping that gives away no hash of a removed text,
// a strict CSV reader and study contract, every statistic of the study recounted or declared, screenshots tied
// to their own replies, no symbolic links, logs that never repeat private text, a release digest kept outside
// the package, and a ZIP reader that refuses what it cannot account for. The tests at the end keep GPT's
// second review (GPT-R2-01 to GPT-R2-08, the G0 base rule and the split PUB-G7), GPT's third (GPT-R3-IMG-01)
// and Gemini's cross-review (GEMINI-01 to GEMINI-07): each failed on the code it was written against, and
// passes on the fix.

const run = promisify(execFile);
const repository = process.cwd();
const tool = join(repository, "tools/archive-evidence/build-package.mjs");
const sha256 = (bytes: Buffer | string): string => createHash("sha256").update(bytes).digest("hex");

interface ZipModule {
  crc32(bytes: Buffer): number;
  readZip(buffer: Buffer, label?: string): { name: string; bytes: Buffer; crc: number }[];
  readZipDeep(buffer: Buffer, label?: string): { path: string; bytes: Buffer; container: boolean }[];
  writeZip(entries: { name: string; bytes: Buffer }[], date: string): Buffer;
}
type Row = Record<string, string>;
interface Picture { kind: string; width: number; height: number; metadata: string[]; iccProfiles: string[] }
interface VerifyModule {
  parseImage(bytes: Buffer): Picture;
  pictureProblems(path: string, bytes: Buffer, approvedIcc?: Map<string, string>): string[];
  pictureReport(path: string, bytes: Buffer, approvedIcc?: Map<string, string>): { image: Picture | undefined; problems: string[] };
  scanFlags(flags?: string): string;
  publicConfigProblems(config: unknown): string[];
  parseCsv(text: string, label?: string): string[][];
  csvObjects(text: string, label?: string): Row[];
  computeStats(rows: Row[], defs: unknown): { sessions: number; replies: number; totals: Record<string, Record<string, number>>; views: Record<string, unknown> };
  statsFileProblems(expected: unknown, theirs: unknown, notRecounted: unknown, fields?: unknown): string[];
}
const zipModule = (await import(pathToFileURL(join(repository, "tools/archive-evidence/zip.mjs")).href)) as ZipModule;
const V = (await import(pathToFileURL(join(repository, "tools/archive-evidence/verify-template.mjs")).href)) as VerifyModule;
interface ScanModule { scanFiles(files: Map<string, Buffer>, rules: { id: string; why: string; regex: RegExp }[]): { path: string; id: string }[] }
const scanModule = (await import(pathToFileURL(join(repository, "tools/archive-evidence/scan.mjs")).href)) as ScanModule;
/** the repository's verifier: the program a release record names, and the only one the release checks run */
const trustedVerifier = await readFile(join(repository, "tools/archive-evidence/verify-template.mjs"));
const zip = { ...zipModule, writeZip: (entries: { name: string; bytes: Buffer }[]) => writeZip(entries, "2026-01-01") };
const README = "# Test package\n";
/** the policy's approval of a hand-written README with this text */
const readme = (text: string): Record<string, unknown> => ({ authored: [{ path: "README.md", sha256: sha256(text) }] });

const matrix = [
  "group,case,turn,asks,check,shot,box",
  "XA,1,1,1,usable,shots/A/case01/R1__capture.webp,history",
  "XA,1,2,0,none,,",
  "XB,1,1,1,limited,,",
  "XB,2,1,1,usable,copy/R1.webp,top",
].join("\n") + "\n";
const stats = { totals: { XA: { replies: 2, asks: 1, usable: 1 }, XB: { replies: 2, asks: 2, usable: 1 } }, replies: 4, sessions: 3, checks: { XA: { usable: 1, none: 1 }, XB: { limited: 1, usable: 1 } }, baseline: "frozen earlier" };
const notes = "# Notes\n\nDear Alice, the run is done.\n";
const handoff = Buffer.from("# Handoff\n\ninternal\n");
/** a real 1×1 lossless WebP (written by Pillow), so that it passes the strict picture reader */
const shot = Buffer.from("524946461e000000574542505650384c110000002f000000000750e92277bdff8188e87f0000", "hex");

function internalArchive(extra: { name: string; bytes: Buffer }[] = [], sumsExtra = "", matrixText = matrix, statsDoc: unknown = stats): Buffer {
  const inner = zip.writeZip([
    { name: "shots/A/case01/R1__capture.webp", bytes: shot },
    { name: "handoff.md", bytes: handoff },
  ]);
  const files = [
    { name: "matrix.csv", bytes: Buffer.from(matrixText) },
    { name: "stats.json", bytes: Buffer.from(JSON.stringify(statsDoc)) },
    { name: "notes.md", bytes: Buffer.from(notes) },
    { name: "copy/R1.webp", bytes: shot },
    { name: "history.zip", bytes: inner },
    ...extra,
  ];
  const sums = files.filter((f) => !f.name.endsWith(".zip")).map((f) => `${sha256(f.bytes)}  ${f.name}`).join("\n");
  return zip.writeZip([...files, { name: "SHA256SUMS.txt", bytes: Buffer.from(`${sums}\n${sumsExtra}`) }]);
}

/** every leaf content of the archive except the bytes of any member named handoff.md: what a reviewer approved */
function approvedContents(source: Buffer): string[] {
  const leaves = zip.readZipDeep(source).filter((m) => !m.container);
  const held = new Set(leaves.filter((m) => m.path.endsWith("handoff.md")).map((m) => sha256(m.bytes)));
  return [...new Set(leaves.map((m) => sha256(m.bytes)).filter((h) => !held.has(h)))];
}

function policy(source: Buffer, changes: Record<string, unknown> = {}): Record<string, unknown> {
  // a test that tampers with the archive gives its approvals itself: the tampered ZIP cannot be read
  const approve = "approve" in changes ? changes.approve : { note: "every content reviewed by the test author", sha256: approvedContents(source) };
  return {
    schema: 4,
    record: "RESEARCH-999",
    edition: "test",
    date: "2026-01-02",
    source: { file: "internal.zip", sha256: sha256(source), bytes: source.length },
    salt: "5a".repeat(32),
    approve,
    screenshots: { rules: [{ pattern: "^history\\.zip/shots/(?<group>[AB])/case0(?<case>\\d)/(?<role>[^_/]+)__[^/]+\\.webp$", groups: { A: "XA", B: "XB" } }] },
    withhold: [{ match: ["**/handoff.md"], reason: "handoff" }],
    redact: [{ sha256: sha256(notes), reason: "address", replace: [{ find: "Alice", with: "[name removed]", count: 1 }] }],
    forbid: [{ pattern: "\\bAlice\\b", why: "a personal name" }, { pattern: "chatgpt\\.com/c/", why: "a private conversation link", public: true }],
    reasons: {
      container: { en: "ZIP container", zh: "ZIP 容器", why: { en: "listed one by one", zh: "逐一列出" }, impact: { en: "none", zh: "无" } },
      handoff: { en: "Handoff", zh: "交接", why: { en: "internal", zh: "内部" }, impact: { en: "small", zh: "小" } },
      address: { en: "Name removed", zh: "删去姓名", why: { en: "private", zh: "隐私" }, impact: { en: "none", zh: "无" } },
    },
    publishPaths: [{ match: ["**"], note: "every internal path of the synthetic archive was reviewed by the test author" }],
    ...readme(README),
    study: {
      matrix: "matrix.csv",
      statsFile: "stats.json",
      statistics: {
        group: "group", case: "case", turn: "turn", id: ["group", "case", "turn"], groupOrder: ["XA", "XB"],
        measures: { asks: { column: "asks" }, usable: { column: "check", equals: "usable" } },
        views: { checks: { tally: "check", by: ["group"] } },
      },
      contract: { replies: 4, sessions: 3, perGroup: { XA: 2, XB: 2 }, values: { check: ["usable", "limited", "none"] }, columns: ["group", "case", "turn", "asks", "check", "shot", "box"], views: ["checks"], statsFields: ["totals", "replies", "sessions", "checks", "baseline"] },
      notRecounted: { baseline: "a label of the frozen baseline, not a figure" },
      groups: { XA: { label: { en: "X · plain", zh: "X 普通" }, product: { en: "X", zh: "X" } }, XB: { label: { en: "X · learning", zh: "X 学习" }, product: { en: "X", zh: "X" } } },
      replies: {
        id: ["group", "case", "turn"], screenshot: "shot", extra: "none", transcript: "none", container: "box", containers: { history: "history.zip!/", top: "" },
        crossLinks: { "XB-2-1": { "evidence/screenshots/XA/c1-R1.webp": { reason: "the same capture was saved again for this reply", internal: "copy/R1.webp", sha256: sha256(shot) } } },
      },
    },
    ...changes,
  };
}

interface Setup { dir: string; zipPath: string; pkg: string; policyPath: string; privatePath: string }
/** a study folder with a README, the internal ZIP beside it, and the private policy and mapping in a folder of their own */
async function setUp(source: Buffer, changes: Record<string, unknown> = {}): Promise<Setup> {
  const dir = await mkdtemp(join(tmpdir(), "archive-evidence-"));
  const zipPath = join(dir, "internal.zip");
  const pkg = join(dir, "archive/evidence/research-999");
  const policyPath = join(dir, "private/policy.json");
  const privatePath = join(dir, "private/mapping.json");
  await writeFile(zipPath, source);
  await mkdir(pkg, { recursive: true });
  await mkdir(join(dir, "private"));
  await writeFile(policyPath, JSON.stringify(policy(source, changes), null, 2));
  await writeFile(join(pkg, "README.md"), README);
  return { dir, zipPath, pkg, policyPath, privatePath };
}
const build = (s: Setup, ...more: string[]) => run(process.execPath, [tool, "--policy", s.policyPath, "--source", s.zipPath, "--package", s.pkg, "--private-mapping", s.privatePath, ...more]);
const verify = (s: Setup, ...more: string[]) => run(process.execPath, [join(s.pkg, "verification/verify.mjs"), ...more]);
const failure = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    const { stdout = "", stderr = "", message = "" } = error as { stdout?: string; stderr?: string; message?: string };
    return `${stdout}${stderr}` || message || String(error);
  }
  return assert.fail("expected the command to fail");
};
const mappingOf = async (s: Setup): Promise<Row[]> => V.csvObjects(await readFile(join(s.pkg, "evidence/MAPPING.csv"), "utf8"));
const exists = async (path: string): Promise<boolean> => stat(path).then(() => true, () => false);
const digestOf = (stdout: string): string => /SHA-256 of SHA256SUMS: ([0-9a-f]{64})/u.exec(stdout)?.[1] ?? assert.fail("the build printed no digest");
async function filesUnder(root: string, dir = root): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await filesUnder(root, p)));
    else out.push(relative(root, p).replaceAll("\\", "/"));
  }
  return out;
}
/** what someone who rewrites a file would do next: list every file again with its new SHA-256 */
async function rewriteSums(pkg: string): Promise<void> {
  const files = (await filesUnder(pkg)).filter((f) => f !== "SHA256SUMS").sort();
  const lines = await Promise.all(files.map(async (f) => `${sha256(await readFile(join(pkg, f)))}  ${f}`));
  await writeFile(join(pkg, "SHA256SUMS"), `${lines.join("\n")}\n`);
}
/** a MAPPING.csv row rewritten by hand, then the sums */
async function editMapping(s: Setup, edit: (rows: string[]) => string[]): Promise<void> {
  const path = join(s.pkg, "evidence/MAPPING.csv");
  const [head = "", ...lines] = (await readFile(path, "utf8")).trimEnd().split("\n");
  await writeFile(path, `${[head, ...edit(lines)].join("\n")}\n`);
  await rewriteSums(s.pkg);
}
async function cleanUp(...setups: Setup[]): Promise<void> {
  for (const s of setups) await rm(s.dir, { recursive: true, force: true });
}

test("the study publishes each approved member once, byte for byte, unless the policy withholds or redacts it", async () => {
  const s = await setUp(internalArchive());
  try {
    const out = await build(s);
    const mapping = await mappingOf(s);
    // member IDs follow the paths (UTF-8 byte order), not the order the archive was written in
    assert.deepEqual(mapping.map((r) => [r.id, r.internal_path, r.disposition]), [
      ["M0001", "SHA256SUMS.txt", "redacted"],
      ["M0002", "copy/R1.webp", "published"],
      ["M0003", "history.zip", "container"],
      ["M0004", "history.zip!/handoff.md", "withheld"],
      ["M0005", "history.zip!/shots/A/case01/R1__capture.webp", "duplicate"],
      ["M0006", "matrix.csv", "published"],
      ["M0007", "notes.md", "redacted"],
      ["M0008", "stats.json", "published"],
    ]);
    // a screenshot keeps its bytes under a readable name, wherever in the archive its copies sit
    assert.deepEqual(await readFile(join(s.pkg, "evidence/screenshots/XA/c1-R1.webp")), shot);
    const redacted = mapping.find((r) => r.internal_path === "notes.md");
    assert.equal(await readFile(join(s.pkg, redacted?.public_path ?? ""), "utf8"), "# Notes\n\nDear [name removed], the run is done.\n");
    const withheld = await readFile(join(s.pkg, "evidence/WITHHELD.md"), "utf8");
    assert.match(withheld, /M0004 `history\.zip!\/handoff\.md` · withheld/u);
    assert.match(withheld, /1 replacement · 替换 1 处/u);
    assert.match(await readFile(join(s.pkg, "evidence/INDEX.md"), "utf8"), /M0005 \[`shots\/A\/case01\/R1__capture\.webp`\]\(screenshots\/XA\/c1-R1\.webp\)/u);
    const g0 = JSON.parse(await readFile(join(s.pkg, "verification/g0-integrity.json"), "utf8")) as { sha256Lists: { matchAtPath: number; mismatch: string[] }[]; approval: unknown };
    assert.deepEqual(g0.sha256Lists.map((l) => [l.matchAtPath, l.mismatch.length]), [[4, 0]]);
    assert.deepEqual(g0.approval, { note: "every content reviewed by the test author", approvedContents: 5 });
    const counted = JSON.parse(await readFile(join(s.pkg, "data/stats.json"), "utf8")) as { totals: unknown; sessions: number; replies: number; views: unknown };
    assert.deepEqual([counted.sessions, counted.replies, counted.totals, counted.views], [3, 4, { XA: { replies: 2, asks: 1, usable: 1 }, XB: { replies: 2, asks: 2, usable: 1 } }, { checks: stats.checks }]);

    // the private policy stays private: the study holds only its public settings, field by field
    const files = await filesUnder(s.pkg);
    assert.ok(!files.some((f) => f.includes("publication") || f.includes("policy") || f.includes("mapping.json")));
    const config = await readFile(join(s.pkg, "verification/verification.json"), "utf8");
    assert.ok(!/Alice|"find"|"redact"|"withhold"|"source"|"salt"|"approve"/u.test(config));
    assert.deepEqual((JSON.parse(config) as { scan: unknown }).scan, [{ pattern: "chatgpt\\.com/c/", flags: "u", why: "a private conversation link" }]);
    for (const f of files) assert.ok(!(await readFile(join(s.pkg, f))).includes("Alice"), `${f} holds the removed name`);

    // verify.mjs passes, and says plainly that without the release digest it has only checked the study against itself
    const checked = await verify(s);
    assert.match(checked.stdout, /PASS {2}statistics: 4 replies in 3 sessions, 2 groups × 2 measures and 1 views counted again[^\n]*not recounted, as declared: baseline/u);
    assert.match(checked.stdout, /Every check passed\./u);
    assert.match(checked.stdout, /NOTE {2}release: not checked/u);
    const digest = digestOf(out.stdout);
    assert.equal(digest, sha256(await readFile(join(s.pkg, "SHA256SUMS"))));
    const expected = (await verify(s, "--expect", digest)).stdout;
    assert.match(expected, /PASS {2}release: SHA256SUMS has SHA-256 [0-9a-f]{64}, the value given with --expect\n/u);
    assert.match(expected, /\n\nEvery check passed, and SHA256SUMS has the SHA-256 given with --expect\.\n$/u);
    // the verifier only compares digests: nothing it prints claims an approval
    assert.doesNotMatch(expected, /approved release|value in the release record/u);
    await build(s, "--check", "--expect", digest);
    assert.match(await failure(build(s, "--check", "--expect", "0".repeat(64))), /comes out with SHA-256 [0-9a-f]{64}, not the 0{64} given with --expect/u);

    // the website reads the study after checking every byte: the counts, every reply with its screenshot,
    // and one ZIP that holds every file and is the same bytes every time it is built
    const loaded = await loadEvidencePackage(s.dir, "research-999", digest);
    assert.equal(loaded.stats.totals.XA?.usable, 1);
    assert.equal(loaded.sumsSha256, digest);
    assert.deepEqual(loaded.replies.map((r) => [r.id, r.screenshots]), [["XA-1-1", ["evidence/screenshots/XA/c1-R1.webp"]], ["XA-1-2", []], ["XB-1-1", []], ["XB-2-1", ["evidence/screenshots/XA/c1-R1.webp"]]]);
    const first = evidencePackageZip(loaded, sha256(evidencePackageZip(loaded).bytes));
    assert.equal(first.sha256, evidencePackageZip(await loadEvidencePackage(s.dir, "research-999", digest)).sha256);
    // only a package the loader checked can be zipped: a look-alike object is refused
    assert.throws(() => evidencePackageZip({ ...loaded, files: [...loaded.files].reverse() }), /not a package loadEvidencePackage returned/u);
    assert.throws(() => evidencePackageZip(loaded, "0".repeat(64)), /not the 0{64} of the release record/u);
    const inside = zip.readZipDeep(first.bytes).map((m) => m.path);
    assert.deepEqual(inside, loaded.files.map((f) => `research-999/${f}`));
    assert.ok(inside.includes("research-999/verification/verify.mjs") && inside.at(-1) === "research-999/SHA256SUMS");
  } finally {
    await cleanUp(s);
  }
});

test("picture sizes are read from WebP, PNG and JPEG headers", () => {
  const png = Buffer.alloc(24);
  png.writeUInt32BE(0x89504e47, 0);
  png.writeUInt32BE(640, 16);
  png.writeUInt32BE(480, 20);
  assert.deepEqual(imageSize(png), { width: 640, height: 480 });
  const webp = Buffer.alloc(30);
  webp.write("RIFF", 0, "latin1");
  webp.write("WEBPVP8X", 8, "latin1");
  webp.writeUIntLE(1919, 24, 3);
  webp.writeUIntLE(1079, 27, 3);
  assert.deepEqual(imageSize(webp), { width: 1920, height: 1080 });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x01, 0x90]);
  assert.deepEqual(imageSize(jpeg), { width: 400, height: 300 });
  assert.throws(() => imageSize(Buffer.from("GIF89a")), /not a WebP, PNG or JPEG/u);
});

test("GPT case 1: the private policy never enters the study, and verify.mjs fails if it is slipped in", async () => {
  const source = internalArchive();
  const inside = await setUp(source);
  const stray = await setUp(source);
  const later = await setUp(source);
  const leakText = "# Test package\n\nThanks to Alice.\n";
  // approved by its SHA-256 or not, a hand-written file is scanned like every other
  const authored = await setUp(source, readme(leakText));
  try {
    // kept inside the study folder, the policy is refused before anything is read from the archive
    const policyInPackage = join(inside.pkg, "publication.json");
    await writeFile(policyInPackage, await readFile(inside.policyPath));
    assert.match(await failure(run(process.execPath, [tool, "--policy", policyInPackage, "--source", inside.zipPath, "--package", inside.pkg, "--private-mapping", inside.privatePath])), /private policy is inside the study folder/u);
    assert.equal(await exists(join(inside.pkg, "evidence")), false);

    // a copy left in the study folder is a file no rule accounts for: the build stops and writes nothing
    await writeFile(join(stray.pkg, "publication.json"), await readFile(stray.policyPath));
    const refused = await failure(build(stray));
    assert.match(refused, /files in the study folder that no rule accounts for: publication\.json/u);
    assert.ok(!refused.includes("Alice"));
    assert.equal(await exists(join(stray.pkg, "evidence")), false);

    // copied in after the build, with SHA256SUMS rewritten to cover it, verify.mjs still fails it
    await build(later);
    await writeFile(join(later.pkg, "publication.json"), await readFile(later.policyPath));
    await rewriteSums(later.pkg);
    assert.match(await failure(verify(later)), /FAIL {2}layout: .*not accounted for: publication\.json/u);

    // removed text that reaches a hand-written file stops the build; the log names the rule, not the text
    await writeFile(join(authored.pkg, "README.md"), leakText);
    const leaked = await failure(build(authored));
    assert.match(leaked, /README\.md: forbid rule 1, a personal name, at character \d+/u);
    assert.match(leaked, /README\.md: redact rule 1\.1, text that redaction removes \(address\), at byte \d+/u);
    assert.ok(!leaked.includes("Alice"));
    assert.equal(await exists(join(authored.pkg, "evidence")), false);
  } finally {
    await cleanUp(inside, stray, later, authored);
  }
});

test("the private policy and the private mapping are refused inside the study folder or any Git working tree", async () => {
  const git = await setUp(internalArchive());
  const mapped = await setUp(internalArchive());
  try {
    await mkdir(join(git.dir, "private/.git"));
    assert.match(await failure(build(git)), /private policy is inside the Git working tree/u);
    const inPackage = { ...mapped, privatePath: join(mapped.pkg, "mapping.json") };
    assert.match(await failure(build(inPackage)), /private mapping is inside the study folder/u);
    assert.match(await failure(run(process.execPath, [tool, "--policy", mapped.policyPath, "--package", mapped.pkg, "--private-mapping", mapped.privatePath])), /usage: .*--source <internal\.zip>/u);
  } finally {
    await cleanUp(git, mapped);
  }
});

test("GPT-02: nothing is published without approval, and an approval of content that is not there fails", async () => {
  const source = internalArchive([{ name: "late.md", bytes: Buffer.from("# Added late\n") }]);
  const approvals = approvedContents(source).filter((h) => h !== sha256("# Added late\n"));
  const missing = await setUp(source, { approve: { note: "partial", sha256: approvals } });
  const stale = await setUp(internalArchive(), { approve: { note: "too many", sha256: [...approvedContents(internalArchive()), "ab".repeat(32)] } });
  const unsalted = await setUp(internalArchive(), { salt: "secret" });
  try {
    const out = await failure(build(missing));
    assert.match(out, /1 member\(s\) are neither approved nor withheld, and nothing is published without approval: M0006 late\.md/u);
    assert.equal(await exists(join(missing.pkg, "evidence")), false);
    // GEMINI-07: the refusal gives the entry's place in the policy, not its hash, even in a private log
    const staleOut = await failure(build(stale));
    assert.match(staleOut, /approve lists 1 content\(s\) the archive does not hold: approve\.sha256 entry 6/u);
    assert.doesNotMatch(staleOut, /abababab/u);
    assert.match(await failure(build(unsalted)), /needs salt: 64 random hex digits/u);
  } finally {
    await cleanUp(missing, stale, unsalted);
  }
});

test("withholding is by content: every copy of withheld bytes is withheld, and withholding wins over every other rule", async () => {
  const source = internalArchive([{ name: "notes/copy-of-handoff.md", bytes: handoff }]);
  const s = await setUp(source);
  const redactHeld = await setUp(source, { redact: [{ sha256: sha256(handoff), reason: "address", replace: [{ find: "internal", with: "x", count: 1 }] }] });
  const redactShot = await setUp(source, { redact: [{ sha256: sha256(shot), reason: "address", replace: [{ find: "RIFF", with: "x", count: 1 }] }] });
  const approveHeld = await setUp(source, { approve: { note: "all", sha256: [...approvedContents(source), sha256(handoff)] } });
  try {
    await build(s);
    const copy = (await mappingOf(s)).find((r) => r.internal_path === "notes/copy-of-handoff.md");
    assert.deepEqual([copy?.disposition, copy?.public_path, copy?.internal_sha256], ["withheld", "", ""]);
    // withheld by its bytes, and the public is not told which withheld members share them (GPT-R2-07)
    const withheldMd = await readFile(join(s.pkg, "evidence/WITHHELD.md"), "utf8");
    assert.match(withheldMd, /M0008 `notes\/copy-of-handoff\.md` · withheld · 不公开\n/u);
    assert.doesNotMatch(withheldMd, /same bytes as/u);
    assert.match(await failure(build(redactHeld)), /redact rule 1 names content that is also withheld; withholding wins/u);
    assert.match(await failure(build(redactShot)), /redact rule 1 names a screenshot/u);
    assert.match(await failure(build(approveHeld)), /approve lists content that is withheld \(M0004\)/u);
  } finally {
    await cleanUp(s, redactHeld, redactShot, approveHeld);
  }
});

test("GPT-04: the public mapping gives no hash or size of a removed original; the full mapping stays private behind a salted commitment", async () => {
  const s = await setUp(internalArchive(), { maskPaths: [{ match: ["history.zip!/handoff.md"], as: "handoff note", reason: "the file name is internal" }] });
  const unused = await setUp(internalArchive(), { maskPaths: [{ match: ["**/nothing.md"], as: "x", reason: "none" }] });
  const cited = await setUp(internalArchive([{ name: "audit.md", bytes: Buffer.from(`notes.md was ${sha256(notes).slice(0, 8)}… before review\n`) }]));
  try {
    await build(s);
    const mapping = await mappingOf(s);
    const notesRow = mapping.find((r) => r.id === "M0007");
    assert.deepEqual([notesRow?.disposition, notesRow?.internal_sha256, notesRow?.bytes], ["redacted", "", ""]);
    assert.deepEqual(mapping.filter((r) => r.internal_sha256 !== "").map((r) => [r.id, r.bytes !== ""]), [["M0002", true], ["M0005", true], ["M0006", true], ["M0008", true]]);
    // the hash of the original, the one that would confirm a guess at the removed name, is nowhere in the
    // study: the archive's own SHA-256 list names it, so that line is replaced with a notice
    const original = sha256(notes);
    for (const f of await filesUnder(s.pkg)) assert.ok(!(await readFile(join(s.pkg, f), "utf8")).includes(original.slice(0, 8)), `${f} holds the original's hash`);
    const list = mapping.find((r) => r.id === "M0001");
    assert.deepEqual([list?.disposition, list?.reason, list?.bytes], ["redacted", "original-hash", ""]);
    const lines = (await readFile(join(s.pkg, list?.public_path ?? ""), "utf8")).split("\n");
    assert.equal(lines.find((l) => l.endsWith("  notes.md")), "(SHA-256 not published: see evidence/WITHHELD.md)  notes.md");
    assert.equal(lines.find((l) => l.endsWith("  matrix.csv")), `${sha256(matrix)}  matrix.csv`);
    assert.match(await readFile(join(s.pkg, "evidence/WITHHELD.md"), "utf8"), /## SHA-256 of unpublished content hidden · 隐去未公开内容的 SHA-256[\s\S]*M0001 `SHA256SUMS\.txt` → \[evidence\/files\/[0-9a-f]{16}\.txt\]\(files\/[0-9a-f]{16}\.txt\) · 1 replacement/u);
    // a private path is shown under a neutral label
    assert.equal(mapping.find((r) => r.id === "M0004")?.internal_path, "[handoff note · M0004]");
    assert.ok(!(await readFile(join(s.pkg, "evidence/INDEX.md"), "utf8")).includes("handoff.md"));
    // the full mapping is written outside the study; its SHA-256 is the published commitment
    const full = await readFile(s.privatePath);
    const g0 = JSON.parse(await readFile(join(s.pkg, "verification/g0-integrity.json"), "utf8")) as { privateMapping: { sha256: string } };
    assert.equal(g0.privateMapping.sha256, sha256(full));
    const record = JSON.parse(full.toString("utf8")) as { salt: string; members: { id: string; sha256: string; path: string }[] };
    assert.equal(record.salt, "5a".repeat(32));
    assert.deepEqual([record.members[6]?.id, record.members[6]?.sha256, record.members[3]?.path], ["M0007", original, "history.zip!/handoff.md"]);
    await build(s, "--check");
    await writeFile(s.privatePath, Buffer.concat([full, Buffer.from(" ")]));
    assert.match(await failure(build(s, "--check")), /the private mapping differs from a fresh build/u);
    assert.match(await failure(build(unused)), /maskPaths rule "x" matches nothing/u);
    // a short citation of the original's hash is enough to confirm a guess: the gate stops it
    assert.match(await failure(build(cited)), /evidence\/files\/[0-9a-f]{16}\.md \(from M0002 audit\.md\): the SHA-256 of M0008, which is not published byte for byte, its first 8 hex digits, at character 13/u);
  } finally {
    await cleanUp(s, unused, cited);
  }
});

test("GPT case 2 and GPT-06: a listed file that is missing, or found only elsewhere, needs its own acknowledgement", async () => {
  const source = internalArchive([], `${"ab".repeat(32)}  ghost.md\n`);
  const plain = await setUp(source);
  const allowed = await setUp(source, { g0: { allowMissing: [{ list: "SHA256SUMS.txt", path: "ghost.md", reason: "removed before archiving" }] } });
  const unused = await setUp(internalArchive(), { g0: { allowMissing: [{ list: "SHA256SUMS.txt", path: "ghost.md", reason: "removed before archiving" }] } });
  // the top-level list also names the handoff note, by its path inside history.zip
  const movedSource = internalArchive([], `${sha256(handoff)}  handoff.md\n`);
  const moved = await setUp(movedSource);
  const acknowledged = await setUp(movedSource, { g0: { moved: [{ list: "SHA256SUMS.txt", base: "history.zip!/", reason: "written before the handoff note moved into history.zip" }] } });
  const staleMove = await setUp(internalArchive(), { g0: { moved: [{ list: "SHA256SUMS.txt", base: "history.zip!/", reason: "none" }] } });
  try {
    assert.match(await failure(build(plain)), /PUB-G0: M0001 SHA256SUMS\.txt: 0 listed hashes do not match \(\); 1 listed files are not in the archive \(ghost\.md\)/u);
    assert.equal(await exists(join(plain.pkg, "evidence")), false);
    await build(allowed);
    const g0 = JSON.parse(await readFile(join(allowed.pkg, "verification/g0-integrity.json"), "utf8")) as { sha256Lists: { missingAllowed: unknown[] }[] };
    assert.deepEqual(g0.sha256Lists[0]?.missingAllowed, [{ path: "ghost.md", reason: "removed before archiving" }]);
    assert.match(await failure(build(unused)), /g0\.allowMissing names SHA256SUMS\.txt → ghost\.md, which is not missing/u);

    assert.match(await failure(build(moved)), /1 listed files are not in the archive \(handoff\.md\)/u);
    await build(acknowledged);
    const record = JSON.parse(await readFile(join(acknowledged.pkg, "verification/g0-integrity.json"), "utf8")) as { sha256Lists: { matchElsewhere: number; elsewhere: unknown; movedBase: string; movedReason: string }[] };
    assert.deepEqual(record.sha256Lists[0], { ...record.sha256Lists[0], matchElsewhere: 1, elsewhere: [{ listed: "handoff.md", foundAt: "history.zip!/handoff.md" }], movedBase: "history.zip!/", movedReason: "written before the handoff note moved into history.zip" });
    assert.match(await failure(build(staleMove)), /g0\.moved names SHA256SUMS\.txt with base "history\.zip!\/", which resolves no listed file/u);
  } finally {
    await cleanUp(plain, allowed, unused, moved, acknowledged, staleMove);
  }
});

test("GPT case 3: verify.mjs recounts every figure, so rewritten totals fail even with SHA256SUMS rewritten", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    const path = join(s.pkg, "data/stats.json");
    const doc = JSON.parse(await readFile(path, "utf8")) as { sessions: number; replies: number };
    doc.sessions += 7;
    doc.replies += 7;
    await writeFile(path, `${JSON.stringify(doc, null, 2)}\n`);
    await rewriteSums(s.pkg);
    const out = await failure(verify(s));
    assert.match(out, /PASS {2}SHA256SUMS/u);
    assert.match(out, /FAIL {2}statistics: [\s\S]*data\/stats\.json sessions: expected 3, found 10[\s\S]*data\/stats\.json replies: expected 4, found 11/u);
  } finally {
    await cleanUp(s);
  }
});

test("GPT-07: every figure of the study's own statistics file is recounted or declared, and the matrix meets the contract", async () => {
  const undeclared = await setUp(internalArchive(), { study: { ...(policy(internalArchive()).study as Record<string, unknown>), notRecounted: {} } });
  const wrongContract = await setUp(internalArchive(), { study: { ...(policy(internalArchive()).study as Record<string, unknown>), contract: { replies: 5, sessions: 3, perGroup: { XA: 2, XB: 2 }, values: { check: ["usable", "none"] } } } });
  const matrixEdit = await setUp(internalArchive());
  try {
    assert.match(await failure(build(undeclared)), /baseline: a figure that is neither recounted nor declared in study\.notRecounted with a reason/u);
    const broken = await failure(build(wrongContract));
    assert.match(broken, /the matrix has 4 replies, the contract says 5/u);
    assert.match(broken, /check holds "limited", outside the contract's values/u);

    // a row added to the published matrix, with SHA256SUMS rewritten: the contract and the recount both fail
    await build(matrixEdit);
    const row = (await mappingOf(matrixEdit)).find((r) => r.internal_path === "matrix.csv");
    const path = join(matrixEdit.pkg, row?.public_path ?? "");
    await writeFile(path, `${await readFile(path, "utf8")}XB,3,1,1,usable,,\n`);
    await rewriteSums(matrixEdit.pkg);
    const out = await failure(verify(matrixEdit));
    assert.match(out, /FAIL {2}MAPPING\.csv: [\s\S]*does not have the SHA-256 the row gives/u);
    assert.match(out, /FAIL {2}statistics: [\s\S]*contract: the matrix has 5 replies, the contract says 4/u);
  } finally {
    await cleanUp(undeclared, wrongContract, matrixEdit);
  }
});

test("GPT-07: the CSV reader and the statistics refuse what they cannot read one way", () => {
  assert.throws(() => V.parseCsv('a,b\n1,x"y\n'), /line 2: a quote inside an unquoted field/u);
  assert.throws(() => V.parseCsv('a,b\n1,"open\n'), /a quoted field is never closed/u);
  assert.throws(() => V.parseCsv('a,b\n1,"x"y\n'), /line 2: text after a closing quote/u);
  assert.throws(() => V.csvObjects("a,a\n1,2\n"), /the column "a" appears twice/u);
  assert.throws(() => V.csvObjects("a,b\n1\n"), /record 2 has 1 fields, the header has 2/u);
  assert.deepEqual(V.csvObjects('\uFEFF"a","b"\r\n"1","x, ""y"""\r\n'), [{ a: "1", b: 'x, "y"' }]);

  const rows = V.csvObjects(matrix);
  const defs = {
    group: "group", case: "case", turn: "turn", id: ["group", "case", "turn"], groupOrder: ["XA", "XB"],
    measures: { asks: { column: "asks" }, usable: { column: "check", equals: "usable" }, first: { firstTurn: { cases: [1], column: "asks" } } },
    views: {
      byCase: { tally: "check", by: ["case", "group"] },
      strata: { strata: { one: { cases: ["1"] }, two: { cases: ["2"] } }, groups: ["XB"], measures: ["replies", "usable"] },
      sensitivity: { series: { main: { measure: "usable" }, relaxed: { measure: "usable", set: { "XB-1-1": { usable: 1 } }, basis: { reason: "a looser reading", evidence: ["XB-1-1"] } }, local: { flip: { group: "XA", measures: ["usable", "asks"], set: { "XA-1-1": { usable: 0 } }, basis: { reason: "a stricter reading", evidence: ["XA-1-1"] } } } } },
    },
  };
  const counted = V.computeStats(rows, defs);
  assert.deepEqual(counted.totals, { XA: { replies: 2, asks: 1, usable: 1, first: 1 }, XB: { replies: 2, asks: 2, usable: 1, first: 1 } });
  assert.deepEqual(counted.views, {
    byCase: { 1: { XA: { usable: 1, none: 1 }, XB: { limited: 1 } }, 2: { XB: { usable: 1 } } },
    strata: { one: { cases: ["1"], XB: { replies: 1, usable: 0 } }, two: { cases: ["2"], XB: { replies: 1, usable: 1 } } },
    sensitivity: { main: [1, 1], relaxed: [1, 2], local: { flip: { usable: 0, asks: 1 } } },
  });
  assert.throws(() => V.computeStats(V.csvObjects(`${matrix}XC,1,1,1,none,,\n`), defs), /a row of group "XC", which groupOrder does not name/u);
  assert.throws(() => V.computeStats(V.csvObjects(matrix.replace("XA,1,2,0,none", "XA,1,2,,none")), defs), /asks holds "", not 0 or 1 \(a blank is allowed only where the measure says allowEmpty\)/u);
  assert.equal(V.computeStats(V.csvObjects(matrix.replace("XA,1,2,0,none", "XA,1,2,,none")), { ...defs, measures: { ...defs.measures, asks: { column: "asks", allowEmpty: true } } }).totals.XA?.asks, 1);
  assert.throws(() => V.computeStats(V.csvObjects(`${matrix}XA,1,2,1,none,,\n`), defs), /two rows of the matrix are both reply XA-1-2/u);
  assert.throws(() => V.computeStats(rows, { ...defs, views: { bad: { series: { x: { measure: "usable", set: { "XZ-9-9": { usable: 1 } } } } } } }), /changes reply XZ-9-9, which the matrix does not have/u);
  assert.throws(() => V.computeStats(rows, { ...defs, measures: { gone: { column: "missing" } } }), /measure gone names the column "missing", which the matrix does not have/u);
});

test("verify.mjs and --check catch a changed count; a rewritten reply ledger or mapping fails too", async () => {
  const counts = await setUp(internalArchive());
  const ledger = await setUp(internalArchive());
  const map = await setUp(internalArchive());
  try {
    await build(counts);
    await writeFile(join(counts.pkg, "data/stats.json"), (await readFile(join(counts.pkg, "data/stats.json"), "utf8")).replace('"usable": 1', '"usable": 2'));
    assert.match(await failure(verify(counts)), /FAIL {2}statistics: [\s\S]*data\/stats\.json totals\.XA\.usable: expected 1, found 2/u);
    assert.match(await failure(build(counts, "--check")), /differs from a fresh build: data\/stats\.json/u);

    await build(ledger);
    const path = join(ledger.pkg, "data/replies.json");
    await writeFile(path, (await readFile(path, "utf8")).replace('"XB-2-1",\n      "screenshots": [\n        "evidence/screenshots/XA/c1-R1.webp"\n      ]', '"XB-2-1",\n      "screenshots": []'));
    await rewriteSums(ledger.pkg);
    assert.match(await failure(verify(ledger)), /FAIL {2}replies: [\s\S]*data\/replies\.json replies\.3\.screenshots/u);

    await build(map);
    await editMapping(map, (lines) => lines.map((l) => l.replace("M0002,", "M0001,").replace(",container,", ",archived,")));
    const out = await failure(verify(map));
    assert.match(out, /FAIL {2}MAPPING\.csv: [\s\S]*id repeats: M0001[\s\S]*M0003: unknown disposition "archived"/u);
    await editMapping(map, (lines) => lines.map((l) => (l.startsWith("M0001,") ? l : l.replace(/^M0001,/u, "M0002,"))));
  } finally {
    await cleanUp(counts, ledger, map);
  }
});

test("GPT-08: a screenshot shown under another reply's group or case must be declared, and an unused declaration fails", async () => {
  const study = policy(internalArchive()).study as { replies: Record<string, unknown> };
  const undeclared = await setUp(internalArchive(), { study: { ...study, replies: { ...study.replies, crossLinks: {} } } });
  const extra = await setUp(internalArchive(), { study: { ...study, replies: { ...study.replies, crossLinks: { ...(study.replies.crossLinks as object), "XA-1-2": { "evidence/screenshots/XA/c1-R1.webp": { reason: "no such link", internal: "copy/R1.webp", sha256: sha256(shot) } } } } } });
  try {
    assert.match(await failure(build(undeclared)), /replies: XB-2-1 shows evidence\/screenshots\/XA\/c1-R1\.webp, filed under group XA case 1; declare it in study\.replies\.crossLinks with reason, internal and sha256/u);
    assert.match(await failure(build(extra)), /crossLinks declares XA-1-2 → evidence\/screenshots\/XA\/c1-R1\.webp, which the replies do not need/u);
  } finally {
    await cleanUp(undeclared, extra);
  }
});

test("only the digest kept outside the study ties it to the approved release", async () => {
  const s = await setUp(internalArchive());
  try {
    const approved = digestOf((await build(s)).stdout);
    // a hand-written file changed and SHA256SUMS rewritten: the study still agrees with itself…
    await writeFile(join(s.pkg, "README.md"), "# Test package\n\nA quiet change.\n");
    await rewriteSums(s.pkg);
    assert.match((await verify(s)).stdout, /Every check passed\./u);
    // …but it is no longer the approved release, for verify.mjs, the builder and the website alike
    assert.match(await failure(verify(s, "--expect", approved)), /FAIL {2}release: SHA256SUMS has SHA-256 [0-9a-f]{64}, not the value given with --expect \([0-9a-f]{64}\)/u);
    assert.match(await failure(build(s, "--check", "--expect", approved)), /the hand-written README\.md is not the approved version/u);
    await assert.rejects(loadEvidencePackage(s.dir, "research-999", approved), /not the [0-9a-f]{64} of the release record/u);
  } finally {
    await cleanUp(s);
  }
});

test("the website loader checks every byte, refuses unlisted files and symbolic links, and writes only real dates", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    await loadEvidencePackage(s.dir, "research-999");
    await writeFile(join(s.pkg, "README.md"), "# Test package, changed\n");
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /README\.md does not have the SHA-256 SHA256SUMS lists/u);
    await rewriteSums(s.pkg);
    await writeFile(join(s.pkg, "extra.md"), "# not listed\n");
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /files SHA256SUMS does not list: extra\.md/u);
    await rm(join(s.pkg, "extra.md"));
    const sums = await readFile(join(s.pkg, "SHA256SUMS"), "utf8");
    await writeFile(join(s.pkg, "SHA256SUMS"), `${sums}${"0".repeat(64)}  ../outside.md\n`);
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /SHA256SUMS: bad line/u);
    await writeFile(join(s.pkg, "SHA256SUMS"), sums);
    await symlink(join(s.dir, "internal.zip"), join(s.pkg, "evidence/link.zip"));
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /evidence\/link\.zip is a symbolic link/u);
    assert.match(await failure(verify(s)), /FAIL {2}layout: [^\n]*symbolic links: evidence\/link\.zip/u);
    assert.match(await failure(build(s)), /symbolic links in the study folder: evidence\/link\.zip/u);
    assert.deepEqual(["2026-02-28", "2026-02-30", "1979-12-31", "2026-1-5"].map(isZipDate), [true, false, false, false]);
    assert.throws(() => writeZip([{ name: "a", bytes: Buffer.from("x") }], "2026-02-30"), /not a real date/u);
    assert.throws(() => writeZip([{ name: "a", bytes: Buffer.from("x") }, { name: "a", bytes: Buffer.from("y") }], "2026-02-28"), /two entries share a name/u);
  } finally {
    await cleanUp(s);
  }
});

test("a checkout that converts line endings is caught, and verify.mjs says why", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    await writeFile(join(s.pkg, "README.md"), "# Test package\r\n");
    assert.match(await failure(verify(s)), /FAIL {2}SHA256SUMS: [^\n]*not as listed: README\.md\. Line endings were converted/u);
  } finally {
    await cleanUp(s);
  }
});

test("a forbidden pattern no rule removes stops the build, nothing is written, and the log does not repeat it", async () => {
  const s = await setUp(internalArchive([{ name: "review.md", bytes: Buffer.from("See https://chatgpt.com/c/abc123 for the chat.\n") }]));
  const count = await setUp(internalArchive(), { redact: [{ sha256: sha256(notes), reason: "address", replace: [{ find: "Alice", with: "[name removed]", count: 2 }] }] });
  try {
    const out = await failure(build(s));
    assert.match(out, /evidence\/files\/[0-9a-f]{16}\.md \(from M0008 review\.md\): forbid rule 2, a private conversation link, at character 12/u);
    assert.ok(!out.includes("abc123"));
    assert.equal(await exists(join(s.pkg, "evidence")), false);
    const wrongCount = await failure(build(count));
    assert.match(wrongCount, /redact rule 1\.1 \(address\) for M0007 notes\.md: found 1 times, the policy expects 2/u);
    assert.ok(!wrongCount.includes("Alice"));
  } finally {
    await cleanUp(s, count);
  }
});

/** a PNG of the given chunks, each with its length and a correct CRC-32 */
function pngOf(chunks: [string, Buffer][]): Buffer {
  const parts = chunks.map(([type, data]) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zipModule.crc32(body));
    return Buffer.concat([head, body, crc]);
  });
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...parts]);
}
/** a WebP with more chunks appended, its RIFF size kept honest */
function webpWith(webp: Buffer, more: Buffer): Buffer {
  const out = Buffer.concat([webp, more]);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}

test("a picture with metadata, or a file of an unknown kind, is not published", async () => {
  const png = pngOf([["IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])], ["tEXt", Buffer.from("Author\0someone")], ["IDAT", deflateSync(Buffer.from([0, 200, 210, 235]))], ["IEND", Buffer.alloc(0)]]);
  const exif = webpWith(shot, Buffer.concat([Buffer.from("EXIF", "latin1"), Buffer.from([0, 0, 0, 0])]));
  const s = await setUp(internalArchive([
    { name: "figure.png", bytes: png },
    { name: "shots/extra.webp", bytes: exif },
    { name: "slides.pdf", bytes: Buffer.from("%PDF-1.4") },
  ]));
  try {
    const out = await failure(build(s));
    assert.match(out, /\(from M0003 figure\.png\): picture parts outside the minimal set \(PNG chunk "tEXt"\)/u);
    assert.match(out, /\(from M0009 shots\/extra\.webp\): picture parts outside the minimal set \(WebP chunk "EXIF"\)/u);
    assert.match(out, /\(from M0010 slides\.pdf\): neither text nor a WebP, PNG or JPEG picture/u);
    assert.equal(await exists(join(s.pkg, "evidence")), false);
  } finally {
    await cleanUp(s);
  }
});

test("the builder refuses a different source, a wrong listed hash, or a rule that matches nothing", async () => {
  const source = internalArchive();
  const other = await setUp(source, { source: { file: "internal.zip", sha256: "0".repeat(64), bytes: source.length } });
  const stale = await setUp(source, { withhold: [{ match: ["**/handoff.md"], reason: "handoff" }, { match: ["**/gone.md"], reason: "handoff" }] });
  const tampered = internalArchive().toString("latin1").replace("XA,1,2,0,none", "XA,1,2,1,none");
  const sums = await setUp(Buffer.from(tampered, "latin1"), { approve: { note: "none", sha256: [] } });
  const typo = await setUp(source, { withold: [] });
  try {
    assert.match(await failure(build(other)), /not the one the policy names/u);
    assert.match(await failure(build(stale)), /withhold rule matches nothing: \*\*\/gone\.md/u);
    // the changed byte breaks the member's CRC-32 before the SHA-256 list is even read
    assert.match(await failure(build(sums)), /CRC|PUB-G0/u);
    assert.match(await failure(build(typo)), /fields the build does not know: withold/u);
  } finally {
    await cleanUp(other, stale, sums, typo);
  }
});

/** a ZIP written by hand, so that it can lie: about sizes, about names, about what its headers say */
function rawZip(entries: { name: string | Buffer; data: Buffer; method: number; size: number; crc: number; localName?: string; flags?: number; local?: Partial<{ method: number; crc: number; csize: number; size: number }> }[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.isBuffer(e.name) ? e.name : Buffer.from(e.name);
    const localName = e.localName === undefined ? name : Buffer.from(e.localName);
    const flags = e.flags ?? 0x800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(e.local?.method ?? e.method, 8);
    local.writeUInt32LE(e.local?.crc ?? e.crc, 14);
    local.writeUInt32LE(e.local?.csize ?? e.data.length, 18);
    local.writeUInt32LE(e.local?.size ?? e.size, 22);
    local.writeUInt16LE(localName.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(flags, 8);
    head.writeUInt16LE(e.method, 10);
    head.writeUInt32LE(e.crc, 16);
    head.writeUInt32LE(e.data.length, 20);
    head.writeUInt32LE(e.size, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    parts.push(local, localName, e.data);
    central.push(head, name);
    offset += 30 + localName.length + e.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

test("the ZIP reader refuses bombs, lying headers, unsafe, repeated or non-UTF-8 names, and deep nesting", () => {
  const small = Buffer.from("hello");
  const stored = (name: string | Buffer, extra: Partial<{ localName: string; flags: number }> = {}) => ({ name, data: small, method: 0, size: small.length, crc: zipModule.crc32(small), ...extra });
  const zeros = Buffer.alloc(1_000_000);
  const bomb = rawZip([{ name: "big.txt", data: deflateRawSync(zeros), method: 8, size: 100, crc: zipModule.crc32(zeros.subarray(0, 100)) }]);
  assert.throws(() => zip.readZipDeep(bomb), /big\.txt inflates past its declared 100 bytes/u);
  const huge = rawZip([{ name: "huge.txt", data: deflateRawSync(small), method: 8, size: 300 * 2 ** 20, crc: 0 }]);
  assert.throws(() => zip.readZipDeep(huge), /huge\.txt declares \d+ bytes, over the limit/u);
  assert.throws(() => zip.readZipDeep(rawZip([stored("a.md"), stored("a.md")])), /two members are both named a\.md/u);
  for (const name of ["a/../b.md", "/etc/passwd", "C:/x.md", "a\\b.md", "x!/y.md", "a\u0000b.md"]) {
    assert.throws(() => zip.readZipDeep(rawZip([stored(name)])), /unsafe member name/u, name);
  }
  assert.throws(() => zip.readZipDeep(rawZip([stored("a.md", { localName: "b.md" })])), /local header of a\.md names another file/u);
  // "你好.md" in GBK, without the UTF-8 flag: read as UTF-8 it would be other text on every machine
  const gbk = Buffer.from([0xc4, 0xe3, 0xba, 0xc3, 0x2e, 0x6d, 0x64]);
  assert.throws(() => zip.readZipDeep(rawZip([stored(gbk, { flags: 0 })])), /member 1 has a name that is not valid UTF-8 \(the entry does not set the UTF-8 flag/u);
  assert.equal(zip.readZipDeep(rawZip([stored(Buffer.from("说明.md"), { flags: 0 })]))[0]?.path, "说明.md");
  let nested = zip.writeZip([{ name: "leaf.md", bytes: small }]);
  for (let depth = 0; depth < 6; depth += 1) nested = zip.writeZip([{ name: `level${depth}.zip`, bytes: nested }]);
  assert.throws(() => zip.readZipDeep(nested), /nested more than 4 deep/u);
});

// ---------------------------------------------------------------------------------------------
// GPT's second review (2026-12-11) found eight ways around the round-2 pipeline, GPT-R2-01 to GPT-R2-08,
// and asked for deterministic G0 moves and separate pre- and post-release checks. Each test below first
// reproduced the defect on the round-2 code (it failed there) and now keeps the fix.

const studyOf = (): Record<string, unknown> => policy(internalArchive()).study as Record<string, unknown>;
const repliesOf = (): Record<string, unknown> => studyOf().replies as Record<string, unknown>;

test("GPT-R2-01: a private file that is a symbolic or hard link, or a study folder reached through a link, is refused before anything is written", async () => {
  const sym = await setUp(internalArchive());
  const hard = await setUp(internalArchive());
  const same = await setUp(internalArchive());
  const linked = await setUp(internalArchive());
  const ancestor = await setUp(internalArchive());
  try {
    // the private mapping is a link to the study's README: written through it, the salt would be published
    await symlink(join(sym.pkg, "README.md"), sym.privatePath);
    assert.match(await failure(build(sym)), /private mapping [^\n]*symbolic link/u);
    assert.equal(await readFile(join(sym.pkg, "README.md"), "utf8"), "# Test package\n");
    assert.equal(await exists(join(sym.pkg, "evidence")), false);
    // a hard link is the README under the private name
    await link(join(hard.pkg, "README.md"), hard.privatePath);
    assert.match(await failure(build(hard)), /private mapping [^\n]*hard link/u);
    assert.equal(await readFile(join(hard.pkg, "README.md"), "utf8"), "# Test package\n");
    // the private mapping may not be the policy itself
    const policyBefore = await readFile(same.policyPath);
    assert.match(await failure(run(process.execPath, [tool, "--policy", same.policyPath, "--source", same.zipPath, "--package", same.pkg, "--private-mapping", same.policyPath])), /private mapping [^\n]*same file as the private policy/u);
    assert.deepEqual(await readFile(same.policyPath), policyBefore);
    // the study folder itself is a link to a folder elsewhere
    const real = join(linked.dir, "elsewhere");
    await rename(linked.pkg, real);
    await symlink(real, linked.pkg);
    assert.match(await failure(build(linked)), /study folder [^\n]*symbolic link/u);
    assert.equal(await exists(join(real, "evidence")), false);
    // a folder between the repository root and the study is a link out of the repository
    const repo = join(ancestor.dir, "repo");
    await mkdir(join(repo, ".git"), { recursive: true });
    await mkdir(join(ancestor.dir, "outside/evidence"), { recursive: true });
    await rename(ancestor.pkg, join(ancestor.dir, "outside/evidence/research-999"));
    await symlink(join(ancestor.dir, "outside"), join(repo, "archive"));
    const through = await failure(run(process.execPath, [tool, "--policy", ancestor.policyPath, "--source", ancestor.zipPath, "--package", join(repo, "archive/evidence/research-999"), "--private-mapping", ancestor.privatePath]));
    assert.match(through, /archive is a symbolic link/u);
    assert.equal(await exists(join(ancestor.dir, "outside/evidence/research-999/evidence")), false);
  } finally {
    await cleanUp(sym, hard, same, linked, ancestor);
  }
});

test("GPT-R2-02: the salt or a private scan pattern in a hand-written file, or an unknown field in the public settings, stops the build", async () => {
  const saltedText = `# Test package\n\n${"5a".repeat(32)}\n`;
  const patternText = "# Test package\n\nscan: \\bQuillmoor\\b\n";
  // both hand-written files are approved by their SHA-256: the gate still stops them
  const salted = await setUp(internalArchive(), readme(saltedText));
  const pattern = await setUp(internalArchive(), { forbid: [...(policy(internalArchive()).forbid as unknown[]), { pattern: "\\bQuillmoor\\b", why: "a made-up place name" }], ...readme(patternText) });
  const statistics = studyOf().statistics as Record<string, unknown>;
  const nested = await setUp(internalArchive(), { study: { ...studyOf(), statistics: { ...statistics, note: "an internal remark" } } });
  try {
    await writeFile(join(salted.pkg, "README.md"), saltedText);
    const out = await failure(build(salted));
    assert.match(out, /README\.md: the policy's salt/u);
    assert.ok(!out.includes("5a".repeat(32)));
    assert.equal(await exists(join(salted.pkg, "evidence")), false);
    // a pattern written out is not matched by itself (\bQuillmoor\b does not match "\bQuillmoor\b"), yet it names the private word
    await writeFile(join(pattern.pkg, "README.md"), patternText);
    assert.match(await failure(build(pattern)), /README\.md: the pattern of forbid rule 3, a private scan pattern, written out/u);
    // the public settings are written from a closed schema: an unknown field anywhere stops the build
    assert.match(await failure(build(nested)), /study\.statistics\.note is not a field the public settings know/u);
  } finally {
    await cleanUp(salted, pattern, nested);
  }
});

test("GPT-R2-03: the study's statistics file must hold every field the contract freezes, and only those", async () => {
  const expected = { sessions: 3, replies: 4, totals: { XA: { replies: 2 } }, views: { checks: { XA: { usable: 1 } } } };
  const fields = ["sessions", "replies", "totals", "checks", "baseline"];
  // an empty file is not an empty list of problems
  assert.ok(V.statsFileProblems(expected, {}, { baseline: "a label" }, fields).some((p) => /totals: the contract requires this field/u.test(p)));
  assert.ok(V.statsFileProblems(expected, {}, {}).some((p) => /no list of the fields/u.test(p)));
  const s = await setUp(internalArchive([], "", matrix, { baseline: "frozen earlier" }), { study: { ...studyOf(), contract: { ...(studyOf().contract as object), statsFields: fields } } });
  try {
    const out = await failure(build(s));
    assert.match(out, /sessions: the contract requires this field, and the study's file does not hold it/u);
    assert.match(out, /totals: the contract requires this field/u);
  } finally {
    await cleanUp(s);
  }
});

test("GPT-R2-04: the website's ZIP is made from the bytes the loader checked, never from the disk afterwards", async () => {
  const s = await setUp(internalArchive());
  try {
    const digest = digestOf((await build(s)).stdout);
    const loaded = await loadEvidencePackage(s.dir, "research-999", digest);
    const first = evidencePackageZip(loaded);
    await writeFile(join(s.pkg, "README.md"), "# Test package, changed after loading\n");
    const later = evidencePackageZip(loaded);
    assert.equal(later.sha256, first.sha256);
    const readme = zip.readZipDeep(later.bytes).find((m) => m.path === "research-999/README.md");
    assert.equal(readme?.bytes.toString("utf8"), "# Test package\n");
  } finally {
    await cleanUp(s);
  }
});

test("GPT-R2-05: the loader refuses a package reached through a symbolic link anywhere below the repository root", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    await symlink(s.pkg, join(s.dir, "archive/evidence/alias"));
    await assert.rejects(loadEvidencePackage(s.dir, "alias"), /archive\/evidence\/alias is a symbolic link/u);
  } finally {
    await cleanUp(s);
  }
});

test("GPT-R2-06: a screenshot is a picture filed under its own reply, or an exception bound to the reply's file and bytes", async () => {
  const text = matrix.replace("shots/A/case01/R1__capture.webp,history", "notes.md,top").replace("copy/R1.webp,top", "notes.md,top");
  const nonImage = await setUp(internalArchive([], "", text), { study: { ...studyOf(), replies: { ...repliesOf(), crossLinks: {} } } });
  const reasonOnly = await setUp(internalArchive(), { study: { ...studyOf(), replies: { ...repliesOf(), crossLinks: { "XB-2-1": { "evidence/screenshots/XA/c1-R1.webp": "the same capture was saved again for this reply" } } } } });
  try {
    assert.match(await failure(build(nonImage)), /replies: XA-1-1 shows notes\.md as a screenshot, but it is not a picture filed under evidence\/screenshots/u);
    assert.match(await failure(build(reasonOnly)), /crossLinks: XB-2-1 → evidence\/screenshots\/XA\/c1-R1\.webp needs reason, internal and sha256/u);
  } finally {
    await cleanUp(nonImage, reasonOnly);
  }
});

test("GPT-R2-07: a picture with bytes past its end is refused, and no unpublished original's size or copies are given", async () => {
  const trailing = Buffer.concat([shot, Buffer.from("ABCDEFG")]);
  const s = await setUp(internalArchive([{ name: "shots/extra.webp", bytes: trailing }]));
  const ok = await setUp(internalArchive([{ name: "notes/copy-of-handoff.md", bytes: handoff }]));
  try {
    assert.match(await failure(build(s)), /\(from M\d+ shots\/extra\.webp\): [^\n]*bytes past the end of the picture/u);
    await build(ok);
    for (const r of await mappingOf(ok)) if (r.internal_sha256 === "") assert.equal(r.bytes, "", `${r.id} (${r.disposition}) gives its size`);
    assert.doesNotMatch(await readFile(join(ok.pkg, "evidence/WITHHELD.md"), "utf8"), /same bytes as/u);
  } finally {
    await cleanUp(s, ok);
  }
});

test("GPT-R2-08: a scenario's override must change what the scenario counts, name its basis, and never touch the main scenario", () => {
  const rows = V.csvObjects(matrix);
  const base = { group: "group", case: "case", turn: "turn", id: ["group", "case", "turn"], groupOrder: ["XA", "XB"], measures: { asks: { column: "asks" }, usable: { column: "check", equals: "usable" } } };
  const series = (s: unknown): unknown => ({ ...base, views: { sens: { series: s } } });
  const basis = { reason: "the coder's alternative reading", evidence: ["XB-1-1"] };
  // counts only XA's usable, yet changes XB's asks: an override that cannot change anything
  assert.throws(() => V.computeStats(rows, series({ x: { group: "XA", measures: ["usable"], set: { "XB-1-1": { asks: 0 } }, basis } })), /sens\.x changes XB-1-1 asks, which the scenario does not count/u);
  // sets a value the matrix already holds
  assert.throws(() => V.computeStats(rows, series({ x: { measure: "usable", set: { "XA-1-1": { usable: 1 } }, basis: { ...basis, evidence: ["XA-1-1"] } } })), /sens\.x sets XA-1-1 usable to 1, which the matrix already holds/u);
  // no basis, or a basis that does not name the reply
  assert.throws(() => V.computeStats(rows, series({ x: { measure: "usable", set: { "XB-1-1": { usable: 1 } } } })), /sens\.x overrides the matrix without a basis/u);
  assert.throws(() => V.computeStats(rows, series({ x: { measure: "usable", set: { "XB-1-1": { usable: 1 } }, basis: { reason: "r", evidence: ["XA-1-1"] } } })), /sens\.x: basis\.evidence does not name XB-1-1/u);
  // the main scenario is the matrix as coded
  assert.throws(() => V.computeStats(rows, series({ main: { measure: "usable", set: { "XB-1-1": { usable: 1 } }, basis } })), /sens\.main: the main scenario may not override the matrix/u);
  assert.deepEqual(V.computeStats(rows, series({ main: { measure: "usable" }, x: { measure: "usable", set: { "XB-1-1": { usable: 1 } }, basis } })).views, { sens: { main: [1, 1], x: [1, 2] } });
});

test("GPT-06, second round: a moved list resolves each path at one declared base, never by matching content", async () => {
  const contentOnly = await setUp(internalArchive([], `${sha256(handoff)}  old/handoff.md\n`), { g0: { moved: [{ list: "SHA256SUMS.txt", base: "history.zip!/", reason: "written inside history.zip" }] } });
  const based = await setUp(internalArchive([], `${sha256(handoff)}  handoff.md\n`), { g0: { moved: [{ list: "SHA256SUMS.txt", base: "history.zip!/", reason: "written inside history.zip" }] } });
  try {
    assert.match(await failure(build(contentOnly)), /1 listed files are not in the archive \(old\/handoff\.md\)/u);
    await build(based);
    const g0 = JSON.parse(await readFile(join(based.pkg, "verification/g0-integrity.json"), "utf8")) as { sha256Lists: { elsewhere: unknown; movedBase: string }[] };
    assert.deepEqual([g0.sha256Lists[0]?.elsewhere, g0.sha256Lists[0]?.movedBase], [[{ listed: "handoff.md", foundAt: "history.zip!/handoff.md" }], "history.zip!/"]);
  } finally {
    await cleanUp(contentOnly, based);
  }
});

test("PUB-G7 in two parts: the candidate ZIP before release and the downloaded asset after it, each against the release record", async () => {
  const s = await setUp(internalArchive());
  const releaseTool = join(repository, "tools/archive-evidence/release-check.mjs");
  try {
    const digest = digestOf((await build(s)).stdout);
    const zipPath = join(s.dir, "research-999.zip");
    const packed = await run(process.execPath, [releaseTool, "pack", "--study", s.pkg, "--name", "research-999", "--date", "2026-01-02", "--out", zipPath]);
    const bytes = await readFile(zipPath);
    assert.match(packed.stdout, new RegExp(`ZIP SHA-256 ${sha256(bytes)}`, "u"));
    // the release tool and the website write the same bytes for the same study
    assert.ok(bytes.equals(evidencePackageZip(await loadEvidencePackage(s.dir, "research-999", digest)).bytes));
    const record = { study: "research-999", version: "test", tag: "research-999-test", commit: null, sums_sha256: digest, zip_name: "research-999.zip", zip_sha256: sha256(bytes), zip_bytes: bytes.length, verifier_sha256: sha256(trustedVerifier), released: null, status: "candidate" };
    const recordPath = join(s.dir, "release.json");
    await writeFile(recordPath, JSON.stringify(record));
    assert.match((await run(process.execPath, [releaseTool, "pre", "--zip", zipPath, "--record", recordPath, "--study", s.pkg])).stdout, /G7-pre PASS/u);
    // the record of a published release must name its commit and date; a candidate record is not one
    assert.match(await failure(run(process.execPath, [releaseTool, "post", "--zip", zipPath, "--record", recordPath])), /post: the release record needs commit/u);
    await writeFile(recordPath, JSON.stringify({ ...record, commit: "c".repeat(40), released: "2026-01-03", status: "current" }));
    assert.match((await run(process.execPath, [releaseTool, "post", "--zip", zipPath, "--record", recordPath])).stdout, /G7-post PASS/u);
    // a downloaded asset that is not the recorded one
    const other = Buffer.from(bytes);
    other[other.length - 30] = (other[other.length - 30] ?? 0) ^ 1;
    await writeFile(zipPath, other);
    assert.match(await failure(run(process.execPath, [releaseTool, "post", "--zip", zipPath, "--record", recordPath])), /the ZIP has SHA-256 [0-9a-f]{64}, the release record says/u);
  } finally {
    await cleanUp(s);
  }
});

/** real 1×1 PNG and JPEG files written by Pillow */
const pillowPng = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c633871e9350004eb0286aa83a77a0000000049454e44ae426082", "hex");
const pillowJpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffdb00430006040506050406060506070706080a100a0a09090a140e0f0c1017141818171416161a1d251f1a1b231c1616202c20232627292a29191f2d302d283025282928ffdb0043010707070a080a130a0a13281a161a2828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828ffc00011080001000103012200021101031101ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffc4001f0100030101010101010101010000000000000102030405060708090a0bffc400b51100020102040403040705040400010277000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9faffda000c03010002110311003f00f6da28a2bd039cffd9", "hex");

test("GPT-R2-07: the picture reader takes exactly one still picture and nothing after it", () => {
  // real 1×1 files written by Pillow
  const png = pillowPng;
  const jpeg = pillowJpeg;
  for (const [bytes, kind] of [[shot, "webp"], [png, "png"], [jpeg, "jpeg"]] as const) {
    assert.deepEqual(V.parseImage(bytes), { kind, width: 1, height: 1, metadata: [], iccProfiles: [] });
  }
  // anything after the end of the picture, in each format
  assert.throws(() => V.parseImage(Buffer.concat([png, Buffer.from("x")])), /PNG: 1 byte past the end of the picture/u);
  assert.throws(() => V.parseImage(Buffer.concat([jpeg, Buffer.from("tail")])), /JPEG: 4 bytes past the end of the picture/u);
  assert.throws(() => V.parseImage(Buffer.concat([shot, Buffer.from("ABCDEFG")])), /WebP: 7 bytes past the end of the picture/u);
  // a second picture hidden as a chunk the RIFF size counts, a cut-off JPEG, a broken PNG chunk
  assert.throws(() => V.parseImage(webpWith(shot, shot.subarray(12))), /WebP: chunks "VP8L", "VP8L" are not one still picture/u);
  assert.throws(() => V.parseImage(jpeg.subarray(0, -2)), /JPEG: no end-of-image marker/u);
  const badCrc = Buffer.from(png);
  badCrc[badCrc.length - 20] = (badCrc[badCrc.length - 20] ?? 0) ^ 1;
  assert.throws(() => V.parseImage(badCrc), /PNG: chunk "IDAT" fails its CRC-32 check/u);
  // a JFIF thumbnail is a second picture: metadata
  const thumb = Buffer.from(jpeg);
  thumb[18] = 1;
  thumb[19] = 1;
  assert.deepEqual(V.parseImage(thumb).metadata, ["JPEG JFIF thumbnail"]);
  // a colour profile is published only if the study approves it, and a picture must be what its name says
  const profile = Buffer.from("a generic colour profile, for the test");
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x20;
  const chunk = (id: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.write(id, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  };
  const withIcc = webpWith(shot.subarray(0, 12), Buffer.concat([chunk("VP8X", vp8x), chunk("ICCP", profile), shot.subarray(12)]));
  assert.deepEqual(V.parseImage(withIcc).iccProfiles, [sha256(profile)]);
  assert.deepEqual(V.pictureProblems("a.webp", withIcc), [`an ICC colour profile (SHA-256 ${sha256(profile)}) that the study has not approved`]);
  assert.deepEqual(V.pictureProblems("a.webp", withIcc, new Map([[sha256(profile), "the one profile every screenshot carries"]])), []);
  assert.deepEqual(V.pictureProblems("a.png", shot), ["a WEBP picture under a name that promises PNG"]);
});

/** a PNG of one grey row whose pixels are the given bytes, stored without compression so they stay readable */
function pngOfPixels(pixels: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(pixels.length, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  return pngOf([["IHDR", header], ["IDAT", deflateSync(Buffer.concat([Buffer.from([0]), pixels]), { level: 0 })], ["IEND", Buffer.alloc(0)]]);
}
const privateWordRule = { pattern: "\\bSYNTHETIC_PRIVATE_[A-Z]+\\b", why: "synthetic private text" };

test("GPT-R3-IMG-01: a PNG chunk outside the minimal set, such as a named palette, is refused", async () => {
  // GPT's probe: a 1×1 PNG whose valid sPLT chunk is named with private-looking words
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const splt = Buffer.concat([Buffer.from("SYNTHETIC_PRIVATE_NOTE\0"), Buffer.from([8, 255, 0, 0, 255, 0, 1])]);
  const png = pngOf([["IHDR", header], ["sPLT", splt], ["IDAT", deflateSync(Buffer.from([0, 255, 0, 0]))], ["IEND", Buffer.alloc(0)]]);
  assert.deepEqual(V.pictureProblems("extra.png", png), ['picture parts outside the minimal set (PNG chunk "sPLT")']);
  const s = await setUp(internalArchive([{ name: "extra.png", bytes: png }]), { forbid: [...(policy(internalArchive()).forbid as unknown[]), privateWordRule] });
  try {
    const out = await failure(build(s));
    assert.match(out, /\.png \(from M\d{4} extra\.png\): picture parts outside the minimal set \(PNG chunk "sPLT"\)/u);
    // the name follows the chunk type "sPLT" with no break between them, so the pattern's \b does not match
    // in the raw bytes: here the minimal set, not the pattern, is what keeps the words out
    assert.ok(!out.includes("forbid rule 3"));
    assert.ok(!out.includes("SYNTHETIC_PRIVATE_NOTE"), "the log names the rule, not the words");
    assert.equal(await exists(join(s.pkg, "evidence")), false);
  } finally {
    await cleanUp(s);
  }
});

test("GPT-R3-IMG-01: words in a picture's raw bytes are found by the private and the public patterns", async () => {
  // a picture of the minimal set whose uncompressed pixels spell the words: the reader passes it, the patterns do not
  const spelled = pngOfPixels(Buffer.from("SYNTHETIC_PRIVATE_NOTE"));
  assert.deepEqual(V.pictureProblems("extra.png", spelled), []);
  const s = await setUp(internalArchive([{ name: "extra.png", bytes: spelled }]), { forbid: [...(policy(internalArchive()).forbid as unknown[]), privateWordRule] });
  const clean = await setUp(internalArchive());
  try {
    const out = await failure(build(s));
    assert.match(out, /\.png \(from M\d{4} extra\.png\): forbid rule 3, synthetic private text, at byte \d+/u);
    assert.ok(!out.includes("SYNTHETIC_PRIVATE_NOTE"));
    // the public check reads pictures' bytes too: a published picture rewritten to carry a private link
    await build(clean);
    const picture = (await filesUnder(clean.pkg)).find((f) => f.endsWith(".webp")) ?? assert.fail("no published picture");
    await writeFile(join(clean.pkg, picture), pngOfPixels(Buffer.from("see chatgpt.com/c/abc123")));
    await rewriteSums(clean.pkg);
    const verified = await failure(verify(clean));
    assert.match(verified, new RegExp(`${picture.replaceAll(".", "\\.")}: public scan rule 1 \\(a private conversation link\\) at byte \\d+`, "u"));
  } finally {
    await cleanUp(s, clean);
  }
});

test("GPT-R3-IMG-01: each format is read against its minimal set, with lengths and reserved bits checked", () => {
  const header = (colour: number, depth = 8, width = 1, height = 1, interlace = 0): Buffer => {
    const h = Buffer.alloc(13);
    h.writeUInt32BE(width, 0);
    h.writeUInt32BE(height, 4);
    h[8] = depth;
    h[9] = colour;
    h[12] = interlace;
    return h;
  };
  const idat = (raw: Buffer): [string, Buffer] => ["IDAT", deflateSync(raw)];
  const end: [string, Buffer] = ["IEND", Buffer.alloc(0)];
  const rgb = idat(Buffer.from([0, 200, 210, 235]));
  // PNG: only IHDR, PLTE, tRNS, sRGB, IDAT and IEND; a PNG colour profile carries a free-text name, so it is refused too
  assert.deepEqual(V.parseImage(pngOf([["IHDR", header(2)], ["sRGB", Buffer.from([0])], rgb, end])).metadata, []);
  for (const [type, data] of [["iCCP", Buffer.concat([Buffer.from("SYNTHETIC_PRIVATE_NAME\0\0"), deflateSync(Buffer.from("profile"))])], ["tEXt", Buffer.from("Comment\0x")], ["eXIf", Buffer.from("MM\0*")], ["tIME", Buffer.from([7, 234, 12, 11, 10, 0, 0])], ["pHYs", Buffer.alloc(9)], ["gAMA", Buffer.from([0, 0, 177, 143])]] as const) {
    const image = V.parseImage(pngOf([["IHDR", header(2)], [type, data], rgb, end]));
    assert.deepEqual([image.metadata, image.iccProfiles], [[`PNG chunk "${type}"`], []], type);
  }
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], ["sRGB", Buffer.from([4])], rgb, end])), /PNG: an sRGB chunk out of place, of the wrong length or with an unknown intent/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], rgb, ["sRGB", Buffer.from([0])], end])), /PNG: a sRGB chunk after the image data/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], ["tRNS", Buffer.alloc(2)], rgb, end])), /PNG: a transparency chunk out of place or of the wrong length/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(0)], ["PLTE", Buffer.alloc(3)], idat(Buffer.from([0, 1])), end])), /PNG: a palette out of place or of the wrong size/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(3)], idat(Buffer.from([0, 0])), end])), /PNG: a palette picture without a palette/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2, 4)], rgb, end])), /PNG: bit depth 4 with colour type 2 is not a PNG format/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], ["IHDR", header(2)], rgb, end])), /PNG: a second IHDR chunk/u);
  // the image data: exactly the rows the header promises, known filters, nothing after the zlib stream
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], ["IDAT", Buffer.concat([deflateSync(Buffer.from([0, 200, 210, 235])), Buffer.from("SYNTHETIC_PRIVATE_NOTE")])], end])), /PNG: 22 byte\(s\) after the end of the image data's zlib stream/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], idat(Buffer.from([0, 200, 210, 235, 9])), end])), /PNG: the image data is not one zlib stream of the picture's 4 bytes/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], idat(Buffer.from([0, 200, 210])), end])), /PNG: the image data inflates to 3 bytes, the picture needs 4/u);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2)], idat(Buffer.from([5, 200, 210, 235])), end])), /PNG: an unknown filter type/u);
  // an interlaced 3×3 RGB picture: Adam7 passes of 1×1, 1×1, 2×1, 1×2 and 3×1 pixels, 33 bytes with their filter bytes
  assert.deepEqual(V.parseImage(pngOf([["IHDR", header(2, 8, 3, 3, 1)], idat(Buffer.alloc(33)), end])).metadata, []);
  assert.throws(() => V.parseImage(pngOf([["IHDR", header(2, 8, 3, 3, 1)], idat(Buffer.alloc(32)), end])), /needs 33/u);
  // WebP: a lossy 1×1 picture written by Pillow, then the same with reserved bits, metadata flags or a hidden frame
  const lossy = Buffer.from("52494646300000005745425056503820240000005001009d012a0100010001402625004e80280000fef8dd5f76768b4c71adb156a6000000", "hex");
  assert.deepEqual(V.parseImage(lossy), { kind: "webp", width: 1, height: 1, metadata: [], iccProfiles: [] });
  const notShown = Buffer.from(lossy);
  notShown[20] = (notShown[20] ?? 0) & ~0x10;
  assert.throws(() => V.parseImage(notShown), /WebP: the VP8 frame tag has an unknown version or a frame that is not shown/u);
  const chunk = (id: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.write(id, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  };
  const extended = (flags: number, reserved = 0, more: Buffer = Buffer.alloc(0)): Buffer => {
    const x = Buffer.alloc(10);
    x[0] = flags;
    x[2] = reserved;
    return webpWith(lossy.subarray(0, 12), Buffer.concat([chunk("VP8X", x), more, lossy.subarray(12)]));
  };
  assert.deepEqual(V.parseImage(extended(0)).metadata, []);
  assert.throws(() => V.parseImage(extended(0x01)), /WebP: reserved bits of the VP8X chunk are set/u);
  assert.throws(() => V.parseImage(extended(0x80)), /WebP: reserved bits of the VP8X chunk are set/u);
  assert.throws(() => V.parseImage(extended(0, 1)), /WebP: reserved bits of the VP8X chunk are set/u);
  assert.deepEqual(V.parseImage(extended(0x08)).metadata, ["WebP EXIF flag"]);
  assert.throws(() => V.parseImage(extended(0x10)), /WebP: the alpha flag is set, but a lossy picture has no ALPH chunk/u);
  assert.throws(() => V.parseImage(extended(0, 0, chunk("ALPH", Buffer.from([0, 0])))), /WebP: an ALPH chunk without the alpha flag/u);
  assert.throws(() => V.parseImage(extended(0x10, 0, chunk("ALPH", Buffer.from([0xc0, 0])))), /WebP: the ALPH chunk has reserved or unknown header bits set/u);
  // JPEG: JFIF without thumbnail, ICC parts, tables, one baseline/extended/progressive frame, scans; nothing else
  const jfif = pillowJpeg.subarray(0, 20);
  const rest = pillowJpeg.subarray(20);
  const segment = (marker: number, data: Buffer): Buffer => {
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(data.length + 2, 2);
    return Buffer.concat([head, data]);
  };
  assert.deepEqual(V.parseImage(Buffer.concat([jfif, segment(0xee, Buffer.from("Adobe\0d\0\0\0\0\x01", "latin1")), rest])).metadata, ["JPEG APP14 segment (Adobe)"]);
  assert.deepEqual(V.parseImage(Buffer.concat([jfif, segment(0xfe, Buffer.from("SYNTHETIC_PRIVATE_NOTE")), rest])).metadata, ["JPEG comment"]);
  assert.deepEqual(V.parseImage(Buffer.concat([jfif, segment(0xdd, Buffer.from([0, 4])), rest])).metadata, []);
  assert.throws(() => V.parseImage(Buffer.concat([jfif, segment(0xdd, Buffer.from([0, 4, 0])), rest])), /JPEG: a restart-interval segment of the wrong length/u);
  assert.throws(() => V.parseImage(Buffer.concat([jfif, segment(0xe0, jfif.subarray(6)), rest])), /JPEG: a JFIF segment that is not the first segment/u);
  const version2 = Buffer.from(pillowJpeg);
  version2[11] = 2;
  assert.throws(() => V.parseImage(version2), /JPEG: a second JFIF segment, or one with an unknown version or density unit/u);
  const lossless = Buffer.from(pillowJpeg);
  lossless[lossless.indexOf(Buffer.from([0xff, 0xc0]), 2) + 1] = 0xc3;
  assert.throws(() => V.parseImage(lossless), /JPEG: a FFC3 frame \(lossless, hierarchical or arithmetic coding\)/u);
});

test("GPT-04, second round: internal paths and the archive's own digest are published only where the policy approves them", async () => {
  const source = internalArchive();
  // only the paths the reply ledger needs are approved for publication
  const narrow = await setUp(source, { publishPaths: [{ match: ["matrix.csv", "stats.json", "copy/**", "history.zip", "history.zip!/shots/**"], note: "the paths the coding matrix names" }] });
  const disclosed = await setUp(source, { source: { file: "internal.zip", sha256: sha256(source), bytes: source.length, disclose: { note: "approved by the test author" } } });
  const unused = await setUp(source, { publishPaths: [{ match: ["**"], note: "all" }, { match: ["nothing/**"], note: "none" }] });
  try {
    await build(narrow);
    const mapping = await mappingOf(narrow);
    assert.deepEqual(mapping.map((r) => r.internal_path), ["[path not published · M0001]", "copy/R1.webp", "history.zip", "[path not published · M0004]", "history.zip!/shots/A/case01/R1__capture.webp", "matrix.csv", "[path not published · M0007]", "stats.json"]);
    for (const f of ["evidence/INDEX.md", "evidence/WITHHELD.md", "evidence/MAPPING.csv", "verification/g0-integrity.json"]) {
      const text = await readFile(join(narrow.pkg, f), "utf8");
      assert.ok(!text.includes("handoff.md") && !text.includes("notes.md") && !text.includes("internal.zip"), `${f} names an unpublished path`);
    }
    // without disclose, the archive's own name, SHA-256 and size are not published, and the gate looks for its SHA-256
    const g0 = JSON.parse(await readFile(join(narrow.pkg, "verification/g0-integrity.json"), "utf8")) as { source: Record<string, unknown>; memberOrder: string };
    assert.deepEqual(Object.keys(g0.source), ["note"]);
    assert.match(g0.memberOrder, /UTF-8 byte order, not the order of the archive/u);
    for (const f of await filesUnder(narrow.pkg)) assert.ok(!(await readFile(join(narrow.pkg, f))).includes(sha256(source).slice(0, 16)), `${f} holds the archive's SHA-256`);
    await build(disclosed);
    const shown = JSON.parse(await readFile(join(disclosed.pkg, "verification/g0-integrity.json"), "utf8")) as { source: Record<string, unknown> };
    assert.deepEqual(shown.source, { file: "internal.zip", sha256: sha256(source), bytes: source.length, disclosed: "approved by the test author" });
    assert.match(await failure(build(unused)), /publishPaths rule 2 matches nothing/u);
  } finally {
    await cleanUp(narrow, disclosed, unused);
  }
});

// ---------------------------------------------------------------------------------------------
// Gemini's cross-review (2026-12-11) found seven more ways through, GEMINI-01 to GEMINI-07, with probes that
// each passed on the round-3 code. Each test below failed there too and now keeps the fix.

test("GEMINI-01: keys that Object.prototype has are not fields, groups or declared figures", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    const text = await readFile(join(s.pkg, "verification/verification.json"), "utf8");
    assert.deepEqual(V.publicConfigProblems(JSON.parse(text)), []);
    // Gemini's PROBE-1: the closed schema let these names through at every level, with any value
    for (const key of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
      assert.ok(V.publicConfigProblems(JSON.parse(text.replace(/^\{/u, `{"${key}": {"smuggled": "x"},`))).includes(`${key} is not a field the public settings know`), key);
      assert.ok(V.publicConfigProblems(JSON.parse(text.replace(/"study": \{/u, `"study": {"${key}": "x",`))).some((p) => p.includes(`study.${key} is not a field the public settings know`)), `study.${key}`);
    }
    // Gemini's PROBE-8: "toString" counted as declared because Object.prototype has it
    const expected = { sessions: 1, replies: 1, totals: {}, views: {} };
    for (const key of ["toString", "constructor"]) {
      const problems = V.statsFileProblems(expected, JSON.parse(`{"sessions": 1, "${key}": "bogus"}`), {}, ["sessions", key]);
      assert.deepEqual(problems, [`${key}: a figure that is neither recounted nor declared in study.notRecounted with a reason`]);
    }
    // the website loader: a total for "constructor" is not a group, and a group named "__proto__" stays a plain key
    const statsPath = join(s.pkg, "data/stats.json");
    const statsText = await readFile(statsPath, "utf8");
    await writeFile(statsPath, statsText.replace(/"totals": \{/u, '"totals": {"constructor": {"replies": 1},'));
    await rewriteSums(s.pkg);
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /data\/stats\.json: group constructor is not named in study\.groups/u);
    const configPath = join(s.pkg, "verification/verification.json");
    await writeFile(configPath, text.replace(/"groups": \{/u, '"groups": {"__proto__": {"label": {"en": "P", "zh": "P"}, "product": {"en": "P", "zh": "P"}},'));
    await writeFile(statsPath, statsText.replace(/"totals": \{/u, '"totals": {"__proto__": {"replies": 1},'));
    await rewriteSums(s.pkg);
    const pkg = await loadEvidencePackage(s.dir, "research-999");
    assert.ok(Object.hasOwn(pkg.groups, "__proto__") && Object.hasOwn(pkg.stats.totals, "__proto__"));
    assert.equal(Object.getPrototypeOf(pkg.groups), Object.prototype);
    assert.equal(Object.getPrototypeOf(pkg.stats.totals), Object.prototype);
  } finally {
    await cleanUp(s);
  }
});

test("GEMINI-02: the release checks run only the repository's verifier, which the release record names; a candidate's own verify.mjs is never run", async () => {
  const s = await setUp(internalArchive());
  const releaseTool = join(repository, "tools/archive-evidence/release-check.mjs");
  try {
    const digest = digestOf((await build(s)).stdout);
    // the verifier inside the study is the repository's, byte for byte
    assert.ok((await readFile(join(s.pkg, "verification/verify.mjs"))).equals(trustedVerifier));
    const zipPath = join(s.dir, "research-999.zip");
    const packed = await run(process.execPath, [releaseTool, "pack", "--study", s.pkg, "--name", "research-999", "--out", zipPath]);
    assert.match(packed.stdout, new RegExp(`verifier SHA-256 ${sha256(trustedVerifier)}`, "u"));
    const bytes = await readFile(zipPath);
    const record = { study: "research-999", version: "test", tag: "research-999-test", commit: null, sums_sha256: digest, zip_name: "research-999.zip", zip_sha256: sha256(bytes), zip_bytes: bytes.length, verifier_sha256: sha256(trustedVerifier), released: null, status: "candidate" };
    const recordPath = join(s.dir, "release.json");
    const pre = async (r: Record<string, unknown>, zipFile = zipPath) => {
      await writeFile(recordPath, JSON.stringify(r));
      return run(process.execPath, [releaseTool, "pre", "--zip", zipFile, "--record", recordPath]);
    };
    assert.match((await pre(record)).stdout, new RegExp(`G7-pre PASS: .* pass the trusted verifier \\(SHA-256 ${sha256(trustedVerifier)}, 7 checks\\)`, "u"));
    // the record must name the verifier, and this repository's must be the one it names
    const { verifier_sha256: _named, ...unnamed } = record;
    assert.match(await failure(pre(unnamed)), /the release record needs verifier_sha256/u);
    assert.match(await failure(pre({ ...record, verifier_sha256: "0".repeat(64) })), /this repository's verifier has SHA-256 [0-9a-f]{64}, the release record says 0{64}; check out the commit/u);
    // the study name becomes a folder of the scratch space: a plain name only; and a ZIP has bytes
    for (const study of ["../escape", "a/b", "Research"]) assert.match(await failure(pre({ ...record, study })), /is not a plain name/u, study);
    assert.match(await failure(pre({ ...record, zip_bytes: 0 })), /zip_bytes, a whole number above 0/u);
    assert.match(await failure(pre({ ...record, zip_bytes: -1 })), /zip_bytes, a whole number above 0/u);

    // Gemini's PROBE-4: a candidate whose verify.mjs only prints a pass, its SHA256SUMS and record made to agree.
    // It is refused before anything runs: the fake would leave a file behind
    const ran = join(s.dir, "the-fake-verifier-ran");
    const fake = Buffer.from(`import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(ran)}, "ran");\nconsole.log("PASS  layout: fine\\n\\nEvery check passed, and SHA256SUMS has the SHA-256 given with --expect.");\n`);
    const repack = (change: (name: string, b: Buffer) => Buffer): { zipBytes: Buffer; sums: Buffer } => {
      const members = zipModule.readZip(bytes).map((m) => ({ name: m.name, bytes: change(m.name.slice("research-999/".length), m.bytes) }));
      const sums = Buffer.from(`${members.filter((m) => !m.name.endsWith("/SHA256SUMS")).map((m) => `${sha256(m.bytes)}  ${m.name.slice("research-999/".length)}`).join("\n")}\n`);
      return { zipBytes: writeZip(members.map((m) => (m.name.endsWith("/SHA256SUMS") ? { ...m, bytes: sums } : m)), "2026-01-02"), sums };
    };
    const forged = repack((f, b) => (f === "verification/verify.mjs" ? fake : b));
    const forgedPath = join(s.dir, "forged", "research-999.zip");
    await mkdir(dirname(forgedPath));
    await writeFile(forgedPath, forged.zipBytes);
    const forgedRecord = { ...record, sums_sha256: sha256(forged.sums), zip_sha256: sha256(forged.zipBytes), zip_bytes: forged.zipBytes.length };
    assert.match(await failure(pre(forgedRecord, forgedPath)), /the ZIP's verification\/verify\.mjs is not the trusted verifier \(SHA-256 [0-9a-f]{64}\); it is never run/u);
    assert.equal(await exists(ran), false, "the candidate's verify.mjs ran");
    // a candidate with the right verifier and a changed figure: the trusted verifier runs, and its FAIL is the answer
    const changed = repack((f, b) => (f === "data/stats.json" ? Buffer.from(b.toString("utf8").replace('"sessions": 3', '"sessions": 4')) : b));
    await writeFile(forgedPath, changed.zipBytes);
    const changedOut = await failure(pre({ ...record, sums_sha256: sha256(changed.sums), zip_sha256: sha256(changed.zipBytes), zip_bytes: changed.zipBytes.length }, forgedPath));
    assert.match(changedOut, /does not pass the trusted verifier with the release record's digest/u);
    assert.match(changedOut, /FAIL {2}statistics/u);
    // a study named "trusted-verifier" once shared its scratch folder with the trusted copy, and release-check
    // crashed (closed, but with no answer). The two folders never meet now: the plain rename passes, and a
    // verify.mjs planted at the top of that study is a file the trusted verifier reports, never a program it runs
    const renamedPath = join(s.dir, "renamed", "research-999.zip");
    await mkdir(dirname(renamedPath));
    const renamed = (extra: { name: string; bytes: Buffer }[]): Buffer =>
      writeZip([...zipModule.readZip(bytes).map((m) => ({ name: m.name.replace(/^research-999\//u, "trusted-verifier/"), bytes: m.bytes })), ...extra], "2026-01-02");
    const plain = renamed([]);
    await writeFile(renamedPath, plain);
    assert.match((await pre({ ...record, study: "trusted-verifier", zip_sha256: sha256(plain), zip_bytes: plain.length }, renamedPath)).stdout, /G7-pre PASS/u);
    const planted = renamed([{ name: "trusted-verifier/verify.mjs", bytes: fake }]);
    await writeFile(renamedPath, planted);
    const plantedOut = await failure(pre({ ...record, study: "trusted-verifier", zip_sha256: sha256(planted), zip_bytes: planted.length }, renamedPath));
    assert.match(plantedOut, /does not pass the trusted verifier/u);
    assert.match(plantedOut, /FAIL {2}layout/u);
    assert.doesNotMatch(plantedOut, /EEXIST/u);
    assert.equal(await exists(ran), false, "a verify.mjs planted at the top of the study ran");

    // anyone can run the repository's copy from outside the study with --study; check 1 compares the two
    const outside = join(s.dir, "trusted", "verify.mjs");
    await mkdir(dirname(outside));
    await writeFile(outside, trustedVerifier);
    const ok = await run(process.execPath, [outside, "--study", s.pkg, "--expect", digest]);
    assert.match(ok.stdout, /NOTE {2}verifier: a copy run from outside the study/u);
    assert.match(ok.stdout, /Every check passed, and SHA256SUMS has the SHA-256 given with --expect\./u);
    assert.match((await verify(s)).stdout, /NOTE {2}verifier: the study's own copy \(SHA-256 [0-9a-f]{64}\), which can vouch only for itself/u);
    await writeFile(outside, Buffer.concat([trustedVerifier, Buffer.from("\n// another verifier\n")]));
    const other = await failure(run(process.execPath, [outside, "--study", s.pkg]));
    assert.match(other, /FAIL {2}layout/u);
    assert.match(other, /verification\/verify\.mjs is not the verifier running this check/u);
    // and the release tool will not pack a study whose verifier is not the repository's
    await writeFile(join(s.pkg, "verification/verify.mjs"), Buffer.concat([trustedVerifier, Buffer.from("\n")]));
    await rewriteSums(s.pkg);
    assert.match(await failure(run(process.execPath, [releaseTool, "pack", "--study", s.pkg, "--name", "research-999", "--out", join(s.dir, "again.zip")])), /the study's verification\/verify\.mjs is not this repository's verifier/u);
  } finally {
    await cleanUp(s);
  }
});

/** real JPEG files written by Pillow: grey 8×8, progressive 8×8, and 32×16 with a restart marker in its scan */
const greyJpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffdb004300100b0c0e0c0a100e0d0e1211101318281a181616183123251d283a333d3c3933383740485c4e404457453738506d51575f626768673e4d71797064785c656763ffc0000b080008000801011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda0008010100003f00a961a274f96bffd9", "hex");
const progressiveJpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffdb004300100b0c0e0c0a100e0d0e1211101318281a181616183123251d283a333d3c3933383740485c4e404457453738506d51575f626768673e4d71797064785c656763ffdb0043011112121815182f1a1a2f634238426363636363636363636363636363636363636363636363636363636363636363636363636363636363636363636363636363ffc20011080008000803012200021101031101ffc4001500010100000000000000000000000000000003ffc4001501010100000000000000000000000000000103ffda000c03010002100310000001889bffc400161000030000000000000000000000000000000203ffda0008010100010502489fffc40017110003010000000000000000000000000000020312ffda0008010301013f01855b07ffc40017110100030000000000000000000000000002000311ffda0008010201013f01562d9fffc40014100100000000000000000000000000000000ffda0008010100063f027fffc4001510010100000000000000000000000000000061ffda0008010100013f219bffda000c03010002000300000010f7ffc400161100030000000000000000000000000000001121ffda0008010301013f10454fffc4001511010100000000000000000000000000000041ffda0008010201013f10b0ffc4001510010100000000000000000000000000000031ffda0008010100013f1099ffd9", "hex");
const restartJpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffdb004300281c1e231e19282321232d2b28303c64413c37373c7b585d4964918099968f808c8aa0b4e6c3a0aadaad8a8cc8ffcbdaeef5ffffff9bc1fffffffaffe6fdfff8ffdb0043012b2d2d3c353c76414176f8a58ca5f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8ffc00011080010002003012200021101031101ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffc4001f0100030101010101010101010000000000000102030405060708090a0bffc400b51100020102040403040705040400010277000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9faffdd00040001ffda000c03010002110311003f00a0b1548b155a58aa458aa9d4328553ffd08162a7ac556d62a9162a9750de154fffd9", "hex");
/** a JPEG's segments before its first scan, and the rest (scan header, entropy-coded data, end of image) */
function jpegParts(b: Buffer): { segments: { marker: number; data: Buffer }[]; scan: Buffer } {
  const segments: { marker: number; data: Buffer }[] = [];
  let at = 2;
  while (b[at + 1] !== 0xda) {
    const length = b.readUInt16BE(at + 2);
    segments.push({ marker: b[at + 1] ?? 0, data: b.subarray(at + 4, at + 2 + length) });
    at += 2 + length;
  }
  return { segments, scan: b.subarray(at) };
}
const jpegSegment = (marker: number, data: Buffer): Buffer => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};
const jpegOf = (segments: { marker: number; data: Buffer }[], scan: Buffer): Buffer => Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments.map((x) => jpegSegment(x.marker, x.data)), scan]);

test("GEMINI-03: a JPEG is read table by table; a segment after its scan, a frame of the wrong length or no scan is refused", () => {
  for (const [name, picture] of [["baseline", pillowJpeg], ["grey", greyJpeg], ["progressive", progressiveJpeg], ["restart", restartJpeg]] as const) {
    assert.deepEqual(V.pictureProblems("a.jpg", picture), [], name);
  }
  assert.deepEqual([V.parseImage(progressiveJpeg).width, V.parseImage(restartJpeg).width, V.parseImage(restartJpeg).height], [8, 32, 16]);
  // Gemini's PROBE-3a: a frame of 0×0 pixels and no scan
  assert.throws(() => V.parseImage(Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 8, 8, 0, 0, 0, 0, 0, 0xff, 0xd9])), /JPEG: a frame of zero width or height/u);
  // Gemini's PROBE-3b: a frame header with words after its components
  const { segments, scan } = jpegParts(pillowJpeg);
  const swap = (marker: number, edit: (data: Buffer) => Buffer, nth = 0): { marker: number; data: Buffer }[] => {
    let n = -1;
    return segments.map((x) => (x.marker === marker && (n += 1) === nth ? { marker, data: edit(Buffer.from(x.data)) } : x));
  };
  assert.throws(() => V.parseImage(jpegOf(swap(0xc0, (d) => Buffer.concat([d, Buffer.from("SYNTHETIC_PRIVATE_NOTE")])), scan)), /JPEG: a frame header of the wrong length for its components/u);
  // Gemini's reproduction: a quantisation segment of any bytes put before the end of a real picture, which Pillow still opens
  const payload = Buffer.from("SYNTHETIC_PRIVATE_NOTE in a quantisation segment");
  const injected = Buffer.concat([pillowJpeg.subarray(0, -2), jpegSegment(0xdb, payload), Buffer.from([0xff, 0xd9])]);
  assert.throws(() => V.parseImage(injected), /JPEG: a segment FFDB after the scan of a sequential picture; only the end-of-image marker may follow/u);
  // each table is read to its last byte: an unknown precision or number, a byte too many, a zero entry
  assert.throws(() => V.parseImage(jpegOf(swap(0xdb, (d) => { d[0] = 0x20; return d; }), scan)), /JPEG: a quantisation table with an unknown precision or number/u);
  assert.throws(() => V.parseImage(jpegOf(swap(0xdb, (d) => Buffer.concat([d, Buffer.from([0x01])])), scan)), /JPEG: a quantisation table cut short/u);
  assert.throws(() => V.parseImage(jpegOf(swap(0xdb, (d) => { d[5] = 0; return d; }), scan)), /JPEG: a quantisation table with a zero entry/u);
  assert.throws(() => V.parseImage(jpegOf(swap(0xc4, (d) => Buffer.concat([d, Buffer.from([0x00])])), scan)), /JPEG: a Huffman table cut short/u);
  assert.throws(() => V.parseImage(jpegOf(swap(0xc4, (d) => { d[0] = 0x20; return d; }), scan)), /JPEG: a Huffman table of an unknown class or number/u);
  // tables before the scan that uses them, one frame, sequential scans over the whole spectrum, APPn only before the frame
  assert.throws(() => V.parseImage(jpegOf(segments.filter((x) => x.marker !== 0xc4), scan)), /JPEG: a scan before any Huffman table/u);
  assert.throws(() => V.parseImage(jpegOf(swap(0xc0, (d) => { d[8] = 3; return d; }), scan)), /JPEG: a scan before the quantisation table its component uses/u);
  const frame = segments.find((x) => x.marker === 0xc0) ?? assert.fail("no frame");
  assert.throws(() => V.parseImage(jpegOf([...segments, frame], scan)), /JPEG: a second frame header/u);
  assert.throws(() => V.parseImage(jpegOf([...segments, { marker: 0xe1, data: Buffer.from("Exif\0\0") }], scan)), /JPEG: an APP1 segment after the frame header/u);
  const spectral = Buffer.from(scan);
  spectral[4 + 2 * (spectral[4] ?? 0) + 1] = 1;
  assert.throws(() => V.parseImage(jpegOf(segments, spectral)), /JPEG: a sequential scan with spectral selection or successive approximation/u);
});

test("GEMINI-04: SHA256SUMS lists a file once, and never itself", async () => {
  const s = await setUp(internalArchive());
  const releaseTool = join(repository, "tools/archive-evidence/release-check.mjs");
  try {
    await build(s);
    const sumsPath = join(s.pkg, "SHA256SUMS");
    const sums = await readFile(sumsPath, "utf8");
    const first = sums.split("\n")[0] ?? "";
    // Gemini's PROBE-2: a false line first, then the true one, which used to win
    for (const text of [`${"0".repeat(64)}  ${first.slice(66)}\n${sums}`, `${sums}${first}\n`, `${sums}${sha256(sums)}  SHA256SUMS\n`]) {
      await writeFile(sumsPath, text);
      assert.match(await failure(verify(s)), /FAIL {2}SHA256SUMS: \d+ files hashed.*; malformed or repeated lines: 1/u);
    }
    // the release tool and the website loader read SHA256SUMS the same way
    await writeFile(sumsPath, `${sums}${first}\n`);
    await assert.rejects(loadEvidencePackage(s.dir, "research-999"), /SHA256SUMS lists .+ twice/u);
    assert.match(await failure(run(process.execPath, [releaseTool, "pack", "--study", s.pkg, "--name", "research-999", "--out", join(s.dir, "x.zip")])), /SHA256SUMS: bad line/u);
  } finally {
    await cleanUp(s);
  }
});

test("GEMINI-05: a local header must say what the directory says, folder names are checked, and ZIP64 markers are refused", () => {
  const small = Buffer.from("hello");
  const entry = (extra: Partial<Parameters<typeof rawZip>[0][number]> = {}) => ({ name: "a.txt", data: small, method: 0, size: small.length, crc: zipModule.crc32(small), ...extra });
  assert.equal(zipModule.readZip(rawZip([entry()]))[0]?.bytes.toString("utf8"), "hello");
  // Gemini's PROBE-6, on a ZIP the release tool writes: flags, method and CRC-32 changed in the local header only
  const tampered = Buffer.from(zip.writeZip([{ name: "a.txt", bytes: small }]));
  tampered.writeUInt16LE(0x0801, 6);
  tampered.writeUInt16LE(8, 8);
  tampered.writeUInt32LE(0xdeadbeef, 14);
  assert.throws(() => zipModule.readZip(tampered, "tampered.zip"), /tampered\.zip: the local header of a\.txt has other flags than the directory/u);
  assert.throws(() => zipModule.readZip(rawZip([entry({ local: { method: 8 } })])), /the local header of a\.txt has another compression method than the directory/u);
  for (const local of [{ crc: 1 }, { csize: 4 }, { size: 4 }]) assert.throws(() => zipModule.readZip(rawZip([entry({ local })])), /the local header of a\.txt gives another CRC-32 or size than the directory/u, JSON.stringify(local));
  // with a data descriptor (flag bit 3) the local header may leave its CRC-32 and sizes at zero
  assert.equal(zipModule.readZip(rawZip([entry({ flags: 0x808, local: { crc: 0, csize: 0, size: 0 } })]))[0]?.bytes.toString("utf8"), "hello");
  for (const name of ["../up/", "/root/", "a\\b/", "x!/y/"]) {
    assert.throws(() => zipModule.readZip(rawZip([{ name, data: Buffer.alloc(0), method: 0, size: 0, crc: 0 }])), /unsafe member name/u, name);
  }
  assert.equal(zipModule.readZip(rawZip([{ name: "folder/", data: Buffer.alloc(0), method: 0, size: 0, crc: 0 }, entry()])).length, 1);
  assert.throws(() => zipModule.readZip(rawZip([entry({ size: 0xffffffff })])), /member 1 uses ZIP64 sizes or offsets, which are not supported/u);
});

test("GEMINI-06: g and y never narrow a scan; the build and the public settings take only i, m, s and u", async () => {
  assert.equal(V.scanFlags("gimsuy"), "imsu");
  // Gemini's PROBE-7: with y the rule matched only at offset 0
  const files = new Map([["a.txt", Buffer.from("prefix SYNTHETIC_PRIVATE_WORD suffix")], ["b.webp", Buffer.from("RIFF prefix SYNTHETIC_PRIVATE_WORD")]]);
  for (const flags of ["y", "gy", "uy", "g", "u"]) {
    assert.equal(scanModule.scanFiles(files, [{ id: "r", why: "w", regex: new RegExp("SYNTHETIC_PRIVATE_WORD", flags) }]).length, 2, flags);
  }
  const publicRule = { pattern: "chatgpt\\.com/c/", why: "a private conversation link", public: true };
  const sticky = await setUp(internalArchive(), { forbid: [{ pattern: "\\bAlice\\b", why: "a personal name", flags: "uy" }, publicRule] });
  const twice = await setUp(internalArchive(), { forbid: [{ pattern: "\\bAlice\\b", why: "a personal name" }, { ...publicRule, flags: "uu" }] });
  const fine = await setUp(internalArchive(), { forbid: [{ pattern: "\\bAlice\\b", why: "a personal name", flags: "iu" }, { ...publicRule, flags: "ui" }] });
  try {
    assert.match(await failure(build(sticky)), /forbid rule 1: flags may be only i, m, s and u, each at most once/u);
    assert.match(await failure(build(twice)), /forbid rule 2: flags may be only i, m, s and u, each at most once/u);
    await build(fine);
    const text = await readFile(join(fine.pkg, "verification/verification.json"), "utf8");
    const config = JSON.parse(text) as { scan: { flags: string }[] };
    assert.deepEqual(config.scan.map((r) => r.flags), ["ui"]);
    for (const flags of ["uy", "gu", "uu", "x"]) {
      config.scan[0] = { ...config.scan[0], flags } as { flags: string };
      assert.ok(V.publicConfigProblems(config).includes("scan[0].flags: expected regular-expression flags made of i, m, s and u, each at most once"), flags);
    }
  } finally {
    await cleanUp(sticky, twice, fine);
  }
});

test("GEMINI-07: an undisclosed archive's name stays out, private logs give rule numbers rather than hashes, each picture is read once, and the website skips fill bytes", async () => {
  const source = internalArchive();
  const text = "# Test package\n\nBuilt from internal.zip.\n";
  const named = await setUp(source, readme(text));
  const disclosed = await setUp(source, { ...readme(text), source: { file: "internal.zip", sha256: sha256(source), bytes: source.length, disclose: { note: "approved by the test author" } } });
  const otherSource = await setUp(source, { source: { file: "internal.zip", sha256: "cd".repeat(32), bytes: source.length } });
  const absent = await setUp(source, { redact: [{ sha256: "ef".repeat(32), reason: "address", replace: [{ find: "Alice", with: "[name removed]", count: 1 }] }] });
  try {
    await writeFile(join(named.pkg, "README.md"), text);
    await writeFile(join(disclosed.pkg, "README.md"), text);
    assert.match(await failure(build(named)), /README\.md: the internal archive's file name, source\.disclose is not set/u);
    await build(disclosed);
    const wrong = await failure(build(otherSource));
    assert.match(wrong, /the source ZIP is not the one the policy names: its SHA-256 is not source\.sha256/u);
    assert.doesNotMatch(wrong, /cdcdcdcd|[0-9a-f]{16}/u);
    const missing = await failure(build(absent));
    assert.match(missing, /redact rule 1 names bytes that are not in the archive/u);
    assert.doesNotMatch(missing, /efefefef/u);
  } finally {
    await cleanUp(named, disclosed, otherSource, absent);
  }
  // one read of a picture gives both its problems and what it holds
  assert.deepEqual(V.pictureReport("a.jpg", pillowJpeg), { image: { kind: "jpeg", width: 1, height: 1, metadata: [], iccProfiles: [] }, problems: [] });
  assert.deepEqual(V.pictureReport("a.png", pillowJpeg).problems, ["a JPEG picture under a name that promises PNG"]);
  assert.deepEqual(V.pictureReport("a.jpg", pillowJpeg.subarray(0, 40)), { image: undefined, problems: ["JPEG: segment FFDB runs past the end of the file"] });
  // fill bytes before a marker: the website reads the same size as verify.mjs
  const sof = pillowJpeg.indexOf(Buffer.from([0xff, 0xc0]), 2);
  const filled = Buffer.concat([pillowJpeg.subarray(0, sof), Buffer.from([0xff, 0xff]), pillowJpeg.subarray(sof)]);
  assert.deepEqual(V.pictureProblems("a.jpg", filled), []);
  assert.deepEqual(imageSize(filled), { width: 1, height: 1 });
  assert.deepEqual(imageSize(restartJpeg), { width: 32, height: 16 });
});

test("GEMINI-R-01: a study without its own verification/verify.mjs fails the layout check, even when the verifier runs from outside without --expect", async () => {
  const s = await setUp(internalArchive());
  try {
    await build(s);
    await rm(join(s.pkg, "verification/verify.mjs"));
    await rewriteSums(s.pkg);
    const outside = join(s.dir, "trusted", "verify.mjs");
    await mkdir(dirname(outside));
    await writeFile(outside, trustedVerifier);
    const out = await failure(run(process.execPath, [outside, "--study", s.pkg]));
    assert.match(out, /FAIL {2}layout/u);
    assert.match(out, /verification\/verify\.mjs is missing/u);
  } finally {
    await cleanUp(s);
  }
});
