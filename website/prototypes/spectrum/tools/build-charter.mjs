// Builds charter/index.html, the Teachometry Charter, in English and 简体中文 on one page.
// The Charter's text is never typed here: it is read from the two editions at the repository root
// (CHARTER.md, CHARTER.zh-CN.md) through the same parser the generated site uses
// (src/site/charter.ts), after checking that the editions are aligned. Only the page's own labels
// (contents, version, status and so on) are written below, in both languages.
//
// The page is a document, not an essay or a cover: no picture, no cards, no icons, no motion. Two controls
// (both.js): the two languages side by side, and a revision's sentences marked in the text. A title
// page with the document's facts, a table of contents, then one row per section: the numeral and title
// in a margin that stays beside the text while it is read, the text in one comfortable column. The
// closing lines, the Charter's notes, then the revision history.
//
// The page carries no version number at the top, like a published charter: while the Charter is a
// draft the kicker and the facts say so ("Founding Draft", not yet approved) with the draft's date;
// once the founder approves it (status "Approved" in the files) they give only the dates of approval
// and of the latest revision. Internal draft numbers (v0.x) stay in the revision history at the foot
// of the page and in the files.
// usage (from the repo root, after `npm run build`):
//   node website/prototypes/spectrum/tools/build-charter.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, bi, biP, frame, fromRepo } from "./site-kit.mjs";

const { parseCharter, assertCharterEditionsAligned, isCharterApproved, CHARTER_FILES } = await fromRepo("dist/src/site/charter.js");
const { CHARTER_PAGE } = await fromRepo("dist/src/site/pages/charter.js");
const { SITE_GITHUB_URL } = await fromRepo("dist/src/site/html.js");

const en = parseCharter(readFileSync(join(REPO, CHARTER_FILES.en), "utf8"));
const zh = parseCharter(readFileSync(join(REPO, CHARTER_FILES["zh-CN"]), "utf8"));
assertCharterEditionsAligned(en, zh);

const blob = (path) => `${SITE_GITHUB_URL}/blob/main/${path}`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateEn = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const dateZh = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y} 年 ${m} 月 ${d} 日`; };
const OUT_ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>`;
const status = [en.revisions[0].status, zh.revisions[0].status];
const approved = isCharterApproved(en);
const time = (iso) => `<time datetime="${esc(iso)}">${bi(esc(dateEn(iso)), esc(dateZh(iso)))}</time>`;

// the sentences the Archive's principles quote each have an anchor, and are lit when a reader arrives by
// it (archive/principles.json; charter.css .ch-q:target); the text itself is not changed
const QUOTES = JSON.parse(readFileSync(join(REPO, "archive/principles.json"), "utf8")).principles.filter((p) => p.standing === "charter" && p.quote);
const found = new Set();
// the sentences each revision wrote (tools/charter-changes.mjs): the revision history marks them in the text
const CHANGES = JSON.parse(readFileSync(join(PROTO, "tools/charter-changes.json"), "utf8")).revisions;
const marked = { en: new Set(), zh: new Set() };
/** text[from, to), with every sentence a revision wrote in a span of its own */
const withChanges = (text, lang, from, to) => {
  const spans = CHANGES.flatMap((r) => r[lang].map((words, k) => ({ rev: r.version, k, words, at: text.indexOf(words) }))).filter((c) => c.at >= 0).sort((a, b) => a.at - b.at);
  let html = "", at = from;
  for (const c of spans) {
    marked[lang].add(c.words);
    const [a, b] = [Math.max(from, c.at), Math.min(to, c.at + c.words.length)];
    if (a >= b) continue;
    html += `${esc(text.slice(at, a))}<span class="ch-was" data-wrote="${esc(c.rev)}" data-s="${c.k}">${esc(text.slice(a, b))}</span>`;
    at = b;
  }
  return html + esc(text.slice(at, to));
};
const withQuotes = (text, lang) => {
  // the principle's quotation marks and its closing stop are its own, and its apostrophes are curly
  const wordsOf = (p) => p.quote[lang].replace(/^“|[.。]?”$/gu, "").replaceAll("’", "'");
  const p = QUOTES.find((q) => text.replaceAll("’", "'").includes(wordsOf(q)));
  if (!p) return withChanges(text, lang, 0, text.length);
  const at = text.replaceAll("’", "'").indexOf(wordsOf(p));
  const end = at + wordsOf(p).length;
  found.add(`${p.id} ${lang}`);
  return `${withChanges(text, lang, 0, at)}<span class="ch-q" id="q-${p.id}${lang === "zh" ? "-zh" : ""}">${withChanges(text, lang, at, end)}</span>${withChanges(text, lang, end, text.length)}`;
};

/** one section: the margin (numeral, title, anchor) and the text */
function section(e, z) {
  const id = e.id;
  const blocks = e.blocks.map((block, i) => {
    const other = z.blocks[i];
    if (block.kind === "list") {
      return `<ul class="ch-list">${block.items.map((item, j) => `<li>${bi(withChanges(item, "en", 0, item.length), withChanges(other.items[j], "zh", 0, other.items[j].length))}</li>`).join("")}</ul>`;
    }
    return biP("p", i === 0 ? "ch-first" : "", withQuotes(block.text, "en"), withQuotes(other.text, "zh"));
  }).join("\n        ");
  // under the thesis a short text stands in two columns, seen whole; a long one stays in one, so nobody scrolls back up
  const rest = e.blocks.slice(1).reduce((n, b) => n + (b.kind === "list" ? b.items.join("").length : b.text.length), 0);
  const numeral = e.numeral === undefined ? "" : `<span class="ch-num">${e.numeral}<span class="visually-hidden">. </span></span>`;
  return `<section class="ch-sec${e.numeral === undefined ? " ch-sec-plain" : ""}" id="${id}" aria-labelledby="${id}-title">
      <div class="ch-rail">
        <h2 class="ch-h" id="${id}-title">${numeral}<span class="ch-t">${bi(esc(e.title), esc(z.title))}</span></h2>
        <p class="zh ch-sub" lang="en">${esc(z.englishTitle)}</p>
        <a class="ch-anchor" href="#${id}" data-aria-label-en="${esc(`Link to this section: ${e.title}`)}" data-aria-label-zh="${esc(`本节链接：${z.title}`)}" aria-label="${esc(`Link to this section: ${e.title}`)}">§</a>
      </div>
      <div class="ch-text prose${rest <= 760 ? " ch-two" : ""}" data-twin>
        ${blocks}
      </div>
    </section>`;
}

const contents = en.sections.map((e, i) => {
  const z = zh.sections[i];
  return `<li><a href="#${e.id}"><span class="n">${e.numeral ?? ""}</span><span class="t">${bi(esc(e.title), esc(z.title))}</span></a></li>`;
}).join("\n        ");

// The closing was written in both languages. A page leads with its own; the Chinese page also keeps the
// English lines, as the founder set them. (The English page carries no Chinese, so every English page
// keeps its small Chinese font file.)
const [closingEn, closingZh] = [en.closing.find((s) => !/[一-鿿]/u.test(s.join(""))), en.closing.find((s) => /[一-鿿]/u.test(s.join("")))];
if (closingEn === undefined || closingZh === undefined) throw new Error("the closing needs an English and a Chinese stanza");
const lines = (stanza) => stanza.map(esc).join("<br>");

// each row of the history can point into the text: the sentences it wrote are lit, one after another
const showChange = (r) => {
  const c = CHANGES.find((x) => x.version === (r.version ?? r.date));
  if (!c) return "";
  const n = (count) => (count === 1 ? "1 sentence" : `${count} sentences`);
  return ` <button type="button" class="ch-show" data-show="${esc(c.version)}" aria-pressed="false" data-of-en="${esc(dateEn(r.date))}" data-of-zh="${esc(dateZh(r.date))}">${bi(`Show in the text: ${n(c.en.length)}`, `在正文里标出：${c.zh.length} 句`)}</button>`;
};
const revisions = en.revisions.map((r, i) => {
  const rz = zh.revisions[i];
  return `<tr><th scope="row">${r.version === undefined ? "—" : `v${esc(r.version)}`}</th><td>${time(r.date)}</td><td>${bi(esc(r.status), esc(rz.status))}</td><td>${bi(esc(r.change), esc(rz.change))}${showChange(r)}</td></tr>`;
}).join("\n            ");

// the notes are part of the Charter's text: titles and words from the files, links as the files give them
const inline = (note) => note.parts.map((part) => (part.href === undefined
  ? esc(part.text)
  : `<a${note.id === "license" ? ' rel="license"' : ""} href="${esc(part.href)}">${esc(part.text)}</a>`)).join("");
const notes = en.notes.map((note, i) => {
  const nz = zh.notes[i];
  return `<div class="ch-note" id="note-${esc(note.id)}"><dt>${bi(esc(note.title), esc(nz.title))}</dt><dd>${biP("p", "", inline(note), inline(nz))}</dd></div>`;
}).join("\n          ");

// the facts under the title: a draft's number and status; once approved, its dates
const LANGUAGES = bi("Drafted in Chinese. The English and Chinese texts are equally authoritative.", "最初以中文起草。中英文正式文本具有同等规范地位。");
const approvals = en.revisions.filter((r) => r.version === undefined);
const facts = approved
  ? [
    [bi("Approved", "批准于"), `${time(approvals.at(-1).date)} <a href="#history">${bi("Revision history", "修订历史")}</a>`],
    ...(approvals.length > 1 ? [[bi("Last revised", "最近修订"), time(en.date)]] : []),
    [bi("Languages", "语言"), `${LANGUAGES} <a class="nw" href="#note-languages">${bi("About the editions", "关于两版")}</a>`],
  ]
  : [
    [bi("Status", "状态"), bi(`${esc(status[0])}. Not yet formally approved.`, `${esc(status[1])}，尚未正式批准。`)],
    [bi("Dated", "日期"), `${time(en.date)} <a href="#history">${bi("Revision history", "修订历史")}</a>`],
    [bi("Languages", "语言"), `${LANGUAGES} <a class="nw" href="#note-languages">${bi("About the editions", "关于两版")}</a>`],
  ];
const kicker = approved
  ? ""
  : `<span>${bi(esc(status[0]), esc(status[1]))}</span>`;

const body = `<main id="main" class="ch">
  <header class="ch-head">
    <div class="wrap">
${approved ? "" : `      <p class="essay-meta kicker"><span class="issue">${bi("Charter", "宪章")}</span><span class="rule" aria-hidden="true"></span>${kicker}</p>\n`}      <h1 class="ch-title" id="charter-title">${bi(esc(en.title), esc(zh.title).replace(/ 宪章$/u, ' <span class="ch-ln">宪章</span>'))}</h1>
      <p class="zh ch-alt" lang="en">${esc(zh.alternateTitle)}</p>
      <dl class="ch-ledger${facts.length === 4 ? "" : ` ch-ledger-${facts.length}`}">
        ${facts.map(([term, value]) => `<div><dt>${term}</dt> <dd>${value}</dd></div>`).join("\n        ")}
      </dl>
      <p class="ch-both"><button type="button" class="text-link" data-both aria-pressed="false" data-on-en="Back to one language" data-on-zh="回到一种语言">${bi("Read English and Chinese side by side", "中英左右对照")}</button></p>
    </div>
  </header>

  <nav class="wrap ch-contents" aria-labelledby="charter-contents-title">
    <h2 class="kicker" id="charter-contents-title">${bi("Contents", "目录")}</h2>
    <ol>
        ${contents}
    </ol>
  </nav>

  <article class="wrap ch-body" aria-labelledby="charter-title">
    ${en.sections.map((e, i) => section(e, zh.sections[i])).join("\n    ")}
    <footer class="ch-close">
      <p class="en ch-motto">${lines(closingEn)}</p>
      <p class="zh ch-motto" lang="zh-CN">${lines(closingZh)}</p>
      <p class="zh ch-motto ch-motto-alt" lang="en">${lines(closingEn)}</p>
    </footer>
  </article>

  <section class="wrap" id="notes" aria-labelledby="charter-notes-title">
   <div class="ch-doc">
    <div class="ch-rail">
      <p class="kicker">${bi("About this document", "关于本文件")}</p>
      <h2 class="ch-h" id="charter-notes-title"><span class="ch-t">${bi("Notes", "说明")}</span></h2>
    </div>
    <div class="ch-doc-text">
      <dl class="ch-notes">
          ${notes}
      </dl>
    </div>
   </div>
  </section>

  <section class="wrap" id="history" aria-labelledby="charter-history-title">
   <div class="ch-doc ch-doc-next">
    <div class="ch-rail">
      <p class="kicker">${bi("About this document", "关于本文件")}</p>
      <h2 class="ch-h" id="charter-history-title"><span class="ch-t">${bi("Revision history", "修订历史")}</span></h2>
    </div>
    <div class="ch-doc-text">
      <div class="ch-table" role="region" tabindex="0" data-aria-label-en="Table of revisions" data-aria-label-zh="修订记录表" aria-label="Table of revisions">
        <table class="ch-revs">
          <thead><tr><th scope="col">${bi("Version", "版本")}</th><th scope="col">${bi("Date", "日期")}</th><th scope="col">${bi("Status", "状态")}</th><th scope="col">${bi("Change", "说明")}</th></tr></thead>
          <tbody>
            ${revisions}
          </tbody>
        </table>
      </div>
      ${biP("p", "", "The Charter applies to Teachometry as a whole, TutorBench included. It does not set scoring weights, evaluation algorithms or teaching strategies, and publishing it changed no case, rubric, Judge or result.", "宪章适用于 Teachometry 整体，TutorBench 也在其中。它不设定评分权重、评测算法或教学策略；发布宪章没有改变任何案例、评分标准、Judge 或结果。")}
      ${biP("p", "", "Both editions are kept in the repository and change together, each change with a row in this history, so earlier wording is never lost. Drafts are numbered v0.x; once approved, the Charter is identified by the dates of its approval and revisions. If you find a difference in meaning between the two editions, please tell us.", "两个版本都保存在代码仓库中，并同时修改；每次修改都在这份历史中记一行，此前的措辞不会丢失。草案以 v0.x 编号；正式批准后，宪章以批准及各次修订的日期标识。发现两版之间的意义差异，欢迎告诉我们。")}
      <ul class="ch-src">
        <li><a href="${blob(CHARTER_FILES.en)}" rel="noreferrer"><span>${bi("English edition", "英文版")}</span> <code>${CHARTER_FILES.en}</code> ${OUT_ARROW}</a></li>
        <li><a href="${blob(CHARTER_FILES["zh-CN"])}" rel="noreferrer"><span>${bi("Chinese edition", "中文版")}</span> <code>${CHARTER_FILES["zh-CN"]}</code> ${OUT_ARROW}</a></li>
        <li class="en"><a href="${SITE_GITHUB_URL}/commits/main/${CHARTER_FILES.en}" rel="noreferrer"><span>Every change, with its date</span> ${OUT_ARROW}</a></li>
        <li class="zh" lang="zh-CN"><a href="${SITE_GITHUB_URL}/commits/main/${CHARTER_FILES["zh-CN"]}" rel="noreferrer"><span>每一次修改及其日期</span> ${OUT_ARROW}</a></li>
        <li><a href="../contact/index.html"><span>${bi("Report a discrepancy or an error", "报告不一致或错误")}</span></a></li>
      </ul>
    </div>
   </div>
  </section>
</main>`;

for (const lang of ["en", "zh"]) for (const c of CHANGES) for (const words of c[lang]) if (!marked[lang].has(words)) throw new Error(`a revision wrote a sentence the Charter does not hold (run tools/charter-changes.mjs): ${words}`);
if (found.size !== QUOTES.length * 2) throw new Error(`archive/principles.json quotes a sentence the Charter does not hold: found ${[...found].join(", ")}`);
const out = join(PROTO, "charter/index.html");
mkdirSync(join(out, ".."), { recursive: true });
writeFileSync(out, frame({ prefix: "../", title: CHARTER_PAGE.title, titleZh: zh.title, description: CHARTER_PAGE.description, body, current: "charter", css: ["journal.css", "charter.css"], scripts: ["both.js"] }));
process.stdout.write(`charter: ${approved ? `approved, ${en.date}` : `draft v${en.version}`}, ${en.sections.length} sections, ${en.notes.length} notes\n`);
