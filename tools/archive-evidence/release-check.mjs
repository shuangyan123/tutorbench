// PUB-G7 in two parts, kept apart so that neither leans on the other or on PUB-G8:
//
//   pack  --study <folder> --name <name> --out <zip> [--date <YYYY-MM-DD>]
//         Checks the study folder against its own SHA256SUMS (every file listed with its SHA-256, nothing
//         else, no links) and writes its deterministic ZIP: the same bytes the website's
//         evidencePackageZip gives. The date is the study's own (verification/verification.json); --date,
//         if given, must agree. The study's verification/verify.mjs must be this repository's verifier,
//         byte for byte. Prints the ZIP's SHA-256 and size, the SHA-256 of SHA256SUMS and the SHA-256 of the
//         verifier: the values a release record approves.
//
//   pre   --zip <candidate.zip> --record <release.json> [--study <folder>]
//         G7-pre, before anything is public. The candidate ZIP is the one the release record names (file
//         name, SHA-256, size). It unpacks cleanly into a fresh folder of its own, outside the repository,
//         holding the study and nothing else (with --study: exactly the files and bytes of that folder),
//         and the unpacked study passes every check of the trusted verifier with --expect <the record's
//         sums_sha256>.
//
//   post  --zip <downloaded.zip> --record <release.json>
//         G7-post, after the Release is published: the asset downloaded from the public Release (with
//         `gh release download` or a browser, never a local copy) is the ZIP the record names, and passes
//         the same unpacked check. The record of a published release must name the commit its tag points
//         to, the release date and a status of current or superseded; a candidate record is refused.
//
// The release record (release.json) is { study, version, tag, commit, sums_sha256, zip_name, zip_sha256,
// zip_bytes, verifier_sha256, released, status }. It lives outside the study: it is what ties these bytes
// to the approval.
//
// The trusted verifier (GEMINI-02). A candidate cannot vouch for itself, so the verify.mjs inside the ZIP is
// never run here. The checks run the verifier of this repository (verify-template.mjs next to this file),
// copied into its own folder apart from the study and pointed at it with --study; its SHA-256 must be the
// record's verifier_sha256, so the approval names the program that checked the bytes as well as the bytes.
// The ZIP's own verify.mjs must equal it byte for byte (it is what readers run later), and every named
// check must report PASS. Someone outside can do the same: fetch verify-template.mjs at the record's
// commit, compare its SHA-256 with verifier_sha256, and run it with --study <the unpacked folder>.
//
// Exit status 0 and a line "G7-pre PASS" or "G7-post PASS" on success; otherwise status 1 and the reason.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import console from "node:console";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { readZip, writeZip } from "./zip.mjs";

class CheckError extends Error {}
const fail = (message) => { throw new CheckError(message); };
const args = process.argv.slice(2);
const mode = args[0];
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const HEX = /^[0-9a-f]{64}$/u;
/** the verifier this repository holds: the only one these checks run (GEMINI-02) */
const TRUSTED = readFileSync(fileURLToPath(new URL("./verify-template.mjs", import.meta.url)));
/** the checks it reports, in order; "replies" only for a study with a replies document */
const CHECKS = ["layout", "SHA256SUMS", "MAPPING.csv", "statistics", "replies", "public scan", "release"];

/** every file under a folder, as "/" paths; a symbolic link fails */
function walk(root, dir = "") {
  const out = [];
  for (const name of readdirSync(join(root, dir)).sort()) {
    const rel = dir ? `${dir}/${name}` : name;
    const info = lstatSync(join(root, rel));
    if (info.isSymbolicLink()) fail(`${rel} is a symbolic link`);
    if (info.isDirectory()) out.push(...walk(root, rel));
    else out.push(rel);
  }
  return out;
}

/** the study's files, checked against its SHA256SUMS: { files: Map path → bytes (SHA256SUMS last), sums, date } */
function readStudy(folder) {
  const root = resolve(folder);
  if (lstatSync(root).isSymbolicLink()) fail(`the study folder ${folder} is a symbolic link`);
  const sums = readFileSync(join(root, "SHA256SUMS"));
  const listed = new Map();
  for (const line of sums.toString("utf8").split("\n").filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}(.+)$/u.exec(line);
    if (!m || m[2] === "SHA256SUMS" || m[2].split("/").some((p) => p === "" || p === "." || p === "..") || listed.has(m[2])) fail(`SHA256SUMS: bad line ${JSON.stringify(line.slice(0, 100))}`);
    listed.set(m[2], m[1]);
  }
  const onDisk = walk(root).filter((f) => f !== "SHA256SUMS");
  const unlisted = onDisk.filter((f) => !listed.has(f));
  if (unlisted.length) fail(`files SHA256SUMS does not list: ${unlisted.slice(0, 10).join(", ")}`);
  const files = new Map();
  for (const f of [...listed.keys()].sort()) {
    if (!onDisk.includes(f)) fail(`${f} is listed in SHA256SUMS but missing`);
    const bytes = readFileSync(join(root, f));
    if (sha256(bytes) !== listed.get(f)) fail(`${f} does not have the SHA-256 SHA256SUMS lists`);
    files.set(f, bytes);
  }
  files.set("SHA256SUMS", sums);
  const settings = JSON.parse(files.get("verification/verification.json")?.toString("utf8") ?? "null");
  if (typeof settings?.date !== "string") fail("verification/verification.json gives no date");
  return { files, sums, date: settings.date };
}

function pack() {
  const [study, name, out] = [opt("--study"), opt("--name"), opt("--out")];
  if (!study || !name || !out) fail("usage: release-check.mjs pack --study <folder> --name <name> --out <zip> [--date <YYYY-MM-DD>]");
  if (!/^[a-z0-9-]+$/u.test(name)) fail(`bad study name ${name}`);
  const { files, sums, date } = readStudy(study);
  if (opt("--date") !== undefined && opt("--date") !== date) fail(`--date ${opt("--date")} is not the study's own date ${date}`);
  if (!files.get("verification/verify.mjs")?.equals(TRUSTED)) fail(`the study's verification/verify.mjs is not this repository's verifier (SHA-256 ${sha256(TRUSTED)}); build the study again`);
  const zip = writeZip([...files].map(([f, bytes]) => ({ name: `${name}/${f}`, bytes })), date);
  writeFileSync(out, zip, { flag: "wx" });
  console.log(`wrote ${out}: ${files.size} files`);
  console.log(`ZIP SHA-256 ${sha256(zip)} · ${zip.length} bytes · SHA256SUMS SHA-256 ${sha256(sums)} · verifier SHA-256 ${sha256(TRUSTED)}`);
}

/** the release record, with the fields every check needs */
function readRecord(path) {
  const r = JSON.parse(readFileSync(path, "utf8"));
  if (r === null || typeof r !== "object" || Array.isArray(r)) fail("the release record is not a JSON object");
  for (const k of ["study", "version", "tag", "zip_name"]) if (typeof r[k] !== "string" || r[k] === "") fail(`the release record needs ${k}`);
  // the study name becomes a folder under the scratch folder: one plain name, nothing that climbs out
  if (!/^[a-z0-9-]+$/u.test(r.study)) fail(`the release record's study ${JSON.stringify(r.study)} is not a plain name (a-z, 0-9, -)`);
  for (const k of ["sums_sha256", "zip_sha256", "verifier_sha256"]) if (!HEX.test(r[k] ?? "")) fail(`the release record needs ${k}: 64 lowercase hex digits`);
  if (!Number.isInteger(r.zip_bytes) || r.zip_bytes <= 0) fail("the release record needs zip_bytes, a whole number above 0");
  if (sha256(TRUSTED) !== r.verifier_sha256) fail(`this repository's verifier has SHA-256 ${sha256(TRUSTED)}, the release record says ${r.verifier_sha256}; check out the commit that holds the verifier the record approves`);
  return r;
}

/** the ZIP is the record's; unpacked into a fresh folder outside the repository, it passes the trusted verifier with the record's digest */
function checkZip(zipPath, record, studyFolder) {
  const zip = readFileSync(zipPath);
  if (basename(zipPath) !== record.zip_name) fail(`the ZIP is named ${basename(zipPath)}, the release record says ${record.zip_name}`);
  if (sha256(zip) !== record.zip_sha256) fail(`the ZIP has SHA-256 ${sha256(zip)}, the release record says ${record.zip_sha256}`);
  if (zip.length !== record.zip_bytes) fail(`the ZIP has ${zip.length} bytes, the release record says ${record.zip_bytes}`);
  let members;
  try {
    members = readZip(zip, record.zip_name);
  } catch (error) {
    fail(error.message);
  }
  const prefix = `${record.study}/`;
  const outside = members.filter((m) => !m.name.startsWith(prefix));
  if (outside.length) fail(`the ZIP holds files outside ${prefix}: ${outside.slice(0, 5).map((m) => m.name).join(", ")}`);
  const unpacked = new Map(members.map((m) => [m.name.slice(prefix.length), m.bytes]));
  if (studyFolder) {
    const { files } = readStudy(studyFolder);
    const differ = [...new Set([...files.keys(), ...unpacked.keys()])].filter((f) => !files.get(f)?.equals(unpacked.get(f) ?? Buffer.alloc(0)) || !unpacked.has(f));
    if (differ.length) fail(`the ZIP and the study folder differ: ${differ.slice(0, 10).join(", ")}`);
  }
  // the ZIP's own verifier is what readers will run; it must be the trusted one, and it is never run here
  if (!unpacked.get("verification/verify.mjs")?.equals(TRUSTED)) fail(`the ZIP's verification/verify.mjs is not the trusted verifier (SHA-256 ${record.verifier_sha256}); it is never run`);
  // realpath: on some systems the temporary folder is reached through a link, and the verifier refuses a study reached that way
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "release-check-")));
  try {
    for (const [f, bytes] of unpacked) {
      const target = join(scratch, record.study, ...f.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { flag: "wx" });
    }
    // a folder no study can take: a study's name has no dot (a study named "trusted-verifier" once collided here)
    const verifier = join(scratch, "trusted.verifier", "verify.mjs");
    mkdirSync(dirname(verifier));
    writeFileSync(verifier, TRUSTED, { flag: "wx" });
    const run = spawnSync(process.execPath, [verifier, "--study", join(scratch, record.study), "--expect", record.sums_sha256], { cwd: scratch, encoding: "utf8" });
    const lines = run.stdout.split("\n").filter((l) => /^(PASS|FAIL) {2}/u.test(l));
    const names = lines.map((l) => l.slice(6, l.indexOf(":")));
    const settings = JSON.parse(unpacked.get("verification/verification.json")?.toString("utf8") ?? "null");
    const expected = CHECKS.filter((c) => c !== "replies" || Boolean(settings?.study?.replies));
    const passed = run.status === 0 && lines.every((l) => l.startsWith("PASS")) && names.join("|") === expected.join("|") && run.stdout.trimEnd().split("\n").at(-1) === "Every check passed, and SHA256SUMS has the SHA-256 given with --expect.";
    if (!passed) fail(`the unpacked study does not pass the trusted verifier with the release record's digest (expected the checks ${expected.join(", ")}, all PASS):\n${run.stdout}${run.stderr}`);
    return { files: unpacked.size, summary: lines.length };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function pre() {
  const [zipPath, recordPath] = [opt("--zip"), opt("--record")];
  if (!zipPath || !recordPath) fail("usage: release-check.mjs pre --zip <candidate.zip> --record <release.json> [--study <folder>]");
  const record = readRecord(recordPath);
  const { files, summary } = checkZip(zipPath, record, opt("--study"));
  console.log(`G7-pre PASS: ${record.zip_name} is the record's ZIP (SHA-256 ${record.zip_sha256}); unpacked apart, its ${files} files pass the trusted verifier (SHA-256 ${record.verifier_sha256}, ${summary} checks) with --expect ${record.sums_sha256}${opt("--study") ? ", and equal the study folder byte for byte" : ""}`);
}

function post() {
  const [zipPath, recordPath] = [opt("--zip"), opt("--record")];
  if (!zipPath || !recordPath) fail("usage: release-check.mjs post --zip <downloaded.zip> --record <release.json>");
  const record = readRecord(recordPath);
  if (!/^[0-9a-f]{40}$/u.test(record.commit ?? "")) fail("post: the release record needs commit, the 40-hex commit the release tag points to");
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(record.released ?? "")) fail("post: the release record needs released, the date the Release was published");
  if (record.status !== "current" && record.status !== "superseded") fail(`post: the release record's status is ${JSON.stringify(record.status)}; a published release is "current" or "superseded"`);
  const { files, summary } = checkZip(zipPath, record);
  console.log(`G7-post PASS: the downloaded ${record.zip_name} is the record's ZIP (SHA-256 ${record.zip_sha256}, tag ${record.tag} at ${record.commit}); unpacked apart, its ${files} files pass the trusted verifier (SHA-256 ${record.verifier_sha256}, ${summary} checks) with --expect ${record.sums_sha256}`);
}

try {
  if (mode === "pack") pack();
  else if (mode === "pre") pre();
  else if (mode === "post") post();
  else fail("usage: release-check.mjs pack|pre|post …");
} catch (error) {
  if (error instanceof CheckError || error instanceof SyntaxError) { console.error(`release-check: ${error.message}`); process.exitCode = 1; } else throw error;
}
