import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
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
// second review (GPT-R2-01 to GPT-R2-08, the G0 base rule and the split PUB-G7): each failed on the code it
// was written against, and passes on the fix.

const run = promisify(execFile);
const repository = process.cwd();
const tool = join(repository, "tools/archive-evidence/build-package.mjs");
const sha256 = (bytes: Buffer | string): string => createHash("sha256").update(bytes).digest("hex");

interface ZipModule {
  crc32(bytes: Buffer): number;
  readZipDeep(buffer: Buffer, label?: string): { path: string; bytes: Buffer; container: boolean }[];
  writeZip(entries: { name: string; bytes: Buffer }[], date: string): Buffer;
}
type Row = Record<string, string>;
interface Picture { kind: string; width: number; height: number; metadata: string[]; iccProfiles: string[] }
interface VerifyModule {
  parseImage(bytes: Buffer): Picture;
  pictureProblems(path: string, bytes: Buffer, approvedIcc?: Map<string, string>): string[];
  publicConfigProblems(config: unknown): string[];
  parseCsv(text: string, label?: string): string[][];
  csvObjects(text: string, label?: string): Row[];
  computeStats(rows: Row[], defs: unknown): { sessions: number; replies: number; totals: Record<string, Record<string, number>>; views: Record<string, unknown> };
  statsFileProblems(expected: unknown, theirs: unknown, notRecounted: unknown, fields?: unknown): string[];
}
const zipModule = (await import(pathToFileURL(join(repository, "tools/archive-evidence/zip.mjs")).href)) as ZipModule;
const V = (await import(pathToFileURL(join(repository, "tools/archive-evidence/verify-template.mjs")).href)) as VerifyModule;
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
    assert.match((await verify(s, "--expect", digest)).stdout, /Every check passed, and this is the approved release\./u);
    await build(s, "--check", "--expect", digest);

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
    assert.match(await failure(build(stale)), /approve lists 1 content\(s\) the archive does not hold: abababababababab/u);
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
    assert.match(await failure(verify(s, "--expect", approved)), /FAIL {2}release: SHA256SUMS has SHA-256 [0-9a-f]{64}, the release record says/u);
    assert.match(await failure(build(s, "--check", "--expect", approved)), /not the approved/u);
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
function rawZip(entries: { name: string | Buffer; data: Buffer; method: number; size: number; crc: number; localName?: string; flags?: number }[]): Buffer {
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
    local.writeUInt16LE(e.method, 8);
    local.writeUInt32LE(e.crc, 14);
    local.writeUInt32LE(e.data.length, 18);
    local.writeUInt32LE(e.size, 22);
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
    const record = { study: "research-999", version: "test", tag: "research-999-test", commit: null, sums_sha256: digest, zip_name: "research-999.zip", zip_sha256: sha256(bytes), zip_bytes: bytes.length, released: null, status: "candidate" };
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
  assert.throws(() => V.parseImage(Buffer.concat([jfif, segment(0xe0, jfif.subarray(6)), rest])), /JPEG: a second JFIF segment/u);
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
