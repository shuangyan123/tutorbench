import { copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { cdata, essayBody, type EssayBody } from "./essay-feed.js";
import { FONT_SHEET, PageFonts, withPageFamilies, type PageFontPlan } from "./page-fonts.js";
import { CLOSED_PAGES, withSecurityPolicy } from "./security-policy.js";

/**
 * Publishes the Spectrum redesign (website/prototypes/spectrum) as the public site.
 *
 * The redesign is written as one bilingual page per route, with relative links. The public site
 * keeps every existing URL, so each page is written twice: in English at its route and in
 * Chinese under /zh-cn/. The search and sharing metadata (title, description, robots, Open Graph,
 * canonical, hreflang, structured data) is taken from the existing generated page for the same
 * route, so those facts do not change with the new design.
 */
export interface SpectrumSiteOptions {
  readonly prototypeRoot: string;
  readonly outputDirectory: string;
  /** Normalized project-site path such as "/tutorbench", or "" at the domain root. */
  readonly basePath: string;
  /** Existing generated pages by output path ("about/index.html", "zh-cn/about/index.html"). */
  readonly legacyPages: ReadonlyMap<string, string>;
}

const ZH_PREFIX = "zh-cn/";
const NOT_FOUND = "404.html";
/** A page published at more than one address. */
const PAGE_ALIASES: Readonly<Record<string, readonly string[]>> = {};
/** Existing routes without a page of their own in the redesign: they send the reader to the closest page. */
const REDIRECTS: Readonly<Record<string, string>> = {
  // a profile of its own comes with the first public model; until then the models page is the whole story
  "models/profile/index.html": "models/index.html",
};
/**
 * The old site's placeholder routes (/models/[modelId]/, /data/trials/[trialId]/) were templates, not
 * pages: the redesign does not publish them.
 */
const isPlaceholderRoute = (path: string): boolean => path.includes("[");

export function isSpectrumSiteFile(relativePath: string): boolean {
  const [top] = relativePath.split("/");
  // blender-venv is a local, gitignored render environment, never part of the site
  if (top === "render" || top === "tools" || top === "blender-venv") return false;
  if (relativePath === "README.md" || relativePath === "journal-sample.html") return false;
  // only the K_ cover sequence and its reel are used; earlier cover renders stay in the repository
  return !/^assets\/cover\/(?!K_|reel-)/.test(relativePath);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function shippedFiles(prototypeRoot: string): Promise<string[]> {
  const entries = await readdir(prototypeRoot, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(prototypeRoot.length + 1).replaceAll("\\", "/"))
    .filter(isSpectrumSiteFile)
    .sort();
}

const cleanPage = (path: string): string => path.replace(/(^|\/)index\.html$/u, "$1");

/**
 * Drops the comments from a page script. The TypeScript printer writes the same program back out
 * from its syntax tree (statements, literals and template text unchanged), so nothing a regular
 * expression or a string holds can be mistaken for a comment.
 */
export function minifyJs(source: string, file: string): string {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const printed = ts.createPrinter({ removeComments: true }).printFile(tree);
  // the printer spreads one-line functions over several lines: keep whichever travels smaller
  return gzipSync(printed).length < gzipSync(source).length ? printed : source;
}

/**
 * Drops the comments and spare whitespace from a stylesheet (the sources are commented in two
 * languages). Strings are kept as written; every other run of whitespace becomes one space, and the
 * spaces next to braces and semicolons go.
 */
export function minifyCss(css: string): string {
  let out = "";
  let index = 0;
  while (index < css.length) {
    const char = css[index] ?? "";
    if (char === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      index = end < 0 ? css.length : end + 2;
      out += " ";
      continue;
    }
    if (char === '"' || char === "'") {
      let end = index + 1;
      while (end < css.length && css[end] !== char) end += css[end] === "\\" ? 2 : 1;
      out += css.slice(index, end + 1);
      index = end + 1;
      continue;
    }
    out += /\s/u.test(char) ? " " : char;
    index += 1;
  }
  // only touch the text between strings, so a space inside a quoted value is never removed
  return out
    .split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/u)
    .map((part, position) => position % 2 === 1 ? part : part
      .replace(/ {2,}/gu, " ")
      .replace(/ ?([{};]) ?/gu, "$1")
      .replace(/;\}/gu, "}"))
    .join("")
    .trim() + "\n";
}

/** Parts of a sheet whose pixels stay pixels: queries of the window, strings, addresses, a picture's own tile size, and the root's font size. */
const FIXED_PIXELS = /@media[^{]*\{|(?<=^|\})html\{[^}]*\}|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\)(?: 0 0 \/ \d+px \d+px)?/gu;
/**
 * On a window wider than a laptop's the whole page is set larger, as a poster is a larger setting of the same sheet: the
 * root's font size grows with the window (spectrum.css, "html"), and every measure of a published sheet counts in it.
 * The sources are written in pixels, at a root of 16px, which is what every window up to 1600px keeps. Hairlines and
 * the double rule (under 5px) stay as they are.
 */
export function scaleWithWindow(css: string): string {
  const scaled = (text: string): string => text.replace(/(?<![\w#.-])(-?(?:\d+(?:\.\d+)?|\.\d+))px\b/gu, (match, value: string) =>
    Math.abs(Number(value)) < 5 ? match : `${String(Number((Number(value) / 16).toFixed(6))).replace(/^(-?)0\./u, "$1.")}rem`);
  let out = "";
  let from = 0;
  for (const match of css.matchAll(FIXED_PIXELS)) {
    out += scaled(css.slice(from, match.index)) + match[0];
    from = match.index + match[0].length;
  }
  return out + scaled(css.slice(from));
}

/**
 * Browsers from before the end of 2022 (the ones on a school's old computers and on classroom screens) do not know `svh`,
 * the height of a phone's window with its bars out. They drop a measure written in it, or, where a variable stands
 * beside it, everything the property had: the home page's name then hid under the bar. Behind each rule that counts in
 * `svh` stands the same measure in `vh`, for them alone.
 */
export function withOlderWindowHeight(css: string): string {
  return css.replace(/([^{}"';]+)\{((?:[^{}"']|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')*)\}/gu, (rule, selector: string, body: string) => {
    const measures = body.split(/;(?![^(]*\))/u).filter((declaration) => /\dsvh\b/u.test(declaration));
    if (measures.length === 0) return rule;
    return `${rule}@supports not (height:1svh){${selector}{${measures.join(";").replace(/(\d)svh\b/gu, "$1vh")}}}`;
  });
}

/** The same for what a picture says about its width: the size it is shown at, in pixels, grows with the root's font size, so a large window asks for the sharper file. */
export function sizesWithWindow(html: string): string {
  return html.replace(/\b(imagesizes|sizes)="([^"]*)"/gu, (_match, name: string, value: string) =>
    `${name}="${value.replace(/(?<!(?:width|height): |[\w.])(\d{3,})px\b/gu, (_length, size: string) => `max(${size}px, ${String(Number(size) / 2)}px + ${String(Number((Number(size) / 32).toFixed(3)))}vw)`)}"`);
}

const OWN_SHEETS = /(?:<link rel="stylesheet" href="[^"]+\.css">\n)+/u;
/** What stands at the foot of every printed sheet (spectrum.css, "@page"): a page of the site writes its own address there. */
const PRINTED_ADDRESS = '"teachometry.com/"';
/**
 * Writes a page's stylesheets into the page. A first visit then paints from the page alone, one round trip sooner, and
 * the script that sends a Chinese reader across runs at once instead of waiting for them. The fonts' sheet stays a file of
 * its own (it is switched on after the first paint), and so does the one for readers without scripts. On paper the foot
 * of each sheet names the page's address, when the build knows it.
 */
export function withOwnStyles(html: string, { output, absolute, basePath }: Pick<PageContext, "output" | "absolute" | "basePath">, sheets: ReadonlyMap<string, string>): string {
  const links = OWN_SHEETS.exec(html);
  // the Observatory's tool page keeps the tool's own look as the tool has it
  if (links === null || CLOSED_PAGES.test(output)) return html;
  const root = absolute ? `${basePath}/` : "../".repeat(output.split("/").length - 1);
  const address = metaContent(html, "property", "og:url")?.replace(/^https?:\/\//u, "");
  const css = [...links[0].matchAll(/href="([^"]+)"/gu)].map(([, href = ""]) => {
    const file = absolute ? href.slice(root.length) : posix.normalize(posix.join(posix.dirname(output), href));
    const sheet = sheets.get(file);
    if (sheet === undefined) throw new Error(`Spectrum page ${output} names a stylesheet that is not published: ${href}`);
    // an element each: a rule left open at the end of one sheet must not run on into the next
    const own = address === undefined || absolute ? sheet : sheet.replace(PRINTED_ADDRESS, () => JSON.stringify(decodeURI(address)));
    return `<style data-sheet>${own.trimEnd().replace(/url\((["']?)assets\//gu, (_match, quote: string) => `url(${quote}${root}assets/`)}</style>\n`;
  });
  return html.replace(OWN_SHEETS, () => css.join(""));
}

const OWN_SCRIPT = /<script src="([^"]+)">/gu;
/**
 * Names a page's scripts in its head. A browser looks ahead in a page for the files it will need, but not for scripts
 * once a page brings its own security policy: it then finds each only after the one before has run, a round trip apiece.
 * The Observatory's tool page has such lines already (tools/build-observatory.mjs). Low priority: the first screen's
 * letters and pictures go first.
 */
export function withScriptsAhead(html: string): string {
  if (html.includes('<link rel="preload" as="script"')) return html;
  const lines = [...html.matchAll(OWN_SCRIPT)].map(([, src = ""]) => `<link rel="preload" as="script" fetchpriority="low" href="${src}">\n`);
  return html.replace("</head>", () => `${lines.join("")}</head>`);
}

interface PageContext {
  /** the page's path in the prototype */
  readonly source: string;
  /** where it is published */
  readonly output: string;
  readonly zh: boolean;
  /** write root-relative URLs (the 404 page is served at any depth) */
  readonly absolute: boolean;
  readonly pages: ReadonlySet<string>;
  readonly basePath: string;
}

function mapUrl(value: string, context: PageContext): string {
  if (value === "" || /^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/iu.test(value)) return value;
  const match = /^([^?#]*)(.*)$/su.exec(value);
  const path = match?.[1] ?? "";
  const suffix = match?.[2] ?? "";
  let target = posix.normalize(posix.join(posix.dirname(context.source), path));
  if (target === "." || target === "./") target = "";
  if (target.startsWith("..")) throw new Error(`Spectrum page ${context.source} links outside the site: ${value}`);
  const pageTarget = target === "" || target.endsWith("/") ? `${target}index.html` : target;
  const isPage = context.pages.has(pageTarget) || context.pages.has(`${target}/index.html`);
  let mapped = target;
  if (isPage) {
    mapped = cleanPage(context.pages.has(pageTarget) ? pageTarget : `${target}/index.html`);
    if (context.zh) mapped = `${ZH_PREFIX}${mapped}`;
  }
  if (context.absolute) return `${context.basePath}/${mapped}${suffix}`;
  const directoryLike = mapped === "" || mapped.endsWith("/");
  let relative = posix.relative(posix.dirname(context.output), mapped);
  if (directoryLike) relative = relative === "" ? "./" : `${relative}/`;
  return `${relative}${suffix}`;
}

function rewriteUrls(html: string, context: PageContext): string {
  // inline scripts build markup from strings: rewrite a <script> element's own tag, never its body
  return html
    .split(/(<script\b[^>]*>[\s\S]*?<\/script[^>]*>)/iu)
    .map((part, index) => index % 2 === 1
      ? part.replace(/^<script\b[^>]*>/iu, (tag) => rewriteAttributes(tag, context))
      : rewriteAttributes(part, context))
    .join("");
}

function rewriteAttributes(html: string, context: PageContext): string {
  // data-poster-m and -l: the posters about.js swaps in by the screen; data-code and data-loupe: the lines
  // of code and the large cover picture that archive.js fetches; data-scrub, data-wax and data-knob: the first
  // frame of a moving picture (scrub.js, results.js, micro.js), whose folder holds the others
  return html
    .replace(/(\s(?:href|src|poster|data-poster-m|data-poster-l|data-code|data-loupe|data-scrub|data-scrub-l|data-wax|data-knob|data-both))="([^"]*)"/gu, (_match, attribute: string, value: string) => `${attribute}="${mapUrl(value, context)}"`)
    .replace(/(\ssrcset)="([^"]*)"/gu, (_match, attribute: string, value: string) => `${attribute}="${value
      .split(",")
      .map((candidate) => {
        const [url = "", ...descriptor] = candidate.trim().split(/\s+/u);
        return [mapUrl(url, context), ...descriptor].join(" ");
      })
      .join(", ")}"`);
}

/**
 * Gives a page's pictures a blurred stand-in to show while they are on their way: the picture itself at 20
 * pixels wide, from tools/placeholders.json (tools/build-placeholders.py), as a background of the image.
 * Pictures without one (small, drawn or cut out) stay as they are.
 */
export function withPlaceholders(html: string, source: string, placeholders: Readonly<Record<string, string>>): string {
  return html.replace(/<img\b(?:"[^"]*"|[^">])*>/gu, (tag) => {
    const src = /\ssrc="([^"]+)"/u.exec(tag)?.[1];
    const soft = src === undefined ? undefined : placeholders[posix.normalize(posix.join(posix.dirname(source), src))];
    if (soft === undefined) return tag;
    const value = `--soft:url(data:image/webp;base64,${soft})`;
    return /\sstyle="/u.test(tag)
      ? tag.replace(/\sstyle="([^"]*)"/u, (_match, style: string) => ` data-soft style="${style.replace(/;?\s*$/u, "")};${value}"`)
      : tag.replace(/^<img/u, `<img data-soft style="${value}"`);
  });
}

const VOID_ELEMENTS: ReadonlySet<string> = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

/**
 * Keeps one language of a bilingual page. The sources pair every piece of copy as `.en` / `.zh`
 * elements and a stylesheet rule hides the other one; a published page has one language per URL,
 * so the hidden half is removed here instead. What a reader sees does not change, and a reader
 * that does not apply the stylesheet (reader modes, read-later tools, crawlers, translation) gets
 * the page in one language rather than both, sentence by sentence.
 *
 * Scripts, styles and comments are passed over as they are. The removed elements must be
 * well-formed (every start tag closed, in order): anything else stops the build.
 */
export function keepLanguage(html: string, language: "en" | "zh", source = "page"): string {
  const drop = language === "en" ? "zh" : "en";
  const token = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gu;
  let out = "";
  let kept = 0;
  let open: string[] = [];
  for (const match of html.matchAll(token)) {
    const [text, , closing, opening, attributes = ""] = match;
    const end = match.index + text.length;
    if (opening !== undefined) {
      const name = opening.toLowerCase();
      const childless = VOID_ELEMENTS.has(name) || attributes.trimEnd().endsWith("/");
      if (open.length > 0) {
        if (!childless) open.push(name);
        continue;
      }
      const classes = /\sclass="([^"]*)"/u.exec(attributes)?.[1]?.split(/\s+/u) ?? [];
      if (!classes.includes(drop)) continue;
      out += html.slice(kept, match.index);
      kept = end;
      if (!childless) open = [name];
    } else if (closing !== undefined && open.length > 0) {
      const name = open.pop();
      if (name !== closing.toLowerCase()) {
        throw new Error(`Spectrum page ${source}: </${closing}> closes <${name ?? "?"}> inside a .${drop} element.`);
      }
      if (open.length === 0) kept = end;
    }
  }
  if (open.length > 0) throw new Error(`Spectrum page ${source}: a .${drop} element is never closed.`);
  return out + html.slice(kept);
}

/** Attributes that the sources write once per language, as data-<name>-en / data-<name>-zh. */
const LOCALIZED_ATTRIBUTES: readonly (readonly [string, string])[] = [
  ["alt", "alt"],
  ["aria-label", "aria-label"],
  ["placeholder", "placeholder"],
  ["ph", "placeholder"],
  ["title", "title"],
];

/** What a screen reader calls the parts that every page has, in Chinese: the sources write these names once, in English. */
const SPOKEN_ZH: ReadonlyMap<string, string> = new Map([
  ["Primary", "主导航"], ["Site", "全站菜单"], ["Footer", "页脚"], ["Resources", "资源"], ["Project", "项目"],
  ["Contents", "目录"], ["On this page", "本页目录"], ["Breadcrumb", "所在位置"], ["More cases", "更多案例"],
]);

/**
 * Gives a published page its own language's alt text, labels, placeholders and hover titles in the markup
 * itself (the page scripts set the same values, but only once they run), and marks code so that
 * a browser's translation leaves commands and identifiers alone.
 */
export function localizeMarkup(html: string, language: "en" | "zh"): string {
  const localized = html.replace(/<[a-zA-Z][^<>]*\sdata-(?:alt|aria-label|placeholder|ph|title)-(?:en|zh)="[^<>]*>/gu, (tag) => {
    let out = tag;
    for (const [key, attribute] of LOCALIZED_ATTRIBUTES) {
      const value = new RegExp(`\\sdata-${key}-${language}="([^"]*)"`, "u").exec(tag)?.[1];
      if (value === undefined) continue;
      const current = new RegExp(`(\\s${attribute})="[^"]*"`, "u");
      out = current.test(out)
        ? out.replace(current, (_match, name: string) => `${name}="${value}"`)
        : out.replace(/^<[a-zA-Z][\w:-]*/u, (start) => `${start} ${attribute}="${value}"`);
    }
    return out;
  });
  const named = language === "en" ? localized : localized.replace(/(<[a-z][^<>]*\saria-label=)"([^"]*)"/gu, (tag, before: string, name: string) => {
    const spoken = SPOKEN_ZH.get(name);
    return spoken === undefined ? tag : `${before}"${spoken}"`;
  });
  return named
    // an option holds plain text only, so its two languages are attributes too
    .replace(/(<option\b[^<>]*>)[^<]*(<\/option>)/gu, (option, start: string, end: string) => {
      const text = new RegExp(`\\sdata-text-${language}="([^"]*)"`, "u").exec(start)?.[1];
      return text === undefined ? option : `${start}${text}${end}`;
    })
    .replace(/<(pre|code|kbd|samp)(?=[\s>])(?![^>]*\stranslate=)/gu, '<$1 translate="no"');
}

const JOURNAL_ESSAY = /^(?:zh-cn\/)?blog\/[^/]+\/index\.html$/u;
const FEED_FILE = "blog/feed.xml";
const xml = (value: string): string => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
/** The text of an HTML attribute (already escaped for HTML) as plain text. */
const attributeText = (value: string): string => value
  .replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const metaContent = (head: string, attribute: string, name: string): string | undefined => {
  const value = new RegExp(`<meta ${attribute}="${name}" content="([^"]*)">`, "u").exec(head)?.[1];
  return value === undefined ? undefined : attributeText(value);
};

/**
 * The Journal as an RSS 2.0 feed, one per language, from the essays' own search metadata (title,
 * description, address, publication date). Without a site URL the pages have no absolute address,
 * so there is no feed. Dates are the essays' own: the feed does not change between builds. `bodies` holds
 * the essays themselves by their address, for a reader who reads them where the feed is read.
 */
export function journalFeed(legacyPages: ReadonlyMap<string, string>, zh: boolean, bodies: ReadonlyMap<string, EssayBody> = new Map()): { url: string; title: string; xml: string } | undefined {
  const index = legacyPages.get(`${zh ? ZH_PREFIX : ""}blog/index.html`);
  const home = index === undefined ? undefined : metaContent(index, "property", "og:url");
  if (index === undefined || home === undefined) return undefined;
  const items = [...legacyPages]
    .filter(([key]) => JOURNAL_ESSAY.test(key) && key.startsWith(ZH_PREFIX) === zh)
    .map(([, head]) => ({
      title: (metaContent(head, "property", "og:title") ?? "").replace(/\s+[—|]\s+Teachometry(?:\s+\S+)?$/u, ""),
      description: metaContent(head, "name", "description") ?? "",
      url: metaContent(head, "property", "og:url"),
      published: metaContent(head, "property", "article:published_time"),
    }))
    .filter((item): item is { title: string; description: string; url: string; published: string } =>
      item.url !== undefined && item.published !== undefined && /^\d{4}-\d{2}-\d{2}/u.test(item.published))
    .sort((a, b) => b.published.localeCompare(a.published) || a.url.localeCompare(b.url));
  if (items.length === 0) return undefined;
  const url = `${home}feed.xml`;
  const title = zh ? "Teachometry 札记" : "Teachometry Essays";
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/">',
    "<channel>",
    `<title>${xml(title)}</title>`,
    `<link>${xml(home)}</link>`,
    `<description>${xml(metaContent(index, "name", "description") ?? title)}</description>`,
    `<language>${zh ? "zh-CN" : "en"}</language>`,
    `<atom:link href="${xml(url)}" rel="self" type="application/rss+xml"/>`,
    ...items.map((item) => ({ ...item, body: bodies.get(item.url) })).map((item) => [
      "<item>",
      `<title>${xml(item.title)}</title>`,
      `<link>${xml(item.url)}</link>`,
      `<guid isPermaLink="true">${xml(item.url)}</guid>`,
      `<pubDate>${new Date(`${item.published.slice(0, 10)}T00:00:00Z`).toUTCString()}</pubDate>`,
      `<description>${xml(item.description)}</description>`,
      ...(item.body?.cover === undefined ? [] : [`<media:content url="${escapeAttribute(item.body.cover)}" medium="image"/>`]),
      ...(item.body === undefined ? [] : [`<content:encoded>${cdata(item.body.html)}</content:encoded>`]),
      "</item>",
    ].join("\n")),
    "</channel>",
    "</rss>",
  ];
  return { url, title, xml: `${lines.join("\n")}\n` };
}

/** Tells link previews that the page exists in the other language as well. */
export function withAlternateLocale(head: string): string {
  if (!/<link rel="alternate" hreflang=/u.test(head)) return head;
  return head.replace(/<meta property="og:locale" content="(en_US|zh_CN)">/u, (tag, locale: string) =>
    `${tag}\n<meta property="og:locale:alternate" content="${locale === "en_US" ? "zh_CN" : "en_US"}">`);
}

/**
 * A page whose main text is in the other language (a Chinese case shown on the English site, or the
 * reverse) is shared as what it is: its preview speaks the case's language and shows that language's
 * card. Such a page marks its <main> with data-content-lang.
 */
export function contentLanguage(html: string): "en" | "zh" | undefined {
  const lang = /<main id="main" data-content-lang="([^"]+)"/u.exec(html)?.[1];
  return lang === undefined ? undefined : lang.toLowerCase().startsWith("zh") ? "zh" : "en";
}
export function withContentLocale(head: string, language: "en" | "zh"): string {
  const [own, other] = language === "zh" ? ["zh_CN", "en_US"] : ["en_US", "zh_CN"];
  return head
    .replace(/<meta property="og:locale" content="(en_US|zh_CN)">/u, `<meta property="og:locale" content="${own}">`)
    .replace(/<meta property="og:locale:alternate" content="(en_US|zh_CN)">/u, `<meta property="og:locale:alternate" content="${other}">`);
}

function legacyHead(html: string, key: string): string {
  const start = html.indexOf("<title>");
  const end = html.indexOf('<link rel="icon"');
  if (start < 0 || end < start) throw new Error(`Existing page ${key} has no metadata block.`);
  return html
    .slice(start, end)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line
      .replace(/^<title>([^<]*)<\/title>$/u, (_line, title: string) => `<title>${fitTitleHtml(title)}</title>`)
      .replace(/^(<meta (?:property="og:title"|name="twitter:title") content=")([^"]*)(">)$/u, (_line, before: string, title: string, after: string) => `${before}${fitTitleHtml(title)}${after}`))
    .join("\n");
}

/** About how much of a title a search result shows before it cuts it off. */
export const TITLE_MAX = 65;
const SITE_SUFFIX = /\s+[—·-]\s+Teachometry(?: Archive| Blog| 档案馆| 博客)?$/u;
/**
 * A page title past TITLE_MAX characters drops the site's name after the dash, so the page's own
 * title is read whole ("RESEARCH-005: Reuse Math-Verify before rebuilding a parser"); shorter titles
 * keep it.
 */
export function fitTitle(title: string): string {
  return title.length > TITLE_MAX && SITE_SUFFIX.test(title) ? title.replace(SITE_SUFFIX, "") : title;
}
function fitTitleHtml(escaped: string): string {
  const text = escaped.replace(/&(amp|lt|gt|quot|#39|apos);/gu, (_entity, name: string) => ENTITIES[name] ?? "");
  return fitTitle(text) === text ? escaped : escaped.replace(SITE_SUFFIX, "");
}

const escapeAttribute = (value: string): string => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/** A link preview card (tools/share-cards.json): the routes it covers, longest prefix wins. */
interface ShareCard {
  readonly id: string;
  readonly routes: readonly string[];
  /** the page the card's headline is read from */
  readonly source?: string;
  /** what the card shows; a "plate" is one cover render, such as an essay's, a "postcard" an Archive record's card */
  readonly art?: { readonly kind: string; readonly file?: string };
}

/** A card picture with words in it comes in each language: "{lang}" in its file name stands for en or zh. */
const cardFile = (file: string | undefined, zh: boolean): string | undefined => file?.replaceAll("{lang}", zh ? "zh" : "en");

/** The cover render a card is made from, when it shows a single one (an essay's cover, for example). */
export function shareCardCover(cards: readonly ShareCard[], id: string, zh = false): string | undefined {
  const art = cards.find((card) => card.id === id)?.art;
  return art?.kind === "plate" || art?.kind === "postcard" ? cardFile(art.file, zh) : undefined;
}

/** What a card's picture shows, when its page gives no words for it. */
const CARD_ART: Readonly<Record<string, readonly [string, string]>> = {
  disc: ["a kaleidoscope disc of colored glass", "一面彩色玻璃万花筒圆盘"],
  grid: ["four cover pictures from the essays", "四张札记封面图"],
  contents: ["the table of contents set in type", "排印出来的目录"],
  postcard: ["a postcard printed with a drill core", "一张印着岩芯的明信片"],
  plate: ["the section's cover picture", "这一栏目的封面图"],
};

/**
 * A preview card's text alternative: what the card shows (its headline beside its picture), not the
 * page title again. The headline is read from the card's page in each language, and the picture's
 * words from that page's own image of it when it has one.
 */
export function shareCardAlt(card: ShareCard & { readonly source?: string }, sourceHtml: string | undefined, zh: boolean): string | undefined {
  if (sourceHtml === undefined) return undefined;
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/u.exec(sourceHtml)?.[1];
  if (h1 === undefined) return undefined;
  const own = new RegExp(`<span class="${zh ? "zh" : "en"}"[^>]*>([\\s\\S]*?)</span>(?=\\s*<span class="${zh ? "en" : "zh"}"|\\s*$)`, "u").exec(h1)?.[1];
  const headline = plainText(own ?? h1).replace(/\s+/gu, " ").trim();
  const file = cardFile(card.art?.file, zh);
  const image = file === undefined ? undefined : new RegExp(`<img\\b[^>]*src="[^"]*${file.slice(file.lastIndexOf("/") + 1).replaceAll(".", "\\.")}"[^>]*>`, "u").exec(sourceHtml)?.[0];
  const words = image === undefined ? undefined : (new RegExp(`data-alt-${zh ? "zh" : "en"}="([^"]*)"`, "u").exec(image)?.[1] ?? /\salt="([^"]+)"/u.exec(image)?.[1]);
  const fallback = CARD_ART[card.art?.kind ?? "plate"] ?? CARD_ART.plate;
  const picture = words === undefined || words === "" ? (zh ? fallback?.[1] : fallback?.[0]) ?? "" : plainText(words).replace(/\s+/gu, " ").trim();
  return zh ? `Teachometry 分享卡：“${headline}”，旁边是${picture.replace(/。$/u, "")}。` : `Teachometry card: “${headline}” beside ${picture.charAt(0).toLowerCase()}${picture.slice(1).replace(/\.$/u, "")}.`;
}

/** The page of a teaching situation in English; the Chinese one ends in -zh-CN and shares the same card. */
const CASE_PAGE = /^data\/cases\/((?!.*-zh-CN\/)[^/]+)\/index\.html$/u;
/** What a situation's card shows, from its own page: the student's words as they stand there. */
export function caseCardAlt(casePage: string, zh: boolean): string | undefined {
  const said = /<blockquote class="cf-q\b[^>]*>([\s\S]*?)<\/blockquote>/u.exec(casePage)?.[1];
  if (said === undefined) return undefined;
  const words = plainText(said).replace(/\s+/gu, " ").trim().replace(/^[“"]|[”"]$/gu, "");
  return zh ? `Teachometry 分享卡：窗光里的一张资料卡，上面写着学生的话：“${words}”` : `Teachometry card: a file card in window light with the student’s words on it: “${words}”`;
}

export function shareCardFor(cards: readonly ShareCard[], englishOutput: string): string {
  const route = cleanPage(englishOutput);
  let best: { id: string; length: number } | undefined;
  for (const card of cards) {
    for (const prefix of card.routes) {
      const matches = prefix === "" || prefix.endsWith("/") ? route.startsWith(prefix) : route === prefix;
      if (matches && (best === undefined || prefix.length > best.length)) best = { id: card.id, length: prefix.length };
    }
  }
  if (best === undefined) throw new Error(`No share card covers ${englishOutput}.`);
  return best.id;
}

/**
 * Adds the page's preview card to its sharing metadata: og:image and twitter:image, with a large
 * card instead of the plain summary. An essay's structured data (BlogPosting) shows the same card,
 * then the essay's cover render when there is one, instead of an illustration from the old site.
 * Preview images need an absolute address, so a build without a site URL (no og:url) leaves the
 * metadata as it is.
 */
export function withShareImage(head: string, image: string, basePath: string, cover?: string, alt?: string): string {
  const pageUrl = /<meta property="og:url" content="([^"]+)">/u.exec(head)?.[1];
  if (pageUrl === undefined) return head;
  const origin = new URL(pageUrl).origin;
  const src = `${origin}${basePath}/${image}`;
  const postingImages = cover === undefined ? [src] : [src, `${origin}${basePath}/${cover}`];
  const title = alt === undefined ? /<meta property="og:title" content="([^"]*)">/u.exec(head)?.[1] ?? "Teachometry" : escapeAttribute(alt).replaceAll("<", "&lt;");
  const tags = [
    `<meta property="og:image" content="${escapeAttribute(src)}">`,
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${title}">`,
    `<meta name="twitter:image" content="${escapeAttribute(src)}">`,
    `<meta name="twitter:image:alt" content="${title}">`,
  ].join("\n");
  // the old pages' own image tags (some essays point at an old illustration) give way to the card
  const card = head
    .split("\n")
    .filter((line) => !/^<meta (?:property="og:image|name="twitter:image)/u.test(line))
    .map((line) => withPostingImage(line, postingImages))
    .join("\n")
    .replace('<meta name="twitter:card" content="summary">', '<meta name="twitter:card" content="summary_large_image">');
  const anchor = /<meta name="twitter:description" content="[^"]*">/u.exec(card);
  if (anchor === null) return `${card}\n${tags}`;
  const end = anchor.index + anchor[0].length;
  return `${card.slice(0, end)}\n${tags}${card.slice(end)}`;
}

const JSON_LD_OPEN = '<script type="application/ld+json">';
const JSON_LD_CLOSE = "</script>";

/** A one-line structured-data script for a BlogPosting gets the given images; any other line is kept as it is. */
function withPostingImage(line: string, images: readonly string[]): string {
  if (!line.startsWith(JSON_LD_OPEN) || !line.endsWith(JSON_LD_CLOSE)) return line;
  const data = JSON.parse(line.slice(JSON_LD_OPEN.length, -JSON_LD_CLOSE.length)) as Record<string, unknown>;
  if (data["@type"] !== "BlogPosting" && data["@type"] !== "Article" && data["@type"] !== "CreativeWork") return line;
  const json = JSON.stringify({ ...data, image: images.length === 1 ? images[0] : images }).replaceAll("<", "\\u003c");
  return `${JSON_LD_OPEN}${json}${JSON_LD_CLOSE}`;
}

/**
 * The essays page's list as structured data (a CollectionPage with an ItemList), read from the list the
 * page shows, so the two cannot differ. Only a build that knows the site's address has a canonical link
 * to number the entries under.
 */
export function essayListData(html: string, head: string, zh: boolean): string | undefined {
  const canonical = /<link rel="canonical" href="([^"]+)">/u.exec(head)?.[1];
  if (canonical === undefined) return undefined;
  const entries = [...html.matchAll(/<li class="jx-entry[^>]*>\s*<a href="([^"]+)">([\s\S]*?)<\/li>/gu)].map((entry) => {
    const title = /<span class="jx-title[^"]*"><span class="en">([\s\S]*?)<\/span><span class="zh"[^>]*>([\s\S]*?)<\/span><\/span>/u.exec(entry[2] ?? "")?.[zh ? 2 : 1];
    if (title === undefined) throw new Error(`The essays page lists ${entry[1]} without a title.`);
    return { name: plainText(title), url: new URL((entry[1] ?? "").replace(/index\.html$/u, ""), canonical).href };
  });
  if (entries.length === 0) throw new Error("The essays page lists no essays.");
  const data = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: zh ? "札记" : "Essays",
    url: canonical,
    inLanguage: zh ? "zh-Hans" : "en",
    mainEntity: { "@type": "ItemList", numberOfItems: entries.length, itemListElement: entries.map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })) },
  };
  return `${JSON_LD_OPEN}${JSON.stringify(data).replaceAll("<", "\\u003c")}${JSON_LD_CLOSE}`;
}

/**
 * Pages of this site are got ready while the pointer rests on their link, so a click opens them at once
 * (speculation rules: Chrome, Edge and Safari; other browsers ignore the block). With a mouse the page is
 * opened out of sight, pictures and typefaces included (prerender; spectrum.js marks such a reader with
 * data-hover); on a touch screen, where a link comes into view long before anyone means to press it, only
 * the page itself is fetched ahead, never run. The Observatory's tool page is only fetched: it is an
 * application, not a page to leaf to. Files and the other addresses of a filtered list are left alone. The
 * rules are an inline block, allowed by its hash like the page's scripts (security-policy.ts).
 */
export function prefetchRules(basePath: string | undefined): string {
  const root = `${(basePath ?? "").replace(/\/$/u, "")}/`;
  const pages = [{ href_matches: [root, `${root}*/`] }, { not: { selector_matches: "[rel~=nofollow], [download]" } }];
  const rules = {
    prefetch: [{ where: { and: pages }, eagerness: "moderate" }],
    prerender: [{ where: { and: [...pages, { selector_matches: "html[data-hover] a" }, { not: { href_matches: `${root}*observatory/try/` } }] }, eagerness: "moderate" }],
  };
  return `<script type="speculationrules">${JSON.stringify(rules)}</script>`;
}

/**
 * One page in the site search: its address below the site root, title, section, description,
 * headings and running text. The search (search.js) loads the file of the reader's language the
 * first time it opens, so the pages carry nothing extra; no outside service is involved.
 */
export interface SearchRecord {
  readonly u: string;
  readonly t: string;
  readonly s: string;
  readonly d: string;
  /** Headings: the text, or [text, id] when the heading can be linked to. */
  readonly h: readonly (string | readonly [string, string])[];
  readonly x: string;
  /** How the page opens: its first full sentence of running text (a case opens with the learner's words). */
  readonly o?: string;
  /** The page's own picture, when it has one (an essay's cover), from the site root. */
  readonly i?: string;
  /** What readers call the page in words it does not use itself (SEARCH_ALSO). */
  readonly k?: string;
}
/**
 * Words readers type for a page that the page itself puts differently, in both languages. They only
 * help the site's own search find it; no page shows them.
 */
export const SEARCH_ALSO: Readonly<Record<string, string>> = {
  "blog/": "articles posts blog rss feed subscribe newsletter updates 文章 博客 订阅 更新",
  "blog/stop-answering-me-with-questions/": "socratic method 苏格拉底 启发式 反问",
  "data/": "dataset download license cite citation bibtex 数据集 下载 许可证 引用",
  "data/cases/": "examples samples prompts questions k-12 k12 样例 例子 题目 题库 小学 初中 语文 英语",
  "methodology/": "rubric criteria scoring grading hallucination 评分细则 评价标准 打分 评委 幻觉",
  "leaderboard/": "leaderboard ranking rankings scoreboard scores best ai tutor 排名 排行榜 榜单 得分",
  "models/": "llm ai products 大模型 产品",
  "run/": "install setup quickstart command line cli api python evaluate my own tutor model connect 安装 部署 上手 快速开始 命令行 接口 接入 自己的 模型",
  "docs/": "documentation manual guide license privacy security contributing 手册 指南 许可证 贡献",
  "community/": "volunteer reviewer join human raters inter-rater agreement kappa 志愿者 招募 加入 评审员",
  "work-with-us/": "price pricing quote consulting partnership partner hire contract 价格 报价 收费 定价 商务",
  "contact/": "email support feedback press media 邮箱 邮件 客服 反馈 媒体",
  "about/": "team founder mission who made this 团队 创始人 使命",
  "charter/": "principles mission values constitution governance 章程 原则 使命",
  "archive/": "research papers reports findings 论文 报告 研究成果",
  "observatory/": "dashboard charts visualization visualisation viewer analytics kappa 看板 图表 可视化 仪表盘",
  "micro-review/": "judge grading try it demo quiz 试一试 体验 小测 打分 评委",
  "issues/": "magazine covers back issues 期刊 往期 封面",
};
export const SEARCH_FILE = (language: "en" | "zh"): string => `search-${language}.json`;
/** Running text kept per page: all of it (the longest essay has about 26,000 characters), short of a page gone wrong. */
const SEARCH_TEXT_MAX = 60_000;
const SEARCH_SECTIONS: readonly (readonly [RegExp, string, string])[] = [
  [/^blog\//u, "Essays", "札记"],
  [/^data\/cases\//u, "Cases", "案例"],
  [/^data\/(?:heatmap|trials)\//u, "Results", "结果"],
  [/^data\//u, "Benchmark", "基准"],
  [/^(?:leaderboard|models)\//u, "Results", "结果"],
  [/^methodology\//u, "Methodology", "方法论"],
  [/^archive\//u, "Archive", "档案馆"],
  [/^charter\//u, "Charter", "宪章"],
  [/^(?:run|docs)\//u, "Run & Docs", "运行与文档"],
  [/^micro-review\//u, "Micro-Review", "微评审体验"],
  [/^work-with-us\//u, "Work with us", "合作与服务"],
  [/^(?:about|community|contact)\//u, "About", "关于"],
  [/^issues\//u, "Back issues", "往期"],
];
const BLOCK_TAG = /<\/?(?:p|li|h[1-6]|div|section|article|aside|header|footer|nav|figure|figcaption|blockquote|dt|dd|dl|td|th|tr|table|ol|ul|br|summary|details|main|button|label|form)\b[^>]*>/giu;
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
/** Removes every tag, pass after pass, so that a broken or nested one ("<scr<b>ipt>") leaves no tag behind. */
function stripTags(html: string): string {
  let text = html;
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<[^>]+>/gu, "");
  } while (text !== previous);
  return text;
}
/** Drops elements whose content is not reading text (scripts, styles, drawings, forms), pass after pass. */
function dropNonText(html: string): string {
  let text = html;
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<(script|style|svg|template|noscript|form|button)\b[\s\S]*?<\/\1\s*>/giu, " ");
  } while (text !== previous);
  return text;
}
function plainText(html: string): string {
  return stripTags(html.replace(/<br\s*\/?>/giu, "\uE000").replace(BLOCK_TAG, " "))
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/giu, (entity, name: string) => {
      if (ENTITIES[name] !== undefined) return ENTITIES[name];
      if (name.startsWith("#x") || name.startsWith("#X")) return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
      if (name.startsWith("#")) return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
      return entity;
    })
    .replace(/\s*\uE000\s*/gu, "\uE000")
    .replace(/\s+/gu, " ")
    // a line break inside Chinese text is not a word space; elsewhere it is
    .replace(/(?<=[\p{Script=Han}\u3000-\u303f\uff00-\uffef])\uE000+(?=[\p{Script=Han}\u3000-\u303f\uff00-\uffef])/gu, "")
    .replace(/\uE000+/gu, " ")
    .trim();
}
/** Small lines above and beside the text (section, date, version, figure captions, the share row, a case's list of capabilities) are not its running text. */
const APART = /<(p|figcaption|nav|ul)\b[^>]*\bclass="[^"]*(?:cf-caps|kicker|essay-meta|essay-nav|cf-top|ax-where|ax-dates|ax-kick|ax-cap|dc-status|visually-hidden|sr-only)[^"]*"[^>]*>[\s\S]*?<\/\1>/giu;
/** Two sections every case page repeats word for word: searched, their words would find all of the cases at once. */
const SAME_ON_EVERY_CASE = /<section class="wrap cf-(?:bound|try)"[\s\S]*?<\/section>/gu;
/** The lines a page is built to open with, before its first ordinary paragraph. */
const OPENING_CLASS = /\b(?:essay-dek|ax-finding|ax-stand|ct-ask|ch-first)\b/u;
/** How a page opens: its standfirst, else its first whole-sentence paragraph; undefined for the cover and the docs index. */
function openingOf(main: string, route: string): string | undefined {
  const quote = /<blockquote class="cf-q[^"]*"[^>]*>([\s\S]*?)<\/blockquote>/u.exec(main)?.[1];
  if (quote !== undefined) return plainText(quote);
  if (route === "" || /^docs\//u.test(route)) return undefined;
  const paragraphs = [...main.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/giu)].map((match) => ({ opens: OPENING_CLASS.test(match[1] ?? ""), text: plainText(match[2] ?? "") }));
  // an essay's standfirst is already its summary: it opens with the first paragraph of its text
  const essay = /^blog\/[^/]+\/$/u.test(route);
  const running = ({ opens, text }: { opens: boolean; text: string }): boolean => !opens && /[.!?。！？”]$/u.test(text) && text.length >= (/\p{Script=Han}/u.test(text) ? 24 : 60);
  const text = ((essay ? undefined : paragraphs.find((paragraph) => paragraph.opens)) ?? paragraphs.find(running))?.text;
  if (text === undefined || text.length <= 260) return text;
  const cut = text.slice(0, 260);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("。"), cut.lastIndexOf("？"));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`;
}
/** The search entry for a published page, or undefined for a page search engines are told to skip. */
export function searchRecord(html: string, output: string): SearchRecord | undefined {
  if (/<meta name="robots" content="[^"]*noindex/u.test(html)) return undefined;
  const zh = output.startsWith(ZH_PREFIX);
  const route = cleanPage(zh ? output.slice(ZH_PREFIX.length) : output);
  // a case page is listed in its own language only (the copies under the other language's shell stay out)
  const caseRoute = /^data\/cases\/([^/]+)\/$/u.exec(route);
  if (caseRoute !== null && /-zh-cn$/iu.test(caseRoute[1] ?? "") !== zh) return undefined;
  const section = SEARCH_SECTIONS.find(([pattern]) => pattern.test(route));
  const whole = /<main\b[^>]*>([\s\S]*?)<\/main>/u.exec(html)?.[1] ?? "";
  const main = dropNonText(whole).replace(SAME_ON_EVERY_CASE, " ").replace(APART, " ");
  // a case is also found by the capabilities it tests; they go last, so that no excerpt starts with a list
  const caps = /<ul class="cf-caps"[^>]*>([\s\S]*?)<\/ul>/u.exec(whole)?.[1];
  const capabilities = caps === undefined ? "" : ` ${plainText(caps.replace(/<\/li>/gu, " · </li>")).replace(/λ\d\s*/gu, "").replace(/[\s·]+$/u, "")}`;
  const opening = openingOf(main, route);
  const also = SEARCH_ALSO[route];
  const cover = /^blog\/[^/]+\/$/u.test(route) ? /assets\/journal\/([\w-]+?)(?:-440)?\.webp/u.exec(whole)?.[1] : undefined;
  const title = plainText(/<title>([\s\S]*?)<\/title>/u.exec(html)?.[1] ?? "").replace(/\s+—\s+Teachometry(?: 档案馆| Archive)?$/u, "");
  return {
    u: cleanPage(output),
    t: title,
    s: section === undefined ? "Teachometry" : zh ? section[2] : section[1],
    d: plainText(/<meta name="description" content="([^"]*)"/u.exec(html)?.[1] ?? ""),
    h: [...main.matchAll(/<h([1-3])\b([^>]*)>([\s\S]*?)<\/h\1>/giu)]
      .map((match): string | readonly [string, string] => {
        const text = plainText(match[3] ?? "");
        // a section heading (h2, h3) with an id can be linked to; the page title needs no anchor
        const id = match[1] === "1" ? undefined : /\bid="([^"]+)"/u.exec(match[2] ?? "")?.[1];
        return id === undefined ? text : [text, id];
      })
      .filter((heading) => (typeof heading === "string" ? heading : heading[0]).length > 0)
      .slice(0, 30),
    x: `${plainText(main).slice(0, SEARCH_TEXT_MAX)}${capabilities}`,
    ...(opening === undefined ? {} : { o: opening }),
    ...(cover === undefined ? {} : { i: `assets/journal/${cover}-440.webp` }),
    ...(also === undefined ? {} : { k: also }),
  };
}

function counterpart(output: string): string {
  return output.startsWith(ZH_PREFIX) ? output.slice(ZH_PREFIX.length) : `${ZH_PREFIX}${output}`;
}

function renderPage(html: string, context: PageContext, head: string): string {
  const metadata = /<title>[\s\S]*?<meta name="robots" content="[^"]*">/u;
  if (!metadata.test(html)) throw new Error(`Spectrum page ${context.source} has no title/description/robots block.`);
  // how many folders the English page sits below the site root: the page builds the other
  // language's address from its own URL and this number (see otherLanguagePath in spectrum.js)
  const english = context.zh ? counterpart(context.output) : context.output;
  const depth = cleanPage(english).split("/").filter((segment) => segment.length > 0).length;
  const language = context.zh ? "zh" : "en";
  // The 404 page answers at any address, so it switches language in place (browser language or the
  // reader's saved choice) instead of sending the reader to the other language's 404.
  const root = context.absolute
    ? `<html lang="${context.zh ? "zh-CN" : "en"}" data-lang="${language}" data-display="didone" data-serif="cormorant">`
    : `<html lang="${context.zh ? "zh-CN" : "en"}" data-lang="${language}" data-route-lang="${language}" data-route-depth="${depth}" data-display="didone" data-serif="cormorant">`;
  if (!/<html lang="en" data-lang="en">/u.test(html)) throw new Error(`Spectrum page ${context.source} has an unexpected <html> tag.`);
  // the 404 page answers in either language at one address, so it keeps both
  const body = context.absolute ? html : keepLanguage(html, language, context.source);
  const page = rewriteUrls(
    body
      .replace(/<html lang="en" data-lang="en">/u, root)
      .replace(metadata, () => withAlternateLocale(head))
      // a light magazine: browsers that darken pages on their own leave it as designed
      .replace(/<meta charset="utf-8">(?!\s*<meta name="color-scheme")/u, '<meta charset="utf-8">\n<meta name="color-scheme" content="only light">'),
    context,
  );
  if (context.absolute) return page;
  // scripts build markup from strings: only the page's own markup is touched
  const typeset = !context.zh && !VERBATIM_PAGES.test(context.output);
  return sizesWithWindow(page)
    .split(/(<script\b[^>]*>[\s\S]*?<\/script[^>]*>)/iu)
    .map((part, index) => index % 2 === 1 ? part : keepTogether(typeset ? curlApostrophes(localizeMarkup(part, language)) : context.zh ? breakShortChinese(breakChineseTitles(closeChineseStops(localizeMarkup(part, language)))) : localizeMarkup(part, language)))
    .join("");
}

/** Pages whose text is quoted as written: the Charter (its wording is approved as is) and the cases (dataset text). */
const VERBATIM_PAGES = /^(?:charter|data\/cases)\//u;

/**
 * English text gets the typographer's apostrophe (that’s, TutorBench’s) between two letters. Only
 * text between tags changes: the head, attributes, code, preformatted text and form fields keep
 * what was written.
 */
export function curlApostrophes(html: string): string {
  return html.replace(/(<(head|code|pre|kbd|samp|textarea|style|svg)\b[\s\S]*?<\/\2>)|(<[^>]*>)|([^<]+)/giu, (match, _skip, _tag, _markup, text: string | undefined) =>
    text === undefined ? match : text.replace(/(\p{L})(?:'|&#39;|&#x27;|&apos;)(?=\p{L})/gu, "$1\u2019"));
}

/**
 * Chinese display type breaks between words, not inside them. Browsers break Chinese between any two
 * characters, which is right for running text and wrong for a title: 「能帮／助学生」. A published
 * Chinese page therefore carries a <wbr> at each place a title may break, and the stylesheet
 * (spectrum.css, "titles break between words") keeps everything else in them together.
 */
const ZH_WORDS = new Intl.Segmenter("zh", { granularity: "word" });
/** Words the dictionary splits, or phrases that read as one. */
const ZH_WHOLE = ["开发者", "预览版", "预览", "密钥", "判据", "评分", "观测台", "没问题", "听起来", "微评审", "档案馆", "方法论", "证据链", "评审", "札记", "量规", "可复现", "起草", "第一步", "每一次", "解析器", "成年人", "更高的",
  "评测", "案例集", "所有人", "机器人", "写入", "脚尖", "问责", "纠错", "真值", "构建", "稀缺", "可替代", "可感知", "可检验", "改动", "复用", "协调者", "练习本", "哪一步",
  "校园卡", "非常规", "下一节", "用工", "自主性", "可理解", "哪里去了", "这道题", "同一个", "另一个", "每一座", "一份",
  "理由", "尚无", "答对", "答错", "标准", "权威", "花的是", "怕的是", "缺的是", "每多问", "就烦", "差一两步", "同一句话", "这句话", "但思路", "小于号", "大于号", "除以",
  "调用", "数据集", "案例组", "提供方", "适应能力", "诊断能力", "引导能力", "公分母",
  "语境", "就不做", "就不报", "而不仅", "它是加到", "作用在", "平衡的吗"];
/** One-character words that lean on the word before them, and on the word after them. */
const ZH_LEANS_BACK = /^[的了着过们吗呢吧地得者性化里上下中时后前台馆版页条个次种篇项份位名]$/u;
const ZH_LEANS_ON = /(?:^|[^\p{Script=Han}])[不没未无也都就才还很最更只再把被让给从在向对和与或为是有能会要可一每各这那当却我你他她它需用由以按请先再将正本该第两三四五六七八九十越别太够真去做想猜替]$/u;
const HAN = /\p{Script=Han}/u;
export function chinesePhrases(text: string): string[] {
  const breaks = new Set<number>();
  const words = [...ZH_WORDS.segment(text)];
  for (let i = 1; i < words.length; i += 1) {
    const before = words[i - 1]?.segment ?? "";
    const after = words[i]?.segment ?? "";
    // only between two Chinese characters: punctuation and spaces keep their own rules
    if (!HAN.test(before.at(-1) ?? "") || !HAN.test(after[0] ?? "")) continue;
    if (ZH_LEANS_BACK.test(after) || ZH_LEANS_ON.test(before)) continue;
    breaks.add(words[i]?.index ?? 0);
  }
  for (const whole of ZH_WHOLE) {
    for (let at = text.indexOf(whole); at !== -1; at = text.indexOf(whole, at + 1)) {
      for (let i = at + 1; i < at + whole.length; i += 1) breaks.delete(i);
    }
  }
  const parts: string[] = [];
  let from = 0;
  for (const at of [...breaks].sort((a, b) => a - b)) {
    parts.push(text.slice(from, at));
    from = at;
  }
  parts.push(text.slice(from));
  return parts;
}
/** The same, but the text's last line is more than one short word: what ends it stays with the phrase before. */
function phrasesToTheEnd(text: string): string[] {
  const parts = chinesePhrases(text);
  for (let last = parts.at(-1) ?? ""; parts.length > 1 && last.trim().length < 4; last = parts.at(-1) ?? "") parts.splice(-2, 2, `${parts.at(-2) ?? ""}${last}`);
  return parts;
}
/** The students' lines that home.js draws from specimens.js: each Chinese one brings the phrases it may break between. */
export function specimensWithPhrases(source: string): string {
  const from = source.indexOf("[");
  const to = source.lastIndexOf("]") + 1;
  const specimens = JSON.parse(source.slice(from, to)) as { readonly zh?: { readonly msg: string } }[];
  const told = specimens.map((specimen) => specimen.zh === undefined ? specimen
    : { ...specimen, zh: { ...specimen.zh, phrases: phrasesToTheEnd(specimen.zh.msg) } });
  return `${source.slice(0, from)}${JSON.stringify(told)}${source.slice(to)}`;
}
/** Titles, and the lines set in display type like titles (the same list as in spectrum.css). */
const ZH_DISPLAY = /<(h[1-4]|p|b|blockquote|span|li|dt|strong)\b([^>]*)>/giu;
const ZH_DISPLAY_CLASS = /\sclass="(?:[^"]*\s)?(?:cf-q|cx-msg|ax-finding|jx-say|jx-title|jx-ex|essay-dek|ab-quote|pull|ax-pull|ch-first|pp-line|wk-price|d-turn|m-deck|qd-q|hd-q|ls-name|mr-said|t|zh-keep)(?=[\s"])/u;
/** Where the element that opens just before `from` ends: elements of its own kind inside it are passed over. */
function closeOf(html: string, tag: string, from: number): number {
  const token = new RegExp(`<(/?)${tag}\\b[^>]*>`, "giu");
  token.lastIndex = from;
  let depth = 1;
  for (let match = token.exec(html); match !== null; match = token.exec(html)) {
    depth += match[1] === "/" ? -1 : 1;
    if (depth === 0) return match.index;
  }
  return -1;
}
/** A Chinese full stop already carries its own half blank: the space the sources leave before the next inline piece goes. */
export function closeChineseStops(html: string): string {
  return html.replace(/([。？！](?:<\/(?:span|em|b|strong|i|a)>)+)[ \t]+(?=<(?:span|em|b|strong|i|a)\b)/gu, "$1");
}
/** Where one part of a sentence ends inside a title, and another begins. */
const ZH_PART_END = /(?<=[，；：。？！][”’」』）]?)(?![”’」』），；：。？！\s]|$)/u;
/** The longest part that is held together, in Chinese characters: about a phone's line of title type. */
const ZH_PART = 14;
/** How long a text runs, in Chinese characters: a Latin letter is about half of one. */
const zhLength = (text: string): number => [...text].reduce((sum, character) => sum + (/[\p{Script=Han}，；：。？！、]/u.test(character) ? 1 : 0.55), 0);
/**
 * A title of two or three parts breaks where the parts meet. Browsers even out a title's lines each in their own way, and
 * Safari does it at the cost of the sentence: 「所有／档案，一页看完。」. Each part is therefore marked (<zh-part>), and
 * spectrum.css makes it a box of its own there: it goes to the next line whole, and breaks inside only where it is longer
 * than the line.
 */
export function partsOfTitle(html: string): string {
  if (html.includes("<br") || html.includes("<zh-part>")) return html;
  // the title's own text and the elements directly in it, each whole
  const tokens: { readonly html: string; readonly text: boolean }[] = [];
  for (let at = 0; at < html.length;) {
    const tag = /^<([a-z][a-z0-9-]*)\b[^>]*>/iu.exec(html.slice(at));
    let end: number;
    if (tag === null) {
      const next = html.indexOf("<", at + 1);
      end = next === -1 ? html.length : next;
    } else {
      const open = tag[0], name = tag[1] ?? "";
      const inner = VOID_ELEMENTS.has(name.toLowerCase()) || open.endsWith("/>") ? -1 : closeOf(html, name, at + open.length);
      end = inner === -1 ? at + open.length : html.indexOf(">", inner) + 1;
    }
    tokens.push({ html: html.slice(at, end), text: tag === null });
    at = end;
  }
  const parts: string[] = [""];
  for (const token of tokens) {
    // what follows a part's end in the next piece starts a part of its own
    if (/[，；：。？！][”’」』）]?$/u.test(plain(parts.at(-1) ?? "")) && plain(token.html).trim() !== "") parts.push("");
    const [first = "", ...more] = token.text ? token.html.split(ZH_PART_END) : [token.html];
    parts[parts.length - 1] += first;
    parts.push(...more);
  }
  if (parts.length === 1) {
    // a title in an element of its own, alone or after its number
    if (tokens.some((token) => token.text && token.html.trim() !== "")) return html;
    return tokens.map((token) => token.html.replace(/^(<(?:span|em|a|strong)\b[^>]*>)([\s\S]*)(<\/[a-z]+>)$/iu, (_all, open: string, inner: string, close: string) => `${open}${partsOfTitle(inner)}${close}`)).join("");
  }
  const long = parts.map((part) => zhLength(plain(part).trim()));
  if (parts.length > 3 || long.some((length) => length < 4)) return html;
  // of three parts only the short ones are held: a long one in the middle fills the lines on both sides of it
  const most = parts.length === 2 ? ZH_PART : ZH_PART - 4;
  return parts.map((part, at) => (long[at] ?? 0) > most ? part : `<zh-part>${part.replace(/^(?:<wbr>)+|(?:<wbr>)+$/gu, "")}</zh-part>`).join("");
}
/** The words of a piece of markup. */
function plain(html: string): string {
  return html.split(/<[^>]*>/u).join("");
}
export function breakChineseTitles(html: string): string {
  let out = "";
  let kept = 0;
  for (const match of html.matchAll(ZH_DISPLAY)) {
    const [open, tag = "", attributes = ""] = match;
    const start = match.index + open.length;
    if (match.index < kept) continue;
    if (!/^h[1-4]$/iu.test(tag) && !ZH_DISPLAY_CLASS.test(attributes)) continue;
    const end = closeOf(html, tag, start);
    // a title whose breaks were marked by hand keeps them
    if (end === -1 || html.slice(start, end).includes("<wbr>")) continue;
    out += html.slice(kept, start);
    const phrased = html.slice(start, end).replace(/(<(?:svg|code|script)\b[\s\S]*?<\/(?:svg|code|script)>)|(<[^>]*>)|([^<]+)/giu, (piece, _skip, _tag, text: string | undefined) =>
      text === undefined ? piece : phrasesToTheEnd(text).join("<wbr>"));
    out += /^h[1-4]$/iu.test(tag) || /[\s"](?:t|jx-title|essay-title)[\s"]/u.test(attributes) ? partsOfTitle(phrased) : phrased;
    kept = end;
  }
  return out + html.slice(kept);
}

/** Text that is kept as written: never broken by hand, never held together. */
const AS_WRITTEN = "script|style|pre|code|kbd|samp|svg|math|head|title|textarea|select|template|noscript";
const PIECE = new RegExp(`<!--[\\s\\S]*?-->|<![^>]*>|<(${AS_WRITTEN})\\b[\\s\\S]*?</\\1\\s*>|<(/?)([a-z][a-z0-9]*)\\b([^>]*)>|[^<]+|<`, "giu");
const INLINE_TAGS: ReadonlySet<string> = new Set(["a", "abbr", "b", "button", "cite", "del", "em", "i", "mark", "no-break", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u"]);
/**
 * Labels laid out as a row of boxes: a link or a button with its icon, a card's tab. A mark set directly inside one would
 * be a box of its own there, with the row's gap around it, so their own text carries none.
 */
const ROW_OF_BOXES = /(?:^|\s)(?:cta|text-link|bx-t|tag)(?:\s|$)/u;
/** The most Chinese characters a text may have to be set by phrases: a caption, a label, a card's two or three lines. */
const SHORT_CHINESE = 130;
/**
 * Short Chinese texts (captions, labels, a card's lines, a table's cells) break between phrases too: over two or three
 * lines a word cut in half stands out as much as it does in a title. Longer paragraphs keep Chinese book setting, which
 * breaks anywhere, and so do the justified columns (.prose), where a line left short would be pulled apart.
 */
export function breakShortChinese(html: string): string {
  interface Unit { readonly pieces: number[]; readonly justified: boolean; readonly cell: boolean; han: number; marked: boolean }
  interface Open { readonly tag: string; readonly unit: Unit; readonly justified: boolean; readonly cell: boolean; readonly row: boolean }
  const pieces: string[] = [];
  const units: Unit[] = [];
  const unit = (justified: boolean, cell: boolean): Unit => {
    const made: Unit = { pieces: [], justified, cell, han: 0, marked: false };
    units.push(made);
    return made;
  };
  const stack: Open[] = [{ tag: "", unit: unit(false, false), justified: false, cell: false, row: false }];
  for (const match of html.matchAll(PIECE)) {
    const [piece, whole, closing, name, attributes = ""] = match;
    pieces.push(piece);
    const top = stack.at(-1) as Open;
    if (whole !== undefined || piece.startsWith("<!") || piece === "<") continue;
    if (name === undefined) {
      if (!top.row) top.unit.pieces.push(pieces.length - 1);
      top.unit.han += (piece.match(/\p{Script=Han}/gu) ?? []).length;
      continue;
    }
    const tag = name.toLowerCase();
    if (tag === "wbr") top.unit.marked = true;
    if (VOID_ELEMENTS.has(tag) || attributes.endsWith("/")) continue;
    if (closing === "/") {
      const at = stack.map((open) => open.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    const classes = /\sclass="([^"]*)"/u.exec(attributes)?.[1]?.split(/\s+/u) ?? [];
    const own = !INLINE_TAGS.has(tag) || classes.includes("zh");
    const justified = top.justified || classes.includes("prose") || classes.includes("abs-text");
    const cell = top.cell || tag === "td" || tag === "th";
    const link = tag === "a" || tag === "button";
    const row = ROW_OF_BOXES.test(classes.join(" ")) || (link && html.slice(match.index, html.indexOf(`</${tag}`, match.index)).includes("<svg"));
    stack.push({ tag, unit: own ? unit(justified, cell) : top.unit, justified, cell, row });
  }
  for (const { pieces: own, han, marked, justified, cell } of units) {
    const last = own.filter((index) => /\S/u.test(pieces[index] ?? "")).at(-1);
    if (marked || han < 4 || last === undefined) continue;
    if (!justified && han <= SHORT_CHINESE) {
      for (const index of own) {
        const phrases = (index === last ? phrasesToTheEnd : chinesePhrases)(pieces[index] ?? "");
        // the stylesheet holds together what stands beside a mark: a text that is one phrase gets its mark at the end,
        // but not in a table, where a held head would push the other columns together
        const one = !cell && phrases.length === 1 && index === last && (phrases[0]?.match(/\p{Script=Han}/gu) ?? []).length > 2;
        pieces[index] = `${phrases.join("<wbr>")}${one ? "<wbr>" : ""}`;
      }
      continue;
    }
    // a long text breaks where it likes, and still does not end on a word alone
    const parts = phrasesToTheEnd(pieces[last] ?? "");
    const end = parts.at(-1) ?? "";
    if (parts.length > 1 && end.trimEnd().length < 7) pieces[last] = `${parts.slice(0, -1).join("")}<no-break>${end}</no-break>`;
  }
  return pieces.join("");
}

/** A sum, an identity with a number at its end (SHA-256, RESEARCH-001, GPT-6.3), the last part of a case's name. */
const TERM = String.raw`(?:\d+(?:[./]\d+)?|\(?[−-]?\d+\)?|\d*[a-z])`;
const ONE_PIECE = new RegExp(String.raw`(?<![\w/.-])${TERM}(?: ?(?:[+×÷=−≠≥≤]|&[lg]t;) ?${TERM})+(?![\w/])|\b(?:SHA-256|[A-Z]{1,8}-[A-Z]?\d{1,3}(?:\.\d+)?|[a-z]+-\d{3}(?:-zh-CN)?|tutor-eval-v[\da-z]+(?:\.[\da-z]+)*(?:@[\da-z]+(?:\.[\da-z]+)*)?)\b`, "gu");
/** Two words joined by a hyphen: in large type one never ends a line on its hyphen ("Seventy-|eight replies"). */
const COMPOUND = /(?<![\p{L}\d-])\p{L}{2,12}-\p{L}{2,12}(?![\p{L}\d-])/gu;
/** Keeps on one line what is read in one breath: a sum, a record's number, a note's mark with the word it hangs on. A dot between two items stays at the end of the first: a line never starts with it.
 * A Chinese number stays with what it counts, and a date with itself: 48 个案例, 2026 年 12 月 7 日. */
export function keepTogether(html: string): string {
  return html
    .replace(PIECE, (piece, whole: string | undefined, _closing, name: string | undefined) =>
      whole !== undefined || name !== undefined || piece.startsWith("<") ? piece : piece.replace(ONE_PIECE, (found) => (/[ -]/u.test(found) ? `<no-break>${found}</no-break>` : found)).replace(/(?<=\S) · /gu, "\u00a0· ").replace(/(?<=\d) (?=\p{Script=Han})|(?<=\d[ \u00a0]?[年月]|[约第共]) (?=\d)/gu, "\u00a0"))
    .replace(/<(h[1-4])\b[^>]*>[\s\S]*?<\/\1>|<p class="en ch-first">[\s\S]*?<\/p>/gu, (title) => title.replace(PIECE, (piece, whole: string | undefined, _closing, name: string | undefined) =>
      whole !== undefined || name !== undefined || piece.startsWith("<") ? piece : piece.replace(COMPOUND, "<no-break>$&</no-break>")))
    .replace(/<code( translate="no")?>(tutor-eval-v[^<\s]{1,16})<\/code>/gu, '<code class="nw"$1>$2</code>')
    .replace(/([^\s<>;])(<a class="fn"[^>]*>[^<]*<\/a>)/gu, '<no-break>$1$2</no-break>');
}

function redirectPage(target: string, output: string, zh: boolean, canonical?: string): string {
  const relative = posix.relative(posix.dirname(output), cleanPage(target));
  const href = relative === "" ? "./" : target.endsWith("index.html") ? `${relative}/` : relative;
  return `<!doctype html>
<html lang="${zh ? "zh-CN" : "en"}">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,follow">${canonical === undefined ? "" : `\n<link rel="canonical" href="${escapeAttribute(canonical)}">`}
<meta http-equiv="refresh" content="0; url=${escapeAttribute(href)}">
<title>Teachometry</title>
</head>
<body>
<p><a href="${escapeAttribute(href)}">${zh ? "前往 Teachometry" : "Continue to Teachometry"}</a></p>
</body>
</html>
`;
}

export async function installSpectrumSite(options: SpectrumSiteOptions): Promise<number> {
  const { prototypeRoot, outputDirectory, basePath, legacyPages } = options;
  const files = await shippedFiles(prototypeRoot);
  const pages = new Set(files.filter((file) => file.endsWith(".html")));
  const { cards } = JSON.parse(await readFile(join(prototypeRoot, "tools/share-cards.json"), "utf8")) as { cards: ShareCard[] };
  for (const card of cards) {
    for (const language of ["en", "zh"]) {
      const image = `assets/share/${card.id}-${language}.jpg`;
      if (!files.includes(image)) throw new Error(`Share card ${image} is missing: run tools/build-share-cards.mjs.`);
    }
  }
  const placeholders = JSON.parse(await readFile(join(prototypeRoot, "tools/placeholders.json"), "utf8")) as Record<string, string>;
  const written = new Set<string>();
  const write = async (output: string, content: string): Promise<void> => {
    if (written.has(output)) throw new Error(`Spectrum site writes ${output} twice.`);
    written.add(output);
    const destination = join(outputDirectory, output);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, output.endsWith(".html") ? withSecurityPolicy(content, output) : content, "utf8");
  };

  const sheets = new Map<string, string>();
  for (const file of files) {
    if (pages.has(file)) continue;
    const destination = join(outputDirectory, file);
    if (await exists(destination)) throw new Error(`Spectrum asset ${file} would replace an existing site file.`);
    await mkdir(dirname(destination), { recursive: true });
    if (file.endsWith(".css")) {
      const css = minifyCss(await readFile(join(prototypeRoot, file), "utf8"));
      const published = file === FONT_SHEET ? css : withPageFamilies(withOlderWindowHeight(scaleWithWindow(css)));
      if (file !== FONT_SHEET) sheets.set(file, published);
      await writeFile(destination, published, "utf8");
    }
    else if (file.endsWith(".js") && !file.includes("/")) {
      const script = await readFile(join(prototypeRoot, file), "utf8");
      await writeFile(destination, minifyJs(file === "specimens.js" ? specimensWithPhrases(script) : script, file), "utf8");
    }
    else await copyFile(join(prototypeRoot, file), destination);
  }

  const fonts = new PageFonts(
    minifyCss(await readFile(join(prototypeRoot, FONT_SHEET), "utf8")),
    JSON.parse(await readFile(join(prototypeRoot, "tools/font-pages.json"), "utf8")) as PageFontPlan,
  );

  // the Journal's feed, announced in the head of every page in its language (the footer links it too),
  // so a feed reader pointed at any page finds it
  const feeds = new Map<boolean, string>();
  for (const zh of [false, true]) {
    const feed = journalFeed(legacyPages, zh);
    if (feed === undefined) continue;
    feeds.set(zh, `<link rel="alternate" type="application/rss+xml" title="${escapeAttribute(feed.title)}" href="${escapeAttribute(feed.url)}">`);
  }

  // each teaching situation has a card of its own: the student's words on a library card
  const caseCards: ShareCard[] = [];
  const cardAlts = new Map<string, string>();
  for (const page of pages) {
    const id = CASE_PAGE.exec(page)?.[1];
    if (id === undefined) continue;
    for (const language of ["en", "zh"] as const) {
      const image = `assets/share/case-${id}-${language}.jpg`;
      if (!files.includes(image)) throw new Error(`Share card ${image} is missing: run tools/build-share-cards.mjs 'case-*'.`);
      const alt = caseCardAlt(await readFile(join(prototypeRoot, `data/cases/${id}${language === "zh" ? "-zh-CN" : ""}/index.html`), "utf8"), language === "zh");
      if (alt === undefined) throw new Error(`The case ${id} has no student's words for its share card.`);
      cardAlts.set(`case-${id}-${language}`, alt);
    }
    caseCards.push({ id: `case-${id}`, routes: [`data/cases/${id}/`, `data/cases/${id}-zh-CN/`] });
  }
  const allCards = [...cards, ...caseCards];
  for (const card of cards) {
    const sourceHtml = card.source === undefined ? undefined : await readFile(join(prototypeRoot, card.source), "utf8").catch(() => undefined);
    for (const language of ["en", "zh"] as const) {
      const alt = shareCardAlt(card, sourceHtml, language === "zh");
      if (alt !== undefined) cardAlts.set(`${card.id}-${language}`, alt);
    }
  }

  const bodies = new Map<string, EssayBody>();
  const search: Record<"en" | "zh", SearchRecord[]> = { en: [], zh: [] };
  for (const source of pages) {
    const html = withPlaceholders(await readFile(join(prototypeRoot, source), "utf8"), source, placeholders);
    for (const target of PAGE_ALIASES[source] ?? [source]) {
      for (const zh of [false, true]) {
        const output = zh ? `${ZH_PREFIX}${target}` : target;
        const legacy = legacyPages.get(output);
        if (legacy === undefined) throw new Error(`Spectrum page ${output} has no existing page to take metadata from.`);
        const context: PageContext = { source, output, zh, absolute: source === NOT_FOUND, pages, basePath };
        const card = shareCardFor(allCards, zh ? counterpart(output) : output);
        const content = contentLanguage(html);
        const own = legacyHead(legacy, output);
        const cardLanguage = content ?? (zh ? "zh" : "en");
        const shared = withShareImage(content === undefined ? own : withContentLocale(own, content), `assets/share/${card}-${cardLanguage}.jpg`, basePath, shareCardCover(cards, card, cardLanguage === "zh"), cardAlts.get(`${card}-${cardLanguage}`));
        const feed = feeds.get(zh);
        const essays = source === "blog/index.html" ? essayListData(html, shared, zh) : undefined;
        const head = [shared, feed, essays, source === NOT_FOUND ? undefined : prefetchRules(basePath)].filter((part) => part !== undefined).join("\n");
        const whole = renderPage(html, context, head);
        const rendered = withScriptsAhead(withOwnStyles(context.absolute ? whole : fonts.apply(whole, output), context, sheets));
        await write(output, rendered);
        const address = JOURNAL_ESSAY.test(output) ? metaContent(shared, "property", "og:url") : undefined;
        const body = address === undefined ? undefined : essayBody(rendered, address, zh);
        if (address !== undefined && body !== undefined) bodies.set(address, body);
        const record = context.absolute || target !== source ? undefined : searchRecord(rendered, output);
        if (record !== undefined) search[zh ? "zh" : "en"].push(record);
      }
    }
  }
  for (const [sheet, css] of fonts.sheets) await write(sheet, css);
  if (fonts.stale.length > 0) console.log(`${fonts.stale.length} pages load the whole Chinese faces: their text is newer than tools/font-pages.json (tools/build-fonts.py --pages).`);
  for (const zh of feeds.keys()) {
    const feed = journalFeed(legacyPages, zh, bodies);
    if (feed !== undefined) await write(`${zh ? ZH_PREFIX : ""}${FEED_FILE}`, feed.xml);
  }
  for (const language of ["en", "zh"] as const) {
    const records = search[language].sort((a, b) => a.u.localeCompare(b.u, "en"));
    await write(SEARCH_FILE(language), `${JSON.stringify({ language, pages: records })}\n`);
  }

  // an old address names the page it now stands for, as the old essay addresses do (only when the
  // build knows the site's address)
  const home = /<meta property="og:url" content="([^"]+)">/u.exec(legacyPages.get("index.html") ?? "")?.[1];
  const canonicalOf = (target: string): string | undefined => (home === undefined ? undefined : `${home.replace(/\/$/u, "")}/${cleanPage(target)}`.replace(/\/index\.html$|\/$/u, "/"));
  for (const [route, target] of Object.entries(REDIRECTS)) {
    for (const zh of [false, true]) {
      const output = zh ? `${ZH_PREFIX}${route}` : route;
      const to = zh ? `${ZH_PREFIX}${target}` : target;
      await write(output, redirectPage(to, output, zh, canonicalOf(to)));
    }
  }
  // the review preview moved to the root
  await write("spectrum/index.html", redirectPage("index.html", "spectrum/index.html", false, home));

  const missing = [...legacyPages.keys()].filter((key) => !written.has(key) && !isPlaceholderRoute(key));
  if (missing.length > 0) throw new Error(`Spectrum site drops existing routes: ${missing.join(", ")}`);
  return written.size;
}
