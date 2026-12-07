import type { PublicBenchmarkArtifacts } from "../../datasets/public.js";
import {
  ARCHIVE_PAGES,
  ARCHIVE_RECORD_TYPES,
  archivePlainText,
  archiveRecordPath,
  isArchivePublic,
  type Archive,
  type ArchiveRecord,
  type Bilingual,
} from "../archive.js";
import { escapeHtml, type SitePage } from "../html.js";
import type { SiteLocale } from "../i18n.js";
import { renderTeachometryFooter } from "./home.js";

/**
 * The Teachometry Archive's routes (/archive/, /archive/all/, /archive/questions/,
 * /archive/principles/ and one page per public research or thought record). The published pages
 * are built by website/prototypes/spectrum/tools/build-archive.mjs from the same records
 * (archive/records/*.json); these pages supply each route's search metadata and the generated
 * (legacy) build's page. Titles and descriptions are written here in both languages, and both the
 * search metadata and the published pages use them, so the two cannot drift apart.
 */
export const ARCHIVE_PAGE_COPY = {
  home: {
    title: { en: "Archive — Teachometry", zh: "档案馆 — Teachometry" },
    description: {
      en: "Teachometry’s research records, open questions, principles and ideas: where each came from, what evidence it rests on, what it changed, and how it was revised.",
      zh: "Teachometry 的研究档案、开放问题、原则与思想：每一条从哪里来，依据什么证据，改变了什么，又如何被修订。",
    },
  },
  all: {
    title: { en: "All records — Teachometry Archive", zh: "全部档案 — Teachometry 档案馆" },
    description: {
      en: "Every public record in the Teachometry Archive on one page, with its research, evidence and engineering status, by type and shelf.",
      zh: "Teachometry 档案馆的全部公开档案，一页列出研究进度、证据状态与工程状态，可按类型与书架查看。",
    },
  },
  questions: {
    title: { en: "Open questions — Teachometry Archive", zh: "开放问题 — Teachometry 档案馆" },
    description: {
      en: "Questions Teachometry has not yet answered: what exists, what is missing, and what would prove us wrong. None is a promise to deliver.",
      zh: "Teachometry 尚未回答的问题：已有什么、缺什么、什么结果会证明我们错了。任何一条都不是交付承诺。",
    },
  },
  principles: {
    title: { en: "Principles and methods — Teachometry Archive", zh: "原则与方法 — Teachometry 档案馆" },
    description: {
      en: "Where each principle Teachometry works by is written down, in the Charter, in repository rules or only in practice, quoted rather than restated.",
      zh: "Teachometry 遵循的每条原则写在哪里：宪章、仓库规则，或仅见于实践。只引用原文，不另行改写。",
    },
  },
} as const satisfies Record<keyof typeof ARCHIVE_PAGES, { title: Bilingual; description: Bilingual }>;

const pick = (text: Bilingual, locale: SiteLocale): string => (locale === "zh-CN" ? text.zh : text.en);

/** The first sentences of a text, up to about 160 characters, for a page description. */
function summary(text: string, zh: boolean): string {
  const plain = archivePlainText(text).replace(/\s+/gu, " ").trim();
  const sentences = plain.match(zh ? /[^。！？]+[。！？]?/gu : /[^.!?]+[.!?]?(?:\s|$)/gu) ?? [plain];
  let out = "";
  for (const sentence of sentences) {
    if (out !== "" && (out + sentence).length > (zh ? 90 : 170)) break;
    out += sentence;
  }
  return out.trim();
}

/** A record page's title and description, in both languages. */
export function archiveRecordCopy(record: ArchiveRecord): { title: Bilingual; description: Bilingual } {
  // the surface's one-sentence finding is what a shared link should say; without one, the abstract
  const first = record.surface?.finding ?? record.abstract ?? record.sections[0]?.blocks.map((block) => (block.kind === "p" ? block.text : undefined)).find((text) => text !== undefined) ?? record.line;
  return {
    title: {
      en: `${record.id}: ${archivePlainText(record.title.en)} — Teachometry Archive`,
      zh: `${record.id}：${archivePlainText(record.title.zh)} — Teachometry 档案馆`,
    },
    description: { en: summary(first.en, false), zh: summary(first.zh, true) },
  };
}

function page(route: string, copy: { title: Bilingual; description: Bilingual }, locale: SiteLocale, body: string, artifacts: PublicBenchmarkArtifacts): SitePage {
  const title = pick(copy.title, locale);
  const description = pick(copy.description, locale);
  return {
    title,
    titleIsSourceContent: true,
    description,
    route,
    content: `<div class="contact-page-content archive-page-content">
      <div data-source-content lang="${locale === "zh-CN" ? "zh-CN" : "en"}">
      <section class="contact-hero" aria-labelledby="archive-title">
        <div class="shell">
          <h1 id="archive-title">${escapeHtml(title.replace(/\s+—\s+Teachometry.*$/u, ""))}</h1>
          <p>${escapeHtml(description)}</p>
        </div>
      </section>
      <div class="shell">${body}</div>
      </div>
      ${renderTeachometryFooter(artifacts)}
    </div>`,
  };
}

/** Every Archive route for the given locale. Only records the founder approved appear. */
export function renderArchivePages(artifacts: PublicBenchmarkArtifacts, archive: Archive, locale: SiteLocale): SitePage[] {
  const records = archive.records.filter(isArchivePublic);
  const link = (record: ArchiveRecord): string => `<li><a href="/${archiveRecordPath(record.id)}">${escapeHtml(record.id)} · ${escapeHtml(archivePlainText(pick(record.title, locale)))}</a></li>`;
  const listOf = (items: readonly ArchiveRecord[]): string => (items.length === 0 ? "" : `<ul>${items.map(link).join("")}</ul>`);
  const byType = (Object.keys(ARCHIVE_RECORD_TYPES) as (keyof typeof ARCHIVE_RECORD_TYPES)[])
    .map((type) => {
      const items = records.filter((record) => record.type === type);
      return items.length === 0 ? "" : `<h2>${escapeHtml(pick(ARCHIVE_RECORD_TYPES[type].plural, locale))}</h2>${listOf(items)}`;
    })
    .join("");
  const pages: SitePage[] = [
    page(`/${ARCHIVE_PAGES.home}`, ARCHIVE_PAGE_COPY.home, locale, byType, artifacts),
    page(`/${ARCHIVE_PAGES.all}`, ARCHIVE_PAGE_COPY.all, locale, byType, artifacts),
    page(`/${ARCHIVE_PAGES.questions}`, ARCHIVE_PAGE_COPY.questions, locale, listOf(records.filter((record) => record.type === "question")), artifacts),
    page(`/${ARCHIVE_PAGES.principles}`, ARCHIVE_PAGE_COPY.principles, locale, `<ul>${archive.principles.map((principle) => `<li>${escapeHtml(archivePlainText(pick(principle.name, locale)))}</li>`).join("")}</ul>`, artifacts),
  ];
  for (const record of records) {
    if (record.type === "question") continue;
    const copy = archiveRecordCopy(record);
    const body = `<p>${escapeHtml(archivePlainText(pick(record.line, locale)))}</p>`;
    pages.push(page(`/${archiveRecordPath(record.id)}`, copy, locale, body, artifacts));
  }
  return pages;
}
