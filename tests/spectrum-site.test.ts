import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { runInNewContext } from "node:vm";
import { join, posix } from "node:path";
import { buildWebsite } from "../src/cli/website-build.js";
import { breakShortChinese, journalFeed, keepLanguage, keepTogether, localizeMarkup, minifyCss, partsOfTitle, prefetchRules, scaleWithWindow, SEARCH_ALSO, searchRecord, shareCardCover, shareCardFor, sizesWithWindow, withAlternateLocale, withOlderWindowHeight, withPlaceholders, withShareImage } from "../src/cli/spectrum-site.js";
import { arroganceSectionId, beyondWinningSectionId, journalEssaySectionId, learningAccessSectionId } from "../src/cli/blog-series.js";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "../src/cli/indexnow.js";
import { siteFaq } from "../src/site/faq.js";
import { escapeHtml } from "../src/site/html.js";
import { CLOSED_PAGES, contentSecurityPolicy, withSecurityPolicy } from "../src/cli/security-policy.js";
import { PageFonts, SHARD_SHEET, withPageFamilies } from "../src/cli/page-fonts.js";
import { withoutDelivery } from "../src/cli/site-cache.js";

// The public site is the Spectrum redesign (website/prototypes/spectrum). It must keep every URL the
// generated site had, in English and under /zh-cn/, keep the search metadata of each route, and every
// link and asset must resolve inside the published folder.

const SITE_URL = "https://example.org/tb";
const BASE = "/tb";
let root = "";
let spectrum = "";
let legacy = "";

async function htmlFiles(directory: string, prefix = ""): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await htmlFiles(directory, relative)));
    else if (entry.name.endsWith(".html")) files.push(relative);
  }
  return files;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** A published file exactly as it is served. */
const served = (path: string): Promise<string> => readFile(join(spectrum, path), "utf8");
/** A published file without the versions of the files it names and the stylesheets written into it, which have tests of their own (from "a page carries its own stylesheets" on). */
const page = async (path: string): Promise<string> => withoutDelivery(await served(path));

test.before(async () => {
  root = await mkdtemp(join(tmpdir(), "tutorbench-spectrum-site-"));
  spectrum = join(root, "spectrum");
  legacy = join(root, "legacy");
  await buildWebsite({ outputDirectory: spectrum, siteUrl: SITE_URL, basePath: BASE, site: "spectrum" });
  await buildWebsite({ outputDirectory: legacy, siteUrl: SITE_URL, basePath: BASE });
});

test.after(async () => {
  await rm(root, { recursive: true, force: true });
});

test("every existing page URL is still published, in English and Chinese", async () => {
  const published = new Set(await htmlFiles(spectrum));
  const existing = (await htmlFiles(legacy)).filter((file) => !file.startsWith("spectrum/"));
  assert.ok(existing.length > 120);
  // the old site's template routes (/models/[modelId]/, /data/trials/[trialId]/) are not pages: they are not published
  for (const file of existing.filter((path) => !path.includes("["))) assert.ok(published.has(file), `missing ${file}`);
  assert.deepEqual([...published].filter((file) => file.includes("[")), []);
  assert.ok(published.has("zh-cn/models/profile/index.html"));
  assert.ok(!published.has("journal-sample.html"));
  assert.deepEqual((await htmlFiles(spectrum)).filter((file) => file.startsWith("spectrum/")), ["spectrum/index.html"]);
});

test("public data and discovery files are unchanged by the redesign", async () => {
  for (const file of ["benchmark.json", "cases.json", "models.json", "trials.json"]) {
    assert.equal(
      await readFile(join(spectrum, "public-data", file), "utf8"),
      await readFile(join(legacy, "public-data", file), "utf8"),
    );
  }
  assert.equal(
    await readFile(join(spectrum, "robots.txt"), "utf8"),
    await readFile(join(legacy, "robots.txt"), "utf8"),
  );
  const spectrumSitemap = await readFile(join(spectrum, "sitemap.xml"), "utf8");
  const legacySitemap = await readFile(join(legacy, "sitemap.xml"), "utf8");
  for (const loc of [...legacySitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1])) {
    assert.ok(spectrumSitemap.includes(`<loc>${loc}</loc>`), `existing sitemap entry lost: ${loc}`);
  }
  const slug = "why-learning-resources-fail-to-reach-learners";
  const old = [
    ["who-owns-the-past-exam-paper", 3],
    ["libraries-should-buy-access-not-databases", 5],
    ["a-university-id-is-not-a-research-ability", 4],
    ["you-cannot-search-for-a-course-you-dont-know-exists", 2],
    ["best-courses-plus-personalized-ai-help", 7],
  ] as const;
  for (const locale of ["", "zh-cn/"]) {
    const route = `${locale}blog/${slug}/`;
    assert.ok(await isFile(join(spectrum, route, "index.html")), route);
    assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
    const article = await page(route + "index.html");
    assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
    assert.match(article, /class="essay-text"/u);
    assert.ok(article.includes(`id="${learningAccessSectionId(9)}"`), "essay has all nine sections");
    assert.doesNotMatch(article, /\*\*/u, "markdown emphasis left in the text");
    assert.match(article, /<meta property="article:published_time" content="2026-11-03">/u);
    assert.ok(article.includes("Why Good Learning Resources Fail to Reach the People Who Need Them"));
    assert.ok(article.includes("为什么优质教育资源没有抵达需要它的人？"));
    const english = `${SITE_URL}/blog/${slug}/`;
    const chinese = `${SITE_URL}/zh-cn/blog/${slug}/`;
    assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
    assert.ok(article.includes(`<link rel="alternate" hreflang="en" href="${english}">`), route);
    assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${chinese}">`), route);
    const head = article.slice(0, article.indexOf("</head>"));
    assert.ok(head.includes(`assets/share/essay-access-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
    assert.match(head, /<meta name="twitter:card" content="summary_large_image">/u);
    assert.ok(!head.includes("why-teaching-does-not-scale"), `inherited prior essay metadata: ${route}`);
    assert.match(article, /<h2 id="sources"[ >]/u);
    assert.match(article, /<a class="fn" href="#source-6"/u);
    assert.match(article, /https:\/\/doi\.org\/10\.1073\/pnas\.2422633122/u);

    const index = await page(`${locale}blog/index.html`);
    assert.ok(index.includes(`href="${slug}/"`), "new essay not linked on Journal index");
    assert.ok(/(?:Every essay|全部)<\/span><small>15<\/small>/u.test(index), "index count was not updated");

    for (const [oldSlug, section] of old) {
      const oldRoute = `${locale}blog/${oldSlug}/`;
      assert.ok(await isFile(join(spectrum, oldRoute, "index.html")), oldRoute);
      const redirect = await page(oldRoute + "index.html");
      assert.match(redirect, /<meta name="robots" content="noindex,follow">/u);
      assert.ok(redirect.includes(`../${slug}/#${learningAccessSectionId(section)}`), oldRoute);
      assert.ok(redirect.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), oldRoute);
      assert.ok(!spectrumSitemap.includes(`<loc>${SITE_URL}/${oldRoute}</loc>`), "old short essay should not remain indexed");
    }
  }

  // "Arrogance Is Not What You Need": its own route, metadata, share card, sources, and place on the index and home page
  const arrogance = "arrogance-is-not-what-you-need";
  for (const locale of ["", "zh-cn/"]) {
    const route = `${locale}blog/${arrogance}/`;
    assert.ok(await isFile(join(spectrum, route, "index.html")), route);
    assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
    const article = await page(route + "index.html");
    assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
    assert.ok(article.includes(`id="${arroganceSectionId(8)}"`), "essay has all eight sections");
    assert.doesNotMatch(article, /\*\*/u, "markdown emphasis left in the text");
    assert.doesNotMatch(article, />&gt; /u, "quote marker left in the text");
    assert.match(article, /<meta property="article:published_time" content="2026-11-06">/u);
    assert.ok(article.includes("Arrogance Is Not What You Need"));
    assert.ok(article.includes("傲慢是你所不需要的"));
    assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
    assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE_URL}/zh-cn/blog/${arrogance}/">`), route);
    const head = article.slice(0, article.indexOf("</head>"));
    assert.ok(head.includes(`assets/share/essay-arrogance-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
    assert.ok(!head.includes(slug), `inherited prior essay metadata: ${route}`);
    assert.match(article, /<a class="fn" href="#source-5"/u);
    for (const doi of ["10.3102/00028312040004905", "10.1016/j.lmot.2024.102015", "10.1177/01461672231225364", "10.1073/pnas.2422633122"]) {
      assert.ok(article.includes(`https://doi.org/${doi}`), `source link ${doi}`);
    }
    assert.ok(article.includes("assets/journal/piano.webp"), "cover plate");
    const index = await page(`${locale}blog/index.html`);
    assert.ok(index.indexOf(`href="${arrogance}/"`) >= 0 && index.indexOf(`href="${arrogance}/"`) < index.indexOf(`href="${slug}/"`), "essays are listed newest first");
  }

  // "After You’ve Beaten Everyone, Then What?"
  const winning = "after-you-have-beaten-everyone";
  for (const locale of ["", "zh-cn/"]) {
    const route = `${locale}blog/${winning}/`;
    assert.ok(await isFile(join(spectrum, route, "index.html")), route);
    assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
    const article = await page(route + "index.html");
    assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
    assert.ok(article.includes(`id="${beyondWinningSectionId(7)}"`), "essay has all seven sections");
    assert.doesNotMatch(article, /\*\*/u, "markdown emphasis left in the text");
    assert.doesNotMatch(article, /〔资料/u, "citation marker left in the text");
    assert.match(article, /<meta property="article:published_time" content="2026-11-11">/u);
    assert.ok(article.includes("After You’ve Beaten Everyone, Then What?"));
    assert.ok(article.includes("当你赢过所有人之后呢？"));
    assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
    assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE_URL}/zh-cn/blog/${winning}/">`), route);
    const head = article.slice(0, article.indexOf("</head>"));
    assert.ok(head.includes(`assets/share/essay-winning-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
    assert.ok(!head.includes(arrogance), `inherited prior essay metadata: ${route}`);
    assert.match(article, /<a class="fn" href="#source-10"/u);
    for (const doi of ["10.1596/1813-9450-11125", "10.1038/nsmb.2119", "10.1111/bjet.13544"]) {
      assert.ok(article.includes(`https://doi.org/${doi}`), `source link ${doi}`);
    }
    assert.ok(article.includes("assets/journal/podium.webp"), "cover plate");
    assert.ok(asRead(article).includes(locale ? "札记，第 9 篇，共 15 篇" : "Essays, 9 of 15"), "essay number");
    const index = await page(`${locale}blog/index.html`);
    assert.ok(index.indexOf(`href="${winning}/"`) >= 0 && index.indexOf(`href="${winning}/"`) < index.indexOf(`href="${arrogance}/"`), "essays are listed newest first");
  }

  // the three essays of 28 November 2026: routes, metadata, sources, covers, links between them, and their place first
  const learn = "why-learn-when-ai-is-smarter";
  const progress = "why-technological-progress-makes-us-fear";
  const truth = "seeking-truth-or-proving-ourselves-right";
  const trio = [
    { slug: learn, card: "essay-learn", cover: "lens", n: 6, sections: 5, sources: 3, title: "Why Learn When AI Is Smarter Than Us?", zh: "当 AI 比人类更聪明，学习还有什么意义？",
      dois: ["10.1037/0003-066X.55.1.68", "10.1207/s15326985ep4102_4"], links: [`../${progress}/`] },
    { slug: progress, card: "essay-progress", cover: "timeclock", n: 7, sections: 6, sources: 5, title: "Why Does Technological Progress Make Us Fear the Future?", zh: "为什么技术越进步，人们反而越害怕未来？",
      dois: ["10.1257/jep.33.2.3"], links: [] },
    { slug: truth, card: "essay-truth", cover: "compass", n: 8, sections: 6, sources: 7, title: "Are We Seeking Truth, or Trying to Prove Ourselves Right?", zh: "我们是在追求真理，还是在证明自己正确？",
      dois: ["10.1037/0033-2909.108.3.480", "10.1017/S0140525X10000968"], links: [`../${progress}/#${journalEssaySectionId(progress, 4)}`, `../${learn}/`, `../${progress}/`] },
  ];
  for (const locale of ["", "zh-cn/"]) {
    const index = await page(`${locale}blog/index.html`);
    for (const essay of trio) {
      const route = `${locale}blog/${essay.slug}/`;
      assert.ok(await isFile(join(spectrum, route, "index.html")), route);
      assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
      const article = await page(route + "index.html");
      assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
      assert.match(article, /<meta property="article:published_time" content="2026-11-28">/u);
      assert.ok(article.includes(locale ? essay.zh : essay.title), `${route}: title`);
      assert.ok(article.includes(`id="${journalEssaySectionId(essay.slug, essay.sections)}"`), `${route}: all ${essay.sections} sections`);
      assert.throws(() => journalEssaySectionId(essay.slug, essay.sections + 1));
      for (const leftover of [/\*\*/u, /〔资料/u, /\]\(/u, /^- /mu]) assert.doesNotMatch(article, leftover, `${route}: markup left in the text`);
      assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
      assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE_URL}/zh-cn/blog/${essay.slug}/">`), route);
      const head = article.slice(0, article.indexOf("</head>"));
      assert.ok(head.includes(`assets/share/${essay.card}-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
      assert.ok(!head.includes(winning), `inherited prior essay metadata: ${route}`);
      assert.ok(article.includes(`<a class="fn" href="#source-${essay.sources}"`), `${route}: every source is cited`);
      assert.ok(!article.includes(`id="source-${essay.sources + 1}"`), `${route}: no uncited source`);
      for (const doi of essay.dois) assert.ok(article.includes(`https://doi.org/${doi}`), `${route}: source link ${doi}`);
      for (const link of essay.links) assert.ok(article.includes(`<a class="xref" href="${link}"`), `${route}: link ${link}`);
      assert.ok(article.includes(`assets/journal/${essay.cover}.webp`), "cover plate");
      assert.ok(asRead(article).includes(locale ? `札记，第 ${essay.n} 篇，共 15 篇` : `Essays, ${essay.n} of 15`), "essay number");
    }
    const order = [learn, progress, truth, winning];
    const at = (html: string, needle: (slug: string) => string) => order.map((slug) => html.indexOf(needle(slug)));
    for (const [where, positions] of [["Journal index", at(index, (slug) => `href="${slug}/"`)]] as const) {
      assert.ok(positions.every((position) => position >= 0), `${where}: an essay is missing`);
      assert.deepEqual(positions, [...positions].sort((a, b) => a - b), `${where}: the new essays lead, in order`);
    }
  }

  // the three essays of 30 November 2026: the same checks, their figures, and their place before the trio of 28 November
  const steps = "minimal-cognitive-steps";
  const limits = "measuring-cognitive-limits";
  const writing = "direct-knowledge-acquisition";
  const trio30 = [
    { slug: steps, card: "essay-steps", cover: "stones", n: 3, sections: 5, sources: 7, title: "Where Did the Last Student Go?", zh: "最后一名哪里去了？",
      dois: ["10.1016/j.tics.2004.05.002", "10.1080/00461526809528968", "10.1007/s10648-019-09465-5", "10.2307/j.ctvjf9vz4.11"], links: [`../${arrogance}/#${arroganceSectionId(3)}`, `../${learn}/#${journalEssaySectionId(learn, 5)}`], figures: ["descent", "reframe", "budget"] },
    { slug: limits, card: "essay-limits", cover: "vine", n: 4, sections: 6, sources: 7, title: "Can We Measure the Limits of Human Cognition?", zh: "人类的认知极限能否被测量？",
      dois: ["10.1073/pnas.1222154110", "10.1038/ncomms9453", "10.1523/JNEUROSCI.1750-23.2024"], links: [`../${steps}/`], figures: ["instruments", "quad"] },
    { slug: writing, card: "essay-writing", cover: "musicbox", n: 5, sections: 7, sources: 7, title: "What If Knowledge Could Be Written Directly into the Brain?", zh: "如果知识可以直接写入大脑",
      dois: ["10.1523/ENEURO.0038-18.2018", "10.1523/ENEURO.0193-18.2018", "10.1038/s41593-019-0389-0", "10.1126/science.1212003"], links: [`../${steps}/`, `../${learn}/#${journalEssaySectionId(learn, 1)}`], figures: ["routes", "strata"] },
  ];
  for (const locale of ["", "zh-cn/"]) {
    const index = await page(`${locale}blog/index.html`);
    for (const essay of trio30) {
      const route = `${locale}blog/${essay.slug}/`;
      assert.ok(await isFile(join(spectrum, route, "index.html")), route);
      assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
      const article = await page(route + "index.html");
      assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
      assert.match(article, /<meta property="article:published_time" content="2026-11-30">/u);
      assert.ok(article.includes(locale ? essay.zh : essay.title), `${route}: title`);
      assert.ok(article.includes(`id="${journalEssaySectionId(essay.slug, essay.sections)}"`), `${route}: all ${essay.sections} sections`);
      assert.throws(() => journalEssaySectionId(essay.slug, essay.sections + 1));
      for (const leftover of [/\*\*/u, /〔资料/u, /\]\(/u, /^- /mu]) assert.doesNotMatch(article, leftover, `${route}: markup left in the text`);
      assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
      assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE_URL}/zh-cn/blog/${essay.slug}/">`), route);
      const head = article.slice(0, article.indexOf("</head>"));
      assert.ok(head.includes(`assets/share/${essay.card}-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
      assert.ok(!head.includes(learn), `inherited prior essay metadata: ${route}`);
      assert.ok(article.includes(`<a class="fn" href="#source-${essay.sources}"`), `${route}: every source is cited`);
      assert.ok(!article.includes(`id="source-${essay.sources + 1}"`), `${route}: no uncited source`);
      for (const doi of essay.dois) assert.ok(article.includes(`https://doi.org/${doi}`), `${route}: source link ${doi}`);
      for (const link of essay.links) assert.ok(article.includes(`<a class="xref" href="${link}"`), `${route}: link ${link}`);
      for (const figure of essay.figures) assert.ok(article.includes(`class="${figure}"`), `${route}: figure ${figure}`);
      assert.ok(article.includes(`assets/journal/${essay.cover}.webp`), "cover plate");
      assert.ok(asRead(article).includes(locale ? `札记，第 ${essay.n} 篇，共 15 篇` : `Essays, ${essay.n} of 15`), "essay number");
    }
    const positions = [steps, limits, writing, learn].map((slug) => index.indexOf(`href="${slug}/"`));
    assert.ok(positions.every((position) => position >= 0), "Journal index: an essay is missing");
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), "Journal index: the essays are in order");
  }

  // the two essays of the second issue (25 December 2026): the same checks, and their place at the head of the Journal and the home page
  const answer = "just-tell-me-the-answer";
  const asking = "stop-answering-me-with-questions";
  const pair = [
    { slug: answer, card: "essay-answer", cover: "pool", n: 1, sections: 7, sources: 5, title: "“Just Tell Me the Answer”", zh: "“直接告诉我答案”",
      cite: ["Teachometry. “‘Just Tell Me the Answer.’” Teachometry Essays, December 25, 2026.", "Teachometry。《“直接告诉我答案”》。"],
      dois: ["10.1186/s41235-017-0065-4", "10.1037/bul0000443", "10.1103/PhysRevSTPER.6.010104", "10.1016/j.jebo.2018.06.017"], links: [`../${asking}/#${journalEssaySectionId(asking, 5)}`], figures: ["sees", "hours"] },
    { slug: asking, card: "essay-asking", cover: "doorbells", n: 2, sections: 6, sources: 5, title: "Stop Answering Me with Questions", zh: "别再反问我了",
      cite: ["Teachometry. “Stop Answering Me with Questions.” Teachometry Essays, December 25, 2026.", "Teachometry。《别再反问我了》。"],
      dois: ["10.1080/03640210709336984", "10.1207/s1532690xci2203_4", "10.1016/j.econedurev.2018.03.004", "10.1007/BF01099821"], links: [`../${answer}/`, `../${arrogance}/#${arroganceSectionId(3)}`], figures: ["flip", "heard", "memo"] },
  ];
  for (const locale of ["", "zh-cn/"]) {
    const index = await page(`${locale}blog/index.html`);
    const home = await page(`${locale}index.html`);
    for (const essay of pair) {
      const route = `${locale}blog/${essay.slug}/`;
      assert.ok(await isFile(join(spectrum, route, "index.html")), route);
      assert.ok(spectrumSitemap.includes(`<loc>${SITE_URL}/${route}</loc>`), route);
      const article = await page(route + "index.html");
      assert.match(article, /<meta name="robots" content="index,follow(?:,|")/u);
      assert.match(article, /<meta property="article:published_time" content="2026-12-25">/u);
      assert.ok(article.includes(locale ? essay.zh : essay.title), `${route}: title`);
      assert.ok(article.includes(`id="${journalEssaySectionId(essay.slug, essay.sections)}"`), `${route}: all ${essay.sections} sections`);
      assert.throws(() => journalEssaySectionId(essay.slug, essay.sections + 1));
      for (const leftover of [/\*\*/u, /〔资料/u, /\]\(/u, /^- /mu, /<p[^>]*>(?:&gt;|>) /u]) assert.doesNotMatch(article, leftover, `${route}: markup left in the text`);
      assert.ok(article.includes(`<link rel="canonical" href="${SITE_URL}/${route}">`), route);
      assert.ok(article.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE_URL}/zh-cn/blog/${essay.slug}/">`), route);
      const head = article.slice(0, article.indexOf("</head>"));
      assert.ok(head.includes(`assets/share/${essay.card}-${locale ? "zh" : "en"}.jpg`), `essay share card: ${route}`);
      assert.ok(!head.includes(steps), `inherited prior essay metadata: ${route}`);
      for (let n = 1; n <= essay.sources; n += 1) assert.ok(article.includes(`<a class="fn" href="#source-${n}"`), `${route}: source ${n} is cited`);
      assert.ok(!article.includes(`id="source-${essay.sources + 1}"`), `${route}: no uncited source`);
      for (const doi of essay.dois) assert.ok(article.includes(`https://doi.org/${doi}`), `${route}: source link ${doi}`);
      for (const link of essay.links) assert.ok(article.includes(`<a class="xref" href="${link}"`), `${route}: link ${link}`);
      for (const figure of essay.figures) assert.ok(article.includes(`class="${figure}"`), `${route}: figure ${figure}`);
      assert.ok(article.includes(`assets/journal/${essay.cover}.webp`), "cover plate");
      const text = asRead(article);
      assert.ok(text.includes(locale ? `札记，第 ${essay.n} 篇，共 15 篇` : `Essays, ${essay.n} of 15`), "essay number");
      assert.ok(text.includes(essay.cite[locale ? 1 : 0]!), `${route}: reference`);
      // the examples say that they are examples, and the essay says what it is not
      assert.ok(text.includes(locale ? "本文是观点文章，不是 TutorBench 的评测结果。" : "This is an opinion essay, not a TutorBench result."), `${route}: evidence boundary`);
    }
    const order = [answer, asking, steps, limits];
    for (const [where, positions] of [["Journal index", order.map((slug) => index.indexOf(`href="${slug}/"`))], ["home page", order.map((slug) => home.indexOf(`blog/${slug}/`))]] as const) {
      assert.ok(positions.every((position) => position >= 0), `${where}: an essay is missing`);
      assert.deepEqual(positions, [...positions].sort((a, b) => a - b), `${where}: the newest essays lead, in order`);
    }
  }
  // the thought experiment keeps its limits in the text: no human study, consent, and the privacy of neural data
  const writingEn = await page(`blog/${writing}/index.html`);
  for (const phrase of ["not medical advice", "No technology today can write abstract knowledge into a human brain", "informed consent", "highly sensitive personal information"]) {
    assert.ok(writingEn.includes(phrase), `${writing}: ${phrase}`);
  }
  const limitsZh = await page(`zh-cn/blog/${limits}/index.html`);
  assert.ok(asRead(limitsZh).includes("不应成为给学生贴上永久标签的依据"), `${limits}: no permanent labels`);
  // the Riemann hypothesis passage states what had been verified, and by whom, on the date it was written
  const truthEn = await page(`blog/${truth}/index.html`);
  for (const needle of ["https://alpo.ge/remark.pdf", "Lean FRO", "Mathlib", "peer review", "28 November 2026"]) assert.ok(truthEn.includes(needle), `Riemann passage: ${needle}`);
});

test("each page keeps its route's title, description, robots and canonical metadata", async () => {
  for (const file of ["index.html", "about/index.html", "zh-cn/index.html", "zh-cn/blog/index.html", "data/cases/fraction-misconception-001/index.html"]) {
    const html = await page(file);
    const before = await readFile(join(legacy, file), "utf8");
    for (const pattern of [/<title>[^<]*<\/title>/u, /<meta name="description" content="[^"]*">/u, /<meta name="robots" content="[^"]*">/u, /<link rel="canonical" href="[^"]*">/u]) {
      assert.equal(html.match(pattern)?.[0], before.match(pattern)?.[0], `${file} ${pattern}`);
    }
    assert.doesNotMatch(html, /Design prototype|设计原型|Teachometry · Spectrum/u);
  }
  const home = await page("index.html");
  assert.match(home, /<title>TutorBench by Teachometry — AI Tutor Evaluation<\/title>/u);
  assert.match(home, /<meta name="robots" content="index,follow/u);
  assert.match(home, /<link rel="canonical" href="https:\/\/example\.org\/tb\/">/u);
  assert.match(home, /<html lang="en" data-lang="en" data-route-lang="en" data-route-depth="0" data-display="didone" data-serif="cormorant">/u);
  const docs = await page("docs/index.html");
  assert.match(docs, /<title>TutorBench Documentation — Teachometry<\/title>/u);
  assert.ok(docs.includes('<link rel="canonical" href="https://example.org/tb/docs/">'));
  const zhDocs = await page("zh-cn/docs/index.html");
  assert.match(zhDocs, /<title>TutorBench 文档 — Teachometry<\/title>/u);
  assert.ok(zhDocs.includes('<link rel="canonical" href="https://example.org/tb/zh-cn/docs/">'));
  const zhHome = await page("zh-cn/index.html");
  assert.match(zhHome, /<html lang="zh-CN" data-lang="zh" data-route-lang="zh" data-route-depth="0" data-display="didone" data-serif="cormorant">/u);
  assert.match(zhHome, /<link rel="canonical" href="https:\/\/example\.org\/tb\/zh-cn\/">/u);
  assert.match(await page("zh-cn/data/cases/index.html"), /<html lang="zh-CN" data-lang="zh" data-route-lang="zh" data-route-depth="2" data-display="didone" data-serif="cormorant">/u);
  // there is no public model yet, so the profile's address leads to the models page
  for (const [file, to] of [["models/profile/index.html", "models/"], ["zh-cn/models/profile/index.html", "zh-cn/models/"]] as const) {
    const profile = await page(file);
    assert.match(profile, /http-equiv="refresh" content="0; url=\.\.\/"/u, file);
    assert.ok(profile.includes(`<link rel="canonical" href="https://example.org/tb/${to}">`), file);
    assert.match(profile, /<meta name="robots" content="noindex/u, file);
  }
});

test("template routes are not published, and the old preview path points home and names it", async () => {
  assert.equal(await isFile(join(spectrum, "data/trials/[trialId]/index.html")), false);
  assert.equal(await isFile(join(spectrum, "zh-cn/models/[modelId]/index.html")), false);
  const preview = await page("spectrum/index.html");
  assert.match(preview, /http-equiv="refresh" content="0; url=\.\.\/"/u);
  assert.match(preview, /<link rel="canonical" href="https:\/\/example\.org\/tb\/">/u);
});

test("every link and asset in every page resolves inside the published site", async () => {
  const files = await htmlFiles(spectrum);
  let checked = 0;
  for (const file of files) {
    const html = (await served(file)).replace(/(<script\b[^>]*>)[\s\S]*?<\/script[^>]*>/giu, "$1</script>");
    const urls = [...html.matchAll(/\s(?:href|src|poster|data-poster-m|data-poster-l|data-code|data-loupe|data-scrub|data-scrub-l|data-wax|data-knob|data-both)="([^"]*)"/gu)].map((match) => match[1] ?? "");
    for (const srcset of html.matchAll(/\ssrcset="([^"]*)"/gu)) {
      urls.push(...(srcset[1] ?? "").split(",").map((candidate) => candidate.trim().split(/\s+/u)[0] ?? ""));
    }
    for (const url of urls) {
      if (url === "" || /^(?:#|[a-z][a-z0-9+.-]*:)/iu.test(url)) continue;
      const path = decodeURI(url.replace(/[?#].*$/u, ""));
      let target: string;
      if (path.startsWith("/")) {
        assert.ok(path.startsWith(`${BASE}/`), `${file}: ${url} is outside the base path`);
        target = path.slice(BASE.length + 1);
      } else {
        // the 404 page is served at any depth, so its URLs must not be relative
        assert.ok(!file.endsWith("404.html"), `${file}: relative URL ${url}`);
        target = posix.normalize(posix.join(posix.dirname(file), path));
      }
      if (target === "." || target === "") target = "index.html";
      else if (target.endsWith("/") || !posix.basename(target).includes(".")) target = posix.join(target, "index.html");
      assert.ok(!target.startsWith(".."), `${file}: ${url} leaves the site`);
      assert.ok(await isFile(join(spectrum, target)), `${file}: ${url} -> ${target} does not exist`);
      checked += 1;
    }
  }
  assert.ok(checked > 5000, `only ${checked} references checked`);
});

test("product facts stay on the published pages", async () => {
  const contact = await page("contact/index.html");
  assert.match(contact, /contact@teachometry\.com/u);
  assert.match(contact, /https:\/\/x\.com\/1Shuangyan36877/u);
  assert.match(await page("leaderboard/index.html"), /No calibrated public model runs yet\./u);
  assert.match(await page("zh-cn/micro-review/index.html"), /<html lang="zh-CN"/u);
});

test("Work with us: one way in by email, in each language, with its limits kept on the page", async () => {
  const pages = {
    en: { file: "work-with-us/index.html", title: "Work with us — Teachometry", subject: "Project enquiry", url: `${SITE_URL}/work-with-us/`, preview: /Developer Preview\. Its results are not yet calibrated/u },
    zh: { file: "zh-cn/work-with-us/index.html", title: "合作与服务 — Teachometry", subject: "合作项目咨询", url: `${SITE_URL}/zh-cn/work-with-us/`, preview: /开发者预览版。它的结果尚未校准/u },
  };
  for (const { file, title, subject, url, preview } of Object.values(pages)) {
    const html = await page(file);
    assert.ok(html.includes(`<title>${title}</title>`), file);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), file);
    assert.ok(html.includes(`href="mailto:contact@teachometry.com?subject=${encodeURIComponent(subject)}"`), `${file}: mail link`);
    // a reader with no mail app gets the address as text, with a copy button, under the first button too
    const hero = html.slice(html.indexOf('id="work-title"'), html.indexOf('id="what"'));
    assert.ok(hero.includes('<span class="v" id="work-email-top">contact@teachometry.com</span>'), `${file}: address shown under the first button`);
    assert.ok(hero.includes('data-copy-text="contact@teachometry.com" aria-controls="work-email-top"'), `${file}: address can be copied`);
    assert.match(html, /class="nav-work" aria-current="page"/u, file);
    assert.match(asRead(html), preview, `${file}: says what TutorBench cannot show yet`);
    assert.match(html, /href="\.\.\/(?:\.\.\/)?methodology\/"/u, `${file}: links the methodology and its limits`);
    // no form, no checkout, no published price
    assert.doesNotMatch(withoutScripts(html), /<form\b|checkout|[$€£¥]\s?\d/iu, file);
  }
  assert.match(await page("work-with-us/index.html"), /See how your AI tutor/u);
  assert.match(asRead(await page("zh-cn/work-with-us/index.html")), /讨论合作项目/u);
  assert.match(await page("work-with-us/index.html"), /<link rel="alternate" hreflang="zh-Hans" href="https:\/\/example\.org\/tb\/zh-cn\/work-with-us\/">/u);
  // every page's menu leads to it first; Contact points there for project work
  for (const file of ["index.html", "zh-cn/about/index.html", "data/cases/index.html"]) assert.match(await page(file), /<a href="[^"]*work-with-us\/" class="nav-work"[^>]*>/u, file);
  assert.match(await page("contact/index.html"), /href="\.\.\/work-with-us\/"/u);
});

const PROTOTYPE = join(process.cwd(), "website", "prototypes", "spectrum");

async function prototypeText(directory = PROTOTYPE, prefix = ""): Promise<string> {
  let text = "";
  for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      // the Observatory tool page is set in the reader's own system fonts, as the tool is (build-fonts.py skips it too)
      if (relative !== "render" && relative !== "tools" && relative !== "observatory/try") text += await prototypeText(directory, relative);
    } else if (/\.(?:html|js|css)$/u.test(entry.name) && relative !== "journal-sample.html") {
      text += await readFile(join(directory, relative), "utf8");
    }
  }
  return text;
}

test("the site serves its own fonts, and they cover every Chinese character on the pages", async () => {
  for (const file of await htmlFiles(spectrum)) {
    assert.doesNotMatch(await page(file), /fonts\.(?:googleapis|gstatic)\.com/u, file);
  }
  const fonts = await page("fonts.css");
  const sources = [...fonts.matchAll(/url\(([^)]+)\)/gu)].map((match) => match[1] ?? "");
  assert.ok(sources.length >= 10);
  for (const source of sources) assert.ok(await isFile(join(spectrum, source)), `fonts.css: ${source} is missing`);
  // tools/build-fonts.py cuts the Chinese faces to the characters in the pages; rerun it when this fails
  const covered = new Set(await readFile(join(PROTOTYPE, "assets", "fonts", "cjk-coverage.txt"), "utf8"));
  const missing = [...new Set(await prototypeText())].filter((char) => (char.codePointAt(0) ?? 0) >= 0x2e80 && !covered.has(char));
  assert.deepEqual(missing, [], "run: python3 website/prototypes/spectrum/tools/build-fonts.py");
});

test("the Chinese italic layer is set in Zhuque Fangsong, which has every character the site shows", async () => {
  const fonts = await page("fonts.css");
  const covered = await readFile(join(PROTOTYPE, "assets", "fonts", "cjk-coverage.txt"), "utf8");
  const han = [...covered.trim()].filter((char) => /\p{Script=Han}/u.test(char));
  assert.ok(han.length > 1000);
  // tools/build-fonts.py stops when the italic layer shows a character the face lacks; the rest of the
  // site's characters are in the face too, so a new emphasis never drops back to Song mid-line
  const files = new Set(han.map((char) => fontFileFor(fonts, "Zhuque Fangsong", char.codePointAt(0) ?? 0)));
  assert.ok(!files.has(undefined), "a Chinese character with no Zhuque Fangsong file");
  for (const char of ["，", "。", "？", "：", "（", "）"]) assert.match(fontFileFor(fonts, "Zhuque Fangsong", char.codePointAt(0) ?? 0) ?? "", /zhuque-fangsong-base\.woff2$/u, char);
  assert.equal(fontFileFor(fonts, "Zhuque Fangsong", "A".codePointAt(0) ?? 0), undefined, "Latin stays with the Noto face of the line");
  const site = await readFile(join(spectrum, "spectrum.css"), "utf8");
  assert.match(site, /html:root\[data-lang="zh"\]\s*:is\(h1,\s*h2,\s*h3,\s*\.pp-line\)\s*:is\(em,\s*i,\s*mark\)/u);
  assert.match(site, /font-family:\s*"Zhuque Fangsong Page",\s*"Zhuque Fangsong",\s*"Noto Serif SC Page",\s*"Noto Serif SC"/u);
  assert.match(site, /:root\[data-lang="zh"\]\s*\{\s*font-synthesis-style:\s*none;?\s*\}/u, "no faked slant on Chinese");
});

/** The font file fonts.css sends a character of a family to (the last rule that claims it wins). */
function fontFileFor(fonts: string, family: string, codePoint: number): string | undefined {
  let file: string | undefined;
  for (const rule of fonts.matchAll(/@font-face\s*\{[^}]*\}/gu)) {
    if (!rule[0].includes(`font-family: "${family}"`)) continue;
    const claimed = (/unicode-range:([^;}]+)/u.exec(rule[0])?.[1] ?? "").split(",").some((range) => {
      const [from, to] = range.trim().replace(/^U\+/iu, "").split("-").map((value) => Number.parseInt(value, 16));
      return from !== undefined && codePoint >= from && codePoint <= (to ?? from);
    });
    if (claimed) file = /url\(([^)]+)\)/u.exec(rule[0])?.[1];
  }
  return file;
}

test("an English page fetches a small file, not a whole Chinese face, for the language switch", async () => {
  const fonts = await page("fonts.css");
  const code = (char: string): number => char.codePointAt(0) ?? 0;
  for (const family of ["Noto Sans SC", "Noto Serif SC"]) {
    // every page shows the "中" of the language switch; it used to pull in about 360 KB
    const core = fontFileFor(fonts, family, code("中"));
    assert.match(core ?? "", /-core\.woff2$/u, family);
    assert.ok((await stat(join(spectrum, core ?? ""))).size < 40 * 1024, `${core} should stay small`);
    // Letters and punctuation are shaped with their neighbours (kerning, the tightening of "）。"),
    // which only works inside one file: they must not be spread over several.
    const base = fontFileFor(fonts, family, code("A"));
    for (const char of ["z", "7", "，", "。", "：", "（", "）", "“", "”", "、"]) {
      assert.equal(fontFileFor(fonts, family, code(char)), base, `${family}: ${char}`);
    }
    assert.notEqual(fontFileFor(fonts, family, code("教")), undefined);
  }
});

/** A page's text without scripts, styles or tags (removed pass after pass, so nothing tag-like is left). */
function visibleText(html: string): string {
  let text = html;
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gu, "");
  } while (text !== previous);
  do {
    previous = text;
    text = text.replace(/<[^>]+>/gu, "");
  } while (text !== previous);
  return text;
}

test("a Chinese page fetches the shards of the Chinese faces it uses, not the whole face", async () => {
  const fonts = await page("fonts.css");
  for (const [family, name] of [["Noto Serif SC", "noto-serif-sc"], ["Noto Sans SC", "noto-sans-sc"]] as const) {
    const files = [...fonts.matchAll(/url\(([^)]+)\)/gu)].map((match) => match[1] ?? "").filter((file) => new RegExp(`/${name}(?:-\\d\\d)?\\.woff2$`, "u").test(file));
    assert.ok(files.length >= 10, `${family} is cut into shards (tools/build-fonts.py)`);
    const sizes = new Map(await Promise.all(files.map(async (file) => [file, (await stat(join(spectrum, file))).size] as const)));
    const whole = [...sizes.values()].reduce((a, b) => a + b, 0);
    // each Chinese page sends its characters to a few shards; the typical page fetches well under half the face
    const shares: number[] = [];
    for (const file of (await htmlFiles(spectrum)).filter((name) => name.startsWith("zh-cn/"))) {
      const text = visibleText(await page(file));
      const used = new Set([...new Set(text)].filter((char) => /\p{Script=Han}/u.test(char)).map((char) => fontFileFor(fonts, family, char.codePointAt(0) ?? 0)));
      const fetched = [...used].reduce((total, shard) => total + (sizes.get(shard ?? "") ?? 0), 0);
      shares.push(fetched / whole);
      assert.ok(fetched < whole * 0.9, `${family}: ${file} fetches ${Math.round(fetched / 1024)} of ${Math.round(whole / 1024)} KiB`);
    }
    const median = [...shares].sort((a, b) => a - b)[Math.floor(shares.length / 2)] ?? 1;
    assert.ok(median < 0.5, `${family}: the median Chinese page fetches ${Math.round(median * 100)}% of the face`);
  }
});

test("the site search indexes every page a search engine may show, in each language", async () => {
  for (const language of ["en", "zh"] as const) {
    const index = JSON.parse(await page(`search-${language}.json`)) as { language: string; pages: { u: string; t: string; s: string; d: string; h: string[]; x: string }[] };
    assert.equal(index.language, language);
    const routes = new Set(index.pages.map((entry) => entry.u));
    assert.ok(index.pages.length > 55, `${language}: ${index.pages.length} pages`);
    for (const entry of index.pages) {
      assert.equal(entry.u.startsWith("zh-cn/"), language === "zh", entry.u);
      assert.ok(entry.t.length > 0 && entry.x.length > 0, entry.u);
      assert.doesNotMatch(entry.t, /— Teachometry$/u, entry.u);
      // a case is found in its own language only: the copy under the other language's pages stays out
      if (/\/data\/cases\/[^/]+\/$/u.test(`/${entry.u}`)) assert.equal(/-zh-cn\/$/iu.test(entry.u), language === "zh", entry.u);
    }
    for (const route of ["", "blog/", language === "zh" ? "data/cases/fraction-misconception-001-zh-CN/" : "data/cases/fraction-misconception-001/", "charter/", "archive/"]) {
      assert.ok(routes.has(language === "zh" ? `zh-cn/${route}` : route), `${language}: ${route}`);
    }
    assert.ok(!routes.has(language === "zh" ? "zh-cn/models/profile/" : "models/profile/"), "an address that only leads on stays out");
  }
  // every page carries the button and the script
  for (const file of ["index.html", "blog/index.html", "zh-cn/data/cases/index.html", "archive/index.html", "404.html"]) {
    const html = await page(file);
    assert.match(html, /data-search-open/u, file);
    assert.match(html, /<script src="[^"]*search\.js"><\/script>/u, file);
  }
});

test("a search entry keeps a page's words apart, and Chinese lines together", () => {
  const html = '<title>A — Teachometry</title><meta name="description" content="D &amp; E"><main><h1>Head<br>line</h1><p>One</p><p>two</p><h2>会答题，<br>不等于会教。</h2><form><label>Filter</label></form><script>x()</script></main>';
  const entry = searchRecord(html, "zh-cn/blog/a/index.html");
  assert.deepEqual(entry, { u: "zh-cn/blog/a/", t: "A", s: "札记", d: "D & E", h: ["Head line", "会答题，不等于会教。"], x: "Head line One two 会答题，不等于会教。" });
  assert.equal(searchRecord('<meta name="robots" content="noindex,follow"><main>x</main>', "a/index.html"), undefined);
});

test("published stylesheets are minified without changing strings or selectors", () => {
  assert.equal(
    minifyCss('a  { color : red ; /* note */ background: url("data:x;a  b") }\n@media (max-width: 4px) {\n  .a > .b, .c { x: calc(1px + 2px); }\n}\n'),
    'a{color : red;background: url("data:x;a  b")}@media (max-width: 4px){.a > .b, .c{x: calc(1px + 2px)}}\n',
  );
});

test("every picture a preview card is drawn from is still on the site", async () => {
  // the cards are drawn by hand (tools/build-share-cards.mjs): a renamed picture would only show as an empty frame there
  const source = "website/prototypes/spectrum";
  const { cards } = JSON.parse(await readFile(join(source, "tools/share-cards.json"), "utf8")) as { cards: { id: string; source: string; art: { file?: string; files?: string[] } }[] };
  for (const { id, source: page, art } of cards) {
    for (const file of [page, ...(art.files ?? []), ...(art.file === undefined ? [] : ["en", "zh"].map((lang) => art.file!.replace("{lang}", lang)))]) assert.ok(await isFile(join(source, file)), `${id}: ${file}`);
  }
});

test("every page shares its own section's preview card, in its own language", async () => {
  const card = async (page: string): Promise<string> => {
    const html = await readFile(join(spectrum, page), "utf8");
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/u, page);
    const image = /<meta property="og:image" content="([^"]+)">/u.exec(html)?.[1];
    assert.ok(image, `${page} has no og:image`);
    assert.equal(/<meta name="twitter:image" content="([^"]+)">/u.exec(html)?.[1], image, page);
    assert.ok(image.startsWith(`${SITE_URL}/assets/share/`), image);
    assert.ok(await isFile(join(spectrum, image.slice(SITE_URL.length + 1))), `${image} is not published`);
    return image.slice(image.lastIndexOf("/") + 1);
  };
  assert.equal(await card("index.html"), "home-en.jpg");
  assert.equal(await card("zh-cn/index.html"), "home-zh.jpg");
  assert.equal(await card("methodology/index.html"), "methodology-en.jpg");
  assert.equal(await card("zh-cn/blog/why-teaching-does-not-scale/index.html"), "essay-scale-zh.jpg");
  assert.equal(await card("data/cases/fraction-misconception-001/index.html"), "case-fraction-misconception-001-en.jpg");
  assert.equal(await card("data/cases/index.html"), "cases-en.jpg");
  assert.equal(await card("zh-cn/models/index.html"), "models-zh.jpg");
  // a case shown on the other language's site is shared in its own language
  assert.equal(await card("data/cases/fraction-misconception-001-zh-CN/index.html"), "case-fraction-misconception-001-zh.jpg");
  assert.equal(await card("zh-cn/data/cases/fraction-misconception-001/index.html"), "case-fraction-misconception-001-en.jpg");
  // and the card's text alternative holds the student's words as the page has them
  assert.match(await page("data/cases/fraction-misconception-001/index.html"), /<meta property="og:image:alt" content="Teachometry card: a file card [^"]*“I think 1\/3 \+ 1\/4 = 2\/7\. Can you help me check it\?”">/u);
  for (const file of (await htmlFiles(spectrum)).filter((name) => /^data\/cases\/[^/]+\/index\.html$/u.test(name))) {
    assert.equal(await card(file), `case-${file.split("/")[2]?.replace(/-zh-CN$/u, "")}-${file.includes("-zh-CN/") ? "zh" : "en"}.jpg`);
  }
  assert.match(await page("zh-cn/data/cases/fraction-misconception-001/index.html"), /<meta property="og:locale" content="en_US">/u);
  assert.equal(await card("work-with-us/index.html"), "work-en.jpg");
  assert.equal(await card("zh-cn/work-with-us/index.html"), "work-zh.jpg");
  assert.equal(await card("404.html"), "home-en.jpg");
});

test("share cards: longest route prefix wins, and no site URL means no image", () => {
  const cards = [{ id: "home", routes: [""] }, { id: "data", routes: ["data/"] }, { id: "cases", routes: ["data/cases/"] }];
  assert.equal(shareCardFor(cards, "data/cases/x/index.html"), "cases");
  assert.equal(shareCardFor(cards, "data/index.html"), "data");
  assert.equal(shareCardFor(cards, "about/index.html"), "home");
  const head = '<title>T</title>\n<meta name="twitter:card" content="summary">';
  assert.equal(withShareImage(head, "assets/share/home-en.jpg", ""), head);
});

test("an old page's own preview image is replaced by the card, not doubled", () => {
  const head = [
    '<meta property="og:url" content="https://example.org/tb/blog/x/">',
    '<meta property="og:image" content="https://example.org/tb/assets/old.webp">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:description" content="d">',
    '<meta name="twitter:image" content="https://example.org/tb/assets/old.webp">',
  ].join("\n");
  const out = withShareImage(head, "assets/share/essay-en.jpg", "/tb");
  assert.doesNotMatch(out, /old\.webp/u);
  assert.equal(out.match(/og:image"/gu)?.length, 1);
  assert.equal(out.match(/twitter:image"/gu)?.length, 1);
  assert.match(out, /content="https:\/\/example\.org\/tb\/assets\/share\/essay-en\.jpg"/u);
});

test("an essay's structured data shows its card and cover, not an old illustration", () => {
  const posting = { "@context": "https://schema.org", "@type": "BlogPosting", headline: "x <y>", image: "https://example.org/tb/assets/home-blog-03.webp" };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [] };
  const ld = (value: unknown): string => `<script type="application/ld+json">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`;
  const head = [
    '<meta property="og:url" content="https://example.org/tb/blog/x/">',
    '<meta name="twitter:description" content="d">',
    ld(posting),
    ld(crumbs),
  ].join("\n");
  const json = (out: string, type: string): Record<string, unknown> => {
    const blocks = [...out.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gu)].map((m) => JSON.parse(m[1] ?? "null") as Record<string, unknown>);
    const found = blocks.find((block) => block["@type"] === type);
    assert.ok(found, type);
    return found;
  };
  const withCover = withShareImage(head, "assets/share/essay-en.jpg", "/tb", "assets/journal/podium.webp");
  assert.doesNotMatch(withCover, /home-blog-03/u);
  assert.deepEqual(json(withCover, "BlogPosting").image, [
    "https://example.org/tb/assets/share/essay-en.jpg",
    "https://example.org/tb/assets/journal/podium.webp",
  ]);
  assert.equal(json(withCover, "BlogPosting").headline, "x <y>");
  assert.doesNotMatch(withCover, /<y>/u, "a < in the data stays escaped inside the script");
  assert.ok(withCover.includes(ld(crumbs)), "other structured data is left as it is");
  const cardOnly = withShareImage(head, "assets/share/essay-en.jpg", "/tb");
  assert.equal(json(cardOnly, "BlogPosting").image, "https://example.org/tb/assets/share/essay-en.jpg");
});

test("an essay card names its cover render; a card made of several images names none", () => {
  const cards = [
    { id: "essay", routes: ["blog/x/"], art: { kind: "plate", file: "assets/journal/podium.webp" } },
    { id: "journal", routes: ["blog/"], art: { kind: "grid" } },
  ];
  assert.equal(shareCardCover(cards, "essay"), "assets/journal/podium.webp");
  assert.equal(shareCardCover(cards, "journal"), undefined);
  assert.equal(shareCardCover(cards, "missing"), undefined);
});

// The sources write every passage twice (class "en" and class "zh"). A published page keeps its own
// language only, so tools that ignore CSS (reader views, read-later apps, crawlers that do not render)
// get one language, not both interleaved.
/** The page without its scripts (whose strings may hold either language), cut by position, not by a pattern. */
function withoutScripts(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let at = 0;
  for (;;) {
    const start = lower.indexOf("<script", at);
    if (start < 0) return out + html.slice(at);
    const end = lower.indexOf("</script", start);
    if (end < 0) return out + html.slice(at, start);
    out += html.slice(at, start);
    at = lower.indexOf(">", end) + 1 || html.length;
  }
}

/** The text a reader sees, leaving out text whose element says it is Chinese (lang="zh-CN"). */
function unmarkedText(html: string): string {
  let text = "";
  for (const [, tag = "", after = ""] of withoutScripts(html).matchAll(/<([^>]*)>([^<]*)/gu)) {
    if (!/\slang="zh-CN"/u.test(tag)) text += after;
  }
  return text;
}

const OTHER_LANGUAGE = { en: /<[a-zA-Z][^<>]*\sclass="(?:[^"]*\s)?zh(?:\s[^"]*)?"/u, zh: /<[a-zA-Z][^<>]*\sclass="(?:[^"]*\s)?en(?:\s[^"]*)?"/u };

test("each published page holds one language; only the 404 pages keep both", async () => {
  const files = (await htmlFiles(spectrum)).filter((file) => !file.startsWith("spectrum/"));
  assert.ok(files.length > 100);
  for (const file of files) {
    const html = withoutScripts(await page(file));
    if (html.includes('http-equiv="refresh"')) continue;   // an old address that only forwards
    if (file.endsWith("404.html")) {
      // served for any missing address, in either language
      assert.match(html, OTHER_LANGUAGE.en, file);
      assert.match(html, OTHER_LANGUAGE.zh, file);
      continue;
    }
    const language = file.startsWith("zh-cn/") ? "zh" : "en";
    assert.doesNotMatch(html, OTHER_LANGUAGE[language], file);
    assert.match(html, OTHER_LANGUAGE[language === "en" ? "zh" : "en"], `${file} lost its own language`);
    assert.doesNotMatch(html, /<(?:pre|code|kbd|samp)(?![^>]*\stranslate="no")[\s>]/u, `${file}: code without translate="no"`);
  }
  const home = await page("index.html");
  const chineseHome = await page("zh-cn/index.html");
  // what Chinese is left on an English page is meant to be there, and says so with lang="zh-CN"
  assert.doesNotMatch(unmarkedText(home), /[一-鿿]/u, "Chinese text left on the English home page");
  assert.match(chineseHome, /<html[^>]*\slang="zh-CN"/u);
  assert.match(home, /<html[^>]*\slang="en"/u);
});

test("a picture on its way shows a blurred stand-in of itself", async () => {
  const soft = { "assets/a.webp": "QUJD", "assets/b.webp": "REVG" };
  assert.equal(withPlaceholders('<img src="../assets/a.webp" alt="1 > 0" width="900">', "blog/index.html", soft), '<img data-soft style="--soft:url(data:image/webp;base64,QUJD)" src="../assets/a.webp" alt="1 > 0" width="900">');
  assert.equal(withPlaceholders('<img src="assets/b.webp" style="object-position:50% 46%;">', "index.html", soft), '<img src="assets/b.webp" data-soft style="object-position:50% 46%;--soft:url(data:image/webp;base64,REVG)">');
  const other = '<img src="assets/c.webp" alt=""><img src="https://example.org/assets/a.webp">';
  assert.equal(withPlaceholders(other, "index.html", soft), other);
  // each stand-in belongs to a picture that is still there, and stays tiny: they are written into the pages
  const kept = JSON.parse(await readFile(join(PROTOTYPE, "tools/placeholders.json"), "utf8")) as Record<string, string>;
  assert.ok(Object.keys(kept).length > 30);
  for (const [name, data] of Object.entries(kept)) {
    assert.ok((await stat(join(PROTOTYPE, name))).isFile(), `${name}: run website/prototypes/spectrum/tools/build-placeholders.py`);
    assert.ok(data.length < 420, `${name}: ${data.length} characters`);
  }
});

test("keepLanguage drops the other language's elements and nothing else", () => {
  const source = [
    '<p><span class="en">Hello <b>there</b></span><span class="zh" lang="zh-CN">你好<br><img src="a.png" alt=""></span></p>',
    '<!-- <span class="zh"> stays, it is a comment -->',
    '<script>var s = \'<span class="zh">kept</span>\';</script>',
    '<div class="card zh wide"><div class="en">nested</div><div>x</div></div>',
    '<a class="menu-zh" href="#">not a language class</a>',
  ].join("\n");
  const english = keepLanguage(source, "en");
  assert.ok(english.includes('<p><span class="en">Hello <b>there</b></span></p>'));
  assert.ok(english.includes("<!-- <span class=\"zh\"> stays, it is a comment -->"));
  assert.ok(english.includes("<script>var s = '<span class=\"zh\">kept</span>';</script>"));
  assert.doesNotMatch(english, /card zh wide|nested/u);
  assert.ok(english.includes('<a class="menu-zh" href="#">not a language class</a>'));
  const chinese = keepLanguage(source, "zh");
  assert.ok(chinese.includes('<p><span class="zh" lang="zh-CN">你好<br><img src="a.png" alt=""></span></p>'));
  assert.ok(chinese.includes('<div class="card zh wide"><div>x</div></div>'));
  // markup that does not nest is a mistake in the source, not something to guess at
  assert.throws(() => keepLanguage('<span class="zh"><b>broken</span>', "en", "broken.html"), /broken\.html/u);
});

test("labels, placeholders and option text are written in the page's language", async () => {
  const tag = '<input type="search" aria-label="Search" data-aria-label-en="Search models" data-aria-label-zh="搜索模型" data-ph-en="Name" data-ph-zh="名称">';
  assert.match(localizeMarkup(tag, "zh"), /^<input placeholder="名称" type="search" aria-label="搜索模型" /u);
  assert.match(localizeMarkup(tag, "en"), /aria-label="Search models"/u);
  assert.equal(
    localizeMarkup('<option value="a" data-text-en="All" data-text-zh="全部">All</option>', "zh"),
    '<option value="a" data-text-en="All" data-text-zh="全部">全部</option>',
  );
  assert.equal(localizeMarkup('<pre class="x">a</pre><code translate="yes">b</code><codex>', "en"), '<pre translate="no" class="x">a</pre><code translate="yes">b</code><codex>');
  const models = await page("zh-cn/models/index.html");
  assert.doesNotMatch(withoutScripts(models), /(?:aria-label|placeholder)="(?:Search|Filter|All)[^"]*"/u);
});

test("the Chinese About page finds its film and posters for every screen, and the favicon exists", async () => {
  const about = await page("zh-cn/about/index.html");
  const large = /<source src="([^"]+)"[^>]* data-large>/u.exec(about)?.[1];
  const posters = ["data-poster-m", "data-poster-l"].map((attribute) => new RegExp(`${attribute}="([^"]+)"`, "u").exec(about)?.[1]);
  for (const file of [large, ...posters]) {
    assert.ok(file, "the 4K film or a poster is not named on the Chinese About page");
    assert.ok(await isFile(join(spectrum, posix.join("zh-cn/about", file))), `missing: ${file}`);
  }
  assert.ok(await isFile(join(spectrum, "favicon.ico")));
});

test("search and share metadata name the script, not one region, and point at the other language", async () => {
  for (const file of ["index.html", "zh-cn/index.html", "about/index.html", "zh-cn/blog/index.html"]) {
    const html = await page(file);
    assert.doesNotMatch(html, /hreflang="zh-CN"/u, file);
    assert.match(html, /<link rel="alternate" hreflang="zh-Hans" href="https:\/\/example\.org\/tb\/zh-cn\//u, file);
    const zh = file.startsWith("zh-cn/");
    assert.ok(html.includes(`<meta property="og:locale:alternate" content="${zh ? "en_US" : "zh_CN"}">`), file);
  }
  assert.doesNotMatch(await readFile(join(spectrum, "sitemap.xml"), "utf8"), /hreflang="zh-CN"/u);
  const plain = '<meta property="og:locale" content="en_US">';
  assert.equal(withAlternateLocale(plain), plain, "a page without a translation names no alternate");
});

test("the language redirect keeps the reader's query and anchor", async () => {
  const home = await page("index.html");
  assert.ok(home.includes("location.replace(location.origin + other + location.search + location.hash)"));
});

test("the Journal has a feed in each language, announced by every page", async () => {
  for (const [prefix, language] of [["", "en"], ["zh-cn/", "zh-CN"]] as const) {
    const address = `${SITE_URL}/${prefix}blog/feed.xml`;
    const feed = await readFile(join(spectrum, prefix, "blog", "feed.xml"), "utf8");
    assert.match(feed, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0"/u);
    assert.ok(feed.includes(`<language>${language}</language>`));
    assert.ok(feed.includes(`<atom:link href="${address}" rel="self" type="application/rss+xml"/>`));
    const links = [...feed.matchAll(/<item>\n<title>([^<]+)<\/title>\n<link>([^<]+)<\/link>/gu)];
    assert.ok(links.length >= 7, `${prefix}feed has ${links.length} essays`);
    for (const [, title = "", link = ""] of links) {
      assert.ok(link.startsWith(`${SITE_URL}/${prefix}blog/`), link);
      assert.ok(await isFile(join(spectrum, link.slice(SITE_URL.length + 1), "index.html")), link);
      assert.doesNotMatch(title, /Teachometry/u, "the site name belongs to the channel, not to each title");
    }
    const dates = [...feed.matchAll(/<pubDate>([^<]+)<\/pubDate>/gu)].map((match) => Date.parse(match[1] ?? ""));
    assert.ok(dates.every((date) => Number.isFinite(date)));
    assert.deepEqual(dates, [...dates].sort((a, b) => b - a), "newest essay first");
    // each essay is there whole: its cover, its text and its sources, with nothing that only the page can do
    const items = feed.split("<item>").slice(1);
    assert.equal(items.length, links.length);
    for (const item of items) {
      const link = /<link>([^<]+)<\/link>/u.exec(item)?.[1] ?? "";
      const cover = /<media:content url="([^"]+)" medium="image"\/>/u.exec(item)?.[1] ?? "";
      assert.ok(cover.startsWith(`${SITE_URL}/assets/journal/`) && await isFile(join(spectrum, cover.slice(SITE_URL.length + 1))), `${link}: cover ${cover}`);
      const text = /<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/u.exec(item)?.[1] ?? "";
      assert.ok(text.length > (prefix === "" ? 4500 : 1800), `${link}: only ${text.length} characters of text`);
      assert.doesNotMatch(text, /<(?:script|style|svg|button|input|span|div)\b|\s(?:class|style|on[a-z]+|data-[a-z-]+)=/u, link);
      for (const [, url = ""] of text.matchAll(/\s(?:href|src)="([^"]*)"/gu)) assert.match(url, /^https?:\/\//u, `${link}: ${url}`);
      const essay = await page(`${link.slice(SITE_URL.length + 1)}index.html`);
      const paragraphs = [...essay.matchAll(/<h2 id="[^"]+">/gu)].length;
      assert.ok([...text.matchAll(/<h2>/gu)].length >= paragraphs, `${link}: ${paragraphs} sections on the page`);
    }
    for (const file of [`${prefix}index.html`, `${prefix}about/index.html`, `${prefix}blog/index.html`, `${prefix}blog/after-you-have-beaten-everyone/index.html`]) {
      assert.match(await page(file), new RegExp(`<link rel="alternate" type="application/rss\\+xml" title="[^"]+" href="${address.replaceAll(".", "\\.")}">`, "u"), file);
    }
  }
  assert.equal(journalFeed(new Map(), false), undefined);
});

test("Chinese pages use Chinese punctuation after Chinese text", async () => {
  const found: string[] = [];
  for (const file of (await htmlFiles(spectrum)).filter((name) => name.startsWith("zh-cn/"))) {
    const html = await page(file);
    if (html.includes('http-equiv="refresh"')) continue;
    const text = html.replace(/<(head|script|style|code|pre|svg|textarea)\b[\s\S]*?<\/\1>/gu, " ").replace(/<[^>]+>/gu, " ");
    for (const match of text.matchAll(/\p{Script=Han}\s?[,:;?!](?=\s|\p{Script=Han}|\d|$)/gu)) {
      found.push(`${file}: …${text.slice(Math.max(0, match.index - 12), match.index + 6).replace(/\s+/gu, " ").trim()}…`);
    }
  }
  assert.deepEqual(found, [], "a half-width , : ; ? ! after Chinese text");
});

test("every essay offers Share at its start, in its own language, with nothing loaded from elsewhere", async () => {
  const essays = (await htmlFiles(spectrum)).filter((file) => /^(?:zh-cn\/)?blog\/[^/]+\/index\.html$/u.test(file));
  let found = 0;
  for (const file of essays) {
    const html = await page(file);
    if (!html.includes('class="essay-head"')) continue;   // an old address that redirects to its essay
    found += 1;
    const zh = file.startsWith("zh-cn/");
    const row = /<div class="essay-share" data-share[^>]*>[\s\S]*?data-share-said[^>]*><\/span>/u.exec(html)?.[0] ?? "";
    assert.ok(row, `${file}: no share control`);
    // at the end of the byline strip, before the cover: the reader sees it before the essay starts
    const at = html.indexOf(row);
    assert.ok(html.indexOf("essay-byline") < at && at < html.indexOf('class="cover-plate"'), `${file}: share control out of place`);
    // hidden until share.js runs, since none of its controls work without it; the list opens on demand
    assert.match(row, /^<div class="essay-share" data-share hidden>/u, file);
    assert.match(row, /<button type="button" class="share-btn kicker" data-share-toggle aria-expanded="false" aria-controls="share-list">/u, file);
    assert.match(row, /<div class="share-list" id="share-list" data-share-list [^>]*hidden>/u, file);
    assert.ok(row.includes(zh ? ">分享<" : ">Share<"), `${file}: share label language`);
    assert.match(html, /<script src="(?:\.\.\/)+share\.js"><\/script>/u, file);
    assert.ok(row.includes(zh ? "复制链接" : "Copy link") && !row.includes(zh ? "Copy link" : "复制链接"), `${file}: share row language`);
    assert.ok(row.includes(`aria-label="${zh ? "分享这篇文章" : "Share this essay"}"`), file);
    assert.match(row, /href="https:\/\/x\.com\/intent\/tweet" target="_blank" rel="noopener noreferrer"/u, file);
    for (const [, src = ""] of html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/gu)) assert.doesNotMatch(src, /^(?:https?:)?\/\//u, `${file}: script from elsewhere`);
  }
  assert.ok(found >= 14, `share control on ${found} essay pages`);
  // the script only copies, opens the share sheet, or builds the X link: it sends nothing anywhere
  const script = await readFile(join(spectrum, "share.js"), "utf8");
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|createElement\("script"\)|new Image/u);
  assert.doesNotMatch(await page("blog/index.html"), /data-share/u, "the contents page has no share control");
});

const structuredData = (html: string): Record<string, unknown>[] =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gu)].map((match) => JSON.parse(match[1] ?? "{}") as Record<string, unknown>);
// the only markup the FAQ puts inside its text: word breaks in Chinese questions, unbroken licence names
const faqText = (html: string): string => html.replaceAll("<wbr>", "").replaceAll(/<span class="(?:ab-nobr|nw)">/gu, "").replaceAll("</span>", "").replaceAll("\u00a0", " ");

test("the About page answers its questions on the page and as FAQPage data, in each language", async () => {
  const benchmark = JSON.parse(await readFile(join(spectrum, "public-data/benchmark.json"), "utf8")) as Parameters<typeof siteFaq>[0];
  for (const [file, locale] of [["about/index.html", "en"], ["zh-cn/about/index.html", "zh-CN"]] as const) {
    const html = await page(file);
    const faq = siteFaq(benchmark, locale);
    assert.equal(faq.length, 6, file);
    const data = structuredData(html).find((item) => item["@type"] === "FAQPage");
    assert.ok(data, `${file}: no FAQPage data`);
    assert.equal(data.url, `${SITE_URL}/${file.replace(/index\.html$/u, "")}`);
    assert.deepEqual(data.mainEntity, faq.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })));
    // structured data has to match what the page shows: every question and answer is on the page itself
    const section = html.slice(html.indexOf('id="questions"'), html.indexOf("</section>", html.indexOf('id="questions"')));
    for (const { question, answer } of faq) {
      assert.ok(faqText(section).includes(escapeHtml(question)), `${file}: question not shown: ${question}`);
      assert.ok(faqText(section).includes(escapeHtml(answer)), `${file}: answer not shown: ${question}`);
    }
  }
  // the answers are counted from the published data, and say plainly that the two TutorBenches are unrelated
  const [, , naming, , caseSet] = siteFaq(benchmark, "en");
  assert.match(naming?.answer ?? "", /not affiliated with Scale AI’s separately named TutorBench dataset/u);
  assert.ok(caseSet?.answer.startsWith(`${benchmark.dataset.caseCount} cases across ${benchmark.dataset.subjectCount} subjects`));
});

test("llms.txt maps the site for AI assistants from the pages' own words, and the IndexNow key is served", async () => {
  const llms = await readFile(join(spectrum, "llms.txt"), "utf8");
  assert.match(llms, /^# Teachometry\n\n> Open instruments for teaching quality\./u);
  assert.ok(llms.includes("It is not affiliated with Scale AI’s separately named TutorBench dataset."));
  for (const [title, route] of [["How we evaluate AI tutors", "/methodology/"], ["AI tutoring cases", "/data/cases/"], ["Run TutorBench locally", "/run/"], ["Work with us", "/work-with-us/"]]) {
    assert.ok(llms.includes(`- [${title}](${SITE_URL}${route}): `), `llms.txt does not link ${route}`);
  }
  assert.ok(llms.includes(`(${SITE_URL}/public-data/cases.json)`));
  assert.doesNotMatch(llms, /<[a-z]|undefined|⟦/u);
  assert.equal(await readFile(join(spectrum, INDEXNOW_KEY_FILE), "utf8"), INDEXNOW_KEY);
});

test("each indexed case page has a title of its own: the topic and the learner's state", async () => {
  const sitemap = await readFile(join(spectrum, "sitemap.xml"), "utf8");
  const benchmark = JSON.parse(await readFile(join(spectrum, "public-data/benchmark.json"), "utf8")) as { dataset: { caseCount: number } };
  const cases = [...sitemap.matchAll(/<loc>([^<]*\/data\/cases\/[^<]+\/)<\/loc>/gu)].map((match) => match[1] ?? "");
  assert.equal(cases.length, benchmark.dataset.caseCount);
  const titles = new Map<string, string>();
  for (const url of cases) {
    const title = /<title>([^<]*)<\/title>/u.exec(await page(`${url.slice(SITE_URL.length + 1)}index.html`))?.[1] ?? "";
    assert.ok(!titles.has(title), `${url} repeats the title of ${titles.get(title)}: ${title}`);
    titles.set(title, url);
  }
  assert.equal(titles.get("Linear equations · Stuck, no attempt yet — Teachometry"), `${SITE_URL}/data/cases/hint-only-linear-equation-001/`);
  assert.equal(titles.get("一元一次方程 · 未尝试便卡住 — Teachometry"), `${SITE_URL}/zh-cn/data/cases/hint-only-linear-equation-001-zh-CN/`);
});

test("the cases before and after a case are in the case's own language", async () => {
  const files = (await htmlFiles(spectrum)).filter((name) => /^(?:zh-cn\/)?data\/cases\/[^/]+\/index\.html$/u.test(name));
  assert.ok(files.length > 90);
  for (const file of files) {
    const nav = /<nav class="wrap essay-nav"[\s\S]*?<\/nav>/u.exec(await page(file))?.[0] ?? "";
    const neighbours = [...nav.matchAll(/<a class="(?:prev|next)" href="[^"]*?([^/"]+)\/(?:index\.html)?"/gu)].map((match) => match[1] ?? "");
    assert.ok(neighbours.length >= 1, `${file} names no case before or after it`);
    for (const id of neighbours) assert.equal(/-zh-CN$/u.test(id), /-zh-CN\/index\.html$/u.test(file), `${file} leads to ${id}`);
  }
});

test("every page carries a security policy that lets only its own scripts run", async () => {
  const files = await htmlFiles(spectrum);
  let inline = 0;
  for (const file of files) {
    const html = await served(file);
    // first thing after the character set, so it covers every script, style and image that follows
    const head = /^<!doctype html>\n<html [^>]*>\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="([^"]+)">\n<meta name="referrer" content="strict-origin-when-cross-origin">\n/u.exec(html);
    assert.ok(head, `${file}: no security policy right after <meta charset>`);
    assert.equal(html.match(/http-equiv="Content-Security-Policy"/gu)?.length, 1, file);
    const directives = new Map((head[1] ?? "").split("; ").map((directive) => {
      const [name = "", ...sources] = directive.split(" ");
      return [name, sources] as const;
    }));
    assert.deepEqual(directives.get("default-src"), ["'self'"], file);
    assert.deepEqual(directives.get("object-src"), ["'none'"], file);
    assert.deepEqual(directives.get("base-uri"), ["'self'"], file);
    // the Observatory's tool page reads a reader's own files and may connect nowhere, this site included
    assert.deepEqual(directives.get("connect-src"), [CLOSED_PAGES.test(file) ? "'none'" : "'self'"], file);
    // each inline script is allowed by its own hash: nothing else inline, and no eval
    const expected = new Set<string>();
    for (const [, attributes = "", text = ""] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script(?=[\s/>])[^>]*>/giu)) {
      // data blocks (structured data, a figure's own numbers) never run, so the policy does not name them
      if (/\ssrc=|type="application\/(?:ld\+)?json"/iu.test(attributes)) continue;
      expected.add(`'sha256-${createHash("sha256").update(text).digest("base64")}'`);
    }
    inline += expected.size;
    assert.deepEqual(directives.get("script-src"), ["'self'", ...expected], file);
    for (const sources of directives.values()) assert.ok(!sources.includes("'unsafe-eval'") && !sources.includes("*"), file);
  }
  assert.ok(files.length > 150 && inline > 400, `${files.length} pages, ${inline} inline scripts`);
  assert.deepEqual(files.filter((file) => CLOSED_PAGES.test(file)).sort(), ["observatory/try/index.html", "zh-cn/observatory/try/index.html"]);
});

test("the security policy hashes runnable scripts only, as the browser reads them", () => {
  const html = '<meta charset="utf-8">\n<script type="application/ld+json">{"a":1}</script><script src="a.js"></script><script>a()\r\n</script><SCRIPT type="module">b()</SCRIPT\t\n x>';
  const hash = (text: string): string => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
  assert.ok(contentSecurityPolicy(html).includes(`; script-src 'self' ${hash("a()\n")} ${hash("b()")}; `));
  assert.ok(!contentSecurityPolicy(html).includes(hash('{"a":1}')));
  assert.throws(() => withSecurityPolicy("<head><title>x</title></head>"), /meta charset/u);
  assert.throws(() => withSecurityPolicy(withSecurityPolicy(html)), /already has a security policy/u);
});

test("the home page shows the four newest essays, as its contents promise, and counts them all", async () => {
  for (const locale of ["", "zh-cn/"]) {
    const home = await page(`${locale}index.html`);
    const index = await page(`${locale}blog/index.html`);
    const start = home.indexOf('<ul class="essays">');
    const shown = [...home.slice(start, home.indexOf("</ul>", start)).matchAll(/<li><a href="blog\/([^/"]+)\//gu)].map((match) => match[1]);
    const all = [...new Set([...index.matchAll(/<a href="([a-z0-9-]+)\/"/gu)].map((match) => match[1]))];
    assert.equal(all.length, 15, `${locale}Journal index`);
    assert.deepEqual(shown, all.slice(0, 4), `${locale}home: the four newest essays, newest first`);
    assert.ok(asRead(home).includes(locale ? "全部 15 篇札记" : "All 15 essays"), `${locale}home: the link to the Journal counts every essay`);
    // issue 2 asks the question in its contents and answers it upside down at their foot
    assert.ok(asRead(home).includes(locale ? "很多。札记里写的都是假设，也都这么标着。" : "Plenty. The essays are hypotheses, and say so."), `${locale}home: contents line`);
    assert.ok(asRead(await page(`${locale}issues/1/index.html`)).includes(locale ? "四篇假设，和一次 60 秒评审。" : "Four hypotheses and a sixty-second review."), `${locale}issue 1: contents line`);
  }
});

test("the first issue's tables can be scrolled from the keyboard and are named in the page's language", async () => {
  for (const [file, names] of [
    ["issues/1/index.html", ["Table 1: public results on tutor-eval-v0.2a"]],
    ["zh-cn/issues/1/index.html", ["表 1：tutor-eval-v0.2a 公开成绩"]],
  ] as const) {
    const wraps = [...(await page(file)).matchAll(/<div class="[^"]*\btbl-wrap\b[^"]*"[^>]*>/gu)].map((match) => match[0]);
    assert.equal(wraps.length, names.length, file);
    wraps.forEach((wrap, index) => {
      assert.match(wrap, /\stabindex="0" role="region"/u, `${file}: ${wrap}`);
      assert.ok(wrap.includes(`aria-label="${names[index]}"`), `${file}: ${wrap}`);
    });
  }
  // the home page prints no table of its own now; one that comes back needs the same wrapper
  for (const file of ["index.html", "zh-cn/index.html"]) assert.doesNotMatch(await page(file), /<table\b/u, file);
});

test("links inside the About letter are underlined, not told apart by colour alone", async () => {
  const css = await readFile(join(spectrum, "about.css"), "utf8");
  assert.match(css, /\.ab-letter a\{[^}]*text-decoration: ?underline/u);
});

// ------------------------------------------------------------------ the 200-point round's guards

/** Every published page in one language: [path, html]. */
async function pagesIn(language: "en" | "zh"): Promise<[string, string][]> {
  const files = (await htmlFiles(spectrum)).filter((file) => (language === "zh") === file.startsWith("zh-cn/") && !file.startsWith("spectrum/"));
  return Promise.all(files.map(async (file): Promise<[string, string]> => [file, await page(file)]));
}
const isIndexed = (html: string): boolean => /<meta name="robots" content="index/u.test(html);
const metaOf = (html: string, name: string): string | undefined =>
  new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`, "u").exec(html)?.[1]?.replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&amp;/gu, "&");
/** A pattern replaced again until none is left (one pass can leave a match made of the pieces around another). */
const removeAll = (text: string, pattern: RegExp, by: string): string => {
  let out = text;
  let before: string;
  do {
    before = out;
    out = out.replace(pattern, by);
  } while (out !== before);
  return out;
};
/** a page's text as a reader reads it: without tags or marks for where a line may break, a space that may not break being a space */
const asRead = (html: string): string => stripTags(html, "").replaceAll("\u00a0", " ").replaceAll("&nbsp;", " ");
const stripTags = (text: string, by: string): string => removeAll(text, /<[^>]*>/gu, by);
/** The page's visible text in its own language: scripts, styles, tags and the other language's spans dropped. */
const textOf = (html: string, language: "en" | "zh"): string => stripTags(removeAll(html
  .replace(/<head>[\s\S]*?<\/head>/u, ""), /<(script|style)\b[\s\S]*?<\/\1\s*>/giu, "")
  .replace(new RegExp(`<span class="${language === "en" ? "zh" : "en"}"[^>]*>[^<]*</span>`, "gu"), ""), " ");

test("no stylesheet forces capitals on every word, and every web font has a metric-matched stand-in", async () => {
  const css = (await readdir(spectrum)).filter((file) => file.endsWith(".css"));
  for (const file of css) assert.doesNotMatch(await readFile(join(spectrum, file), "utf8"), /text-transform:\s*capitalize/u, file);
  const site = await readFile(join(spectrum, "spectrum.css"), "utf8");
  const fonts = await readFile(join(spectrum, "fonts.css"), "utf8");
  const families = [...new Set([...fonts.matchAll(/font-family:\s*"([^"]+)"/gu)].map((match) => match[1]))].filter((family) => !/Noto (?:Serif|Sans) SC|Zhuque Fangsong/u.test(family ?? ""));
  assert.ok(families.length >= 6);
  for (const family of families) {
    const face = new RegExp(`@font-face\\s*\\{\\s*font-family:\\s*"${family} Fallback";[^}]*size-adjust:[^}]*ascent-override:[^}]*descent-override:`, "u");
    assert.match(site, face, `${family} has no metric-matched fallback face`);
  }
});

test("each language's search holds its own pages only, and summaries start with the content", async () => {
  const en = JSON.parse(await readFile(join(spectrum, "search-en.json"), "utf8")) as { pages: { u: string; d: string; h: (string | [string, string])[]; o?: string; i?: string; k?: string; x: string }[] };
  const zh = JSON.parse(await readFile(join(spectrum, "search-zh.json"), "utf8")) as typeof en;
  assert.deepEqual(en.pages.filter((p) => /-zh-CN\/$/u.test(p.u)).map((p) => p.u), []);
  assert.deepEqual(zh.pages.filter((p) => /data\/cases\/[^/]+\/$/u.test(p.u) && !/-zh-CN\/$/u.test(p.u)).map((p) => p.u), []);
  for (const record of [...en.pages, ...zh.pages]) assert.doesNotMatch(record.d, /^Public TutorEval case|^公开 TutorEval 案例/u, record.u);
  // a heading that can be linked to carries its id, so a hit opens the section, not the top of the page
  assert.ok(en.pages.some((p) => p.h.some((h) => Array.isArray(h) && h[1] !== "")));
  // the preview beside the results: every essay has its cover, and every case and essay the words it opens with
  for (const record of [...en.pages, ...zh.pages]) {
    if (/^(?:zh-cn\/)?blog\/[^/]+\/$/u.test(record.u)) assert.ok(record.i, `${record.u} has no cover`);
    if (/^(?:zh-cn\/)?(?:blog|data\/cases)\/[^/]+\/$/u.test(record.u)) assert.ok((record.o ?? "").length > 0, `${record.u} has no opening`);
  }
  assert.match(en.pages.find((p) => p.u === "data/cases/fraction-misconception-001/")?.o ?? "", /1\/3 \+ 1\/4 = 2\/7/u);
  // words readers use for a page belong to a page that is there, and a page's whole text can be searched
  for (const route of Object.keys(SEARCH_ALSO)) {
    assert.equal(en.pages.find((p) => p.u === route)?.k, SEARCH_ALSO[route], route);
    assert.equal(zh.pages.find((p) => p.u === `zh-cn/${route}`)?.k, SEARCH_ALSO[route], route);
  }
  assert.ok(Math.max(...en.pages.map((p) => p.x.length)) > 20_000);
  // what every case page says in the same words is left out: searched, it would find all of the cases
  assert.equal(en.pages.filter((p) => /^data\/cases\/[^/]+\/$/u.test(p.u) && /Ground truth answers|Now you judge one/u.test(p.x)).length, 0);
});

test("every indexed page has a title and description of a length a search result shows whole", async () => {
  for (const language of ["en", "zh"] as const) {
    for (const [file, html] of await pagesIn(language)) {
      if (!isIndexed(html)) continue;
      const title = /<title>([^<]*)<\/title>/u.exec(html)?.[1]?.replace(/&amp;/gu, "&") ?? "";
      const description = metaOf(html, "description") ?? "";
      assert.doesNotMatch(description, /^Public TutorEval case|^公开 TutorEval 案例/u, file);
      // a Chinese page whose text is an English case reads like English and takes the English limit
      const latin = (description.match(/[A-Za-z]/gu) ?? []).length > description.length / 2;
      if (language === "en" || latin) {
        assert.ok(description.length >= 70 && description.length <= 160, `${file}: description ${description.length} characters`);
      } else {
        assert.ok(description.length >= 40 && description.length <= 110, `${file}: description ${description.length} characters`);
      }
      // the site's name drops from a long English title; a headline longer than that is the page's own
      if (language === "en") assert.ok(title.length <= 65 || !/Teachometry/u.test(title) && title.length <= 70, `${file}: title ${title.length} characters`);
    }
  }
});

test("the sitemap dates every essay, Archive record and the Charter, and lists no template route", async () => {
  const sitemap = await readFile(join(spectrum, "sitemap.xml"), "utf8");
  const dated = (route: string): string | undefined => new RegExp(`<loc>${SITE_URL}/${route}</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})</lastmod>`, "u").exec(sitemap)?.[1];
  for (const route of ["archive/", "archive/all/", "archive/questions/", "archive/research-001/", "archive/thought-001/", "zh-cn/archive/research-001/", "charter/", "zh-cn/charter/", "blog/", "blog/why-teaching-does-not-scale/", "blog/minimal-cognitive-steps/", "zh-cn/blog/minimal-cognitive-steps/"]) {
    assert.ok(dated(route), `no lastmod for ${route}`);
  }
  assert.equal(dated("charter/"), "2026-12-01");
  assert.doesNotMatch(sitemap, /\[/u);
  assert.equal((sitemap.match(/<lastmod>/gu) ?? []).length, (sitemap.match(/<url>/gu) ?? []).length - (sitemap.match(/<url>\s*<loc>[^<]*<\/loc>\s*<xhtml/gu) ?? []).length);
});

test("every public Archive record is an Article with its dates, part of the Archive, with a previous or next record", async () => {
  for (const id of ["research-001", "research-003", "research-004", "research-005", "thought-001"]) {
    for (const prefix of ["", "zh-cn/"]) {
      const html = await page(`${prefix}archive/${id}/index.html`);
      assert.match(html, /<meta property="og:type" content="article">/u, id);
      assert.match(html, /<meta property="article:published_time" content="\d{4}-\d{2}-\d{2}">/u, id);
      assert.match(html, /<meta property="article:modified_time" content="\d{4}-\d{2}-\d{2}">/u, id);
      const article = [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/gu)].map((match) => JSON.parse(match[1] ?? "{}") as Record<string, unknown>).find((data) => data["@type"] === "Article");
      assert.ok(article, `${prefix}${id} has no Article data`);
      assert.match(String(article.datePublished), /^\d{4}-\d{2}-\d{2}$/u);
      assert.ok(String(article.dateModified) >= String(article.datePublished));
      assert.match(JSON.stringify(article.isPartOf), /CollectionPage/u);
      assert.match(html, /class="wrap essay-nav ax-pager"[\s\S]*?(class="prev"|class="next")/u, `${id} has no previous/next record`);
      assert.match(metaOf(html, "og:image") ?? "", new RegExp(`archive-${id}-${prefix ? "zh" : "en"}\\.jpg$`, "u"));
    }
  }
  const home = await page("archive/index.html");
  const collection = [...home.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/gu)].map((match) => JSON.parse(match[1] ?? "{}") as Record<string, unknown>).find((data) => data["@type"] === "CollectionPage");
  assert.ok(collection);
  assert.ok(((collection.mainEntity as { numberOfItems: number }).numberOfItems) >= 18);
  const charter = await page("charter/index.html");
  assert.match(charter, /"@type":"CreativeWork"[^<]*"datePublished":"2026-12-01"/u);
});

test("the Essays are called Essays / 札记, and Chinese dates take one form", async () => {
  for (const [file, html] of await pagesIn("en")) {
    const text = textOf(html, "en");
    assert.doesNotMatch(text, /The journal\b|Teachometry Blog|Journal premise/u, file);
    assert.doesNotMatch(/<title>[^<]*<\/title>/u.exec(html)?.[0] ?? "", /— Teachometry Blog/u, file);
  }
  for (const [file, html] of await pagesIn("zh")) {
    const text = textOf(html, "zh");
    assert.doesNotMatch(text, /期刊前提|\d+ ?篇文章|— Teachometry 博客/u, file);
    assert.doesNotMatch(text, /\d{4}年\d{1,2}月\d{1,2}日/u, `${file}: a date without spaces`);
  }
});

test("English pages use US spelling (the Charter, Archive record text and cited titles aside)", async () => {
  const british = /\b(behaviour\w*|organis(?:e|ed|es|ing|ation|ations)|catalogue|colour\w*|recognis\w+|analys(?:e|ed|ing)|realis(?:e|ed|es|ing|ation)|judgement\w*|labelled|labelling|licence|maths|favourite|programme|practis\w+|memoris\w+|standardis\w+|personalis\w+)\b/iu;
  for (const [file, html] of await pagesIn("en")) {
    if (file.startsWith("charter/") || file.startsWith("archive/")) continue;
    // a source list keeps the titles as their authors wrote them
    const text = textOf(html.replace(/<(ol|ul) class="[^"]*(?:sources|refs|src-list)[^"]*"[\s\S]*?<\/\1>/gu, "").replace(/<section[^>]*id="sources"[\s\S]*?<\/section>/gu, ""), "en");
    const found = british.exec(text.replace(/International Labour Organization/gu, ""))?.[0];
    assert.equal(found, undefined, `${file}: ${found}`);
  }
});

test("every page asks to stay light, and the language button's name begins with what it shows", async () => {
  for (const language of ["en", "zh"] as const) {
    for (const [file, html] of await pagesIn(language)) {
      if (!html.includes("<main")) continue;
      assert.match(html, /<meta name="color-scheme" content="only light">/u, file);
      const button = /<button class="lang"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/button>/u.exec(html);
      if (button === null) continue;
      // its 中 is a drawing (one character would fetch a Chinese font on every English page)
      const shown = stripTags((button[2] ?? "").replace(/<svg\b[\s\S]*?<\/svg>/u, "中"), "").replace(/\s+/gu, "");
      assert.match(shown, /^中\/EN$/u, file);
      assert.ok((button[1] ?? "").replace(/\s+/gu, "").startsWith(shown), `${file}: "${button[1]}" does not start with "${shown}"`);
    }
  }
});

// The tool's page keeps one script file per line, on the website too: its scripts are read as lines, and a script file
// named anywhere else fails the test.
const SCRIPT_OPEN = '<script src="';
const SCRIPT_CLOSE = '"></script>';
function scriptSources(html: string, file: string): string[] {
  const lines = html.split("\n").map((line) => line.trim()).filter((line) => line.startsWith(SCRIPT_OPEN) && line.endsWith(SCRIPT_CLOSE));
  assert.equal(lines.length, html.split(SCRIPT_OPEN).length - 1, `${file}: a script file not named on a line of its own`);
  return lines.map((line) => line.slice(SCRIPT_OPEN.length, -SCRIPT_CLOSE.length));
}

test("the Observatory: a page about it, and the tool itself on the synthetic sample, which may connect nowhere", async () => {
  const tool = join(process.cwd(), "tools", "premium-dashboard");
  const toolScripts = scriptSources(await readFile(join(tool, "index.html"), "utf8"), "tools/premium-dashboard/index.html")
    .filter((src) => !src.startsWith("sample/"));
  for (const file of ["observatory/try/index.html", "zh-cn/observatory/try/index.html"]) {
    const html = await page(file);
    assert.match(html, /<meta name="observatory-mode" content="demo">/u, file);
    assert.match(html, /<meta name="robots" content="noindex/u, file);
    assert.doesNotMatch(html, /prefers-color-scheme|data-theme="dark"/u, `${file}: the site is light only`);
    // the tool's own scripts, in its order, copied unchanged; the samples load after the first paint
    const scripts = scriptSources(html, file).map((src) => posix.normalize(posix.join(posix.dirname(file), src)));
    // after them one script of the site: the first visit's three notes
    assert.equal(scripts.pop(), "observatory-guide.js", file);
    assert.deepEqual(scripts, toolScripts.map((src) => `observatory/try/${src}`), file);
    for (const script of scripts) {
      assert.equal(await page(script), await readFile(join(tool, script.slice("observatory/try/".length)), "utf8"), script);
    }
    // named before the first of them, with the samples: the policy's meta tag stops the browser from looking ahead, and
    // forty scripts one after the other leave the paper empty for seconds
    const raw = await served(file);
    const named = [...raw.slice(0, raw.indexOf("<script src=")).matchAll(/<link rel="preload" as="script"(?: fetchpriority="low")? href="([^"]+)">/gu)]
      .map(([, href]) => posix.normalize(posix.join(posix.dirname(file), href!)));
    assert.deepEqual(named, [...scripts, "observatory-guide.js", ...["sample-data", "instruments-sample", "workbench-sample"].map((name) => `observatory/try/sample/${name}.js`)], file);
  }
  assert.doesNotMatch(await page("observatory-guide.js"), /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import)\b/u, "the notes connect nowhere either");
  for (const sample of ["sample-data.js", "instruments-sample.js", "workbench-sample.js"]) {
    assert.equal(await page(`observatory/try/sample/${sample}`), await readFile(join(tool, "sample", sample), "utf8"), sample);
  }
  // the tool's look travels with it: its stylesheet and every picture and typeface that names, not the scripts that render them
  const look = await readFile(join(tool, "look", "look.css"), "utf8");
  assert.equal(await page("observatory/try/look/look.css"), look);
  for (const [, address] of look.matchAll(/url\("?([^")]+)"?\)/gu)) {
    if (!address!.startsWith("data:")) assert.ok(await isFile(join(spectrum, "observatory/try/look", address!)), address);
  }
  assert.ok(!(await isFile(join(spectrum, "observatory/try/look/render/specimen.py"))), "the render scripts stay in the repository");
  assert.ok(!(await isFile(join(spectrum, "observatory/try/sample/quota-sample.js"))), "no quota sample: it is about one person's balances");
  // the page about it is indexed and leads to the tool; the tool is not
  const about = await page("observatory/index.html");
  assert.match(about, /<a class="cta cta-ink" href="try\/#overview">/u);
  assert.match(about, /<script src="try\/look\/glass\.js"/u, "it draws its plants with the tool's own flowers");
  assert.match(await page("zh-cn/observatory/index.html"), /<a class="cta cta-ink" href="try\/#overview">/u);
  const search = JSON.parse(await page("search-en.json")) as { pages: { u: string }[] };
  assert.ok(search.pages.some((entry) => entry.u === "observatory/"));
  assert.ok(!search.pages.some((entry) => entry.u.startsWith("observatory/try")));
  // every page's footer leads to it
  assert.match(await page("index.html"), /<a href="observatory\/"><span class="en">Observatory<\/span><\/a>/u);
  assert.match(await page("zh-cn/run/index.html"), /<a href="\.\.\/observatory\/"><span class="zh" lang="zh-CN">观测台<\/span><\/a>/u);
});

test("every command on the Run page starts a program a clone has, in any shell", async () => {
  const scripts = (JSON.parse(await readFile("package.json", "utf8")) as { scripts: Record<string, string> }).scripts;
  for (const file of ["run/index.html", "zh-cn/run/index.html"]) {
    const sheets = [...(await page(file)).matchAll(/<ol>.*?<\/ol>/gsu)].map(([sheet]) => sheet).join("");
    const lines = [...sheets.matchAll(/<pre[^>]*><code[^>]*>(.*?)<\/code><\/pre>/gsu)].flatMap(([, code = ""]) => code.split(/<[^>]*>/u).join("").split("\n")).filter((line) => line.trim());
    assert.ok(lines.length >= 15, `${file}: ${lines.length} commands`);
    for (const line of lines) {
      const [program, first = "", second = ""] = line.split(" ");
      assert.doesNotMatch(line, /^\s|\\$|\s--\s|&lt;/u, `${file}: "${line}" stands on one line, passes no bare "--" and holds no "<" a shell would read`);
      if (program === "npm") assert.ok(first === "ci" || second in scripts, `${file}: ${line}`);
      else if (program === "node") assert.ok(await isFile(first), `${file}: ${line}`);
      else if (program === "python") assert.ok(await isFile(first), `${file}: ${line}`);
      else assert.ok(program === "git" || program === "cd", `${file}: ${line}`);
    }
  }
});

test("the committed Observatory pages are what the generator writes from the tool's own page", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [join(PROTOTYPE, "tools", "build-observatory.mjs"), "--check"], { cwd: process.cwd() });
  assert.match(stdout, /up to date/u);
});

// ------------------------------------------------------------ how the pages are delivered

test("a page carries its own stylesheets; the fonts' sheet stays apart and is switched on after the first paint", async () => {
  for (const file of ["index.html", "zh-cn/index.html", "methodology/index.html", "zh-cn/data/cases/index.html", "archive/index.html", "404.html", "zh-cn/404.html"]) {
    const html = await served(file);
    const source = await readFile(join(PROTOTYPE, file.replace(/^zh-cn\//u, "")), "utf8");
    // one element for each sheet the source names, in its order: a rule left open in one cannot run on into the next
    const named = [...source.matchAll(/^<link rel="stylesheet" href="([^"]+\.css)">$/gmu)].map((match) => posix.basename(match[1] ?? ""));
    const own = [...html.matchAll(/<style data-sheet>([\s\S]*?)<\/style>/gu)].map((match) => match[1] ?? "");
    assert.ok(named.length > 0 && !named.includes("fonts.css"), file);
    assert.equal(own.length, named.length, file);
    // on paper the foot of each sheet names the page's own address (the 404 page has none, it is served anywhere)
    const foot = (css: string): string | undefined => /@bottom-left\s*\{\s*content:\s*"([^"]*)"/u.exec(css)?.[1];
    const address = file.endsWith("404.html") ? "teachometry.com/" : `${SITE_URL}/${file}`.replace(/^https:\/\//u, "").replace(/index\.html$/u, "");
    assert.equal(foot(own[named.indexOf("spectrum.css")] ?? ""), address, file);
    for (const [index, name] of named.entries()) {
      const plain = (css: string): string => css.replace(/url\([^)]*\)/gu, "url()").replace(/(@bottom-left\s*\{\s*content:\s*)"[^"]*"/u, "$1\"\"").trim();
      assert.equal(plain(own[index] ?? ""), plain(await served(name)), `${file}: ${name}`);
    }
    // what is left as a file is only wanted later, or by a reader without scripts
    const rest = html.replace(/<noscript>[\s\S]*?<\/noscript>/gu, "");
    assert.deepEqual([...rest.matchAll(/<link rel="stylesheet"[^>]*>/gu)].filter((match) => !/media="print" data-fonts/u.test(match[0])), [], file);
    // every picture a sheet names is found from the page, at whatever depth it stands
    for (const [, address = ""] of own.join("").matchAll(/url\(["']?([^"')]+)["']?\)/gu)) {
      if (/^(?:data:|#|%23)/u.test(address)) continue;
      const path = address.replace(/\?.*$/u, "");
      const target = path.startsWith("/") ? path.slice(BASE.length + 1) : posix.normalize(posix.join(posix.dirname(file), path));
      assert.ok(await isFile(join(spectrum, target)), `${file}: ${address}`);
    }
  }
  assert.doesNotMatch(await served("observatory/try/index.html"), /<style data-sheet>/u, "the tool's page keeps the tool's look as the tool has it");
});

test("a page names its scripts in its head, in their order, so that they come together", async () => {
  for (const file of await htmlFiles(spectrum)) {
    const html = await served(file);
    if (!html.includes("</head>") || CLOSED_PAGES.test(file)) continue;
    const ahead = [...html.matchAll(/<link rel="preload" as="script" fetchpriority="low" href="([^"]+)">/gu)].map((match) => match[1]);
    assert.deepEqual(ahead, [...html.matchAll(/<script src="([^"]+)">/gu)].map((match) => match[1]), file);
  }
});

test("each Chinese page fetches font files cut to its own characters", async () => {
  const plan = JSON.parse(await readFile(join(PROTOTYPE, "tools", "font-pages.json"), "utf8")) as { files: Record<string, { family: string; weight: number; text: string }>; pages: Record<string, string[]>; system: Record<string, string> };
  const pages = (await htmlFiles(spectrum)).filter((file) => file.startsWith("zh-cn/") && !CLOSED_PAGES.test(file));
  const totals: number[] = [];
  let whole = 0;
  // the script that adds the whole faces names their sheet itself
  assert.ok((await served("spectrum.js")).includes(`"${SHARD_SHEET}"`) && await isFile(join(spectrum, SHARD_SHEET)));
  for (const file of pages) {
    const html = await served(file);
    if (html.includes('http-equiv="refresh"') || file.endsWith("404.html")) continue;
    const link = /<link rel="stylesheet" href="([^"?]+)(?:\?v=[0-9a-f]{10})?" media="print" data-fonts( data-more)?>/u.exec(html);
    assert.ok(link, `${file}: no fonts`);
    const sheet = posix.normalize(posix.join(posix.dirname(file), link[1] ?? ""));
    // a page whose text is newer than its files asks for the whole faces, as every page did before
    if (sheet === "fonts.css") { whole += 1; continue; }
    assert.ok(link[2], `${file}: the whole faces follow for words that come up later`);
    const css = await page(sheet);
    assert.doesNotMatch(css, /\/noto-(?:serif|sans)-sc(?:-\d\d)?\.woff2/u, `${file}: a whole Chinese face in its first sheet`);
    const files = plan.pages[file] ?? [];
    let total = 0;
    for (const name of files) {
      assert.ok(css.includes(`../assets/fonts/pages/${name}.woff2`), `${file}: ${name} is not in ${sheet}`);
      total += (await stat(join(spectrum, "assets/fonts/pages", `${name}.woff2`))).size;
    }
    totals.push(total / 1024);
    // the browser takes the nearest weight of a family, whatever it holds: a weight this page does not show is named too, with no character
    for (const family of new Set(files.map((name) => plan.files[name]?.family ?? ""))) {
      const known = new Set(Object.values(plan.files).filter((entry) => entry.family === family).map((entry) => entry.weight));
      const listed = new Set([...css.matchAll(new RegExp(`font-family:"${family} Page";font-style:normal;font-weight:(\\d+)`, "gu"))].map((match) => Number(match[1])));
      assert.deepEqual([...listed].sort(), [...known].sort(), `${file}: ${family}`);
      // Safari counts ch by the "0" of the first family, so each weight also names the shared file that has the digits
      const digits = `${family.toLowerCase().replaceAll(" ", "-")}-base.woff2`;
      for (const weight of known) assert.match(css, new RegExp(`font-family:"${family} Page";font-style:normal;font-weight:${weight};font-display:swap;src:url\\(\\.\\./assets/fonts/${digits}[^}]*unicode-range:U\\+0\\}`, "u"), `${file}: ${family} ${weight} has no digits to measure by`);
    }
  }
  assert.ok(whole <= pages.length / 10, `${whole} of ${pages.length} pages load the whole faces: run tools/measure-fonts.mjs and tools/build-fonts.py --pages (README, "Fonts and speed")`);
  const median = totals.sort((a, b) => a - b)[Math.floor(totals.length / 2)] ?? Infinity;
  assert.ok(median < 180, `the median Chinese page fetches ${Math.round(median)} KiB of Chinese`);
  assert.ok((totals.at(-1) ?? Infinity) < 340, `the heaviest fetches ${Math.round(totals.at(-1) ?? 0)} KiB`);
});

test("page fonts: a page's own files come first, and a page with a new character keeps the whole faces", () => {
  assert.equal(withPageFamilies('a{font-family:"Newsreader","Noto Serif SC","Songti SC"}'), 'a{font-family:"Newsreader","Noto Serif SC Page", "Noto Serif SC","Songti SC"}');
  const css = [
    '@font-face{font-family: "Newsreader";src: url(assets/fonts/newsreader.woff2) format("woff2");unicode-range: U+0000-00FF}',
    '@font-face{font-family: "Noto Serif SC";src: url(assets/fonts/noto-serif-sc-core.woff2) format("woff2");unicode-range: U+4E2D}',
    '@font-face{font-family: "Noto Serif SC";src: url(assets/fonts/noto-serif-sc-base.woff2) format("woff2");unicode-range: U+20-7E}',
    '@font-face{font-family: "Noto Serif SC";src: url(assets/fonts/noto-serif-sc-01.woff2) format("woff2");unicode-range: U+4E00-9FFF}',
  ].join("\n");
  const fonts = new PageFonts(css, {
    files: { "serif-400-a": { family: "Noto Serif SC", weight: 400, text: "一二教" }, "serif-600-b": { family: "Noto Serif SC", weight: 600, text: "学" } },
    pages: { "zh-cn/a/index.html": ["serif-400-a"] },
    system: { "zh-cn/a/index.html": "宁" },
  });
  const source = (text: string): string => `<head><link rel="stylesheet" href="../../fonts.css" media="print" data-fonts></head><p>${text}</p>`;
  assert.equal(fonts.apply(source("教一，中宁"), "zh-cn/a/index.html"), source("教一，中宁").replace("../../fonts.css", "../../fonts/zh-cn.a.css").replace("data-fonts", "data-fonts data-more"));
  const sheet = fonts.sheets.get("fonts/zh-cn.a.css") ?? "";
  assert.match(sheet, /url\(\.\.\/assets\/fonts\/pages\/serif-400-a\.woff2\) format\("woff2"\);unicode-range:U\+4E00,U\+4E8C,U\+6559/u);
  assert.match(sheet, /font-weight:600;[^}]*unicode-range:U\+0\}/u, "the weight the page does not show");
  assert.match(sheet, /noto-serif-sc-core/u);
  assert.doesNotMatch(sheet, /noto-serif-sc-01/u);
  assert.match(fonts.sheets.get("fonts-more.css") ?? "", /noto-serif-sc-01/u);
  assert.equal(fonts.apply(source("教育"), "zh-cn/a/index.html"), source("教育"), "育 is in none of the page's files");
  assert.deepEqual(fonts.stale, ["zh-cn/a/index.html"]);
  assert.match(fonts.apply(source("Teaching"), "b/index.html"), /href="\.\.\/fonts\/latin\.css" media="print" data-fonts>/u);
});

test("every file a page names carries the version of its content, so a kept copy is never out of date", async () => {
  const versions = new Map<string, string>();
  const versionOf = async (file: string): Promise<string> => {
    const known = versions.get(file) ?? createHash("sha256").update(await readFile(join(spectrum, file))).digest("hex").slice(0, 10);
    versions.set(file, known);
    return known;
  };
  let checked = 0;
  for (const file of await htmlFiles(spectrum)) {
    if (CLOSED_PAGES.test(file) || file.startsWith("spectrum/")) continue;
    const html = await served(file);
    for (const [, address = "", version] of html.matchAll(/(?:\s(?:src|href|poster|srcset|imagesrcset|data-[a-z-]+)="|,\s*|url\(["']?)([^"'()\s,?]+\.(?:css|js|svg|png|jpe?g|webp|woff2))(?:\?v=([0-9a-f]+))?(?=["')\s])/gu)) {
      if (/^[a-z]+:/iu.test(address)) continue;
      const target = address.startsWith("/") ? address.slice(BASE.length + 1) : posix.normalize(posix.join(posix.dirname(file), address));
      if (version === undefined) continue;
      assert.equal(version, await versionOf(target), `${file}: ${address}`);
      checked += 1;
    }
    // scripts, sheets and the pictures of an img always carry one; a film is asked for in pieces, which a kept copy cannot answer
    for (const [tag, address = ""] of html.matchAll(/<(?:script|img|source|link rel="stylesheet")\b[^>]*?\s(?:src|href)="([^"]+)"[^>]*>/gu)) {
      if (/^(?:https?:|data:)/u.test(address) || /gem-\d-turn|\/observatory\/try\/|try\/look\/|\.(?:webm|mp4)$/u.test(address)) continue;
      assert.match(address, /\?v=[0-9a-f]{10}$/u, `${file}: ${tag.slice(0, 160)}`);
    }
    // the folder of a moving picture is read off its first frame, and the tab's icons keep one address for good
    assert.doesNotMatch(html, /\sdata-(?:scrub|scrub-l|wax|knob)="[^"]*\?/u, file);
    assert.doesNotMatch(html, /favicon[^"]*\?v=/u, file);
  }
  assert.ok(checked > 5000, `${checked} addresses checked`);
  for (const sheet of ["spectrum.css", "home.css", "fonts.css", "fonts-more.css", "fonts/zh-cn.css"]) {
    for (const [, address = "", version] of (await served(sheet)).matchAll(/url\(["']?([^"')?]+\.(?:webp|png|svg|jpe?g|woff2))(?:\?v=([0-9a-f]+))?["']?\)/gu)) {
      if (/gem-\d-turn/u.test(address)) continue;   // home.js fetches these ahead under their plain names
      assert.equal(version, await versionOf(posix.normalize(posix.join(posix.dirname(sheet), address))), `${sheet}: ${address}`);
    }
  }
  // a picture has one address, in the page and in the sitemap
  const sitemap = await served("sitemap.xml");
  const listed = [...sitemap.matchAll(/<image:loc>https:\/\/example\.org\/tb\/([^<?]+)(?:\?v=([0-9a-f]+))?<\/image:loc>/gu)];
  assert.ok(listed.length > 50);
  for (const [, file = "", version] of listed) assert.equal(version, await versionOf(file), `sitemap: ${file}`);
});

test("links open ahead of the click: a page out of sight for a mouse, its text alone for a finger, the tool page never run", () => {
  for (const [base, root] of [["/tb", "/tb/"], ["", "/"], [undefined, "/"]] as const) {
    const block = /^<script type="speculationrules">(.*)<\/script>$/u.exec(prefetchRules(base));
    const rules = JSON.parse(block?.[1] ?? "{}") as Record<string, { where: { and: Record<string, unknown>[] }; eagerness: string }[]>;
    assert.deepEqual(Object.keys(rules), ["prefetch", "prerender"]);
    const pages = [{ href_matches: [root, `${root}*/`] }, { not: { selector_matches: "[rel~=nofollow], [download]" } }];
    // "moderate": only once the reader rests on a link or presses it
    assert.deepEqual(rules["prefetch"], [{ where: { and: pages }, eagerness: "moderate" }]);
    assert.deepEqual(rules["prerender"], [{ where: { and: [...pages, { selector_matches: "html[data-hover] a" }, { not: { href_matches: `${root}*observatory/try/` } }] }, eagerness: "moderate" }]);
  }
});

test("each reel is made from the frames that are in its folder now", async () => {
  // a browser that cannot play a reel shows the folder, so the two must be the same picture (tools/build-reels.py)
  const record = JSON.parse(await readFile(join(PROTOTYPE, "tools", "reels.json"), "utf8")) as Record<string, { frames: number; per: number; source: string }>;
  assert.ok(Object.keys(record).length >= 8);
  for (const [name, { frames, per, source }] of Object.entries(record)) {
    const folder = join(PROTOTYPE, "assets", name);
    const files = await readdir(folder);
    const pictures = files.filter((file) => /^(?:K_\d+|\d{2,3})\.webp$/u.test(file)).sort();
    assert.equal(pictures.length, frames, name);
    const digest = createHash("sha256");
    for (const file of pictures) digest.update(await readFile(join(folder, file)));
    assert.equal(digest.digest("hex").slice(0, 16), source, `${name}: run python3 website/prototypes/spectrum/tools/build-reels.py ${name}`);
    const reels = files.filter((file) => file.endsWith(".ivf")).sort();
    assert.deepEqual(reels, Array.from({ length: Math.ceil(frames / per) }, (_, index) => `reel-${String(index).padStart(2, "0")}.ivf`), name);
    for (const [index, file] of reels.entries()) {
      const head = await readFile(join(folder, file));
      assert.equal(head.toString("latin1", 0, 4) + head.toString("latin1", 8, 12), "DKIFAV01", `${name}/${file}`);
      assert.equal(head.readUInt32LE(24), Math.min(per, frames - index * per), `${name}/${file}: frames`);
      assert.equal(head.readUInt32LE(28), index * per, `${name}/${file}: first frame`);
      assert.ok(await isFile(join(spectrum, "assets", name, file)), `${name}/${file} is published`);
    }
  }
});

test("sw.js keeps versioned files only, checks what it keeps, and never answers a page", async () => {
  const body = "body{}", version = createHash("sha256").update(body).digest("hex").slice(0, 10);
  const store = new Map<string, Response>();
  const cache = {
    match: async (url: string) => store.get(url)?.clone(),
    put: async (url: string, response: Response) => { store.set(url, response); },
    delete: async (url: string, options?: { ignoreSearch?: boolean }) => {
      const plain = (address: string): string => (options?.ignoreSearch ? address.replace(/\?.*$/u, "") : address);
      return [...store.keys()].filter((key) => plain(key) === plain(url)).map((key) => store.delete(key)).length > 0;
    },
    keys: async () => [...store.keys()],
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const asked: string[] = [];
  let answer = body;
  const self = { addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener), skipWaiting: () => undefined, clients: { claim: async () => undefined } };
  const fetchFile = async (request: Request): Promise<Response> => { asked.push(request.url); return new Response(answer); };
  runInNewContext(await served("sw.js"), { self, caches: { open: async () => cache }, fetch: fetchFile, crypto: globalThis.crypto, URL, Uint8Array, Promise, location: { origin: "https://example.org" } });
  assert.deepEqual([...listeners.keys()].sort(), ["activate", "fetch", "install"], "it takes no messages");

  const ask = async (url: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}): Promise<string | undefined> => {
    let answered: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    listeners.get("fetch")?.({ request: { url, method: init.method ?? "GET", mode: init.mode ?? "no-cors", headers: new Headers(init.headers) }, respondWith: (value: Promise<Response>) => { answered = value; }, waitUntil: (value: Promise<unknown>) => { waits.push(value); } });
    const text = answered === undefined ? undefined : await (await answered).text();
    await Promise.all(waits);
    return text;
  };
  const file = `https://example.org/tb/a.css?v=${version}`;
  assert.equal(await ask(file), body);
  assert.equal(await ask(file), body);
  assert.deepEqual(asked, [file], "the second time it is not asked for");
  // pages, files without a version, other sites, pieces of a film: all left to the browser
  for (const [url, init] of [["https://example.org/tb/", { mode: "navigate" }], [file, { mode: "navigate" }], ["https://example.org/tb/a.css", {}], ["https://example.org/tb/a.css?v=12", {}], [`https://elsewhere.example/a.css?v=${version}`, {}], [file, { method: "POST" }], [file, { headers: { range: "bytes=0-1" } }]] as const) {
    assert.equal(await ask(url, init), undefined, `${url} ${JSON.stringify(init)}`);
  }
  // the version after it replaces it; a file that is not what its version says is handed on and not kept
  answer = "body{color:red}";
  const later = `https://example.org/tb/a.css?v=${createHash("sha256").update(answer).digest("hex").slice(0, 10)}`;
  assert.equal(await ask("https://example.org/tb/a.css?v=0123456789"), answer);
  assert.deepEqual([...store.keys()], [file]);
  assert.equal(await ask(later), answer);
  assert.deepEqual([...store.keys()], [later]);
});

test("a large window sets the page larger: measures count in the root's size, queries and hairlines do not", () => {
  assert.equal(
    scaleWithWindow(".a{padding:24px 1px;margin:-8px}@media (max-width: 860px){.a{width:calc(100% - 40px)}}"),
    ".a{padding:1.5rem 1px;margin:-.5rem}@media (max-width: 860px){.a{width:calc(100% - 2.5rem)}}",
  );
  // a picture says so too, so that the sharper file is asked for; an icon's size and a query stay
  assert.equal(
    sizesWithWindow('<img sizes="(max-width: 640px) 40vw, 260px"><link sizes="32x32">'),
    '<img sizes="(max-width: 640px) 40vw, max(260px, 130px + 8.125vw)"><link sizes="32x32">',
  );
});

test("browsers that do not know svh get the same measures in vh, and only they", async () => {
  assert.equal(
    withOlderWindowHeight(".a{color:red;height:min(100svh,70vw);--top:calc(2svh + 4px)}.b{height:50vh}"),
    ".a{color:red;height:min(100svh,70vw);--top:calc(2svh + 4px)}@supports not (height:1svh){.a{height:min(100vh,70vw);--top:calc(2vh + 4px)}}.b{height:50vh}",
  );
  // inside a query the twin stays inside it, and a picture's address is no measure
  assert.equal(
    withOlderWindowHeight('@media (max-width:4px){.a{height:9svh}.b{background:url("data:x;{}")}}'),
    '@media (max-width:4px){.a{height:9svh}@supports not (height:1svh){.a{height:9vh}}.b{background:url("data:x;{}")}}',
  );
  for (const sheet of ["home", "method", "cover-two", "about", "results"]) {
    const css = minifyCss(await readFile(`website/prototypes/spectrum/${sheet}.css`, "utf8"));
    const twins = withOlderWindowHeight(css);
    assert.equal(twins.replaceAll(/@supports not \(height:1svh\)\{[^{}]*\{[^{}]*\}\}/gu, ""), css, `${sheet}.css keeps its own rules as they are`);
    assert.ok(!/\dsvh/u.test(css) || twins.length > css.length, sheet);
  }
});

test("on a Chinese page a screen reader hears Chinese: no part, button or picture has an English name only", async () => {
  let heard = 0;
  for (const file of (await readdir(join(spectrum, "zh-cn"), { recursive: true })).filter((name) => /(?:^|[\\/])index\.html$/u.test(name))) {
    // the working screens of Observatory name their tutors, and its try page is the tool itself
    if (/^observatory[\\/]/u.test(file)) continue;
    const page = withoutScripts(await readFile(join(spectrum, "zh-cn", file), "utf8"));
    for (const [tag, name = ""] of page.matchAll(/<[a-z][^<>]*?\s(?:aria-label|alt)="([^"]*)"[^<>]*>/gu)) {
      if (!/[a-z]{2}/iu.test(name) || /\p{Script=Han}/u.test(name) || /^(?:— )?Teachometry$|^No\. \d/u.test(name)) continue;
      // home.js names these two once it has filled them
      if (/\sdata-(?:filters|shelf)[\s=>]/u.test(tag)) continue;
      assert.fail(`zh-cn/${file}: ${tag}`);
    }
    heard += 1;
  }
  assert.ok(heard > 90, String(heard));
});

test("a Chinese title of two or three parts keeps each part whole where the browser would cut through it", async () => {
  assert.equal(partsOfTitle("所有<wbr>档案，<wbr>一页看完。"), "<zh-part>所有<wbr>档案，</zh-part><zh-part>一页看完。</zh-part>");
  assert.equal(partsOfTitle("TutorBench，<em>第一台仪器。</em>"), "<zh-part>TutorBench，</zh-part><zh-part><em>第一台仪器。</em></zh-part>", "an emphasis stays inside its part");
  assert.equal(partsOfTitle('<span class="no">§5</span> <span class="zh">多一些可能，而不是多一张排行榜</span>'), '<span class="no">§5</span> <span class="zh"><zh-part>多一些可能，</zh-part><zh-part>而不是多一张排行榜</zh-part></span>', "after a section's number too");
  assert.equal(partsOfTitle("档案出错时，我们追加一条带日期的修订，并保留原来的说法。"), "<zh-part>档案出错时，</zh-part>我们追加一条带日期的修订，<zh-part>并保留原来的说法。</zh-part>", "a long part in the middle runs over the lines");
  for (const whole of ["为什么教学难以扩展", "结果，连同语境一起保留。", "一个很长很长的句子需要好几行才放得下它，可以", "一，二，三，四", "上半句，<br>下半句", "“直接告诉我答案”"]) assert.equal(partsOfTitle(whole), whole, `${whole}: left as written`);
  // Chrome breaks by phrase itself, and would not find a title's words again if they lay in two boxes
  const css = await readFile("website/prototypes/spectrum/spectrum.css", "utf8");
  assert.match(css, /@supports not \(word-break: auto-phrase\) \{ zh-part \{ display: inline-block;/u);
  assert.equal(css.match(/(?:^|[\s,{])zh-part\b/gmu)?.length, 1, "no other rule makes a box of a part");
});

test("short Chinese breaks between phrases, long Chinese does not end on a word alone, and nothing is lost", async () => {
  assert.equal(breakShortChinese("<!doctype html>\n<p>也不调用模型</p>"), "<!doctype html>\n<p>也不<wbr>调用模型</p>");
  assert.equal(breakShortChinese("<h1>模型<wbr>可以知道</h1>"), "<h1>模型<wbr>可以知道</h1>", "breaks marked by hand are kept");
  assert.match(breakShortChinese('<div class="prose"><p>能够回答问题，不等于真正促进了学习。</p></div>'), /真正<no-break>促进了学习。<\/no-break><\/p>/u);
  assert.equal(breakShortChinese('<p><a class="cta">也不调用模型</a></p>'), '<p><a class="cta">也不调用模型</a></p>', "a row of boxes gets no box more");
  assert.equal(breakShortChinese("<p><a>也不调用模型 <svg></svg></a></p>"), "<p><a>也不调用模型 <svg></svg></a></p>", "nor does a link with its icon");
  assert.equal(breakShortChinese("<pre>也不调用模型</pre><p>1 < 2</p>"), "<pre>也不调用模型</pre><p>1 < 2</p>", "code and stray signs stay as written");
  // sums, records, dates and counted things stay on one line; a line never starts with a dot
  assert.equal(
    keepTogether("<p>48 个案例 · 2026 年 12 月 7 日，2/3 + 1/3 = 1，RESEARCH-006</p>"),
    '<p>48\u00a0个案例\u00a0· 2026\u00a0年 12\u00a0月 7\u00a0日，<no-break>2/3 + 1/3 = 1</no-break>，<no-break>RESEARCH-006</no-break></p>'
      .replace("年 12", "年\u00a012").replace("月 7", "月\u00a07"),
  );
  // a model's name is one piece too, and so is a term the dictionary would split
  assert.equal(keepTogether("<p>GPT-6 Luna, GPT-6.3 Astra</p>"), "<p><no-break>GPT-6</no-break> Luna, <no-break>GPT-6.3</no-break> Astra</p>");
  assert.doesNotMatch(breakShortChinese("<p>把公分母直接告诉了学生</p>"), /公(?:<wbr>)?分<wbr>母|公<wbr>分母/u);
  // in a title a compound never ends a line on its hyphen; running text and addresses are left alone
  assert.equal(keepTogether('<h2 id="x-y">Seventy-eight replies</h2><p>Seventy-eight, state-of-the-art</p>'), '<h2 id="x-y"><no-break>Seventy-eight</no-break> replies</h2><p>Seventy-eight, state-of-the-art</p>');
  for (const file of (await htmlFiles(spectrum)).filter((name) => name.startsWith("zh-cn/"))) {
    const html = await page(file);
    assert.ok(html.startsWith("<!doctype html>\n<html "), `${file}: starts as a page does`);
    assert.equal(breakShortChinese(html).replaceAll("<wbr>", "").replaceAll(/<\/?(?:no-break|zh-part)>/gu, ""), html.replaceAll("<wbr>", "").replaceAll(/<\/?(?:no-break|zh-part)>/gu, ""), `${file}: only marks for line breaks are added`);
  }
});
