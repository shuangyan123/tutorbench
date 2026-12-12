import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

/**
 * An Archive study's public evidence (archive/evidence/<name>/): a pinned copy of the study folder as the
 * research repository released it, built there by tools/archive-evidence/build-package.mjs and checked
 * offline by the study's own verification/verify.mjs. The website reads three derived files from it
 * (data/stats.json for charts, data/replies.json for the reply ledger, SHA256SUMS for the file list), shows
 * its screenshots, and offers the whole study as one ZIP whose bytes, and so whose SHA-256, never change.
 *
 * The loader trusts nothing it has not checked: the folder must be reached from the repository root
 * through real folders only (archive, archive/evidence and the study's own folder, none a symbolic link),
 * every file SHA256SUMS lists must be there with that SHA-256, no other file and no symbolic link may be in
 * the folder, and every listed path must stay inside it. Given the release record's digest of SHA256SUMS,
 * it also refuses any copy but the approved one. The ZIP the website offers is made from the bytes the
 * loader checked, kept in memory, never from the disk read again later.
 */

export const ARCHIVE_EVIDENCE_DIRECTORY = "archive/evidence";

const L = (en: string, zh: string): { en: string; zh: string } => ({ en, zh });
type Bilingual = { readonly en: string; readonly zh: string };

export interface EvidenceGroup {
  /** the product and condition, such as "ChatGPT · Study Mode" */
  readonly label: Bilingual;
  /** the product alone, such as "ChatGPT" */
  readonly product: Bilingual;
}

export interface EvidenceReply {
  /** group-case-turn, such as "LB-5-1" */
  readonly id: string;
  readonly screenshots: readonly string[];
  readonly extraScreenshots: readonly string[];
  readonly transcript: string;
  /** the reply's row of the coding matrix, column by column, as the study wrote it */
  readonly codes: Readonly<Record<string, string>>;
}

export interface EvidencePackage {
  readonly name: string;
  readonly record: string;
  readonly edition: string;
  /** the edition's date: the fixed timestamp of every member of the package ZIP */
  readonly date: string;
  readonly groups: Readonly<Record<string, EvidenceGroup>>;
  readonly stats: { readonly sessions: number; readonly replies: number; readonly totals: Readonly<Record<string, Readonly<Record<string, number>>>> };
  readonly replies: readonly EvidenceReply[];
  /** every file of the package, as SHA256SUMS lists them (sorted), with SHA256SUMS itself last */
  readonly files: readonly string[];
  /** the SHA-256 of SHA256SUMS: the value a release record approves */
  readonly sumsSha256: string;
}

export const evidencePackagePath = (name: string): string => `${ARCHIVE_EVIDENCE_DIRECTORY}/${name}/`;
/** where the website serves the package's ZIP */
export const evidenceZipPath = (name: string): string => `${ARCHIVE_EVIDENCE_DIRECTORY}/${name}.zip`;

class EvidenceError extends Error {}
/** the bytes the loader checked, by package: the only source evidencePackageZip reads */
const checkedBytes = new WeakMap<EvidencePackage, { readonly files: ReadonlyMap<string, Buffer>; readonly sums: Buffer }>();
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
/** an own property, written as data: a key such as "__proto__" from JSON stays a plain key (GEMINI-01) */
const put = <T>(object: Record<string, T>, key: string, value: T): void => {
  Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
};

function bilingual(value: unknown, where: string): Bilingual {
  if (!isRecord(value) || typeof value.en !== "string" || typeof value.zh !== "string" || value.en === "" || value.zh === "") throw new EvidenceError(`${where}: expected { en, zh }`);
  return L(value.en, value.zh);
}

/** A real calendar date between 1980 and 2107 (what a ZIP timestamp can hold), as YYYY-MM-DD. */
export function isZipDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1980 && y <= 2107 && day.getUTCFullYear() === y && day.getUTCMonth() === mo - 1 && day.getUTCDate() === d;
}

/** a path SHA256SUMS may list: relative, "/"-separated, no empty, "." or ".." part, no control characters */
const safePath = (path: string): boolean =>
  path !== "" && !path.startsWith("/") && !path.includes("\\") && !/^[A-Za-z]:/u.test(path) &&
  ![...path].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f) && !path.split("/").some((p) => p === "" || p === "." || p === "..");

/** every file under a folder; a symbolic link is an error */
async function filesUnder(root: string, dir = ""): Promise<string[]> {
  const out: string[] = [];
  for (const name of (await readdir(join(root, dir))).sort()) {
    const rel = dir ? `${dir}/${name}` : name;
    const info = await lstat(join(root, rel));
    if (info.isSymbolicLink()) throw new EvidenceError(`${rel} is a symbolic link`);
    if (info.isDirectory()) out.push(...(await filesUnder(root, rel)));
    else out.push(rel);
  }
  return out;
}

/**
 * Reads a study's public settings and derived data, after checking every file against SHA256SUMS.
 * `expectSums`, the SHA-256 of SHA256SUMS from the release record, refuses any copy but the approved one.
 * Throws on anything missing, malformed, unlisted or changed.
 */
export async function loadEvidencePackage(repositoryRoot: string, name: string, expectSums?: string): Promise<EvidencePackage> {
  if (!/^[a-z0-9-]+$/u.test(name)) throw new EvidenceError(`Bad evidence package name ${name}`);
  const root = join(repositoryRoot, ARCHIVE_EVIDENCE_DIRECTORY, name);
  const where = `${ARCHIVE_EVIDENCE_DIRECTORY}/${name}`;

  // the path from the repository root: real folders only, so that the folder read is the one in the repository
  const parts = [...ARCHIVE_EVIDENCE_DIRECTORY.split("/"), name];
  for (let i = 1; i <= parts.length; i += 1) {
    const rel = parts.slice(0, i).join("/");
    const info = await lstat(join(repositoryRoot, ...parts.slice(0, i))).catch(() => undefined);
    if (!info) throw new EvidenceError(`${rel} does not exist`);
    if (info.isSymbolicLink()) throw new EvidenceError(`${rel} is a symbolic link; the evidence must sit in real folders of the repository`);
    if (!info.isDirectory()) throw new EvidenceError(`${rel} is not a folder`);
  }
  if ((await realpath(root)) !== join(await realpath(repositoryRoot), ...parts)) throw new EvidenceError(`${where} is not where the repository root says it is`);

  // the checked boundary: SHA256SUMS lists exactly the files in the folder, each with its bytes' SHA-256
  const sumsBytes = await readFile(join(root, "SHA256SUMS"));
  const sumsSha256 = sha256(sumsBytes);
  if (expectSums !== undefined && sumsSha256 !== expectSums) throw new EvidenceError(`${where}/SHA256SUMS has SHA-256 ${sumsSha256}, not the ${expectSums} of the release record`);
  const listed = new Map<string, string>();
  for (const line of sumsBytes.toString("utf8").split("\n").filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}(.+)$/u.exec(line);
    if (!m?.[1] || !m[2] || !safePath(m[2]) || m[2] === "SHA256SUMS") throw new EvidenceError(`${where}/SHA256SUMS: bad line ${JSON.stringify(line.slice(0, 120))}`);
    if (listed.has(m[2])) throw new EvidenceError(`${where}/SHA256SUMS lists ${m[2]} twice`);
    listed.set(m[2], m[1]);
  }
  let onDisk: string[];
  try {
    onDisk = await filesUnder(root);
  } catch (error) {
    throw new EvidenceError(`${where}: ${(error as Error).message}`);
  }
  const unlisted = onDisk.filter((f) => f !== "SHA256SUMS" && !listed.has(f));
  if (unlisted.length) throw new EvidenceError(`${where}: files SHA256SUMS does not list: ${unlisted.slice(0, 10).join(", ")}`);
  const bytes = new Map<string, Buffer>();
  for (const [file, hash] of listed) {
    if (!onDisk.includes(file)) throw new EvidenceError(`${where}/${file} is listed in SHA256SUMS but missing`);
    const b = await readFile(join(root, file));
    if (sha256(b) !== hash) throw new EvidenceError(`${where}/${file} does not have the SHA-256 SHA256SUMS lists`);
    bytes.set(file, b);
  }
  const json = (file: string): unknown => {
    const b = bytes.get(file);
    if (!b) throw new EvidenceError(`${where}/${file} is not listed in SHA256SUMS`);
    try {
      return JSON.parse(b.toString("utf8")) as unknown;
    } catch (error) {
      throw new EvidenceError(`${where}/${file}: ${(error as Error).message}`);
    }
  };

  const settings = json("verification/verification.json");
  if (!isRecord(settings) || typeof settings.record !== "string" || typeof settings.edition !== "string" || typeof settings.date !== "string" || !isZipDate(settings.date)) {
    throw new EvidenceError(`${where}/verification/verification.json: expected record, edition and a real date (YYYY-MM-DD, 1980 to 2107)`);
  }
  const study = isRecord(settings.study) ? settings.study : {};
  const groups: Record<string, EvidenceGroup> = {};
  if (!isRecord(study.groups)) throw new EvidenceError(`${where}/verification/verification.json: study.groups names each group in both languages`);
  for (const [key, value] of Object.entries(study.groups)) {
    if (!isRecord(value)) throw new EvidenceError(`${where}/verification/verification.json: study.groups.${key}`);
    put(groups, key, { label: bilingual(value.label, `study.groups.${key}.label`), product: bilingual(value.product, `study.groups.${key}.product`) });
  }
  const stats = json("data/stats.json");
  if (!isRecord(stats) || typeof stats.sessions !== "number" || typeof stats.replies !== "number" || !isRecord(stats.totals)) throw new EvidenceError(`${where}/data/stats.json: expected sessions, replies and totals`);
  const totals: Record<string, Record<string, number>> = {};
  for (const [group, row] of Object.entries(stats.totals)) {
    // own keys only (GEMINI-01): "toString" or "constructor" is not a group because Object.prototype has it
    if (!Object.hasOwn(groups, group)) throw new EvidenceError(`${where}/data/stats.json: group ${group} is not named in study.groups`);
    if (!isRecord(row) || Object.values(row).some((n) => typeof n !== "number")) throw new EvidenceError(`${where}/data/stats.json: totals.${group}`);
    put(totals, group, row as Record<string, number>);
  }
  let replies: EvidenceReply[] = [];
  if (isRecord(study.replies)) {
    const doc = json("data/replies.json");
    if (!isRecord(doc) || !Array.isArray(doc.replies)) throw new EvidenceError(`${where}/data/replies.json: expected replies`);
    replies = doc.replies.map((item, index): EvidenceReply => {
      const at = `${where}/data/replies.json: replies.${index}`;
      if (!isRecord(item) || typeof item.id !== "string" || !Array.isArray(item.screenshots) || !Array.isArray(item.extraScreenshots) || typeof item.transcript !== "string" || !isRecord(item.codes)) throw new EvidenceError(at);
      const reply = { id: item.id, screenshots: item.screenshots.map(String), extraScreenshots: item.extraScreenshots.map(String), transcript: item.transcript, codes: item.codes as Record<string, string> };
      for (const f of [...reply.screenshots, ...reply.extraScreenshots, reply.transcript].filter(Boolean)) if (!listed.has(f)) throw new EvidenceError(`${at}: ${f} is not in the package`);
      return reply;
    });
  }
  const files = [...[...listed.keys()].sort(), "SHA256SUMS"];
  const pkg: EvidencePackage = Object.freeze({ name, record: settings.record, edition: settings.edition, date: settings.date, groups, stats: { sessions: stats.sessions, replies: stats.replies, totals }, replies, files: Object.freeze(files), sumsSha256 });
  checkedBytes.set(pkg, { files: bytes, sums: Buffer.from(sumsBytes) });
  return pkg;
}

// ---------------------------------------------------------------------------------------------
// a deterministic ZIP

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP of the given entries, in the order given (callers sort them), stored without compression (the pictures are
 * already compressed), with UTF-8 names and every timestamp at midnight of `date` (YYYY-MM-DD): the
 * same entries always give the same bytes, and so the same SHA-256.
 */
export function writeZip(entries: readonly { readonly name: string; readonly bytes: Uint8Array }[], date: string): Buffer {
  if (!isZipDate(date)) throw new EvidenceError(`writeZip: ${JSON.stringify(date)} is not a real date between 1980 and 2107 (YYYY-MM-DD)`);
  const names = entries.map((e) => e.name);
  if (new Set(names).size !== names.length) throw new EvidenceError("writeZip: two entries share a name");
  const [y = 1980, mo = 1, d = 1] = date.split("-").map(Number);
  const dosDate = ((y - 1980) << 9) | (mo << 5) | d;
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    const crc = crc32(bytes);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(0, 8);
    head.writeUInt16LE(0, 10); head.writeUInt16LE(dosDate, 12); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(bytes.length, 18); head.writeUInt32LE(bytes.length, 22); head.writeUInt16LE(nameBytes.length, 26); head.writeUInt16LE(0, 28);
    locals.push(head, nameBytes, Buffer.from(bytes));
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(0x0314, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0x800, 8); dir.writeUInt16LE(0, 10);
    dir.writeUInt16LE(0, 12); dir.writeUInt16LE(dosDate, 14); dir.writeUInt32LE(crc, 16); dir.writeUInt32LE(bytes.length, 20); dir.writeUInt32LE(bytes.length, 24);
    dir.writeUInt16LE(nameBytes.length, 28); dir.writeUInt16LE(0, 30); dir.writeUInt16LE(0, 32); dir.writeUInt16LE(0, 34); dir.writeUInt16LE(0, 36);
    dir.writeUInt32LE((0o100644 << 16) >>> 0, 38); dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBytes);
    offset += 30 + nameBytes.length + bytes.length;
  }
  if (offset > 0xffffffff || entries.length > 0xfffe) throw new EvidenceError("too large for a plain ZIP");
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/**
 * The whole package as one ZIP (every file under a folder of the package's name), with its SHA-256, made
 * from the bytes loadEvidencePackage checked and kept: the disk is not read again, so a file changed after
 * loading cannot slip in. Each kept file is hashed once more against SHA256SUMS before it goes in.
 * `expectZip`, the ZIP's SHA-256 from the release record, refuses any other result.
 */
export function evidencePackageZip(pkg: EvidencePackage, expectZip?: string): { bytes: Buffer; sha256: string } {
  const kept = checkedBytes.get(pkg);
  if (!kept) throw new EvidenceError(`evidencePackageZip: ${pkg.name} is not a package loadEvidencePackage returned`);
  if (sha256(kept.sums) !== pkg.sumsSha256) throw new EvidenceError(`evidencePackageZip: ${pkg.name}/SHA256SUMS changed in memory`);
  const listed = new Map(kept.sums.toString("utf8").split("\n").filter(Boolean).map((line) => [line.slice(66), line.slice(0, 64)] as const));
  // SHA256SUMS last, every other file in sorted order: the same package always gives the same bytes
  const order = [...kept.files.keys()].sort();
  const entries = order.map((file) => {
    const bytes = kept.files.get(file) ?? Buffer.alloc(0);
    if (sha256(bytes) !== listed.get(file)) throw new EvidenceError(`evidencePackageZip: ${pkg.name}/${file} no longer has the SHA-256 SHA256SUMS lists`);
    return { name: `${pkg.name}/${file}`, bytes };
  });
  entries.push({ name: `${pkg.name}/SHA256SUMS`, bytes: kept.sums });
  const bytes = writeZip(entries, pkg.date);
  const digest = sha256(bytes);
  if (expectZip !== undefined && digest !== expectZip) throw new EvidenceError(`evidencePackageZip: the ZIP of ${pkg.name} has SHA-256 ${digest}, not the ${expectZip} of the release record`);
  return { bytes, sha256: digest };
}

// ---------------------------------------------------------------------------------------------
// picture sizes, for width and height attributes (the page does not move as pictures load)

/** The pixel size of a WebP, PNG or JPEG file. */
export function imageSize(bytes: Uint8Array, file = "image"): { width: number; height: number } {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const chunk = b.toString("latin1", 12, 16);
    if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at < b.length) {
      if (b[at] !== 0xff) break;
      // GEMINI-07: a marker may be preceded by fill bytes (0xFF), as verify.mjs reads it
      while (b[at + 1] === 0xff) at += 1;
      const marker = b[at + 1] ?? 0;
      const length = b.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) };
      at += 2 + length;
    }
  }
  throw new EvidenceError(`${file}: not a WebP, PNG or JPEG picture this reader understands`);
}
