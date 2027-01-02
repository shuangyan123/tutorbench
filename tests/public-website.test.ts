import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildWebsite } from "../src/cli/website-build.js";
import {
  buildPublicBenchmarkArtifacts,
  loadTutorEvalDataset,
  parsePublicBenchmarkArtifacts,
  PUBLIC_BENCHMARK_GENERATION_TRACEABILITY_FIELDS,
  toPublicTutorEvalCase,
  type PublicBenchmarkArtifacts,
} from "../src/datasets/index.js";
import { TUTOR_EVAL_DATASET_ID, TUTOR_EVAL_EVALUATOR_VERSION } from "../src/contracts/index.js";
import {
  PUBLIC_SITE_BOTANICAL_ASSETS,
  PUBLIC_SITE_RASTER_ASSETS,
} from "../src/site/assets.js";
import { renderPage, TUTORBENCH_BRAND_ASSET_PATHS } from "../src/site/html.js";
import { SITE_ZH_CN_COPY } from "../src/site/locale-copy.js";
import { renderEditorialBotanical } from "../src/site/illustrations.js";
import { renderHomePage } from "../src/site/pages/home.js";
import { renderHeatmapPage, renderTrialDetailPage, renderTrialsPage } from "../src/site/pages/data.js";
import { renderLeaderboardPage, renderModelDetailPage, renderModelsPage } from "../src/site/pages/overview.js";
import { renderAboutPage, renderDocsPage, renderMethodologyPage, renderRunPage } from "../src/site/pages/developer.js";
import { renderCommunityPage } from "../src/site/pages/community.js";
import { renderNotFoundPage } from "../src/site/pages/not-found.js";

test("homepage derives facts and escapes case content without inventing model results", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const firstCase = artifacts.cases.cases[0];
  assert.ok(firstCase);
  const content = renderHomePage({
    ...artifacts,
    benchmark: { ...artifacts.benchmark, dataset: { ...artifacts.benchmark.dataset, version: "test-version", caseCount: 71, rubricCount: 233 } },
    cases: { ...artifacts.cases, cases: [{ ...firstCase, tutorInput: { ...firstCase.tutorInput, studentMessage: '<img src=x onerror="alert(1)">' } }] },
  }).content;
  assert.match(content, /<dd>71<\/dd>/);
  assert.match(content, /<dd>233<\/dd>/);
  assert.match(content, /<dd>test-version<\/dd>/);
  assert.ok(content.includes(`<dd>${TUTOR_EVAL_EVALUATOR_VERSION}</dd>`));
  assert.match(content, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(content, /<img src=x/);
  assert.match(content, /Not scored · no model run/);
  assert.match(content, /No model response or model score is published here/);
  assert.match(content, /Test how AI tutors/);
  assert.match(content, /Run an Evaluation/);
  assert.match(content, /diagnose concrete failures/);
});

test("run page exposes Tutor Health as the product-facing external Tutor workflow", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const page = renderRunPage(artifacts);
  assert.match(page.description, /diagnose real-world tutoring behavior/);
  assert.match(page.content, /data-run-tab="health"/);
  assert.match(page.content, /node dist\/src\/cli\/tutorbench\.js health/);
  assert.match(page.content, /productive-struggle-intervention-v0\.1/);
  assert.match(page.content, /health-report\.json/);
  assert.match(page.content, /No-Judge runs stay UNRESOLVED/);
  assert.match(page.content, /not a validated general tutor-quality or learner-outcome measure/);
});

test("locale selector reserves text and chevron space consistently", async () => {
  const styles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  assert.match(styles, /--teach-locale-control-width: 112px;/);
  assert.match(styles, /\.locale-switcher::after \{/);
  assert.match(styles, /appearance: none;/);
  assert.match(styles, /padding: 0 38px 0 12px;/);
  assert.match(styles, /font: 12px\/1\.4 var\(--teach-sans\);/);
});

test("shared public header keeps one canonical language-control geometry", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const pages = [
    renderPage(renderHomePage(artifacts)),
    renderPage(renderRunPage(artifacts)),
    renderPage(renderDocsPage(artifacts)),
  ];
  for (const html of pages) {
    assert.equal((html.match(/class="locale-switcher"/g) ?? []).length, 1);
  }
  const styles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  assert.match(styles, /\.locale-switcher select \{[\s\S]*?width: var\(--teach-locale-control-width\);[\s\S]*?height: var\(--teach-button-height\);/);
  for (const file of ["benchmark.css", "methodology.css", "results.css", "cases.css", "case-detail.css"]) {
    const pageStyles = await readFile(join(process.cwd(), "website", "src", file), "utf8");
    assert.doesNotMatch(pageStyles, /locale-switcher select/u);
  }
});

test("public footer aligns Resources beneath centered Results without duplicating contact channels", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const html = renderPage(renderHomePage(artifacts));
  const footer = html.match(/<footer class="home-footer">[\s\S]*?<\/footer>/u)?.[0];
  assert.ok(footer);
  for (const resource of ["/run/", "/models/", "/docs/", "/community/", "/contact/"]) {
    assert.match(footer, new RegExp(`href="${resource.replaceAll("/", "\\/")}"`));
  }
  assert.match(footer, /aria-label="Resources"[\s\S]*?>Documentation<[\s\S]*?>Community</u);
  assert.match(footer, /aria-label="Connect"[\s\S]*?>Contact<[\s\S]*?Project support/u);
  assert.equal((footer.match(/href="\/contact\//g) ?? []).length, 1);
  assert.doesNotMatch(footer, /x\.com|footer-social-link|@1Shuangyan36877|class="github-link"|Join the community|>Home<|>Benchmark<|>Method<|>Results<|>Cases<|>About<|>Blog</u);

  const styles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  // Results stays at the centre of the navigation (equal outer columns) and the
  // navigation at the centre of the page while both header sides have room
  // (equal flex sides). The navigation is in normal flow, so it can never sit
  // under the header tools; see scripts/website-hit-test.mjs.
  assert.match(
    styles,
    /@media \(min-width: 1024px\)[\s\S]*?\.home-header \.nav-links \{[\s\S]*?position: static;[\s\S]*?grid-template-columns: minmax\(min-content, 1fr\) auto minmax\(min-content, 1fr\);/u,
  );
  assert.match(styles, /@media \(min-width: 1024px\)[\s\S]*?\.home-header \.wordmark \{\s*flex: 1 1 0;\s*min-width: fit-content;/u);
  assert.match(styles, /@media \(min-width: 1024px\)[\s\S]*?\.home-header-tools \{\s*flex: 1 1 0;\s*min-width: fit-content;/u);
  assert.match(
    styles,
    /@media \(min-width: 1024px\)[\s\S]*?\.footer-nav-band \{[\s\S]*?left: 50%;[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);[\s\S]*?transform: translateX\(-50%\);/u,
  );
  assert.match(styles, /\.home-footer nav\.footer-column \{[\s\S]*?justify-items: center;[\s\S]*?text-align: center;/u);
  assert.doesNotMatch(styles, /--teach-chrome-(?:brand|tools|rail|left|right|column)/u);

  for (const file of ["run.css", "docs.css", "results.css", "not-found.css", "case-detail.css"]) {
    const pageStyles = await readFile(join(process.cwd(), "website", "src", file), "utf8");
    assert.doesNotMatch(pageStyles, /\.home-footer/u, `${file} must not own shared footer layout`);
  }
});

test("public navigation avoids an artificial page-entry delay and warms likely targets", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const html = renderPage(renderHomePage(artifacts));
  assert.match(html, /<script type="speculationrules">/);
  assert.match(html, /a\[href\^='\/'\]/);
  const chromeStyles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  assert.doesNotMatch(chromeStyles, /teach-page-enter/);
  const siteScript = await readFile(join(process.cwd(), "website", "src", "site.js"), "utf8");
  assert.match(siteScript, /HTMLScriptElement\.supports\("speculationrules"\)/);
  assert.match(siteScript, /a\[href\^="\/"\]/);
  assert.match(siteScript, /prefetch\.rel = "prefetch"/);
  assert.doesNotMatch(siteScript, /prefetch\.as = "document"/);
});

test("descriptive section titles keep the short section name in the breadcrumb", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const crumbs = (html: string): unknown => {
    for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gu)) {
      const data = JSON.parse(match[1] ?? "null") as { "@type"?: string; itemListElement?: { name: string }[] };
      if (data["@type"] === "BreadcrumbList") return data.itemListElement?.map((item) => item.name);
    }
    return undefined;
  };
  for (const [locale, title, crumb] of [
    ["en", "How we evaluate AI tutors — Teachometry", "Methodology"],
    ["zh-CN", "我们如何评测 AI Tutor — Teachometry", "方法论"],
  ] as const) {
    const html = renderPage(renderMethodologyPage(artifacts, locale), { locale, siteUrl: "https://teachometry.com" });
    assert.ok(html.includes(`<title>${title}</title>`), `${locale} title`);
    assert.deepEqual(crumbs(html), [crumb]);
  }
  const run = renderPage(renderRunPage(artifacts), { locale: "en", siteUrl: "https://teachometry.com" });
  assert.deepEqual(crumbs(run), ["Run"]);
  // a page without a short name still takes its title, as before
  const docs = renderPage(renderDocsPage(artifacts), { locale: "en", siteUrl: "https://teachometry.com" });
  assert.deepEqual(crumbs(docs), ["TutorBench Documentation"]);
});

test("site-wide locale switch renders static zh-CN pages with direct route targets", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const english = renderPage(renderHomePage(artifacts), {
    locale: "en",
    siteUrl: "https://teachometry.com",
  });
  const chinese = renderPage(renderHomePage(artifacts), {
    locale: "zh-CN",
    siteUrl: "https://teachometry.com",
  });

  assert.match(english, /Evidence before deployment/u);
  assert.doesNotMatch(english, /部署之前，先看证据/u);
  assert.match(chinese, /部署之前，先看证据/u);
  assert.match(chinese, /href="\/zh-cn\/data\//u);
  assert.match(chinese, /data-locale-en-url="\/" data-locale-zh-cn-url="\/zh-cn\//u);
  assert.match(chinese, /<link rel="canonical" href="https:\/\/teachometry\.com\/zh-cn\//u);
  assert.match(chinese, /hreflang="en" href="https:\/\/teachometry\.com\//u);
  assert.match(chinese, /hreflang="zh-Hans" href="https:\/\/teachometry\.com\/zh-cn\//u);
  assert.doesNotMatch(chinese, /locale-zh-cn\.js/u);

  const siteScript = await readFile(join(process.cwd(), "website", "src", "site.js"), "utf8");
  assert.match(siteScript, /data-locale-zh-cn-url/u);
  assert.match(siteScript, /data-locale-en-url/u);
  assert.match(siteScript, /window\.location\.assign\(targetUrl\.href\)/u);
  assert.doesNotMatch(siteScript, /function applyLocale\(/u);
  assert.doesNotMatch(siteScript, /__TEACHOMETRY_ZH_CN_COPY__/u);
  assert.doesNotMatch(siteScript, /MutationObserver/u);

  const copyCatalog = await readFile(join(process.cwd(), "src", "site", "locale-copy.ts"), "utf8");
  for (const source of [
    "Evidence before deployment",
    "Teachometry turns authored learning situations into reproducible Tutor Health evaluations",
    "The Teachometry benchmark",
    "Questions, collaboration,",
    "This trail doesn’t lead to a public artifact.",
  ]) {
    assert.ok(copyCatalog.includes(source), `missing zh-CN public copy for: ${source}`);
  }
});

test("locale switching avoids runtime DOM translation and obsolete transition layers", async () => {
  const siteScript = await readFile(join(process.cwd(), "website", "src", "site.js"), "utf8");
  const styles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  assert.match(siteScript, /targetUrl\.search = window\.location\.search/u);
  assert.match(siteScript, /targetUrl\.hash = window\.location\.hash/u);
  assert.match(siteScript, /window\.location\.assign/u);
  assert.doesNotMatch(siteScript, /document\.startViewTransition/u);
  assert.doesNotMatch(siteScript, /activeLocaleTransition/u);
  assert.doesNotMatch(siteScript, /site-locale-change/u);
  assert.doesNotMatch(siteScript, /applySiteCopyLocale/u);
  assert.doesNotMatch(styles, /data-locale-transition/u);
  assert.doesNotMatch(styles, /teach-locale-focus-in/u);
  assert.doesNotMatch(styles, /view-transition-name: teach-locale/u);
});

test("zh-CN copy catalog covers every major public surface and all published essays", () => {
  const requiredCopy: Readonly<Record<string, string>> = {
    "Evidence before deployment": "部署之前，先看证据",
    "The Teachometry benchmark": "Teachometry 基准",
    "Our methodology": "我们的方法论",
    "Public benchmark results": "公开基准结果",
    "Case library": "案例库",
    "Run · Get started": "运行 · 开始使用",
    "Documentation": "文档",
    "About Teachometry": "关于 Teachometry",
    "Current model-publication status": "当前模型发布状态",
    "Public channels": "公开渠道",
    "This trail doesn’t lead to a public artifact.": "这条路径没有通向公开产物。",
    "When Learning Starts to Feel Like Failure": "当学习开始让人感到失败",
    "The Classroom Does Not Need 30 Robots": "课堂不需要 30 个机器人",
    "Why Teaching Does Not Scale": "为什么教学难以扩展",
    "Teaching and Supervision Are Different Jobs": "教学与监督是两份不同的工作",
  };
  for (const [source, translation] of Object.entries(requiredCopy)) {
    assert.equal(SITE_ZH_CN_COPY[source], translation, `missing or changed zh-CN copy for: ${source}`);
  }

  for (const metadataSource of [
    "TutorBench by Teachometry — AI Tutor Evaluation",
    "Benchmark — Teachometry",
    "How we evaluate AI tutors — Teachometry",
    "Results — Teachometry",
    "AI tutoring cases — Teachometry",
    "Run TutorBench locally — Teachometry",
    "TutorBench Documentation — Teachometry",
    "About Teachometry: measuring how AI teaches",
    "Models — Teachometry",
    "Essays — Teachometry",
    "Contact — Teachometry",
    "Page not found — Teachometry",
    "When Learning Starts to Feel Like Failure — Teachometry",
    "The Classroom Does Not Need 30 Robots — Teachometry",
    "Why Teaching Does Not Scale — Teachometry",
    "Teaching and Supervision Are Different Jobs — Teachometry",
  ]) {
    assert.ok(SITE_ZH_CN_COPY[metadataSource], `missing localized page metadata: ${metadataSource}`);
  }
});

test("dynamic UI reads the locale from the static document after navigation", async () => {
  const siteScript = await readFile(join(process.cwd(), "website", "src", "site.js"), "utf8");
  assert.match(siteScript, /document\.documentElement\.dataset\.uiLocale === "zh-CN"/u);
  assert.match(siteScript, /activeSiteLocale === "zh-CN"[\s\S]*?上一页/u);
  assert.match(siteScript, /activeSiteLocale === "zh-CN"[\s\S]*?案例 \$\{active \+ 1\}/u);
  assert.doesNotMatch(siteScript, /new CustomEvent\("site-locale-change"/u);
  assert.doesNotMatch(siteScript, /meta\[property="og:title"\]/u);
  assert.doesNotMatch(siteScript, /ogLocale\.setAttribute/u);
});

test("shared public header is consistent, localized, and exposes language controls", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const chromeStyles = await readFile(join(process.cwd(), "website", "src", "teachometry.css"), "utf8");
  const compactHeaderStart = chromeStyles.indexOf("@media (width < 1024px)");
  const pageResponsiveStart = chromeStyles.indexOf("@media (max-width: 900px)");
  assert.ok(compactHeaderStart >= 0);
  assert.ok(pageResponsiveStart > compactHeaderStart);
  const compactHeaderStyles = chromeStyles
    .slice(compactHeaderStart, pageResponsiveStart)
    .replace(/\s+/g, " ");
  const pageResponsiveStyles = chromeStyles
    .slice(pageResponsiveStart, chromeStyles.indexOf("@media (max-width: 640px)"))
    .replace(/\s+/g, " ");
  const pages = [
    renderPage(renderHomePage(artifacts), { locale: "zh-CN" }),
    renderPage(renderRunPage(artifacts), { locale: "zh-CN" }),
    renderPage(renderDocsPage(artifacts), { locale: "zh-CN" }),
  ];

  for (const html of pages) {
    assert.match(html, /<header class="site-header home-header">/);
    assert.equal((html.match(/class="nav-toggle"/g) ?? []).length, 1);
    assert.equal((html.match(/id="primary-navigation"/g) ?? []).length, 1);
    assert.match(html, /aria-expanded="false" aria-controls="primary-navigation"/);
    assert.equal((html.match(/data-locale-switcher/g) ?? []).length, 1);
    assert.match(html, /data-ui-text="homeNav"/);
    assert.match(html, /data-ui-text="benchmarkNav"/);
    assert.match(html, /data-ui-text="methodNav"/);
    assert.match(html, /data-ui-text="resultsNav"/);
    assert.match(html, /data-ui-text="casesNav"/);
    assert.match(html, /data-ui-text="aboutNav"/);
    assert.match(html, /data-ui-text="blogNav"/);
    assert.match(html, /class="nav-group nav-group-left"/);
    assert.match(html, /class="nav-center"[^>]*>[\s\S]*?data-ui-text="resultsNav"/u);
    assert.match(html, /class="nav-group nav-group-right"/);
    assert.match(html, /data-ui-text="productDescriptor"/);
    assert.match(html, /data-ui-text="getStarted"/);
    assert.match(html, /data-ui-aria-en="Primary navigation"/);
    assert.match(html, /data-ui-aria-zh-cn="主导航"/);
    assert.match(html, /data-ui-title-zh-cn="GitHub 仓库"/);
    assert.match(html, /<html lang="zh-CN" data-ui-locale="zh-CN">/);
    assert.match(html, /href="\/zh-cn\//);
    assert.match(html, /data-locale-en-url="\//);
    assert.match(html, /data-locale-zh-cn-url="\/zh-cn\//);
    assert.match(html, />首页</);
    assert.match(html, />开始使用</);
  }

  assert.ok(compactHeaderStyles.includes(".home-header-tools { display: none;"));
  assert.ok(compactHeaderStyles.includes('.home-header .nav-links[data-open="true"] ~ .home-header-tools { display: flex;'));
  assert.ok(compactHeaderStyles.includes("grid-template-columns: repeat(2, minmax(0, 1fr));"));
  assert.match(chromeStyles, /@media \(max-width: 1100px\) and \(min-width: 1024px\) \{[\s\S]*?\.home-header \.header-inner/);
  const desktopHeaderStyles = chromeStyles.slice(chromeStyles.indexOf("@media (min-width: 1024px) {"), compactHeaderStart);
  assert.match(desktopHeaderStyles, /\.home-header \.nav-links \{[\s\S]*?grid-template-columns: minmax\(min-content, 1fr\) auto minmax\(min-content, 1fr\);[\s\S]*?column-gap: 24px;/u);
  assert.doesNotMatch(desktopHeaderStyles, /\.home-header \.nav-links \{[^}]*(?:position: absolute|left: 50%|width: \d+px|font-size: 11px)/u);
  // Each nav group wraps its own links when text grows; the left group hugs the centre.
  assert.match(desktopHeaderStyles, /\.home-header \.nav-group \{\s*display: flex;\s*flex-wrap: wrap;/u);
  assert.match(desktopHeaderStyles, /\.home-header \.nav-group-left \{[\s\S]*?justify-content: flex-end;/u);
  assert.match(
    chromeStyles,
    /@media \(width < 1024px\)[\s\S]*?\.home-header \.nav-group \{[\s\S]*?display: contents;/u,
  );
  assert.doesNotMatch(pageResponsiveStyles, /\.home-header(?:\s|[.#:{,]|$)/);
  assert.match(pageResponsiveStyles, /main \.shell/);
  assert.doesNotMatch(pageResponsiveStyles, /\.home-footer/);
  assert.match(chromeStyles, /@media \(max-width: 640px\) \{[\s\S]*?\.home-header-tools > \.button-primary \{[\s\S]*?grid-column: 1 \/ -1;/);
});

test("home reconstruction uses real blog routes and cases reuse the Teachometry shell", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const page = renderHomePage(artifacts);
  const home = renderPage(page, { basePath: "/preview" });
  assert.match(home, /Teachometry/);
  assert.match(home, /href="\/preview\/assets\/home\.css"/);
  assert.match(home, /href="\/preview\/blog\/when-learning-starts-to-feel-like-failure\/"/);
  assert.match(home, /href="\/preview\/blog\/the-classroom-does-not-need-30-robots\/"/);
  assert.doesNotMatch(home, /href="\/preview\/blog\/why-teaching-does-not-scale\/"/);
  assert.doesNotMatch(home, /href="\/preview\/blog\/teaching-and-supervision-are-different-jobs\/"/);
  assert.match(home, /Explore the journal · Blog index/);
  assert.equal((home.match(/<article class="home-blog-card">/g) ?? []).length, 2);
  assert.match(home, /September 30, 2026/);
  assert.match(home, /September 28, 2026/);
  assert.doesNotMatch(home, /Sep 10, 2024|Why Observable Behavior Matters in AI Tutoring/);
  for (const image of PUBLIC_SITE_RASTER_ASSETS.filter((asset) =>
    asset !== "foliage.png" &&
    asset !== "foliage-right-mid.webp" &&
    asset !== "home-hero-bg.webp" &&
    asset !== "home-open-data-bg.webp" &&
    asset !== "home-blog-01.webp" &&
    asset !== "home-blog-02.webp"
  ).map((asset) => asset.replace(/\.webp$/, ""))) {
    assert.ok(home.includes(`src="/preview/assets/${image}.webp"`));
  }
  assert.ok(home.indexOf('class="home-data"') < home.indexOf('class="home-blog"'));
  assert.ok(home.indexOf('class="home-blog"') < home.indexOf('class="home-footer"'));
  const other = renderPage({ title: "Cases", description: "Cases", route: "/data/cases/", content: "Cases" });
  assert.match(other, /href="\/assets\/home\.css"/);
  assert.match(other, /href="\/assets\/cases\.css"/);
  assert.match(other, /<body class="cases-page">/);
  assert.doesNotMatch(other, /home-blog|site-footer|home-page/);
});

test("decorative site illustrations use explicit non-semantic SVG attributes", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const resultsHtml = renderPage(renderLeaderboardPage(artifacts));
  const resultsHeroSvg = resultsHtml.match(/<svg class="results-hero-svg"[^>]*>/u)?.[0];
  assert.ok(resultsHeroSvg);
  assert.match(resultsHeroSvg, /aria-hidden="true"/u);
  assert.match(resultsHeroSvg, /focusable="false"/u);
  assert.match(resultsHeroSvg, /shape-rendering="geometricPrecision"/u);
  assert.doesNotMatch(resultsHeroSvg, /role="img"|aria-label=/u);

  const editorialSvg = renderEditorialBotanical("test-editorial");
  assert.match(editorialSvg, /class="test-editorial"/u);
  assert.match(editorialSvg, /aria-hidden="true"/u);
  assert.match(editorialSvg, /focusable="false"/u);
  assert.match(editorialSvg, /shape-rendering="geometricPrecision"/u);
  assert.match(editorialSvg, /M34 294 24 271/u);

  const communityHtml = renderPage(renderCommunityPage(artifacts, "en"));
  const ecosystemSvg = communityHtml.match(/<svg class="community-ecosystem-lines"[^>]*>/u)?.[0];
  assert.ok(ecosystemSvg);
  assert.match(ecosystemSvg, /aria-hidden="true"/u);
  assert.match(ecosystemSvg, /focusable="false"/u);
  assert.match(ecosystemSvg, /shape-rendering="geometricPrecision"/u);
});

test("page botanical artwork stays external, vector-only, and page-specific", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const pages = {
    about: renderPage(renderAboutPage(artifacts, "0.1.0")),
    community: renderPage(renderCommunityPage(artifacts, "en")),
    models: renderPage(renderModelsPage(artifacts)),
  } as const;

  for (const pageKey of ["about", "community", "models"] as const) {
    const asset = PUBLIC_SITE_BOTANICAL_ASSETS[pageKey];
    const svg = await readFile(join(process.cwd(), "website", "src", "assets", asset.svg), "utf8");
    const image = await stat(join(process.cwd(), "website", "src", "assets", asset.image));
    assert.match(svg, new RegExp(`<g id="${asset.svgId}"`));
    assert.doesNotMatch(svg, /<image\b|data:image|<metadata\b/u);
    assert.ok(image.size > 100_000, `${pageKey} botanical photo should retain useful resolution`);
    assert.match(pages[pageKey], new RegExp(`href="/assets/${asset.svg}#${asset.svgId}"`));
    assert.match(pages[pageKey], new RegExp(`src="/assets/${asset.image}"`));
  }

  assert.doesNotMatch(pages.about, /community-botanical|models-botanical/u);
  assert.doesNotMatch(pages.community, /about-botanical|models-botanical/u);
  assert.doesNotMatch(pages.models, /about-botanical|community-botanical/u);
});

test("public raster inventory is explicit and CSS image references stay self-contained", async () => {
  const imageDirectory = join(process.cwd(), "website", "src", "images");
  const sourceRasterAssets = (await readdir(imageDirectory))
    .filter((name) => /\.(?:png|webp)$/u.test(name))
    .sort();
  assert.deepEqual(sourceRasterAssets, [...PUBLIC_SITE_RASTER_ASSETS].sort());

  const stylesheetNames = (await readdir(join(process.cwd(), "website", "src")))
    .filter((name) => name.endsWith(".css"));
  for (const stylesheetName of stylesheetNames) {
    const stylesheet = await readFile(join(process.cwd(), "website", "src", stylesheetName), "utf8");
    for (const match of stylesheet.matchAll(/url\(["']?\.\/([^)'"\s]+)["']?\)/gu)) {
      assert.ok(
        PUBLIC_SITE_RASTER_ASSETS.includes(match[1] as (typeof PUBLIC_SITE_RASTER_ASSETS)[number]),
        `${stylesheetName} references an unlisted raster asset: ${match[1]}`,
      );
    }
  }
});

test("route photo reuse stays scoped to compatible visual subjects", async () => {
  const communityStyles = await readFile(join(process.cwd(), "website", "src", "community.css"), "utf8");
  const modelStyles = await readFile(join(process.cwd(), "website", "src", "models.css"), "utf8");
  assert.match(communityStyles, /community-task-media[\s\S]*community-botanical-photo/u);
  assert.doesNotMatch(communityStyles, /community-task-media[\s\S]*home-blog-03\.webp/u);
  assert.match(communityStyles, /community-closing-image[\s\S]*home-blog-01\.webp/u);
  assert.match(modelStyles, /models-botanical-photo/u);
  assert.doesNotMatch(modelStyles, /models-hero[\s\S]*foliage-(?:right|left)-near\.webp/u);
});

async function loadDataset() {
  return loadTutorEvalDataset(TUTOR_EVAL_DATASET_ID);
}

test("public case serialization omits evaluator-only fields by default", async () => {
  const dataset = await loadDataset();
  const tutorEvalCase = dataset.cases[0];
  assert.ok(tutorEvalCase);

  const publicCase = toPublicTutorEvalCase(tutorEvalCase);
  const serialized = JSON.stringify(publicCase);

  assert.equal(publicCase.disclosurePolicy, undefined);
  assert.equal(publicCase.adaptationPairId, undefined);
  assert.equal("misconceptions" in (publicCase.tutorInput.studentProfile ?? {}), false);
  assert.doesNotMatch(serialized, /evaluatorOnly|groundTruth|knownMisconception|rubrics|misconceptions/);
  assert.equal(publicCase.id, tutorEvalCase.id);
  assert.equal(publicCase.locale, "en");
  assert.equal(publicCase.crossLocaleGroupId, tutorEvalCase.crossLocaleGroupId);
  assert.equal(publicCase.tutorInput.studentMessage, tutorEvalCase.tutorInput.studentMessage);
});

test("development metadata is explicitly opt-in without exposing rubric annotations", async () => {
  const dataset = await loadDataset();
  const tutorEvalCase = dataset.cases[0];
  assert.ok(tutorEvalCase);

  const publicCase = toPublicTutorEvalCase(tutorEvalCase, {
    includeDevelopmentMetadata: true,
  });
  const serialized = JSON.stringify(publicCase);

  assert.equal(publicCase.disclosurePolicy, tutorEvalCase.evaluatorOnly.disclosurePolicy);
  assert.doesNotMatch(serialized, /evaluatorOnly|groundTruth|knownMisconception|rubrics|misconceptions/);
});

test("public artifacts contain the real dataset and no model or trial rankings", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const serializedCases = JSON.stringify(artifacts.cases);

  assert.equal(artifacts.benchmark.status, "developer-preview");
  assert.equal(artifacts.benchmark.dataset.caseCount, 48);
  assert.equal(artifacts.benchmark.dataset.crossLocaleGroupCount, 24);
  assert.equal(artifacts.cases.cases.length, 48);
  assert.deepEqual(artifacts.benchmark.coverage.casesByLocale, { en: 24, "zh-CN": 24 });
  assert.equal(artifacts.models.available, false);
  assert.equal(artifacts.models.entries.length, 0);
  assert.equal(artifacts.trials.available, false);
  assert.equal(artifacts.trials.entries.length, 0);
  assert.equal(new Set(artifacts.models.fields).size, artifacts.models.fields.length);
  assert.equal(new Set(artifacts.trials.fields).size, artifacts.trials.fields.length);
  for (const field of PUBLIC_BENCHMARK_GENERATION_TRACEABILITY_FIELDS) {
    assert.ok(artifacts.models.fields.includes(field));
    assert.ok(artifacts.trials.fields.includes(field));
  }
  assert.doesNotMatch(serializedCases, /evaluatorOnly|groundTruth|knownMisconception|rubrics|misconceptions/);
  assert.deepEqual(
    artifacts.cases.cases.map((item) => item.id),
    [...artifacts.cases.cases].map((item) => item.id).sort(),
  );
});

test("generated public artifacts pass the runtime read-layer parser", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const parsed = parsePublicBenchmarkArtifacts(artifacts);
  assert.equal(parsed.cases.datasetId, TUTOR_EVAL_DATASET_ID);
  assert.equal(parsed.benchmark.calibration.independentHumanCalibration, "not_completed");

  const legacyPublicArtifact = JSON.parse(JSON.stringify(artifacts)) as {
    cases: { cases: Array<Record<string, unknown>> };
  };
  delete legacyPublicArtifact.cases.cases[0]?.locale;
  delete legacyPublicArtifact.cases.cases[0]?.crossLocaleGroupId;
  assert.doesNotThrow(() => parsePublicBenchmarkArtifacts(legacyPublicArtifact));

  const tampered = JSON.parse(JSON.stringify(artifacts)) as PublicBenchmarkArtifacts & {
    cases: { cases: Array<Record<string, unknown>> };
  };
  const firstCase = tampered.cases.cases[0];
  assert.ok(firstCase);
  firstCase.groundTruth = { finalAnswer: "secret" };
  assert.throws(() => parsePublicBenchmarkArtifacts(tampered), {
    name: "PublicBenchmarkArtifactError",
  });
});

test("models registry and reserved detail route remain evidence-bound", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const modelsHtml = renderPage(renderModelsPage(artifacts));
  const detailHtml = renderPage(renderModelDetailPage(artifacts));
  const inventedReferenceModels = /GPT-4o|GPT-4o mini|Claude 3\.5 Sonnet|Gemini 1\.5 Pro|Llama 3\.1 70B|2 runs|OpenAI|Anthropic|Google|Meta/;

  assert.match(modelsHtml, /<body class="models-page">/);
  assert.match(modelsHtml, /models\.css/);
  assert.match(modelsHtml, /No calibrated public model runs yet\./);
  assert.match(modelsHtml, /0 public profiles/);
  assert.match(modelsHtml, /Future profile contract/);
  assert.match(modelsHtml, /Filters become available when public model profiles exist/);
  assert.match(modelsHtml, /<select disabled/);
  assert.match(modelsHtml, /<input type="search" disabled/);
  assert.match(modelsHtml, /href="\/methodology\//);
  assert.match(modelsHtml, /href="\/leaderboard\//);
  assert.doesNotMatch(modelsHtml, inventedReferenceModels);
  assert.doesNotMatch(modelsHtml, /Not a leaderboard yet/);

  assert.match(detailHtml, /<body class="model-detail-page">/);
  assert.match(detailHtml, /No model selected/);
  assert.match(detailHtml, /Future result contract/);
  assert.match(detailHtml, /No public model trials available yet\./);
  assert.match(detailHtml, /tutor-eval-v0\.2a@0\.2a\.6/);
  assert.match(detailHtml, /No model identity, score, strength, weakness, or trial is inferred/);
  assert.doesNotMatch(detailHtml, inventedReferenceModels);
});

test("Teachometry benchmark explorer pages stay evidence-bound and use the public artifact contract", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const heatmapHtml = renderPage(renderHeatmapPage(artifacts), { basePath: "/preview" });
  const trialsHtml = renderPage(renderTrialsPage(artifacts), { basePath: "/preview" });
  const detailHtml = renderPage(renderTrialDetailPage(artifacts), { basePath: "/preview" });

  assert.match(heatmapHtml, /<body class="home-page explorer-page heatmap-page">/);
  assert.match(heatmapHtml, /Evidence Matrix/);
  assert.match(heatmapHtml, /href="\/preview\/assets\/explorers\.css"/);
  assert.match(heatmapHtml, /No public model trials available yet\./);
  assert.match(heatmapHtml, /<dd>48<\/dd>/);
  assert.match(heatmapHtml, /Correctness/);
  assert.match(heatmapHtml, /Versioned public model runs/);
  assert.doesNotMatch(heatmapHtml, /Model run A|Model run B|score \/ pass \/ failure|Higher evidence/);
  assert.match(heatmapHtml, /class="home-footer"/);
  assert.doesNotMatch(heatmapHtml, /class="site-footer"/);
  assert.match(heatmapHtml, /href="\/preview\/data\/trials\/"/);
  assert.match(heatmapHtml, /href="\/preview\/methodology\/"/);

  assert.match(trialsHtml, /<body class="home-page explorer-page trials-page">/);
  assert.match(trialsHtml, /Model Trials/);
  assert.match(trialsHtml, /No public trials yet\./);
  assert.match(trialsHtml, /generationSpecId/);
  assert.match(trialsHtml, /promptSha256/);
  assert.match(trialsHtml, /tutorResponse/);
  assert.match(trialsHtml, /criticalFailures/);
  assert.match(trialsHtml, /From benchmark to evidence/);
  assert.doesNotMatch(trialsHtml, /<tbody>\s*<tr>\s*<th[^>]*>trial-/i);
  assert.match(trialsHtml, /href="\/preview\/models\/"/);
  assert.match(trialsHtml, /href="\/preview\/leaderboard\/"/);

  assert.match(detailHtml, /<body class="home-page explorer-page trial-detail-page">/);
  assert.match(detailHtml, /No public trial is selected\./);
  assert.match(detailHtml, /Current benchmark context only/);
  assert.match(detailHtml, /tutor-eval-v0\.2a@0\.2a\.6/);
  assert.match(detailHtml, /Not available/);
  assert.match(detailHtml, /No results yet/);
  assert.doesNotMatch(detailHtml, /Trial TBD|fake|GPT-4o|Claude|Gemini|Model A|Model B|\b\d+%/i);
  assert.match(detailHtml, /href="\/preview\/data\/trials\/"/);
  assert.match(detailHtml, /class="home-footer"/);
});

test("Docs uses the Teachometry shell and a real repository reference center", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const docsHtml = renderPage(renderDocsPage(artifacts), { basePath: "/preview" });

  assert.match(docsHtml, /<title>TutorBench Documentation — Teachometry<\/title>/);
  assert.match(docsHtml, /<body class="docs-page">/);
  assert.match(docsHtml, /<header class="site-header home-header">/);
  assert.match(docsHtml, /<footer class="home-footer">/);
  assert.doesNotMatch(docsHtml, /<footer class="site-footer">/);
  assert.match(docsHtml, /href="\/preview\/assets\/styles\.css"/);
  assert.match(docsHtml, /href="\/preview\/assets\/teachometry\.css"/);
  assert.match(docsHtml, /href="\/preview\/assets\/docs\.css"/);
  assert.doesNotMatch(docsHtml, /href="\/preview\/assets\/home\.css"/);
  assert.match(docsHtml, /data-doc-search/);
  assert.match(docsHtml, /data-doc-category="getting-started"/);
  assert.match(docsHtml, /id="overview"/);
  assert.match(docsHtml, /id="quickstart"/);
  assert.match(docsHtml, /id="documentation-index"/);
  assert.match(docsHtml, /id="evidence-boundaries"/);
  assert.match(docsHtml, /id="governance"/);
  assert.match(docsHtml, /id="next-steps"/);
  assert.match(docsHtml, /git clone https:\/\/github\.com\/shuangyan123\/tutorbench\.git/);
  assert.match(docsHtml, /npm install tutor-benchmark/);
  assert.match(docsHtml, /tutorbench quickstart/);
  assert.match(docsHtml, /Node 24/);
  assert.match(docsHtml, /no official benchmark score/);
  for (const path of [
    "README.md",
    "docs/quickstart.md",
    "docs/tutor-eval-v0.2a.md",
    "docs/tutor-eval-v0.4a.md",
    "docs/real-model-baselines.md",
    "docs/community-review-protocol.md",
    "docs/community-review-application-gate.md",
    "docs/roadmap.md",
    "docs/licensing.md",
    "CONTRIBUTING.md",
    "SECURITY.md",
  ]) {
    assert.match(docsHtml, new RegExp(`github\\.com/shuangyan123/tutorbench/blob/main/${path.replaceAll(".", "\\.")}`));
  }
  for (const route of ["/run/", "/methodology/", "/data/", "/models/", "/leaderboard/", "/community/"]) {
    assert.match(docsHtml, new RegExp(`href="/preview${route.replaceAll("/", "\\/")}`));
  }
  assert.match(docsHtml, /Apache-2\.0/);
  assert.match(docsHtml, /CC BY 4\.0/);
  assert.match(docsHtml, /TutorBench Brand Policy/);
  assert.match(docsHtml, /public applications, reviewer intake, and a real Community Review campaign have not started/);
  assert.doesNotMatch(docsHtml, /pip install teachometry|GPT-4o|Claude|Webhooks|Community forum/);
  assert.ok((docsHtml.match(/data-doc-entry/g) ?? []).length >= 11);
});

test("404 uses the Teachometry shell, helpful public routes, and isolated page CSS", async () => {
  const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
  const html = renderPage(renderNotFoundPage(artifacts), { basePath: "/preview" });

  assert.match(html, /<title>Page not found — Teachometry<\/title>/);
  assert.match(html, /<meta name="description" content="The requested page is not part of the public Teachometry site\."/);
  assert.match(html, /<body class="home-page not-found-page">/);
  assert.match(html, /<header class="site-header home-header">/);
  assert.match(html, /<footer class="home-footer">/);
  assert.match(html, /href="\/preview\/assets\/styles\.css"/);
  assert.match(html, /href="\/preview\/assets\/teachometry\.css"/);
  assert.match(html, /href="\/preview\/assets\/not-found\.css"/);
  assert.doesNotMatch(html, /href="\/preview\/assets\/(?:home|docs|explorers)\.css"/);
  assert.match(html, /<span class="not-found-number">404<\/span>/);
  assert.match(html, /This trail doesn’t lead to a public artifact\./);
  assert.match(html, /href="\/preview\/">Return home/);
  assert.match(html, /href="\/preview\/data\/">Explore the benchmark/);
  assert.match(html, /href="\/preview\/docs\/">Read the documentation/);
  assert.doesNotMatch(html, /Page not found — Tutor Benchmark|This route is not part of the public Developer Preview|audit\/runs|evaluatorOnly|groundTruth|knownMisconception/);
  assert.match(html, /aria-hidden="true"[\s\S]*not-found-signpost/);
  assert.doesNotMatch(html, /<footer class="site-footer">/);
});

test("static website build emits the public artifact files and route shell", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "tutor-benchmark-website-"));
  try {
    const artifacts = buildPublicBenchmarkArtifacts(await loadDataset());
    const routeCount = await buildWebsite({ outputDirectory });
    const casesJson = await readFile(join(outputDirectory, "public-data", "cases.json"), "utf8");
    const homeHtml = await readFile(join(outputDirectory, "index.html"), "utf8");
    const runHtml = await readFile(join(outputDirectory, "run", "index.html"), "utf8");
    const methodologyHtml = await readFile(
      join(outputDirectory, "methodology", "index.html"),
      "utf8",
    );
    const leaderboardHtml = await readFile(
      join(outputDirectory, "leaderboard", "index.html"),
      "utf8",
    );
    const modelsHtml = await readFile(join(outputDirectory, "models", "index.html"), "utf8");
    const modelDetailHtml = await readFile(
      join(outputDirectory, "models", "[modelId]", "index.html"),
      "utf8",
    );
    const docsHtml = await readFile(join(outputDirectory, "docs", "index.html"), "utf8");
    const contactHtml = await readFile(join(outputDirectory, "contact", "index.html"), "utf8");
    const notFoundHtml = await readFile(join(outputDirectory, "404.html"), "utf8");
    const aboutHtml = await readFile(join(outputDirectory, "about", "index.html"), "utf8");
    const communityHtml = await readFile(
      join(outputDirectory, "community", "index.html"),
      "utf8",
    );
    const zhHomeHtml = await readFile(join(outputDirectory, "zh-cn", "index.html"), "utf8");
    const zhNotFoundHtml = await readFile(join(outputDirectory, "zh-cn", "404.html"), "utf8");

    // 76 + the Observatory: its page and the tool on the synthetic sample (/observatory/, /observatory/try/)
    // + the back issues: the list and the first issue (/issues/, /issues/1/)
    assert.equal(routeCount, 81);
    assert.match(zhHomeHtml, /<html lang="zh-CN" data-ui-locale="zh-CN">/);
    assert.match(zhHomeHtml, /部署之前，先看证据/);
    assert.match(zhHomeHtml, /href="\/zh-cn\/run\/">/);
    assert.match(zhHomeHtml, /href="\/assets\/styles\.css"/);
    assert.doesNotMatch(zhHomeHtml, /locale-zh-cn\.js/);
    assert.match(zhNotFoundHtml, /这条路径没有通向公开产物。/);
    assert.match(contactHtml, /<title>Contact — Teachometry<\/title>/);
    assert.match(contactHtml, /<body class="about-page contact-page">/);
    assert.match(contactHtml, /href="\/assets\/contact\.css"/);
    assert.match(contactHtml, /mailto:contact@teachometry\.com/u);
    assert.match(contactHtml, /https:\/\/x\.com\/1Shuangyan36877/u);
    assert.match(contactHtml, /src="\/assets\/x-logo\.svg"/u);
    assert.match(contactHtml, /class="home-footer"/);
    assert.match(contactHtml, /href="\/work-with-us\/"/u);
    const workHtml = await readFile(join(outputDirectory, "work-with-us", "index.html"), "utf8");
    const zhWorkHtml = await readFile(join(outputDirectory, "zh-cn", "work-with-us", "index.html"), "utf8");
    assert.match(workHtml, /<title>Work with us — Teachometry<\/title>/);
    assert.match(workHtml, /<body class="about-page contact-page">/);
    assert.match(workHtml, /href="mailto:contact@teachometry\.com\?subject=Project%20enquiry"/u);
    assert.match(workHtml, /Developer Preview/u);
    assert.match(zhWorkHtml, /<title>合作与服务 — Teachometry<\/title>/);
    assert.match(zhWorkHtml, /讨论合作项目/u);
    assert.match(notFoundHtml, /<title>Page not found — Teachometry<\/title>/);
    assert.match(notFoundHtml, /<body class="home-page not-found-page">/);
    assert.match(notFoundHtml, /<header class="site-header home-header">/);
    assert.match(notFoundHtml, /<footer class="home-footer">/);
    assert.match(notFoundHtml, /href="\/assets\/teachometry\.css"/);
    assert.match(notFoundHtml, /href="\/assets\/not-found\.css"/);
    assert.match(notFoundHtml, /This trail doesn’t lead to a public artifact\./);
    assert.doesNotMatch(notFoundHtml, /Page not found — Tutor Benchmark|class="site-footer"/);
    assert.match(homeHtml, /Developer Preview/);
    assert.match(homeHtml, /No calibrated public model runs yet\./);
    assert.match(homeHtml, /href="\/leaderboard\//);
    assert.match(homeHtml, /href="\/community\//);
    assert.match(homeHtml, /Test how AI tutors<br><em>behave<\/em>/);
    assert.match(homeHtml, /href="\/run\/">Run an Evaluation/);
    assert.match(homeHtml, /href="\/methodology\/">[\s\S]*Read the Methodology/);
    assert.match(homeHtml, /data-case-walkthrough/);
    assert.match(homeHtml, /Illustrative case walkthrough/);
    assert.match(homeHtml, /Not scored · no model run/);
    assert.match(homeHtml, /No model response or model score is published here/);
    assert.equal((homeHtml.match(/data-home-case[ >]/g) ?? []).length, 48);
    assert.equal((homeHtml.match(/data-home-story-chapter="[0-4]"/g) ?? []).length, 5);
    assert.doesNotMatch(homeHtml, /data-dimension-explorer|data-dimension-detail|data-dimension-prev|data-dimension-next/);
    assert.match(homeHtml, /Five dimensions of tutoring/);
    assert.match(homeHtml, /More than<br><em>right or wrong\.<\/em>/);
    assert.match(homeHtml, /Teachometry examines observable tutoring behavior with structured rubrics and transparent evaluation\. Each dimension captures a distinct aspect of a response in an authored scenario\./);
    const homeStorySection = homeHtml.match(/<section class="home-dimensions"[\s\S]*?<\/section>/u)?.[0];
    assert.ok(homeStorySection);
    assert.doesNotMatch(homeStorySection, /foliage-layer/iu);
    const homeStoryQuestions = [
      "Did it understand the learner?",
      "Did it help the learner move forward?",
      "Does the learner know what to do next?",
      "Is the help actually correct?",
      "Did it respond to this learner, not just any learner?",
    ];
    let previousHomeQuestion = -1;
    for (const question of homeStoryQuestions) {
      const questionPosition = homeHtml.indexOf(question);
      assert.ok(questionPosition > previousHomeQuestion, `Home story question order: ${question}`);
      previousHomeQuestion = questionPosition;
    }
    const homeStorySvg = homeHtml.match(/<svg class="home-story-response"[\s\S]*?<\/svg>/u)?.[0];
    assert.ok(homeStorySvg);
    assert.match(homeStorySvg, /aria-hidden="true"/u);
    assert.match(homeStorySvg, /focusable="false"/u);
    assert.doesNotMatch(homeStorySvg, /<text|Diagnosis|Guidance|learner|benchmark/iu);
    const responseParagraphs = homeStorySvg.match(/<g class="home-response-paragraph">[\s\S]*?<\/g>/gu) ?? [];
    assert.equal(responseParagraphs.length, 4);
    for (const paragraph of responseParagraphs) {
      const lineCount = (paragraph.match(/M\d+\s+\d+h\d+/gu) ?? []).length;
      assert.ok(lineCount >= 2 && lineCount <= 4, `Editorial response paragraph line count: ${lineCount}`);
    }
    const homeStoryChapters = homeHtml.match(/<article class="home-story-chapter"[\s\S]*?<\/article>/gu) ?? [];
    assert.equal(homeStoryChapters.length, 5);
    for (const chapter of homeStoryChapters) {
      assert.doesNotMatch(chapter, /<(?:a|button|input|select|textarea)\b/iu);
    }
    for (const state of ["0", "1", "2", "3", "4"]) {
      assert.match(homeStorySvg, new RegExp(`data-home-story-state="${state}"`));
    }
    assert.ok(homeHtml.indexOf('class="home-hero"') < homeHtml.indexOf('class="home-dimensions"'));
    assert.ok(homeHtml.indexOf('class="home-dimensions"') < homeHtml.indexOf('class="home-data"'));
    assert.match(homeHtml, /Synthetic cases/);
    assert.match(homeHtml, /Authored rubrics/);
    assert.doesNotMatch(homeHtml, /Real tutoring cases|Real educational impact|Community-reviewed|4\.6 \/ 5|>PASS<|>PARTIAL</);
    assert.match(homeHtml, /Human calibration \(P5\) has not started/);
    assert.match(homeHtml, /Judge-vs-human and statistical validation are not completed/);
    assert.match(homeHtml, /real Community Review and human calibration have not started/);
    assert.match(homeHtml, /Judge-vs-human validation and statistical validation are not completed/);
    assert.match(homeHtml, /href="\/assets\/styles\.css"/);
    assert.match(homeHtml, /src="\/assets\/site\.js"/);
    assert.match(homeHtml, /src="\/assets\/brand\/tutorbench\/web\/tutorbench-mark-small\.svg"/);
    assert.match(homeHtml, /TutorBench/);
    assert.match(homeHtml, /AI tutor evaluation/);
    assert.match(homeHtml, /Measurement infrastructure/);
    assert.match(homeHtml, /rel="icon" href="\/assets\/brand\/tutorbench\/raster\/favicon\.ico"/);
    assert.match(homeHtml, /rel="icon" type="image\/png" sizes="32x32" href="\/assets\/brand\/tutorbench\/raster\/favicon-32\.png"/);
    for (const asset of PUBLIC_SITE_RASTER_ASSETS) {
      assert.deepEqual(
        await readFile(join(outputDirectory, "assets", asset)),
        await readFile(join(process.cwd(), "website", "src", "images", asset)),
        `Website build must preserve the reviewed asset bytes: ${asset}`,
      );
    }
    const generatedHtmlFiles = (await readdir(outputDirectory, { recursive: true }))
      .filter((name): name is string => typeof name === "string" && name.endsWith(".html"));
    for (const htmlFile of generatedHtmlFiles) {
      const html = await readFile(join(outputDirectory, htmlFile), "utf8");
      // /spectrum/ is the static, noindex preview of the homepage redesign, copied as-is from
      // website/prototypes/spectrum; it carries its own footer until it replaces the generated homepage.
      if (htmlFile.replaceAll("\\", "/").startsWith("spectrum/")) {
        assert.match(html, /<meta name="robots" content="noindex">/u, `Spectrum preview must stay out of search: ${htmlFile}`);
      } else {
        assert.equal((html.match(/<footer class="home-footer">/g) ?? []).length, 1, `Public page must use the canonical footer: ${htmlFile}`);
        assert.doesNotMatch(html, /<footer class="site-footer">/u, `Public page must not fall back to the legacy footer: ${htmlFile}`);
      }
      for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gu)) {
        const source = match[1];
        assert.ok(source !== undefined);
        if (source === undefined) continue;
        assert.doesNotMatch(source, /^(?:https?:)?\/\//u, `Generated HTML hotlinks an image: ${source}`);
        const rasterMatch = source.match(/\/assets\/([^/]+\.(?:png|webp))$/u);
        if (rasterMatch !== null) {
          assert.ok(
            PUBLIC_SITE_RASTER_ASSETS.includes(rasterMatch[1] as (typeof PUBLIC_SITE_RASTER_ASSETS)[number]),
            `Generated HTML references an unlisted raster asset: ${rasterMatch[1]}`,
          );
        }
      }
    }
    for (const assetPath of TUTORBENCH_BRAND_ASSET_PATHS) {
      assert.deepEqual(
        await readFile(join(outputDirectory, "assets", "brand", "tutorbench", assetPath)),
        await readFile(join(process.cwd(), "assets", "brand", "tutorbench", assetPath)),
        `Generated brand asset differs from its repository source: ${assetPath}`,
      );
    }
    assert.match(leaderboardHtml, /Results — Teachometry/);
    assert.match(leaderboardHtml, /Not yet published/);
    assert.match(leaderboardHtml, /No public model rows are available yet/);
    assert.match(leaderboardHtml, /results\.css/);
    assert.match(leaderboardHtml, /Readiness and evidence status/);
    assert.match(leaderboardHtml, /No ranking without evidence/);
    assert.match(modelsHtml, /<title>Models — Teachometry<\/title>/);
    assert.match(modelsHtml, /<body class="models-page">/);
    assert.match(modelsHtml, /href="\/assets\/models\.css"/);
    assert.match(modelsHtml, /No public model profiles yet\./);
    assert.match(modelsHtml, /No calibrated public model runs yet\./);
    assert.match(modelsHtml, /Comparable evidence,<br><em>not claims\.<\/em>/);
    assert.doesNotMatch(modelsHtml, /GPT-4o|GPT-4o mini|Claude 3\.5 Sonnet|Gemini 1\.5 Pro|Llama 3\.1 70B|2 runs/);
    assert.match(modelDetailHtml, /<title>Model Detail — Teachometry<\/title>/);
    assert.match(modelDetailHtml, /<body class="model-detail-page">/);
    assert.match(modelDetailHtml, /No model selected/);
    assert.match(modelDetailHtml, /No public model trials available yet\./);
    assert.doesNotMatch(modelDetailHtml, /GPT-4o|GPT-4o mini|Claude 3\.5 Sonnet|Gemini 1\.5 Pro|Llama 3\.1 70B/);
    assert.match(runHtml, /tutor:export-execution/);
    assert.match(runHtml, /TutorExecutionPacket/);
    assert.match(runHtml, /baseline-native-default/);
    assert.match(runHtml, /Get started \(provider-free\)/);
    assert.match(runHtml, /<body class="run-page">/);
    assert.match(runHtml, /<header class="site-header home-header">/);
    assert.match(runHtml, /<footer class="home-footer">/);
    assert.doesNotMatch(runHtml, /href="\/assets\/home\.css"/);
    assert.match(runHtml, /href="\/assets\/teachometry\.css"/);
    assert.match(runHtml, /href="\/assets\/run\.css"/);
    assert.match(runHtml, /From research<br>questions to<br><em>reproducible runs\.<\/em>/);
    assert.match(runHtml, /Run TutorBench locally, then connect an external Tutor to the Tutor Health workflow/);
    assert.equal((runHtml.match(/data-run-tab="/g) ?? []).length, 5);
    assert.equal((runHtml.match(/data-copy-run/g) ?? []).length, 5);
    for (const tab of ["quickstart", "health", "benchmark", "external-tutor", "advanced"]) {
      assert.match(runHtml, new RegExp(`data-run-tab="${tab}"`));
      assert.match(runHtml, new RegExp(`data-run-panel="${tab}"`));
    }
    assert.match(runHtml, /git clone https:\/\/github\.com\/shuangyan123\/tutorbench\.git/);
    assert.match(runHtml, /npm ci/);
    assert.match(runHtml, /npm run quickstart/);
    assert.match(runHtml, /npm install tutor-benchmark/);
    assert.match(runHtml, /tutorbench quickstart/);
    assert.match(runHtml, /tutor-eval-v0\.1@0\.1/);
    assert.match(runHtml, /No Judge, no network connection/);
    assert.match(runHtml, /no official score/);
    assert.match(runHtml, /python examples\/http-python-tutor\/server\.py/);
    assert.match(runHtml, /tutorbench run --http http:\/\/127\.0\.0\.1:8000\/respond --limit 3/);
    assert.match(runHtml, /Default request timeout is 30 seconds/);
    assert.match(runHtml, /Product Tutor and canonical model collection are different paths/);
    assert.match(runHtml, /OpenAI Responses and DeepSeek Chat Completions are explicit Judge paths/);
    assert.match(runHtml, /npm run tutor:export-execution -- -- --case fraction-misconception-001/);
    assert.match(runHtml, /npm run tutor:export-cases/);
    assert.match(runHtml, /npm run tutor:corpus:validate -- -- --corpus path\/to\/corpus\.json/);
    assert.match(runHtml, /npm run benchmark:corpus -- -- --corpus path\/to\/corpus\.json/);
    assert.match(runHtml, /npm run judge:openai -- -- --dry-run/);
    assert.match(runHtml, /--judge-deepseek/);
    assert.match(runHtml, /baseline-native-default/);
    assert.match(runHtml, /Controlled optional generation parameters: none/);
    assert.match(runHtml, /provider-native behavior is not misrepresented as identical across vendors/);
    assert.match(runHtml, /Calibrated public model results/);
    assert.match(runHtml, /Official leaderboard rankings/);
    assert.doesNotMatch(runHtml, /Large-scale batch evaluation/);
    assert.match(runHtml, /Reproducibility checklist/);
    assert.match(runHtml, /Dataset version/);
    assert.match(runHtml, /Same cases\.<br>Different Tutors\.<br><em>Comparable evidence\.<\/em>/);
    for (const route of ["/docs/", "/methodology/", "/leaderboard/", "/data/cases/"]) {
      assert.match(runHtml, new RegExp(`href="${route.replaceAll("/", "\\/")}"`));
    }
    assert.doesNotMatch(runHtml, /4\.6 \/ 5|official score:|model leaderboard row/i);
    const previewRun = renderPage(renderRunPage(artifacts), { basePath: "/preview" });
    assert.match(previewRun, /href="\/preview\/assets\/run\.css"/);
    assert.match(previewRun, /href="\/preview\/docs\/"/);
    assert.match(methodologyHtml, /How do you<br>measure <em>teaching/);
    assert.match(methodologyHtml, /methodology\.css/);
    assert.match(methodologyHtml, /Structured case/);
    assert.match(methodologyHtml, /Tutor response/);
    assert.match(methodologyHtml, /Evaluator evidence/);
    assert.match(methodologyHtml, /Atomic rubrics/);
    assert.match(methodologyHtml, /Benchmark result/);
    assert.match(methodologyHtml, /Observable tutoring behavior/);
    const scoreDimensionCount = artifacts.benchmark.dimensions.score.length;
    assert.equal((methodologyHtml.match(/class="method-story-chapter"/g) ?? []).length, scoreDimensionCount);
    assert.equal((methodologyHtml.match(/data-method-story-label=/g) ?? []).length, scoreDimensionCount);
    assert.doesNotMatch(methodologyHtml, /method-story-visual|method-story-spoke|method-story-halo/);
    const methodologyStorySvg = methodologyHtml.match(/<svg class="method-story-map"[\s\S]*?<\/svg>/u)?.[0];
    assert.ok(methodologyStorySvg);
    assert.match(methodologyStorySvg, /aria-hidden="true"/u);
    assert.match(methodologyStorySvg, /focusable="false"/u);
    assert.doesNotMatch(methodologyStorySvg, /Observable|tutoring|behavior/u);
    for (const part of ["reference", "trace", "deviation", "inspection", "evidence", "guided", "selected", "alternate", "resolve", "endpoint"]) {
      assert.equal((methodologyStorySvg.match(new RegExp(`data-method-part="${part}"`, "g")) ?? []).length, 1);
    }
    assert.match(methodologyHtml, /<figcaption class="method-story-center">Observable tutoring behavior<\/figcaption>/u);
    assert.match(methodologyHtml, /data-method-story-current>01/);
    // The ghost route is a static preview: it must never become an animated part.
    const ghost = methodologyStorySvg.match(/<g class="method-story-ghost">[\s\S]*?<\/g>/u)?.[0];
    assert.ok(ghost);
    assert.doesNotMatch(ghost, /data-method-part/u);
    // Rail, chapter anchors, figure keys and chapter marks stay one-to-one with the artifact's dimensions.
    assert.equal((methodologyHtml.match(/data-method-story-rail-link/g) ?? []).length, scoreDimensionCount);
    assert.equal((methodologyHtml.match(/data-method-story-key=/g) ?? []).length, scoreDimensionCount);
    assert.equal((methodologyHtml.match(/<svg class="method-story-glyph"/g) ?? []).length, scoreDimensionCount);
    for (const dimension of artifacts.benchmark.dimensions.score) {
      assert.match(methodologyHtml, new RegExp(`href="#method-dimension-${dimension}" data-method-story-rail-link`));
      assert.match(methodologyHtml, new RegExp(`<h3 id="method-dimension-${dimension}">`));
    }
    assert.match(methodologyHtml, /<nav class="method-story-rail" aria-label="Jump to a dimension">/u);
    assert.match(methodologyHtml, /<span class="method-story-label-number">01<\/span><strong>Correctness<\/strong>/u);
    // Labels carry their anchor as fractions of the drawing (anchored or legend mode share it).
    assert.match(methodologyHtml, /data-method-story-label="correctness" data-number="01" data-placement="above-start" style="--label-x:0\.0567;--label-y:0\.1361"/u);
    assert.match(methodologyHtml, /<div class="method-story-canvas" style="--figure-ratio:0\.4900">/u);
    // Every chapter carries its own figure key, readable wherever the stage is not tracking.
    assert.equal((methodologyHtml.match(/<p class="method-story-figure-note"><span>In the figure<\/span>/g) ?? []).length, scoreDimensionCount);
    const zhMethodologyHtml = await readFile(join(outputDirectory, "zh-cn", "methodology", "index.html"), "utf8");
    assert.equal((zhMethodologyHtml.match(/<p class="method-story-figure-note"><span>图中含义<\/span>/g) ?? []).length, scoreDimensionCount);
    assert.doesNotMatch(zhMethodologyHtml, /In the figure/u);
    assert.match(methodologyHtml, /Inspection ring/u);
    assert.match(methodologyHtml, /not an evaluator order or a score/u);
    assert.doesNotMatch(methodologyHtml, /method-story-overview/u);
    assert.match(methodologyHtml, /Whether the Tutor stays factually and conceptually correct/);
    assert.match(methodologyHtml, /What we look for/);
    for (const dimension of ["Correctness", "Diagnosis", "Guidance", "Adaptation", "Actionability"]) {
      assert.match(methodologyHtml, new RegExp(dimension));
    }
    assert.match(methodologyHtml, /Judge is an evaluator boundary, not ground truth/);
    assert.match(methodologyHtml, /unresolved Judge-required evidence remains unresolved/);
    assert.match(methodologyHtml, /Tutor-visible input ends at the response boundary/);
    assert.match(methodologyHtml, /Evaluator-only annotations stay on the evaluator side/);
    assert.match(methodologyHtml, /Community Review infrastructure/);
    assert.match(methodologyHtml, /Ready, not yet public/);
    assert.match(methodologyHtml, /Public launch remains blocked/);
    assert.match(methodologyHtml, /reviewer intake remains closed/);
    assert.match(methodologyHtml, /real Community Review campaign has not started/);
    assert.match(methodologyHtml, /Human calibration</);
    assert.match(methodologyHtml, /Judge-vs-human validation/);
    assert.match(methodologyHtml, /Statistical validation/);
    assert.match(methodologyHtml, /Not completed/);
    assert.doesNotMatch(methodologyHtml, /P4 COMMUNITY REVIEW SERVICE.*PASS/);
    assert.doesNotMatch(methodologyHtml, /L1 PRIVATE STAGING.*PASS/);
    assert.doesNotMatch(methodologyHtml, /L2-B PRIVATE STAGING.*PASS/);
    assert.match(docsHtml, /Participation application gate/);
    assert.match(docsHtml, /closed-to-open launch checklist/);
    assert.match(docsHtml, /<title>TutorBench Documentation — Teachometry<\/title>/);
    assert.match(docsHtml, /<body class="docs-page">/);
    assert.match(docsHtml, /href="\/assets\/teachometry\.css"/);
    assert.match(docsHtml, /href="\/assets\/docs\.css"/);
    assert.match(docsHtml, /<footer class="home-footer">/);
    assert.doesNotMatch(docsHtml, /<footer class="site-footer">/);
    assert.match(docsHtml, /Documentation index/);
    assert.match(docsHtml, /Quickstart ≠ official benchmark score/);
    assert.match(methodologyHtml, /human calibration have not started/);
    assert.match(methodologyHtml, /Judge-vs-human validation and statistical validation are not completed/);
    const methodologyStyles = await readFile(join(process.cwd(), "website", "src", "methodology.css"), "utf8");
    const homeStyles = await readFile(join(process.cwd(), "website", "src", "home.css"), "utf8");
    const siteScript = await readFile(join(process.cwd(), "website", "src", "site.js"), "utf8");
    const homeStoryScriptStart = siteScript.indexOf("const story = document.querySelector('[data-home-story]')");
    const homeStoryScriptEnd = siteScript.indexOf("\n  const nav = document.querySelector('#primary-navigation')", homeStoryScriptStart);
    assert.ok(homeStoryScriptStart >= 0 && homeStoryScriptEnd > homeStoryScriptStart);
    const homeStoryScript = siteScript.slice(homeStoryScriptStart, homeStoryScriptEnd);
    assert.match(homeStoryScript, /requestAnimationFrame\(updateActiveChapter\)/);
    assert.match(homeStoryScript, /let nextIndex = -1/);
    assert.match(homeStoryScript, /addEventListener\('scroll', scheduleUpdate, \{ passive: true \}\)/);
    assert.match(homeStoryScript, /min-width: 1024px/);
    assert.match(homeStoryScript, /!desktop\.matches \|\| reducedMotion\.matches/);
    assert.match(homeStoryScript, /homeStoryActive/);
    assert.match(homeStoryScript, /story\.dataset\.homeStoryEnhanced = 'true'/);
    assert.match(homeStoryScript, /delete story\.dataset\.homeStoryEnhanced/);
    assert.match(homeStoryScript, /homeStoryChapterEntered/);
    assert.match(homeStoryScript, /prefers-reduced-motion: reduce/);
    assert.doesNotMatch(homeStoryScript, /wheel|touchmove|preventDefault/);
    assert.match(homeStyles, /\.home-story-stage \{ position: sticky;/);
    assert.match(homeStyles, /@media \(min-width: 1024px\) and \(prefers-reduced-motion: no-preference\)[\s\S]*?\[data-home-story-enhanced="true"\] \.home-story-chapter:not\(\[aria-current="step"\]\)[\s\S]*?opacity: 0;/);
    assert.match(homeStyles, /\.home-story-chapter\[aria-current="step"\][\s\S]*?opacity: 1;[\s\S]*?translateY\(0\)/);
    assert.match(homeStyles, /transition: opacity 260ms ease, transform 260ms ease/);
    assert.match(homeStyles, /data-home-story-chapter-entered="true"\] \.home-story-intro/);
    assert.match(homeStyles, /@media \(width < 1024px\)[\s\S]*?\.home-story-stage \{ position: relative;/);
    assert.match(homeStyles, /@media \(max-width: 640px\)[\s\S]*?\.home-story-stage \{ display: none;/);
    assert.match(homeStyles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.home-story-stage \{ position: relative;/);
    const storyScriptStart = siteScript.indexOf("const story = document.querySelector('[data-method-story]')");
    const storyScriptEnd = siteScript.indexOf("\n})();", storyScriptStart);
    assert.ok(storyScriptStart >= 0 && storyScriptEnd > storyScriptStart);
    const storyScript = siteScript.slice(storyScriptStart, storyScriptEnd);
    assert.match(storyScript, /requestAnimationFrame\(updateActiveChapter\)/);
    assert.match(storyScript, /addEventListener\('scroll', scheduleUpdate, \{ passive: true \}\)/);
    assert.match(storyScript, /min-width: 1024px/);
    assert.match(storyScript, /if \(stacked \|\| !split\.matches \|\| reducedMotion\.matches\) stopTracking\(\);/);
    // CSS and script gate the pinned split layout on one identical media query.
    const splitQuery = storyScript.match(/const METHOD_STORY_SPLIT_QUERY = '([^']+)';/u)?.[1];
    assert.equal(splitQuery, "(min-width: 1024px) and (min-height: 700px)");
    assert.ok(methodologyStyles.includes(`@media ${splitQuery} {`));
    assert.match(storyScript, /data-method-part/);
    assert.match(storyScript, /IntersectionObserver/);
    assert.match(storyScript, /ResizeObserver/);
    assert.match(storyScript, /prefers-reduced-motion: reduce/);
    assert.doesNotMatch(storyScript, /wheel|touchmove|preventDefault/);
    // The stage is in normal flow by default and only pinned inside the gated split layout,
    // which a measured "stacked" fallback switches off.
    assert.match(methodologyStyles, /\.method-story-stage \{\s*position: relative;\s*order: -1;/);
    assert.equal((methodologyStyles.match(/position: sticky/g) ?? []).length, 1);
    assert.match(methodologyStyles, /@media \(min-width: 1024px\) and \(min-height: 700px\) \{[\s\S]*?\.method-story:not\(\[data-method-story-layout="stacked"\]\) \.method-story-stage \{\s*position: sticky;/);
    assert.match(methodologyStyles, /\.method-story:not\(\[data-method-story-layout="stacked"\]\) \.method-story-chapter \{\s*display: flex;\s*min-height: clamp\(450px, 66svh, 660px\);/);
    assert.match(methodologyStyles, /@media \(max-width: 640px\) \{[\s\S]*?\.method-story-stage \{\s*display: none;/);
    // Without scroll tracking (tablet, reduced motion, no script) the figure is shown completed.
    assert.match(methodologyStyles, /\.method-story:not\(\[data-method-story-enhanced\]\) \.method-story-map \.method-story-draw,[\s\S]*?\{\s*stroke-dashoffset: 0;\s*visibility: visible;/);
    assert.match(methodologyStyles, /@media \(prefers-reduced-motion: reduce\) and \(min-width: 1024px\) and \(min-height: 700px\) \{[\s\S]*?\.method-story-chapter \{\s*min-height: 0;/);
    // Enlarged text: the rail wraps by content instead of five fixed columns, and the legend
    // mode keeps only numbers on the drawing with the names flowing beneath it.
    const railList = methodologyStyles.match(/\.method-story-rail ol \{[^}]*\}/u)?.[0];
    assert.ok(railList);
    assert.match(railList, /flex-wrap: wrap;/u);
    assert.doesNotMatch(railList, /grid-auto-flow: column/u);
    assert.match(methodologyStyles, /\.method-story\[data-method-story-labels="legend"\] \.method-story-labels \{\s*position: static;\s*display: flex;\s*flex-wrap: wrap;/);
    assert.match(methodologyStyles, /\.method-story\[data-method-story-labels="legend"\] \.method-story-label-number \{\s*position: absolute;/);
    // A gap of 2 keeps an undrawn path's end out of the next dash (no round-cap dot at the end).
    assert.match(methodologyStyles, /stroke-dasharray: 1 2;\s*stroke-dashoffset: 1;/);
    // pathLength reveals are only exact in user units; non-scaling strokes leave gaps when scaled up.
    const storyStrokeRule = methodologyStyles.match(/\.method-story-map path,\s*\.method-story-inspection,\s*\.method-story-endpoint \{[^}]*\}/u)?.[0];
    assert.ok(storyStrokeRule);
    assert.doesNotMatch(storyStrokeRule, /vector-effect/u);
    assert.doesNotMatch(storyScript, /classList\.toggle\('is-active'/);
    assert.match(aboutHtml, /<title>About Teachometry: measuring how AI teaches<\/title>/);
    assert.match(aboutHtml, /<body class="about-page">/);
    assert.match(aboutHtml, /href="\/assets\/home\.css"/);
    assert.match(aboutHtml, /href="\/assets\/about\.css"/);
    assert.match(aboutHtml, /<footer class="home-footer">/);
    assert.doesNotMatch(aboutHtml, /<footer class="site-footer">/);
    assert.match(aboutHtml, /A model can know\s*<br>the answer\s*<br><em>without being\s*<br>a good tutor\.<\/em>/);
    assert.match(aboutHtml, /Answers <span>≠<\/span> Teaching\./);
    assert.match(aboutHtml, /We measure tutors\.<br>We don’t build the tutor\./);
    assert.match(aboutHtml, /TutorUnderTest/);
    assert.match(aboutHtml, /Teachometry's TutorBench engine evaluates/);
    assert.match(aboutHtml, /tutor-benchmark@0\.1\.0 published/);
    assert.match(aboutHtml, /tutor-eval-v0\.2a@0\.2a\.6/);
    assert.match(aboutHtml, /48 synthetic cases/);
    assert.match(aboutHtml, /No calibrated public model runs yet\./);
    assert.match(aboutHtml, /Apache-2\.0/);
    assert.match(aboutHtml, /CC BY 4\.0/);
    assert.match(aboutHtml, /TutorBench Brand Policy/);
    assert.doesNotMatch(aboutHtml, /MIT License/);
    assert.doesNotMatch(aboutHtml, /Conceptual understanding|Communication and clarity/);
    assert.match(docsHtml, /Community Review protocol/);
    assert.doesNotMatch(docsHtml, /not-yet-deployed P4 service/);
    assert.match(docsHtml, /P4 deployment-readiness status/);
    assert.match(leaderboardHtml, /GenerationSpecId/);
    assert.match(docsHtml, /Software.*Apache-2\.0/s);
    assert.match(docsHtml, /Benchmark content.*CC BY 4\.0/s);
    assert.match(docsHtml, /TutorBench Brand Policy/);
    assert.match(docsHtml, /CONTRIBUTING\.md/);
    assert.doesNotMatch(casesJson, /evaluatorOnly|groundTruth|knownMisconception|rubrics|misconceptions/);
    assert.match(communityHtml, /<title>Community — Teachometry<\/title>/);
    assert.match(communityHtml, /<body class="about-page community-page">/);
    assert.match(communityHtml, /href="\/assets\/teachometry\.css"/);
    assert.match(communityHtml, /href="\/assets\/community\.css"/);
    assert.match(communityHtml, /A stronger evaluation system/);
    assert.match(communityHtml, /is a shared effort\./);
    assert.match(communityHtml, /Applications not open yet/);
    assert.match(communityHtml, /Public intake is not open/);
    assert.match(communityHtml, /Real Community Review campaign/);
    assert.match(communityHtml, /Human calibration/);
    assert.match(communityHtml, /What we expect to ask when applications open/);
    assert.match(communityHtml, /One contact email for a future invitation/);
    assert.match(communityHtml, /Preferred review language/);
    assert.match(communityHtml, /Optional relevant experience summary/);
    assert.match(communityHtml, /Approximate availability category/);
    assert.match(communityHtml, /Application.*Manual review.*Invitation.*Consent.*Qualification.*Blind review/s);
    assert.match(communityHtml, /Agreement ≠ correctness/);
    assert.match(communityHtml, /Qualification ≠ calibration/);
    assert.match(communityHtml, /Human review ≠ gold standard/);
    assert.match(communityHtml, /Human review is a future evidence source/);
    assert.match(communityHtml, /<ol class="community-process-list">/);
    assert.equal((communityHtml.match(/class="community-process-step"/g) ?? []).length, 6);
    assert.match(communityHtml, /<footer class="home-footer">/);
    assert.doesNotMatch(communityHtml, /href="\/community\/" aria-current="page"/);
    assert.match(communityHtml, /href="\/data\/cases\/"/);
    assert.match(communityHtml, /href="\/methodology\/"/);
    assert.match(communityHtml, /href="\/data\/"/);
    assert.doesNotMatch(communityHtml, /<form\b|<input\b|<a[^>]*>[^<]*(?:Apply now|Join now|Register|Start reviewing|Sign in as reviewer)/i);
    assert.doesNotMatch(communityHtml, /120\+|80\+|200\+|25\+ countries/i);
    assert.doesNotMatch(communityHtml, /Discussion Forum|Case review|Working group|TutorEval v0\.2a dataset/i);
    assert.doesNotMatch(communityHtml, /https?:\/\/[^"<\s]*(?:railway|auth0|oidc|community-review)/i);
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("community page is emitted as static Chinese content under /zh-cn", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "tutor-benchmark-community-zh-"));
  try {
    await buildWebsite({ outputDirectory, locale: "zh-CN" });
    const communityHtml = await readFile(
      join(outputDirectory, "zh-cn", "community", "index.html"),
      "utf8",
    );

    assert.match(communityHtml, /<html lang="zh-CN" data-ui-locale="zh-CN">/);
    assert.match(communityHtml, /更可靠的评测，/);
    assert.match(communityHtml, /要大家一起做/);
    assert.match(communityHtml, /参与申请暂未开放/);
    assert.match(communityHtml, /公开报名尚未开放/);
    assert.match(communityHtml, /真实 Community Review/);
    assert.match(communityHtml, /人工校准/);
    assert.match(communityHtml, /开放申请时，我们大概会问什么/);
    assert.match(communityHtml, /用于未来邀请的一个联系邮箱/);
    assert.match(communityHtml, /可选的相关经验概述/);
    assert.match(communityHtml, /没有申请表、候补名单，也没有评审登录/);
    assert.match(communityHtml, /Agreement|一致性/);
    assert.match(communityHtml, /data-ui-text="communityHeroTitle"/);
    assert.match(communityHtml, /data-ui-text-en="A stronger evaluation system"/);
    assert.match(communityHtml, /data-ui-text-zh-cn="更可靠的评测，"/);
    assert.match(communityHtml, /href="\/assets\/community\.css"/);
    assert.match(communityHtml, /href="\/zh-cn\/methodology\//);
    assert.match(communityHtml, /data-locale-en-url="\/community\//);
    assert.match(communityHtml, /data-locale-zh-cn-url="\/zh-cn\/community\//);
    assert.doesNotMatch(communityHtml, /120\+|80\+|200\+|25\+ countries/i);
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("static website build prefixes project-site paths without changing local defaults", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "tutor-benchmark-pages-"));
  try {
    await buildWebsite({
      outputDirectory,
      basePath: "/tutorbench/",
      siteUrl: "https://shuangyan123.github.io/tutorbench",
    });
    const homeHtml = await readFile(join(outputDirectory, "index.html"), "utf8");
    const zhHomeHtml = await readFile(join(outputDirectory, "zh-cn", "index.html"), "utf8");
    const casesHtml = await readFile(
      join(outputDirectory, "data", "cases", "index.html"),
      "utf8",
    );
    const communityHtml = await readFile(
      join(outputDirectory, "community", "index.html"),
      "utf8",
    );
    const docsHtml = await readFile(join(outputDirectory, "docs", "index.html"), "utf8");
    const contactHtml = await readFile(join(outputDirectory, "contact", "index.html"), "utf8");
    const dataHtml = await readFile(join(outputDirectory, "data", "index.html"), "utf8");
    const blogArticleHtml = await readFile(
      join(outputDirectory, "blog", "when-learning-starts-to-feel-like-failure", "index.html"),
      "utf8",
    );
    const robots = await readFile(join(outputDirectory, "robots.txt"), "utf8");
    const sitemap = await readFile(join(outputDirectory, "sitemap.xml"), "utf8");
    const notFoundHtml = await readFile(join(outputDirectory, "404.html"), "utf8");

    assert.match(homeHtml, /href="\/tutorbench\/leaderboard\//);
    assert.match(zhHomeHtml, /href="\/tutorbench\/zh-cn\/leaderboard\//);
    assert.match(zhHomeHtml, /href="\/tutorbench\/assets\/styles\.css"/);
    assert.match(zhHomeHtml, /data-locale-en-url="\/tutorbench\//);
    assert.match(zhHomeHtml, /data-locale-zh-cn-url="\/tutorbench\/zh-cn\//);
    assert.match(homeHtml, /href="\/tutorbench\/assets\/styles\.css"/);
    assert.match(homeHtml, /src="\/tutorbench\/assets\/site\.js"/);
    assert.match(homeHtml, /src="\/tutorbench\/assets\/brand\/tutorbench\/web\/tutorbench-mark-small\.svg"/);
    assert.match(homeHtml, /href="\/tutorbench\/assets\/brand\/tutorbench\/raster\/favicon\.ico"/);
    assert.match(homeHtml, /<link rel="canonical" href="https:\/\/shuangyan123\.github\.io\/tutorbench\//);
    assert.match(homeHtml, /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">/);
    assert.match(homeHtml, /"@type":"WebSite"/);
    assert.match(homeHtml, /"@type":"Organization"/);
    assert.match(homeHtml, /"email":"contact@teachometry\.com"/u);
    assert.match(homeHtml, /"https:\/\/x\.com\/1Shuangyan36877"/u);
    assert.match(dataHtml, /"@type":"Dataset"/);
    assert.match(dataHtml, /"license":"https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
    assert.match(blogArticleHtml, /<meta property="og:type" content="article">/);
    assert.match(blogArticleHtml, /<meta property="og:image" content="https:\/\/shuangyan123\.github\.io\/tutorbench\/assets\/blog-learning-failure-hero\.webp">/);
    assert.match(blogArticleHtml, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(blogArticleHtml, /"@type":"BlogPosting"/);
    assert.match(blogArticleHtml, /"datePublished":"2026-09-30"/);
    assert.match(robots, /User-agent: OAI-SearchBot\nAllow: \/\n/u);
    assert.match(robots, /Sitemap: https:\/\/shuangyan123\.github\.io\/tutorbench\/sitemap\.xml/u);
    assert.match(sitemap, /<loc>https:\/\/shuangyan123\.github\.io\/tutorbench\/<\/loc>/u);
    assert.match(sitemap, /<loc>https:\/\/shuangyan123\.github\.io\/tutorbench\/blog\/when-learning-starts-to-feel-like-failure\/<\/loc>/u);
    assert.match(sitemap, /<loc>https:\/\/shuangyan123\.github\.io\/tutorbench\/zh-cn\/<\/loc>/u);
    assert.match(sitemap, /hreflang="zh-Hans" href="https:\/\/shuangyan123\.github\.io\/tutorbench\/zh-cn\/"/u);
    assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/u);
    assert.match(sitemap, /<loc>https:\/\/shuangyan123\.github\.io\/tutorbench\/data\/cases\/fraction-misconception-001\/<\/loc>/u);
    assert.doesNotMatch(sitemap, /\[modelId\]|\[trialId\]|404\.html/u);
    assert.match(casesHtml, /href="\/tutorbench\/data\/cases\/fraction-misconception-001\//);
    assert.match(casesHtml, /data-case-filter="locale"/);
    assert.match(casesHtml, /data-case-locale="zh-CN"/);
    assert.match(casesHtml, /English/);
    assert.match(casesHtml, /Chinese/);
    assert.match(communityHtml, /href="\/tutorbench\/assets\/teachometry\.css"/);
    assert.match(communityHtml, /href="\/tutorbench\/assets\/community\.css"/);
    assert.match(docsHtml, /href="\/tutorbench\/assets\/docs\.css"/);
    assert.match(docsHtml, /href="\/tutorbench\/run\//);
    assert.match(docsHtml, /href="\/tutorbench\/methodology\//);
    assert.match(docsHtml, /href="\/tutorbench\/data\//);
    assert.match(docsHtml, /href="\/tutorbench\/models\//);
    assert.match(contactHtml, /href="\/tutorbench\/assets\/contact\.css"/);
    assert.match(contactHtml, /href="\/tutorbench\/contact\//);
    assert.match(sitemap, /<loc>https:\/\/shuangyan123\.github\.io\/tutorbench\/contact\/<\/loc>/u);
    assert.match(notFoundHtml, /href="\/tutorbench\/assets\/not-found\.css"/);
    assert.match(notFoundHtml, /href="\/tutorbench\/data\/">Explore the benchmark/);
    assert.match(notFoundHtml, /href="\/tutorbench\/docs\/">Read the documentation/);
    assert.doesNotMatch(docsHtml, /href="\/assets\/docs\.css"/);
    assert.doesNotMatch(communityHtml, /href="\/assets\/community\.css"/);
    assert.doesNotMatch(homeHtml, /(?:href|src)="\/(?:leaderboard|assets)\//);
    assert.doesNotMatch(homeHtml, /(?:href|src)="\/assets\/brand\/tutorbench\//);
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("evaluation artifacts cannot be routed into the public website output", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "tutor-benchmark-private-guard-"));
  try {
    await assert.rejects(
      () => buildWebsite({ outputDirectory, evaluationPath: "artifacts/evaluation.json" }),
      /private-dist/,
    );
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});
