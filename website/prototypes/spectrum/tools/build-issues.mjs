// Back issues: issues/index.html, one round window for each issue, the newest first, in English and 简体中文.
// The past issues themselves (issues/1/index.html) are the homepage as it was published, with only its paths
// changed and one line above the cover; they are kept, not generated.
// usage: node tools/build-issues.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { PROTO, bi, frame } from "./site-kit.mjs";

const ISSUES = [
  { no: 2, href: "../index.html", title: ["A hint, or the answer?", "给提示，还是给答案"], date: ["December 2026, the latest issue", "2026 年 12 月，最新一期"],
    ask: ["Four amounts of help for one problem, and 24 learners who each need a different one.", "同一道题，四种给法。24 个学生，各有各的刚好。"],
    img: `src="../assets/scope/still.webp" width="1600" height="1600"`, alt: ["The cover of No. 2: a kaleidoscope with one window wiped clear and the rest breathed over.", "第 2 期封面：万花筒只擦亮了一扇窗，其余蒙着水汽。"] },
  { no: 1, href: "1/index.html", title: ["Knowing the answer is not teaching.", "会答题，不等于会教"], date: ["November 2026", "2026 年 11 月"],
    ask: ["One tutoring reply, read five ways.", "一段回复里，藏着五种光。"],
    img: `src="../assets/cover/K_060.webp" srcset="../assets/cover-m/K_060.webp 1000w, ../assets/cover/K_060.webp 1400w, ../assets/cover-l/K_060.webp 1800w" sizes="(max-width: 760px) 88vw, 40vw" width="1400" height="1400"`, alt: ["The cover of No. 1: a kaleidoscope of violet, rose and blue glass.", "第 1 期封面：紫色、玫瑰色和蓝色玻璃拼成的万花筒。"] },
];
const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const one = ({ no, href, title, date, ask, img, alt }) => `
    <li><a href="${href}">
      <span class="is-disc" data-no="${no}"><img ${img} alt="${attr(alt[0])}" data-alt-en="${attr(alt[0])}" data-alt-zh="${attr(alt[1])}"${no === ISSUES[0].no ? ' fetchpriority="high"' : ""}></span>
      <span class="is-no" aria-label="No. ${no}">${no}</span>
      <span class="is-say"><strong class="zh-keep">${bi(...title)}</strong> <span>${bi(...ask)}</span> <small>${bi(...date)}</small></span>
    </a></li>`;
const body = `<main id="main" class="is">
  <header class="wrap is-head">
    <h1>${bi("Each issue asks <em>one question.</em>", "每一期，<em>只问一件事。</em>")}</h1>
    <p>${bi("Once an issue is out, we leave it as it was.", "出过的期号原样留着，不再改动。")}</p>
  </header>
  <ol class="wrap is-row" reversed>${ISSUES.map(one).join("")}
  </ol>
</main>`;
const out = join(PROTO, "issues/index.html"); mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, frame({ prefix: "../", title: "Back issues — Teachometry", titleZh: "往期 — Teachometry", description: "Every issue of Teachometry, kept as it was published. Each one has a cover of its own and asks one question.", body, current: "issues", css: ["issues.css"] }));
process.stdout.write(`back issues: ${ISSUES.length}\n`);
