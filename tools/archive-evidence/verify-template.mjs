#!/usr/bin/env node
// verification/verify.mjs: checks this study's evidence offline, with nothing but Node.js 18 or later.
//
//   node verification/verify.mjs                    run checks 1 to 6 and print what was checked
//   node verification/verify.mjs --expect <sha256>  also run check 7: <sha256> is the SHA-256 of SHA256SUMS
//                                                   given in the release record, which lives outside the study
//   node <trusted copy>/verify.mjs --study <folder> [--expect <sha256>]
//                                                   the same checks, run by a copy of the verifier that you
//                                                   trust on a study folder elsewhere
//
// Which verifier to trust (GEMINI-02): a copy of this script inside the study can vouch only for itself.
// The release record, kept outside the study, names the SHA-256 of the verifier the release was built
// with (verifier_sha256), and the research repository holds that file at the commit the record names.
// Check verification/verify.mjs against that SHA-256, or run the repository's copy with --study: check 1
// then also confirms that the study's verify.mjs is byte for byte the copy that is running.
//
// 1. Layout and settings. Every file is one the build writes, a published member listed in
//    evidence/MAPPING.csv, or a hand-written file named in verification/verification.json. Anything else
//    fails, and so does a symbolic link: nothing rides along unlisted, and nothing points outside the
//    folder. verification.json itself holds only the fields of the public settings, nothing else, and
//    verification/verify.mjs is byte for byte the verifier that is running.
// 2. SHA256SUMS lists every file with its SHA-256, each once and never itself, and nothing listed is missing.
// 3. evidence/MAPPING.csv is well formed (its columns, one row per member, known dispositions, unique IDs
//    and paths), and every file it says was published is there with its SHA-256. Where a file was
//    published exactly as it was, the internal SHA-256 and size are given and match the public file; for
//    redacted, withheld and container members both are left blank on purpose (see evidence/WITHHELD.md).
// 4. The coding matrix meets the study's contract (number of replies, sessions and replies per group,
//    allowed values, unique reply IDs, and the columns and views where the contract freezes them). The
//    statistics are counted again from it exactly as verification.json defines them; the whole of
//    data/stats.json must equal the recount. The study's own statistics file must hold exactly the fields
//    the contract lists, and every figure in it must equal the recount, unless verification.json declares
//    that figure as not recounted and says why. A scenario that overrides a code names its basis.
// 5. data/replies.json, which the website's reply ledger is drawn from, is built again from the matrix and
//    MAPPING.csv and must equal the file as it stands; every screenshot is a picture filed under the
//    reply's own group and case, unless verification.json declares the exception with its reason, the
//    reply's own path in the matrix and the screenshot's SHA-256.
// 6. No file matches a public scan pattern in verification.json (an e-mail address, a private
//    conversation link, a local path): text files as UTF-8, pictures as raw bytes read as Latin-1 and as
//    UTF-8. Patterns that would themselves reveal private words are not public and are run only by the
//    private build. Every other file is read as a picture, strictly: exactly one still WebP, PNG or JPEG,
//    as its name says, with nothing after its end, made only of the minimal set of parts its format needs
//    (no text, EXIF, XMP, comment, thumbnail or named-palette chunks), and colour profiles only from the
//    list verification.json approves. This reads containers, not pixels: it cannot show that compressed
//    image data hides nothing, nor judge what a picture shows; a person reviews each picture before release.
// 7. With --expect: SHA256SUMS has the SHA-256 given with --expect. Checks 1 to 6 show that the study agrees
//    with itself; anyone who rewrites a file and its SHA-256 line passes them. Only a digest kept outside
//    the study (the release record, the Release notes, the website) ties these bytes to a released version;
//    this check only compares SHA256SUMS with the value it is given, and says nothing about who approved what.
//
// What passing means: the published files are intact and the published figures follow from the published
// matrix. It does not mean the coding is right, the interpretation sound, or the teaching claims proven.
//
// A check that fails prints why (paths, counts and rule names, never matched text) and the script exits
// with status 1. Nothing is written.
import { Buffer } from "node:buffer";
import console from "node:console";
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const norm = (path) => path.replaceAll("!/", "/");
// GEMINI-01: every lookup of a key that comes from the files (a JSON field, a matrix value, a file
// extension) asks for the object's own property. `key in object` and `object[key]` also find what every
// object inherits ("constructor", "toString", "__proto__"), so such a key would pass a closed schema or
// count as declared. Values are stored with defineProperty, so that a key "__proto__" is a field like any
// other and never changes what the object inherits.
/** whether `object` has `key` as its own property */
export const has = (object, key) => object !== null && typeof object === "object" && Object.hasOwn(object, key);
/** `object[key]` if it is the object's own property, otherwise undefined */
export const own = (object, key) => (has(object, key) ? object[key] : undefined);
/** `object[key] = value`, as an own field even when the key is "__proto__" */
const put = (object, key, value) => Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
/** the flags a scan rule runs with: never global or sticky, which would make exec start past the beginning */
export const scanFlags = (flags = "u") => flags.replace(/[gy]/gu, "");

/** files the build writes itself; with the published members and the hand-written files, the whole study */
export const GENERATED = [
  "evidence/MAPPING.csv",
  "evidence/WITHHELD.md",
  "evidence/INDEX.md",
  "verification/g0-integrity.json",
  "verification/verify.mjs",
  "verification/verification.json",
  "data/stats.json",
  "data/replies.json",
  "SHA256SUMS",
];
/** folders that belong to the build whole: no hand-written file goes in them */
export const OWNED = ["evidence/", "verification/"];
export const DISPOSITIONS = ["published", "redacted", "withheld", "duplicate", "container"];
export const MAPPING_COLUMNS = ["id", "internal_path", "internal_sha256", "bytes", "disposition", "public_path", "public_sha256", "reason"];
/** extensions read as UTF-8 text; every other published file must be a picture the build has checked */
export const TEXT_EXTENSIONS = ["md", "csv", "tsv", "json", "txt", "html", "htm", "yaml", "yml", "cff", "py", "mjs", "js", "ts"];
export const isText = (path) => /(^|\/)SHA256SUMS$/u.test(path) || TEXT_EXTENSIONS.includes(path.slice(path.lastIndexOf(".") + 1).toLowerCase());
/** the picture each extension promises; a published picture must be what its name says */
export const IMAGE_KINDS = { webp: "webp", png: "png", jpg: "jpeg", jpeg: "jpeg" };
/** where a reply's screenshot lives: evidence/screenshots/<group>/c<case>-<role>.<picture extension> */
export const SCREENSHOT_PATH = /^evidence\/screenshots\/([^/]+)\/c(\d+)-[^/]+\.(webp|png|jpe?g)$/u;

// ---------------------------------------------------------------------------------------------
// a strict reader of the pictures the study publishes

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const past = (n) => `${n} byte${n === 1 ? "" : "s"} past the end of the picture`;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// GPT-R3-IMG-01: an ancillary chunk that a picture does not need can carry words (sPLT and iCCP carry a
// free-text name, tEXt, zTXt, iTXt and eXIf carry text, tIME a date). Each format is therefore read against
// a minimal set of parts, the ones the study's pictures actually use, each checked for length and reserved
// bits; any other part is refused, however harmless its kind.
/** the only PNG chunks a published picture may hold */
const PNG_CHUNKS = new Set(["IHDR", "PLTE", "tRNS", "sRGB", "IDAT", "IEND"]);
const PNG_DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
/** a PNG whose image data would inflate to more than this is not read (and so not published) */
const PNG_RAW_LIMIT = 512 * 2 ** 20;
/** Adam7: the seven passes of an interlaced PNG, as [x0, y0, dx, dy] */
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

/**
 * Reads a WebP, PNG or JPEG file strictly, and returns { kind, width, height, metadata, iccProfiles }:
 * `metadata` lists every part of the picture outside its format's minimal set (EXIF, XMP, text, named
 * palettes, PNG colour profiles, comments, thumbnails, Adobe markers, unknown chunks), `iccProfiles` the
 * SHA-256 of each embedded colour profile.
 * The minimal sets: WebP = VP8 or VP8L, or VP8X + optional ICCP + optional ALPH + VP8 or VP8L; PNG = IHDR,
 * PLTE, tRNS, sRGB, IDAT, IEND; JPEG = JFIF without thumbnail, ICC profile parts, DQT, DHT, DRI, one
 * baseline, extended or progressive frame header, scans. Anything that is not exactly one still picture
 * throws: bytes after the picture's end, a chunk or segment that runs past the end of the file, a failed
 * PNG CRC, a JPEG without its end marker, an animation, a second picture inside the first, a set reserved
 * bit, a part of the wrong length, PNG image data that does not inflate to exactly the picture's size.
 * A picture is published only if it reads cleanly here, has no part outside the minimal set and carries
 * only colour profiles the study approved.
 *
 * Limits: this reads the container, not every pixel. It does not prove that compressed image data hides
 * nothing (a few bytes can always be hidden in pixels or in the coding), and it says nothing about what
 * the picture shows: that is the person who reviews each picture before release.
 */
export function parseImage(bytes) {
  const b = Buffer.from(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength ?? bytes.length);
  if (b.length >= 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return webp(b);
  if (b.length >= 8 && b.subarray(0, 8).equals(PNG_SIGNATURE)) return png(b);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return jpeg(b);
  throw new Error("neither text nor a WebP, PNG or JPEG picture; files of other kinds are not published");
}

function webp(b) {
  const riff = b.readUInt32LE(4);
  if (riff + 8 < b.length) throw new Error(`WebP: ${past(b.length - 8 - riff)}`);
  if (riff + 8 > b.length) throw new Error(`WebP: the RIFF header counts ${riff + 8} bytes, the file has ${b.length}`);
  const chunks = [];
  for (let at = 12; at < b.length;) {
    if (at + 8 > b.length) throw new Error(`WebP: ${past(b.length - at)}`);
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    const end = at + 8 + size;
    if (end + (size % 2) > b.length) throw new Error(`WebP: chunk ${JSON.stringify(id)} runs past the end of the file`);
    if (size % 2 && b[end] !== 0) throw new Error(`WebP: chunk ${JSON.stringify(id)} has a padding byte that is not zero`);
    chunks.push({ id, data: b.subarray(at + 8, end) });
    at = end + (size % 2);
  }
  const KNOWN = ["VP8X", "ICCP", "ALPH", "VP8 ", "VP8L"];
  if (chunks.some((c) => c.id === "ANIM" || c.id === "ANMF")) throw new Error("WebP: an animation; only still pictures are published");
  const metadata = chunks.filter((c) => !KNOWN.includes(c.id)).map((c) => `WebP chunk ${JSON.stringify(c.id)}`);
  const known = chunks.filter((c) => KNOWN.includes(c.id));
  // a still picture: one bitstream, or VP8X, an optional colour profile, alpha for a lossy bitstream, then the bitstream
  if (!/^(VP8 |VP8L|VP8X(,ICCP)?(,ALPH,VP8 |,VP8 |,VP8L))$/u.test(known.map((c) => c.id).join(","))) throw new Error(`WebP: chunks ${known.map((c) => JSON.stringify(c.id)).join(", ")} are not one still picture`);
  const stream = known.at(-1);
  let size;
  if (stream.id === "VP8 ") {
    const d = stream.data;
    if (d.length < 10 || d[3] !== 0x9d || d[4] !== 0x01 || d[5] !== 0x2a || (d[0] & 1) !== 0) throw new Error("WebP: the VP8 bitstream does not start with a key frame");
    // frame tag: key frame (bit 0), version (bits 1–3), shown (bit 4), size of the first partition (bits 5–23)
    const tag = d.readUIntLE(0, 3);
    if (((tag >>> 1) & 7) > 3 || !(tag & 0x10)) throw new Error("WebP: the VP8 frame tag has an unknown version or a frame that is not shown");
    if ((tag >>> 5) === 0 || (tag >>> 5) > d.length - 10) throw new Error("WebP: the VP8 first partition runs past the bitstream");
    size = { width: d.readUInt16LE(6) & 0x3fff, height: d.readUInt16LE(8) & 0x3fff };
  } else {
    const d = stream.data;
    if (d.length < 5 || d[0] !== 0x2f || d.readUInt32LE(1) >>> 29 !== 0) throw new Error("WebP: the VP8L bitstream has no valid header");
    const bits = d.readUInt32LE(1);
    size = { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  const iccProfiles = [];
  if (known[0].id === "VP8X") {
    const x = known[0].data;
    if (x.length !== 10) throw new Error("WebP: the VP8X chunk is not 10 bytes");
    const flags = x[0];
    // flags: reserved (bits 7–6), colour profile (5), alpha (4), EXIF (3), XMP (2), animation (1), reserved (0)
    if (flags & 0xc1 || x.readUIntLE(1, 3) !== 0) throw new Error("WebP: reserved bits of the VP8X chunk are set");
    if (flags & 0x02) throw new Error("WebP: the animation flag is set; only still pictures are published");
    if (flags & 0x08) metadata.push("WebP EXIF flag");
    if (flags & 0x04) metadata.push("WebP XMP flag");
    const icc = known.find((c) => c.id === "ICCP");
    if (Boolean(flags & 0x20) !== Boolean(icc)) throw new Error("WebP: the colour-profile flag and the ICCP chunk disagree");
    const alpha = known.find((c) => c.id === "ALPH");
    if (alpha && !(flags & 0x10)) throw new Error("WebP: an ALPH chunk without the alpha flag");
    if (flags & 0x10 && stream.id === "VP8 " && !alpha) throw new Error("WebP: the alpha flag is set, but a lossy picture has no ALPH chunk");
    // ALPH header: reserved (bits 7–6), pre-processing (5–4: 0 or 1), filter (3–2), compression (1–0: 0 or 1)
    if (alpha && (alpha.data.length < 2 || alpha.data[0] >> 6 || ((alpha.data[0] >> 4) & 3) > 1 || (alpha.data[0] & 3) > 1)) throw new Error("WebP: the ALPH chunk has reserved or unknown header bits set");
    if (icc) iccProfiles.push(sha256(icc.data));
    const canvas = { width: 1 + x.readUIntLE(4, 3), height: 1 + x.readUIntLE(7, 3) };
    if (canvas.width !== size.width || canvas.height !== size.height) throw new Error("WebP: the canvas and the picture differ in size");
  }
  return { kind: "webp", ...size, metadata, iccProfiles };
}

function png(b) {
  const metadata = [];
  const types = [];
  const idat = [];
  let header;
  let palette = 0;
  let at = 8;
  let ended = false;
  while (at < b.length) {
    if (at + 12 > b.length) throw new Error(`PNG: a chunk runs past the end of the file`);
    const length = b.readUInt32BE(at);
    const type = b.toString("latin1", at + 4, at + 8);
    if (length > 0x7fffffff || !/^[A-Za-z]{4}$/u.test(type)) throw new Error(`PNG: a malformed chunk header at byte ${at}`);
    if (at + 12 + length > b.length) throw new Error(`PNG: chunk ${JSON.stringify(type)} runs past the end of the file`);
    if (crc32(b.subarray(at + 4, at + 8 + length)) !== b.readUInt32BE(at + 8 + length)) throw new Error(`PNG: chunk ${JSON.stringify(type)} fails its CRC-32 check`);
    const data = b.subarray(at + 8, at + 8 + length);
    if (types.length === 0 && (type !== "IHDR" || length !== 13)) throw new Error("PNG: the first chunk is not IHDR");
    const once = () => { if (types.includes(type)) throw new Error(`PNG: a second ${type} chunk`); };
    const beforeData = () => { if (idat.length) throw new Error(`PNG: a ${type} chunk after the image data`); };
    if (type === "acTL" || type === "fcTL" || type === "fdAT") throw new Error("PNG: an animation; only still pictures are published");
    if (!PNG_CHUNKS.has(type)) metadata.push(`PNG chunk ${JSON.stringify(type)}`);
    else if (type === "IHDR") {
      once();
      header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], colour: data[9] };
      if (header.width < 1 || header.height < 1 || header.width > 0x7fffffff || header.height > 0x7fffffff) throw new Error("PNG: a picture without width or height");
      if (!PNG_DEPTHS[header.colour]?.includes(header.depth)) throw new Error(`PNG: bit depth ${header.depth} with colour type ${header.colour} is not a PNG format`);
      if (data[10] !== 0 || data[11] !== 0 || data[12] > 1) throw new Error("PNG: an unknown compression, filter or interlace method");
      header.interlaced = data[12] === 1;
    } else if (type === "sRGB") {
      once(); beforeData();
      if (types.includes("PLTE") || length !== 1 || data[0] > 3) throw new Error("PNG: an sRGB chunk out of place, of the wrong length or with an unknown intent");
    } else if (type === "PLTE") {
      once(); beforeData();
      const entries = length / 3;
      if (header.colour === 0 || header.colour === 4 || types.includes("tRNS") || length === 0 || length % 3 || entries > 256 || (header.colour === 3 && entries > 2 ** header.depth)) throw new Error("PNG: a palette out of place or of the wrong size");
      palette = entries;
    } else if (type === "tRNS") {
      once(); beforeData();
      const ok = { 0: length === 2, 2: length === 6, 3: palette > 0 && length >= 1 && length <= palette }[header.colour];
      if (!ok) throw new Error("PNG: a transparency chunk out of place or of the wrong length");
    } else if (type === "IDAT") {
      if (idat.length && types.at(-1) !== "IDAT") throw new Error("PNG: the image data is split by another chunk");
      idat.push(data);
    } else if (length !== 0) throw new Error("PNG: an IEND chunk that is not empty");
    types.push(type);
    at += 12 + length;
    if (type === "IEND") { ended = true; break; }
  }
  if (!ended) throw new Error("PNG: no IEND chunk; the picture is cut short");
  if (at < b.length) throw new Error(`PNG: ${past(b.length - at)}`);
  if (!idat.length) throw new Error("PNG: no image data");
  if (header.colour === 3 && !palette) throw new Error("PNG: a palette picture without a palette");
  pngImageData(header, Buffer.concat(idat));
  return { kind: "png", width: header.width, height: header.height, metadata, iccProfiles: [] };
}

/**
 * The image data must be one zlib stream that inflates to exactly the rows the header promises, each row
 * opening with a known filter type, and nothing may follow the stream inside the IDAT chunks.
 */
function pngImageData(header, stream) {
  const bits = PNG_CHANNELS[header.colour] * header.depth;
  const passes = (header.interlaced ? ADAM7 : [[0, 0, 1, 1]]).map(([x0, y0, dx, dy]) => ({
    width: header.width > x0 ? Math.ceil((header.width - x0) / dx) : 0,
    rows: header.height > y0 ? Math.ceil((header.height - y0) / dy) : 0,
  }));
  const rows = passes.filter((p) => p.width && p.rows).map((p) => ({ bytes: 1 + Math.ceil((p.width * bits) / 8), count: p.rows }));
  const expected = rows.reduce((n, r) => n + r.bytes * r.count, 0);
  if (expected > PNG_RAW_LIMIT) throw new Error(`PNG: the picture would inflate to ${expected} bytes, more than this reader checks`);
  let out;
  try {
    out = inflateSync(stream, { info: true, maxOutputLength: expected });
  } catch {
    throw new Error(`PNG: the image data is not one zlib stream of the picture's ${expected} bytes`);
  }
  if (out.buffer.length !== expected) throw new Error(`PNG: the image data inflates to ${out.buffer.length} bytes, the picture needs ${expected}`);
  if (out.engine.bytesWritten !== stream.length) throw new Error(`PNG: ${stream.length - out.engine.bytesWritten} byte(s) after the end of the image data's zlib stream`);
  let at = 0;
  for (const r of rows) for (let i = 0; i < r.count; i += 1, at += r.bytes) if (out.buffer[at] > 4) throw new Error(`PNG: an unknown filter type at row byte ${at} of the image data`);
}

// GEMINI-03: every segment of the minimal set is read to its last byte. A frame header holds exactly its
// components, with a real size; quantisation and Huffman segments hold whole tables and nothing after
// them; a scan names only components and tables that exist. Only JFIF (first) and ICC parts may come
// before the frame header as APP segments, and nothing but the end marker follows the one scan of a
// sequential picture (a progressive one may add Huffman tables, restart intervals and further scans).
// The values inside the tables are not judged, like pixels: a few bytes can always hide there.
function jpeg(b) {
  const metadata = [];
  const icc = new Map();
  let frame;
  let scans = 0;
  let jfif = false;
  let segments = 0;
  let ended = false;
  const quant = new Map();
  let huffman = 0;
  let huffmanNumber = 0;
  let at = 2;
  const hex = (m) => `FF${m.toString(16).toUpperCase().padStart(2, "0")}`;
  while (at < b.length) {
    if (b[at] !== 0xff) throw new Error(`JPEG: data out of place at byte ${at}`);
    let m = at + 1;
    while (b[m] === 0xff) m += 1; // fill bytes before a marker
    if (m >= b.length) throw new Error("JPEG: cut short");
    const marker = b[m];
    at = m + 1;
    if (marker === 0xd9) { ended = true; break; }
    if (marker === 0xd8 || marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) throw new Error(`JPEG: marker ${hex(marker)} out of place`);
    if (scans > 0) {
      const progressive = frame.marker === 0xc2;
      if (!progressive || ![0xc4, 0xdd, 0xda].includes(marker)) throw new Error(`JPEG: a segment ${hex(marker)} after the ${progressive ? "scans of a progressive" : "scan of a sequential"} picture; only ${progressive ? "Huffman tables, restart intervals and further scans" : "the end-of-image marker"} may follow`);
    }
    if (at + 2 > b.length) throw new Error("JPEG: cut short");
    const length = b.readUInt16BE(at);
    if (length < 2 || at + length > b.length) throw new Error(`JPEG: segment ${hex(marker)} runs past the end of the file`);
    const data = b.subarray(at + 2, at + length);
    at += length;
    segments += 1;
    if (marker >= 0xe0 && marker <= 0xef) {
      const app = marker - 0xe0;
      const tag = (n) => data.toString("latin1", 0, n);
      if (frame) throw new Error(`JPEG: an APP${app} segment after the frame header`);
      if (app === 0 && tag(5) === "JFIF\0") {
        if (segments !== 1) throw new Error("JPEG: a JFIF segment that is not the first segment");
        // JFIF may carry a thumbnail: a second picture that need not match the first
        if (data.length !== 14 || data[12] !== 0 || data[13] !== 0) metadata.push("JPEG JFIF thumbnail");
        // "JFIF\0", version major (5) and minor (6), density unit (7), densities (8–11), thumbnail size (12, 13)
        else if (jfif || data[5] !== 1 || data[6] > 2 || data[7] > 2) throw new Error("JPEG: a second JFIF segment, or one with an unknown version or density unit");
        jfif = true;
      } else if (app === 2 && tag(12) === "ICC_PROFILE\0" && data.length > 14) {
        if (icc.has(data[12])) throw new Error("JPEG: an ICC profile part appears twice");
        icc.set(data[12], { count: data[13], bytes: data.subarray(14) });
      } else metadata.push(`JPEG APP${app} segment${tag(5) === "Adobe" ? " (Adobe)" : ""}`);
    } else if (marker === 0xfe) metadata.push("JPEG comment");
    else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (frame) throw new Error("JPEG: a second frame header");
      const components = data[5];
      if (data.length < 6 || data.length !== 6 + 3 * components) throw new Error("JPEG: a frame header of the wrong length for its components");
      const precision = data[0];
      if (precision !== 8 && !(marker !== 0xc0 && precision === 12)) throw new Error(`JPEG: a sample precision of ${precision} bits`);
      const [height, width] = [data.readUInt16BE(1), data.readUInt16BE(3)];
      if (width === 0 || height === 0) throw new Error("JPEG: a frame of zero width or height");
      if (components !== 1 && components !== 3) throw new Error(`JPEG: ${components} colour components; only grey (1) and colour (3) pictures are published`);
      const parts = new Map();
      for (let i = 0; i < components; i += 1) {
        const [id, sampling, table] = [data[6 + 3 * i], data[7 + 3 * i], data[8 + 3 * i]];
        if (parts.has(id)) throw new Error("JPEG: a frame header names a component twice");
        if (sampling >> 4 < 1 || sampling >> 4 > 4 || (sampling & 15) < 1 || (sampling & 15) > 4 || table > 3) throw new Error("JPEG: a component with sampling factors or a quantisation table out of range");
        parts.set(id, table);
      }
      frame = { marker, width, height, parts };
    } else if (marker >= 0xc3 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      throw new Error(`JPEG: a ${hex(marker)} frame (lossless, hierarchical or arithmetic coding); only baseline, extended and progressive pictures are published`);
    } else if (marker === 0xdd) {
      if (data.length !== 2) throw new Error("JPEG: a restart-interval segment of the wrong length");
    } else if (marker === 0xdb) {
      if (data.length === 0) throw new Error("JPEG: an empty quantisation segment");
      for (let i = 0; i < data.length;) {
        const [bits, id] = [data[i] >> 4, data[i] & 15];
        if (bits > 1 || id > 3) throw new Error("JPEG: a quantisation table with an unknown precision or number");
        const size = 64 * (bits + 1);
        if (i + 1 + size > data.length) throw new Error("JPEG: a quantisation table cut short");
        for (let k = 0; k < 64; k += 1) if ((bits ? data.readUInt16BE(i + 1 + 2 * k) : data[i + 1 + k]) === 0) throw new Error("JPEG: a quantisation table with a zero entry");
        quant.set(id, bits);
        i += 1 + size;
      }
    } else if (marker === 0xc4) {
      if (data.length === 0) throw new Error("JPEG: an empty Huffman segment");
      for (let i = 0; i < data.length;) {
        if (i + 17 > data.length) throw new Error("JPEG: a Huffman table cut short");
        const [kind, id] = [data[i] >> 4, data[i] & 15];
        if (kind > 1 || id > 3) throw new Error("JPEG: a Huffman table of an unknown class or number");
        let codes = 0;
        for (let k = 1; k <= 16; k += 1) codes += data[i + k];
        if (codes === 0 || codes > 256) throw new Error(`JPEG: a Huffman table with ${codes} codes`);
        if (i + 17 + codes > data.length) throw new Error("JPEG: a Huffman table cut short");
        huffman += 1;
        huffmanNumber = Math.max(huffmanNumber, id);
        i += 17 + codes;
      }
    } else if (marker === 0xda) {
      if (!frame) throw new Error("JPEG: a scan before the frame header");
      const n = data[0];
      if (n < 1 || n > 4 || data.length !== 4 + 2 * n) throw new Error("JPEG: a scan header of the wrong length for its components");
      for (let j = 0; j < n; j += 1) {
        const [id, tables] = [data[1 + 2 * j], data[2 + 2 * j]];
        if (!frame.parts.has(id)) throw new Error("JPEG: a scan names a component the frame does not have");
        if (tables >> 4 > 3 || (tables & 15) > 3) throw new Error("JPEG: a scan names a Huffman table out of range");
        if (!quant.has(frame.parts.get(id))) throw new Error("JPEG: a scan before the quantisation table its component uses");
      }
      if (huffman === 0) throw new Error("JPEG: a scan before any Huffman table");
      const [start, end, approx] = [data[1 + 2 * n], data[2 + 2 * n], data[3 + 2 * n]];
      if (frame.marker !== 0xc2 && (start !== 0 || end !== 63 || approx !== 0)) throw new Error("JPEG: a sequential scan with spectral selection or successive approximation");
      if (frame.marker === 0xc2 && (start > 63 || end > 63 || end < start || approx >> 4 > 13 || (approx & 15) > 13)) throw new Error("JPEG: a progressive scan out of range");
      scans += 1;
      // entropy-coded data runs to the next marker that is neither a stuffed zero nor a restart
      while (at < b.length) {
        if (b[at] === 0xff && b[at + 1] !== 0x00 && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7)) break;
        at += b[at] === 0xff ? 2 : 1;
      }
    } else metadata.push(`JPEG segment ${hex(marker)}`);
  }
  if (!ended) throw new Error("JPEG: no end-of-image marker; the picture is cut short");
  if (at < b.length) throw new Error(`JPEG: ${past(b.length - at)}`);
  if (!frame) throw new Error("JPEG: no frame header");
  if (scans === 0) throw new Error("JPEG: no scan; there is no picture");
  if (frame.marker === 0xc0 && ([...quant.values()].some((bits) => bits !== 0) || huffmanNumber > 1)) throw new Error("JPEG: a baseline picture with 16-bit quantisation tables or more than two Huffman tables of a class");
  const iccProfiles = [];
  if (icc.size) {
    const count = [...icc.values()][0].count;
    const parts = Array.from({ length: count }, (_, i) => icc.get(i + 1));
    if (icc.size !== count || parts.some((p) => !p || p.count !== count)) throw new Error("JPEG: the ICC profile's parts do not add up");
    iccProfiles.push(sha256(Buffer.concat(parts.map((p) => p.bytes))));
  }
  return { kind: "jpeg", width: frame.width, height: frame.height, metadata, iccProfiles };
}

/**
 * Where a published file is not a clean picture: unreadable, not the kind its extension says, holding a
 * part outside its format's minimal set, or carrying a colour profile the study did not approve
 * (`approvedIcc`: SHA-256 → reason).
 */
export const pictureProblems = (path, bytes, approvedIcc = new Map()) => pictureReport(path, bytes, approvedIcc).problems;

/** pictureProblems, with the picture as parseImage read it (undefined if it could not be read), so that a caller reads each picture once */
export function pictureReport(path, bytes, approvedIcc = new Map()) {
  let image;
  try {
    image = parseImage(bytes);
  } catch (error) {
    return { image: undefined, problems: [error.message] };
  }
  const problems = [];
  const expected = own(IMAGE_KINDS, path.slice(path.lastIndexOf(".") + 1).toLowerCase());
  if (expected !== image.kind) problems.push(`a ${image.kind.toUpperCase()} picture under a name that ${expected ? `promises ${expected.toUpperCase()}` : "is not a picture's"}`);
  if (image.metadata.length) problems.push(`picture parts outside the minimal set (${image.metadata.join(", ")})`);
  for (const icc of image.iccProfiles) if (!approvedIcc.has(icc)) problems.push(`an ICC colour profile (SHA-256 ${icc}) that the study has not approved`);
  return { image, problems };
}

// ---------------------------------------------------------------------------------------------
// the public settings: verification.json is written from a closed schema

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const HEX64 = /^[0-9a-f]{64}$/u;
/** a schema is a type name, { object, optional }, { map }, { array }, { nullable } or { fn } */
function schemaProblems(value, schema, at) {
  const want = (ok, what) => (ok ? [] : [`${at}: expected ${what}`]);
  if (typeof schema === "string") {
    switch (schema) {
      case "string": return want(typeof value === "string", "a string");
      case "text": return want(typeof value === "string" && value.trim() !== "", "a non-empty string");
      case "count": return want(Number.isInteger(value) && value >= 0, "a whole number");
      case "boolean": return want(typeof value === "boolean", "true or false");
      case "hex64": return want(typeof value === "string" && HEX64.test(value), "a SHA-256 in 64 lowercase hex digits");
      case "caseKey": return want((typeof value === "string" && value !== "") || Number.isInteger(value), "a case number");
      default: throw new Error(`schema: unknown type ${schema}`);
    }
  }
  if (schema.fn) return schema.fn(value, at);
  if (schema.nullable) return value === null ? [] : schemaProblems(value, schema.nullable, at);
  if (schema.array) {
    if (!Array.isArray(value)) return [`${at}: expected a list`];
    return value.flatMap((v, i) => schemaProblems(v, schema.array, `${at}[${i}]`));
  }
  if (schema.map) {
    if (!isObject(value)) return [`${at}: expected an object`];
    return Object.entries(value).flatMap(([k, v]) => schemaProblems(v, schema.map, `${at}.${k}`));
  }
  if (!isObject(value)) return [`${at}: expected an object`];
  const optional = schema.optional ?? [];
  return [
    ...Object.keys(value).filter((k) => !has(schema.object, k)).map((k) => `${at}.${k} is not a field the public settings know`),
    ...Object.keys(schema.object).filter((k) => !has(value, k) && !optional.includes(k)).map((k) => `${at}.${k} is missing`),
    ...Object.entries(schema.object).filter(([k]) => has(value, k)).flatMap(([k, s]) => schemaProblems(value[k], s, `${at}.${k}`)),
  ];
}
const LABEL = { object: { en: "text", zh: "text" } };
const MEASURE = { object: { column: "text", equals: "string", firstTurn: { object: { cases: { array: "caseKey" }, column: "text" } }, allowEmpty: "boolean" }, optional: ["column", "equals", "firstTurn", "allowEmpty"] };
const BASIS = { object: { reason: "text", evidence: { array: "text" } } };
const SCENARIO = {
  fn: (v, at) => {
    if (!isObject(v)) return [`${at}: expected a scenario`];
    const set = { map: { map: { fn: (x, where) => (x === 0 || x === 1 ? [] : [`${where}: expected 0 or 1`]) } } };
    if (has(v, "measure")) return schemaProblems(v, { object: { measure: "text", set, basis: BASIS }, optional: ["set", "basis"] }, at);
    if (has(v, "group")) return schemaProblems(v, { object: { group: "text", measures: { array: "text" }, set, basis: BASIS }, optional: ["set", "basis"] }, at);
    return Object.entries(v).flatMap(([k, s]) => SCENARIO.fn(s, `${at}.${k}`));
  },
};
const VIEW = {
  fn: (v, at) => {
    if (has(v, "tally")) return schemaProblems(v, { object: { tally: "text", by: { array: "text" }, groups: { array: "text" } }, optional: ["by", "groups"] }, at);
    if (has(v, "strata")) return schemaProblems(v, { object: { strata: { map: { object: { cases: { array: "caseKey" } } } }, groups: { array: "text" }, measures: { array: "text" } }, optional: ["groups"] }, at);
    if (has(v, "series")) return schemaProblems(v, { object: { series: SCENARIO } }, at);
    return [`${at}: expected a tally, strata or series view`];
  },
};
/** study.replies.crossLinks: reply ID → screenshot → { reason, internal, sha256 }, nothing else */
export function crossLinkProblems(crossLinks) {
  if (!isObject(crossLinks)) return ["replies: crossLinks must be an object: reply ID → screenshot → { reason, internal, sha256 }"];
  const problems = [];
  for (const [id, links] of Object.entries(crossLinks)) {
    if (!isObject(links)) { problems.push(`replies: crossLinks: ${id} must map each screenshot to { reason, internal, sha256 }`); continue; }
    for (const [shot, link] of Object.entries(links)) {
      const ok = isObject(link) && Object.keys(link).every((k) => ["reason", "internal", "sha256"].includes(k)) && typeof link.reason === "string" && link.reason.trim() !== "" && typeof link.internal === "string" && link.internal !== "" && HEX64.test(link.sha256 ?? "");
      if (!ok) problems.push(`replies: crossLinks: ${id} → ${shot} needs reason, internal and sha256 (why, the reply's own path in the matrix, and the screenshot's SHA-256), and nothing else`);
    }
  }
  return problems;
}
const SETTINGS = {
  object: {
    schema: { fn: (v, at) => (v === 3 ? [] : [`${at}: these settings need schema 3`]) },
    record: "text",
    edition: "text",
    date: { fn: (v, at) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(v) ? [] : [`${at}: expected a date, YYYY-MM-DD`]) },
    study: {
      object: {
        matrix: "text",
        statsFile: { nullable: "text" },
        statistics: { object: { group: "text", case: "text", turn: "text", id: { array: "text" }, groupOrder: { array: "text" }, measures: { map: MEASURE }, views: { map: VIEW } }, optional: ["views"] },
        contract: { object: { replies: "count", sessions: "count", perGroup: { map: "count" }, values: { map: { array: "string" } }, statsFields: { array: "text" }, columns: { array: "text" }, views: { array: "text" } }, optional: ["values", "statsFields", "columns", "views"] },
        notRecounted: { map: "text" },
        groups: { map: { object: { label: LABEL, product: LABEL } } },
        replies: { nullable: { object: { id: { array: "text" }, screenshot: "text", extra: "text", transcript: "text", container: "text", containers: { map: "string" }, crossLinks: { fn: (v) => crossLinkProblems(v) } } } },
      },
    },
    authored: { array: "text" },
    scan: { array: { object: { pattern: "text", flags: { fn: (v, at) => (typeof v === "string" && /^(?!.*(.).*\1)[imsu]*$/u.test(v) ? [] : [`${at}: expected regular-expression flags made of i, m, s and u, each at most once`]) }, why: "text" } } },
    images: { object: { iccProfiles: { array: { object: { sha256: "hex64", reason: "text" } } } } },
  },
};
/** Where verification.json leaves the closed schema of the public settings: an unknown field anywhere, a missing one, a wrong type. */
export const publicConfigProblems = (config) => schemaProblems(config, SETTINGS, "verification.json").map((p) => p.replace(/^verification\.json\./u, ""));

/**
 * Strict RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, a leading UTF-8 byte-order mark
 * dropped, blank lines skipped. A quote inside an unquoted field, text after a closing quote and a quote
 * left open are errors, not guesses.
 */
export function parseCsv(text, label = "CSV") {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let wasQuoted = false;
  let line = 1;
  const s = text.replace(/^\uFEFF/u, "");
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') {
        quoted = false;
        const next = s[i + 1];
        if (next !== undefined && next !== "," && next !== "\n" && next !== "\r") throw new Error(`${label}: line ${line}: text after a closing quote`);
      } else {
        if (c === "\n") line += 1;
        field += c;
      }
    } else if (c === '"') {
      if (field !== "" || wasQuoted) throw new Error(`${label}: line ${line}: a quote inside an unquoted field`);
      quoted = true;
      wasQuoted = true;
    } else if (c === ",") { row.push(field); field = ""; wasQuoted = false; } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i += 1;
      row.push(field); rows.push(row); row = []; field = ""; wasQuoted = false; line += 1;
    } else field += c;
  }
  if (quoted) throw new Error(`${label}: a quoted field is never closed`);
  if (field !== "" || wasQuoted || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

/** A CSV with a header row, as objects. Every column name is unique and non-empty; every row has exactly as many fields as the header. */
export function csvObjects(text, label = "CSV") {
  const [head, ...rows] = parseCsv(text, label);
  if (!head) throw new Error(`${label}: no header row`);
  const seen = new Set();
  for (const h of head) {
    if (h === "") throw new Error(`${label}: a column has no name`);
    if (seen.has(h)) throw new Error(`${label}: the column ${JSON.stringify(h)} appears twice`);
    seen.add(h);
  }
  const objects = rows.map((r, i) => {
    if (r.length !== head.length) throw new Error(`${label}: record ${i + 2} has ${r.length} fields, the header has ${head.length}`);
    return Object.fromEntries(head.map((h, j) => [h, r[j]]));
  });
  Object.defineProperty(objects, "columns", { value: head });
  return objects;
}

/** JSON with every object's keys sorted, so that two documents compare by content, not key order */
export const canonical = (value) => JSON.stringify(value, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

/** where two JSON values differ, as "path: expected …, found …" lines (public figures only) */
export function differences(expected, found, at = "") {
  if (canonical(expected) === canonical(found)) return [];
  const objects = expected && found && typeof expected === "object" && typeof found === "object" && Array.isArray(expected) === Array.isArray(found);
  if (!objects) return [`${at || "(whole file)"}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(found)}`];
  const keys = [...new Set([...Object.keys(expected), ...Object.keys(found)])];
  return keys.flatMap((k) => differences(expected[k], found[k], at ? `${at}.${k}` : k));
}

/** a reply's ID: its values in the ID columns, joined with "-", such as "LB-5-1" */
const replyId = (row, columns) => columns.map((c) => row[c]).join("-");

/**
 * The study's descriptive statistics, from the coding matrix, as `defs` (verification.json,
 * study.statistics) defines them:
 *
 *   group, case, turn   the columns that hold them; id: the columns that name a reply
 *   groupOrder          every group, in order; a row of any other group is an error
 *   measures            name → { column } (a 0/1 column, summed), { column, equals } (rows with that value),
 *                       or { firstTurn: { cases, column } } (first replies of those cases with a 1);
 *                       allowEmpty: true lets a 0/1 column be blank (counted as 0); otherwise blank is an error
 *   views               name → one of
 *                         { tally, by, groups? }        how often each value of column `tally` occurs, by
 *                                                       "case" and/or "group" (nested in that order)
 *                         { strata, groups, measures }  stratum → { cases }: each measure counted per group
 *                                                       within those cases
 *                         { series }                    scenario → { measure, set? } (one count per group, in
 *                                                       groupOrder) or { group, measures, set? } (one count per
 *                                                       measure for one group), or an object of such scenarios;
 *                                                       set: reply ID → { measure: 0 or 1 } overrides the
 *                                                       matrix for that reply in that scenario only, and needs
 *                                                       basis: { reason, evidence: [reply IDs] } naming each
 *                                                       reply it changes; an override must change a value the
 *                                                       scenario counts, and "main" may not override anything
 *
 * Returns { sessions, replies, totals, views }.
 */
export function computeStats(rows, defs) {
  const columns = rows.columns ?? Object.keys(rows[0] ?? {});
  const need = (column, what) => { if (!columns.includes(column)) throw new Error(`statistics: ${what} names the column ${JSON.stringify(column)}, which the matrix does not have`); };
  for (const k of ["group", "case", "turn"]) need(defs[k], k);
  if (!Array.isArray(defs.id) || defs.id.length === 0) throw new Error("statistics: id names the columns that identify a reply");
  for (const c of defs.id) need(c, "id");
  if (!Array.isArray(defs.groupOrder) || defs.groupOrder.length === 0) throw new Error("statistics: groupOrder lists every group");
  for (const r of rows) if (!defs.groupOrder.includes(r[defs.group])) throw new Error(`statistics: the matrix has a row of group ${JSON.stringify(r[defs.group])}, which groupOrder does not name`);
  const ids = rows.map((r) => replyId(r, defs.id));
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup !== undefined) throw new Error(`statistics: two rows of the matrix are both reply ${dup}`);
  const known = new Set(ids);

  for (const [name, m] of Object.entries(defs.measures)) need(m.firstTurn ? m.firstTurn.column : m.column, `measure ${name}`);
  const bit = (value, column, allowEmpty) => {
    if (value === "1") return 1;
    if (value === "0" || (value === "" && allowEmpty)) return 0;
    throw new Error(`statistics: ${column} holds ${JSON.stringify(value)}, not 0 or 1${value === "" ? " (a blank is allowed only where the measure says allowEmpty)" : ""}`);
  };
  const value = (row, name, set) => {
    const m = own(defs.measures, name);
    if (!m) throw new Error(`statistics: no measure named ${name}`);
    const override = own(own(set, replyId(row, defs.id)), name);
    if (override !== undefined) return override;
    if (m.firstTurn) return row[defs.turn] === "1" && m.firstTurn.cases.map(String).includes(row[defs.case]) ? bit(row[m.firstTurn.column], m.firstTurn.column, m.allowEmpty) : 0;
    if (m.equals !== undefined) return row[m.column] === m.equals ? 1 : 0;
    return bit(row[m.column], m.column, m.allowEmpty);
  };
  const count = (subset, name, set) => subset.reduce((n, r) => n + value(r, name, set), 0);
  const ofGroup = (g, subset = rows) => subset.filter((r) => r[defs.group] === g);
  const checkSet = (set, where) => {
    for (const [id, changes] of Object.entries(set ?? {})) {
      if (!known.has(id)) throw new Error(`statistics: ${where} changes reply ${id}, which the matrix does not have`);
      for (const [name, v] of Object.entries(changes)) {
        if (!own(defs.measures, name)) throw new Error(`statistics: ${where} changes ${name}, which is not a measure`);
        if (v !== 0 && v !== 1) throw new Error(`statistics: ${where} sets ${id} ${name} to ${JSON.stringify(v)}, not 0 or 1`);
      }
    }
  };

  const totals = {};
  for (const g of defs.groupOrder) {
    const mine = ofGroup(g);
    put(totals, g, { replies: mine.length, ...Object.fromEntries(Object.keys(defs.measures).map((name) => [name, count(mine, name)])) });
  }

  const keyOf = { case: defs.case, group: defs.group };
  const tally = (subset, by, column) => {
    if (by.length === 0) {
      const out = {};
      for (const r of subset) put(out, r[column], (own(out, r[column]) ?? 0) + 1);
      return out;
    }
    const [first, ...rest] = by;
    const out = {};
    for (const k of [...new Set(subset.map((r) => r[own(keyOf, first)]))]) put(out, k, tally(subset.filter((r) => r[own(keyOf, first)] === k), rest, column));
    return out;
  };
  const rowById = new Map(rows.map((r, i) => [ids[i], r]));
  const isFirstTurn = (row, m) => !m.firstTurn || (row[defs.turn] === "1" && m.firstTurn.cases.map(String).includes(row[defs.case]));
  // A scenario other than "main" may override single codes of the matrix, and each override must be one
  // that can matter: it changes a reply and a measure the scenario counts, to a value the matrix does not
  // already hold, and the scenario's basis names the reply. "main" is the matrix as coded.
  const scenario = (s, where, key) => {
    if (s.measure === undefined && s.group === undefined) return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, scenario(v, `${where}.${k}`, k)]));
    const unknown = Object.keys(s).filter((k) => !["measure", "group", "measures", "set", "basis"].includes(k));
    if (unknown.length) throw new Error(`statistics: ${where} has fields a scenario does not know: ${unknown.join(", ")}`);
    checkSet(s.set, where);
    let counts;
    if (s.measure !== undefined) {
      if (!own(defs.measures, s.measure)) throw new Error(`statistics: ${where} counts ${s.measure}, which is not a measure`);
      counts = (row, name) => name === s.measure;
    } else {
      if (!defs.groupOrder.includes(s.group)) throw new Error(`statistics: ${where} names group ${s.group}, which groupOrder does not`);
      if (!Array.isArray(s.measures) || s.measures.length === 0) throw new Error(`statistics: ${where} lists no measures`);
      for (const name of s.measures) if (!own(defs.measures, name)) throw new Error(`statistics: ${where} counts ${name}, which is not a measure`);
      counts = (row, name) => row[defs.group] === s.group && s.measures.includes(name);
    }
    const overrides = Object.entries(s.set ?? {});
    if (overrides.length) {
      if (key === "main") throw new Error(`statistics: ${where}: the main scenario may not override the matrix`);
      const b = s.basis;
      if (b === undefined) throw new Error(`statistics: ${where} overrides the matrix without a basis (basis: { reason, evidence: [the reply IDs it rests on] })`);
      const wellFormed = b && typeof b === "object" && Object.keys(b).every((k) => k === "reason" || k === "evidence") && typeof b.reason === "string" && b.reason.trim() !== "" && Array.isArray(b.evidence) && b.evidence.length > 0 && b.evidence.every((e) => typeof e === "string" && e !== "");
      if (!wellFormed) throw new Error(`statistics: ${where}: basis needs reason and evidence (the reply IDs it rests on), and nothing else`);
      for (const [id, changes] of overrides) {
        if (!b.evidence.includes(id)) throw new Error(`statistics: ${where}: basis.evidence does not name ${id}`);
        const row = rowById.get(id);
        for (const [name, v] of Object.entries(changes)) {
          if (!counts(row, name) || !isFirstTurn(row, own(defs.measures, name))) throw new Error(`statistics: ${where} changes ${id} ${name}, which the scenario does not count`);
          if (value(row, name) === v) throw new Error(`statistics: ${where} sets ${id} ${name} to ${v}, which the matrix already holds`);
        }
      }
    } else if (s.basis !== undefined) throw new Error(`statistics: ${where} gives a basis but overrides nothing`);
    if (s.measure !== undefined) return defs.groupOrder.map((g) => count(ofGroup(g), s.measure, s.set));
    return Object.fromEntries(s.measures.map((name) => [name, count(ofGroup(s.group), name, s.set)]));
  };
  const views = {};
  for (const [name, v] of Object.entries(defs.views ?? {})) {
    const groups = v.groups ?? defs.groupOrder;
    for (const g of groups) if (!defs.groupOrder.includes(g)) throw new Error(`statistics: view ${name} names group ${g}, which groupOrder does not`);
    const inGroups = rows.filter((r) => groups.includes(r[defs.group]));
    if (v.tally !== undefined) {
      need(v.tally, `view ${name}`);
      for (const b of v.by ?? []) if (!own(keyOf, b)) throw new Error(`statistics: view ${name} tallies by ${b}; only "case" and "group" are known`);
      put(views, name, tally(inGroups, v.by ?? [], v.tally));
    } else if (v.strata !== undefined) {
      put(views, name, Object.fromEntries(Object.entries(v.strata).map(([stratum, s]) => {
        const cases = s.cases.map(String);
        const within = inGroups.filter((r) => cases.includes(r[defs.case]));
        return [stratum, { cases, ...Object.fromEntries(groups.map((g) => [g, Object.fromEntries(v.measures.map((m) => [m, m === "replies" ? ofGroup(g, within).length : count(ofGroup(g, within), m)]))])) }];
      })));
    } else if (v.series !== undefined) put(views, name, scenario(v.series, `view ${name}`));
    else throw new Error(`statistics: view ${name} is not a tally, strata or series`);
  }
  return { sessions: new Set(rows.map((r) => `${r[defs.group]}|${r[defs.case]}`)).size, replies: rows.length, totals, views };
}

/** data/stats.json as the build writes it, from the public matrix */
export const statsDocument = (config, rows) => ({ record: config.record, edition: config.edition, countedFrom: config.study.matrix, definitions: config.study.statistics, ...computeStats(rows, config.study.statistics) });

/**
 * Where the study's own statistics file disagrees with the recount or with the contract. `fields`
 * (study.contract.statsFields) freezes the file's top-level fields: each must be there, and no other may
 * be. sessions, replies, totals and every view are compared with the recount in full; any other field
 * must be declared in study.notRecounted with the reason, and a recounted field may not be declared.
 * An empty file, or no list of fields, is a problem, not a pass.
 */
export function statsFileProblems(expected, theirs, notRecounted = {}, fields = undefined) {
  if (!isObject(theirs)) return ["the study's file is not a JSON object"];
  const problems = [];
  const listed = Array.isArray(fields) && fields.length > 0 && fields.every((f) => typeof f === "string" && f !== "");
  if (!listed) problems.push("the contract gives no list of the fields the study's file must hold (study.contract.statsFields)");
  const required = listed ? fields : [];
  const twice = [...new Set(required.filter((f, i) => required.indexOf(f) !== i))];
  if (twice.length) problems.push(`study.contract.statsFields names ${twice.join(", ")} twice`);
  const recounted = (key) => key === "sessions" || key === "replies" || key === "totals" || has(expected.views, key);
  for (const key of required) if (!has(theirs, key)) problems.push(`${key}: the contract requires this field, and the study's file does not hold it`);
  for (const [key, found] of Object.entries(theirs)) {
    if (listed && !required.includes(key)) problems.push(`${key}: the study's file holds a field the contract does not list`);
    if (recounted(key)) {
      if (has(notRecounted, key)) problems.push(`study.notRecounted declares ${key}, which is recounted`);
      problems.push(...differences(key === "sessions" || key === "replies" || key === "totals" ? expected[key] : own(expected.views, key), found, key));
    } else if (typeof own(notRecounted, key) !== "string" || own(notRecounted, key) === "") problems.push(`${key}: a figure that is neither recounted nor declared in study.notRecounted with a reason`);
  }
  for (const key of Object.keys(notRecounted)) if (!has(theirs, key)) problems.push(`study.notRecounted declares ${key}, which the study's file does not hold`);
  return problems;
}

/**
 * Where the matrix breaks the study's contract: the number of replies and sessions, replies per group
 * (every group of groupOrder, and no other), allowed values, and, where the contract freezes them, the
 * matrix's columns and the names of the views.
 */
export function contractProblems(rows, config) {
  const C = config.study.contract;
  const S = config.study.statistics;
  if (!C) return ["verification.json declares no study.contract"];
  const problems = [];
  if (rows.length !== C.replies) problems.push(`the matrix has ${rows.length} replies, the contract says ${C.replies}`);
  const sessions = new Set(rows.map((r) => `${r[S.group]}|${r[S.case]}`)).size;
  if (sessions !== C.sessions) problems.push(`the matrix has ${sessions} sessions, the contract says ${C.sessions}`);
  const perGroup = C.perGroup ?? {};
  for (const g of S.groupOrder ?? []) if (!has(perGroup, g)) problems.push(`the contract gives no reply count for group ${g}`);
  for (const [g, n] of Object.entries(perGroup)) {
    if (!(S.groupOrder ?? []).includes(g)) { problems.push(`the contract counts group ${g}, which groupOrder does not name`); continue; }
    const found = rows.filter((r) => r[S.group] === g).length;
    if (found !== n) problems.push(`group ${g} has ${found} replies, the contract says ${n}`);
  }
  for (const [column, allowed] of Object.entries(C.values ?? {})) {
    if (!(rows.columns ?? []).includes(column)) { problems.push(`the contract restricts ${column}, which the matrix does not have`); continue; }
    const bad = [...new Set(rows.map((r) => r[column]).filter((v) => !allowed.includes(v)))];
    if (bad.length) problems.push(`${column} holds ${bad.map((v) => JSON.stringify(v)).join(", ")}, outside the contract's values`);
  }
  if (C.columns !== undefined && (rows.columns ?? []).join("\u0000") !== C.columns.join("\u0000")) problems.push(`the matrix has the columns ${(rows.columns ?? []).join(",")}, the contract says ${C.columns.join(",")}`);
  const views = Object.keys(S.views ?? {}).sort();
  if (C.views !== undefined && views.join("\u0000") !== [...C.views].sort().join("\u0000")) problems.push(`the statistics define the views ${views.join(", ") || "(none)"}, the contract says ${[...C.views].sort().join(", ") || "(none)"}`);
  return problems;
}

/**
 * data/replies.json as the build writes it: every coded reply, its codes as the matrix holds them, and
 * the public files of its screenshots and transcript (the matrix names them by their path inside the
 * internal archive, so MAPPING.csv turns each into its public path; such a path must be published, not
 * masked). Every screenshot, extra ones included, must be a picture filed under
 * evidence/screenshots/<group>/c<case>-…: the build files it under the group and case of the first
 * place it was found. A reply that shows a screenshot filed under another group or case must be declared
 * in study.replies.crossLinks with the reason, the reply's own path in the matrix and the screenshot's
 * SHA-256, so the exception holds for those bytes from that place only; an unused declaration fails.
 */
export function repliesDocument(config, rows, mapping) {
  const R = config.study.replies;
  const S = config.study.statistics;
  const crossLinks = R.crossLinks ?? {};
  const malformed = crossLinkProblems(crossLinks);
  if (malformed.length) throw new Error(malformed.join("; "));
  const publicOf = new Map(mapping.map((m) => [norm(m.internal_path), m]));
  const resolve = (container, path) => {
    if (!path) return [];
    return path.split(/[;；]\s*/u).filter(Boolean).map((p) => {
      const base = own(R.containers, container);
      if (base === undefined) throw new Error(`replies: no container "${container}" in study.replies.containers`);
      const internal = `${base}${p}`;
      const hit = publicOf.get(norm(internal));
      if (!hit) throw new Error(`replies: ${internal} is not in the internal archive under a published path`);
      if (!hit.public_path) throw new Error(`replies: ${internal} is ${hit.disposition}, so the reply cannot point to it`);
      return { internal, path: hit.public_path, sha256: hit.public_sha256 };
    });
  };
  const used = new Set();
  const pictures = (id, row, found) => found.map((s) => {
    const filed = SCREENSHOT_PATH.exec(s.path);
    if (!filed) throw new Error(`replies: ${id} shows ${s.internal} as a screenshot, but it is not a picture filed under evidence/screenshots (it was published as ${s.path})`);
    if (filed[1] !== row[S.group] || filed[2] !== row[S.case]) {
      const link = own(own(crossLinks, id), s.path);
      if (!link) throw new Error(`replies: ${id} shows ${s.path}, filed under group ${filed[1]} case ${filed[2]}; declare it in study.replies.crossLinks with reason, internal and sha256, or correct the matrix`);
      if (norm(link.internal) !== norm(s.internal)) throw new Error(`replies: crossLinks: ${id} → ${s.path} names ${link.internal}, but the reply shows ${s.internal}`);
      if (link.sha256 !== s.sha256) throw new Error(`replies: crossLinks: ${id} → ${s.path} gives a SHA-256 that is not the screenshot's`);
      used.add(`${id} ${s.path}`);
    }
    return s.path;
  });
  const replies = rows.map((r) => {
    const id = replyId(r, R.id);
    const screenshots = pictures(id, r, resolve(r[R.container], r[R.screenshot]));
    const extraScreenshots = pictures(id, r, resolve(r[R.container], r[R.extra]));
    const transcripts = resolve(r[R.container], r[R.transcript]);
    if (transcripts.length > 1) throw new Error(`replies: ${id} names ${transcripts.length} transcripts, not one`);
    if (transcripts[0] && !isText(transcripts[0].path)) throw new Error(`replies: ${id}'s transcript ${transcripts[0].internal} is not a text file`);
    return { id, screenshots, extraScreenshots, transcript: transcripts[0]?.path ?? "", codes: r };
  });
  for (const [id, links] of Object.entries(crossLinks)) for (const s of Object.keys(links)) if (!used.has(`${id} ${s}`)) throw new Error(`replies: study.replies.crossLinks declares ${id} → ${s}, which the replies do not need`);
  const ids = replies.map((x) => x.id);
  if (new Set(ids).size !== ids.length) throw new Error("replies: two rows of the matrix share an id");
  return { record: config.record, edition: config.edition, countedFrom: config.study.matrix, id: R.id, replies };
}

/** files that are not the build's own, not a published member and not a named hand-written file */
export function unexpectedFiles(files, mapping, authored) {
  const allowed = new Set([...GENERATED, ...authored, ...mapping.map((r) => r.public_path).filter(Boolean)]);
  return files.filter((f) => !allowed.has(f));
}

/** Where MAPPING.csv is malformed: its columns, unique IDs and paths, known dispositions, and which fields each disposition fills. */
export function mappingProblems(mapping) {
  const problems = [];
  if ((mapping.columns ?? []).join(",") !== MAPPING_COLUMNS.join(",")) problems.push(`the columns are not ${MAPPING_COLUMNS.join(",")}`);
  const dup = (key) => { const seen = new Set(); return mapping.map((r) => r[key]).filter((v) => (seen.has(v) ? true : (seen.add(v), false))); };
  for (const key of ["id", "internal_path"]) { const d = dup(key); if (d.length) problems.push(`${key} repeats: ${[...new Set(d)].slice(0, 5).join(", ")}`); }
  for (const r of mapping) {
    const at = `${r.id}`;
    if (!/^M\d{4,}$/u.test(r.id)) problems.push(`${at}: not a member ID`);
    if (!DISPOSITIONS.includes(r.disposition)) { problems.push(`${at}: unknown disposition ${JSON.stringify(r.disposition)}`); continue; }
    const shown = r.disposition !== "withheld" && r.disposition !== "container";
    if (shown !== (r.public_path !== "")) problems.push(`${at}: ${r.disposition} ${shown ? "without" : "with"} a public path`);
    if (shown && !/^evidence\/(files|screenshots)\//u.test(r.public_path)) problems.push(`${at}: public path outside evidence/files and evidence/screenshots`);
    if (shown && !/^[0-9a-f]{64}$/u.test(r.public_sha256)) problems.push(`${at}: no public SHA-256`);
    if (r.internal_sha256 !== "" && r.internal_sha256 !== r.public_sha256) problems.push(`${at}: the internal SHA-256 is given only for a member published as it was, and must equal the public one`);
    if (r.disposition === "published" && r.internal_sha256 === "") problems.push(`${at}: published as it was, but without its internal SHA-256`);
    if (r.disposition === "redacted" && r.internal_sha256 !== "") problems.push(`${at}: redacted, yet the SHA-256 of the original is given`);
    // the size goes with the internal SHA-256: an unpublished original's size would tell how much was removed
    if (r.internal_sha256 === "" && r.bytes !== "") problems.push(`${at}: a size without the internal SHA-256; the size of content not published as it was is not given`);
    if (r.internal_sha256 !== "" && !/^(0|[1-9]\d*)$/u.test(r.bytes)) problems.push(`${at}: published as it was, but without its size`);
  }
  return problems;
}

/** every file under a folder, as folder-relative "/" paths; a symbolic link is returned in `links`, not followed */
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

function main() {
  if (Number(process.versions.node.split(".")[0]) < 18) { console.log(`verify.mjs needs Node.js 18 or later; this is ${process.versions.node}.`); process.exitCode = 1; return; }
  const args = process.argv.slice(2);
  const self = fileURLToPath(import.meta.url);
  const study = args.includes("--study") ? args[args.indexOf("--study") + 1] : undefined;
  if (args.includes("--study") && !study) throw new Error("--study takes the study folder");
  // Node resolves the links in the path of the script it runs, so ROOT is the study's real folder; a
  // study reached through a link is therefore read where it really is, and its own walk refuses links
  const ROOT = study ? resolve(study) : dirname(dirname(self));
  if (realpathSync(ROOT) !== ROOT) throw new Error(`verify.mjs: the study folder ${ROOT} is reached through a symbolic link`);
  const running = readFileSync(self);
  const expect = args.includes("--expect") ? args[args.indexOf("--expect") + 1] : undefined;
  if (args.includes("--expect") && !/^[0-9a-f]{64}$/u.test(expect ?? "")) throw new Error("--expect takes the 64-hex SHA-256 of SHA256SUMS from the release record");
  const fails = [];
  const say = (ok, what) => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}`); if (!ok) fails.push(what); };
  const read = (f) => readFileSync(join(ROOT, f));
  const attempt = (fn) => { try { return [fn(), undefined]; } catch (error) { return [undefined, error.message]; } };
  const config = JSON.parse(read("verification/verification.json").toString("utf8"));
  const [mapping, mappingError] = attempt(() => csvObjects(read("evidence/MAPPING.csv").toString("utf8"), "evidence/MAPPING.csv"));
  const { files, links } = walk(ROOT);

  // 1. layout and settings
  const settings = publicConfigProblems(config);
  if (!files.includes("verification/verify.mjs")) settings.push("verification/verify.mjs is missing: the study must carry the verifier its release names");
  else if (!read("verification/verify.mjs").equals(running)) settings.push(`verification/verify.mjs is not the verifier running this check (its SHA-256 is ${sha256(read("verification/verify.mjs"))}, this verifier's ${sha256(running)})`);
  const extra = mapping ? unexpectedFiles(files, mapping, Array.isArray(config.authored) ? config.authored : []) : [];
  say(!mappingError && extra.length === 0 && links.length === 0 && settings.length === 0, `layout: ${files.length} files, each written by the build, published from MAPPING.csv or named as hand-written; verification.json holds only fields the public settings know, and verification/verify.mjs is the verifier running${extra.length ? `; not accounted for: ${extra.join(", ")}` : ""}${links.length ? `; symbolic links: ${links.join(", ")}` : ""}${mappingError ? `; ${mappingError}` : ""}${settings.length ? `\n      ${settings.slice(0, 20).join("\n      ")}` : ""}`);

  // 2. SHA256SUMS
  const sumsBytes = read("SHA256SUMS");
  const listed = new Map();
  const badLines = [];
  for (const line of sumsBytes.toString("utf8").split("\n").filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}(.+)$/u.exec(line);
    // GEMINI-04: a path listed twice, or SHA256SUMS listing itself, is a malformed line, as in release-check and the website loader
    if (m && !m[2].split("/").includes("..") && !m[2].startsWith("/") && m[2] !== "SHA256SUMS" && !listed.has(m[2])) listed.set(m[2], m[1]); else badLines.push(line.slice(0, 80));
  }
  const hashed = files.filter((f) => f !== "SHA256SUMS");
  const crlf = (f) => isText(f) && sha256(read(f).toString("latin1").replaceAll("\r\n", "\n")) === listed.get(f);
  const wrong = hashed.filter((f) => listed.get(f) !== sha256(read(f)));
  const missing = [...listed.keys()].filter((f) => !hashed.includes(f));
  const hint = wrong.some(crlf) ? ". Line endings were converted (a Git checkout without the study's .gitattributes?); use the Release ZIP, or clone again with .gitattributes in place" : "";
  say(wrong.length === 0 && missing.length === 0 && badLines.length === 0, `SHA256SUMS: ${hashed.length} files hashed${wrong.length ? `; not as listed: ${wrong.join(", ")}${hint}` : ""}${missing.length ? `; listed but missing: ${missing.join(", ")}` : ""}${badLines.length ? `; malformed or repeated lines: ${badLines.length}` : ""}`);

  // 3. MAPPING.csv
  if (mapping) {
    const problems = mappingProblems(mapping);
    for (const r of mapping.filter((x) => x.public_path)) {
      if (!files.includes(r.public_path)) problems.push(`${r.id}: ${r.public_path} is missing`);
      else if (sha256(read(r.public_path)) !== r.public_sha256) problems.push(`${r.id}: ${r.public_path} does not have the SHA-256 the row gives`);
      else if (r.internal_sha256 !== "" && read(r.public_path).length !== Number(r.bytes)) problems.push(`${r.id}: ${r.public_path} does not have the size the row gives`);
    }
    const counts = Object.fromEntries(DISPOSITIONS.map((d) => [d, mapping.filter((r) => r.disposition === d).length]));
    say(problems.length === 0, `MAPPING.csv: ${mapping.length} internal members (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}); well formed, every published file present with its SHA-256${problems.length ? `\n      ${problems.slice(0, 20).join("\n      ")}${problems.length > 20 ? `\n      … ${problems.length - 20} more` : ""}` : ""}`);
  } else say(false, `MAPPING.csv: ${mappingError}`);

  // 4. statistics
  const [rows, matrixError] = attempt(() => csvObjects(read(config.study.matrix).toString("utf8"), config.study.matrix));
  const [expected, statsError] = rows ? attempt(() => statsDocument(config, rows)) : [undefined, matrixError];
  const problems = [];
  if (statsError) problems.push(statsError);
  else {
    problems.push(...contractProblems(rows, config).map((p) => `contract: ${p}`));
    problems.push(...differences(expected, JSON.parse(read("data/stats.json").toString("utf8"))).map((d) => `data/stats.json ${d}`));
    if (!mapping?.some((r) => r.public_path === config.study.matrix)) problems.push(`${config.study.matrix} is not a published member in MAPPING.csv`);
    if (config.study.statsFile) problems.push(...statsFileProblems(expected, JSON.parse(read(config.study.statsFile).toString("utf8")), config.study.notRecounted, config.study.contract?.statsFields).map((p) => `the study's statistics file, ${p}`));
  }
  const declared = Object.keys(config.study.notRecounted ?? {});
  say(problems.length === 0, `statistics: ${expected ? `${expected.replies} replies in ${expected.sessions} sessions, ${Object.keys(expected.totals).length} groups × ${Object.keys(config.study.statistics.measures).length} measures and ${Object.keys(expected.views).length} views counted again from the matrix; ` : ""}the contract holds, data/stats.json and the study's own file equal the recount and the study's file holds exactly the fields the contract lists${declared.length ? ` (not recounted, as declared: ${declared.join(", ")})` : ""}${problems.length ? `\n      ${problems.slice(0, 30).join("\n      ")}${problems.length > 30 ? `\n      … ${problems.length - 30} more` : ""}` : ""}`);

  // 5. replies
  if (config.study.replies) {
    const issues = [];
    if (rows && mapping) {
      const [rebuilt, replyError] = attempt(() => repliesDocument(config, rows, mapping));
      if (replyError) issues.push(replyError);
      else issues.push(...differences(rebuilt, JSON.parse(read("data/replies.json").toString("utf8"))).map((d) => `data/replies.json ${d}`));
    } else issues.push("the matrix or MAPPING.csv could not be read");
    say(issues.length === 0, `replies: ${rows?.length ?? 0} replies built again from the matrix and MAPPING.csv, each screenshot under its own reply's group and case or declared${issues.length ? `\n      ${issues.slice(0, 20).join("\n      ")}${issues.length > 20 ? `\n      … ${issues.length - 20} more` : ""}` : ""}`);
  }

  // 6. public scan and pictures
  const hits = [];
  const scan = Array.isArray(config.scan) ? config.scan : [];
  for (const f of files) {
    const bytes = read(f);
    // a picture's bytes are searched too: text can sit in a part of the picture, or in uncompressed pixels
    const views = isText(f) ? [["character", bytes.toString("utf8")]] : [["byte", bytes.toString("latin1")], ["UTF-8 character", bytes.toString("utf8")]];
    scan.forEach((rule, i) => {
      for (const [unit, text] of views) {
        const m = new RegExp(rule.pattern, scanFlags(rule.flags ?? "u")).exec(text);
        if (m) { hits.push(`${f}: public scan rule ${i + 1} (${rule.why}) at ${unit} ${m.index}`); break; }
      }
    });
  }
  const icc = new Map((config.images?.iccProfiles ?? []).map((p) => [p.sha256, p.reason]));
  const pictures = files.filter((f) => !isText(f));
  for (const f of pictures) hits.push(...pictureProblems(f, read(f), icc).map((p) => `${f}: ${p}`));
  say(hits.length === 0, `public scan: ${files.length} files against ${scan.length} public patterns; ${pictures.length} pictures read strictly (one still picture each, nothing after its end, only the minimal set of parts, colour profiles only from the ${icc.size} approved; containers, not pixels)${hits.length ? `\n      ${hits.slice(0, 30).join("\n      ")}` : ""}`);

  // 7. release binding
  const digest = sha256(sumsBytes);
  if (expect) say(digest === expect, `release: SHA256SUMS has SHA-256 ${digest}${digest === expect ? ", the value given with --expect" : `, not the value given with --expect (${expect})`}`);
  else console.log(`NOTE  release: not checked. SHA256SUMS has SHA-256 ${digest}; compare it with the release record, or run again with --expect <sha256>. Without that, these checks only show that the study agrees with itself.`);

  console.log(study
    ? `NOTE  verifier: a copy run from outside the study (SHA-256 ${sha256(running)}); check 1 compared the study's verification/verify.mjs with it.`
    : `NOTE  verifier: the study's own copy (SHA-256 ${sha256(running)}), which can vouch only for itself. Compare that SHA-256 with the release record's verifier_sha256, or run the research repository's copy with --study <this folder>.`);
  console.log(fails.length ? `\n${fails.length} check(s) failed.` : `\nEvery check passed${expect ? ", and SHA256SUMS has the SHA-256 given with --expect" : ""}.`);
  if (fails.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
