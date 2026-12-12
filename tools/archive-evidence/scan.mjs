// The last gate before anything is written: every file that would go into the package is scanned,
// generated files and hand-written files included, not only the members of the internal archive.
//
// scanFiles(files, rules) runs each rule over each file: a `regex` over the UTF-8 text of text files (and
// over the same text with JSON \uXXXX escapes decoded, so that a word written as escapes is still found)
// and over the raw bytes of every other file read as Latin-1 and as UTF-8 (GPT-R3-IMG-01: words can sit in
// a part of a picture or in uncompressed pixels), a `literal` over the bytes of every file, pictures included. literalForms(text) gives the byte forms a
// private string can take in a published file: as written, JSON-escaped, and JSON-escaped to ASCII.
// secretHits(text, secrets) finds a secret hex value (an unpublished SHA-256, the salt): whole or its first
// 8 hex digits or more, in either case, even broken into groups by single spaces, colons, dots, dashes or
// underscores, or the whole value in base64 or base64url. Pictures are read by parseImage and
// pictureProblems in verify-template.mjs, which verify.mjs runs again in public.
//
// Hits name the file, the rule and an offset, never the matched text: a log must not leak what the
// scan exists to keep out.
import { Buffer } from "node:buffer";
import { isText, scanFlags } from "./verify-template.mjs";

const unescapeJson = (text) => text.replace(/\\u([0-9a-fA-F]{4})/gu, (_, h) => String.fromCharCode(Number.parseInt(h, 16)));

/** the byte forms a private string can take in a published file */
export function literalForms(text) {
  const escaped = JSON.stringify(text).slice(1, -1);
  const ascii = escaped.replace(/[\u007f-￿]/gu, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const forms = [text, escaped, ascii, ascii.replace(/\\u([0-9a-f]{4})/gu, (_, h) => `\\u${h.toUpperCase()}`)];
  return [...new Set(forms)].map((f) => Buffer.from(f, "utf8"));
}

/**
 * Every hit of every rule in every file. `files` maps package paths to bytes; a rule is
 * { id, why, regex } (text files) or { id, why, literal: Buffer } (every file).
 */
export function scanFiles(files, rules) {
  const hits = [];
  for (const [path, bytes] of files) {
    const text = isText(path) ? bytes.toString("utf8") : undefined;
    const decoded = text === undefined ? undefined : unescapeJson(text);
    for (const rule of rules) {
      if (rule.literal) {
        const at = bytes.indexOf(rule.literal);
        if (at >= 0) hits.push({ path, id: rule.id, why: rule.why, where: `byte ${at}` });
      } else if (text !== undefined) {
        // GEMINI-06: without g and y a rule searches the whole text, not from lastIndex or only at its start
        const re = new RegExp(rule.regex.source, scanFlags(rule.regex.flags));
        const m = re.exec(text);
        if (m) hits.push({ path, id: rule.id, why: rule.why, where: `character ${m.index}` });
        else if (decoded !== text && re.test(decoded)) hits.push({ path, id: rule.id, why: rule.why, where: "a JSON \\u escape" });
      } else {
        const re = new RegExp(rule.regex.source, scanFlags(rule.regex.flags));
        const latin = re.exec(bytes.toString("latin1"));
        const utf8 = latin ? undefined : re.exec(bytes.toString("utf8"));
        if (latin) hits.push({ path, id: rule.id, why: rule.why, where: `byte ${latin.index}` });
        else if (utf8) hits.push({ path, id: rule.id, why: rule.why, where: `UTF-8 character ${utf8.index} of the raw bytes` });
      }
    }
  }
  return hits;
}

/**
 * Where `text` names a secret hex value of `secrets` (hex → label): { label, form, at } for each run of
 * hex digits (single separators allowed) that holds 8 or more leading digits of a secret, and for each
 * whole secret in base64.
 */
export function secretHits(text, secrets) {
  const byPrefix = new Map();
  const base64 = new Map();
  for (const [hex, label] of secrets) {
    const key = hex.slice(0, 8);
    byPrefix.set(key, [...(byPrefix.get(key) ?? []), [hex, label]]);
    const b64 = Buffer.from(hex, "hex").toString("base64").replace(/=+$/u, "");
    base64.set(b64, label);
    base64.set(b64.replaceAll("+", "-").replaceAll("/", "_"), label);
  }
  const hits = [];
  for (const m of text.matchAll(/[0-9a-f](?:[\s:._-]?[0-9a-f]){7,}/giu)) {
    const digits = [];
    const at = [];
    for (let i = 0; i < m[0].length; i += 1) if (/[0-9a-f]/iu.test(m[0][i])) { digits.push(m[0][i].toLowerCase()); at.push(m.index + i); }
    const run = digits.join("");
    for (let i = 0; i + 8 <= run.length; i += 1) {
      for (const [hex, label] of byPrefix.get(run.slice(i, i + 8)) ?? []) {
        let n = 8;
        while (n < hex.length && i + n < run.length && run[i + n] === hex[n]) n += 1;
        hits.push({ label, form: n === hex.length ? "in hex" : `its first ${n} hex digits`, at: at[i] });
      }
    }
  }
  if (base64.size) {
    for (const m of text.matchAll(/[A-Za-z0-9+/_-]{43,}/gu)) {
      for (let i = 0; i + 43 <= m[0].length; i += 1) {
        const label = base64.get(m[0].slice(i, i + 43));
        if (label) hits.push({ label, form: "in base64", at: m.index + i });
      }
    }
  }
  return hits;
}
