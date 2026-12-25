import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { CLOSED_PAGES } from "./security-policy.js";

// GitHub Pages lets a browser keep a file for ten minutes and then has it ask again, file by file, whether it has
// changed: 85 questions for the home page. So the last step of the build gives every file a page names the first
// characters of its content's SHA-256 as a version (?v=…), and sw.js keeps files so named until their version changes.
// A page itself is never kept: it is asked for every time and says which versions it wants.
//
// A script's files get theirs where the script names them in full ("assets/scope/back.webp"). Names that scripts put
// together (frames, the menu's pictures) carry no version and load as they always did.

const VERSION_LENGTH = 10;
/** What is worth keeping, by extension; films are asked for in pieces, which a kept copy cannot answer. */
const KEPT = /\.(?:css|js|svg|png|jpe?g|webp|woff2)$/u;
/**
 * The tab icons keep one address for good, as search engines ask, and sw.js is always asked for afresh. The gems'
 * turning strips are fetched ahead by home.js under their plain names.
 */
const FIXED = /^(?:assets\/logo\/(?:favicon|apple-touch-icon)|assets\/gems\/gem-\d-turn|sw\.js$|observatory\/try\/|spectrum\/)/u;
/** Addresses in markup. The first frames of moving pictures (data-scrub, data-wax, data-knob) are left alone: scripts read the folder from them. */
const ATTRIBUTE = /(\s(?:src|href|poster|data-poster-m|data-poster-l|data-loupe|data-both)=")([^"]*)(")/gu;
const SRCSET = /(\s(?:srcset|imagesrcset)=")([^"]*)(")/gu;
const CSS_URL = /url\((["']?)([^"')]+)\1\)/gu;
/** A file of the site that a script names in full, seen from the site's root. */
const SCRIPT_NAME = /"(assets\/[\w./-]+\.[a-z0-9]+)"/gu;
const VERSION = /\?v=[0-9a-f]{10}(?![0-9a-f])/gu;
/** A page's own stylesheets, as withOwnStyles writes them (spectrum-site.ts). */
const OWN_STYLES = /<style data-sheet>[\s\S]*?<\/style>\n?/gu;

/** The scripts a page names ahead, as withScriptsAhead writes them (spectrum-site.ts). */
const AHEAD = /<link rel="preload" as="script"[^>]*>\n?/gu;

/** A page without what only says how its files are delivered, to see whether the page itself has changed (indexnow.ts). */
export const withoutDelivery = (html: string): string => html.replace(VERSION, "").replace(OWN_STYLES, "").replace(AHEAD, "");

export async function versionSite(outputDirectory: string, basePath: string): Promise<void> {
  const files = (await readdir(outputDirectory, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(outputDirectory.length + 1).replaceAll("\\", "/"));
  const versions = new Map<string, string>();
  const versionOf = (content: string | Uint8Array): string => createHash("sha256").update(content).digest("hex").slice(0, VERSION_LENGTH);

  /** The address with its file's version, when it names a file of the site that may be kept. */
  const versioned = (address: string, page: string): string => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/iu.test(address) || /[?#]/u.test(address)) return address;
    const file = address.startsWith("/")
      ? address.startsWith(`${basePath}/`) ? address.slice(basePath.length + 1) : undefined
      : posix.normalize(posix.join(posix.dirname(page), address));
    const version = file === undefined ? undefined : versions.get(file);
    return version === undefined ? address : `${address}?v=${version}`;
  };
  const inCss = (css: string, page: string): string => css.replace(CSS_URL, (_match, quote: string, address: string) => `url(${quote}${versioned(address, page)}${quote})`);

  // the Observatory's tool travels as it is in the repository, its scripts and look unchanged (FIXED)
  const kept = files.filter((file) => KEPT.test(file) && !FIXED.test(file));
  for (const file of kept) if (!/\.(?:css|js)$/u.test(file)) versions.set(file, versionOf(await readFile(join(outputDirectory, file))));
  // scripts and stylesheets name files themselves, so their own versions come after those
  for (const file of kept) {
    if (!file.endsWith(".js")) continue;
    const before = await readFile(join(outputDirectory, file), "utf8");
    const script = before.replace(SCRIPT_NAME, (_match, address: string) => `"${versioned(address, "index.html")}"`);
    if (script !== before) await writeFile(join(outputDirectory, file), script, "utf8");
    versions.set(file, versionOf(script));
  }
  for (const file of kept) {
    if (!file.endsWith(".css")) continue;
    const css = inCss(await readFile(join(outputDirectory, file), "utf8"), file);
    await writeFile(join(outputDirectory, file), css, "utf8");
    versions.set(file, versionOf(css));
  }
  // the sitemap lists the pages' pictures by the addresses the pages give them
  if (files.includes("sitemap.xml")) {
    const sitemap = await readFile(join(outputDirectory, "sitemap.xml"), "utf8");
    await writeFile(join(outputDirectory, "sitemap.xml"), sitemap.replace(/(<image:loc>)(https?:\/\/[^/]+)(\/[^<]*)(?=<\/image:loc>)/gu, (_match, tag: string, origin: string, path: string) => `${tag}${origin}${versioned(path, "sitemap.xml")}`), "utf8");
  }
  for (const file of files) {
    if (!file.endsWith(".html") || CLOSED_PAGES.test(file)) continue;
    const html = await readFile(join(outputDirectory, file), "utf8");
    // scripts build markup from strings: only a script element's own tag is touched, never its body, or its hash in the policy would not hold
    const parts = html.split(/(<script\b[^>]*>[\s\S]*?<\/script[^>]*>|<style\b[^>]*>[\s\S]*?<\/style>)/iu);
    const markup = (text: string): string => text
      .replace(ATTRIBUTE, (_match, before: string, address: string, after: string) => `${before}${versioned(address, file)}${after}`)
      .replace(SRCSET, (_match, before: string, list: string, after: string) => `${before}${list.split(",").map((candidate) => {
        const [address = "", ...size] = candidate.trim().split(/\s+/u);
        return [versioned(address, file), ...size].join(" ");
      }).join(", ")}${after}`);
    await writeFile(join(outputDirectory, file), parts.map((part, index) => index % 2 === 0
      ? markup(part)
      : /^<style/iu.test(part) ? inCss(part, file) : part.replace(/^<script\b[^>]*>/iu, markup)).join(""), "utf8");
  }
}
