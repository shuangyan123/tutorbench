import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { articleHeadingId } from "../site/pages/blog.js";
import { ARROGANCE_ESSAY } from "./arrogance-essay.js";
import { ASKING_BACK_ESSAY } from "./asking-back-essay.js";
import { BEYOND_WINNING_ESSAY } from "./beyond-winning-essay.js";
import { COGNITIVE_LIMITS_ESSAY } from "./cognitive-limits-essay.js";
import { DIRECT_KNOWLEDGE_ESSAY } from "./direct-knowledge-essay.js";
import { LEARNING_ACCESS_ESSAY } from "./learning-access-essay.js";
import { MINIMAL_STEPS_ESSAY } from "./minimal-steps-essay.js";
import { SEEKING_TRUTH_ESSAY } from "./seeking-truth-essay.js";
import { TECH_FEAR_ESSAY } from "./tech-fear-essay.js";
import { TELL_ME_THE_ANSWER_ESSAY } from "./tell-me-the-answer-essay.js";
import { WHY_LEARN_ESSAY } from "./why-learn-essay.js";
import { withSecurityPolicy } from "./security-policy.js";

/**
 * The Journal essays written after the generated site's four: the two of 2026-12-25 for issue 2 ("“Just Tell Me
 * the Answer”", "Stop Answering Me with Questions"), the three of 2026-11-30 ("Minimal Cognitive
 * Steps", "Can We Measure the Limits of Human Cognition?", "What If Knowledge Could Be Written Directly into
 * the Brain?"), the three of 2026-11-28 ("Why Learn When AI Is
 * Smarter Than Us?", "Why Does Technological Progress Make Us Fear the Future?", "Are We Seeking Truth, or
 * Trying to Prove Ourselves Right?"), "After You’ve Beaten Everyone, Then What?", "Arrogance Is Not What You
 * Need" and "Why Good Learning Resources Fail to Reach the People Who Need Them".
 *
 * Their pages are built like every other essay, by the Spectrum Journal generator
 * (website/prototypes/spectrum/tools/build-journal.mjs, from TELL_ME_THE_ANSWER_ESSAY,
 * ASKING_BACK_ESSAY, MINIMAL_STEPS_ESSAY, COGNITIVE_LIMITS_ESSAY,
 * DIRECT_KNOWLEDGE_ESSAY, WHY_LEARN_ESSAY, TECH_FEAR_ESSAY, SEEKING_TRUTH_ESSAY, BEYOND_WINNING_ESSAY,
 * ARROGANCE_ESSAY and LEARNING_ACCESS_ESSAY).
 * The generated site has no page for them, so this module supplies the search and sharing metadata the
 * Spectrum install takes from that site for each route, and after the install writes their sitemap
 * entries and the redirects from the five short essays the learning-access essay replaced.
 */
export interface LearningAccessOptions {
  outputDirectory: string;
  siteUrl?: string;
}

export const LEARNING_ACCESS_SLUG = LEARNING_ACCESS_ESSAY.slug;
export const ARROGANCE_SLUG = ARROGANCE_ESSAY.slug;
export const BEYOND_WINNING_SLUG = BEYOND_WINNING_ESSAY.slug;
export const WHY_LEARN_SLUG = WHY_LEARN_ESSAY.slug;
export const TECH_FEAR_SLUG = TECH_FEAR_ESSAY.slug;
export const SEEKING_TRUTH_SLUG = SEEKING_TRUTH_ESSAY.slug;
export const MINIMAL_STEPS_SLUG = MINIMAL_STEPS_ESSAY.slug;
export const COGNITIVE_LIMITS_SLUG = COGNITIVE_LIMITS_ESSAY.slug;
export const DIRECT_KNOWLEDGE_SLUG = DIRECT_KNOWLEDGE_ESSAY.slug;
export const TELL_ME_THE_ANSWER_SLUG = TELL_ME_THE_ANSWER_ESSAY.slug;
export const ASKING_BACK_SLUG = ASKING_BACK_ESSAY.slug;

interface JournalEssay {
  slug: string;
  published: string;
  /** the cover, which is also the structured-data image */
  image: string;
  en: { title: string; description: string; dek?: string };
  zh: { title: string; description: string; dek?: string };
  /** a search summary of its own, where neither the description nor the dek fits */
  searchEn?: string;
  searchZh?: string;
}

/** Search results show about 160 characters: past that, the essay's dek (its one-line question) stands in. */
export const SEARCH_SUMMARY_MAX = 160;
function searchSummary(copy: { description: string; dek?: string }, own?: string): string {
  if (own !== undefined) return own;
  if (copy.description.length <= SEARCH_SUMMARY_MAX) return copy.description;
  if (copy.dek !== undefined && copy.dek.length <= SEARCH_SUMMARY_MAX) return copy.dek;
  return copy.description;
}

/** Newest first. */
const ESSAYS: readonly JournalEssay[] = [
  { slug: TELL_ME_THE_ANSWER_SLUG, published: TELL_ME_THE_ANSWER_ESSAY.published, image: "assets/journal/pool.webp", en: TELL_ME_THE_ANSWER_ESSAY.en, zh: TELL_ME_THE_ANSWER_ESSAY.zh },
  { slug: ASKING_BACK_SLUG, published: ASKING_BACK_ESSAY.published, image: "assets/journal/doorbells.webp", en: ASKING_BACK_ESSAY.en, zh: ASKING_BACK_ESSAY.zh },
  { slug: MINIMAL_STEPS_SLUG, published: MINIMAL_STEPS_ESSAY.published, image: "assets/journal/stones.webp", en: MINIMAL_STEPS_ESSAY.en, zh: MINIMAL_STEPS_ESSAY.zh,
    searchZh: "如果能找到一个人理解知识的起点，再一步步向上搭建，原本学不会的知识能否变得可以理解？本文讨论“最小认知阶梯”，并以最困难的学习者检验教学的可达性。" },
  { slug: COGNITIVE_LIMITS_SLUG, published: COGNITIVE_LIMITS_ESSAY.published, image: "assets/journal/vine.webp", en: COGNITIVE_LIMITS_ESSAY.en, zh: COGNITIVE_LIMITS_ESSAY.zh },
  { slug: DIRECT_KNOWLEDGE_SLUG, published: DIRECT_KNOWLEDGE_ESSAY.published, image: "assets/journal/musicbox.webp", en: DIRECT_KNOWLEDGE_ESSAY.en, zh: DIRECT_KNOWLEDGE_ESSAY.zh },
  { slug: WHY_LEARN_SLUG, published: WHY_LEARN_ESSAY.published, image: "assets/journal/lens.webp", en: WHY_LEARN_ESSAY.en, zh: WHY_LEARN_ESSAY.zh },
  { slug: TECH_FEAR_SLUG, published: TECH_FEAR_ESSAY.published, image: "assets/journal/timeclock.webp", en: TECH_FEAR_ESSAY.en, zh: TECH_FEAR_ESSAY.zh },
  { slug: SEEKING_TRUTH_SLUG, published: SEEKING_TRUTH_ESSAY.published, image: "assets/journal/compass.webp", en: SEEKING_TRUTH_ESSAY.en, zh: SEEKING_TRUTH_ESSAY.zh },
  { slug: BEYOND_WINNING_SLUG, published: BEYOND_WINNING_ESSAY.published, image: "assets/journal/podium.webp", en: BEYOND_WINNING_ESSAY.en, zh: BEYOND_WINNING_ESSAY.zh,
    searchEn: "What extra tutoring really buys, which mazes AI can carry you through, and what education could create besides deciding who wins." },
  { slug: ARROGANCE_SLUG, published: ARROGANCE_ESSAY.published, image: "assets/journal/piano.webp", en: ARROGANCE_ESSAY.en, zh: ARROGANCE_ESSAY.zh,
    searchEn: "From a teacher’s blind spot to exam selection and AI tutors: why struggling with one subject should never become a verdict on a person." },
  { slug: LEARNING_ACCESS_SLUG, published: "2026-11-03", image: "assets/journal/ladder.webp", en: LEARNING_ACCESS_ESSAY.en, zh: LEARNING_ACCESS_ESSAY.zh,
    searchEn: "Free courses, paywalls, exam archives and AI tutoring are not separate questions. They are breaks in the path from knowledge to independent learning." },
];

/** The short essays first published on 2026-11-03, each now a section of the full essay (by its heading). */
const LEGACY_ARTICLE_SECTIONS = [
  { slug: "who-owns-the-past-exam-paper", section: 3 },
  { slug: "libraries-should-buy-access-not-databases", section: 5 },
  { slug: "a-university-id-is-not-a-research-ability", section: 4 },
  { slug: "you-cannot-search-for-a-course-you-dont-know-exists", section: 2 },
  { slug: "best-courses-plus-personalized-ai-help", section: 7 },
] as const;

/** The anchor of section `n` (1-based) of the essay: the same id the Journal generator gives its heading. */
export function learningAccessSectionId(n: number): string {
  const heading = LEARNING_ACCESS_ESSAY.en.sections[n - 1]?.heading;
  if (heading === undefined) throw new Error(`The essay has no section ${n}`);
  return articleHeadingId(heading);
}

/** The anchor of section `n` (1-based) of "Arrogance Is Not What You Need". */
export function arroganceSectionId(n: number): string {
  const heading = ARROGANCE_ESSAY.en.sections[n - 1]?.heading;
  if (heading === undefined) throw new Error(`The essay has no section ${n}`);
  return articleHeadingId(heading);
}

/** The anchor of section `n` (1-based) of "After You’ve Beaten Everyone, Then What?". */
export function beyondWinningSectionId(n: number): string {
  const heading = BEYOND_WINNING_ESSAY.en.sections[n - 1]?.heading;
  if (heading === undefined) throw new Error(`The essay has no section ${n}`);
  return articleHeadingId(heading);
}

const SECTIONED: ReadonlyMap<string, { en: { sections: readonly { heading: string }[] } }> = new Map([
  [TELL_ME_THE_ANSWER_SLUG, TELL_ME_THE_ANSWER_ESSAY], [ASKING_BACK_SLUG, ASKING_BACK_ESSAY],
  [MINIMAL_STEPS_SLUG, MINIMAL_STEPS_ESSAY], [COGNITIVE_LIMITS_SLUG, COGNITIVE_LIMITS_ESSAY], [DIRECT_KNOWLEDGE_SLUG, DIRECT_KNOWLEDGE_ESSAY],
  [WHY_LEARN_SLUG, WHY_LEARN_ESSAY], [TECH_FEAR_SLUG, TECH_FEAR_ESSAY], [SEEKING_TRUTH_SLUG, SEEKING_TRUTH_ESSAY],
]);

/** The anchor of section `n` (1-based) of one of the essays since 2026-11-28, by its slug. */
export function journalEssaySectionId(slug: string, n: number): string {
  const heading = SECTIONED.get(slug)?.en.sections[n - 1]?.heading;
  if (heading === undefined) throw new Error(`The essay ${slug} has no section ${n}`);
  return articleHeadingId(heading);
}

function esc(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const page = (zh: boolean, slug: string = LEARNING_ACCESS_SLUG): string => `${zh ? "zh-cn/" : ""}blog/${slug}/`;

/**
 * Each essay's metadata block for the Spectrum install, keyed like the generated site's pages
 * ("blog/<slug>/index.html" and its zh-cn twin). Each value runs from <title> to the icon link,
 * the shape the install reads; the preview image is added there from tools/share-cards.json.
 */
export function journalEssayMetadataPages(siteUrl: string | undefined): Map<string, string> {
  const site = siteUrl?.replace(/\/$/u, "");
  const absolute = (path: string): string => (site === undefined ? `/${path}` : `${site}/${path}`);
  const pages = new Map<string, string>();
  for (const essay of ESSAYS) for (const zh of [false, true]) {
    const copy = { ...(zh ? essay.zh : essay.en) };
    copy.description = searchSummary(copy, zh ? essay.searchZh : essay.searchEn);
    // the site name alone keeps every essay title near 60 characters, where search results cut them
    const title = `${copy.title} — Teachometry`;
    const url = absolute(page(zh, essay.slug));
    const english = absolute(page(false, essay.slug));
    const chinese = absolute(page(true, essay.slug));
    const posting = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: copy.title,
      description: copy.description,
      url,
      mainEntityOfPage: url,
      datePublished: essay.published,
      inLanguage: zh ? "zh-CN" : "en",
      image: absolute(essay.image),
      author: { "@type": "Organization", name: "Teachometry", url: absolute("") },
      publisher: { "@type": "Organization", name: "Teachometry", url: absolute("") },
    };
    const breadcrumb = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: zh ? "札记" : "Essays", item: absolute(zh ? "zh-cn/blog/" : "blog/") },
        { "@type": "ListItem", position: 2, name: copy.title, item: url },
      ],
    };
    const json = (value: unknown): string => JSON.stringify(value).replaceAll("<", "\\u003c");
    const lines = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(copy.description)}">`,
      '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">',
      '<meta property="og:type" content="article">',
      '<meta property="og:site_name" content="Teachometry">',
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(copy.description)}">`,
      `<meta property="og:locale" content="${zh ? "zh_CN" : "en_US"}">`,
      ...(site === undefined ? [] : [`<meta property="og:url" content="${esc(url)}">`]),
      `<link rel="canonical" href="${esc(url)}">`,
      `<link rel="alternate" hreflang="en" href="${esc(english)}">`,
      `<link rel="alternate" hreflang="zh-Hans" href="${esc(chinese)}">`,
      `<link rel="alternate" hreflang="x-default" href="${esc(english)}">`,
      `<meta property="article:published_time" content="${essay.published}">`,
      '<meta name="twitter:card" content="summary">',
      `<meta name="twitter:title" content="${esc(title)}">`,
      `<meta name="twitter:description" content="${esc(copy.description)}">`,
      `<script type="application/ld+json">${json(posting)}</script>`,
      `<script type="application/ld+json">${json(breadcrumb)}</script>`,
      '<link rel="icon" href="/favicon.svg">',
    ];
    pages.set(`${page(zh, essay.slug)}index.html`, lines.join("\n"));
  }
  return pages;
}

function legacyRedirect(section: number, zh: boolean, canonical: string): string {
  const target = `../${LEARNING_ACCESS_SLUG}/#${learningAccessSectionId(section)}`;
  const title = zh ? "本文已整合进新的完整文章" : "This essay has been incorporated into a fuller argument";
  return `<!doctype html>
<html lang="${zh ? "zh-CN" : "en"}">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${esc(canonical)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<title>${esc(title)} · Teachometry</title>
</head>
<body>
<p><a href="${esc(target)}">${zh ? "前往新版文章" : "Read the revised essay"}</a></p>
</body>
</html>
`;
}

/**
 * The essay's two pages in the sitemap, each with its publication date as lastmod (the date its text
 * last changed; a search engine trusts lastmod only while it matches the page, so pages without such
 * a date carry none).
 */
function withSitemapEntries(sitemap: string, siteUrl: string, slug: string, published: string): string {
  const base = siteUrl.replace(/\/$/u, "");
  const en = `${base}/${page(false, slug)}`;
  const zh = `${base}/${page(true, slug)}`;
  let xml = sitemap;
  for (const loc of [en, zh]) {
    const tag = `<loc>${esc(loc)}</loc>`;
    if (xml.includes(`${tag}\n    <lastmod>`) || xml.includes(`${tag}<lastmod>`)) continue;
    if (xml.includes(tag)) xml = xml.replace(tag, `${tag}<lastmod>${published}</lastmod>`);
    else xml = xml.replace("</urlset>", `<url>${tag}<lastmod>${published}</lastmod><xhtml:link rel="alternate" hreflang="en" href="${esc(en)}"/><xhtml:link rel="alternate" hreflang="zh-Hans" href="${esc(zh)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(en)}"/></url>\n</urlset>`);
  }
  return xml;
}

/** After the Spectrum install: the old short essays' URLs point at their sections, and the sitemap lists the essays. */
export async function publishJournalEssayRoutes(options: LearningAccessOptions): Promise<void> {
  const site = options.siteUrl?.replace(/\/$/u, "");
  for (const zh of [false, true]) {
    const canonical = site === undefined ? `/${page(zh)}` : `${site}/${page(zh)}`;
    for (const legacy of LEGACY_ARTICLE_SECTIONS) {
      const directory = join(options.outputDirectory, zh ? "zh-cn" : "", "blog", legacy.slug);
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "index.html"), withSecurityPolicy(legacyRedirect(legacy.section, zh, canonical), legacy.slug), "utf8");
    }
  }
  if (site !== undefined) {
    const sitemap = join(options.outputDirectory, "sitemap.xml");
    let xml = await readFile(sitemap, "utf8");
    for (const essay of ESSAYS) xml = withSitemapEntries(xml, site, essay.slug, essay.published);
    // the essay list changes when an essay is published
    const newest = ESSAYS.map((essay) => essay.published).sort().at(-1);
    for (const index of [`${site}/blog/`, `${site}/zh-cn/blog/`]) xml = xml.replace(`<loc>${esc(index)}</loc>`, `<loc>${esc(index)}</loc>\n    <lastmod>${newest}</lastmod>`);
    await writeFile(sitemap, xml, "utf8");
  }
}
