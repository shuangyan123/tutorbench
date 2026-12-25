import type { PublicBenchmarkArtifacts } from "../../datasets/public.js";
import { escapeHtml, type SitePage } from "../html.js";
import { renderTeachometryFooter } from "./home.js";

/**
 * Back issues. The homepage is an issue of a magazine: a cover, one question, its contents. When the next
 * one comes out, the last one moves to an address of its own and stays as it was published.
 *
 * The published pages are website/prototypes/spectrum/issues/ (the list is set by tools/build-issues.mjs);
 * the pages below only carry their titles and descriptions into the published ones (spectrum-site.ts).
 */
export const ISSUES_ROUTE = "/issues/";

export const PAST_ISSUES = [
  { route: "/issues/1/", title: "Teachometry, Vol. 0 No. 1: Knowing the answer is not teaching", description: "The first issue of Teachometry, November 2026, kept as it was published: one tutoring reply, read five ways." },
] as const;

const TITLE = "Back issues — Teachometry";
const DESCRIPTION = "Every issue of Teachometry, kept as it was published. Each one has a cover of its own and asks one question.";

const pageContent = (artifacts: PublicBenchmarkArtifacts, heading: string, lede: string, links: readonly (readonly [string, string])[]): string => `<div class="contact-page-content">
      <section class="contact-hero" aria-labelledby="issues-title">
        <div class="shell">
          <h1 id="issues-title">${escapeHtml(heading)}</h1>
          <p class="contact-lede">${escapeHtml(lede)}</p>
          ${links.map(([href, text]) => `<p><a class="text-link" href="${href}">${escapeHtml(text)}</a></p>`).join("")}
        </div>
      </section>
      ${renderTeachometryFooter(artifacts)}
    </div>`;

export function renderIssuesPage(artifacts: PublicBenchmarkArtifacts): SitePage {
  return {
    title: TITLE,
    description: DESCRIPTION,
    route: ISSUES_ROUTE,
    content: pageContent(artifacts, "Back issues", DESCRIPTION, PAST_ISSUES.map(({ route, title }) => [route, title] as const)),
  };
}

export function renderPastIssuePages(artifacts: PublicBenchmarkArtifacts): readonly SitePage[] {
  return PAST_ISSUES.map(({ route, title, description }) => ({
    title,
    description,
    route,
    content: pageContent(artifacts, title, description, [[ISSUES_ROUTE, "Back issues"]]),
  }));
}
