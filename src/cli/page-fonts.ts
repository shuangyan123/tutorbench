import { posix } from "node:path";

// Each published page asks for exactly the Chinese characters it shows. tools/build-fonts.py cuts the Chinese faces twice:
// into shards that hold every character of the site (fonts.css), and into the pages' own files (tools/font-pages.json,
// measured in a browser by tools/measure-fonts.mjs). A page's sheet lists its own files as "<family> Page", and every
// stylesheet names that family in front of the whole one, so a character the page's files lack still comes from the shards.

export interface PageFontPlan {
  /** file name (assets/fonts/pages/<name>.woff2) -> the face, the weight and the characters in it */
  readonly files: Readonly<Record<string, { readonly family: string; readonly weight: number; readonly text: string }>>;
  /** published page -> its files */
  readonly pages: Readonly<Record<string, readonly string[]>>;
  /** published page -> the Chinese characters it shows in the reader's own font only */
  readonly system: Readonly<Record<string, string>>;
}

export const FONT_SHEET = "fonts.css";
/** The shards of the whole Chinese faces, apart: spectrum.js adds them once a page has loaded. */
export const SHARD_SHEET = "fonts-more.css";
const FONT_FACE = /@font-face\s*\{[^}]*\}/gu;
const SHARD_FILE = /\/(?:noto-(?:serif|sans)-sc|zhuque-fangsong)(?:-\d\d)?\.woff2/u;
/** The element every page's head carries (index.html): the site's fonts, switched on after the first paint. */
const FONT_LINK = /<link rel="stylesheet" href="([^"]*)" media="print" data-fonts>/u;
const pageFamily = (family: string): string => `${family} Page`;

/** A stylesheet whose font stacks ask a page's own files before the whole Chinese faces. */
export function withPageFamilies(css: string): string {
  return css.replace(/"(Noto Serif SC|Noto Sans SC|Zhuque Fangsong)"/gu, (name, family: string) => `"${pageFamily(family)}", ${name}`);
}

function unicodeRange(text: string): string {
  const codes = [...new Set([...text].map((char) => char.codePointAt(0) ?? 0))].sort((a, b) => a - b);
  const hex = (code: number): string => code.toString(16).toUpperCase();
  const runs: [number, number][] = [];
  for (const code of codes) {
    const last = runs.at(-1);
    if (last !== undefined && last[1] === code - 1) last[1] = code;
    else runs.push([code, code]);
  }
  return runs.map(([from, to]) => (from === to ? `U+${hex(from)}` : `U+${hex(from)}-${hex(to)}`)).join(",");
}

const fontRules = (css: string): string[] => css.match(FONT_FACE) ?? [];
/** The rules as a sheet in the fonts/ folder, one level below the files' own. */
const inFolder = (rules: readonly string[]): string => `${rules.join("\n").replaceAll("url(assets/", "url(../assets/")}\n`;

export const shardSheet = (css: string): string => `${fontRules(css).filter((rule) => SHARD_FILE.test(rule)).join("\n")}\n`;

/** What a page shows in Chinese characters: its text without tags, scripts and styles. */
function chineseIn(html: string): Set<string> {
  const text = html.replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/giu, " ").replace(/<[^>]*>/gu, " ");
  return new Set(text.match(/\p{Script=Han}/gu) ?? []);
}

export class PageFonts {
  /** the published sheets by path */
  readonly sheets = new Map<string, string>();
  readonly #shared: readonly string[];
  readonly #everywhere: ReadonlySet<string>;
  readonly #weights = new Map<string, Set<number>>();

  constructor(css: string, private readonly plan: PageFontPlan) {
    this.#shared = fontRules(css).filter((rule) => !SHARD_FILE.test(rule));
    // the small files every page's sheet lists: the language switch, the cover's two lines, the case library's cards
    this.#everywhere = new Set(this.#shared.flatMap((rule) =>
      (/unicode-range:([^;}]+)/u.exec(rule)?.[1] ?? "").split(",").flatMap((range) => {
        const [from = 0, to = from] = range.trim().slice(2).split("-").map((code) => Number.parseInt(code, 16));
        return Array.from({ length: to - from + 1 }, (_, index) => String.fromCodePoint(from + index));
      })));
    for (const { family, weight } of Object.values(plan.files)) this.#weights.set(family, (this.#weights.get(family) ?? new Set()).add(weight));
    this.sheets.set(SHARD_SHEET, shardSheet(css));
  }

  /**
   * The page with a sheet of its own in place of the whole site's. A page whose text has changed since its files were
   * measured keeps the whole sheet, so that no character arrives late; the build says which (stale).
   */
  readonly stale: string[] = [];
  apply(html: string, output: string): string {
    const link = FONT_LINK.exec(html);
    if (link === null) return html;
    const files = this.plan.pages[output] ?? [];
    const held = new Set([...files.flatMap((file) => [...(this.plan.files[file]?.text ?? "")]), ...(this.plan.system[output] ?? "")]);
    const lacking = [...chineseIn(html)].filter((char) => !held.has(char) && !this.#everywhere.has(char));
    if (lacking.length > 0) {
      this.stale.push(output);
      return html;
    }
    const sheet = files.length === 0 ? "fonts/latin.css" : `fonts/${posix.dirname(output) === "." ? "index" : posix.dirname(output).replaceAll("/", ".")}.css`;
    if (!this.sheets.has(sheet)) this.sheets.set(sheet, inFolder([...this.#shared, ...this.#pageRules(files)]));
    const from = (target: string): string => posix.relative(posix.dirname(output), target);
    const more = files.length === 0 ? "" : " data-more";
    return html.replace(FONT_LINK, `<link rel="stylesheet" href="${from(sheet)}" media="print" data-fonts${more}>`);
  }

  #pageRules(files: readonly string[]): string[] {
    const own = files.map((file) => {
      const entry = this.plan.files[file];
      if (entry === undefined) throw new Error(`tools/font-pages.json names ${file} without its characters.`);
      return { file, ...entry };
    });
    const rule = (family: string, weight: number, file: string, range: string): string =>
      `@font-face{font-family:"${pageFamily(family)}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${file}) format("woff2");unicode-range:${range}}`;
    return [...new Set(own.map(({ family }) => family))].flatMap((family) => {
      const mine = own.filter((entry) => entry.family === family);
      const base = this.#shared.map((shared) => /url\((assets\/fonts\/[a-z-]+-base\.woff2)\)/u.exec(shared.includes(`"${family}"`) ? shared : "")?.[1]).find((file) => file !== undefined);
      if (base === undefined) throw new Error(`fonts.css has no base file for ${family}.`);
      // Every weight of the family also lists the shared file with the digits, for a character no page shows. Safari takes
      // a stack's measures (the "0" that ch counts in) from the first family, whether or not that has the digits. And a
      // weight the page has not shown sends the browser on to the whole face, not to the nearest weight of the page's files.
      const weights = [...(this.#weights.get(family) ?? [])].sort((a, b) => a - b);
      return [...mine.map((entry) => rule(family, entry.weight, `assets/fonts/pages/${entry.file}.woff2`, unicodeRange(entry.text))), ...weights.map((weight) => rule(family, weight, base, "U+0"))];
    });
  }
}
