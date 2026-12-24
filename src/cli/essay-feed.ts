/**
 * An essay as a feed reader shows it: its published page's own article, reduced to the elements every
 * reader knows (paragraphs, headings, lists, quotations, links, tables, pictures with their captions).
 * What only the page can do is left out: controls, drawings and the site's own marks. A figure that is
 * drawn in type on the page becomes its caption with a link to the figure.
 */
const KEPT = new Set(["p", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "a", "em", "strong", "sub", "sup", "br", "table", "thead", "tbody", "tr", "th", "td", "figure", "figcaption", "img", "code"]);
const VOID = new Set(["br", "img", "input", "wbr", "hr", "source"]);
const DROPPED = new Set(["svg", "script", "style", "button", "input", "noscript", "canvas", "template"]);
const DROPPED_CLASS = /\sclass="(?:[^"]*\s)?(?:no|essay-share|essay-end-share|essay-cite|share-list|share-field)(?=[\s"])/u;
const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|[^>"])*)>|[^<]+/gu;

const attribute = (attributes: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(attributes)?.[1];
const unescape = (value: string): string => value.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const escape = (value: string): string => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const absolute = (value: string, page: string): string => escape(new URL(unescape(value), page).href);

/** The end (exclusive) of the element whose opening tag ends at `from`. */
function elementEnd(html: string, tag: string, from: number): number {
  let depth = 1;
  for (const match of html.slice(from).matchAll(new RegExp(`<(/?)${tag}\\b[^>]*>`, "giu"))) {
    depth += match[1] === "/" ? -1 : 1;
    if (depth === 0) return from + match.index + match[0].length;
  }
  throw new Error(`Essay feed: <${tag}> is not closed.`);
}

function reduce(html: string, page: string, zh: boolean): string {
  let out = "";
  const open: { tag: string; close: string }[] = [];
  let skipTo = 0;
  for (const match of html.matchAll(TOKEN)) {
    if (match.index < skipTo) continue;
    const [token, slash, name, attributes = ""] = match;
    if (name === undefined) {
      if (!token.startsWith("<!--")) out += token.replace(/\s+/gu, " ");
      continue;
    }
    const tag = name.toLowerCase();
    if (slash === "/") {
      const last = open.pop();
      if (last?.tag !== tag) throw new Error(`Essay feed: </${tag}> closes <${last?.tag ?? "nothing"}> on ${page}.`);
      out += last.close;
      continue;
    }
    const after = match.index + token.length;
    if (DROPPED.has(tag) || DROPPED_CLASS.test(attributes) || /\shidden(?=[\s=]|$)/u.test(attributes)) {
      skipTo = VOID.has(tag) ? after : elementEnd(html, tag, after);
      continue;
    }
    if (tag === "figure") {
      const end = elementEnd(html, tag, after);
      const inner = html.slice(after, end - "</figure>".length);
      if (!/<(?:img|table)\b/u.test(inner)) {
        const caption = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/u.exec(inner)?.[1];
        const id = attribute(attributes, "id");
        const link = `<a href="${absolute(id === undefined ? "" : `#${id}`, page)}">${zh ? "在网页上看这张图" : "See the figure on the page"}</a>`;
        out += `<p>${caption === undefined ? "" : `${reduce(caption, page, zh).trim()} `}${link}</p>`;
        skipTo = end;
        continue;
      }
    }
    // a boxed remark is a quotation to a feed reader; everything else unknown only gives up its tags
    const as = tag === "aside" ? "blockquote" : KEPT.has(tag) ? tag : undefined;
    let start = "";
    if (as === "img") {
      const src = attribute(attributes, "src");
      const [alt, width, height] = ["alt", "width", "height"].map((key) => attribute(attributes, key));
      start = src === undefined ? "" : `<img src="${absolute(src, page)}" alt="${alt ?? ""}"${width === undefined || height === undefined ? "" : ` width="${width}" height="${height}"`}>`;
    } else if (as === "a") {
      const href = attribute(attributes, "href");
      start = href === undefined ? "<a>" : `<a href="${absolute(href, page)}">`;
    } else if (as !== undefined) {
      start = `<${as}>`;
    }
    // what stands on its own line or in its own corner on the page (a figure's number, the second name in a
    // table cell) would run into its neighbour here: a space keeps them apart
    const inCell = open.some((element) => element.tag === "th" || element.tag === "td");
    if (as === undefined && inCell && attributes.includes("class=") && !/\sclass="(?:en|zh|nw)"/u.test(attributes) && /[^\s>]$/u.test(out)) out += " ";
    out += start;
    if (!VOID.has(tag)) open.push({ tag, close: as === undefined ? (tag === "b" ? " " : "") : `</${as}>` });
  }
  return out;
}

export interface EssayBody {
  readonly html: string;
  /** the essay's cover, with an absolute address */
  readonly cover?: string;
}

/** The feed's version of a published essay page, or undefined for a page that is not an essay. */
export function essayBody(page: string, address: string, zh: boolean): EssayBody | undefined {
  const article = /<article class="essay-text">/u.exec(page);
  if (article === null) return undefined;
  const start = article.index + article[0].length;
  const text = reduce(page.slice(start, elementEnd(page, "article", start) - "</article>".length), address, zh);
  const plate = /<figure class="cover-plate"[^>]*>([\s\S]*?)<\/figure>/u.exec(page)?.[1];
  const picture = plate === undefined ? "" : reduce(/<img\b[^>]*>/u.exec(plate)?.[0] ?? "", address, zh);
  const cover = attribute(picture, "src");
  const html = `${picture === "" ? "" : `<p>${picture}</p>`}${text}`
    .replace(/<(p|li|blockquote|figcaption)>\s*<\/\1>/gu, "")
    .replace(/\s*(<\/?(?:p|h2|h3|h4|ul|ol|li|blockquote|figure|figcaption|table|thead|tbody|tr|th|td)>)\s*/gu, "$1")
    .trim();
  return cover === undefined ? { html } : { html, cover: unescape(cover) };
}

/** Text in a CDATA section, which may not contain its own end mark. */
export const cdata = (value: string): string => `<![CDATA[${value.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
