import type { PublicBenchmarkArtifacts } from "../../datasets/public.js";
import { escapeHtml, type SitePage } from "../html.js";
import { siteIcon as icon } from "../icons.js";
import { renderTeachometryFooter } from "./home.js";

/**
 * The Observatory: TutorBench's visual reading of an evaluation's files (tools/premium-dashboard/).
 * /observatory/ introduces it; /observatory/try/ is the tool itself, in demo mode on the synthetic
 * sample, read-only, under a security policy that allows no connection at all (security-policy.ts).
 * The tool page is not indexed: a search result should land on the page that explains it.
 *
 * The English copy lives here and its Chinese in SITE_ZH_CN_COPY. The published pages are set from
 * this same copy by website/prototypes/spectrum/tools/build-observatory.mjs; the pages below only
 * carry their titles, descriptions and robots rules into the published ones (spectrum-site.ts).
 */
export const OBSERVATORY_ROUTE = "/observatory/";
export const OBSERVATORY_TRY_ROUTE = "/observatory/try/";

/** The repository's own guide to the views and plates. */
export const OBSERVATORY_README = "https://github.com/shuangyan123/tutorbench/blob/main/tools/premium-dashboard/README.md";

export const OBSERVATORY = {
  title: "Observatory — Teachometry",
  description: "Read a TutorBench evaluation as an atlas: every conversation drawn as a specimen. Open the synthetic sample in your browser; your files never leave it.",
  nav: "Observatory",
  hero: {
    kicker: "Observatory · TutorBench",
    meta: "Synthetic sample · read-only",
    titleLead: "An evaluation,",
    titleAccent: "read as an atlas.",
    lede: "The Observatory reads the files a TutorBench run leaves behind and draws every conversation as a specimen. Numbered plates set the tutors side by side: who teaches well, which cards separate them, what it costs, and what still needs a person.",
    primary: "Open the sample",
    secondary: "Run it on your computer",
    plate: "Plate I",
    caption: "Rule-based outcomes by tutor. Synthetic sample, not a result from any model.",
    alt: "Plate I of the Observatory, drawn from the synthetic sample: five tutors, one row each, their pass rates from 96% down to 23% in large figures. Every conversation is a small drawn plant: open poppies for good outcomes, shedding ones for flawed, dry hanging heads for fails, red leaves where a turn gave the answer away, and buds that still need review.",
  },
  read: {
    kicker: "How to read it",
    titleLead: "One conversation,",
    titleAccent: "one specimen.",
    intro: "Each specimen is drawn from the run record itself, so the same file always draws the same plant.",
    parts: [
      ["Head", "The outcome by the rules, as a flower lives. A bud still needs a person and is not counted; the color of a flower means nothing."],
      ["Stem", "One node for each turn the tutor took."],
      ["Leaves", "How much help that turn gave, from 0 to 3."],
      ["Red leaf", "A turn that gave the answer away."],
    ],
    alt: "One specimen drawn larger: a dry, hanging head, a stem of seven turns, and leaves of different lengths, one of them red.",
  },
  views: {
    kicker: "Views",
    titleLead: "Several views,",
    titleAccent: "one set of files.",
    // name, what it holds, and the question it answers
    items: [
      ["Overview", "Six plates: outcomes by tutor, the turn at which it goes wrong, which cards separate the tutors, cost against pass rate, whether a new version did better, and what still needs you. Every tutor has a page of its own as well, down to the very sentence that went wrong.", "Who teaches well?"],
      ["Calibration and probes", "Whether the simulated student can be trusted, with the checker's report and the evidence it rests on.", "Can the simulated student be trusted?"],
      ["Compare", "Two setups side by side. A difference is read as the effect of a change only when exactly one thing differs.", "Did the change really help?"],
      ["All conversations", "Every run with its transcript, a search over what was said, and notes of your own.", "What was said, word for word?"],
      ["Run checks", "Whether each batch finished and what it cost, where the judges disagreed, and how far each pair of them agrees.", "Did it finish, and do the judges agree?"],
      ["Other evaluations", "TutorEval results, Tutor Health reports and P1 audits, each on its own plate in its own units, never added together.", "What do the other tests report?"],
      ["Workbench", "Plan a batch, see its cost bounds, follow its progress, stop it between jobs and resume it. On this site it is read-only; it runs on your computer.", "What will the next batch cost, and how far is it?"],
    ],
  },
  privacy: {
    kicker: "Your files",
    titleLead: "Read in your browser,",
    titleAccent: "never uploaded.",
    text: "Open an evaluation data folder and the page reads it inside this tab. The tool's page on this site loads its own scripts, pictures and type, and its scripts are not allowed to connect to anything, this site included, so a file opened there has nowhere to go. Notes you write stay in this browser.",
    policy: "The tool page's security policy",
  },
  local: {
    kicker: "On your computer",
    titleLead: "Three steps",
    titleAccent: "to run it yourself.",
    intro: "The local version adds the workbench: it plans a batch with TutorBench's own commands and runs it as an offline replay.",
    steps: [
      ["# 1. Clone the repository", ["git clone https://github.com/shuangyan123/tutorbench.git", "cd tutorbench"]],
      ["# 2. Install and build", ["npm ci", "npm run build"]],
      ["# 3. Start the Observatory, then open the address it prints", ["npm run observatory"]],
    ],
    facts: ["Node 24 · git", "Offline replay only: no paid API is called", "Ctrl+C stops it and removes its temporary folder"],
    note: "Paid and live runs are never started from the page: they go through the PowerShell launcher and its authorization, by hand.",
    readme: "How each view and plate is read",
  },
  limits: {
    kicker: "Read with care",
    title: "What the sample is not.",
    items: [
      "The sample is synthetic: made by the premium runner in offline replay, with scripted tutors, students and judges. It is not a result from any model.",
      "The Observatory shows what the files say. It does not score, rank or certify anything.",
      "Developer Preview: views and file formats may still change.",
    ],
  },
  next: {
    kicker: "Go further",
    title: "Next steps",
    links: [
      ["Run TutorBench", "/run/", "Run an evaluation locally, then read its files here."],
      ["Benchmark", "/data/", "The public dataset, its coverage and its versions."],
      ["Docs", "/docs/", "Setup, configuration, and usage guides."],
    ],
  },
  /** where other pages point to it */
  entry: "Read a run's files as an atlas, in your browser.",
  tool: {
    title: "Observatory: synthetic sample — Teachometry",
    description: "The Observatory in your browser, opened on a synthetic sample. Read-only: files you open are read in this tab and never uploaded.",
    back: "About the Observatory",
  },
} as const;

export function renderObservatoryPage(artifacts: PublicBenchmarkArtifacts): SitePage {
  const c = OBSERVATORY;
  const e = escapeHtml;
  return {
    title: c.title,
    description: c.description,
    route: OBSERVATORY_ROUTE,
    content: `<div class="contact-page-content">
      <section class="contact-hero" aria-labelledby="observatory-title">
        <div class="shell">
          <p class="eyebrow">${e(c.nav)}</p>
          <h1 id="observatory-title">${e(c.hero.titleLead)}<br><em>${e(c.hero.titleAccent)}</em></h1>
          <p class="contact-lede">${e(c.hero.lede)}</p>
          <p><a class="button button-primary" href="${OBSERVATORY_TRY_ROUTE}">${e(c.hero.primary)} ${icon("arrow")}</a></p>
        </div>
      </section>
      ${renderTeachometryFooter(artifacts)}
    </div>`,
  };
}

export function renderObservatoryTryPage(artifacts: PublicBenchmarkArtifacts): SitePage {
  const c = OBSERVATORY;
  const e = escapeHtml;
  return {
    title: c.tool.title,
    description: c.tool.description,
    route: OBSERVATORY_TRY_ROUTE,
    seo: { noIndex: true },
    content: `<div class="contact-page-content">
      <section class="contact-hero" aria-labelledby="observatory-try-title">
        <div class="shell">
          <h1 id="observatory-try-title">${e(c.nav)}</h1>
          <p class="contact-lede">${e(c.tool.description)}</p>
          <p><a class="text-link" href="${OBSERVATORY_ROUTE}">${e(c.tool.back)}</a></p>
        </div>
      </section>
      ${renderTeachometryFooter(artifacts)}
    </div>`,
  };
}
