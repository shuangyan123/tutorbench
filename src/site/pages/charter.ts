import type { PublicBenchmarkArtifacts } from "../../datasets/public.js";
import { CHARTER_APPROVED_STATUS, isCharterApproved, type CharterDocument } from "../charter.js";
import { escapeHtml, type SitePage } from "../html.js";
import type { SiteLocale } from "../i18n.js";
import { renderTeachometryFooter } from "./home.js";

/**
 * The Teachometry Charter (/charter/). Its text is not written here: it is read from CHARTER.md and
 * CHARTER.zh-CN.md (src/site/charter.ts), the same files the published Spectrum page is built from
 * (website/prototypes/spectrum/tools/build-charter.mjs). This page supplies the route's search
 * metadata and the generated (legacy) build's page; the title and description are its only copy,
 * translated through SITE_ZH_CN_COPY.
 */
export const CHARTER_PAGE = {
  title: "The Teachometry Charter",
  description: "Teachometry's principles for research, evaluation, products and partnerships: human flourishing, access to education, integrity, openness and accountability.",
} as const;

export interface CharterEditions {
  readonly en: CharterDocument;
  readonly zh: CharterDocument;
}

export function renderCharterPage(artifacts: PublicBenchmarkArtifacts, editions: CharterEditions, locale: SiteLocale): SitePage {
  const charter = locale === "zh-CN" ? editions.zh : editions.en;
  const e = escapeHtml;
  const sections = charter.sections.map((section) => `<section id="${e(section.id)}" aria-labelledby="charter-${e(section.id)}-title">
          <h2 id="charter-${e(section.id)}-title">${section.numeral === undefined ? "" : `${e(section.numeral)}. `}${e(section.title)}</h2>
          ${section.blocks.map((block) => (block.kind === "list"
            ? `<ul>${block.items.map((item) => `<li>${e(item)}</li>`).join("")}</ul>`
            : `<p>${e(block.text)}</p>`)).join("\n          ")}
        </section>`).join("\n        ");
  const notes = charter.notes.map((note) => `<p id="note-${e(note.id)}"><strong>${e(note.title)}${locale === "zh-CN" ? "。" : "."}</strong> ${note.parts.map((part) => (part.href === undefined
    ? e(part.text)
    : `<a${note.id === "license" ? ' rel="license"' : ""} href="${e(part.href)}">${e(part.text)}</a>`)).join("")}</p>`).join("\n        ");
  // no version number at the top: a draft gives its status and date, an approved Charter its date alone
  const identity = isCharterApproved(charter)
    ? e(charter.date)
    : `${e(charter.revisions[0]?.status ?? charter.status)} · ${e(charter.date)}`;
  // an approved Charter is a dated work: published on its approval, modified on its latest revision
  const approval = editions.en.revisions.filter((revision) => revision.status === CHARTER_APPROVED_STATUS).at(-1)?.date;
  return {
    title: CHARTER_PAGE.title,
    description: CHARTER_PAGE.description,
    route: "/charter/",
    ...(approval === undefined ? {} : { seo: { type: "article", schemaType: "CreativeWork", headline: charter.title, publishedDate: approval, modifiedDate: charter.date } as const }),
    // the Charter's own text is source content: the interface dictionary must never rewrite it (the
    // shared footer outside it is interface copy, and is translated as on every other page)
    content: `<div class="contact-page-content charter-page-content">
      <div data-source-content lang="${locale === "zh-CN" ? "zh-CN" : "en"}">
      <section class="contact-hero" aria-labelledby="charter-title">
        <div class="shell">
          <h1 id="charter-title">${e(charter.title)}</h1>
          <p>${e(charter.alternateTitle)}</p>
          <p>${identity}</p>
        </div>
      </section>
      <div class="shell">
        ${sections}
        <p>${charter.closing.map((stanza) => stanza.map(e).join("<br>")).join("</p><p>")}</p>
        ${notes}
      </div>
      </div>
      ${renderTeachometryFooter(artifacts)}
    </div>`,
  };
}
