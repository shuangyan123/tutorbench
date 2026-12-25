import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  TUTOR_EVAL_DATASET_ID,
  TUTOR_EVAL_PREVIOUS_DATASET_VERSION,
} from "../contracts/index.js";
import {
  buildPublicBenchmarkArtifacts,
  loadTutorEvalDataset,
  type PublicBenchmarkArtifacts,
} from "../datasets/index.js";
import {
  parseTutorEvaluationAuditArtifact,
  type TutorEvaluationAuditArtifact,
} from "../reporting/index.js";
import {
  createReviewTranslationLookup,
  parseReviewTranslationArtifact,
  type ReviewTranslationArtifact,
  type ReviewTranslationLookup,
} from "../review-translation/index.js";
import {
  normalizeSiteBasePath,
  renderPage,
  siteAlternateRoutes,
  siteCanonicalRoute,
  siteLocaleRoute,
  TUTORBENCH_BRAND_ASSET_PATHS,
  type SitePage,
} from "../site/html.js";
import { renderLlmsTxt } from "../site/llms-txt.js";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "./indexnow.js";
import {
  resolveSiteLocale,
  SITE_LOCALES,
  type SiteLocale,
} from "../site/i18n.js";
import {
  PUBLIC_SITE_BOTANICAL_ASSET_PATHS,
  PUBLIC_SITE_RASTER_ASSETS,
} from "../site/assets.js";
import {
  renderDataIndexPage,
  renderHomePage,
  renderLeaderboardPage,
  renderModelDetailPage,
  renderModelsPage,
} from "../site/pages/overview.js";
import {
  renderCaseDetailPage,
  renderCasesPage,
  renderHeatmapPage,
  renderTrialDetailPage,
  renderTrialsPage,
} from "../site/pages/data.js";
import {
  auditRoute,
  renderTutorEvaluationAuditIndexPage,
  renderTutorEvaluationAuditPage,
} from "../site/pages/audit.js";
import {
  renderAboutPage,
  renderDocsPage,
  renderMethodologyPage,
  renderRunPage,
} from "../site/pages/developer.js";
import { renderCommunityPage } from "../site/pages/community.js";
import { renderMicroReviewPage } from "../site/pages/micro-review.js";
import { renderContactPage } from "../site/pages/contact.js";
import { renderWorkWithUsPage } from "../site/pages/work-with-us.js";
import { ISSUES_ROUTE, renderIssuesPage, renderPastIssuePages } from "../site/pages/issues.js";
import { OBSERVATORY_TRY_ROUTE, renderObservatoryPage, renderObservatoryTryPage } from "../site/pages/observatory.js";
import { renderCharterPage, type CharterEditions } from "../site/pages/charter.js";
import { assertCharterEditionsAligned, CHARTER_FILES, parseCharter } from "../site/charter.js";
import { renderArchivePages } from "../site/pages/archive.js";
import { loadArchive, type Archive } from "../site/archive.js";
import { renderTeachometryFooter } from "../site/pages/home.js";
import { renderNotFoundPage } from "../site/pages/not-found.js";
import {
  renderBlogIndexPage,
  renderClassroomDoesNotNeedRobotsPage,
  renderTeachingAndSupervisionPage,
  renderWhenLearningStartsToFeelLikeFailurePage,
  renderWhyTeachingDoesNotScalePage,
} from "../site/pages/blog.js";
import { versionSite } from "./site-cache.js";
import { withSitemapImages } from "./sitemap-images.js";
import { installSpectrumSite, isSpectrumSiteFile } from "./spectrum-site.js";
import { journalEssayMetadataPages, publishJournalEssayRoutes } from "./blog-series.js";

const websiteRoot = resolve(process.cwd(), "website");
const defaultOutputDirectory = resolve(websiteRoot, "dist");
const privateOutputDirectory = resolve(websiteRoot, "private-dist");
const brandAssetRoot = resolve(process.cwd(), "assets", "brand", "tutorbench");

function requestedDatasetVersion(datasetId: string, datasetVersion: string): string | undefined {
  return datasetId === TUTOR_EVAL_DATASET_ID && datasetVersion === "0.2a"
    ? TUTOR_EVAL_PREVIOUS_DATASET_VERSION
    : datasetVersion;
}

function isWithinDirectory(candidate: string, directory: string): boolean {
  const resolvedCandidate = resolve(candidate);
  return resolvedCandidate === directory || resolvedCandidate.startsWith(`${directory}${process.platform === "win32" ? "\\" : "/"}`);
}

export interface BuildOptions {
  readonly outputDirectory?: string;
  readonly siteUrl?: string;
  readonly basePath?: string;
  readonly locale?: SiteLocale;
  /** Explicit local-only input; never loaded by the default public build. */
  readonly evaluationPath?: string;
  /** Optional local-only review translation sidecar for the private audit build. */
  readonly reviewTranslationPath?: string;
  /**
   * Which public site to publish. "legacy" (the default for library callers) writes the generated
   * pages and keeps the redesign as a noindex preview at /spectrum/; "spectrum" publishes the
   * redesign at every existing route. Private audit builds always use the generated pages.
   */
  readonly site?: "legacy" | "spectrum";
}

interface RoutePage {
  readonly outputRoute: string;
  readonly page: SitePage;
}

function pageOutputPath(outputDirectory: string, route: string): string {
  const normalizedRoute = route.replace(/^\/+|\/+$/g, "");
  return normalizedRoute.length === 0
    ? join(outputDirectory, "index.html")
    : join(outputDirectory, normalizedRoute, "index.html");
}

async function writeJson(outputDirectory: string, filename: string, value: unknown): Promise<void> {
  const outputPath = join(outputDirectory, "public-data", filename);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function publicIndexablePages(pages: readonly SitePage[]): readonly SitePage[] {
  const seen = new Set<string>();
  return pages.filter((page) => {
    if (page.route === "/404.html" || page.route.includes("[") || page.seo?.noIndex === true || seen.has(page.route)) {
      return false;
    }
    seen.add(page.route);
    return true;
  });
}

async function writeDiscoveryFiles(
  outputDirectory: string,
  pages: readonly SitePage[],
  siteUrl: string | undefined,
  isPrivateBuild: boolean,
  benchmark: PublicBenchmarkArtifacts["benchmark"],
): Promise<void> {
  if (isPrivateBuild) {
    await writeFile(join(outputDirectory, "robots.txt"), "User-agent: *\nDisallow: /\n", "utf8");
    return;
  }
  const normalizedSiteUrl = siteUrl?.replace(/\/$/, "");
  const robots = [
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    ...(normalizedSiteUrl === undefined ? [] : ["", `Sitemap: ${normalizedSiteUrl}/sitemap.xml`]),
    "",
  ].join("\n");
  await writeFile(join(outputDirectory, "robots.txt"), robots, "utf8");
  if (normalizedSiteUrl === undefined) return;
  const urls = publicIndexablePages(pages)
    .flatMap((page) =>
      // a view that points search engines at another view of the same text is not listed
      SITE_LOCALES.filter((locale) => siteCanonicalRoute(page, locale) === siteLocaleRoute(page.route, locale)).map((locale) => {
        const loc = `${normalizedSiteUrl}${siteLocaleRoute(page.route, locale)}`;
        const alternates = siteAlternateRoutes(page, locale)
          .map(([hreflang, route]) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${xmlEscape(`${normalizedSiteUrl}${route}`)}"/>`)
          .join("\n");
        // lastmod only where the page carries the date its text last changed (an essay's publication,
        // an Archive record's latest revision, the Charter's revision): a guessed date would be ignored
        const modified = page.seo?.modifiedDate ?? page.seo?.publishedDate;
        const lastmod = modified === undefined ? "" : `\n    <lastmod>${xmlEscape(modified)}</lastmod>`;
        return `  <url>\n    <loc>${xmlEscape(loc)}</loc>${lastmod}\n${alternates}\n  </url>`;
      }),
    )
    .join("\n");
  await writeFile(
    join(outputDirectory, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
    "utf8",
  );
  await writeFile(join(outputDirectory, "llms.txt"), renderLlmsTxt({ siteUrl: normalizedSiteUrl, pages, benchmark }), "utf8");
  // IndexNow: the engines fetch this file to confirm a submission came from the site (src/cli/indexnow.ts)
  await writeFile(join(outputDirectory, INDEXNOW_KEY_FILE), INDEXNOW_KEY, "utf8");
}

/** Generated pages kept in memory, by output path, when the redesign is published in their place. */
type PageSink = Map<string, string>;

async function emitPage(outputDirectory: string, outputPath: string, html: string, sink: PageSink | undefined): Promise<void> {
  if (sink !== undefined) {
    sink.set(outputPath.slice(outputDirectory.length + 1).replaceAll("\\", "/"), html);
    return;
  }
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, html, "utf8");
}

async function writePage(
  outputDirectory: string,
  page: SitePage,
  artifacts: PublicBenchmarkArtifacts,
  siteUrl: string | undefined,
  basePath: string | undefined,
  locale: SiteLocale,
  localizedRoutes: boolean,
  sink?: PageSink,
): Promise<void> {
  const outputPath = pageOutputPath(
    outputDirectory,
    localizedRoutes ? siteLocaleRoute(page.route, locale) : page.route,
  );
  await emitPage(
    outputDirectory,
    outputPath,
    renderPage(page, {
      benchmark: artifacts.benchmark,
      ...(siteUrl === undefined ? {} : { siteUrl }),
      ...(basePath === undefined ? {} : { basePath }),
      locale,
      localizedRoutes,
    }),
    sink,
  );
}

async function copyBrandAssets(outputDirectory: string): Promise<void> {
  const outputBrandRoot = join(outputDirectory, "assets", "brand", "tutorbench");
  for (const relativePath of TUTORBENCH_BRAND_ASSET_PATHS) {
    const sourcePath = join(brandAssetRoot, relativePath);
    const outputPath = join(outputBrandRoot, relativePath);
    await mkdir(dirname(outputPath), { recursive: true });
    await copyFile(sourcePath, outputPath);
  }
}

interface LocalAuditBuildData {
  readonly artifact: TutorEvaluationAuditArtifact;
  readonly dataset: Awaited<ReturnType<typeof loadTutorEvalDataset>>;
  readonly reviewTranslation?: ReviewTranslationArtifact;
}

// The Spectrum redesign. The public build publishes it at every route (see spectrum-site.ts); the
// legacy build keeps it as a noindex preview at /spectrum/. Render scripts, tools and the unused
// earlier cover sequences stay in the repository only.
const spectrumPrototypeRoot = join(websiteRoot, "prototypes", "spectrum");

async function copySpectrumPreview(outputDirectory: string): Promise<void> {
  const entries = await readdir(spectrumPrototypeRoot, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const sourcePath = join(entry.parentPath, entry.name);
    const relativePath = sourcePath.slice(spectrumPrototypeRoot.length + 1).replaceAll("\\", "/");
    if (!isSpectrumSiteFile(relativePath)) continue;
    const destination = join(outputDirectory, "spectrum", relativePath);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(sourcePath, destination);
  }
}

// The Observatory's page on the site (/observatory/try/, made by tools/build-observatory.mjs from the tool's own
// index.html) loads the tool's scripts, its look and its synthetic samples. They are copied from tools/premium-dashboard at
// build time, unchanged, so the site always serves the tool as it is in the repository; the Chinese page loads the
// same files from this folder.
async function installObservatoryFiles(directory: string): Promise<void> {
  const page = resolve(process.cwd(), "tools", "premium-dashboard", "demo-page.mjs");
  const tool = (await import(pathToFileURL(page).href)) as { writeDemoFiles: (outDir: string) => readonly string[] };
  for (const file of tool.writeDemoFiles(directory)) {
    if (!/^(?!\/)(?!.*\.\.).+\.(?:js|css|webp|woff2|txt)$/u.test(file)) throw new Error(`Observatory file ${file} is not a script or part of its look.`);
  }
}

function routePages(
  artifacts: PublicBenchmarkArtifacts,
  audit: LocalAuditBuildData | undefined,
  locale: SiteLocale,
  packageVersion: string,
  charter: CharterEditions,
  archive: Archive,
): readonly RoutePage[] {
  const reviewTranslationLookup: ReviewTranslationLookup | undefined = audit === undefined
    ? undefined
    : createReviewTranslationLookup(audit.artifact.evaluation, audit.reviewTranslation);
  const pages: RoutePage[] = [
    { outputRoute: "/", page: renderHomePage(artifacts, locale) },
    { outputRoute: "/leaderboard/", page: renderLeaderboardPage(artifacts, locale) },
    { outputRoute: "/models/", page: renderModelsPage(artifacts, locale) },
    { outputRoute: "/models/[modelId]/", page: renderModelDetailPage(artifacts, locale) },
    { outputRoute: "/data/", page: renderDataIndexPage(artifacts, locale) },
    { outputRoute: "/data/cases/", page: renderCasesPage(artifacts, locale) },
    { outputRoute: "/data/heatmap/", page: renderHeatmapPage(artifacts, locale) },
    { outputRoute: "/data/trials/", page: renderTrialsPage(artifacts, locale) },
    { outputRoute: "/data/trials/[trialId]/", page: renderTrialDetailPage(artifacts, locale) },
    { outputRoute: "/run/", page: renderRunPage(artifacts, locale) },
    { outputRoute: "/methodology/", page: renderMethodologyPage(artifacts, locale) },
    { outputRoute: "/docs/", page: renderDocsPage(artifacts, locale) },
    { outputRoute: "/about/", page: renderAboutPage(artifacts, packageVersion, locale) },
    { outputRoute: "/community/", page: renderCommunityPage(artifacts, locale) },
    { outputRoute: "/micro-review/", page: renderMicroReviewPage(artifacts) },
    { outputRoute: "/contact/", page: renderContactPage(artifacts) },
    { outputRoute: "/work-with-us/", page: renderWorkWithUsPage(artifacts) },
    // the Observatory: a page about it, and the tool itself on the synthetic sample (not indexed)
    { outputRoute: "/observatory/", page: renderObservatoryPage(artifacts) },
    { outputRoute: OBSERVATORY_TRY_ROUTE, page: renderObservatoryTryPage(artifacts) },
    // back issues: the list, and each past issue as it was published
    { outputRoute: ISSUES_ROUTE, page: renderIssuesPage(artifacts) },
    ...renderPastIssuePages(artifacts).map((page) => ({ outputRoute: page.route, page })),
    { outputRoute: "/charter/", page: renderCharterPage(artifacts, charter, locale) },
    // the Archive: its framing pages and one page per research or thought record the founder approved
    ...renderArchivePages(artifacts, archive, locale).map((page) => ({ outputRoute: page.route, page })),
  ];
  const routePages = [
    ...pages,
    ...artifacts.cases.cases.map((caseArtifact) => ({
      outputRoute: `/data/cases/${encodeURIComponent(caseArtifact.id)}/`,
      page: renderCaseDetailPage(artifacts, caseArtifact, locale),
    })),
  ];
  if (audit !== undefined) {
    routePages.push({
      outputRoute: `/audit/runs/${encodeURIComponent(audit.artifact.evaluation.runId)}/`,
      page: renderTutorEvaluationAuditIndexPage({
        artifact: audit.artifact,
        dataset: audit.dataset,
        locale,
        ...(reviewTranslationLookup === undefined ? {} : { reviewTranslation: reviewTranslationLookup }),
      }),
    });
    for (const caseResult of audit.artifact.evaluation.caseResults) {
      routePages.push({
        outputRoute: auditRoute(
          audit.artifact.evaluation.runId,
          caseResult.caseId,
          caseResult.runIndex,
        ),
        page: renderTutorEvaluationAuditPage({
          artifact: audit.artifact,
          dataset: audit.dataset,
          caseId: caseResult.caseId,
          runIndex: caseResult.runIndex,
          locale,
          ...(reviewTranslationLookup === undefined ? {} : { reviewTranslation: reviewTranslationLookup }),
        }),
      });
    }
  }
  return routePages;
}

/** The Charter's two editions (CHARTER.md, CHARTER.zh-CN.md), checked against each other before any page uses them. */
async function loadCharter(): Promise<CharterEditions> {
  const en = parseCharter(await readFile(resolve(process.cwd(), CHARTER_FILES.en), "utf8"));
  const zh = parseCharter(await readFile(resolve(process.cwd(), CHARTER_FILES["zh-CN"]), "utf8"));
  assertCharterEditionsAligned(en, zh);
  return { en, zh };
}

export async function buildWebsite(options: BuildOptions = {}): Promise<number> {
  const outputDirectory = options.outputDirectory ?? defaultOutputDirectory;
  if (options.evaluationPath !== undefined && !isWithinDirectory(outputDirectory, privateOutputDirectory)) {
    throw new Error("Evaluation artifacts can only be rendered under website/private-dist.");
  }
  const dataset = await loadTutorEvalDataset(TUTOR_EVAL_DATASET_ID);
  const artifacts = buildPublicBenchmarkArtifacts(dataset);
  const packageMetadata = JSON.parse(
    await readFile(resolve(process.cwd(), "package.json"), "utf8"),
  ) as unknown;
  if (
    typeof packageMetadata !== "object" ||
    packageMetadata === null ||
    typeof (packageMetadata as { readonly version?: unknown }).version !== "string"
  ) {
    throw new Error("package.json must expose a string version for the public website ledger.");
  }
  const packageVersion = (packageMetadata as { readonly version: string }).version;
  const charter = await loadCharter();
  const archive = await loadArchive(process.cwd());
  const locale = options.locale ?? "en";
  let audit: LocalAuditBuildData | undefined;
  if (options.evaluationPath !== undefined) {
    const evaluationValue = JSON.parse(
      await readFile(options.evaluationPath, "utf8"),
    ) as unknown;
    const artifact = parseTutorEvaluationAuditArtifact(evaluationValue);
    let reviewTranslation: ReviewTranslationArtifact | undefined;
    if (options.reviewTranslationPath !== undefined) {
      try {
        reviewTranslation = parseReviewTranslationArtifact(
          JSON.parse(await readFile(options.reviewTranslationPath, "utf8")) as unknown,
        );
      } catch {
        // Review translation is optional review evidence; invalid or missing
        // sidecars must leave the original audit artifact fully readable.
        reviewTranslation = undefined;
      }
    }
    audit = {
      artifact,
      dataset: await loadTutorEvalDataset(
        artifact.evaluation.datasetId,
        requestedDatasetVersion(
          artifact.evaluation.datasetId,
          artifact.evaluation.datasetVersion,
        ),
      ),
      ...(reviewTranslation === undefined ? {} : { reviewTranslation }),
    };
  }
  const stylesheet = await readFile(join(websiteRoot, "src", "styles.css"), "utf8");
  const clientScript = await readFile(join(websiteRoot, "src", "site.js"), "utf8");

  await rm(outputDirectory, { recursive: true, force: true });
  await mkdir(join(outputDirectory, "assets"), { recursive: true });
  await writeFile(join(outputDirectory, "assets", "styles.css"), stylesheet, "utf8");
  await writeFile(join(outputDirectory, "assets", "site.js"), clientScript, "utf8");
  await copyFile(join(websiteRoot, "src", "home.css"), join(outputDirectory, "assets", "home.css"));
  await copyFile(join(websiteRoot, "src", "benchmark.css"), join(outputDirectory, "assets", "benchmark.css"));
  await copyFile(join(websiteRoot, "src", "methodology.css"), join(outputDirectory, "assets", "methodology.css"));
  await copyFile(join(websiteRoot, "src", "results.css"), join(outputDirectory, "assets", "results.css"));
  await copyFile(join(websiteRoot, "src", "cases.css"), join(outputDirectory, "assets", "cases.css"));
  await copyFile(join(websiteRoot, "src", "case-detail.css"), join(outputDirectory, "assets", "case-detail.css"));
  await copyFile(join(websiteRoot, "src", "about.css"), join(outputDirectory, "assets", "about.css"));
  await copyFile(join(websiteRoot, "src", "community.css"), join(outputDirectory, "assets", "community.css"));
  await copyFile(join(websiteRoot, "src", "micro-review.css"), join(outputDirectory, "assets", "micro-review.css"));
  await copyFile(join(websiteRoot, "src", "micro-review.js"), join(outputDirectory, "assets", "micro-review.js"));
  await copyFile(join(websiteRoot, "src", "blog.css"), join(outputDirectory, "assets", "blog.css"));
  await copyFile(join(websiteRoot, "src", "models.css"), join(outputDirectory, "assets", "models.css"));
  await copyFile(join(websiteRoot, "src", "teachometry.css"), join(outputDirectory, "assets", "teachometry.css"));
  await copyFile(join(websiteRoot, "src", "explorers.css"), join(outputDirectory, "assets", "explorers.css"));
  await copyFile(join(websiteRoot, "src", "run.css"), join(outputDirectory, "assets", "run.css"));
  await copyFile(join(websiteRoot, "src", "docs.css"), join(outputDirectory, "assets", "docs.css"));
  await copyFile(join(websiteRoot, "src", "contact.css"), join(outputDirectory, "assets", "contact.css"));
  await copyFile(join(websiteRoot, "src", "x-logo.svg"), join(outputDirectory, "assets", "x-logo.svg"));
  await copyFile(join(websiteRoot, "src", "not-found.css"), join(outputDirectory, "assets", "not-found.css"));
  for (const asset of PUBLIC_SITE_RASTER_ASSETS) {
    const destination = join(outputDirectory, "assets", asset);
    await copyFile(join(websiteRoot, "src", "images", asset), destination);
  }
  for (const asset of PUBLIC_SITE_BOTANICAL_ASSET_PATHS) {
    const destination = join(outputDirectory, "assets", asset);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(join(websiteRoot, "src", "assets", asset), destination);
  }
  await copyBrandAssets(outputDirectory);
  const publishSpectrum = options.evaluationPath === undefined && options.site === "spectrum";
  // generated pages are rendered either way: the redesign takes each route's metadata from them
  const legacyPages: PageSink | undefined = publishSpectrum ? new Map() : undefined;
  if (options.evaluationPath === undefined && !publishSpectrum) {
    await copySpectrumPreview(outputDirectory);
    await installObservatoryFiles(join(outputDirectory, "spectrum", OBSERVATORY_TRY_ROUTE));
  }
  await writeJson(outputDirectory, "benchmark.json", artifacts.benchmark);
  await writeJson(outputDirectory, "cases.json", artifacts.cases);
  await writeJson(outputDirectory, "models.json", artifacts.models);
  await writeJson(outputDirectory, "trials.json", artifacts.trials);

  const isPrivateBuild = options.evaluationPath !== undefined;
  const buildLocales: readonly SiteLocale[] = isPrivateBuild ? [locale] : SITE_LOCALES;
  let routeCount = 0;
  let discoveryPages: readonly SitePage[] = [];

  for (const buildLocale of buildLocales) {
    const pages = routePages(artifacts, audit, buildLocale, packageVersion, charter, archive);
    routeCount ||= pages.length;
    for (const routePage of pages) {
      await writePage(
        outputDirectory,
        routePage.page,
        artifacts,
        options.siteUrl,
        options.basePath,
        buildLocale,
        !isPrivateBuild,
        legacyPages,
      );
    }

    const blogPages = [
      renderBlogIndexPage(renderTeachometryFooter(artifacts)),
      renderWhenLearningStartsToFeelLikeFailurePage(renderTeachometryFooter(artifacts), buildLocale),
      renderClassroomDoesNotNeedRobotsPage(renderTeachometryFooter(artifacts), buildLocale),
      renderWhyTeachingDoesNotScalePage(renderTeachometryFooter(artifacts), buildLocale),
      renderTeachingAndSupervisionPage(renderTeachometryFooter(artifacts), buildLocale),
    ];
    for (const blogPage of blogPages) {
      await writePage(
        outputDirectory,
        blogPage,
        artifacts,
        options.siteUrl,
        options.basePath,
        buildLocale,
        !isPrivateBuild,
        legacyPages,
      );
    }

    if (buildLocale === "en" || discoveryPages.length === 0) {
      discoveryPages = [...pages.map((entry) => entry.page), ...blogPages];
    }

    const notFoundPath =
      !isPrivateBuild && buildLocale === "zh-CN"
        ? join(outputDirectory, "zh-cn", "404.html")
        : join(outputDirectory, "404.html");
    await emitPage(
      outputDirectory,
      notFoundPath,
      renderPage(renderNotFoundPage(artifacts), {
        benchmark: artifacts.benchmark,
        ...(options.siteUrl === undefined ? {} : { siteUrl: options.siteUrl }),
        ...(options.basePath === undefined ? {} : { basePath: options.basePath }),
        locale: buildLocale,
        localizedRoutes: !isPrivateBuild,
      }),
      legacyPages,
    );
  }

  if (legacyPages !== undefined) {
    // the newest essays have no generated page: their metadata comes from the essays themselves
    for (const [path, head] of journalEssayMetadataPages(options.siteUrl)) legacyPages.set(path, head);
    await installSpectrumSite({
      prototypeRoot: spectrumPrototypeRoot,
      outputDirectory,
      basePath: normalizeSiteBasePath(options.basePath),
      legacyPages,
    });
    await installObservatoryFiles(join(outputDirectory, OBSERVATORY_TRY_ROUTE));
  }

  await writeDiscoveryFiles(
    outputDirectory,
    discoveryPages,
    options.siteUrl,
    isPrivateBuild,
    artifacts.benchmark,
  );
  if (publishSpectrum) {
    await publishJournalEssayRoutes({
      outputDirectory,
      ...(options.siteUrl === undefined ? {} : { siteUrl: options.siteUrl }),
    });
    if (options.siteUrl !== undefined) {
      const sitemap = join(outputDirectory, "sitemap.xml");
      await writeFile(sitemap, await withSitemapImages(await readFile(sitemap, "utf8"), options.siteUrl, outputDirectory), "utf8");
    }
    // last: every file is as it will be served
    await versionSite(outputDirectory, normalizeSiteBasePath(options.basePath));
  }

  return routeCount;
}

export async function main(args = process.argv.slice(2)): Promise<void> {
  const outputArgumentIndex = args.indexOf("--output");
  const outputArgument =
    outputArgumentIndex === -1 ? undefined : args[outputArgumentIndex + 1];
  if (outputArgumentIndex !== -1 && (outputArgument === undefined || outputArgument.startsWith("--"))) {
    throw new Error("Website output directory is required after --output.");
  }
  const outputDirectory =
    outputArgument === undefined ? defaultOutputDirectory : resolve(process.cwd(), outputArgument);
  const evaluationArgumentIndex = args.indexOf("--evaluation");
  const evaluationArgument = evaluationArgumentIndex === -1
    ? undefined
    : args[evaluationArgumentIndex + 1];
  if (
    evaluationArgumentIndex !== -1 &&
    (evaluationArgument === undefined || evaluationArgument.startsWith("--"))
  ) {
    throw new Error("Evaluation artifact path is required after --evaluation.");
  }
  const reviewTranslationArgumentIndex = args.indexOf("--review-translation");
  const reviewTranslationArgument = reviewTranslationArgumentIndex === -1
    ? undefined
    : args[reviewTranslationArgumentIndex + 1];
  if (
    reviewTranslationArgumentIndex !== -1 &&
    (reviewTranslationArgument === undefined || reviewTranslationArgument.startsWith("--"))
  ) {
    throw new Error("Review translation sidecar path is required after --review-translation.");
  }
  if (reviewTranslationArgument !== undefined && evaluationArgument === undefined) {
    throw new Error("--review-translation requires --evaluation.");
  }
  const localeArgumentIndex = args.indexOf("--locale");
  const localeArgument = localeArgumentIndex === -1
    ? undefined
    : args[localeArgumentIndex + 1];
  if (
    localeArgumentIndex !== -1 &&
    (localeArgument === undefined || localeArgument.startsWith("--"))
  ) {
    throw new Error("Locale is required after --locale.");
  }
  const websitePrefix = `${websiteRoot}${process.platform === "win32" ? "\\" : "/"}`;
  if (
    outputDirectory !== websiteRoot &&
    !outputDirectory.startsWith(websitePrefix)
  ) {
    throw new Error("Website output must stay inside the website directory.");
  }
  if (
    evaluationArgument !== undefined &&
    !isWithinDirectory(outputDirectory, privateOutputDirectory)
  ) {
    throw new Error("--evaluation requires an output directory under website/private-dist.");
  }
  const siteUrl = process.env.TUTOR_BENCHMARK_SITE_URL?.trim() || undefined;
  const basePath = process.env.TUTOR_BENCHMARK_SITE_BASE_PATH?.trim() || undefined;
  // The public site is the Spectrum redesign; TUTOR_BENCHMARK_SITE=legacy builds the generated pages.
  const site = process.env.TUTOR_BENCHMARK_SITE?.trim() === "legacy" ? "legacy" : "spectrum";
  const routeCount = await buildWebsite({
    outputDirectory,
    site,
    locale: resolveSiteLocale(localeArgument),
    ...(evaluationArgument === undefined
      ? {}
      : { evaluationPath: resolve(process.cwd(), evaluationArgument) }),
    ...(reviewTranslationArgument === undefined
      ? {}
      : { reviewTranslationPath: resolve(process.cwd(), reviewTranslationArgument) }),
    ...(siteUrl === undefined ? {} : { siteUrl }),
    ...(basePath === undefined ? {} : { basePath }),
  });
  console.log(`Built Tutor Benchmark website: ${outputDirectory}`);
  console.log(`Routes: ${routeCount}`);
  console.log(`Public site: ${evaluationArgument === undefined ? site : "legacy (private audit build)"}`);
  console.log(
    evaluationArgument === undefined
      ? `UI locales: ${SITE_LOCALES.join(", ")}`
      : `UI locale: ${resolveSiteLocale(localeArgument)}`,
  );
  if (evaluationArgument !== undefined) {
    console.log("Local audit pages: enabled (private-dist only)");
  }
  console.log("Public model rankings: none");
  console.log("Secrets required: none");
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Website build failed.");
    process.exitCode = 1;
  }
}
