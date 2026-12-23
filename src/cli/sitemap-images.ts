import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The picture a page opens with: the one image it asks the browser to fetch first. */
const COVER = /<img\b[^>]*\bfetchpriority="high"[^>]*>/iu;

const escapeXml = (value: string): string => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * The sitemap with each page's cover picture listed under its address (Google's image extension), so
 * image search finds the covers and knows which page they belong to. A page without a cover, or an
 * address the build wrote no page for, is left as it is.
 */
export async function withSitemapImages(sitemap: string, siteUrl: string, outputDirectory: string): Promise<string> {
  const site = siteUrl.replace(/\/$/u, "");
  const base = `${site}/`;
  const parts = sitemap.split(/(<url>[\s\S]*?<\/url>)/u);
  let listed = 0;
  const written = await Promise.all(parts.map(async (part) => {
    const loc = /<loc>([^<]+)<\/loc>/u.exec(part)?.[1]?.replaceAll("&amp;", "&");
    if (!part.startsWith("<url>") || loc === undefined || !loc.startsWith(base)) return part;
    const file = join(outputDirectory, decodeURIComponent(loc.slice(base.length)), "index.html");
    const html = await readFile(file, "utf8").catch(() => undefined);
    const cover = html === undefined ? undefined : COVER.exec(html)?.[0];
    const source = cover === undefined ? undefined : /\bsrc="([^"]+)"/iu.exec(cover)?.[1];
    if (source === undefined || source.startsWith("data:")) return part;
    listed += 1;
    const image = new URL(source.replaceAll("&amp;", "&"), loc).href;
    return part.replace("</url>", `  <image:image><image:loc>${escapeXml(image)}</image:loc></image:image>\n  </url>`);
  }));
  if (listed === 0) return sitemap;
  return written.join("").replace(/<urlset\b(?![^>]*xmlns:image)/u, '<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
}
