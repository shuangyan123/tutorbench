// A small ZIP reader with no dependencies, for archive evidence packages.
//
// readZip(bytes) lists the members of a ZIP held in memory (stored or deflated, no encryption, no
// ZIP64), checking each member's CRC-32 against its central-directory entry; readZipDeep opens the ZIPs
// inside it too. The input is an internal archive we did not write ourselves, so the reader refuses
// anything it cannot account for: a member that would inflate past its declared size or past the size
// limits (a ZIP bomb), a name that could escape a folder or be read two ways, a name used twice, a
// local header that disagrees with the directory (name, flags, method, and CRC-32 and sizes unless a data
// descriptor carries them), a ZIP64 marker in any entry, data that runs past the end of the file, a name that
// is not valid UTF-8 (whether or not the entry sets the UTF-8 flag: a name in a legacy code page would
// otherwise be read as different text on different machines), and ZIPs nested deeper than the limit.
//
// writeZip(entries, date) writes the deterministic ZIP of a study for the release tool; the website's
// src/site/archive-evidence.ts writes the same bytes for the same entries, and a test holds them to it.
import { Buffer } from "node:buffer";
import { TextDecoder } from "node:util";
import { inflateRawSync } from "node:zlib";

const UTF8 = new TextDecoder("utf-8", { fatal: true });

const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** how much an archive may hold once opened; an archive past any of these is refused, not truncated */
export const LIMITS = Object.freeze({ memberBytes: 256 * 2 ** 20, totalBytes: 2 ** 30, members: 20000, depth: 4 });

/** a member name that is safe to join to a folder and to the "!/" paths of nested ZIPs */
function checkName(label, name) {
  const bad =
    name === "" ||
    name.startsWith("/") ||
    name.includes("\\") ||
    name.includes("!/") ||
    /^[A-Za-z]:/u.test(name) ||
    [...name].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f) ||
    name.split("/").some((part) => part === ".." || part === ".");
  if (bad) throw new Error(`${label}: unsafe member name ${JSON.stringify(name)}`);
}

/** Every member of a ZIP: { name, bytes, crc }. Directories are skipped. Throws on anything unexpected. */
export function readZip(buffer, label = "zip", limits = LIMITS, budget = { bytes: 0, members: 0 }) {
  const buf = Buffer.from(buffer.buffer ?? buffer, buffer.byteOffset ?? 0, buffer.byteLength ?? buffer.length);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(`${label}: no end-of-central-directory record`);
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error(`${label}: ZIP64 is not supported`);
  const out = [];
  const seen = new Set();
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw new Error(`${label}: bad central directory entry ${n}`);
    const flags = buf.readUInt16LE(at + 8);
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const csize = buf.readUInt32LE(at + 20);
    const size = buf.readUInt32LE(at + 24);
    const nlen = buf.readUInt16LE(at + 28);
    const xlen = buf.readUInt16LE(at + 30);
    const clen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    // GEMINI-05: 0xffffffff in an entry means its real value sits in a ZIP64 extra field, which this reader does not read
    if (csize === 0xffffffff || size === 0xffffffff || local === 0xffffffff) throw new Error(`${label}: member ${n + 1} uses ZIP64 sizes or offsets, which are not supported`);
    const rawName = buf.subarray(at + 46, at + 46 + nlen);
    let name;
    try {
      name = UTF8.decode(rawName);
    } catch {
      throw new Error(`${label}: member ${n + 1} has a name that is not valid UTF-8${flags & 0x800 ? "" : " (the entry does not set the UTF-8 flag; it may use a legacy code page)"}`);
    }
    at += 46 + nlen + xlen + clen;
    // GEMINI-05: a folder's name is checked too, before it is skipped
    checkName(label, name);
    if (name.endsWith("/")) continue;
    if (flags & 1) throw new Error(`${label}: ${name} is encrypted`);
    if (seen.has(name)) throw new Error(`${label}: two members are both named ${name}`);
    seen.add(name);
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`${label}: bad local header for ${name}`);
    const localNameLength = buf.readUInt16LE(local + 26);
    if (!buf.subarray(local + 30, local + 30 + localNameLength).equals(rawName)) throw new Error(`${label}: the local header of ${name} names another file`);
    // GEMINI-05: another unzip tool reads the local header, so it must say what the directory says
    if (buf.readUInt16LE(local + 6) !== flags) throw new Error(`${label}: the local header of ${name} has other flags than the directory`);
    if (buf.readUInt16LE(local + 8) !== method) throw new Error(`${label}: the local header of ${name} has another compression method than the directory`);
    if (!(flags & 8) && (buf.readUInt32LE(local + 14) !== crc || buf.readUInt32LE(local + 18) !== csize || buf.readUInt32LE(local + 22) !== size)) throw new Error(`${label}: the local header of ${name} gives another CRC-32 or size than the directory`);
    const start = local + 30 + localNameLength + buf.readUInt16LE(local + 28);
    if (start + csize > buf.length) throw new Error(`${label}: ${name} runs past the end of the archive`);
    if (size > limits.memberBytes) throw new Error(`${label}: ${name} declares ${size} bytes, over the limit of ${limits.memberBytes}`);
    budget.members += 1;
    budget.bytes += size;
    if (budget.members > limits.members) throw new Error(`${label}: more than ${limits.members} members in all`);
    if (budget.bytes > limits.totalBytes) throw new Error(`${label}: more than ${limits.totalBytes} bytes in all once opened`);
    const raw = buf.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = Buffer.from(raw);
    else if (method === 8) {
      // inflate no further than the declared size: a member that holds more is refused, not truncated
      try {
        bytes = inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
      } catch {
        throw new Error(`${label}: ${name} inflates past its declared ${size} bytes, or is not valid deflate data`);
      }
    } else throw new Error(`${label}: ${name} uses compression method ${method}`);
    if (bytes.length !== size) throw new Error(`${label}: ${name} has ${bytes.length} bytes, the directory says ${size}`);
    if (crc32(bytes) !== crc) throw new Error(`${label}: ${name} fails its CRC-32 check`);
    out.push({ name, bytes, crc });
  }
  return out;
}

/** Every leaf member of a ZIP, with nested ZIPs opened in place: names are joined with "!/". */
export function readZipDeep(buffer, label = "zip", prefix = "", limits = LIMITS, budget = { bytes: 0, members: 0 }, depth = 0) {
  if (depth > limits.depth) throw new Error(`${label}: ZIPs nested more than ${limits.depth} deep`);
  const out = [];
  for (const m of readZip(buffer, label, limits, budget)) {
    const path = `${prefix}${m.name}`;
    const container = m.name.toLowerCase().endsWith(".zip");
    out.push({ path, bytes: m.bytes, container });
    if (container) out.push(...readZipDeep(m.bytes, path, `${path}!/`, limits, budget, depth + 1));
  }
  return out;
}

/** A real calendar date between 1980 and 2107 (what a ZIP timestamp can hold), as YYYY-MM-DD. */
export function isZipDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1980 && y <= 2107 && day.getUTCFullYear() === y && day.getUTCMonth() === mo - 1 && day.getUTCDate() === d;
}

/**
 * The deterministic ZIP of a study, byte for byte the one src/site/archive-evidence.ts (writeZip) gives
 * for the same entries: stored, UTF-8 names, every timestamp at midnight of `date`, Unix mode 0644, in the
 * order given. The release tool and the website must agree on these bytes; a test holds them to it.
 */
export function writeZip(entries, date) {
  if (!isZipDate(date)) throw new Error(`writeZip: ${JSON.stringify(date)} is not a real date between 1980 and 2107 (YYYY-MM-DD)`);
  const names = entries.map((e) => e.name);
  if (new Set(names).size !== names.length) throw new Error("writeZip: two entries share a name");
  const [y, mo, d] = date.split("-").map(Number);
  const dosDate = ((y - 1980) << 9) | (mo << 5) | d;
  const locals = [];
  const central = [];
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
  if (offset > 0xffffffff || entries.length > 0xfffe) throw new Error("too large for a plain ZIP");
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
