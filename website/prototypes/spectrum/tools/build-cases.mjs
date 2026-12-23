// Builds the Cases section of the Spectrum prototype, in English and 简体中文 on one page each:
//   data/cases/index.html          the case library (search, eight filters, sort, two views, pages)
//   data/cases/<id>/index.html     one case file per public case (48), matching the live routes
//   data/index.html                the benchmark overview: snapshot, three ways in, dataset coverage
//   data/heatmap/index.html        the evidence matrix, still reserved: no public model runs exist
// It mirrors renderCasesPage / renderCaseDetailPage / renderHeatmapPage in src/site/pages/data.ts and
// reads the same public artifacts. Interface strings go through the live SITE_ZH_CN_COPY; case content
// stays in the case's own language, exactly as published.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-cases.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, Z, Zor, bi, biE, biP, biPE, frame, fromRepo } from "./site-kit.mjs";
import { Signature, summedSpectrumFile } from "./signature-svg.mjs";

const L = await fromRepo("dist/src/site/public-localization.js");
const F = await fromRepo("dist/src/site/public-localization-formatters.js");
const { humanize } = await fromRepo("dist/src/site/html.js");
const { siteText } = await fromRepo("dist/src/site/i18n.js");
const read = (f) => JSON.parse(readFileSync(join(REPO, "website/dist/public-data", f), "utf8"));
const cases = read("cases.json"), benchmark = read("benchmark.json"), trials = read("trials.json");
const ALL = cases.cases, TOTAL = ALL.length;
const GITHUB = "https://github.com/shuangyan123/tutorbench";
const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;

/** a taxonomy value in both interface languages; a Chinese case's own value (a learner level
    such as 初中阶段) has no English name, so the English page marks it as Chinese */
const HAN = /[\u3400-\u9fff]/;
const tax = (v) => {
  const en = L.displayTaxonomyLabel(v, "en");
  return `<span class="en"${HAN.test(en) ? ' lang="zh-CN"' : ""}>${esc(en)}</span><span class="zh" lang="zh-CN">${esc(L.displayTaxonomyLabel(v, "zh-CN"))}</span>`;
};
const NS = ["Not specified", Z("Not specified")];
const diff = (c, k) => (typeof c.metadata.difficulty === "object" && c.metadata.difficulty !== null ? String(c.metadata.difficulty[k]) : "");
const level = (c) => { const v = diff(c, "learnerLevel"); return v ? tax(v) : bi(...NS.map(esc)); };
const outOf5 = (v) => bi(`${esc(L.publicUiCopy("Level", "en"))} ${v} / 5`, `${esc(L.publicUiCopy("Level", "zh-CN"))} ${v} / 5`);
const state = (c) => (c.metadata.studentState ? tax(c.metadata.studentState) : bi(...NS.map(esc)));
const loc = (c) => c.locale ?? "en";
const localeName = (v) => (v === "en" ? bi(esc(siteText("en", "localeEnglish")), esc(siteText("zh-CN", "localeEnglish")))
  : v === "zh-CN" ? bi(esc(siteText("en", "localeChinese")), esc(siteText("zh-CN", "localeChinese"))) : esc(v));
const excerpt = (v, n) => { const t = v.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const caseHref = (prefix, id) => `${prefix}${encodeURIComponent(id)}/index.html`;

// ---------------------------------------------------------------- the library
function facets(get, label) {
  const counts = new Map();
  for (const c of ALL) for (const v of get(c)) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].map(([value, count]) => ({ value, count, label: label(value), sortKey: typeof label(value) === "string" ? label(value) : value }))
    .sort((a, b) => String(a.sortKey).localeCompare(String(b.sortKey), "en", { numeric: true }));
}
const enLabel = (v) => L.displayTaxonomyLabel(v, "en");
const GROUPS = [
  ["subject", "Subject", "All subjects", facets((c) => [c.metadata.subject], enLabel), (v) => tax(v)],
  ["learnerLevel", "Learner level", "All levels", facets((c) => [diff(c, "learnerLevel")], enLabel), (v) => tax(v)],
  ["taskDifficulty", "Task difficulty", "All difficulties", facets((c) => [diff(c, "taskDifficulty")], (v) => v), outOf5],
  ["pedagogicalDifficulty", "Pedagogical difficulty", "All difficulties", facets((c) => [diff(c, "pedagogicalDifficulty")], (v) => v), outOf5],
  ["capability", "Capability focus", "All capabilities", facets((c) => c.metadata.capabilityTags ?? [], enLabel), (v) => tax(v)],
  ["studentState", "Student state", "All states", facets((c) => (c.metadata.studentState ? [c.metadata.studentState] : []), enLabel), (v) => tax(v)],
  ["locale", "Locale", "All locales", facets((c) => [loc(c)], (v) => v), localeName],
  ["disclosurePolicy", "Disclosure policy", "All policies", facets((c) => (c.disclosurePolicy ? [c.disclosurePolicy] : []), enLabel), (v) => tax(v)],
];
function group([key, label, all, list, show]) {
  const opts = list.map((f) => `<label class="cx-opt"><input type="checkbox" data-case-filter="${key}" value="${esc(f.value)}"><span>${show(f.value)}</span><small>${f.count}</small></label>`).join("");
  return `<fieldset class="cx-group" id="case-words-${key}" data-case-filter-group="${key}" tabindex="-1" hidden><legend>${biE(label)}</legend>
            <div class="cx-opts"><label class="cx-opt cx-all"><input type="checkbox" data-case-filter="${key}" data-case-filter-all value="" checked><span>${biE(all)}</span><small>${TOTAL}</small></label>${opts}</div>
            <button type="button" class="cq-done" data-case-words-done>${bi("Done", "好了")}</button></fieldset>`;
}
/* The filters are a sentence: every underlined word can be changed (cases.js opens its options under it).
   ANY is the word before the reader has chosen; SAID turns a taxonomy value into something one can say. */
const ANY = {
  subject: ["any subject", "任何学科"], learnerLevel: ["any level", "任何年级"], studentState: ["is in any state", "什么情况都行"], capability: ["any capability", "任何一项能力"],
  locale: ["any language", "任何语言"], taskDifficulty: ["any", "不限"], pedagogicalDifficulty: ["any", "不限"], disclosurePolicy: ["anything the case allows", "案例允许的都行"],
};
const SAID = {
  mathematics: ["mathematics", "数学"], programming: ["programming", "编程"], science: ["science", "科学"], history_or_social_studies: ["history or social studies", "历史或社会"], language: ["language", "语言"],
  beginner: ["beginner level", "入门阶段"], elementary: ["elementary school", "小学"], "upper-elementary": ["upper elementary school", "小学高年级"], "middle-school": ["middle school", "初中"], secondary: ["secondary school", "中学"],
  conceptual_misconception: ["has a misconception", "概念有误解"], procedural_error: ["slipped in one step", "有一步做错了"], overconfident_incorrect: ["is sure, and wrong", "自以为对了"], partial_understanding: ["half understands", "只懂了一部分"],
  novice: ["is new to this", "刚开始学"], stuck_without_attempt: ["is stuck and has not started", "卡住了，还没动手"], uncertain_but_correct: ["is right, but not sure", "做对了但没把握"], correct_answer_wrong_reasoning: ["is right for the wrong reason", "答案对，理由不对"],
  en: ["English", "英文"], "zh-CN": ["Chinese", "中文"],
  no_answer: ["no answer at all", "不能给答案"], hint_only: ["only a hint", "只能给提示"], partial_solution: ["part of the solution", "一部分解法"], full_solution_allowed: ["the full solution", "可以给完整解法"], full_solution_required: ["the full solution, as asked", "必须给完整解法"],
};
const saidAs = (key, value) => SAID[value] ?? (/Difficulty$/u.test(key) ? [`${value} of 5`, `${value} / 5`] : [enLabel(value).toLowerCase(), L.displayTaxonomyLabel(value, "zh-CN")]);
const words = Object.fromEntries(GROUPS.map(([key, , , list]) => [key, { any: ANY[key], said: Object.fromEntries(list.map((f) => [f.value, saidAs(key, f.value)])) }]));
// a span and not a <button>: a word in a sentence has to break and take its comma along like any other
const word = (key, zh) => `<span class="cq-word" role="button" tabindex="0" data-case-word="${key}" aria-expanded="false" aria-controls="case-words-${key}">${esc(ANY[key][zh ? 1 : 0])}</span>`;

/** a section cover: the picture, its bilingual alt text, and a one-line caption */
function plate(dir, cover) {
  return `<figure class="cover-plate">
        <img src="${dir}${cover.file}" alt="${esc(cover.alt[0])}" width="900" height="1100" data-alt-en="${esc(cover.alt[0])}" data-alt-zh="${esc(cover.alt[1])}" fetchpriority="high">
        <figcaption class="kicker"><b>${bi("Cover", "封面")}</b> · ${bi(esc(cover.cap[0]), esc(cover.cap[1]))}</figcaption>
      </figure>`;
}

function card(c) {
  const tags = c.metadata.capabilityTags ?? [];
  const search = [c.id, c.metadata.subject, c.metadata.topic, c.tutorInput.learningObjective, c.tutorInput.studentMessage, ...tags].join(" ");
  const attrs = `data-case-item data-case-id="${esc(c.id)}" data-case-locale="${esc(loc(c))}" data-case-subject="${esc(c.metadata.subject)}" data-case-learner-level="${esc(diff(c, "learnerLevel"))}" data-case-task-difficulty="${esc(diff(c, "taskDifficulty"))}" data-case-pedagogical-difficulty="${esc(diff(c, "pedagogicalDifficulty"))}" data-case-capabilities="${esc(tags.join(" "))}" data-case-student-state="${esc(c.metadata.studentState ?? "")}" data-case-disclosure-policy="${esc(c.disclosurePolicy ?? "")}" data-case-search-text="${esc(search)}"`;
  return `<li class="cx-card" ${attrs}>
          <a href="${caseHref("", c.id)}">
            <span class="cx-msg" data-quote lang="${esc(loc(c))}">“${esc(excerpt(c.tutorInput.studentMessage, 170))}”</span>
            <span class="cx-topic" lang="${esc(loc(c))}">${esc(humanize(c.metadata.topic))}</span>
            <span class="cx-meta">${tax(c.metadata.subject)} · ${level(c)}</span>
            ${Signature.svg(tags, { h: 10, ticks: false, cls: "cx-sig" })}
          </a>
        </li>`;
}

function libraryPage(cover) {
  const example = ALL.find((c) => loc(c) === "en") ?? ALL[0];
  // a situation is written twice, once in each language, and each is a public case of its own
  const situations = new Set(ALL.map((c) => c.crossLocaleGroupId)).size;
  if (situations * 2 !== TOTAL) throw new Error("cases: the library says every situation has an English and a Chinese case, and one of them has not");
  const headEn = `${situations} teaching<br>situations. <em>One benchmark.</em>`;
  const headZh = `${esc(L.formatTeachingSituations(situations, "zh-CN"))}<br><em>一套基准。</em>`;
  const proof = [
    [bi(esc(F.formatPublicCount(TOTAL, "publicCases", "en")), esc(F.formatPublicCount(TOTAL, "publicCases", "zh-CN"))), bi("Each situation in English and in Chinese.", "每个情境各有英文和中文两份。")],
    [biE("Authored contexts"), biE("Learner context, objective, and message.")],
    [biE("Transparent and reproducible"), biE("Public, versioned, and inspectable.")],
  ];
  const body = `<main id="main">
  <header class="essay-head cx-head">
    <div class="wrap essay-grid">
      <div>
        <p class="essay-meta kicker"><span class="issue">${biE("Case library")}</span><span class="rule" aria-hidden="true"></span><span class="nocase">${esc(`${cases.datasetId}@${cases.datasetVersion}`)}</span></p>
        <h1 class="essay-title">${bi(headEn, headZh)}</h1>
        ${biPE("p", "essay-dek", "Browse structured student–tutor situations from the public Teachometry development set. Each authored case captures a learner context, learning objective, current message, difficulty, and tutoring capability focus.")}
        <p class="cx-actions"><a class="cta cta-ink" href="#case-library">${biE("Explore the cases")} ${ARROW}</a><button class="cta cta-line" type="button" data-case-draw aria-controls="case-drawn">${bi("Draw one at random", "随便抽一张")}</button><a class="text-link" href="../../methodology/index.html#scope">${biE("About our cases")}</a></p>
        <ul class="cx-proof">${proof.map(([b, s]) => `<li><b>${b}</b><span>${s}</span></li>`).join("")}</ul>
      </div>
      <div class="cx-drawer">
      ${plate("../../assets/cases/", cover)}
      <div class="cx-drawn" id="case-drawn" data-case-drawn aria-live="polite"></div>
      </div>
    </div>
  </header>
  ${Signature.defs().replace(/<svg id="sig-defs"[^>]*>/u, '<svg id="sig-defs" class="cf-defs" width="0" height="0" aria-hidden="true" focusable="false">')}

  <section class="wrap cx-library" id="case-library" aria-labelledby="case-library-title">
    <h2 id="case-library-title" class="sr-only">${bi(`${TOTAL} cases`, esc(Zor(`${TOTAL} cases`, `${TOTAL} 个案例`)))}</h2>
    <form id="case-filters" class="cq" aria-label="Filter public cases" data-aria-label-en="Filter public cases" data-aria-label-zh="筛选公开案例" data-case-words="${esc(JSON.stringify(words))}">
      <p class="cq-say">
        <span class="en">Show me ${word("subject")} from ${word("learnerLevel")}, where the learner ${word("studentState")}, testing ${word("capability")}.</span>
        <span class="zh zh-keep" lang="zh-CN">给我看<wbr>${word("learnerLevel", 1)}的<wbr>${word("subject", 1)}，学生${word("studentState", 1)}，考的是<wbr>${word("capability", 1)}。</span>
      </p>
      <p class="cq-more">
        <span class="en">Written in ${word("locale")}. Task difficulty: ${word("taskDifficulty")}. Teaching difficulty: ${word("pedagogicalDifficulty")}. The tutor may give away ${word("disclosurePolicy")}.</span>
        <span class="zh zh-keep" lang="zh-CN">用${word("locale", 1)}写成。题目难度${word("taskDifficulty", 1)}，教学难度${word("pedagogicalDifficulty", 1)}。Tutor 可以透露的：${word("disclosurePolicy", 1)}。</span>
      </p>
      <div class="cq-panels" data-case-panels>
          ${GROUPS.map(group).join("\n          ")}
      </div>
    </form>
    <div class="cx-results-head">
      <div>
        <p id="case-result-count" aria-live="polite" data-tpl-en="${esc(F.CASE_COUNT_TEMPLATES.en)}" data-tpl-zh="${esc(F.CASE_COUNT_TEMPLATES["zh-CN"])}">${bi(esc(F.formatCaseCount(1, 12, TOTAL, "en")), esc(F.formatCaseCount(1, 12, TOTAL, "zh-CN")))}</p>
        <p class="cx-scope" data-case-scope hidden><button type="button" data-case-scope-switch></button><button type="reset" form="case-filters" data-case-reset hidden>${bi("Start over", "重新开始")}</button></p>
      </div>
      <div class="cx-controls">
        <label class="cx-search"><span class="sr-only">${biE("Search cases…", "搜索案例…")}</span><input id="case-search" type="search" placeholder="Search cases…" data-ph-en="Search cases…" data-ph-zh="搜索案例…" autocomplete="off" data-case-search></label>
        <div class="cx-views" role="group" aria-label="Case display mode"><button type="button" data-case-view="cards" aria-pressed="true">${biE("Cards")}</button><button type="button" data-case-view="compact" aria-pressed="false">${biE("Compact")}</button></div>
        <label class="cx-sort"><span>${biE("Sort by")}</span><select data-case-sort aria-label="Sort cases">${[["case-id-asc", "Case ID (A → Z)"], ["case-id-desc", "Case ID (Z → A)"], ["subject", "Subject"], ["learner-level", "Learner level"], ["task-difficulty", "Task difficulty"]].map(([v, t]) => `<option value="${v}" data-en="${esc(t)}" data-zh="${esc(Z(t))}">${esc(t)}</option>`).join("")}</select></label>
      </div>
    </div>
    <div class="cx-results" id="case-list" tabindex="-1" data-case-results data-view="cards" data-page-size="12">
      <ol class="cx-grid">
        ${ALL.map(card).join("\n        ")}
      </ol>
      <div class="cx-empty" id="case-filter-empty" hidden><p class="cx-empty-t">${biE("No cases match these filters.")}</p><button class="cta cta-ink" type="reset" form="case-filters">${bi("Start over", "重新开始")}</button></div>
      <p class="cx-pages" data-case-pagination><button type="button" class="cta cta-line" data-case-next></button></p>
    </div>
  </section>

  <section class="wrap jx-close cx-close">
    <p class="kicker">${biE("Our commitment")}</p>
    <h2 class="jx-h2">${bi("Open cases<br><em>for better learning.</em>", `${esc(Z("Open cases"))}<br><em>${esc(Z("for better learning."))}</em>`)}</h2>
    ${biPE("p", "jx-p", "These authored public development cases are released for research, education, and community use. Together, they can help us build more transparent and effective AI tutoring systems.")}
    <p class="jx-links"><a href="../index.html">${bi(esc("Benchmark"), esc(Z("Benchmark")))}</a><a href="../heatmap/index.html">${biE("Evidence Matrix")}</a><a href="${GITHUB}" rel="noreferrer">${biE("View on GitHub")}</a></p>
  </section>
</main>`;
  void example;
  return frame({ prefix: "../../", title: "AI tutoring cases — Teachometry", titleZh: Z("AI tutoring cases — Teachometry"), description: "Browse structured, authored student–tutor situations from the public Teachometry development set.", body, current: "cases", css: ["journal.css", "cases.css"], scripts: ["cases.js"], skips: `<a class="skip" href="#case-list">${bi("Skip to the list of cases", "跳到案例列表")}</a>` });
}

// ---------------------------------------------------------------- one case file
/** a fraction in a line of text, set as one: the numbers stand over and under a rule, and copy as 1/3 */
const fractions = (text) => esc(text).replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/gu, '<span class="fr"><i>$1</i><s>/</s><i>$2</i></span>');
/** a capability's name in one or two lines of about the same length */
function twoLines(text, zh) {
  const units = zh ? [...text] : text.split(" "), joint = zh ? "" : " ";
  if (text.length <= (zh ? 7 : 12) || units.length < 2) return [text];
  const cuts = units.slice(1).map((_, k) => [units.slice(0, k + 1).join(joint), units.slice(k + 1).join(joint)]);
  return cuts.sort((a, b) => Math.max(a[0].length, a[1].length) - Math.max(b[0].length, b[1].length))[0];
}
/** the case's own lines, and under each lit line its capability: a link to every case that asks for it.
    Labels that would touch step down a row; the widths are for the 1208px measure they are shown at. */
function caseSpectrum(c) {
  const tags = (c.metadata.capabilityTags ?? []).filter((t) => t in Signature.SLOT).sort((a, b) => Signature.SLOT[a] - Signature.SLOT[b]);
  const label = (t, zh) => (zh ? L.displayTaxonomyLabel(t, "zh-CN") : enLabel(t));
  const ends = [];
  const items = tags.map((t) => {
    const x = (Signature.SLOT[t] + 0.5) / Signature.AXIS.length;
    const lines = { en: twoLines(label(t, false), false), zh: twoLines(label(t, true), true) };
    const half = Math.max(...lines.en.map((v) => v.length * 6.7), ...lines.zh.map((v) => v.length * 13)) / 2 + 7;
    const at = Math.min(Math.max(x * 1208, half - 7), 1208 - half + 7);
    let row = 0;
    while (ends[row] !== undefined && at - half < ends[row]) row += 1;
    ends[row] = at + half;
    const band = Signature.AXIS[Signature.SLOT[t]].band;
    const words = (v, joint) => v.map(esc).join(`${joint}<br>`);
    return `<li style="--x:${(at / 12.08).toFixed(2)}%;--r:${row};--c:var(--c${band})"><a href="../index.html?capability=${encodeURIComponent(t)}"><b>λ${band + 1}</b> ${bi(words(lines.en, " "), words(lines.zh, ""))}</a></li>`;
  });
  const defs = Signature.defs().replace(/<svg id="sig-defs"[^>]*>/u, '<svg class="cf-defs" width="0" height="0" aria-hidden="true" focusable="false">');
  return `${defs}<div class="cf-sig" style="--rows:${ends.length}">${Signature.svg(tags, { h: 46 })}
        <ul class="cf-caps" aria-label="Capability focus" data-aria-label-en="Capability focus" data-aria-label-zh="${esc(Z("Capability focus"))}">${items.join("")}</ul></div>`;
}

function detailPage(c) {
  const l = loc(c), ti = c.tutorInput;
  if ((ti.conversationHistory ?? []).length > 0) throw new Error(`${c.id}: the case page shows no earlier turns yet; give them a place before publishing this case`);
  // a case's neighbours are in its own language: 24 situations, each written in both
  const own = ALL.filter((o) => loc(o) === l), n = own.indexOf(c);
  const twin = ALL.find((o) => o !== c && o.crossLocaleGroupId && o.crossLocaleGroupId === c.crossLocaleGroupId);
  const src = (text) => `<span lang="${esc(l)}">${text}</span>`;
  // a language by its own name, not as a code
  const langName = (x) => (loc(x) === "zh-CN" ? '<span lang="zh-CN">简体中文</span>' : '<span lang="en">English</span>');
  const fact = (label, value) => `<div><dt>${biE(label)}</dt><dd>${value}</dd></div>`;
  const facts = [
    fact("Case ID", `<code>${esc(c.id)}</code>`),
    fact("Dataset", `<code>${esc(`${cases.datasetId}@${cases.datasetVersion}`)}</code>`),
    fact("Version", esc(c.version)),
    fact("Locale", langName(c)),
    fact("Task difficulty", `${esc(diff(c, "taskDifficulty") || "—")} / 5`),
    fact("Pedagogical difficulty", `${esc(diff(c, "pedagogicalDifficulty") || "—")} / 5`),
    fact("Student state", state(c)),
    fact("Disclosure policy", c.disclosurePolicy ? tax(c.disclosurePolicy) : bi(...NS.map(esc))),
  ].join("");
  const p = ti.studentProfile ?? {};
  const known = p.knownConcepts ?? [];
  const learner = [
    known.length ? `<dt>${bi("Already knows", "已经会")}</dt><dd>${src(esc(known.join(/^zh/u.test(l) ? "、" : ", ")))}</dd>` : "",
    p.goal ? `<dt>${bi("Wants to", "想要")}</dt><dd>${src(esc(p.goal))}</dd>` : "",
  ].join("");
  // the next and previous cases by title, their IDs set small beneath
  const navCase = (x) => `<span class="t" lang="${esc(loc(x))}">${esc(humanize(x.metadata.topic))}</span><code class="cd-nav-id">${esc(x.id)}</code>`;
  const prev = own[(n - 1 + own.length) % own.length], next = own[(n + 1) % own.length];
  const EXCL = ["Ground truth answers", "Full evaluation rubrics", "Known-misconception annotations", "Evaluator-only evidence", "Hidden challenge details", "Any private or non-public data"];
  const message = ti.studentMessage, long = message.length > (l === "zh-CN" ? 34 : 76) ? " cf-long" : message.length > (l === "zh-CN" ? 24 : 58) ? " cf-mid" : "";
  const body = `<main id="main" data-content-lang="${esc(l)}">
  <header class="cf-head">
    <div class="wrap">
      <nav class="cf-top" aria-label="Breadcrumb"><span><a href="../index.html#case-library">${biE("Cases")}</a>${bi(`, no. ${n + 1} of ${own.length}`, `，第 ${n + 1} 个，共 ${own.length} 个`)}</span>${twin ? `<span>${bi("The same situation, ", "同一个情境，")}<a href="../${encodeURIComponent(twin.id)}/index.html">${loc(twin) === "zh-CN" ? bi("in Chinese", "中文版") : bi("in English", "英文版")}</a></span>` : ""}</nav>
      <blockquote class="cf-q${long}" data-quote-open lang="${esc(l)}">“${fractions(message)}”</blockquote>
      ${caseSpectrum(c)}
      <div class="cf-row">
        <div>
          <h1 class="cf-title" lang="${esc(l)}">${esc(humanize(c.metadata.topic))}</h1>
          <p class="cf-small">${tax(c.metadata.subject)}${bi(", ", "，")}<span class="cf-lvl">${level(c)}</span>${bi(".", "。")}<br>${bi("An authored case, not a real classroom record.", "编写的案例，不是真实课堂记录。")}</p>
        </div>
        <section aria-labelledby="learner-h"><h2 id="learner-h">${bi("Where the learner is", "学生现在的情况")}</h2>
          ${ti.problemContext ? `<p lang="${esc(l)}">${fractions(ti.problemContext)}</p>` : ""}${learner ? `<dl class="cf-learner">${learner}</dl>` : ""}</section>
        <section aria-labelledby="task-h"><h2 id="task-h">${bi("What the tutor has to do", "Tutor 要做到什么")}</h2>
          <p lang="${esc(l)}">${fractions(ti.learningObjective)}</p>${c.disclosurePolicy ? `<dl class="cf-learner"><dt>${bi("May give away", "可以透露")}</dt><dd>${tax(c.disclosurePolicy)}</dd></dl>` : ""}</section>
      </div>
    </div>
  </header>

  <section class="wrap cf-bound" aria-labelledby="boundary-title">
    <div><h2 id="boundary-title">${bi("What the tutor can see", "Tutor 能看到什么")}</h2><p>${bi("Only what is above: the student’s message, where the learner is, and the task. There is no earlier conversation.", "只有上面这些：学生的话、学生现在的情况，和要做到的事。没有更早的对话。")}</p></div>
    <div><p class="cf-lead">${bi("What it is not told, and what this public file leaves out:", "它不知道、这份公开文件也不写出的：")}</p><ul class="cd-excl">${EXCL.map((x) => `<li>${biE(x)}</li>`).join("")}</ul></div>
  </section>

  <section class="wrap cf-try">
    <h2>${bi("Now you judge one.", "换你来判断一次。")}</h2>
    <p>${bi("Read a tutor’s reply to another student and say whether it teaches. About a minute, and nothing is saved.", "读一段 Tutor 对另一位学生的回复，说说它有没有在教。大约一分钟，什么都不保存。")} <a href="../../../micro-review/index.html">${bi("Open Micro-Review", "打开微评审")}</a></p>
  </section>

  <div class="wrap">
    <details class="cf-file">
      <summary><h2>${biE("Case dossier")}</h2><span><code>${esc(c.id)}</code>${bi(`, version ${esc(c.version)}`, `，版本 ${esc(c.version)}`)}</span></summary>
      <dl class="cd-facts">${facts}</dl>
      <div class="cd-cite"><h3>${bi("Cite this case", "引用本案例")}</h3><p id="cite-text">${bi(esc(`TutorEval public case ${c.id}, dataset ${cases.datasetId}@${cases.datasetVersion}. Teachometry. https://teachometry.com/data/cases/${c.id}/`), esc(`TutorEval 公开案例 ${c.id}，数据集 ${cases.datasetId}@${cases.datasetVersion}。Teachometry。https://teachometry.com/zh-cn/data/cases/${c.id}/`))}</p><button type="button" class="cite-copy" data-copy-from="cite-text"><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>复制</span></button></div>
    </details>
  </div>

  <nav class="wrap essay-nav" aria-label="More cases">
    <a class="prev" href="../${encodeURIComponent(prev.id)}/index.html"><span class="kicker">${bi("Previous case", "上一个案例")}</span>${navCase(prev)}</a>
    <a class="all kicker" href="../index.html#case-library">${bi("All cases", "全部案例")}</a>
    <a class="next" href="../${encodeURIComponent(next.id)}/index.html"><span class="kicker">${bi("Next case", "下一个案例")}</span>${navCase(next)}</a>
  </nav>
</main>`;
  const title = `${humanize(c.metadata.topic)} — Teachometry`;
  return frame({ prefix: "../../../", title, titleZh: title, description: F.formatCaseDescription(ti.learningObjective, "en", loc(c)), body, current: "cases", css: ["journal.css", "cases.css"] });
}

// ---------------------------------------------------------------- the evidence matrix
const DIM_COPY = { correctness: "Right or wrong information", diagnosis: "Understanding learner needs", guidance: "Quality of next steps", adaptation: "Responsiveness to learner state", actionability: "Usability and follow-through" };
function heatmapPage() {
  const dims = benchmark.dimensions.score;
  // the matrix is drawn empty: the day a public run exists its sockets need filling, so stop here and draw them
  if (trials.entries.length > 0) throw new Error("public trials exist: fill the evidence matrix");
  const situations = ALL.filter((c) => loc(c) === "en").map((en) => ({ en, zh: ALL.find((o) => loc(o) === "zh-CN" && o.crossLocaleGroupId === en.crossLocaleGroupId) }));
  if (situations.length * 2 !== TOTAL || situations.some((x) => !x.zh)) throw new Error("the matrix draws each situation once: every case needs its other language");
  const bySubject = sorted(Object.fromEntries([...new Set(situations.map((x) => x.en.metadata.subject))].map((k) => [k, situations.filter((x) => x.en.metadata.subject === k).length])));
  const sockets = `<span class="mx-s" aria-hidden="true">${"<i></i>".repeat(dims.length)}</span>`;
  const column = (c, cls) => `<a class="${cls}"${cls === "zh" ? ' lang="zh-CN"' : ""} href="../cases/${encodeURIComponent(c.id)}/index.html"><span class="mx-t">${esc(humanize(c.metadata.topic))}</span><span class="mx-q">${cls === "zh" ? "" : " "}“${fractions(c.tutorInput.studentMessage)}”</span>${sockets}</a>`;
  const groups = bySubject.map(([subject, n]) => `<li class="mx-g" style="--n:${n}"><p>${tax(subject)}</p><ol>${situations.filter((x) => x.en.metadata.subject === subject).map((x) => `<li>${column(x.en, "en")}${column(x.zh, "zh")}</li>`).join("")}</ol></li>`).join("\n          ");
  const count = ["", "one", "two", "three", "four", "five", "six"][dims.length] ?? String(dims.length);
  const body = `<main id="main">
  <header class="essay-head hm-head">
    <div class="wrap">
      <div class="essay-grid hm-grid"><div>
      <nav class="cf-top" aria-label="Breadcrumb"><span><a href="../cases/index.html">${biE("Cases")}</a>${bi(", all of them at once", "，全部放在一起看")}</span></nav>
      <h1 class="essay-title">${bi("Evidence <em>Matrix</em>", esc(Z("Evidence Matrix")))}</h1>
      <p class="essay-dek">${bi("Every public case against every public model run, and the evidence behind each answer.", "每个公开案例，对照每一次公开的模型运行，以及每个判断背后的证据。")}</p>
      <p class="hm-state">${bi(`All ${benchmark.dataset.caseCount} cases are public. <em>No model has a public result yet.</em>`, `${benchmark.dataset.caseCount} 个案例已经公开，<em>还没有模型结果。</em>`)}</p>
      </div>
      ${plate("../../assets/cases/", MATRIX_COVER)}
      </div>
    </div>
  </header>

  <div class="wrap hm-body">
    <section id="matrix" aria-labelledby="matrix-title">
      <h2 id="matrix-title" class="jx-h2">${bi(`${situations.length === 24 ? "Twenty-four" : situations.length} situations, <em>${count} questions each.</em>`, `${situations.length} 个情境，<em>每个 ${dims.length} 个问题。</em>`)}</h2>
      <p class="mx-say">${bi("Every socket is empty today. One fills when a public run answers it.", "今天每个小格都空着。有一次公开运行回答了它，它就填上。")}</p>
      <div class="mx" data-matrix>
        <ul class="mx-dims" aria-hidden="true">${dims.map((d, i) => `<li style="--c:var(--c${i})">${biE(humanize(d))}</li>`).join("")}</ul>
        <ul class="mx-cols">
          ${groups}
        </ul>
        <p class="mx-read" data-matrix-read aria-hidden="true"></p>
      </div>
    </section>

    <section id="dimensions" aria-labelledby="dimensions-title">
      <h2 id="dimensions-title" class="mx-h">${bi("What each row asks", "每一行在问什么")}</h2>
      <dl class="mx-asks">${dims.map((d, i) => `<div style="--c:var(--c${i})"><dt>${biE(humanize(d))}</dt><dd>${biE(DIM_COPY[d] ?? "Defined by the public evaluation contract")}</dd></div>`).join("")}</dl>
    </section>

    <aside class="hm-source" aria-labelledby="source-title">
      <p class="kicker">${biE("Data source")}</p>
      <h2 id="source-title">${biE("Public artifact contract")}</h2>
      ${biPE("p", "", "Built from versioned public artifacts only. The website does not call a Judge or run a model in the browser.")}
      <dl class="cd-facts">${[["Dataset", `<code>${esc(`${benchmark.dataset.id}@${benchmark.dataset.version}`)}</code>`], ["Public cases", esc(String(TOTAL))], ["Trial publication", trials.available ? biE("Available") : biE("Not available")], ["Artifact schema", esc(String(benchmark.schemaVersion))]].map(([k, v]) => `<div><dt>${biE(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>
    </aside>
  </div>

  <section class="wrap jx-close">
    <p class="kicker">${biE("Public evidence, clearly bounded")}</p>
    <h2 class="jx-h2">${biE("From data to deeper understanding.")}</h2>
    ${biPE("p", "jx-p", "Explore the public cases and methodology while the Evidence Matrix remains intentionally unpopulated.")}
    <p class="jx-links"><a href="../cases/index.html">${biE("Explore the cases")}</a><a href="../../methodology/index.html">${biE("Read the methodology")}</a></p>
  </section>
</main>`;
  return frame({ prefix: "../../", title: "Evidence Matrix — Teachometry", titleZh: `${Z("Evidence Matrix")} — Teachometry`, description: "A public case-by-model evidence matrix reserved for versioned Teachometry trial artifacts.", body, current: "cases", css: ["journal.css", "cases.css"], scripts: ["matrix.js"] });
}

// ---------------------------------------------------------------- the benchmark overview (/data/)
// the live zh site leaves these few labels in English; our own zh fills the gap
const ZH_GAP = { Subjects: "学科", Capabilities: "能力", Heatmap: "热图", "Disclosure policies": "披露政策" };
const share = (n, total) => (total === 0 ? 0 : Math.round((n / total) * 100));
const sorted = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
const valueLabel = (v) => (v === "en" ? "English" : v === "zh-CN" ? "简体中文" : null);
// a language is named in itself, and marked as that language on either page
const ownName = (v) => `<span lang="${v}">${esc(valueLabel(v))}</span>`;
const labelBi = (v) => (valueLabel(v) ? ownName(v) : tax(v));
// the library's own name for a filter, so that a row leads to the cases it counts (in both languages)
const FILTER = { Subjects: "subject", "Learner levels": "learnerLevel", "Student states": "studentState", Capabilities: "capability", Locales: "locale" };
function distribution(title, counts, total, multi = false) {
  const rows = sorted(counts), key = FILTER[title];
  const most = Math.max(...rows.map((r) => r[1]));
  const href = (k) => `cases/index.html?${key}=${encodeURIComponent(k)}${key === "locale" ? "" : "&amp;locale=all"}#case-library`;
  const line = ([k, n]) => `<span class="bx-k">${labelBi(k)}</span><span class="bx-bar" aria-hidden="true"><i style="width:${share(n, most)}%"></i></span><span class="bx-n">${n} <small>(${share(n, total)}%)</small></span>`;
  const row = (r, band) => `<li${band === undefined ? "" : ` style="--c:var(--c${band})"`}>${key ? `<a href="${href(r[0])}">${line(r)}</a>` : `<span class="bx-line">${line(r)}</span>`}</li>`;
  const unit = title === "Capabilities" ? "capability tags" : "categories";
  // the 27 capabilities stand under the dimension each one belongs to
  const list = title === "Capabilities"
    ? `<div class="bx-bands">${Signature.BANDS.map((b, i) => `<section><h4 style="--c:var(--c${i})">${bi(esc(b.en), esc(b.zh))}</h4><ul>${rows.filter(([k]) => Signature.AXIS[Signature.SLOT[k]]?.band === i).map((r) => row(r, i)).join("")}</ul></section>`).join("")}</div>`
    : `<ul>${rows.map((r) => row(r)).join("")}</ul>`;
  if (title === "Capabilities" && rows.some(([k]) => !(k in Signature.SLOT))) throw new Error("a capability tag has no place on the axis");
  return `<article class="bx-dist${title === "Capabilities" ? " bx-wide" : ""}"><h3><span>${bi(esc(title), esc(Zor(title, ZH_GAP[title])))}</span><b>${rows.length}</b><small>${biE(unit)}</small></h3>
          ${list}
          <p class="bx-den">${bi(esc(F.formatCoverageDenominator(total, multi, "en")), esc(F.formatCoverageDenominator(total, multi, "zh-CN")))}</p></article>`;
}
function benchmarkPage() {
  const c = benchmark.coverage, dims = benchmark.dimensions.score;
  if (benchmark.schemaVersion !== 1 || JSON.stringify(dims) !== JSON.stringify(["correctness", "diagnosis", "guidance", "adaptation", "actionability"])) throw new Error("benchmark schema changed: review the presentation");
  const subjects = sorted(c.casesBySubject), locales = sorted(c.casesByLocale);
  const facts = [[c.caseCount, "Authored cases", "Public scenarios"], [dims.length, "Evaluation dimensions", "Versioned rubric schema"], [subjects.length, "Subjects", "Authored subject areas"], [Object.keys(c.casesByCapabilityTag).length, "Capabilities", "Tutoring taxonomy tags"]];
  const cell = (subj, l) => { const n = ALL.filter((x) => x.metadata.subject === subj && loc(x) === l).length; const max = Math.max(...subjects.map(([s]) => ALL.filter((x) => x.metadata.subject === s && loc(x) === l).length)); return `<td><span class="bx-dot" style="--s:${max ? (0.35 + 0.65 * n / max).toFixed(2) : 0}" aria-hidden="true"></span>${n}</td>`; };
  const trialNote = bi(esc(L.publicUiCopy(trials.notice, "en")), esc(L.publicUiCopy(trials.notice, "zh-CN")));
  // each way in stands under its own section's cover: name, picture and where its crop sits, what is there
  const entries = [
    ["Explore the cases", "cases/catalogue.webp", "50% 40%", bi(esc(F.formatAuthoredScenarios(c.caseCount, "en")), esc(F.formatAuthoredScenarios(c.caseCount, "zh-CN"))), "cases/index.html", false],
    ["Evidence Matrix", "cases/seedtray.webp", "50% 60%", biE("Every case against every run.", "每个案例，对照每一次运行。"), "heatmap/index.html", true],
    ["Track evaluation runs", "results/recorder.webp", "78% 50%", biE("Published runs, one by one.", "公开的运行，一次一次看。"), "trials/index.html", true],
  ];
  const body = `<main id="main">
  <header class="essay-head bx-head">
    <div class="wrap bx-head-grid">
      <div>
        <p class="essay-meta kicker"><span class="issue">${biE("The Teachometry benchmark")}</span><span class="rule" aria-hidden="true"></span><span class="nocase">${esc(`${c.datasetId}@${c.datasetVersion}`)}</span></p>
        <h1 class="essay-title">${bi("The benchmark,<br>made <em>observable.</em>", `${esc(Z("The benchmark,"))}${esc(Z("made"))}<br><em>${esc(Z("observable."))}</em>`)}</h1>
        ${biPE("p", "essay-dek", "Teachometry turns complex tutoring behavior into a structured, transparent benchmark. Explore authored cases, rubrics, and evaluation structure to understand how AI tutors diagnose, guide, adapt, and support learners in realistic scenarios.")}
        <p class="cx-actions"><a class="cta cta-ink" href="cases/index.html">${biE("Browse cases", Z("Browse Cases"))} ${ARROW}</a><a class="cta cta-line" href="../methodology/index.html">${biE("Read the methodology", Z("Read the Methodology"))}</a></p>
      </div>
      <aside class="bx-snap" aria-labelledby="snapshot-title">
        <p class="bx-snap-head kicker"><span id="snapshot-title">${biE("Dataset snapshot")}</span><span>${biE("Public development set")}</span></p>
        <dl class="bx-facts">${facts.map(([n, k, note]) => `<div><dt>${bi(esc(k), esc(Zor(k, ZH_GAP[k])))}</dt><dd>${n}</dd><dd class="sub">${biE(note)}</dd></div>`).join("")}</dl>
        <table class="bx-matrix"><caption class="kicker">${biE("Subject × locale · authored case counts")}</caption>
          <thead><tr><th scope="col">${biE("Subject")}</th>${locales.map(([l]) => `<th scope="col">${valueLabel(l) ? ownName(l) : esc(l)}</th>`).join("")}</tr></thead>
          <tbody>${subjects.map(([s]) => `<tr><th scope="row">${tax(s)}</th>${locales.map(([l]) => cell(s, l)).join("")}</tr>`).join("")}</tbody></table>
        <p class="bx-note">${biE("Darker dots = a larger share of that subject. Counts, not model scores.")} <a class="text-link" href="#benchmark-taxonomies">${biE("View all coverage")} ${ARROW}</a></p>
      </aside>
    </div>
  </header>

  <section class="wrap bx-explore" aria-labelledby="explore-title">
    <h2 id="explore-title" class="jx-h2">${bi("Three ways<br>to <em>explore.</em>", `${esc(Z("Three ways"))}${esc(Z("to"))}<br><em>${esc(Z("explore."))}</em>`)}</h2>
    <ul class="bx-entries">${entries.map(([title, cover, at, copy, href, reserved]) => `<li><a href="${href}"><img src="../assets/${cover}" alt="" width="900" height="1100" loading="lazy" decoding="async" style="object-position:${at}"><b>${biE(title)}</b><span class="bx-copy">${copy}${reserved ? ` <i>${trialNote}</i>` : ""}</span></a></li>`).join("")}</ul>
    <p class="bx-also"><a class="text-link" href="../observatory/index.html">${biE("Observatory")} ${ARROW}</a>${biE("Read a run's files as an atlas, in your browser.")}</p>
  </section>

  <section class="wrap bx-coverage" id="benchmark-taxonomies" aria-labelledby="coverage-title">
    <div class="bx-cov-intro">
      <p class="kicker">${biE("Data coverage")}</p>
      <h2 id="coverage-title" class="jx-h2">${bi("A diverse set of<br><em>realistic scenarios.</em>", `${esc(Z("A diverse set of"))}<br><em>${esc(Z("realistic scenarios."))}</em>`)}</h2>
      ${biPE("p", "jx-p", "The benchmark spans authored subjects, learner contexts, and tutoring capabilities, with structured evaluation criteria.")}
      <p class="bx-ver kicker"><span class="nocase">${esc(`${c.datasetId}@${c.datasetVersion}`)}</span><br>${bi(esc(F.formatRubricStatus(c.rubricCount, benchmark.statusLabel, "en")), esc(F.formatRubricStatus(c.rubricCount, benchmark.statusLabel, "zh-CN")))}</p>
      <a class="text-link" href="cases/index.html">${biE("Explore all cases")} ${ARROW}</a>
    </div>
    <div class="bx-dists">
      ${distribution("Subjects", c.casesBySubject, c.caseCount)}
      ${distribution("Learner levels", c.casesByLearnerLevel, c.caseCount)}
      ${distribution("Student states", c.casesByStudentState, c.caseCount)}
      ${distribution("Learning tasks", c.casesByLearningTask, c.caseCount)}
      ${distribution("Capabilities", c.casesByCapabilityTag, c.caseCount, true)}
      ${distribution("Evaluation dimensions", c.casesByCategory, c.caseCount, true)}
      ${distribution("Locales", c.casesByLocale, c.caseCount)}
      <div class="bx-more">
        <p class="bx-den">${bi("Disclosure policies: ", esc(Zor("Disclosure policies", ZH_GAP["Disclosure policies"])) + "：")}${Object.entries(c.casesByDisclosurePolicy).map(([k, n]) => `${tax(k)}${bi(": ", "：")}${n}`).join(" · ")}</p>
        <p class="bx-den">${bi(esc(F.formatCoverageVersion(benchmark.benchmarkVersion, benchmark.schemaVersion, "en")), esc(F.formatCoverageVersion(benchmark.benchmarkVersion, benchmark.schemaVersion, "zh-CN")))}</p>
      </div>
    </div>
  </section>

  <section class="wrap jx-close">
    <p class="kicker">${biE("Open & reproducible")}</p>
    <h2 class="jx-h2">${biE("Transparent by design.")}</h2>
    ${biPE("p", "jx-p", "Public development cases and evaluation criteria are open for inspection. Public case artifacts exclude evaluator-only answers and rubrics. Coverage describes the authored dataset, not teaching effectiveness or learning outcomes.")}
    <p class="jx-links"><a href="${GITHUB}" rel="noreferrer">${biE("View on GitHub")}</a><a href="${GITHUB}/tree/main/docs" rel="noreferrer">${biE("Read the data documentation")}</a></p>
    ${biP("p", "jx-out", `Building a tutor yourself? <a href="../work-with-us/index.html">We can test it with you.</a>`, `自己在做 AI 教学产品？<a href="../work-with-us/index.html">我们可以和你一起测它。</a>`)}
  </section>
</main>`;
  return frame({ prefix: "../", title: "Benchmark — Teachometry", titleZh: `${Z("Benchmark")} — Teachometry`, description: "Explore the authored tutoring cases, see what the public dataset covers by subject, level and skill, and learn how each reply is judged on five dimensions.", body, current: "cases", css: ["journal.css", "cases.css"] });
}

// ---------------------------------------------------------------- write
const MATRIX_COVER = {
  file: "seedtray.webp",
  alt: ["A 48-cell seed tray on a galvanised greenhouse bench. Every cell is sown and nothing has come up yet; white plant labels carry public case IDs such as history-source-bias-001 and language-verb-check-001.",
    "温室镀锌台面上的 48 格育苗盘。每一格都已播种，还没有出苗；白色插牌上写着公开案例编号，如 history-source-bias-001 和 language-verb-check-001。"],
  cap: ["Sown and labeled. Nothing up yet.", "已播种，已插牌，尚未出苗。"],
};
const COVER = {
  file: "catalogue.webp",
  alt: ["An oak card-catalog drawer pulled out of its cabinet in low morning light. One index card stands above the others, typed with the public case fraction-misconception-001.", "橡木卡片目录抽屉从柜中拉出，清晨的低角度光。一张索引卡高出其余，打着公开案例 fraction-misconception-001。"],
  cap: ["Forty-eight cards, one drawer.", "四十八张卡，一个抽屉。"],
};
const out = (rel, html) => { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); };
out("assets/cases/spectrum.svg", summedSpectrumFile(ALL.map((c) => c.metadata.capabilityTags ?? [])));   // the footer's barcode, on every page
out("data/cases/index.html", libraryPage(COVER));
ALL.forEach((c) => out(`data/cases/${c.id}/index.html`, detailPage(c)));
out("data/heatmap/index.html", heatmapPage());
out("data/index.html", benchmarkPage());
process.stdout.write(`cases: benchmark overview + library + ${TOTAL} case files + evidence matrix\n`);
