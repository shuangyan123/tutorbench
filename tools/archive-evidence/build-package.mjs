// Builds the public evidence of a study from its internal archive ZIP, into the study's folder.
//
// Three inputs and one output stay private and are never written into the study: the internal ZIP; the
// build policy, which holds the exact text that redaction removes, the private words the scan looks for,
// a private salt and the list of approved contents; and the full mapping of the internal archive, which
// the build writes beside the policy. Policy and full mapping must be plain files of their own (no
// symbolic or hard link, not each other, not the source), outside the study folder and outside any Git
// working tree; the build refuses them anywhere else. What the study needs in public (the statistics
// definitions and contract, the reply columns, the hand-written files, the public scan patterns, the
// approved colour profiles) is copied into verification/verification.json, which must fit the closed
// schema of the public settings: a field the schema does not know stops the build.
//
// Publication is closed by default. A member of the internal archive is published only if its content
// (SHA-256) is on the policy's `approve` list, and withheld if any `withhold` glob names any member with
// the same bytes: withholding wins over everything. A hand-written file is published only with the
// SHA-256 the policy approves for it. A member's internal path is shown only where a `publishPaths` rule
// approves it (and no `maskPaths` rule hides it); elsewhere the public sees its member ID. The internal
// archive's own name, SHA-256 and size are published only if `source.disclose` approves it. Member IDs
// follow the members' paths in UTF-8 byte order, not the order of the archive.
//
//   evidence/files/<sha256, first 16 hex>.<ext>         every published document, once per distinct content
//   evidence/screenshots/<group>/c<case>-<role>.<ext>   every screenshot, byte for byte, under a readable name
//   evidence/MAPPING.csv      every member of the internal ZIP by member ID: where it went, or why it did not
//   evidence/WITHHELD.md      what was withheld or changed, why, and what that costs a reviewer
//   evidence/INDEX.md         the internal tree by member ID, linked to the public copies
//   verification/g0-integrity.json  the integrity checks of the internal ZIP (PUB-G0) and the commitments
//   verification/verification.json the public settings verify.mjs reads
//   verification/verify.mjs   the offline checker (a copy of verify-template.mjs)
//   data/stats.json           the descriptive statistics, counted from the published coding matrix
//   data/replies.json         every coded reply with its public screenshots and transcript
//   SHA256SUMS                every other file of the study
//
// The public MAPPING.csv gives an internal SHA-256 and size only where the public file is the same bytes.
// For a redacted, withheld or container member it gives neither: the hash of a redacted original would
// let anyone confirm a guess at the removed words, and its size would tell how much was removed. The full
// mapping, with every hash and a private random salt, is written to --private-mapping; its SHA-256 is
// published in g0-integrity.json as a commitment that an auditor given the private file can check, and
// that reveals nothing without the salt.
//
// Every SHA-256 list inside the archive must match the bytes it names. A listed path is looked up in the
// list's own folder, and then, if g0.moved declares a base for that list (with the reason), under that one
// base: never by matching content elsewhere. A listed file the archive does not hold stops the build
// unless g0.allowMissing names it with a reason.
//
// Before anything is written, every file of the study, SHA256SUMS included, and every file name is
// scanned: no forbidden pattern; no text a redaction removes; no private scan pattern written out; not
// the salt, nor the SHA-256 of anything unpublished, in hex (whole, or its first 8 digits or more, even
// broken up by spaces, colons, dots or dashes) or base64; no internal path that maskPaths hides; and
// every other file must read strictly as one still picture made only of its format's minimal set of
// parts, with only approved colour profiles; regex rules run over pictures' raw bytes too. Errors name
// member IDs, paths and rules, never the private text itself.
//
// The study is written into a fresh staging folder beside it, read back and compared byte for byte, and
// only then swapped in for the old folder; the private mapping is written to a new file and renamed into
// place. Nothing is ever written through an existing file.
//
// The build prints the SHA-256 of SHA256SUMS. That digest, approved and recorded outside the study (the
// release record, the Release notes, the website), is what ties a copy to the approved version: pass it
// back with --expect to refuse any other.
//
// usage, from the repository root (Node.js 20.11 or later):
//   node tools/archive-evidence/build-package.mjs --policy <private.json> --source <internal.zip>
//        --package <study folder> --private-mapping <private-mapping.json>
//   ... --check            build in memory and compare with the folder and the private mapping; write nothing
//   ... --expect <sha256>  refuse unless SHA256SUMS comes out with this SHA-256
import { Buffer } from "node:buffer";
import console from "node:console";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { scanFiles, literalForms, secretHits } from "./scan.mjs";
import { readZipDeep } from "./zip.mjs";

const TEMPLATE = join(import.meta.dirname, "verify-template.mjs");
const V = await import(pathToFileURL(TEMPLATE).href);
const { GENERATED, OWNED, DISPOSITIONS, MAPPING_COLUMNS, IMAGE_KINDS, csvObjects, isText } = V;

class BuildError extends Error {}
const fail = (message) => { throw new BuildError(message); };
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const SOURCE = opt("--source");
const PACKAGE = opt("--package");
const POLICY = opt("--policy");
const PRIVATE_MAPPING = opt("--private-mapping");
const EXPECT = opt("--expect");
const CHECK = args.includes("--check");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const norm = (path) => path.replaceAll("!/", "/");
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
const owned = (p) => OWNED.some((d) => p.startsWith(d)) || GENERATED.includes(p);
const list = (items, n = 20) => `${items.slice(0, n).join(", ")}${items.length > n ? `, … ${items.length - n} more` : ""}`;
const lstatOrNull = (path) => { try { return lstatSync(path); } catch (error) { if (error.code === "ENOENT") return null; throw error; } };
const HEX = /^[0-9a-f]{64}$/u;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const byUtf8 = (a, b) => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));

function main() {
  if (!PACKAGE || !POLICY || !SOURCE || !PRIVATE_MAPPING) fail("usage: build-package.mjs --policy <private.json> --source <internal.zip> --package <study folder> --private-mapping <private-mapping.json> [--check] [--expect <sha256>]");
  if (EXPECT !== undefined && !HEX.test(EXPECT)) fail("--expect takes the 64-hex SHA-256 of SHA256SUMS");
  const packageDir = resolve(PACKAGE);
  checkStudyFolder(packageDir);
  const policy = loadPolicy(packageDir);

  const disk = existsSync(packageDir) ? walk(packageDir) : { files: [], links: [] };
  if (disk.links.length) fail(`symbolic links in the study folder: ${list(disk.links)}. Replace them with the files themselves.`);
  const { out: built, privateMapping, secrets, literals } = fromSource(policy);
  const mapping = csvObjects(built.get("evidence/MAPPING.csv").toString("utf8"), "evidence/MAPPING.csv");

  // the study folder is closed: nothing on disk but what this build accounts for
  const authored = policy.authored.map((a) => a.path);
  const stray = V.unexpectedFiles(disk.files, mapping, authored).filter((p) => !owned(p));
  if (stray.length) fail(`files in the study folder that no rule accounts for: ${list(stray)}. Remove them, or name hand-written ones under "authored" in the policy, with their SHA-256.`);
  // a hand-written file is published only as the version the policy approves, by its SHA-256
  for (const a of policy.authored) {
    if (owned(a.path)) fail(`"authored" names ${a.path}, which the build writes itself`);
    if (!disk.files.includes(a.path)) fail(`"authored" names ${a.path}, which is not in the study folder`);
    const info = lstatSync(join(packageDir, a.path));
    if (info.nlink > 1) fail(`the hand-written ${a.path} is a hard link (the same file has ${info.nlink} names); give it a file of its own`);
    const bytes = readFileSync(join(packageDir, a.path));
    if (sha256(bytes) !== a.sha256) fail(`the hand-written ${a.path} is not the approved version: its SHA-256 is ${sha256(bytes)}, the policy approves ${a.sha256}. Review it, then put its SHA-256 under "authored".`);
    built.set(a.path, bytes);
  }
  for (const [p, b] of derived(policy, built, mapping)) built.set(p, b);
  const all = [...built.keys()].filter((p) => p !== "SHA256SUMS").sort();
  built.set("SHA256SUMS", Buffer.from(`${all.map((p) => `${sha256(built.get(p))}  ${p}`).join("\n")}\n`, "utf8"));

  // the last gate: every file that would be written, SHA256SUMS included, and every file name, against every private rule
  gate(policy, built, mapping, secrets, literals);

  const digest = sha256(built.get("SHA256SUMS"));
  if (EXPECT && digest !== EXPECT) fail(`SHA256SUMS comes out with SHA-256 ${digest}, not the ${EXPECT} given with --expect`);

  if (CHECK) {
    const problems = [];
    for (const [p, b] of built) if (!disk.files.includes(p) || !readFileSync(join(packageDir, p)).equals(b)) problems.push(`differs from a fresh build: ${p}`);
    for (const p of disk.files) if (!built.has(p)) problems.push(`not in a fresh build: ${p}`);
    if (!existsSync(PRIVATE_MAPPING) || !readFileSync(PRIVATE_MAPPING).equals(privateMapping)) problems.push("the private mapping differs from a fresh build");
    if (problems.length) fail(problems.join("\n"));
    console.log(`the study folder and the private mapping match a fresh build from the internal archive: ${built.size} files`);
  } else {
    materialize(packageDir, built);
    writePrivate(PRIVATE_MAPPING, privateMapping);
    const g0 = JSON.parse(built.get("verification/g0-integrity.json").toString("utf8"));
    console.log(`wrote ${built.size} files; members ${JSON.stringify(g0.dispositions)}; the private mapping is at ${PRIVATE_MAPPING}`);
  }
  console.log(`SHA-256 of SHA256SUMS: ${digest}${EXPECT ? " (equal to the value given with --expect)" : " (approve this value and record it outside the study)"}`);
}

/**
 * The study folder is a real folder, and inside a Git working tree every folder from the tree's root down
 * to it is real too: a link anywhere on that path would send the build, and so the study, somewhere else.
 */
function checkStudyFolder(packageDir) {
  const info = lstatOrNull(packageDir);
  if (info?.isSymbolicLink()) fail(`the study folder ${PACKAGE} is a symbolic link; build into the real folder`);
  if (info && !info.isDirectory()) fail(`the study folder ${PACKAGE} is not a folder`);
  let root;
  for (let d = dirname(packageDir); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) { root = d; break; }
    if (dirname(d) === d) break;
  }
  if (!root) return;
  const parts = relative(root, packageDir).split(sep);
  for (let i = 1; i < parts.length; i += 1) {
    if (lstatOrNull(join(root, ...parts.slice(0, i)))?.isSymbolicLink()) fail(`${parts.slice(0, i).join("/")} is a symbolic link between the working tree ${root} and the study folder; the study must sit in real folders of the repository`);
  }
}

/** a private file: a plain file of its own (no symbolic or hard link), outside the study folder and outside any Git working tree */
function checkPrivate(path, what, packageDir) {
  const info = lstatOrNull(path);
  if (info?.isSymbolicLink()) fail(`the ${what} ${path} is a symbolic link; give the path of a plain file of its own`);
  if (info && !info.isFile()) fail(`the ${what} ${path} is not a plain file`);
  if (info && info.nlink > 1) fail(`the ${what} ${path} is a hard link (the same file has ${info.nlink} names); give it a file of its own`);
  const dir = realpathSync(dirname(resolve(path)));
  const full = join(dir, basename(path));
  const pkg = existsSync(packageDir) ? realpathSync(packageDir) : packageDir;
  if (full === pkg || full.startsWith(`${pkg}${sep}`)) fail(`the ${what} is inside the study folder; keep it outside the study folder and outside any Git working tree`);
  for (let d = dir; ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) fail(`the ${what} is inside the Git working tree ${d}; keep it outside any repository`);
    if (dirname(d) === d) break;
  }
  return { full, info };
}
const sameFile = (a, b) => Boolean(a && b) && a.dev === b.dev && a.ino === b.ino;

/** the private policy, from a place that cannot be committed, with no field the build does not know */
function loadPolicy(packageDir) {
  if (!existsSync(POLICY)) fail(`no policy at ${POLICY}`);
  const policyFile = checkPrivate(POLICY, "private policy", packageDir);
  const mappingFile = checkPrivate(PRIVATE_MAPPING, "private mapping", packageDir);
  if (mappingFile.full === policyFile.full || sameFile(mappingFile.info, policyFile.info)) fail("the private mapping is the same file as the private policy; give each a path of its own");
  if (existsSync(SOURCE) && (mappingFile.full === realpathSync(SOURCE) || sameFile(mappingFile.info, statSync(SOURCE)))) fail("the private mapping is the same file as the source ZIP; give it a path of its own");
  const policy = JSON.parse(readFileSync(POLICY, "utf8"));
  const KEYS = ["schema", "record", "edition", "date", "source", "salt", "approve", "screenshots", "withhold", "redact", "forbid", "maskPaths", "publishPaths", "reasons", "g0", "authored", "images", "study"];
  const unknown = Object.keys(policy).filter((k) => !KEYS.includes(k));
  if (unknown.length) fail(`the policy has fields the build does not know: ${unknown.join(", ")}`);
  if (policy.schema !== 4) fail("the policy must say schema 4 (hand-written files under authored as { path, sha256 }, internal paths shown only under publishPaths, g0.moved with a base)");
  for (const k of ["record", "edition", "date"]) if (typeof policy[k] !== "string") fail(`the policy needs ${k}`);
  if (!HEX.test(policy.salt ?? "")) fail("the policy needs salt: 64 random hex digits, generated once and kept private (it makes the private mapping's published SHA-256 unguessable)");
  if (typeof policy.approve?.note !== "string" || policy.approve.note === "" || !Array.isArray(policy.approve.sha256)) fail("the policy needs approve: { note (who approved the contents, and how), sha256: [every content that may be published] }");
  if (policy.source?.disclose !== undefined && (typeof policy.source.disclose?.note !== "string" || policy.source.disclose.note === "")) fail("source.disclose needs a note: who approved publishing the internal archive's name, SHA-256 and size");
  policy.g0 ??= {};
  policy.g0.allowMissing ??= [];
  policy.g0.moved ??= [];
  policy.authored ??= [];
  policy.maskPaths ??= [];
  policy.publishPaths ??= [];
  policy.images ??= {};
  policy.images.iccProfiles ??= [];
  for (const a of policy.authored) if (!isObject(a) || typeof a.path !== "string" || !HEX.test(a.sha256 ?? "")) fail("each authored entry is { path, sha256 }: the hand-written file and the SHA-256 of its approved version");
  for (const f of policy.forbid) if (typeof f.pattern !== "string" || typeof f.why !== "string") fail("each forbid rule needs a pattern and a why");
  // GEMINI-06: g and y make a search start at lastIndex or only there; a scan rule takes only i, m, s and u, each once
  policy.forbid.forEach((f, i) => { if (f.flags !== undefined && (typeof f.flags !== "string" || !/^(?!.*(.).*\1)[imsu]*$/u.test(f.flags))) fail(`forbid rule ${i + 1}: flags may be only i, m, s and u, each at most once`); });
  for (const a of [...policy.g0.allowMissing, ...policy.g0.moved, ...policy.maskPaths]) if (typeof a.reason !== "string" || a.reason === "") fail("every g0.allowMissing, g0.moved and maskPaths entry needs a reason");
  for (const m of policy.g0.moved) if (typeof m.list !== "string" || typeof m.base !== "string" || !(m.base === "" || m.base.endsWith("/"))) fail("each g0.moved entry is { list, base, reason }: base is the folder the list's paths are relative to (\"\" for the archive's top level, else ending in \"/\")");
  for (const r of policy.publishPaths) if (!Array.isArray(r.match) || typeof r.note !== "string" || r.note === "") fail("each publishPaths rule is { match: [globs], note }: which internal paths may be shown, and who approved it");
  for (const p of policy.images.iccProfiles) if (!HEX.test(p.sha256 ?? "") || typeof p.reason !== "string" || p.reason === "") fail("each images.iccProfiles entry is { sha256, reason }: a colour profile the pictures may carry");
  const STUDY = ["matrix", "statsFile", "statistics", "contract", "notRecounted", "groups", "replies"];
  const unknownStudy = Object.keys(policy.study ?? {}).filter((k) => !STUDY.includes(k));
  if (unknownStudy.length) fail(`the policy's study has fields the build does not know: ${unknownStudy.join(", ")}`);
  return policy;
}

/** a glob over member paths: `*` is any run of characters other than "/", `**` any run at all; "!/" counts as "/" in both */
function globRe(raw) {
  const glob = norm(raw);
  let re = "";
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") { re += ".*"; i += 1; } else if (c === "*") re += "[^/]*";
    else re += c.replace(/[.+?^${}()|[\]\\]/gu, "\\$&");
  }
  return new RegExp(`^${re}$`, "u");
}
const matches = (glob, path) => globRe(glob).test(norm(path));

/** "01-A1" → "R1", "02-A2-model-selector" → "R2-model-selector", "A0-config" or "B0" → "config" */
function normalizeRole(raw) {
  const r = raw.replace(/^\d+-/u, "");
  if (/^[AB]0(-config)?$/u.test(r)) return "config";
  const m = r.match(/^[AB](\d)(.*)$/u);
  return m ? `R${m[1]}${m[2]}` : r;
}

/** reasons the build gives itself; a policy may word them otherwise */
const BUILT_IN_REASONS = {
  "original-hash": {
    en: "SHA-256 of unpublished content hidden",
    zh: "隐去未公开内容的 SHA-256",
    why: {
      en: "The file names, by SHA-256, content the public cannot check: a ZIP container, a withheld or redacted original, or a file changed for this same reason. Such a hash could confirm a guess at what is not published, so each one is replaced with a notice.",
      zh: "该文件以 SHA-256 提及公众无法核对的内容：ZIP 容器、不公开或脱敏前的原件，或同样因此改动的文件。这类摘要可能被用来验证对未公开内容的猜测，因此逐个替换为说明文字。",
    },
    impact: {
      en: "Only the hidden lines are lost, and the public could not have checked them anyway; the build checked every line of every SHA-256 list against the internal archive (verification/g0-integrity.json).",
      zh: "只损失被隐去的那些行，而这些行公众本来也无法核对；构建时已逐行对照内部归档核对所有 SHA-256 清单（见 verification/g0-integrity.json）。",
    },
  },
};

/** Every member's fate, the files it puts in the study, and the private full mapping. */
function fromSource(policy) {
  const out = new Map();
  const reasons = { ...BUILT_IN_REASONS, ...policy.reasons };
  const source = readFileSync(SOURCE);
  // GEMINI-07: a refusal names the policy field, not the value, even in a private log
  if (sha256(source) !== policy.source.sha256) fail("the source ZIP is not the one the policy names: its SHA-256 is not source.sha256");
  if (source.length !== policy.source.bytes) fail("the source ZIP has a different size from the one the policy names");
  let read;
  try {
    read = readZipDeep(source, policy.source.file);
  } catch (error) {
    fail(error.message);
  }
  // member IDs follow the paths, not the archive's order: the order a ZIP was written in is not published
  const width = Math.max(4, String(read.length).length);
  const members = [...read].sort((a, b) => byUtf8(a.path, b.path)).map((m, i) => ({ ...m, id: `M${String(i + 1).padStart(width, "0")}`, sha256: sha256(m.bytes) }));
  const leaves = members.filter((m) => !m.container);
  const byPath = new Map(members.map((m) => [norm(m.path), m]));

  // The name a member is shown under in public: its own path only where a publishPaths rule approves it
  // and no maskPaths rule hides it; otherwise a neutral label with its member ID.
  const maskUsed = new Set();
  const publishUsed = new Set();
  const maskOf = (path) => policy.maskPaths.find((r) => r.match.some((g) => matches(g, path)));
  const publishOf = (path) => policy.publishPaths.find((r) => r.match.some((g) => matches(g, path)));
  const pathPublished = (path) => !maskOf(path) && Boolean(publishOf(path));
  const shownOf = new Map(members.map((m) => {
    const mask = maskOf(m.path);
    if (mask) { maskUsed.add(mask); return [m.path, `[${mask.as} · ${m.id}]`]; }
    const approved = publishOf(m.path);
    if (approved) { publishUsed.add(approved); return [m.path, m.path]; }
    return [m.path, `[path not published · ${m.id}]`];
  }));
  for (const r of policy.maskPaths) if (!maskUsed.has(r)) fail(`maskPaths rule "${r.as}" matches nothing`);
  policy.publishPaths.forEach((r, i) => { if (!publishUsed.has(r) && !members.some((m) => r.match.some((g) => matches(g, m.path)))) fail(`publishPaths rule ${i + 1} matches nothing`); });
  const shown = (path) => shownOf.get(path) ?? shownOf.get(byPath.get(norm(path))?.path) ?? "[path not published]";

  // PUB-G0: every SHA-256 list inside the archive is checked against the bytes it lists. A listed path
  // is looked up in the list's own folder, then under the one base g0.moved declares for that list.
  const allowed = policy.g0.allowMissing.map((a) => ({ ...a, used: false }));
  const moved = policy.g0.moved.map((a) => ({ ...a, used: false }));
  const sha256Lists = members.filter((m) => /(^|\/)SHA256SUMS(\.txt)?$/u.test(norm(m.path))).map((listed) => {
    const p = norm(listed.path);
    const own = p.slice(0, p.lastIndexOf("/") + 1);
    const lines = listed.bytes.toString("utf8").split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
    const entries = lines.map((l) => l.match(/^([0-9a-f]{64})\s+\*?(.+)$/u));
    if (entries.some((e) => !e)) fail(`PUB-G0: ${listed.id} ${shown(listed.path)} has a line that is not "<sha256>  <path>"`);
    const ack = moved.find((a) => a.list === listed.path);
    // a listed path is shown as written only where the path it names may be shown
    const showListed = (full, rel, n) => (pathPublished(full) ? rel : `[listed path not published · ${listed.id} line ${n}]`);
    const result = { list: shown(listed.path), member: listed.id, entries: entries.length, matchAtPath: 0, matchElsewhere: 0, elsewhere: [], movedBase: null, movedReason: null, mismatch: [], missingAllowed: [], missing: [] };
    const broken = { mismatch: [], missing: [] };
    entries.forEach(([, hash, raw], i) => {
      const rel = raw.replace(/^\.\//u, "");
      const here = byPath.get(`${own}${rel}`);
      if (here) { if (here.sha256 === hash) result.matchAtPath += 1; else broken.mismatch.push(rel); return; }
      const there = ack ? byPath.get(`${norm(ack.base)}${rel}`) : undefined;
      if (there) {
        if (there.sha256 !== hash) { broken.mismatch.push(`${rel} (at ${ack.base}${rel})`); return; }
        ack.used = true;
        result.matchElsewhere += 1;
        result.elsewhere.push({ listed: showListed(there.path, rel, i + 1), foundAt: shown(there.path) });
        return;
      }
      const ok = allowed.find((a) => a.list === listed.path && a.path === rel);
      if (ok) { ok.used = true; result.missingAllowed.push({ path: showListed(`${own}${rel}`, rel, i + 1), reason: ok.reason }); } else broken.missing.push(rel);
    });
    if (ack && result.matchElsewhere) {
      result.movedBase = ack.base === "" || pathPublished(ack.base) || [...byPath.keys()].some((k) => k.startsWith(norm(ack.base)) && pathPublished(k)) ? ack.base : "[not published]";
      result.movedReason = ack.reason;
    }
    result.broken = broken;
    return result;
  });
  const broken = sha256Lists.filter((c) => c.broken.mismatch.length || c.broken.missing.length);
  if (broken.length) {
    fail(`PUB-G0: ${broken.map((c) => `${c.member} ${c.list}: ${c.broken.mismatch.length} listed hashes do not match (${list(c.broken.mismatch)}); ${c.broken.missing.length} listed files are not in the archive (${list(c.broken.missing)})`).join("; ")}. A listed path is looked up in the list's own folder, then under the base g0.moved declares for the list; a file missing for a known reason goes under g0.allowMissing with the reason; a mismatch has no exception.`);
  }
  for (const a of allowed) if (!a.used) fail(`g0.allowMissing names ${a.list} → ${a.path}, which is not missing`);
  for (const a of moved) if (!a.used) fail(`g0.moved names ${a.list} with base ${JSON.stringify(a.base)}, which resolves no listed file that is not at its own path`);
  for (const c of sha256Lists) delete c.broken;

  // screenshots: the canonical public name of each screenshot's bytes is the first member a rule names
  const screenshotName = (path) => {
    for (const rule of policy.screenshots.rules) {
      const m = norm(path).match(new RegExp(rule.pattern, "u"));
      if (!m) continue;
      const g = m.groups;
      // own keys only (GEMINI-01): a path segment such as "constructor" must not find Object.prototype
      const raw = V.own(rule.roles, g.role) ?? g.role;
      const group = rule.group ?? V.own(rule.groups, g.group) ?? V.own(rule.groupFromRole, raw[0]);
      const kase = g.case ? Number(g.case) : V.own(rule.cases, g.casekey);
      const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
      if (!group || !kase) fail(`screenshot rule ${rule.pattern} gives no group or case for ${shown(path)}`);
      if (!V.has(IMAGE_KINDS, ext)) fail(`screenshot rule ${rule.pattern} names ${shown(path)}, which is not a picture (.webp, .png, .jpg or .jpeg)`);
      return `evidence/screenshots/${group}/c${kase}-${normalizeRole(raw)}.${ext}`;
    }
    return undefined;
  };
  const shotBySha = new Map();
  for (const m of leaves) {
    const name = screenshotName(m.path);
    if (name && !shotBySha.has(m.sha256)) shotBySha.set(m.sha256, name);
  }
  const shotNames = new Map();
  for (const [sha, name] of shotBySha) {
    if (shotNames.has(name)) fail(`two different screenshots would both be ${name}`);
    shotNames.set(name, sha);
  }

  // withholding is by content: a glob names members, and every member with the same bytes is withheld too
  const heldBySha = new Map();
  for (const m of leaves) {
    const rule = policy.withhold.find((w) => w.match.some((g) => matches(g, m.path)));
    if (rule && !heldBySha.has(m.sha256)) heldBySha.set(m.sha256, { reason: rule.reason, first: m.id });
  }
  for (const w of policy.withhold) for (const g of w.match) if (!members.some((m) => matches(g, m.path))) fail(`withhold rule matches nothing: ${g}`);
  const redactBySha = new Map(policy.redact.map((r, i) => [r.sha256, { ...r, n: i + 1 }]));
  const approved = new Set(policy.approve.sha256);
  for (const r of policy.redact) {
    if (!leaves.some((m) => m.sha256 === r.sha256)) fail(`redact rule ${redactBySha.get(r.sha256).n} names bytes that are not in the archive`);
    if (heldBySha.has(r.sha256)) fail(`redact rule ${redactBySha.get(r.sha256).n} names content that is also withheld; withholding wins, so remove one of the two rules`);
    if (shotBySha.has(r.sha256)) fail(`redact rule ${redactBySha.get(r.sha256).n} names a screenshot; a screenshot is published byte for byte or withheld, never edited as text`);
  }
  for (const sha of approved) if (heldBySha.has(sha)) fail(`approve lists content that is withheld (${heldBySha.get(sha).first}); withholding wins, so remove one of the two`);

  // A published text may name, by SHA-256, only contents the public can check: those published byte for
  // byte. The hash of anything else (a container, a withheld or redacted original, or a text changed for
  // this very reason) could confirm a guess at what the public does not see, so it is replaced with a
  // notice. Found by elimination: a text that names a hidden hash will change, so its own hash is hidden
  // too, and the texts that name it change in turn, until nothing moves.
  const allHashes = new Set(members.map((m) => m.sha256));
  const firstOf = new Map();
  for (const m of members) if (!firstOf.has(m.sha256)) firstOf.set(m.sha256, m);
  const same = new Set(leaves.filter((m) => !heldBySha.has(m.sha256) && !redactBySha.has(m.sha256)).map((m) => m.sha256));
  const HEX64 = /[0-9a-fA-F]{64}/gu;
  for (let moving = true; moving; ) {
    moving = false;
    for (const sha of [...same]) {
      const m = firstOf.get(sha);
      if (!isText(m.path)) continue;
      const names = m.bytes.toString("utf8").match(HEX64) ?? [];
      if (names.some((t) => allHashes.has(t.toLowerCase()) && !same.has(t.toLowerCase()))) { same.delete(sha); moving = true; }
    }
  }
  const hidden = new Set([...allHashes].filter((h) => !same.has(h)));
  const NOTICE = "(SHA-256 not published: see evidence/WITHHELD.md)";

  // each member's fate
  const rows = [];
  const unapproved = [];
  const usedApprovals = new Set();
  for (const m of members) {
    const row = { id: m.id, internal: m.path, shown: shown(m.path), sha256: m.sha256, bytes: m.bytes.length, disposition: "", public: "", publicSha256: "", reason: "", replacements: 0, sameBytesAs: "" };
    rows.push(row);
    if (m.container) { Object.assign(row, { disposition: "container", reason: "container" }); continue; }
    const held = heldBySha.get(m.sha256);
    if (held) { Object.assign(row, { disposition: "withheld", reason: held.reason, sameBytesAs: held.first === m.id ? "" : held.first }); continue; }
    if (!approved.has(m.sha256)) { unapproved.push(`${m.id} ${row.shown}`); continue; }
    usedApprovals.add(m.sha256);
    const shot = shotBySha.get(m.sha256);
    if (shot) {
      Object.assign(row, { disposition: out.has(shot) ? "duplicate" : "published", public: shot, publicSha256: m.sha256 });
      out.set(shot, m.bytes);
      continue;
    }
    let bytes = m.bytes;
    const red = redactBySha.get(m.sha256);
    if (red) {
      if (!isText(m.path)) fail(`redact rule ${red.n} names ${m.id} ${row.shown}, which is not a text file`);
      let text = bytes.toString("utf8");
      red.replace.forEach((rep, j) => {
        const n = text.split(rep.find).length - 1;
        // the count, never the text: the log must not repeat what is being removed
        if (n !== rep.count) fail(`redact rule ${red.n}.${j + 1} (${red.reason}) for ${m.id} ${row.shown}: found ${n} times, the policy expects ${rep.count}`);
        text = text.replaceAll(rep.find, rep.with);
        row.replacements += n;
      });
      bytes = Buffer.from(text, "utf8");
    }
    let masked = 0;
    if (isText(m.path)) {
      const text = bytes.toString("utf8").replace(HEX64, (t) => (hidden.has(t.toLowerCase()) ? ((masked += 1), NOTICE) : t));
      if (masked) { bytes = Buffer.from(text, "utf8"); row.replacements += masked; row.hashesHidden = masked; }
    }
    if (same.has(m.sha256) !== bytes.equals(m.bytes)) fail(`internal error: ${m.id} changed where it should not, or kept a hidden hash`);
    const hash = sha256(bytes);
    const ext = /SHA256SUMS$/u.test(m.path) ? "txt" : m.path.slice(m.path.lastIndexOf(".") + 1).toLowerCase().replace(/[^a-z0-9]/gu, "") || "bin";
    const name = `evidence/files/${hash.slice(0, 16)}.${ext}`;
    const changed = red || masked > 0;
    const disposition = out.has(name) ? "duplicate" : changed ? "redacted" : "published";
    Object.assign(row, { disposition, public: name, publicSha256: hash, reason: red ? red.reason : masked ? "original-hash" : "" });
    out.set(name, bytes);
  }
  if (unapproved.length) fail(`${unapproved.length} member(s) are neither approved nor withheld, and nothing is published without approval: ${list(unapproved)}. Review each content, then add its SHA-256 to approve.sha256 or withhold it.`);
  const stale = policy.approve.sha256.flatMap((sha, i) => (usedApprovals.has(sha) ? [] : [`approve.sha256 entry ${i + 1}`]));
  if (stale.length) fail(`approve lists ${stale.length} content(s) the archive does not hold: ${list(stale)}`);
  for (const code of new Set(rows.map((r) => r.reason).filter(Boolean))) if (!V.has(reasons, code)) fail(`no text for reason "${code}" in the policy`);

  // MAPPING.csv: one row per internal member, by member ID. The internal SHA-256 and size are given only
  // where the public file is the same bytes: for anything else they would describe content the public
  // cannot check (a hash to confirm guesses with, a size that tells how much was removed or withheld).
  const csv = (v) => (/[",\r\n]/u.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
  const untouched = (r) => r.public !== "" && r.publicSha256 === r.sha256;
  const cells = (r) => [r.id, r.shown, untouched(r) ? r.sha256 : "", untouched(r) ? r.bytes : "", r.disposition, r.public, r.publicSha256, r.reason];
  const mapping = [MAPPING_COLUMNS.join(","), ...rows.map((r) => cells(r).map(csv).join(","))].join("\n");
  out.set("evidence/MAPPING.csv", Buffer.from(`${mapping}\n`, "utf8"));

  // WITHHELD.md: the policy's reasons and the members each one covers (IDs and shown names; no hashes, no
  // sizes, and no word on which withheld members share bytes)
  const by = (d) => rows.filter((r) => r.disposition === d);
  const listedHere = (r) => r.disposition === "withheld" || r.disposition === "redacted" || (r.disposition === "duplicate" && r.reason);
  const link = (p) => p.replace(/^evidence\//u, "");
  const withheldMd = [
    `# Withheld and changed material · ${policy.record} ${policy.edition}`,
    "",
    "Every member of the internal archive is listed in [MAPPING.csv](MAPPING.csv) under a member ID, with what happened to it. This page explains the members that are not published exactly as they are: why, and what each gap costs someone checking the study. For a redacted file it gives the number of replacements, not the removed text. For these members MAPPING.csv gives no internal SHA-256 and no size, because the hash of an original would let anyone confirm a guess at what was removed, and its size would tell how much; the full mapping is kept privately, and its SHA-256 is published in [verification/g0-integrity.json](../verification/g0-integrity.json) as a commitment. The list is itself part of the publication review.",
    "",
    "内部归档的每个成员都以成员编号列在 [MAPPING.csv](MAPPING.csv)，附去向。本页说明哪些成员没有原样公开、为什么，以及每处缺口对第三方复核有什么影响。脱敏文件只写替换次数，不写被删去的原文。这些成员在 MAPPING.csv 里不给内部 SHA-256，也不给大小：原件的摘要能让人验证对被删内容的猜测，大小则会透露删去了多少。完整映射另行私下保存，其 SHA-256 作为承诺值公布在 [verification/g0-integrity.json](../verification/g0-integrity.json)。本清单本身也接受发布审查。",
    "",
    ...Object.entries(reasons).filter(([code]) => code !== "container").flatMap(([code, r]) => {
      const these = rows.filter((x) => x.reason === code && listedHere(x));
      if (these.length === 0) return [];
      return [
        `## ${r.en} · ${r.zh}`,
        "",
        `- **Why.** ${r.why.en}`,
        `- **理由。** ${r.why.zh}`,
        `- **Effect on review.** ${r.impact.en}`,
        `- **对复核的影响。** ${r.impact.zh}`,
        `- **Members · 成员 (${these.length}):**`,
        ...these.map((x) => `  - ${x.id} \`${x.shown}\`${x.public ? ` → [${x.public}](${link(x.public)})${x.replacements ? ` · ${x.replacements} replacement${x.replacements > 1 ? "s" : ""} · 替换 ${x.replacements} 处` : ""}${x.hashesHidden && x.reason !== "original-hash" ? ` (${x.hashesHidden} of them hidden hashes · 其中 ${x.hashesHidden} 处为隐去的摘要)` : ""}` : " · withheld · 不公开"}`),
        "",
      ];
    }),
    "## Totals · 合计",
    "",
    `${by("published").length} published as they are, ${by("redacted").length} published redacted, ${by("withheld").length} withheld, ${by("duplicate").length} copies of a file published once, ${by("container").length} ZIP containers whose members are listed one by one.`,
    "",
    `原样公开 ${by("published").length} 个，脱敏后公开 ${by("redacted").length} 个，不公开 ${by("withheld").length} 个，重复副本 ${by("duplicate").length} 个（只公开一份），ZIP 容器 ${by("container").length} 个（其成员逐一列出）。`,
    "",
  ].join("\n");
  out.set("evidence/WITHHELD.md", Buffer.from(withheldMd, "utf8"));

  // INDEX.md: the internal tree by member ID, each member linked to its public file
  const label = { published: "", redacted: " · redacted 脱敏", duplicate: " · same bytes as 同一文件", withheld: " · withheld 不公开" };
  const groups = new Map();
  for (const r of rows) {
    if (r.disposition === "container") continue;
    const cut = r.internal.lastIndexOf("!/");
    const box = cut < 0 ? "" : r.internal.slice(0, cut);
    if (!groups.has(box)) groups.set(box, []);
    groups.get(box).push(r);
  }
  const disclosed = policy.source.disclose !== undefined;
  const archiveName = disclosed ? `\`${policy.source.file}\`` : "(its file name is not published)";
  const index = [
    `# Index of the internal archive · ${policy.record} ${policy.edition}`,
    "",
    `The internal archive ${archiveName}, member by member: each under its member ID and, where its path is published, under its own name. Each name links to the public copy; a ZIP inside the archive is a section of its own. [MAPPING.csv](MAPPING.csv) holds the same list, and [WITHHELD.md](WITHHELD.md) explains every gap.`,
    "",
    `内部归档${disclosed ? ` ${archiveName} ` : "（文件名不公开）"}逐个成员列出：每个成员给出成员编号，路径获准公开的再给出原文件名；每个名字都链接到公开副本，归档里的每个 ZIP 单列一节。同一清单见 [MAPPING.csv](MAPPING.csv)，所有缺口的说明见 [WITHHELD.md](WITHHELD.md)。`,
    "",
    ...[...groups].flatMap(([box, these]) => [
      `## ${box ? `\`${shown(box)}\`` : "Top level · 顶层"}`,
      "",
      ...these.map((r) => {
        const name = r.shown === r.internal ? (box && shown(box) === box ? r.internal.slice(box.length + 2) : r.internal) : r.shown;
        return r.public ? `- ${r.id} [\`${name}\`](${link(r.public)})${label[r.disposition]}` : `- ${r.id} \`${name}\`${label[r.disposition]}`;
      }),
      "",
    ]),
  ].join("\n");
  out.set("evidence/INDEX.md", Buffer.from(index, "utf8"));

  // the private full mapping: every hash, salted so that its published SHA-256 cannot be used to test guesses
  const privateMapping = json({
    note: "PRIVATE. Full mapping of the internal archive to the public study. Never publish this file: it holds the SHA-256 of redacted and withheld originals. Its SHA-256 is published in verification/g0-integrity.json.",
    record: policy.record,
    edition: policy.edition,
    salt: policy.salt,
    source: policy.source,
    members: rows.map((r) => ({ id: r.id, path: r.internal, sha256: r.sha256, bytes: r.bytes, disposition: r.disposition, public: r.public, publicSha256: r.publicSha256, reason: r.reason, replacements: r.replacements, sameBytesAs: r.sameBytesAs })),
  });

  const g0 = {
    source: disclosed
      ? { file: policy.source.file, sha256: policy.source.sha256, bytes: source.length, disclosed: policy.source.disclose.note }
      : { note: "The internal archive's name, SHA-256 and size are not published; the build checked the archive against them, and the private mapping (committed below) records them." },
    members: members.length,
    leaves: leaves.length,
    distinctLeaves: new Set(leaves.map((m) => m.sha256)).size,
    memberOrder: "Member IDs follow the members' paths in UTF-8 byte order, not the order of the archive.",
    crc: "every member's CRC-32 matched its ZIP directory entry when read",
    sha256Lists,
    approval: { note: policy.approve.note, approvedContents: approved.size },
    privateMapping: { sha256: sha256(privateMapping), note: "SHA-256 of the private full mapping (every internal SHA-256 and size, with a private random salt). An auditor given that file can check it against this value; without the salt the value reveals nothing about what was withheld or removed." },
    dispositions: Object.fromEntries(DISPOSITIONS.map((d) => [d, by(d).length])),
  };
  out.set("verification/g0-integrity.json", json(g0));

  // what the gate looks for besides the policy's own rules: every unpublished SHA-256, the salt, the
  // archive's own SHA-256 when it is not disclosed, and every internal path maskPaths hides
  const secrets = new Map([...hidden].map((h) => [h, `the SHA-256 of ${firstOf.get(h).id}, which is not published byte for byte`]));
  secrets.set(policy.salt, "the policy's salt");
  if (!disclosed) secrets.set(policy.source.sha256, "the SHA-256 of the internal archive, which is not disclosed");
  const literals = members.filter((m) => maskOf(m.path)).flatMap((m) => [m.path, norm(m.path)].map((p) => ({ id: `the internal path of ${m.id}`, why: "a path maskPaths keeps private", text: p })));
  // GEMINI-07: an archive that is not disclosed keeps its file name private too
  if (!disclosed) for (const text of new Set([policy.source.file, basename(policy.source.file)])) literals.push({ id: "the internal archive's file name", why: "source.disclose is not set", text });
  return { out, privateMapping, secrets, literals };
}

/** every file under a folder, as folder-relative "/" paths; symbolic links are returned apart, never followed */
function walk(root, dir = "", links = []) {
  const files = [];
  for (const name of readdirSync(join(root, dir)).sort()) {
    const rel = dir ? `${dir}/${name}` : name;
    const info = lstatSync(join(root, rel));
    if (info.isSymbolicLink()) links.push(rel);
    else if (info.isDirectory()) files.push(...walk(root, rel, links).files);
    else files.push(rel);
  }
  return { files, links };
}

/** files derived from the study itself: verify.mjs, verification.json, data/stats.json, data/replies.json */
function derived(policy, built, mapping) {
  const out = new Map();
  out.set("verification/verify.mjs", readFileSync(TEMPLATE));
  const publicPath = (internal, what) => {
    const row = mapping.find((r) => r.internal_path === internal);
    if (!row?.public_path) fail(`the ${what} ${internal} is not published under its own path`);
    return row.public_path;
  };
  const S = policy.study;
  const config = {
    schema: 3,
    record: policy.record,
    edition: policy.edition,
    date: policy.date,
    study: {
      matrix: publicPath(S.matrix, "coding matrix"),
      statsFile: S.statsFile ? publicPath(S.statsFile, "statistics file") : null,
      statistics: S.statistics,
      contract: S.contract,
      notRecounted: S.notRecounted ?? {},
      groups: S.groups,
      replies: S.replies ?? null,
    },
    authored: policy.authored.map((a) => a.path).sort(),
    scan: policy.forbid.filter((f) => f.public === true).map((f) => ({ pattern: f.pattern, flags: f.flags ?? "u", why: f.why })),
    images: { iccProfiles: policy.images.iccProfiles.map((p) => ({ sha256: p.sha256, reason: p.reason })) },
  };
  // nothing of the private policy reaches the public file unless the closed schema of the public settings names it
  const schema = V.publicConfigProblems(config);
  if (schema.length) fail(`the public settings would hold what the schema does not allow:\n  ${schema.join("\n  ")}`);
  out.set("verification/verification.json", json(config));
  try {
    const rows = csvObjects(built.get(config.study.matrix).toString("utf8"), config.study.matrix);
    const contract = V.contractProblems(rows, config);
    if (contract.length) fail(`the coding matrix breaks the study's contract: ${contract.join("; ")}`);
    const stats = V.statsDocument(config, rows);
    if (config.study.statsFile) {
      const problems = V.statsFileProblems(stats, JSON.parse(built.get(config.study.statsFile).toString("utf8")), config.study.notRecounted, config.study.contract.statsFields);
      if (problems.length) fail(`the study's statistics file disagrees with the recount or the contract:\n  ${problems.join("\n  ")}`);
    }
    out.set("data/stats.json", json(stats));
    if (config.study.replies) out.set("data/replies.json", json(V.repliesDocument(config, rows, mapping)));
  } catch (error) {
    if (error instanceof BuildError) throw error;
    fail(error.message);
  }
  return out;
}

/** Every file of the study and every file name against every private rule; one hit stops the build before anything is written. */
function gate(policy, files, mapping, secrets, literals) {
  const internalOf = new Map();
  for (const r of mapping) if (r.public_path && !internalOf.has(r.public_path)) internalOf.set(r.public_path, `${r.id} ${r.internal_path}`);
  const literal = (id, why, text) => literalForms(text).map((bytes) => ({ id, why, literal: bytes }));
  const rules = [
    ...policy.forbid.map((f, i) => ({ id: `forbid rule ${i + 1}`, why: f.why, regex: new RegExp(f.pattern, f.flags ?? "u") })),
    ...policy.redact.flatMap((r, i) => r.replace.flatMap((x, j) => literal(`redact rule ${i + 1}.${j + 1}`, `text that redaction removes (${r.reason})`, x.find))),
    // a private pattern written out names the words it looks for, and is not matched by itself
    ...policy.forbid.flatMap((f, i) => (f.public === true ? [] : literal(`the pattern of forbid rule ${i + 1}`, "a private scan pattern, written out", f.pattern))),
    ...literals.flatMap((l) => literal(l.id, l.why, l.text)),
  ];
  const where = (p) => (internalOf.has(p) ? `${p} (from ${internalOf.get(p)})` : p);
  const seen = new Set();
  const problems = [];
  const add = (line) => { if (!seen.has(line)) { seen.add(line); problems.push(line); } };
  for (const h of scanFiles(files, rules)) add(`${where(h.path)}: ${h.id}, ${h.why}, at ${h.where}`);
  for (const h of scanFiles(new Map([...files.keys()].map((p) => [`${p}.txt`, Buffer.from(p, "utf8")])), rules)) add(`${h.path.slice(0, -4)}: its path matches ${h.id}, ${h.why}`);
  // no file may name an unpublished SHA-256 or the salt: not whole, not by its first 8 hex digits or more
  // (a short citation such as "46bd8f31…" is enough to confirm a guess), not broken into groups, not in base64
  for (const [p, bytes] of files) {
    const text = isText(p) ? bytes.toString("utf8") : bytes.toString("latin1");
    for (const h of secretHits(text, secrets)) add(`${where(p)}: ${h.label}, ${h.form}, at ${isText(p) ? "character" : "byte"} ${h.at}`);
    for (const h of secretHits(p, secrets)) add(`${p}: its path holds ${h.label}`);
  }
  const icc = new Map(policy.images.iccProfiles.map((x) => [x.sha256, x.reason]));
  const iccUsed = new Set();
  for (const [p, bytes] of files) {
    if (isText(p)) continue;
    // GEMINI-07: one parse per picture gives both the problems and the colour profiles
    const { image, problems: found } = V.pictureReport(p, bytes, icc);
    for (const problem of found) add(`${where(p)}: ${problem}`);
    for (const x of image?.iccProfiles ?? []) iccUsed.add(x);
  }
  for (const x of icc.keys()) if (!iccUsed.has(x)) add(`images.iccProfiles approves the colour profile ${x}, which no published picture carries`);
  if (problems.length) fail(`nothing was written; ${problems.length} problem(s) in the files the study would hold:\n  ${problems.join("\n  ")}`);
}

/**
 * Writes the study into a fresh staging folder beside it (every file created new, never through an
 * existing one), reads it back and compares it with what was built, and only then swaps it in.
 */
function materialize(packageDir, files) {
  const parent = dirname(packageDir);
  mkdirSync(parent, { recursive: true });
  const staging = mkdtempSync(join(realpathSync(parent), `.${basename(packageDir)}.staging-`));
  try {
    chmodSync(staging, 0o755);
    for (const [p, b] of files) {
      const target = join(staging, ...p.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, b, { flag: "wx" });
    }
    const staged = walk(staging);
    const want = [...files.keys()].sort();
    if (staged.links.length || [...staged.files].sort().join("\n") !== want.join("\n")) fail("internal error: the staged study does not hold exactly the files built");
    for (const p of want) if (!readFileSync(join(staging, p)).equals(files.get(p))) fail(`internal error: ${p} reads back different from what was built`);
    const before = lstatOrNull(packageDir);
    if (before?.isSymbolicLink()) fail(`the study folder ${PACKAGE} became a symbolic link during the build`);
    const aside = before ? `${staging}.old` : undefined;
    if (aside) renameSync(packageDir, aside);
    renameSync(staging, packageDir);
    if (aside) rmSync(aside, { recursive: true, force: true });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** the private mapping, written to a new file beside its place and renamed over it: never written through a link */
function writePrivate(path, bytes) {
  const full = join(realpathSync(dirname(resolve(path))), basename(path));
  const temp = join(dirname(full), `.${basename(full)}.${process.pid}.${Date.now()}.tmp`);
  try {
    writeFileSync(temp, bytes, { flag: "wx", mode: 0o600 });
    renameSync(temp, full);
  } finally {
    rmSync(temp, { force: true });
  }
}

try {
  main();
} catch (error) {
  // a known refusal prints its message only; anything else keeps its stack for debugging
  if (error instanceof BuildError) { console.error(`build-package: ${error.message}`); process.exitCode = 1; } else throw error;
}
