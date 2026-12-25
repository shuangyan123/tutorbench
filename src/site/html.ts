import type {
  PublicBenchmarkArtifact,
  TutorEvalPublicCase,
} from "../datasets/public.js";
import { siteIcon } from "./icons.js";
import {
  TUTOR_EVAL_DATASET_ID,
  TUTOR_EVAL_DATASET_VERSION,
} from "../contracts/index.js";
import {
  SITE_LOCALES,
  resolveSiteLocale,
  siteHreflang,
  siteText,
  type SiteLocale,
  type SiteUiTextKey,
} from "./i18n.js";
import { SITE_ZH_CN_COPY } from "./locale-copy.js";
import type { SiteFaqEntry } from "./faq.js";

export const SITE_GITHUB_URL = "https://github.com/shuangyan123/tutorbench";
export const SITE_CONTACT_EMAIL = "contact@teachometry.com";
export const SITE_X_URL = "https://x.com/1Shuangyan36877";
export const TUTORBENCH_BRAND_ASSET_BASE_PATH = "/assets/brand/tutorbench";
export const TUTORBENCH_BRAND_ASSET_PATHS = [
  "web/tutorbench-mark.svg",
  "web/tutorbench-mark-mono-dark.svg",
  "web/tutorbench-mark-mono-light.svg",
  "web/tutorbench-mark-small.svg",
  "web/tutorbench-app-icon.svg",
  "raster/favicon-16.png",
  "raster/favicon-32.png",
  "raster/favicon.ico",
] as const;

type SiteFooterBenchmark = Pick<PublicBenchmarkArtifact, "statusLabel"> & {
  readonly dataset: Pick<PublicBenchmarkArtifact["dataset"], "id" | "version">;
};

export interface SiteRenderContext {
  readonly siteUrl?: string;
  readonly basePath?: string;
  readonly locale?: SiteLocale;
  /** Prefixes public zh-CN navigation with /zh-cn. Disable for single-locale private builds. */
  readonly localizedRoutes?: boolean;
  readonly benchmark?: SiteFooterBenchmark;
}

export interface SitePageSeo {
  readonly type?: "website" | "article";
  /** Semantic article title, independent of the document title's site suffix. */
  readonly headline?: string;
  readonly image?: string;
  /** ISO-8601 date for article metadata. */
  readonly publishedDate?: string;
  /** ISO-8601 date the page's text last changed (an Archive record's latest revision, for example); the sitemap's lastmod. */
  readonly modifiedDate?: string;
  /** The structured-data type of an article page; essays are BlogPosting, Archive records Article, the Charter CreativeWork. */
  readonly schemaType?: "BlogPosting" | "Article" | "CreativeWork";
  /** The collection an article belongs to (an Archive record's Archive). */
  readonly partOf?: { readonly name: string; readonly route: string };
  /** A collection page's entries, published as a CollectionPage with an ItemList. */
  readonly items?: readonly { readonly name: string; readonly route: string; readonly description?: string }[];
  /** A film the page plays, published as a VideoObject. Paths are site paths. */
  readonly video?: { readonly name: string; readonly description: string; readonly file: string; readonly poster: string; readonly seconds: number; readonly uploadDate: string };
  readonly noIndex?: boolean;
}

export interface SitePage {
  readonly title: string;
  /** 案例主题等源内容不能因为 UI 语言改变而进入文案词典。 */
  readonly titleIsSourceContent?: boolean;
  readonly description: string;
  readonly route: string;
  readonly content: string;
  readonly seo?: SitePageSeo;
  /**
   * Set when the page's main text is source content written in one language, such as a public
   * case. Each interface language has its own view of every page, so the same text appears at
   * two addresses; search engines are told to index only the view whose interface matches the
   * text, and that its other-language partner is the same content written in the other language.
   */
  readonly sourceContent?: SiteSourceContent;
  /** Questions the page answers in full; published as FAQPage structured data. */
  readonly faq?: readonly SiteFaqEntry[];
}

export interface SiteSourceContent {
  readonly locale: SiteLocale;
  /** The route of this content as written in each language, this page's own included. */
  readonly routes: Readonly<Partial<Record<SiteLocale, string>>>;
}

/**
 * Normalizes the path under which a project site is hosted, such as `/tutorbench`.
 * GitHub Pages supplies this value separately from the full canonical URL.
 */
export function normalizeSiteBasePath(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed.length === 0 || trimmed === "/") {
    return "";
  }
  if (
    !trimmed.startsWith("/") ||
    trimmed.includes("//") ||
    /[\\?#\s<>"']/.test(trimmed) ||
    !/^\/[A-Za-z0-9._~!$&()*+,;=:@/-]+$/.test(trimmed)
  ) {
    throw new Error("Site base path must be a URL path such as /re.");
  }
  return trimmed.replace(/\/+$/, "");
}

function sitePath(basePath: string, route: string): string {
  if (!route.startsWith("/")) {
    return route;
  }
  return `${basePath}${route}`;
}

export function siteLocaleRoute(route: string, locale: SiteLocale): string {
  if (
    locale !== "zh-CN" ||
    !route.startsWith("/") ||
    route === "/zh-cn" ||
    route.startsWith("/zh-cn/")
  ) {
    return route;
  }
  return route === "/" ? "/zh-cn/" : `/zh-cn${route}`;
}

/** The address search engines should index for this page as shown in this interface language. */
export function siteCanonicalRoute(page: Pick<SitePage, "route" | "sourceContent">, locale: SiteLocale): string {
  return siteLocaleRoute(page.route, page.sourceContent?.locale ?? locale);
}

/**
 * The hreflang partners, x-default last, that this view of a page declares. A view that is not
 * its page's canonical address declares none: search engines read them from the canonical view.
 */
export function siteAlternateRoutes(
  page: Pick<SitePage, "route" | "sourceContent">,
  locale: SiteLocale,
): readonly (readonly [hreflang: string, route: string])[] {
  const source = page.sourceContent;
  if (source === undefined) {
    return [
      ...SITE_LOCALES.map((language) => [siteHreflang(language), siteLocaleRoute(page.route, language)] as const),
      ["x-default", siteLocaleRoute(page.route, "en")],
    ];
  }
  if (locale !== source.locale) {
    return [];
  }
  const routes: Partial<Record<SiteLocale, string>> = { ...source.routes, [source.locale]: page.route };
  const partners = SITE_LOCALES.flatMap((language) => {
    const route = routes[language];
    return route === undefined ? [] : [[siteHreflang(language), siteLocaleRoute(route, language)] as const];
  });
  const fallback = partners.find(([hreflang]) => hreflang === siteHreflang("en")) ?? partners[0];
  return fallback === undefined ? partners : [...partners, ["x-default", fallback[1]]];
}

function siteRoutePath(
  basePath: string,
  route: string,
  locale: SiteLocale,
  localizedRoutes: boolean,
): string {
  return sitePath(basePath, localizedRoutes ? siteLocaleRoute(route, locale) : route);
}

function brandAssetPath(basePath: string, assetPath: string): string {
  return sitePath(basePath, `${TUTORBENCH_BRAND_ASSET_BASE_PATH}/${assetPath}`);
}

function absoluteSiteUrl(siteUrl: string, path: string): string {
  return `${siteUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

function jsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/**
 * Section pages whose titles describe the page for search results ("How we evaluate AI tutors"):
 * their breadcrumb keeps the short section name the navigation uses.
 */
const SECTION_BREADCRUMBS: Readonly<Record<string, string>> = {
  "/methodology/": "Methodology",
  "/data/cases/": "Cases",
  "/run/": "Run",
  "/about/": "About",
  "/micro-review/": "Micro-Review",
};

function breadcrumbName(segment: string, page: SitePage, isLast: boolean): string {
  if (isLast) {
    return SECTION_BREADCRUMBS[page.route] ?? (page.seo?.headline ?? page.title.replace(/\s+[—-]\s+Teachometry(?: Archive| Blog| 档案馆| 博客)?$/u, ""));
  }
  const names: Readonly<Record<string, string>> = {
    data: "Benchmark",
    cases: "Cases",
    trials: "Trials",
    models: "Models",
    methodology: "Methodology",
    leaderboard: "Results",
    about: "About",
    community: "Community",
    run: "Run",
    docs: "Documentation",
    blog: "Essays",
    contact: "Contact",
  };
  return names[segment] ?? humanize(decodeURIComponent(segment));
}

function structuredDataForPage(
  page: SitePage,
  siteUrl: string | undefined,
  benchmark: SiteFooterBenchmark | undefined,
  locale: SiteLocale,
  localizedRoutes: boolean,
): readonly Record<string, unknown>[] {
  if (siteUrl === undefined || page.route === "/404.html" || page.route.includes("[")) {
    return [];
  }
  const publicRoute = (route: string): string =>
    localizedRoutes ? siteLocaleRoute(route, locale) : route;
  const canonicalUrl = absoluteSiteUrl(siteUrl, publicRoute(page.route));
  const graph: Record<string, unknown>[] = [];
  if (page.route === "/") {
    graph.push(
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        // TutorBench is a product of Teachometry, not another name for this
        // site, so it is not declared as an alternateName.
        name: "Teachometry",
        url: canonicalUrl,
        description: page.description,
      },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "Teachometry",
        url: canonicalUrl,
        sameAs: [SITE_GITHUB_URL, SITE_X_URL],
        email: SITE_CONTACT_EMAIL,
        contactPoint: {
          "@type": "ContactPoint",
          email: SITE_CONTACT_EMAIL,
          contactType: locale === "zh-CN" ? "项目咨询" : "project inquiries",
        },
        description: locale === "zh-CN"
          ? "用于测量 AI 可观察教学行为的开放基础设施。"
          : "Open measurement infrastructure for observable AI tutoring behavior.",
      },
    );
  }
  if (page.route === "/data/" && benchmark !== undefined) {
    graph.push({
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: `TutorEval ${benchmark.dataset.id}@${benchmark.dataset.version}`,
      description: page.description,
      url: canonicalUrl,
      version: benchmark.dataset.version,
      creator: {
        "@type": "Organization",
        name: "Teachometry",
        url: absoluteSiteUrl(siteUrl, publicRoute("/")),
      },
      license: "https://creativecommons.org/licenses/by/4.0/",
      isAccessibleForFree: true,
      keywords: ["AI tutoring", "AI tutor evaluation", "education benchmark", "observable tutoring behavior"],
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: absoluteSiteUrl(siteUrl, "/public-data/cases.json"),
        },
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: absoluteSiteUrl(siteUrl, "/public-data/benchmark.json"),
        },
      ],
      sameAs: [SITE_GITHUB_URL],
    });
  }
  if (page.seo?.type === "article") {
    const modified = page.seo.modifiedDate ?? page.seo.publishedDate;
    graph.push({
      "@context": "https://schema.org",
      "@type": page.seo.schemaType ?? "BlogPosting",
      headline: page.seo.headline ?? page.title,
      description: page.description,
      url: canonicalUrl,
      mainEntityOfPage: canonicalUrl,
      inLanguage: locale,
      ...(page.seo.publishedDate === undefined ? {} : { datePublished: page.seo.publishedDate }),
      ...(modified === undefined ? {} : { dateModified: modified }),
      ...(page.seo.image === undefined ? {} : { image: absoluteSiteUrl(siteUrl, page.seo.image) }),
      ...(page.seo.partOf === undefined ? {} : { isPartOf: { "@type": "CollectionPage", name: page.seo.partOf.name, url: absoluteSiteUrl(siteUrl, publicRoute(page.seo.partOf.route)) } }),
      author: {
        "@type": "Organization",
        name: "Teachometry",
        url: absoluteSiteUrl(siteUrl, publicRoute("/")),
      },
      publisher: {
        "@type": "Organization",
        name: "Teachometry",
        url: absoluteSiteUrl(siteUrl, publicRoute("/")),
      },
    });
  }
  if (page.seo?.items !== undefined && page.seo.items.length > 0) {
    graph.push({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: page.seo.headline ?? page.title,
      description: page.description,
      url: canonicalUrl,
      inLanguage: locale,
      ...(page.seo.modifiedDate === undefined ? {} : { dateModified: page.seo.modifiedDate }),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: page.seo.items.length,
        itemListElement: page.seo.items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, url: absoluteSiteUrl(siteUrl, publicRoute(item.route)) })),
      },
    });
  }
  if (page.seo?.video !== undefined) {
    const { video } = page.seo;
    graph.push({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: video.name,
      description: video.description,
      contentUrl: absoluteSiteUrl(siteUrl, video.file),
      thumbnailUrl: absoluteSiteUrl(siteUrl, video.poster),
      duration: `PT${video.seconds}S`,
      uploadDate: video.uploadDate,
      isPartOf: canonicalUrl,
      publisher: { "@type": "Organization", name: "Teachometry", url: absoluteSiteUrl(siteUrl, publicRoute("/")) },
    });
  }
  if (page.faq !== undefined && page.faq.length > 0) {
    graph.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      url: canonicalUrl,
      inLanguage: siteHreflang(locale),
      mainEntity: page.faq.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }
  if (page.route !== "/") {
    const segments = page.route.split("/").filter(Boolean);
    graph.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: segments.map((segment, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: translateSiteCopy(
          breadcrumbName(segment, page, index === segments.length - 1),
          locale,
        ),
        item: absoluteSiteUrl(
          siteUrl,
          publicRoute(`/${segments.slice(0, index + 1).join("/")}/`),
        ),
      })),
    });
  }
  return graph;
}

/** Prefixes generated internal href/src attributes without touching external URLs or code text. */
function prefixInternalPaths(markup: string, basePath: string): string {
  if (basePath.length === 0) {
    return markup;
  }
  return markup.replace(
    /((?:href|src)=['"])(\/[^'"]*)/g,
    (match, attribute, path) =>
      path === basePath || path.startsWith(`${basePath}/`)
        ? match
        : `${attribute}${basePath}${path}`,
  );
}

export function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function decodeHtmlForTranslation(value: string): string {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function translateSiteCopy(value: string, locale: SiteLocale): string {
  return locale === "zh-CN" ? (SITE_ZH_CN_COPY[value] ?? value) : value;
}

function translateTextNode(value: string): string {
  const leading = value.match(/^\s*/u)?.[0] ?? "";
  const trailing = value.match(/\s*$/u)?.[0] ?? "";
  const source = decodeHtmlForTranslation(
    value.slice(leading.length, value.length - trailing.length),
  );
  const translated = SITE_ZH_CN_COPY[source];
  return translated === undefined ? value : `${leading}${escapeHtml(translated)}${trailing}`;
}

function translateTagAttributes(tag: string): string {
  return tag.replace(
    /\b(placeholder|aria-label|title|alt)=("[^"]*"|'[^']*')/gu,
    (match, name: string, quoted: string) => {
      const quote = quoted[0] ?? '"';
      const source = decodeHtmlForTranslation(quoted.slice(1, -1));
      const translated = SITE_ZH_CN_COPY[source];
      return translated === undefined
        ? match
        : `${name}=${quote}${escapeHtml(translated)}${quote}`;
    },
  );
}

function localizeHtmlFragment(markup: string, locale: SiteLocale): string {
  if (locale !== "zh-CN") return markup;
  // 文档标题已由 localizedPage 决定，不能在 HTML 阶段再次翻译源主题。
  const skipTags = new Set(["script", "style", "code", "pre", "textarea", "title"]);
  const voidTags = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr",
  ]);
  const stack: Array<{ readonly tag: string; readonly skip: boolean; readonly uiText?: string }> = [];
  const tagPattern = /<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][^>]*>/gu;
  let output = "";
  let lastIndex = 0;

  for (const match of markup.matchAll(tagPattern)) {
    const index = match.index ?? 0;
    const text = markup.slice(lastIndex, index);
    const frame = stack.at(-1);
    if (frame?.uiText !== undefined) {
      const leading = text.match(/^\s*/u)?.[0] ?? "";
      const trailing = text.match(/\s*$/u)?.[0] ?? "";
      output += `${leading}${frame.uiText}${trailing}`;
    } else {
      output += frame?.skip === true ? text : translateTextNode(text);
    }

    const rawTag = match[0];
    const isClosing = /^<\//u.test(rawTag);
    const isDeclaration = /^<!/u.test(rawTag);
    const tagName = rawTag.match(/^<\/?\s*([A-Za-z0-9:-]+)/u)?.[1]?.toLowerCase();
    // 源内容边界同时保护文本及其属性；仅界面标签进入现有精确词典。
    const sourceContent = stack.at(-1)?.skip === true || /\bdata-source-content(?:\s|=|>)/u.test(rawTag);
    const renderedTag = !isClosing && !isDeclaration && !sourceContent ? translateTagAttributes(rawTag) : rawTag;
    output += renderedTag;

    if (tagName !== undefined) {
      if (isClosing) {
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          const frameTag = stack[i]?.tag;
          stack.pop();
          if (frameTag === tagName) break;
        }
      } else if (!isDeclaration && !rawTag.endsWith("/>") && !voidTags.has(tagName)) {
        const parentSkip = stack.at(-1)?.skip === true;
        const uiText = renderedTag.match(/\bdata-ui-(?:text|option)-zh-cn="([^"]*)"/u)?.[1];
        stack.push({
          tag: tagName,
          skip: parentSkip || sourceContent || skipTags.has(tagName) || uiText !== undefined,
          ...(uiText === undefined ? {} : { uiText }),
        });
      }
    }
    lastIndex = index + rawTag.length;
  }

  const tail = markup.slice(lastIndex);
  const frame = stack.at(-1);
  output += frame?.skip === true ? tail : translateTextNode(tail);
  return output;
}

function localizeNavigationHrefs(
  markup: string,
  basePath: string,
  locale: SiteLocale,
  localizedRoutes: boolean,
): string {
  if (!localizedRoutes || locale !== "zh-CN") return markup;
  return markup.replace(
    /(href=['"])(\/[^'"]*)/gu,
    (match, attribute: string, path: string) => {
      if (
        (basePath.length > 0 && (path === basePath || path.startsWith(`${basePath}/`))) ||
        path === "/zh-cn" ||
        path.startsWith("/zh-cn/") ||
        path.startsWith("/assets/") ||
        path.startsWith("/public-data/") ||
        path === "/robots.txt" ||
        path === "/sitemap.xml"
      ) {
        return match;
      }
      return `${attribute}${siteLocaleRoute(path, locale)}`;
    },
  );
}

/** Safe text nodes that the small static-site script can switch at runtime. */
export function renderUiText(key: SiteUiTextKey, locale: SiteLocale): string {
  return `<span data-ui-text="${escapeHtml(key)}" data-ui-text-en="${escapeHtml(
    siteText("en", key),
  )}" data-ui-text-zh-cn="${escapeHtml(siteText("zh-CN", key))}">${escapeHtml(
    siteText(locale, key),
  )}</span>`;
}

/** Identifiers whose plain reading needs punctuation the identifier cannot carry. */
const ENGLISH_LABELS: Readonly<Record<string, string>> = {
  correct_answer_wrong_reasoning: "Correct answer, wrong reasoning",
  overconfident_incorrect: "Overconfident, incorrect",
  stuck_without_attempt: "Stuck, no attempt yet",
  uncertain_but_correct: "Correct but unsure",
};

/**
 * An identifier or a topic as a label, in sentence case like every other label on the site:
 * "history_or_social_studies" → "History or social studies", "answer_non_disclosure" → "Answer non-disclosure",
 * "subject-verb agreement" → "Subject-verb agreement" (hyphens inside written words stay; a slug's become spaces).
 */
export function humanize(value: string): string {
  const fixed = ENGLISH_LABELS[value];
  if (fixed !== undefined) return fixed;
  const spaced = value.replaceAll("_", " ");
  const words = /\s/u.test(value) ? spaced : spaced.replaceAll("-", " ");
  const text = words.replace(/\bnon (?=\w)/giu, (prefix) => `${prefix.slice(0, 3)}-`);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDifficulty(value: TutorEvalPublicCase["metadata"]["difficulty"]): string {
  if (typeof value !== "object" || value === null) {
    return value === undefined ? "Not specified" : humanize(String(value));
  }
  return `Learner: ${humanize(value.learnerLevel)} · Task ${value.taskDifficulty}/5 · Pedagogy ${value.pedagogicalDifficulty}/5`;
}

export function renderStatusBadge(label: string, tone = "neutral"): string {
  return `<span class="status-badge status-${escapeHtml(tone)}">${escapeHtml(label)}</span>`;
}

export function renderDimensionPills(values: readonly string[]): string {
  return `<div class="pill-row">${values
    .map((value) => `<span class="dimension-pill">${escapeHtml(humanize(value))}</span>`)
    .join("")}</div>`;
}

export function renderMetric(label: string, value: string, detail?: string): string {
  return `<div class="metric"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>${
    detail === undefined ? "" : `<p>${escapeHtml(detail)}</p>`
  }</div>`;
}

export function renderEmptyState(title: string, message: string, action?: string): string {
  return `<section class="empty-state" aria-label="${escapeHtml(title)}">
    <span class="empty-mark" aria-hidden="true">—</span>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(message)}</p>
    ${action === undefined ? "" : `<span class="empty-action">${escapeHtml(action)}</span>`}
  </section>`;
}

export function renderCodeBlock(code: string, language = "text"): string {
  return `<pre class="code-block"><code data-language="${escapeHtml(language)}">${escapeHtml(code)}</code></pre>`;
}

export function renderKeyValueList(items: readonly [string, string][]): string {
  return `<dl class="key-value-list">${items
    .map(
      ([key, value]) =>
        `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`,
    )
    .join("")}</dl>`;
}

function navLink(
  labelKey: SiteUiTextKey,
  route: string,
  activeRoute: string,
  basePath: string,
  locale: SiteLocale,
  localizedRoutes: boolean,
): string {
  const active =
    activeRoute === route ||
    (route === "/data/" && activeRoute.startsWith("/data/"));
  return `<a href="${escapeHtml(siteRoutePath(basePath, route, locale, localizedRoutes))}"${active ? ' aria-current="page"' : ""}>${renderUiText(labelKey, locale)}</a>`;
}

function renderHeader(
  activeRoute: string,
  basePath: string,
  locale: SiteLocale,
  localizedRoutes: boolean,
): string {
  const isCaseSurface = activeRoute === "/data/cases/" || activeRoute.startsWith("/data/cases/");
  const isBlogPage = activeRoute.startsWith("/blog/");
  const isModelsPage = activeRoute === "/models/" || activeRoute === "/models/[modelId]/";
  const isExplorerPage =
    activeRoute === "/data/heatmap/" ||
    activeRoute === "/data/trials/" ||
    activeRoute === "/data/trials/[trialId]/";
  const usesPublicTeachometryChrome =
    activeRoute === "/" ||
    activeRoute === "/data/" ||
    activeRoute === "/methodology/" ||
    activeRoute === "/leaderboard/" ||
    activeRoute === "/about/" ||
    activeRoute === "/community/" ||
    activeRoute === "/micro-review/" ||
    activeRoute === "/run/" ||
    activeRoute === "/docs/" ||
    activeRoute === "/contact/" ||
    activeRoute === "/404.html" ||
    isBlogPage ||
    isCaseSurface ||
    isModelsPage ||
    isExplorerPage;

  if (!usesPublicTeachometryChrome) {
    return `<header class="site-header">
      <div class="shell header-inner">
        <a class="wordmark" href="${escapeHtml(siteRoutePath(basePath, "/", locale, localizedRoutes))}" aria-label="TutorBench home">
          <img class="wordmark-mark" src="${escapeHtml(brandAssetPath(basePath, "web/tutorbench-mark-small.svg"))}" width="32" height="32" alt="">
          <span class="wordmark-copy">
            <span class="wordmark-name">TutorBench</span>
            <span class="wordmark-descriptor">AI Tutor 评测基准</span>
          </span>
        </a>
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation">${renderUiText("menu", locale)}</button>
        <nav id="primary-navigation" class="nav-links" aria-label="${escapeHtml(siteText(locale, "primaryNavigation"))}">
          ${navLink("leaderboard", "/leaderboard/", activeRoute, basePath, locale, localizedRoutes)}
          ${navLink("data", "/data/", activeRoute, basePath, locale, localizedRoutes)}
          ${navLink("run", "/run/", activeRoute, basePath, locale, localizedRoutes)}
          ${navLink("methodology", "/methodology/", activeRoute, basePath, locale, localizedRoutes)}
          ${navLink("docs", "/docs/", activeRoute, basePath, locale, localizedRoutes)}
          ${navLink("community", "/community/", activeRoute, basePath, locale, localizedRoutes)}
          <a href="${escapeHtml(siteRoutePath(basePath, "/blog/", locale, localizedRoutes))}"${activeRoute.startsWith("/blog/") ? ' aria-current="page"' : ""}>Blog</a>
          <a href="${escapeHtml(SITE_GITHUB_URL)}" rel="noreferrer">GitHub ↗</a>
          ${localizedRoutes ? `<label class="locale-switcher">
            <span class="visually-hidden">${renderUiText("selectLanguage", locale)}</span>
            <select data-locale-switcher data-locale-en-url="${escapeHtml(siteRoutePath(basePath, activeRoute, "en", true))}" data-locale-zh-cn-url="${escapeHtml(siteRoutePath(basePath, activeRoute, "zh-CN", true))}" aria-label="${escapeHtml(siteText(locale, "selectLanguage"))}">
              <option value="en"${locale === "en" ? " selected" : ""}>${escapeHtml(siteText("en", "english"))}</option>
              <option value="zh-CN"${locale === "zh-CN" ? " selected" : ""}>${escapeHtml(siteText("zh-CN", "chinese"))}</option>
            </select>
          </label>` : ""}
        </nav>
      </div>
    </header>`;
  }

  const links = [
    ["homeNav", "/"],
    ["benchmarkNav", "/data/"],
    ["methodNav", "/methodology/"],
    ["resultsNav", "/leaderboard/"],
    ["casesNav", "/data/cases/"],
    ["aboutNav", "/about/"],
    ["blogNav", "/blog/"],
  ] as const satisfies readonly (readonly [SiteUiTextKey, string])[];

  const isActive = (route: string): boolean =>
    route === activeRoute ||
    (route === "/data/" && isExplorerPage) ||
    (route === "/data/cases/" && isCaseSurface) ||
    (route === "/blog/" && isBlogPage);

  const localizedAttribute = (
    attribute: "aria-label" | "title",
    key: SiteUiTextKey,
  ): string =>
    `${attribute}="${escapeHtml(siteText(locale, key))}" data-ui-${attribute === "aria-label" ? "aria" : "title"}-en="${escapeHtml(siteText("en", key))}" data-ui-${attribute === "aria-label" ? "aria" : "title"}-zh-cn="${escapeHtml(siteText("zh-CN", key))}"`;

  const renderHeaderLink = (
    [labelKey, route]: (typeof links)[number],
    className = "",
  ): string =>
    `<a${className === "" ? "" : ` class="${className}"`} href="${escapeHtml(siteRoutePath(basePath, route, locale, localizedRoutes))}"${isActive(route) ? ' aria-current="page"' : ""}>${renderUiText(labelKey, locale)}</a>`;

  return `<header class="site-header home-header"><div class="shell header-inner">
    <a class="wordmark" href="${escapeHtml(siteRoutePath(basePath, "/", locale, localizedRoutes))}" ${localizedAttribute("aria-label", "teachometryHome")}><span class="wordmark-copy"><span class="wordmark-name">Teachometry</span>${renderProductLine(basePath, locale)}</span></a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation" ${localizedAttribute("aria-label", "menu")}>${renderUiText("menu", locale)}</button>
    <nav id="primary-navigation" class="nav-links" ${localizedAttribute("aria-label", "primaryNavigation")}><span class="nav-group nav-group-left">${links.slice(0, 3).map((link) => renderHeaderLink(link)).join("")}</span>${renderHeaderLink(links[3], "nav-center")}<span class="nav-group nav-group-right">${links.slice(4).map((link) => renderHeaderLink(link)).join("")}</span></nav>
    <div class="home-header-tools">
      ${localizedRoutes ? `<label class="locale-switcher"><span class="visually-hidden">${renderUiText("selectLanguage", locale)}</span><select data-locale-switcher data-locale-en-url="${escapeHtml(siteRoutePath(basePath, activeRoute, "en", true))}" data-locale-zh-cn-url="${escapeHtml(siteRoutePath(basePath, activeRoute, "zh-CN", true))}" ${localizedAttribute("aria-label", "selectLanguage")}><option value="en"${locale === "en" ? " selected" : ""}>${escapeHtml(siteText("en", "english"))}</option><option value="zh-CN"${locale === "zh-CN" ? " selected" : ""}>${escapeHtml(siteText("zh-CN", "chinese"))}</option></select></label>` : ""}
      <div class="theme-controls" role="group" ${localizedAttribute("aria-label", "colorTheme")}><button type="button" data-theme-choice="light" ${localizedAttribute("aria-label", "lightTheme")} ${localizedAttribute("title", "lightTheme")}>${siteIcon("sun")}</button><button type="button" data-theme-choice="dark" ${localizedAttribute("aria-label", "darkTheme")} ${localizedAttribute("title", "darkTheme")}>${siteIcon("moon")}</button></div>
      <a class="github-link" href="${SITE_GITHUB_URL}" ${localizedAttribute("aria-label", "githubRepository")} ${localizedAttribute("title", "githubRepository")}>${siteIcon("github")}</a>
      <a class="button button-primary" href="${escapeHtml(siteRoutePath(basePath, "/run/", locale, localizedRoutes))}">${renderUiText("getStarted", locale)} ${siteIcon("arrow")}</a>
    </div>
  </div></header>`;
}

// Teachometry is the parent brand and has no approved logo yet, so it is set as
// text only. The TutorBench T1 mark identifies the product and therefore sits
// only next to the TutorBench name (small optical variant, 16-32 px range).
function renderProductLine(basePath: string, locale: SiteLocale): string {
  return `<span class="wordmark-product"><img class="wordmark-product-mark" src="${escapeHtml(brandAssetPath(basePath, "web/tutorbench-mark-small.svg"))}" width="16" height="16" alt=""><span class="wordmark-product-name">TutorBench</span><span class="wordmark-product-note">${renderUiText("productDescriptor", locale)}</span></span>`;
}

function renderFooter(benchmark: SiteFooterBenchmark, locale: SiteLocale): string {
  return `<footer class="site-footer">
    <div class="shell footer-grid">
      <div>
        <p class="footer-title">TutorBench</p>
        <p class="muted">A public, provider-independent explorer for observable tutoring behavior.</p>
      </div>
      <div>
        <p class="footer-title">${renderUiText("status", locale)}</p>
        <p>${renderStatusBadge(benchmark.statusLabel, "preview")}</p>
        <p class="muted">${locale === "zh-CN" ? "许可信息尚未最终确定。" : "Licensing is not finalized yet."}</p>
      </div>
      <div>
        <p class="footer-title">Source</p>
        <a class="text-link" href="${escapeHtml(SITE_GITHUB_URL)}" rel="noreferrer">Read the repository ↗</a>
        <p><a class="text-link" href="/blog/">Read the Teachometry blog →</a></p>
        <p class="muted">Dataset ${escapeHtml(benchmark.dataset.id)}@${escapeHtml(benchmark.dataset.version)}</p>
      </div>
    </div>
  </footer>`;
}

export function renderPage(page: SitePage, context: SiteRenderContext = {}): string {
  const basePath = normalizeSiteBasePath(context.basePath);
  const locale = resolveSiteLocale(context.locale);
  const localizedRoutes = context.localizedRoutes ?? true;
  const siteUrl = context.siteUrl?.replace(/\/$/, "");
  const localizedPage: SitePage = locale === "zh-CN"
    ? {
      ...page,
      title: page.titleIsSourceContent === true ? page.title : translateSiteCopy(page.title, locale),
      description: translateSiteCopy(page.description, locale),
      ...(page.seo?.headline === undefined ? {} : {
        seo: { ...page.seo, headline: translateSiteCopy(page.seo.headline, locale) },
      }),
    }
    : page;
  const canonicalRoute = localizedRoutes ? siteCanonicalRoute(page, locale) : page.route;
  const canonicalUrl = siteUrl === undefined ? undefined : `${siteUrl}${canonicalRoute}`;
  const isPlaceholderRoute = page.route.includes("[");
  const shouldNoIndex = page.seo?.noIndex === true || page.route === "/404.html" || page.route.startsWith("/audit/") || isPlaceholderRoute;
  const socialImageUrl = siteUrl === undefined || page.seo?.image === undefined
    ? undefined
    : absoluteSiteUrl(siteUrl, page.seo.image);
  const structuredData = structuredDataForPage(localizedPage, siteUrl, context.benchmark, locale, localizedRoutes);
  const isCaseDetailRoute = page.route.startsWith("/data/cases/") && page.route !== "/data/cases/";
  const isBlogIndex = page.route === "/blog/";
  const isBlogPage = page.route.startsWith("/blog/");
  const isModelDetailRoute = page.route === "/models/[modelId]/";
  const isModelsPage = page.route === "/models/" || isModelDetailRoute;
  const isHeatmapPage = page.route === "/data/heatmap/";
  const isTrialsPage = page.route === "/data/trials/";
  const isTrialDetailRoute = page.route === "/data/trials/[trialId]/";
  const isExplorerPage = isHeatmapPage || isTrialsPage || isTrialDetailRoute;
  const isNotFoundPage = page.route === "/404.html";
  const isMicroReviewPage = page.route === "/micro-review/";
  const isTeachometryPage = page.route === "/" || page.route === "/data/" || page.route === "/methodology/" || page.route === "/leaderboard/" || page.route === "/about/" || page.route === "/community/" || page.route === "/run/" || page.route === "/docs/" || page.route === "/contact/" || page.route === "/work-with-us/" || page.route.startsWith("/observatory/") || page.route.startsWith("/issues/") || (page.route === "/charter/" || page.route.startsWith("/archive/")) || isNotFoundPage || page.route === "/data/cases/" || isCaseDetailRoute || isBlogPage || isModelsPage || isExplorerPage;
  const usesHomeStyles = page.route === "/" || page.route === "/data/" || page.route === "/methodology/" || page.route === "/about/" || page.route === "/contact/" || page.route === "/work-with-us/" || page.route.startsWith("/observatory/") || page.route.startsWith("/issues/") || (page.route === "/charter/" || page.route.startsWith("/archive/")) || page.route === "/data/cases/" || isCaseDetailRoute || isBlogPage;
  const usesTeachometryFooter = page.route === "/" || page.route === "/data/" || page.route === "/methodology/" || page.route === "/leaderboard/" || page.route === "/about/" || page.route === "/community/" || page.route === "/run/" || page.route === "/docs/" || page.route === "/contact/" || page.route === "/work-with-us/" || page.route.startsWith("/observatory/") || page.route.startsWith("/issues/") || (page.route === "/charter/" || page.route.startsWith("/archive/")) || isNotFoundPage || page.route === "/data/cases/" || isCaseDetailRoute || isBlogPage || isModelsPage || isExplorerPage;
  const bodyClass = isMicroReviewPage
    ? ' class="home-page micro-review-page"'
    : isNotFoundPage
    ? ' class="home-page not-found-page"'
    : page.route === "/"
    ? ' class="home-page"'
    : page.route === "/data/"
      ? ' class="home-page benchmark-page"'
      : page.route === "/methodology/"
        ? ' class="methodology-page"'
        : page.route === "/leaderboard/"
          ? ' class="results-page"'
          : page.route === "/about/"
            ? ' class="about-page"'
            : page.route === "/community/"
              ? ' class="about-page community-page"'
              : page.route === "/contact/" || page.route === "/work-with-us/" || page.route.startsWith("/observatory/") || page.route.startsWith("/issues/") || (page.route === "/charter/" || page.route.startsWith("/archive/"))
                ? ' class="about-page contact-page"'
              : page.route === "/run/"
                ? ' class="run-page"'
                : page.route === "/docs/"
                  ? ' class="docs-page"'
                  : page.route === "/models/"
                  ? ' class="models-page"'
                    : isModelDetailRoute
                      ? ' class="model-detail-page"'
                      : page.route === "/data/cases/"
                        ? ' class="cases-page"'
                        : isCaseDetailRoute
                          ? ' class="case-detail-page"'
                          : isHeatmapPage
                            ? ' class="home-page explorer-page heatmap-page"'
                            : isTrialsPage
                              ? ' class="home-page explorer-page trials-page"'
                              : isTrialDetailRoute
                                ? ' class="home-page explorer-page trial-detail-page"'
                                : isBlogPage
                                  ? ` class="blog-page${isBlogIndex ? "" : " blog-article-page"}"`
                                  : "";
  const pageMarkup = `<!doctype html>
<html lang="${escapeHtml(locale)}" data-ui-locale="${escapeHtml(locale)}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(localizedPage.title)}</title>
    <meta name="description" content="${escapeHtml(localizedPage.description)}">
    <meta name="robots" content="${shouldNoIndex ? "noindex,follow" : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"}">
    <meta property="og:type" content="${page.seo?.type === "article" ? "article" : "website"}">
    <meta property="og:site_name" content="Teachometry">
    <meta property="og:title" content="${escapeHtml(localizedPage.title)}">
    <meta property="og:description" content="${escapeHtml(localizedPage.description)}">
    <meta property="og:locale" content="${locale === "zh-CN" ? "zh_CN" : "en_US"}">
    ${canonicalUrl === undefined ? "" : `<meta property="og:url" content="${escapeHtml(canonicalUrl)}"><link rel="canonical" href="${escapeHtml(canonicalUrl)}">`}
    ${siteUrl === undefined || !localizedRoutes || shouldNoIndex ? "" : siteAlternateRoutes(page, locale).map(([hreflang, route]) => `<link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(absoluteSiteUrl(siteUrl, route))}">`).join("")}
    ${socialImageUrl === undefined ? "" : `<meta property="og:image" content="${escapeHtml(socialImageUrl)}">`}
    ${page.seo?.publishedDate === undefined ? "" : `<meta property="article:published_time" content="${escapeHtml(page.seo.publishedDate)}">`}
    ${page.seo?.type !== "article" || page.seo.modifiedDate === undefined ? "" : `<meta property="article:modified_time" content="${escapeHtml(page.seo.modifiedDate)}">`}
    <meta name="twitter:card" content="${socialImageUrl === undefined ? "summary" : "summary_large_image"}">
    <meta name="twitter:title" content="${escapeHtml(localizedPage.title)}">
    <meta name="twitter:description" content="${escapeHtml(localizedPage.description)}">
    ${socialImageUrl === undefined ? "" : `<meta name="twitter:image" content="${escapeHtml(socialImageUrl)}">`}
    ${structuredData.map((entry) => `<script type="application/ld+json">${jsonLd(entry)}</script>`).join("\n    ")}
    <link rel="icon" href="${escapeHtml(brandAssetPath(basePath, "raster/favicon.ico"))}" sizes="any">
    <link rel="icon" type="image/png" sizes="32x32" href="${escapeHtml(brandAssetPath(basePath, "raster/favicon-32.png"))}">
    <link rel="icon" type="image/png" sizes="16x16" href="${escapeHtml(brandAssetPath(basePath, "raster/favicon-16.png"))}">
    <link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/styles.css"))}">
    ${isTeachometryPage || isMicroReviewPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/teachometry.css"))}">${isMicroReviewPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/micro-review.css"))}"><script src="${escapeHtml(sitePath(basePath, "/assets/micro-review.js"))}" defer></script>` : ""}` : ""}
    ${usesHomeStyles ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/home.css"))}">` : ""}
    ${page.route === "/data/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/benchmark.css"))}">` : ""}
    ${page.route === "/methodology/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/methodology.css"))}">` : ""}
    ${page.route === "/leaderboard/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/results.css"))}">` : ""}
    ${page.route === "/data/cases/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/cases.css"))}">` : ""}
    ${isCaseDetailRoute ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/case-detail.css"))}">` : ""}
    ${page.route === "/about/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/about.css"))}">` : ""}
    ${isModelsPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/models.css"))}">` : ""}
    ${page.route === "/community/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/community.css"))}">` : ""}
    ${page.route === "/run/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/run.css"))}">` : ""}
    ${page.route === "/docs/" ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/docs.css"))}">` : ""}
    ${page.route === "/contact/" || page.route === "/work-with-us/" || page.route.startsWith("/observatory/") || page.route.startsWith("/issues/") || (page.route === "/charter/" || page.route.startsWith("/archive/")) ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/contact.css"))}">` : ""}
    ${isBlogPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/blog.css"))}">` : ""}
    ${isExplorerPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/explorers.css"))}">` : ""}
    ${isNotFoundPage ? `<link rel="stylesheet" href="${escapeHtml(sitePath(basePath, "/assets/not-found.css"))}">` : ""}
    ${isTeachometryPage ? `<script type="speculationrules">{"prerender":[{"source":"document","where":{"selector_matches":"a[href^='/']"},"eagerness":"moderate"}]}</script>` : ""}
    <script src="${escapeHtml(sitePath(basePath, "/assets/site.js"))}" defer></script>
  </head>
  <body${bodyClass}>
    <a class="skip-link" href="#main-content">Skip to content</a>
    ${renderHeader(page.route, basePath, locale, localizedRoutes)}
    <main id="main-content">${page.content}</main>
    ${usesTeachometryFooter || isMicroReviewPage ? "" : renderFooter(context.benchmark ?? ({
      statusLabel: "Developer Preview",
      dataset: { id: TUTOR_EVAL_DATASET_ID, version: TUTOR_EVAL_DATASET_VERSION },
    }), locale)}
  </body>
</html>
`;
  return prefixInternalPaths(
    localizeNavigationHrefs(localizeHtmlFragment(pageMarkup, locale), basePath, locale, localizedRoutes),
    basePath,
  );
}
