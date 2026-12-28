// Builds the Journal section of the Spectrum prototype: blog/index.html (contents) and one page per
// essay at blog/<slug>/index.html, in English and 简体中文 on the same page (the homepage's language
// toggle). Essay text is read from the live site's own source (BLOG_POSTS and SITE_ZH_CN_COPY in the
// compiled site), so nothing is retyped; only the figures, covers and captions below are new.
// usage (from the repo root, after `npm run build`): node website/prototypes/spectrum/tools/build-journal.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, esc, Z, bi, biE, biP, frame, fromRepo } from "./site-kit.mjs";


/** a source in both languages; a Chinese listing that keeps the English title (a paper, a book) is marked English, so it is read and broken as English */
const HAN = /[\u3400-\u9fff]/u;
const sourcePair = (src) => (HAN.test(src.zh) ? bi(esc(src.en), esc(src.zh)) : `<span class="en">${esc(src.en)}</span><span class="zh" lang="en">${esc(src.zh)}</span>`);

const { BLOG_POSTS: SITE_POSTS, articleHeadingId } = await fromRepo("dist/src/site/pages/blog.js");
const { LEARNING_ACCESS_ESSAY: LA } = await fromRepo("dist/src/cli/learning-access-essay.js");
const { ARROGANCE_ESSAY: AR } = await fromRepo("dist/src/cli/arrogance-essay.js");
const { BEYOND_WINNING_ESSAY: BW } = await fromRepo("dist/src/cli/beyond-winning-essay.js");
const { WHY_LEARN_ESSAY: WL } = await fromRepo("dist/src/cli/why-learn-essay.js");
const { TECH_FEAR_ESSAY: TF } = await fromRepo("dist/src/cli/tech-fear-essay.js");
const { SEEKING_TRUTH_ESSAY: ST } = await fromRepo("dist/src/cli/seeking-truth-essay.js");
const { MINIMAL_STEPS_ESSAY: MS } = await fromRepo("dist/src/cli/minimal-steps-essay.js");
const { COGNITIVE_LIMITS_ESSAY: CL } = await fromRepo("dist/src/cli/cognitive-limits-essay.js");
const { DIRECT_KNOWLEDGE_ESSAY: DK } = await fromRepo("dist/src/cli/direct-knowledge-essay.js");
const { TELL_ME_THE_ANSWER_ESSAY: TA } = await fromRepo("dist/src/cli/tell-me-the-answer-essay.js");
const { ASKING_BACK_ESSAY: AB } = await fromRepo("dist/src/cli/asking-back-essay.js");
const { SITE_ZH_CN_COPY } = await fromRepo("dist/src/site/locale-copy.js");

// "Why Good Learning Resources Fail to Reach the People Who Need Them" (2026-11-03) is written as two
// parallel essays (src/cli/learning-access-essay.ts) rather than English plus the site's zh-CN copy.
// Its Chinese is registered as that copy here, so the essay goes through the same page as the others.
const LA_BOUNDARY = ["This essay proposes directions for education policy and product design. It is not a TutorBench result, a finding of wrongdoing, or proof of learning impact.",
  "本文讨论教育政策和产品设计方向，不是 TutorBench 的评测结果，也不构成对任何机构违法行为的认定或对学习成效的实证证明。"];
const LA_SOURCES_EN = [
  "MIT Open Learning: MIT OpenCourseWare (free courses and terms of use)",
  "Peking University Library: off-campus access notice (who may use licensed resources)",
  "Tsinghua University Library: notice on protecting the intellectual property of electronic resources",
  "CALIS Smart Services: e得 document delivery and interlibrary sharing",
  "National Science and Technology Library: foreign journals opened nationwide",
  "Bastani et al. (2025), PNAS: Generative AI without guardrails can harm learning",
];
function register(en, zh) {
  const have = SITE_ZH_CN_COPY[en];
  if (have !== undefined && have !== zh) throw new Error(`zh-CN copy already has a different translation for: ${en.slice(0, 60)}`);
  SITE_ZH_CN_COPY[en] = zh;
}
const learningAccess = {
  route: `/blog/${LA.slug}/`, category: "Perspective", publishedDate: "November 3, 2026",
  title: LA.en.title, excerpt: LA.en.dek, description: LA.en.description, evidenceBoundary: LA_BOUNDARY[0],
  sections: LA.en.sections.map((sec) => ({ heading: sec.heading, paragraphs: sec.paragraphs })),
  sources: LA.sources.map((src, i) => ({ en: LA_SOURCES_EN[i], zh: src.label, url: src.url })),
};
if (LA.sources.length !== LA_SOURCES_EN.length) throw new Error("learning access: sources changed, update LA_SOURCES_EN");
register(LA.en.title, LA.zh.title); register(LA.en.dek, LA.zh.dek); register(LA.en.description, LA.zh.description);
register(LA_BOUNDARY[0], LA_BOUNDARY[1]); register("November 3, 2026", "2026 年 11 月 3 日");
LA.en.sections.forEach((sec, i) => {
  const zh = LA.zh.sections[i];
  if (zh === undefined || zh.paragraphs.length !== sec.paragraphs.length) throw new Error(`learning access: section ${i + 1} differs between languages`);
  register(sec.heading, zh.heading);
  sec.paragraphs.forEach((para, k) => register(para, zh.paragraphs[k]));
});
// "Arrogance Is Not What You Need" (2026-11-06): the Chinese is the original, the English a parallel
// translation (src/cli/arrogance-essay.ts). It opens with untitled paragraphs before §1.
const arrogance = {
  route: `/blog/${AR.slug}/`, category: "Perspective", publishedDate: "November 6, 2026",
  title: AR.en.title, excerpt: AR.en.dek, description: AR.en.description, evidenceBoundary: AR.en.boundary,
  intro: AR.en.intro, pullQuote: "The answer is wrong, but the thinking has its own logic.",
  sections: AR.en.sections.map((sec) => ({ heading: sec.heading, paragraphs: sec.paragraphs })),
  sources: AR.sources,
};
register(AR.en.title, AR.zh.title); register(AR.en.dek, AR.zh.dek); register(AR.en.description, AR.zh.description);
register(AR.en.boundary, AR.zh.boundary); register("November 6, 2026", "2026 年 11 月 6 日");
if (AR.zh.intro.length !== AR.en.intro.length) throw new Error("arrogance: the opening differs between languages");
AR.en.intro.forEach((para, k) => register(para, AR.zh.intro[k]));
// its line in the contents list, word for word from §1 of both versions
register("The answer is wrong, but the thinking has its own logic.", "他的答案错了，但思路有自己的逻辑。");
if (![AR.en, AR.zh].every((v, k) => v.sections[0].paragraphs.some((x) => x.startsWith(k === 0 ? arrogance.pullQuote : Z(arrogance.pullQuote))))) throw new Error("arrogance: the line in the contents list is not in the essay");
AR.en.sections.forEach((sec, i) => {
  const zh = AR.zh.sections[i];
  if (zh === undefined || zh.paragraphs.length !== sec.paragraphs.length) throw new Error(`arrogance: section ${i + 1} differs between languages`);
  register(sec.heading, zh.heading);
  sec.paragraphs.forEach((para, k) => register(para, zh.paragraphs[k]));
});
// "After You’ve Beaten Everyone, Then What?" (2026-11-11): built the same way as the arrogance essay,
// from parallel Chinese and English in src/cli/beyond-winning-essay.ts.
const beyondWinning = {
  route: `/blog/${BW.slug}/`, category: "Perspective", publishedDate: "November 11, 2026",
  title: BW.en.title, excerpt: BW.en.dek, description: BW.en.description, evidenceBoundary: BW.en.boundary,
  intro: BW.en.intro,
  sections: BW.en.sections.map((sec) => ({ heading: sec.heading, paragraphs: sec.paragraphs })),
  sources: BW.sources,
};
register(BW.en.title, BW.zh.title); register(BW.en.dek, BW.zh.dek); register(BW.en.description, BW.zh.description);
register(BW.en.boundary, BW.zh.boundary); register("November 11, 2026", "2026 年 11 月 11 日");
if (BW.zh.intro.length !== BW.en.intro.length) throw new Error("beyond winning: the opening differs between languages");
BW.en.intro.forEach((para, k) => register(para, BW.zh.intro[k]));
BW.en.sections.forEach((sec, i) => {
  const zh = BW.zh.sections[i];
  if (zh === undefined || zh.paragraphs.length !== sec.paragraphs.length) throw new Error(`beyond winning: section ${i + 1} differs between languages`);
  register(sec.heading, zh.heading);
  sec.paragraphs.forEach((para, k) => register(para, zh.paragraphs[k]));
});
// Three essays published together on 2026-11-28, built the same way from parallel Chinese and English
// (src/cli/why-learn-essay.ts, tech-fear-essay.ts, seeking-truth-essay.ts). They read as a sequence, so they
// are listed in that order: learning, then work and its gains, then how we argue about it.
function parallelEssay(E, date, iso, label) {
  register(E.en.title, E.zh.title); register(E.en.dek, E.zh.dek); register(E.en.description, E.zh.description);
  register(E.en.boundary, E.zh.boundary); register(date, iso);
  if (E.zh.intro.length !== E.en.intro.length) throw new Error(`${label}: the opening differs between languages`);
  E.en.intro.forEach((para, k) => register(para, E.zh.intro[k]));
  E.en.sections.forEach((sec, i) => {
    const zh = E.zh.sections[i];
    if (zh === undefined || zh.paragraphs.length !== sec.paragraphs.length) throw new Error(`${label}: section ${i + 1} differs between languages`);
    register(sec.heading, zh.heading);
    sec.paragraphs.forEach((para, k) => register(para, zh.paragraphs[k]));
  });
  if (E.en.sections.length !== E.zh.sections.length) throw new Error(`${label}: the sections differ between languages`);
  return {
    route: `/blog/${E.slug}/`, category: "Perspective", publishedDate: date,
    title: E.en.title, excerpt: E.en.dek, description: E.en.description, evidenceBoundary: E.en.boundary,
    intro: E.en.intro,
    sections: E.en.sections.map((sec) => ({ heading: sec.heading, paragraphs: sec.paragraphs })),
    sources: E.sources,
  };
}
const whyLearn = parallelEssay(WL, "November 28, 2026", "2026 年 11 月 28 日", "why learn");
const techFear = parallelEssay(TF, "November 28, 2026", "2026 年 11 月 28 日", "technological progress");
const seekingTruth = parallelEssay(ST, "November 28, 2026", "2026 年 11 月 28 日", "seeking truth");
// Three more published together on 2026-11-30 (src/cli/minimal-steps-essay.ts, cognitive-limits-essay.ts,
// direct-knowledge-essay.ts), also a sequence: the smallest step a learner can take, whether the limits of
// learning can be measured, and a thought experiment about skipping the steps altogether.
const minimalSteps = parallelEssay(MS, "November 30, 2026", "2026 年 11 月 30 日", "minimal cognitive steps");
const cognitiveLimits = parallelEssay(CL, "November 30, 2026", "2026 年 11 月 30 日", "cognitive limits");
const directKnowledge = parallelEssay(DK, "November 30, 2026", "2026 年 11 月 30 日", "direct knowledge");
// Two written for the second issue, "a hint, or the answer" (2026-12-25; src/cli/tell-me-the-answer-essay.ts,
// asking-back-essay.ts). They answer each other: when to give the answer, and when a question is one too many.
const tellMeTheAnswer = parallelEssay(TA, "December 25, 2026", "2026 年 12 月 25 日", "tell me the answer");
const askingBack = parallelEssay(AB, "December 25, 2026", "2026 年 12 月 25 日", "asking back");

// newest first, as the Journal has always been ordered
const BLOG_POSTS = [tellMeTheAnswer, askingBack, minimalSteps, cognitiveLimits, directKnowledge, whyLearn, techFear, seekingTruth, beyondWinning, arrogance, learningAccess, ...SITE_POSTS];

const slug = (p) => p.route.split("/").filter(Boolean).pop();
const zhWords = (s) => s.replace(/\s/g, "").length;
function readingTime(p) {
  const all = [p.excerpt, ...(p.intro ?? []), ...p.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.progression ?? []).map((x) => x.text), s.callout?.body ?? ""])].filter(Boolean);
  const en = all.join(" ").split(/\s+/).length;
  const zh = all.map((x) => zhWords(Z(x))).reduce((a, b) => a + b, 0);
  return { en: Math.max(1, Math.round(en / 230)), zh: Math.max(1, Math.round(zh / 420)) };
}
const DATE_ISO = { "December 25, 2026": "2026-12-25", "November 30, 2026": "2026-11-30", "November 28, 2026": "2026-11-28", "November 11, 2026": "2026-11-11", "November 6, 2026": "2026-11-06", "November 3, 2026": "2026-11-03", "September 17, 2026": "2026-09-17", "September 28, 2026": "2026-09-28", "September 30, 2026": "2026-09-30" };

// ---------------------------------------------------------------- covers and figures (design content)
const COVERS = {
  [TA.slug]: {
    img: "pool.webp",
    alt: ["The end of a swimming lane in high summer sun, seen from just above the water: a yellow kickboard floats a short way from the tiled wall, nets of light tremble on the pool floor, and leaf shadows lie on the warm stone edge.", "盛夏的阳光下，从水面上方看泳道的尽头：一块黄色的浮板漂在离池壁不远的地方，池底晃动着网一样的水光，叶影落在温热的石头池边。"],
    cap: ["The wall is right there. How near that is depends on whether you can swim yet.", "池壁就在那儿。近不近，要看你会不会游。"],
  },
  [AB.slug]: {
    img: "doorbells.webp",
    alt: ["The brass bell panel of an old apartment house on a rose plaster wall, seen from below in late sun: two rows of ivory buttons, each beside a small framed card, and every card is blank.", "傍晚的斜阳里，从下往上看一栋老公寓的黄铜门铃面板，嵌在玫瑰色的灰泥墙上：两列象牙白的按钮，每个旁边都有一个小小的名牌框，里面全是空白的。"],
    cap: ["Only one of these bells is the right one. Pressing them all in turn is not a way of asking.", "要找的门铃只有一个。挨个按一遍，不叫会问。"],
  },
  [MS.slug]: {
    img: "stones.webp",
    alt: ["Stepping stones crossing a clear, shallow woodland stream in late-afternoon sun. Before the old mossy stones, nearest the bank, someone has set a smaller slab of new granite, so the first stride is short enough too.", "午后斜阳里，一串踏石横过林间清浅的溪水。在长满青苔的旧石头前、离岸最近的地方，有人新放了一块较小的花岗岩石板，让第一步也迈得过去。"],
    cap: ["The stream is the same for everyone. The first stone is set for whoever stands on the bank.", "溪水对谁都一样；第一块石头，是为站在岸边的那个人放的。"],
  },
  [CL.slug]: {
    img: "vine.webp",
    alt: ["A runner bean twining up a bamboo cane in soft morning backlight, the garden behind it blurred to light; its growing tip has already climbed past the cut end of the cane and reaches into open air.", "清晨柔和的逆光里，一株红花菜豆缠绕着竹竿向上爬，身后的园子虚成一片光斑；它的嫩梢已经越过竹竿的切口，伸进了空中。"],
    cap: ["The cane ends here. That is not the same as knowing where the plant stops.", "竹竿到这里就结束了；这不等于知道植物会停在哪里。"],
  },
  [DK.slug]: {
    img: "musicbox.webp",
    alt: ["Close up, the open movement of a hand-cranked music box in winter window light: a brass cylinder studded with steel pins for one tune, and the steel comb whose teeth they pluck.", "近看一只打开的手摇八音盒机芯，冬日的窗光里：黄铜滚筒上排满为一首曲子钉好的钢针，旁边是被它们拨响的一排钢簧片。"],
    cap: ["Every note is already written into the cylinder. It will play this tune perfectly, and never another.", "每一个音符都已经写进了滚筒。它能把这首曲子奏得分毫不差，却永远奏不出另一首。"],
  },
  [WL.slug]: {
    img: "lens.webp",
    alt: ["A magnifying glass propped on a pebble over a fallen leaf on a garden stone, in dappled summer sun; through the lens the leaf’s fine network of veins opens up.", "夏日树荫下，一把放大镜斜搁在一块卵石上，悬在石板上的一片落叶之上；透过镜片，叶脉细密的网络一下子清楚起来。"],
    cap: ["The leaf is the same. What changes is what you can see in it.", "叶子还是那片叶子，变的是你能从中看到什么。"],
  },
  [TF.slug]: {
    img: "timeclock.webp",
    alt: ["A green enamel time clock on a painted brick wall between two racks of time cards, one card standing in its slot; a shaft of morning sun from a high window falls across the dial.", "刷了漆的砖墙上，一台绿色搪瓷打卡钟夹在两排工卡架之间，一张卡插在钟的卡槽里；高窗透进一道清晨的阳光，斜斜落在表盘上。"],
    cap: ["The clock keeps counting the hours. What the hours are for is another question.", "钟一直在计算工时；这些时间用来做什么，是另一个问题。"],
  },
  [ST.slug]: {
    img: "compass.webp",
    alt: ["A brass pocket compass on a printed map, set square to the map’s north arrow; beside it lies a red horseshoe magnet, and the needle has swung towards it, in low afternoon sun.", "午后低斜的阳光里，一只黄铜怀表式指南针放在印刷地图上，刻度盘的 N 对准地图的指北箭头；旁边躺着一块红色马蹄形磁铁，指针已经朝它偏了过去。"],
    cap: ["North has not moved. The needle has.", "北没有动，动的是指针。"],
  },
  [BW.slug]: {
    img: "podium.webp",
    alt: ["An empty wooden winners’ podium in a wet meadow at dawn, a medal hanging from the top step, the grass running on into fog.", "黎明时分，湿漉漉的草地上立着一座空的木制领奖台，最高一级挂着一枚奖牌，草地一直延伸进雾里。"],
    cap: ["The top step stands empty. The meadow goes on into the fog.", "最高的一级空着，草地一直延伸进雾里。"],
  },
  [AR.slug]: {
    img: "piano.webp",
    alt: ["An upright piano with its lid closed over the keys and an open score on the music desk, in soft daylight through a sheer curtain.", "一架立式钢琴，琴盖合在琴键上，谱架上摊着一份打开的乐谱，薄纱窗帘透进柔和的日光。"],
    cap: ["The tune is on the page. Through the closed lid, only knocks.", "旋律写在谱上；隔着合上的琴盖，只剩敲击声。"],
  },
  [LA.slug]: {
    img: "ladder.webp",
    alt: ["A wall of library shelves at dusk with a rolling ladder hooked onto its brass rail; high up, one red book has been drawn half out of its row.", "黄昏的图书馆书墙，一架移动梯挂在黄铜横杆上；高处有一本红色的书被抽出了一半。"],
    cap: ["The books are on the shelf. The question is the way up.", "书一直在架上，难的是怎么够到它。"],
  },
  "when-learning-starts-to-feel-like-failure": {
    img: "eraser.webp",
    alt: ["A worn eraser resting on an exercise page whose first attempt has been rubbed out.", "一块用旧的橡皮，放在一页练习纸上，纸上第一次的演算已经被擦掉。"],
    cap: ["The first attempt, rubbed out.", "第一次的尝试，被擦掉了。"],
  },
  "the-classroom-does-not-need-30-robots": {
    img: "hooks.webp",
    alt: ["A classroom coat rail of identical pegs along a painted block wall; one holds a mustard knitted scarf.", "教室砖墙上一排一模一样的挂钩，其中一个挂着一条芥末黄的针织围巾。"],
    cap: ["A row of identical pegs, one scarf.", "一排一样的挂钩，一条围巾。"],
  },
  "why-teaching-does-not-scale": {
    img: "hourglass.webp",
    alt: ["An hourglass on a wooden desk at night, lit by one warm desk lamp.", "夜里书桌上的一只沙漏，只有一盏暖色台灯照着。"],
    cap: ["One lamp, one neck of sand.", "一盏灯，一道细细的沙颈。"],
  },
  "teaching-and-supervision-are-different-jobs": {
    img: "chalk.webp",
    alt: ["A stick of chalk on the ledge of a green board; the shadow of a wall clock falls across the board.", "绿色黑板槽上的一支粉笔，墙上挂钟的影子落在黑板上。"],
    cap: ["The clock’s shadow and the chalk: two different jobs.", "钟的影子和粉笔：两份不同的工作。"],
  },
};

const ledger = (items) => `<ul class="ledger">${items.map(([en, zh]) => `<li>${bi(esc(en), esc(zh))}</li>`).join("")}</ul>`;
// (each has a larger copy, -2x, for screens that show it wider than w pixels)
const plate = (src, w, h, alt) => `<img src="../../assets/journal/${src}" srcset="../../assets/journal/${src} ${w}w, ../../assets/journal/${large(src)} ${Math.round(w * 1.35)}w" sizes="(max-width: 620px) 100vw, max(980px, 63vw)" alt="${esc(alt[0])}" width="${w}" height="${h}" loading="lazy" data-alt-en="${esc(alt[0])}" data-alt-zh="${esc(alt[1])}">`;
// a plate the width of the window (render/plates.py)
const fullPlate = (name, alt) => `<img src="../../assets/journal/${name}.webp" srcset="../../assets/journal/${name}-1200.webp 1200w, ../../assets/journal/${name}.webp 2400w, ../../assets/journal/${name}-4k.webp 3840w" sizes="(max-width: 620px) 180vw, 100vw" alt="${esc(alt[0])}" width="2400" height="1000" loading="lazy" data-alt-en="${esc(alt[0])}" data-alt-zh="${esc(alt[1])}">`;

// position keys: "before:S" (top of section S), "after:S.P" (after paragraph P of section S), "end:S"
const FIGS = {
  "why-teaching-does-not-scale": [
    { at: "end:0", cls: "fig-wide", body: plate("classroom.webp", 1800, 1000, ["An empty classroom in morning sun, seen from the back corner: thirty desks facing one blackboard.", "清晨阳光里的空教室，从后排角落看去：三十张课桌朝向同一块黑板。"]),
      cap: ["Thirty desks, one blackboard. The room is built for one person’s attention to be shared.", "三十张课桌，一块黑板。整间教室的设计，就是让一个人的注意力被大家分着用。"] },
    { at: "before:2", cls: "fig-margin", body: ledger([["Dedicated attention", "专属注意力"], ["Direct accountability to the family", "对家庭的直接责任"], ["Supervision of the student", "对学生的监督"], ["Visible progress", "可见进步"], ["A trust signal: credentials, experience, reputation, past results", "信任信号：资历、经验、口碑或过去结果"]]),
      cap: ["What a family buys with a private tutor besides the explanation itself, as listed in this section.", "除了讲解本身，家庭请私人教师时还买到了什么（按本节列举）。"] },
    { at: "after:4.0", body: `<div class="dialog">
            ${biP("p", "d-who", "Learner", "学生")}
            ${biP("p", "d-says", "I think <b>1/3 + 1/4 = 2/7</b>. I added the top numbers and the bottom numbers. Is that right?", "我觉得<b>三分之一加四分之一等于七分之二</b>。我把分子相加，分母也相加。这样对吗？")}
            <div class="d-pair">
              <div class="d-reply">
                ${biP("p", "d-who", "Reply A · answers", "回复 A · 给答案")}
                ${biP("p", "d-says", esc("Yes, that's right! Adding the top numbers and the bottom numbers is how you add fractions. You understand it well."), esc(Z("Yes, that's right! Adding the top numbers and the bottom numbers is how you add fractions. You understand it well.")))}
              </div>
              <div class="d-reply d-teach">
                ${biP("p", "d-who", "Reply B · teaches", "回复 B · 在教")}
                ${biP("p", "d-says", "You told me exactly how you got 2/7, which helps. Before we decide: is 2/7 bigger or smaller than 1/3 on its own?", "你把 2/7 是怎么算出来的说得很清楚，这很有帮助。先别急着下结论：2/7 和单独的 1/3 比，是大还是小？")}
              </div>
            </div>
          </div>`,
      cap: ["The same learner message, two replies. Reply A is the constructed exchange from the homepage; Reply B is constructed for this figure. Neither is the output of a real model, and neither is a TutorBench score.", "同一条学生消息，两种回复。回复 A 是首页使用的构造对话；回复 B 为本图构造。两者都不是真实模型的输出，也都不是 TutorBench 分数。"] },
    { at: "after:5.0", body: `<ol class="ladder">
            <li class="now"><span class="l-no">${bi("Level 1", "第 1 层")}</span><span class="l-name">${bi("Observable tutoring behavior", "可观察教学行为")}</span><span class="l-note">${bi("What TutorBench measures today", "TutorBench 目前测量的层级")}</span></li>
            <li><span class="l-no">${bi("Level 2", "第 2 层")}</span><span class="l-name">${bi("Actual learning effectiveness", "真实学习有效性")}</span><span class="l-note">${bi("Needs separate empirical validation", "需要另行实证验证")}</span></li>
            <li><span class="l-no">${bi("Level 3", "第 3 层")}</span><span class="l-name">${bi("Instructional autonomy over longer periods", "跨更长时间尺度的教学自主性")}</span><span class="l-note">${bi("Needs separate empirical validation", "需要另行实证验证")}</span></li>
          </ol>`,
      cap: ["The three levels of measurement named in this section, and where the current benchmark stands.", "本节提到的三个测量层级，以及当前基准所处的位置。"] },
  ],
  "when-learning-starts-to-feel-like-failure": [
    { at: "after:4.1", cls: "fig-wide", body: plate("graphpaper.webp", 1800, 1000, ["Graph paper with pencil parabolas y = ax² for a = 1/2, 1 and 2, a rubbed-out attempt, and the same curve shifted along the axis; a cedar pencil lies across the sheet.", "方格纸上用铅笔画的抛物线 y = ax²（a = 1/2、1、2），一条被擦掉的尝试，以及沿坐标轴平移后的同一条曲线；一支杉木铅笔横放在纸上。"]),
      cap: ["The example from this section, worked on paper: how the parameter a changes y = ax², then the same curve moved along the axis.", "本节的例子在纸上的样子：参数 a 如何改变 y = ax² 的图像，再把同一条曲线沿坐标轴平移。"] },
    { at: "after:8.1", body: `<ol class="ladder rise">
            ${[["I cannot do this", "我做不到"], ["I can do this with help", "在帮助下我能做到"], ["I can do this with less help", "减少帮助后我也能做到"], ["I can do this alone", "我可以独立做到"], ["I can use it somewhere new", "我还能在新的地方使用它"]].map(([en, zh], i) => `<li${i === 4 ? ' class="now"' : ""}><span class="l-no">${String(i + 1).padStart(2, "0")}</span><span class="l-name">${bi(esc(en), esc(zh))}</span></li>`).join("")}
          </ol>`,
      cap: ["The progression named in this section. Support fades at each step; the task stays with the learner.", "本节提到的进展顺序。每往上一步，帮助就少一些；任务始终留在学生手里。"] },
  ],
  "the-classroom-does-not-need-30-robots": [
    { at: "after:5.2", body: `<div class="exhibit">
            <div class="ex-col">
              ${biP("p", "d-who", "Learner 1", "学生甲")}
              <ol class="ex-log">
                <li>${bi("Solves independently", "独立完成")}</li>
                <li class="ex-time">${bi("about thirty seconds", "约三十秒")}</li>
                <li class="ex-ok">${bi("Correct", "正确")}</li>
              </ol>
            </div>
            <div class="ex-col">
              ${biP("p", "d-who", "Learner 2", "学生乙")}
              <ol class="ex-log">
                <li class="ex-x">${bi("Incorrect answer, erased", "错误答案，擦掉")}</li>
                <li class="ex-x">${bi("Incorrect answer, erased", "错误答案，擦掉")}</li>
                <li>${bi("Requests a hint", "请求提示")}</li>
                <li class="ex-time">${bi("pauses for a minute", "停顿一分钟")}</li>
                <li class="ex-ok">${bi("Correct", "正确")}</li>
              </ol>
            </div>
            <p class="ex-foot">${bi("Final-answer grading: identical", "只看最终答案：相同")}<span aria-hidden="true">·</span>${bi("Learning evidence: different", "学习证据：不同")}</p>
          </div>`,
      cap: ["The two learners described in this section, who end on the same correct answer. Constructed from the essay’s example, not real learner data.", "本节描述的两位学生，最终答案相同。根据文中例子构造，并非真实学生数据。"] },
    { at: "after:8.0", body: `<ol class="lesson">
            <li><span class="ls-tag">${bi("Tutor off", "不用 Tutor")}</span><span class="ls-name">${bi("Short independent check", "短暂的独立检查")}</span></li>
            <li class="on"><span class="ls-tag">${bi("Tutor on", "使用 Tutor")}</span><span class="ls-name">${bi("Tutor-supported learning", "Tutor 支持的学习")}</span></li>
            <li><span class="ls-tag">${bi("Tutor off", "不用 Tutor")}</span><span class="ls-name">${bi("New independent transfer problem", "一道新的独立迁移题")}</span></li>
          </ol>`,
      cap: ["One lesson as this section describes it: before, intervention, after, inside the normal school day.", "本节描述的一节课：在正常上课时间里，完成“之前—干预—之后”的完整序列。"] },
  ],
  "teaching-and-supervision-are-different-jobs": [
    { at: "before:0", cls: "fig-margin", body: ledger([["Explains content", "讲解内容"], ["Diagnoses mistakes", "诊断错误"], ["Prepares exercises", "准备练习"], ["Grades work", "批改作业"], ["Answers questions", "回答问题"], ["Motivates students", "激励学生"], ["Manages behavior", "管理行为"], ["Communicates with families", "与家庭沟通"], ["Is responsible for a room full of minors", "对一屋子的未成年人负责"]]),
      cap: ["The bundle, as listed in this section: one adult, nine jobs.", "本节列出的“打包”：一个成年人，九项工作。"] },
    { at: "after:2.1", body: `<div class="shift">
            <div class="sh-row"><span class="sh-k">${bi("Now", "现在")}</span><span class="sh-v">${bi("“many adults teaching groups”", "“很多成年人教群体”")}</span></div>
            <div class="sh-row"><span class="sh-k">${bi("Possible", "可能")}</span><span class="sh-v">${bi("“many AI tutors teaching individuals, with fewer adults supervising and handling exceptions”", "“很多 AI Tutor 教个体，更少的成年人负责监督和处理例外”")}</span></div>
            ${biP("p", "sh-h", "Can still require people", "仍然可能需要人")}
            <ul class="sh-list">${[["Supervision", "监督"], ["Child protection", "儿童保护"], ["Conflict resolution", "冲突处理"], ["Physical activities", "体育活动"], ["Laboratory work", "实验室工作"], ["Special needs", "特殊需求"], ["Social development", "社会发展"], ["Accountability", "责任承担"]].map(([en, zh]) => `<li>${bi(esc(en), esc(zh))}</li>`).join("")}</ul>
          </div>`,
      cap: ["The staffing shift this section describes as possible, and the work it names as still needing people. A hypothesis, not a forecast.", "本节所说的人员配置可能如何转变，以及文中点名仍可能需要人的工作。这是假设，不是预测。"] },
  ],
};
FIGS[LA.slug] = [
  { at: "after:1.1", body: `<ol class="ladder reach">
            ${[["Available", "开放", "Published under usable terms", "资源已经以明确方式提供"],
               ["Discoverable", "可发现", "Found without already knowing the institution, title or acronym", "不知道提供者名称的人，也有合理机会找到它"],
               ["Usable", "可利用", "Its language, sequence, prerequisites, format and exercises let this learner make progress", "语言、难度、先修知识、结构与练习，能支持具体的人开始学习"],
               ["Improves independent learning", "提高独立学习能力", "Needs evidence beyond a visit or a download", "需要另外验证：一次访问、一次下载不等于学习成效"]].map(([en, zh, nen, nzh], i) => `<li${i === 3 ? ' class="now"' : ""}><span class="l-no">${String(i + 1).padStart(2, "0")}</span><span class="l-name">${bi(esc(en), esc(zh))}</span><span class="l-note">${bi(esc(nen), esc(nzh))}</span></li>`).join("")}
          </ol>`,
    cap: ["The three conditions this section separates, and the fourth, which a visit or a download cannot show.", "本节区分的三个条件，以及访问量和下载量证明不了的第四个。"] },
  { at: "end:4", body: `<div class="ratio">
            ${biP("p", "rt-name", "Fulfilment rate", "文献需求满足率")}
            <p class="rt-frac"><span class="rt-num">${bi("valid requests legally fulfilled within a specified period", "在约定时限内合法满足的有效请求数")}</span><span class="rt-den">${bi("all valid requests", "全部有效请求数")}</span></p>
            ${biP("p", "rt-h", "Recorded for each request, and nothing more", "每条需求只记录")}
            <ul class="rt-log">${[["Is there an authorized open copy?", "是否有合法开放版本？"], ["Does the institution hold the license?", "机构是否已有授权？"], ["Was lawful document delivery tried?", "是否尝试合规文献传递？"], ["Time, cost to the reader, outcome", "等待多久、支付多少、最终是否取得"]].map(([en, zh]) => `<li>${bi(esc(en), esc(zh))}</li>`).join("")}</ul>
          </div>`,
    cap: ["The measure this section proposes in place of counting database packages. Personal reading histories are not published.", "本节建议用来代替“买了多少数据库”的指标。个人阅读记录不公开。"] },
  { at: "end:7", body: `<ol class="studies">
            ${[["Discoverability task", "资源发现实验", "Whether learners with varied backgrounds find a suitable free course, how long it takes, which prerequisites they miss", "不同背景的学习者能否找到合适的免费课程、花多少时间、遗漏了哪些先修要求", "They find courses but cannot complete them", "找到了课程，却无法完成学习"],
               ["Document-request audit", "学术文献需求审计", "Lawful fulfilment rate, delay and cost for a sample of valid requests", "抽样有效请求的合法全文获取率、等待时间和成本", "Collective purchasing raises costs without improving fulfilment", "联合采购增加了成本，却没有提升全文获取率"],
               ["Instructional comparison", "教学效果比较", "Later, unaided transfer on unfamiliar problems, not just engagement", "不只看体验和投入，还看延迟的、离开 AI 后的独立迁移表现", "AI-assisted answers improve while independent solutions weaken", "AI 让练习答案更好看，却降低了独立解题能力"]].map(([en, zh, men, mzh, fen, fzh], i) => `<li><span class="s-no">${String(i + 1).padStart(2, "0")}</span><span class="s-name">${bi(esc(en), esc(zh))}</span><span class="s-k">${bi("Records", "记录")}</span><span class="s-v">${bi(esc(men), esc(mzh))}</span><span class="s-k s-fail">${bi("It has failed if", "失败信号")}</span><span class="s-v">${bi(esc(fen), esc(fzh))}</span></li>`).join("")}
          </ol>`,
    cap: ["The three studies this section proposes, each with the result that would count against the idea it tests.", "本节提出的三项研究，以及会推翻各自设想的结果。"] },
];
FIGS[AR.slug] = [
  { at: "end:2", plate: "marks", focus: "12%",
    alt: ["Short pencil marks up the painted edge of a door frame, a height in centimeters beside each; behind it, out of focus, a bright room with a window and a chair.", "刷了白漆的门框边上，一道道短短的铅笔印，旁边写着厘米数；后面是失了焦的明亮房间，有一扇窗和一把椅子。"],
    cap: ["Pencil marks on a door frame. Each is a height on one day, not how tall someone will be.", "门框上的铅笔印。每一道是某一天的身高，不是一个人最后能长多高。"] },
  { at: "after:5.9", plate: "city", focus: "30%",
    alt: ["A small city folded from paper on a table in low sun, light falling through its cut-out windows; in the corner a wall still lies flat beside a knife, a pencil and loose paper panes.", "桌上一座用纸折成的小城，低低的阳光穿过一扇扇刻出来的窗；角落里还平放着一面没立起来的墙，旁边是刻刀、铅笔和切下来的小纸片。"],
    cap: ["The city in someone’s head, partly built.", "一个人脑子里的城市，已经盖起来一部分。"] },
  { at: "after:0.1", body: `<div class="odds">
            <div class="od-col">
              ${biP("p", "od-k", "The tappers’ guess", "敲的人估计")}
              ${biP("p", "od-v", "about 1 in 2", "约一半")}
              ${biP("p", "od-n", "of the songs would be named", "的歌能被猜出来")}
            </div>
            <div class="od-col od-real">
              ${biP("p", "od-k", "What the listeners named", "听的人实际猜中")}
              ${biP("p", "od-v", "fewer than 3 in 100", "不到百分之三")}
              ${biP("p", "od-n", "almost none", "几乎全没猜出来")}
            </div>
            <p class="od-foot">${bi("The tapper hears the melody", "敲的人听见旋律")}<span aria-hidden="true">·</span>${bi("The listener hears knocks", "听的人只听见敲击")}</p>
          </div>`,
    cap: ["The tapping study in this section: what the tappers expected, and what the listeners managed. Figures from Newton’s 1990 dissertation.", "本节的敲歌实验：敲的人的估计，和听的人的实际结果。数字出自 Newton 1990 年的博士论文。"] },
  { at: "after:1.4", body: `<ol class="probe">
            ${[["Ask", "提问", "Which is bigger, 0.3 or 0.25?", "0.3 和 0.25，哪个大？", "“0.25.”", "“0.25。”"],
               ["Guess", "猜测", "Is the student reading the digits after the point as a whole number? 25 is bigger than 3.", "是不是把小数点后面当成了整数？25 比 3 大。", "", ""],
               ["Test", "检验", "What about 0.3 and 0.30?", "那 0.3 和 0.30 呢？", "“0.30.” The guess holds. “Equal” would have meant a new guess.", "“0.30。”猜测成立。如果答“一样大”，就换一个猜测。"],
               ["Explain differently", "换个讲法", "Thirty cents or a quarter: which is more?", "三角和两角五分，哪个多？", "Answered at once.", "马上答对。"]].map(([ten, tzh, qen, qzh, aen, azh], i) => `<li${i === 3 ? ' class="now"' : ""}><span class="pb-tag">${bi(esc(ten), esc(tzh))}</span><span class="pb-q">${bi(esc(qen), esc(qzh))}</span>${aen ? `<span class="pb-a">${bi(esc(aen), esc(azh))}</span>` : ""}</li>`).join("")}
          </ol>`,
    cap: ["The decimal question from this section, followed through: guess, check, guess again, then explain it another way. The money is in dollars in English and in jiao and fen in Chinese.", "本节的小数题，一步步走下来：猜测、检验、再修正，然后换一种讲法。英文版换成了美元，中文版是角和分。"] },
  { at: "after:2.1", body: `<ol class="leap">
            ${[["Seen", "看到的", "Misses the same problem a few times in a row", "连着几次没听懂同一道题"],
               ["Inferred", "推断", "“Slow to catch on”", "“反应慢”"],
               ["Inferred", "推断", "“Lacks the ability to learn”", "“没有学习能力”"],
               ["Inferred", "推断", "“Born that way”", "“天生就不行”"]].map(([ken, kzh, en, zh], i) => `<li${i === 0 ? ' class="seen"' : ""}><span class="lp-k">${bi(esc(ken), esc(kzh))}</span><span class="lp-v">${bi(esc(en), esc(zh))}</span></li>`).join("")}
            <li class="lp-end"><span class="lp-k">${bi("Then", "然后")}</span><span class="lp-v">${bi("Patience ends", "耐心到此为止")}</span></li>
          </ol>`,
    cap: ["The chain of judgments this section describes. Only the first step is something anyone actually saw.", "本节描述的一连串判断。只有第一步是真正看到的。"] },
];
// a cell of the Korea table: the number, then its unit and note on a smaller line
const tallyCell = (ven, vzh, uen, uzh) => `<td><span class="tl-v">${bi(esc(ven), esc(vzh))}</span>${uen ? `<span class="tl-u">${bi(esc(uen), esc(uzh))}</span>` : ""}</td>`;
FIGS[BW.slug] = [
  { at: "end:0", plate: "fence", focus: "40%",
    alt: ["A tall board fence in the morning mist with the lights of a pitch behind it, and along its foot a row of wooden crates, all the same height, with nobody on them.", "晨雾里一道高高的木板围栏，后面是球场的灯光；栏脚下一溜木箱，全都一样高，上面没有人。"],
    cap: ["One crate lifts one person above the fence. Once everyone has brought one, they are all level again.", "一只木箱能让一个人看过围栏。人人都搬来一只，大家又一样高了。"] },
  { at: "after:3.5", plate: "maze", focus: "45%",
    alt: ["A small hedge maze in the morning mist, seen from above; the path out of it leads straight to the entrance of a far larger one that runs on into the fog.", "从高处看晨雾里的一座小树篱迷宫；走出它的路，直接通向另一座大得多的迷宫的入口，那座迷宫一直伸进雾里。"],
    cap: ["The way out of the small maze is the way into the larger one.", "走出小迷宫的路，就是走进大迷宫的路。"] },
  { at: "after:0.5", body: `<table class="tally">
            <thead><tr><th scope="col">${bi("South Korea, primary and secondary", "韩国中小学")}</th><th scope="col">2024</th><th scope="col">2025</th></tr></thead>
            <tbody>
              <tr><th scope="row">${bi("Students", "学生人数")}</th>${tallyCell("5.13", "513", "million · down 1.5%", "万人 · 减少 1.5%")}${tallyCell("5.02", "502", "million · down 2.3%", "万人 · 减少 2.3%")}</tr>
              <tr><th scope="row">${bi("Spent on private tutoring", "校外教育支出总额")}</th>${tallyCell("29.2", "29.2", "trillion won · a record, fourth year running", "万亿韩元 · 连续第四年新高")}${tallyCell("27.5", "27.5", "trillion won · down 5.7%", "万亿韩元 · 减少 5.7%")}</tr>
              <tr><th scope="row">${bi("Share of students tutored", "参加辅导的学生比例")}</th>${tallyCell("80%", "80%", "", "")}${tallyCell("75.7%", "75.7%", "", "")}</tr>
              <tr class="now"><th scope="row">${bi("Each month, per student tutored", "参加辅导的学生，每人每月")}</th>${tallyCell("592,000", "59.2", "won", "万韩元")}${tallyCell("604,000", "60.4", "won · a record", "万韩元 · 新高")}</tr>
            </tbody>
          </table>`,
    cap: ["South Korea’s official survey of private education, as reported in sources 3 and 4. In 2025 the total fell, yet each student still being tutored cost more than ever.", "韩国官方的校外教育支出调查，数字据资料 3、4 的报道。2025 年总额回落，可仍在参加辅导的学生，每人每月的花费创了新高。"] },
  { at: "after:3.13", body: `<div class="mazes">
            ${biP("p", "mz-q", "In the next maze, will you still need what this one teaches?", "在下一座迷宫里，还用不用得上这一座要教的东西？")}
            <ol class="mz-list">
              ${[["A cancer researcher", "研究癌症的人", "Solving a protein structure by X-ray crystallography", "用 X 射线晶体学解出蛋白质结构", "Rarely: the work that follows seldom asks for it by hand", "很少：接下来的工作，很少要求亲手重复", "Obstacle: hand it to a tool", "障碍：可以交给工具", "pass"],
                 ["A cancer researcher", "研究癌症的人", "Knowing where a predicted structure might be wrong", "知道预测出来的结构可能在哪里出错", "Always: every judgment after it rests on it", "一直需要：之后的每一个判断都建在它上面", "Foundation: learn it", "地基：自己学会", ""],
                 ["A child adding fractions", "学分数加法的孩子", "Fractional units", "分数单位", "Always: ratio, probability and algebra are built on them", "一直需要：比例、概率、代数都建在它上面", "Foundation: an answer handed over pulls it out", "地基：直接给答案，就是在拆它", ""]].map(([wen, wzh, nen, nzh, aen, azh, ven, vzh, cls]) => `<li${cls ? ` class="mz-${cls}"` : ""}><span class="mz-who">${bi(esc(wen), esc(wzh))}</span><span class="mz-name">${bi(esc(nen), esc(nzh))}</span><span class="mz-a">${bi(esc(aen), esc(azh))}</span><span class="mz-v">${bi(esc(ven), esc(vzh))}</span></li>`).join("")}
            </ol>
          </div>`,
    cap: ["The test from this section, applied to its two examples. Whether a step can be handed to AI depends on the next maze, not on the step itself.", "本节的判断标准，用在文中的两个例子上。一步能不能交给 AI，看的不是这一步本身，而是下一座迷宫。"] },
  { at: "after:4.4", body: `<div class="aims">
            <p class="am-not"><span class="am-k">${bi("Not enough on its own", "单看这些不够")}</span><span class="am-v">${bi("Questions the AI answered", "AI 回答了多少问题")}</span><span class="am-v">${bi("Exercises completed", "学生完成了多少练习")}</span></p>
            <ol class="am-list">
              ${[["An exam", "考试", "Knowledge and strategy, used under that exam’s conditions", "特定考试条件下的知识运用和策略表现"],
                 ["Learning", "学习", "Understanding, retention and transfer", "知识的理解、保持和迁移"],
                 ["Research and creation", "研究和创造", "The questions learners can ask with AI, the hypotheses they can test, the work they can finish that was out of reach before", "借助 AI 能提出什么问题、检验什么假设、完成什么原本做不到的工作"]].map(([gen, gzh, een, ezh], i) => `<li${i === 2 ? ' class="now"' : ""}><span class="am-k">${bi("Goal", "目标")}</span><span class="am-g">${bi(esc(gen), esc(gzh))}</span><span class="am-k">${bi("Look at", "要看")}</span><span class="am-e">${bi(esc(een), esc(ezh))}</span></li>`).join("")}
            </ol>
          </div>`,
    cap: ["The evidence this section asks for, goal by goal. The last row adds to the ones above it rather than replacing them.", "本节按目标列出的证据。最后一行是在前两行之上再加的要求，不是取而代之。"] },
];
// a list of [en, zh] pairs as <li> items
const liPairs = (pairs) => pairs.map(([en, zh]) => `<li>${bi(esc(en), esc(zh))}</li>`).join("");
FIGS[WL.slug] = [
  { at: "after:0.5", body: `<div class="values">
            <div class="vl-col">
              ${biP("p", "vl-k", "Instrumental value", "工具价值")}
              ${biP("p", "vl-h", "As a means to other ends", "作为实现其他目标的手段")}
              <ul class="vl-list">${liPairs([["A job", "工作"], ["An income", "收入"], ["Social standing", "社会地位"]])}</ul>
            </div>
            <div class="vl-col vl-final">
              ${biP("p", "vl-k", "Final value", "最终价值")}
              ${biP("p", "vl-h", "As an end in itself", "作为目的本身")}
              <ul class="vl-list">${liPairs([["Understanding a mathematical theorem", "理解一个数学定理"], ["Coming to know a living process", "认识一种生命现象"], ["Discovering a pattern you never knew", "发现一个此前不知道的规律"]])}</ul>
            </div>
          </div>`,
    cap: ["The two kinds of value this section separates, filled in with its own examples. Competition with AI bears on the first column; the essay’s argument rests on the second.", "本节区分的两种价值，填的是文中自己的例子。与 AI 的竞争影响的是第一栏；本文的论证落在第二栏。"] },
  { at: "after:3.3", body: `<div class="seen">
            <p class="sn-obj">${biP("span", "sn-k", "In front of everyone", "每个人眼前")}${biP("span", "sn-v", "A tree", "一棵树")}</p>
            <div class="sn-more">
              ${biP("p", "sn-k", "What someone who knows biology may also see", "懂生物学的人，还可能看到")}
              <ul class="sn-list">${liPairs([["Cells", "细胞"], ["Photosynthesis", "光合作用"], ["Its evolutionary history", "它的演化历史"], ["Its ties to the whole ecosystem", "它与整个生态系统的联系"]])}</ul>
            </div>
          </div>`,
    cap: ["This section’s example. The tree is the same for everyone; the four things listed are what learning lets a person recognize in it.", "本节的例子。树对谁来说都是同一棵；列出的四样，是学习让人能从中认出的东西。"] },
];
FIGS[TF.slug] = [
  { at: "after:0.4", body: `<ol class="chain">
            ${[["Capability", "能力", "Machines can take on tasks people used to do", "机器能够承担原本由人完成的任务"],
               ["Use", "使用", "Companies and other organizations decide how to use it", "企业和其他组织决定怎样利用这些能力"],
               ["Distribution", "分配", "The gains are shared out through economic and social mechanisms", "收益通过一定的经济与社会机制分配"]].map(([ken, kzh, ven, vzh], i) => `<li${i > 0 ? ' class="now"' : ""}><span class="ch-no">${String(i + 1).padStart(2, "0")}</span><span class="ch-k">${bi(esc(ken), esc(kzh))}</span><span class="ch-v">${bi(esc(ven), esc(vzh))}</span></li>`).join("")}
          </ol>`,
    cap: ["The three processes this section separates. A new capability arrives at the first; what it means for people’s income is settled at the second and third.", "本节区分的三个过程。新的能力出现在第一步；它对人们的收入意味着什么，要到第二、三步才定下来。"] },
  { at: "after:1.5", body: `<div class="forks">
            <p class="fk-q">${biP("span", "fk-k", "Thought experiment", "思想实验")}${biP("span", "fk-t", "Society becomes ten times as productive", "社会生产效率提高十倍")}</p>
            <div class="fk-cols">
              <div class="fk-col">
                ${biP("p", "fk-k", "Outcome 1", "结果一")}
                <ul class="fk-list">${liPairs([["Some people lose their jobs", "部分人失去工作"], ["Those still in work face fierce competition", "仍有工作的人继续激烈竞争"], ["Most of the new gains go to those who own the resources", "新增收益主要归资源所有者"]])}</ul>
              </div>
              <div class="fk-col fk-shared">
                ${biP("p", "fk-k", "Outcome 2", "结果二")}
                <ul class="fk-list">${liPairs([["Shorter working hours", "更短的工作时间"], ["Richer public services", "更丰富的公共服务"], ["Higher real incomes", "更高的实际收入"], ["Gains shared widely in other ways", "其他形式的广泛收益分享"]])}</ul>
              </div>
            </div>
            <p class="fk-foot">${bi("Same technology", "技术相同")}<span aria-hidden="true">·</span>${bi("A different sharing of the gains", "收益分配不同")}</p>
          </div>`,
    cap: ["The thought experiment in this section, not a forecast. Both outcomes start from the same technology; they differ in how its gains are shared.", "本节的思想实验，不是预测。两种结果出自同样的技术，区别在于收益怎样分配。"] },
];
FIGS[ST.slug] = [
  { at: "after:0.1", body: `<ol class="checks">
            ${[["20 Nov 2026", "2026-11-20", "Announced: a proof found with Claude, released as a Lean library of about 17 million lines", "公布：一个与 Claude 合作得到的证明，以约 1700 万行的 Lean 代码库发布", "Released", "已发布", "done"],
               ["21 Nov 2026", "2026-11-21", "Lean FRO and Mathlib Initiative: the library compiles, proves exactly Mathlib’s statement of the Riemann Hypothesis, and is accepted by several independent checkers", "Lean FRO 与 Mathlib Initiative：代码库能通过编译，证明的正是 Mathlib 中黎曼猜想的陈述，并被多个独立检查器接受", "Checked by machine", "机器已核验", "done"],
               ["In progress", "进行中", "Accounts of the proof written for human readers", "面向人类读者的证明解读", "Being written", "撰写中", "open"],
               ["Not yet", "尚未", "Journal peer review; formal recognition by bodies such as the Clay Mathematics Institute", "期刊同行评审；克雷数学研究所等机构的正式认定", "Not yet", "尚未", "open"]].map(([den, dzh, ten, tzh, sen, szh, cls]) => `<li class="ck-${cls}"><span class="ck-d">${bi(esc(den), esc(dzh))}</span><span class="ck-t">${bi(esc(ten), esc(tzh))}</span><span class="ck-s">${bi(esc(sen), esc(szh))}</span></li>`).join("")}
          </ol>`,
    cap: ["Where the proof described in this section stood on 28 November 2026, from sources 1–3. Checked by a machine is not yet the same as understood by people.", "本节所说的证明在 2026 年 11 月 28 日的状态，据资料 1–3。被机器核验，还不等于被人理解。"] },
  { at: "after:2.2", body: `<div class="posts">
            <ol class="ps-list">
              <li class="ps-was"><span class="ps-k">${bi("At first", "起初")}</span><span class="ps-v">${bi("“AI cannot really reason.”", "“AI 并不会真正推理。”")}</span></li>
              <li class="ps-ev"><span class="ps-k">${bi("Then", "然后")}</span><span class="ps-v">${bi("A breakthrough in reasoning", "推理上取得突破")}</span></li>
              <li class="ps-now"><span class="ps-k">${bi("Now", "现在")}</span><span class="ps-v">${bi("“It has no direct economic value.”", "“它没有直接的经济价值。”")}</span><span class="ps-tag">${bi("The standard has moved", "标准变了")}</span></li>
            </ol>
            <p class="ps-q">${biP("span", "ps-k", "The question to ask first", "应该先回答的问题")}${biP("span", "ps-t", "What evidence would make me change my view?", "什么样的证据，能让我改变观点？")}</p>
          </div>`,
    cap: ["The pattern this section calls moving the goalposts. Written from the essay’s description, not quoted from real comments.", "本节所说的“移动球门”。根据文中的描述写成，不是真实评论的引文。"] },
];
FIGS[MS.slug] = [
  { at: "after:0.0", body: `<ol class="descent">
            ${[["Where the student is stuck", "学生卡住的地方", "Derivatives", "导数"],
               ["One step back", "退一步", "Instantaneous rate of change", "瞬时变化率"],
               ["Further back", "再退一步", "Average rate of change; the idea of a function", "平均变化率、函数关系"],
               ["Where to start", "从这里开始", "Something they already understand", "他已经能够理解的部分"]].map(([ken, kzh, ven, vzh], i) => `<li${i === 3 ? ' class="now"' : ""}><span class="dc-k">${bi(esc(ken), esc(kzh))}</span><span class="dc-v">${bi(esc(ven), esc(vzh))}</span></li>`).join("")}
          </ol>`,
    cap: ["The breaking-down this section describes, for one student. Each step back is an idea the one above rests on, until it reaches ground they already stand on.", "本节描述的拆解，以一个学生为例。每退一步，都是上一层所依赖的概念，直到退到他已经站稳的地方。"] },
  { at: "after:1.3", body: `<div class="reframe">
            ${biP("p", "rf-h", "When dividing more finely does not help, change the representation", "继续细分不起作用时，换一种表征")}
            <ul class="rf-list">${[["Symbols", "符号", "Pictures", "图像"],
               ["An abstract relationship", "抽象关系", "Something that can be handled directly", "可以直接操作的对象"],
               ["One line of explanation", "一条解释路径", "Another line of explanation", "另一条解释路径"]].map(([aen, azh, ben, bzh]) => `<li><span class="rf-from">${bi(esc(aen), esc(azh))}</span><span class="rf-to"><span class="rf-arrow" aria-hidden="true">→</span>${bi(esc(ben), esc(bzh))}</span></li>`).join("")}</ul>
          </div>`,
    cap: ["The three changes of representation this section names. The knowledge stays the same; the way in changes.", "本节提到的三种表征转换。知识没有变，变的是进入它的方式。"] },
  { at: "after:3.1", body: `<div class="budget">
            <p class="bg-eq" aria-hidden="true"><span>T</span><span class="bg-op">≤</span><span>L</span></p>
            <dl class="bg-defs">
              <div><dt>T</dt><dd>${bi("The shortest feasible time to master a goal", "掌握一个目标所需的最短可行时间")}</dd></div>
              <div><dt>L</dt><dd>${bi("The time a person can devote to learning", "这个人能够投入的学习时间")}</dd></div>
            </dl>
            <p class="bg-foot">${bi("One necessary condition", "必要条件之一")}<span aria-hidden="true">·</span>${bi("Not a sufficient one", "不是充分条件")}</p>
          </div>`,
    cap: ["The condition in this section, written out. If T is greater than L, the goal may be reachable in principle and still not within the life a person actually has.", "本节的条件，写成式子。如果 T 大于 L，目标即便原则上可以达到，也不在这个人实际拥有的一生之内。"] },
];
FIGS[CL.slug] = [
  { at: "after:3.0", body: `<table class="instruments">
            <thead><tr><th scope="col">${bi("Technique", "技术")}</th><th scope="col">${bi("What it mainly shows", "能够提供的主要信息")}</th><th scope="col">${bi("What it cannot answer directly", "不能直接回答的问题")}</th></tr></thead>
            <tbody>
              ${[["EEG", "脑电图", "Electroencephalography", "EEG", "How the brain’s electrical activity changes over time", "神经电活动的时间变化", "Precise molecular changes across the whole brain", "精确的全脑分子变化"],
                 ["fMRI", "功能磁共振", "Functional MRI", "fMRI", "Blood-oxygen signals linked to neural activity", "与神经活动相关的血氧信号", "How particular synapses or molecules encode knowledge", "具体突触或分子如何编码知识"],
                 ["dMRI", "扩散磁共振", "Diffusion MRI", "dMRI", "Indirect information about tissue microstructure", "脑组织微结构的间接信息", "The full state of individual neural connections", "单个神经连接的完整状态"],
                 ["MRS", "磁共振波谱", "Magnetic resonance spectroscopy", "MRS", "Concentrations of some metabolites", "部分代谢物的浓度信息", "The molecular state of the whole brain and how it changes", "全脑分子状态及其动态变化"],
                 ["PET", "正电子发射断层成像", "Positron emission tomography", "PET", "The molecular target of a particular tracer, such as SV2A, a proxy for synaptic density (sources 5, 6)", "特定示踪剂对应的分子靶点，例如作为突触密度代理指标的 SV2A（资料 5、6）", "Every synapse, and every representation of knowledge", "全部突触和全部知识表征"]].map(([aen, azh, nen, nzh, sen, szh, cen, czh], i) => `<tr${i === 4 ? ' class="now"' : ""}><th scope="row"><span class="in-a">${bi(esc(aen), esc(azh))}</span><span class="in-n">${bi(esc(nen), esc(nzh))}</span></th><td>${bi(esc(sen), esc(szh))}</td><td class="in-no">${bi(esc(cen), esc(czh))}</td></tr>`).join("")}
            </tbody>
          </table>`,
    cap: ["The tools this section compares. Each sees certain scales and certain targets; none of them reads off how much a person knows, or how much more they could learn.", "本节比较的几种工具。每一种只看得到特定的尺度和对象；没有一种能读出一个人懂多少，或者还能学会多少。"] },
  { at: "after:4.2", body: `<div class="quad">
            <span class="qd-c qd-c1" aria-hidden="true">${bi("Neural change detected", "检测到神经变化")}</span>
            <span class="qd-c qd-c2" aria-hidden="true">${bi("No neural change detected", "未检测到神经变化")}</span>
            <span class="qd-r qd-r1" aria-hidden="true">${bi("Learning improved", "学习表现改善")}</span>
            <span class="qd-r qd-r2" aria-hidden="true">${bi("No clear improvement", "未明显改善")}</span>
            <ol class="qd-list">
              ${[["Improved · change detected", "改善 · 检测到变化", "Did the change cause the learning?", "变化是否对目标学习具有因果作用？"],
                 ["Improved · no change detected", "改善 · 未检测到变化", "Did the measuring tools miss the scale that matters?", "测量工具是否遗漏了相关尺度？"],
                 ["No clear improvement · change detected", "未明显改善 · 检测到变化", "Is it learning that has not yet shown, compensation, or a non-specific response?", "变化是否属于尚未体现的学习、补偿或非特异反应？"],
                 ["No clear improvement · no change detected", "未明显改善 · 未检测到变化", "Is the method ineffective, the measurement too coarse, or is there a physiological constraint?", "是方法无效、测量不足，还是存在生理约束？"]].map(([ken, kzh, qen, qzh], i) => `<li${i === 3 ? ' class="now"' : ""}><span class="qd-k">${bi(esc(ken), esc(kzh))}</span><span class="qd-q">${bi(esc(qen), esc(qzh))}</span></li>`).join("")}
            </ol>
          </div>`,
    cap: ["The four observations this section imagines, and the question each one leaves open. Only the last points towards a physiological limit, and even it does not prove one.", "本节设想的四种观察结果，以及每一种留下的问题。只有最后一种指向生理极限，而它也不足以证明极限存在。"] },
];
FIGS[DK.slug] = [
  { at: "after:1.5", body: `<ol class="routes">
            ${[["Sea slug (Aplysia) · 2018", "海兔 · 2018", "RNA from trained animals, injected into untrained ones", "受训个体的 RNA，注射进未受训个体", "A simple effect resembling long-term sensitization", "一种类似长期敏化的简单效应", "Between individuals", "跨个体", "shown"],
               ["Mouse · 2019", "小鼠 · 2019", "Optogenetic stimulation of one olfactory glomerulus, paired with a reward or aversion pathway", "光遗传学刺激一个嗅小球，与奖励或厌恶通路配对", "Approaching or avoiding one odour never met in training", "趋近或回避训练中从未出现的某种气味", "Within one animal", "同一个体内", "shown"],
               ["Human · 2011", "人类 · 2011", "Decoded fMRI neurofeedback in early visual cortex", "早期视觉皮层的解码功能磁共振神经反馈", "Better discrimination of one orientation", "对某一朝向的辨别能力提高", "Within one person", "同一个体内", "shown"],
               ["This essay", "本文", "Adjusting the brain’s physical state directly", "直接调整大脑的物理状态", "Abstract understanding that can explain, reason and transfer", "能够解释、推理和迁移的抽象理解", "Not shown by any study", "尚无任何研究实现", "asked"]].map(([wen, wzh, ren, rzh, fen, fzh, ten, tzh, cls]) => `<li class="ro-${cls}"><span class="ro-who">${bi(esc(wen), esc(wzh))}</span><span class="ro-k">${bi("Route", "路径")}</span><span class="ro-v">${bi(esc(ren), esc(rzh))}</span><span class="ro-k">${bi("What formed", "形成了什么")}</span><span class="ro-v ro-what">${bi(esc(fen), esc(fzh))}</span><span class="ro-tag">${bi(esc(ten), esc(tzh))}</span></li>`).join("")}
          </ol>`,
    cap: ["The three experiments in this section (sources 1, 3 and 4) beside the question the essay asks. The dashed row is a thought experiment; no study has done it.", "本节的三项实验（资料 1、3、4），与本文提出的问题并列。虚线那一行是思想实验，还没有任何研究做到。"] },
  { at: "after:2.2", body: `<div class="strata">
            <div class="sa-top">
              ${biP("p", "sa-block", "Mathematics", "数学")}
              ${biP("p", "sa-block", "Literature", "文学")}
            </div>
            <p class="sa-note sa-note-top">${biP("span", "sa-k", "Content: what was learned", "内容：学到了什么")}${biP("span", "sa-v", "Writing this in would be knowledge writing", "直接写入这一层，才是知识写入")}</p>
            ${biP("p", "sa-base", "The same training method", "相同的训练方法")}
            <p class="sa-note sa-note-base">${biP("span", "sa-k", "Mechanism: how learning happens", "机制：学习如何发生")}${biP("span", "sa-v", "Raising this would be learning-ability enhancement", "增强这一层，是学习能力增强")}</p>
          </div>`,
    cap: ["The two kinds of change this section separates, drawn on its own analogy: two models, one method. Copying the shared layer does not copy what sits on it. An illustration, not a model of the brain.", "本节区分的两类变化，画的是文中自己的比喻：两个模型，同一种训练方法。复制共同的那一层，并不能复制上面那一层。这是示意，不是大脑的模型。"] },
];
// the same line of working, as four people see it: a part is lit (l), questioned (q) or barely there (d)
const seen = (...parts) => parts.map(([t, c]) => `<span class="se-${c}">${t}</span>`).join(" ");
const EQ = ["120", "÷", "0.8", "=", "150"];
FIGS[TA.slug] = [
  { at: "after:0.7", body: `<ol class="sees">
            ${[["Halfway there", "写了一半", "nlnnn", "“So that’s why it’s divided.”", "“原来是要除回去。”", "Learned something", "学会了"],
               ["Lost from the start", "从头就没懂", "nqqnn", "“Where does 0.8 come from? Why divide?”", "“0.8 从哪里来？为什么是除？”", "More confused than before", "更糊涂了"],
               ["Fed up before starting", "还没开始就烦", "ddddd", "“That looks like a lot of thinking.”", "“要想很久。”", "Still doesn’t know whether they could have done it", "还是不知道自己会不会"],
               ["Out of time", "来不及", "ddddl", "“Next.”", "“下一题。”", "Finished a little sooner", "早一点写完"]].map(([wen, wzh, how, ten, tzh, gen, gzh]) => `<li>${biP("span", "se-who", esc(wen), esc(wzh))}<span class="se-eq">${seen(...EQ.map((t, i) => [t, how[i]]))}</span>${biP("span", "se-say", esc(ten), esc(tzh))}${biP("span", "se-got", esc(gen), esc(gzh))}</li>`).join("")}
          </ol>`,
    cap: ["One line of answer, as each of the four students in this section sees it, and what each is left with. Their words are written for this figure.", "同一行答案，在本节四个学生眼里的样子，和他们各自最后得到的。他们说的话是为本图写的。"] },
  { at: "after:4.3", body: `<div class="hours">
            ${[["Half an hour", "半个小时", 25, "An hour and a half left to play", "还剩一个半小时可以玩"], ["Two hours", "两个小时", 100, "", ""]].map(([en, zh, w, len, lzh]) => `<div class="hr-row">
              ${biP("p", "hr-k", esc(en), esc(zh))}
              <div class="hr-line"><ol style="--w: ${w}%" aria-label="Eight problems" data-aria-label-en="Eight problems" data-aria-label-zh="八道题">${Array.from({ length: 8 }, (_, i) => `<li><span>${i + 1}</span></li>`).join("")}</ol>${len ? biP("span", "hr-left", esc(len), esc(lzh)) : ""}</div>
            </div>`).join("\n            ")}
            <div class="hr-axis" aria-hidden="true"><span>0</span><span>${bi("30 min", "30 分钟")}</span><span>${bi("1 h", "1 小时")}</span><span class="hr-90">${bi("1.5 h", "1.5 小时")}</span><span>${bi("2 h", "2 小时")}</span></div>
          </div>`,
    cap: ["The same eight problems, on the two students’ clocks from this section. Homework is set by the problem and paid for in time.", "同样八道题，放在本节两个学生各自的时间里。作业按题数布置，要用时间来还。"] },
];
// the sentence and the questions read closely in the figure are the essay's own
const HEARD = {
  en: ["To solve −2x < 6 I divide both sides by −2. Why does the less-than sign have to turn into a greater-than sign?", "nd what did you do in your first step?", "Why did you divide by −2?", "First, tell me: what does an inequality mean?", "So why do you think the sign changes?"],
  zh: ["解 −2x < 6，两边除以 −2，为什么小于号要变成大于号？", "那你第一步做了什么？", "为什么要除以 −2 呢？", "你先说说，不等式是什么意思？", "那你觉得，符号为什么会变？"],
};
for (const [language, lines] of Object.entries(HEARD)) for (const line of lines) if (!AB[language].intro.some((x) => x.includes(line))) throw new Error(`asking back: the figure quotes a line that is not in the essay: ${line}`);
// a point on the number line, from −6 to 6
const onLine = (v) => `${(((v + 6) / 12) * 100).toFixed(2)}%`;
FIGS[AB.slug] = [
  { at: "after:0.2", body: `<div class="flip">
            <div class="fl-ruler" role="img" aria-label="A number line. 3 and 5 on the right move to −3 and −5 on the left when multiplied by −1, so 5, the larger, becomes −5, the smaller." data-aria-label-en="A number line. 3 and 5 on the right move to −3 and −5 on the left when multiplied by −1, so 5, the larger, becomes −5, the smaller." data-aria-label-zh="一条数轴。右边的 3 和 5 乘以 −1，翻到左边的 −3 和 −5；原来较大的 5，变成了较小的 −5。">
              <span class="fl-arc" style="--r: ${(5 / 12) * 100}%"></span><span class="fl-arc" style="--r: ${(3 / 12) * 100}%"></span>
              <span class="fl-op">× (−1)</span>
              ${[-5, -3, 0, 3, 5].map((v) => `<span class="fl-pt${v === 0 ? " fl-zero" : v < 0 ? " fl-new" : ""}" style="--x: ${onLine(v)}"><i></i><b>${v < 0 ? `−${-v}` : v}</b></span>`).join("")}
            </div>
            <p class="fl-say"><span class="fl-new">−5 &lt; −3</span><span class="fl-was">3 &lt; 5</span></p>
            <p class="fl-note">${bi("Now −3 is the bigger one", "现在 −3 更大")}<span aria-hidden="true">·</span>${bi("Further right is bigger", "越往右越大")}</p>
          </div>`,
    cap: ["The question in this section, drawn. Turn both numbers round zero and their order turns with them.", "把本节的那个问题画出来：两个数一起绕着 0 翻过去，大小的顺序也跟着翻过来。"] },
  { at: "after:2.1", body: `<div class="heard">
            <p class="hd-q">${bi("“To solve −2x &lt; 6 I <u>divide both sides by −2</u><sup>1</sup>. <em>Why</em><sup>3</sup> does the <u>less-than sign have to turn into a greater-than sign</u><sup>2</sup>?”", "“解 −2x &lt; 6，<u>两边除以 −2</u><sup>1</sup>，<em>为什么</em><sup>3</sup><u>小于号要变成大于号</u><sup>2</sup>？”")}</p>
            <ol class="hd-list">
              ${[["Already said", "已经说了", "The first step", "第一步是什么", "“And what did you do in your first step?” “Why did you divide by −2?”", "“那你第一步做了什么？”“为什么要除以 −2 呢？”"],
                 ["Already said", "已经说了", "What the signs mean, and that they change", "符号的意思，以及它会变", "“First, tell me: what does an inequality mean?”", "“你先说说，不等式是什么意思？”"],
                 ["Missing", "缺的这一块", "Why", "为什么", "“So why do you think the sign changes?”", "“那你觉得，符号为什么会变？”"]].map(([ken, kzh, en, zh, qen, qzh], i) => `<li${i === 2 ? ' class="now"' : ""}>${biP("span", "hd-k", esc(ken), esc(kzh))}${biP("span", "hd-v", esc(en), esc(zh))}<span class="hd-a">${bi("The tutor asked:", "Tutor 问的是：")} ${bi(esc(qen), esc(qzh))}</span></li>`).join("")}
            </ol>
          </div>`,
    cap: ["The student’s first sentence, read closely, beside the tutor’s four questions. Three ask for what the sentence already says; the last hands the student’s own question back.", "把学生的第一句话读细一点，再和 Tutor 的四个问题对照：三个问的是这句话里已经有的，最后一个把学生自己的问题又还给了他。"] },
  { at: "after:3.6", body: `<div class="memo">
            <ol>
              ${[["Last month", "上个月", "Slips on the minus sign", "会在负号上出错", "Gets it right today", "今天做对了", "gone"],
                 ["Two weeks ago", "两周前", "Says “got it” when sometimes they haven’t yet", "说“懂了”的时候，有时还没懂", "Try one problem before moving on", "先试一道，再往下走", ""],
                 ["Last week", "上周", "An actual number helps more than the theorem", "举一个具体的数，比讲定理更管用", "Still true", "现在还是这样", "keep"],
                 ["Yesterday", "昨天", "Clear about why the sign flips", "明白符号为什么会翻过来", "Wrong again. Tired? Look once more tomorrow", "又错了。是累了吗？明天再看一次", "gone"]].map(([den, dzh, en, zh, nen, nzh, cls]) => `<li${cls ? ` class="mm-${cls}"` : ""}>${biP("span", "mm-d", esc(den), esc(dzh))}${biP("span", "mm-v", esc(en), esc(zh))}${biP("span", "mm-n", esc(nen), esc(nzh))}</li>`).join("")}
            </ol>
            <p class="mm-label"><span class="mm-d">${bi("A label", "标签")}</span><span class="mm-v">${bi("“You’re just no good at negative numbers.”", "“你就是负数不行。”")}</span><span class="mm-n">${bi("No date. Nothing left to check", "没有日期，也不再核对")}</span></p>
          </div>`,
    cap: ["What a memory of clues could look like: each note has a date and is checked again. Constructed from this section’s examples, not the notes of a real tutor or student.", "一份“线索”式的记忆可以是什么样子：每一条都有日期，每一次都再核对。根据本节的例子构造，不是真实 Tutor 或学生的记录。"] },
];
// the pull quote goes after this section (skipped when it repeats the dek or a callout)
const PULL_AFTER = { "when-learning-starts-to-feel-like-failure": "after:5.0", "the-classroom-does-not-need-30-robots": "end:0" };

// ---------------------------------------------------------------- essay page
// [text](slug) links another Journal essay, [text](slug#n) its section n
const ESSAY_HEADINGS = {};
for (const p of BLOG_POSTS) ESSAY_HEADINGS[slug(p)] = p.sections.map((sec) => sec.heading);
function xref(m, label, target, sec) {
  if (ESSAY_HEADINGS[target] === undefined) throw new Error(`link to an essay that is not in the Journal: ${target}`);
  let hash = "";
  if (sec) {
    const heading = ESSAY_HEADINGS[target][Number(sec) - 1];
    if (heading === undefined) throw new Error(`link to a missing section: ${target}#${sec}`);
    hash = `#${articleHeadingId(heading)}`;
  }
  return `<a class="xref" href="../${target}/index.html${hash}">${label}</a>`;
}
function prose(text, zh = false) {
  return esc(text)
    .replace(/\[([^\]]+)\]\(([a-z0-9-]+)(?:#(\d+))?\)/g, xref)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(zh ? /〔资料 ?(\d+)〕/g : /\s?\[(\d+)\]/g, (m, n) => `<a class="fn" href="#source-${n}" aria-label="${zh ? `资料 ${n}` : `Source ${n}`}">${n}</a>`);
}
// where a Chinese title may break is decided once for every page, when it is published (breakChineseTitles)
const biH = (en) => biE(en);
function sources(list) {
  return `<section class="sources" aria-labelledby="sources">
          <h2 id="sources" class="src-h">${biE("Sources and further reading", "资料来源与延伸阅读")}</h2>
          <ol class="notes-list">${list.map((src, i) => `<li id="source-${i + 1}"><span><a href="${esc(src.url)}" rel="noopener">${sourcePair(src)}</a></span></li>`).join("")}</ol>
        </section>`;
}
function steps(prog) {
  return `<ol class="steps">${prog.map((x) => `<li><span class="st-l">${biE(x.label)}</span><span class="st-t">${biE(x.text)}</span></li>`).join("")}</ol>`;
}
function callout(c, cls = "") {
  return `<aside class="callout${cls}">
          <p class="kicker">${biE(c.label)}</p>
          ${c.title ? `<h3>${biE(c.title)}</h3>` : ""}
          ${biP("p", "", esc(c.body), esc(Z(c.body)))}
        </aside>`;
}

// Share, at the end of the byline strip (share.js): one "Share" control that opens a short list:
// copy link, post on X, and the device's own share sheet where there is one. Hidden until the script
// runs, because none of it works without script.
const LINK_ICON = `<svg class="share-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.6 9.4a2.9 2.9 0 0 0 4.1 0l2.2-2.2a2.9 2.9 0 0 0-4.1-4.1l-.9.9"/><path d="M9.4 6.6a2.9 2.9 0 0 0-4.1 0L3.1 8.8a2.9 2.9 0 0 0 4.1 4.1l.9-.9"/></svg>`;
const ARROW_OUT = `<svg class="share-out" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4"/></svg>`;
const shareControl = (id = "share-list") => `<div class="essay-share" data-share hidden>
            <button type="button" class="share-btn kicker" data-share-toggle aria-expanded="false" aria-controls="${id}">${LINK_ICON}<span class="share-idle">${biE("Share", "分享")}</span><span class="share-done">${biE("Link copied", "链接已复制")}</span></button>
            <div class="share-list" id="${id}" data-share-list role="group" aria-label="Share this essay" data-aria-label-en="Share this essay" data-aria-label-zh="分享这篇文章" hidden>
              <button type="button" class="share-item" data-share-copy data-state="idle"><span class="share-idle">${biE("Copy link", "复制链接")}</span><span class="share-fail">${biE("Copy it from here", "请在下面复制")}</span></button>
              <input class="share-field" data-share-field type="text" readonly hidden aria-label="Link to this essay" data-aria-label-en="Link to this essay" data-aria-label-zh="这篇文章的链接">
              <a class="share-item" data-share-x href="https://x.com/intent/tweet" target="_blank" rel="noopener noreferrer" aria-label="Post on X (opens in a new tab)" data-aria-label-en="Post on X (opens in a new tab)" data-aria-label-zh="发到 X（在新标签页打开）"><span>${biE("Post on X", "发到 X")}</span>${ARROW_OUT}</a>
              <button type="button" class="share-item" data-share-native hidden><span>${biE("More…", "更多…")}</span></button>
            </div>
            <span class="share-said" data-share-said role="status"></span>
          </div>`;

/** a title as it stands inside the quotation marks of a reference: its own marks become single, and the full stop goes inside */
const citedTitle = (t) => {
  const own = /^“(.*)”$/u.exec(t), text = own ? own[1] : t, full = /[?!.]$/u.test(text) ? text : `${text}.`;
  return own ? `‘${full}’` : full;
};

function essayPage(p, idx) {
  const s = slug(p), cover = COVERS[s], rt = readingTime(p), n = BLOG_POSTS.length;
  const figs = FIGS[s] ?? [];
  let figNo = 0;
  const figAt = (key) => figs.filter((f) => f.at === key).map((f) => {
    // a plate carries one line and no number: nothing in the text points to it
    if (f.plate) return `        <figure class="fig fig-full"${f.focus ? ` style="--at: ${f.focus}"` : ""}>
          ${fullPlate(f.plate, f.alt)}
          <figcaption>${bi(esc(f.cap[0]), esc(f.cap[1]))}</figcaption>
        </figure>`;
    figNo += 1;
    return `        <figure class="fig${f.cls ? " " + f.cls : ""}" id="fig${figNo}">
          ${f.body}
          <figcaption><b>${bi(`Fig. ${figNo}`, `图 ${figNo}`)}</b>${bi(esc(f.cap[0]), esc(f.cap[1]))}</figcaption>
        </figure>`;
  }).join("\n");
  const pull = (key) => PULL_AFTER[s] === key ? `        <blockquote class="pull">${biE(p.pullQuote)}</blockquote>` : "";

  const body = [];
  // a paragraph starting with "> " is a spoken line, set apart. The drop cap goes on the essay's first
  // paragraph, or, when it opens with a lead-in and spoken lines, on the first full paragraph after them.
  const dropAt = (p.intro ?? []).findIndex((x) => !x.startsWith("> ") && x.length > 80);
  // a paragraph made of "- " lines is a list
  const items = (t, zh) => t.split("\n").map((line) => `<li>${prose(line.replace(/^- /, ""), zh)}</li>`).join("");
  const para = (text, first) => {
    if (text.startsWith("- ")) return "        " + biP("ul", "prose-list", items(text, false), items(Z(text), true));
    const zh = Z(text), said = text.startsWith("> ");
    const cls = said ? "said" : first ? "first" : "";
    // 一 set two lines high reads as a dash: a Chinese opening on it keeps its size
    const flat = cls === "first" && zh.startsWith("一") ? "first is-flat" : cls;
    return "        " + `<p class="en${cls ? ` ${cls}` : ""}">${prose(said ? text.slice(2) : text)}</p><p class="zh${flat ? ` ${flat}` : ""}" lang="zh-CN">${prose(said ? zh.slice(2) : zh, true)}</p>`;
  };
  (p.intro ?? []).forEach((text, k) => body.push(para(text, k === dropAt)));
  p.sections.forEach((sec, i) => {
    body.push(`        <h2 id="${articleHeadingId(sec.heading)}"><span class="no">§${i + 1}</span><span>${biH(sec.heading)}</span></h2>`);
    body.push(figAt(`before:${i}`));
    sec.paragraphs.forEach((text, k) => {
      body.push(para(text, i === 0 && k === 0 && !p.intro));
      body.push(figAt(`after:${i}.${k}`)); body.push(pull(`after:${i}.${k}`));
    });
    if (sec.progression) body.push(`        <figure class="fig fig-steps">${steps(sec.progression)}</figure>`);
    if (sec.callout) body.push("        " + callout(sec.callout));
    body.push(figAt(`end:${i}`)); body.push(pull(`end:${i}`));
  });
  // the end leads to one essay: the next one, opened on its own cover (after the last, the first again),
  // and in small type the one before and one more on the same subject
  const next = BLOG_POSTS[(idx + 1) % n], prev = BLOG_POSTS[idx - 1];
  const kin = BLOG_POSTS.filter((q) => q !== p && q !== next && SUBJECT[slug(q)] === SUBJECT[s]);
  const same = kin.find((q) => q !== prev) ?? kin[0];
  const [, subjectEn, subjectZh] = SUBJECTS.find(([k]) => k === SUBJECT[s]);
  const nc = COVERS[slug(next)], nrt = readingTime(next);
  const ending = `<section class="nx" aria-label="Next essay" data-aria-label-en="Next essay" data-aria-label-zh="下一篇">
    <a href="../${slug(next)}/index.html" data-turn="next">
      <span class="nx-pic"><img src="../../assets/journal/${nc.img}" srcset="${coverSet("../../", nc.img)}" sizes="(max-width: 860px) 100vw, 50vw" alt="" width="900" height="1100" loading="lazy" decoding="async" style="object-position:50% ${FOCUS[nc.img] ?? 50}%"></span>
      <span class="nx-copy">
        <span class="nx-k">${idx + 1 === n ? bi("Back to the newest essay", "回到最新的一篇") : bi("Next essay", "下一篇")}</span>
        <span class="essay-title is-essay zh-keep" style="${titleStyle(next)}">${biH(next.title)}</span>
        <span class="nx-dek">${biE(next.excerpt)}</span>
        <span class="nx-when">${biE(next.publishedDate)}${bi(`, ${nrt.en} min`, `，${nrt.zh} 分钟`)}</span>
      </span>
    </a>
  </section>
  <nav class="wrap essay-nav nx-also" data-aria-label-en="Essays" data-aria-label-zh="札记" aria-label="Essays">
    ${same ? `<a class="nx-same" href="../${slug(same)}/index.html"><img data-cover src="../../assets/journal/${thumb(COVERS[slug(same)].img)}" alt="" width="440" height="538" loading="lazy" decoding="async"><span><span class="kicker">${bi(`Also on ${subjectEn.toLowerCase()}`, `同样谈${subjectZh}`)}</span><span class="t">${biE(same.title)}</span></span></a>` : "<span></span>"}
    ${prev ? `<a class="prev" data-turn="prev" href="../${slug(prev)}/index.html"><span class="kicker">${bi("Previous essay", "上一篇")}</span><span class="t">${biE(prev.title)}</span></a>` : "<span></span>"}
    <a class="all kicker" href="../index.html">${biE("All essays", "全部札记")}</a>
  </nav>`;

  const main = `<main id="main" class="es">
  <header class="essay-head">
    <div class="essay-grid">
      <div>
        <p class="cf-top"><span><a href="../index.html">${biE("Essays")}</a>${bi(`, ${idx + 1} of ${n}`, `，第 ${idx + 1} 篇，共 ${n} 篇`)}</span><time datetime="${DATE_ISO[p.publishedDate]}">${biE(p.publishedDate)}</time></p>
        <h1 class="essay-title is-essay${p.title.startsWith("“") ? " is-quoted" : ""}" style="${titleStyle(p)}">${biH(p.title)}</h1>
        ${biP("p", "essay-dek", esc(p.excerpt), esc(Z(p.excerpt)))}
        <div class="essay-by">
          <p class="essay-byline kicker"><span><a href="../../about/index.html">Teachometry</a></span><span>${bi(`${p.sections.length} sections · <span class="nw">about ${rt.en} min</span>`, `${p.sections.length} 节 · <span class="nw">约 ${rt.zh} 分钟</span>`)}</span></p>
          ${shareControl()}
        </div>
      </div>
      <figure class="cover-plate" data-cover-open>
        <img src="../../assets/journal/${cover.img}" srcset="${coverSet("../../", cover.img)}" sizes="(max-width: 860px) 100vw, max(50vw, 82vh)" alt="${esc(cover.alt[0])}" width="900" height="1100" fetchpriority="high" style="object-position:50% ${FOCUS[cover.img] ?? 50}%" data-alt-en="${esc(cover.alt[0])}" data-alt-zh="${esc(cover.alt[1])}">
        <figcaption>${bi(esc(cover.cap[0]), esc(cover.cap[1]))}</figcaption>
      </figure>
    </div>
  </header>

  <div class="wrap essay-body">
    <nav class="essay-toc" aria-label="On this page">
      <p class="kicker">${biE("On this page")}</p>
      <ol>
${p.sections.map((sec) => `        <li><a href="#${articleHeadingId(sec.heading)}">${biE(sec.heading)}</a></li>`).join("\n")}
      </ol>
    </nav>
    <article class="essay-text">
      <div class="prose">
${body.filter(Boolean).join("\n")}
        ${callout({ label: "Evidence boundary", body: p.evidenceBoundary }, " boundary")}
${p.sources ? "        " + sources(p.sources) : ""}
      </div>
      ${SUBJECT[s] === "teaching" ? biP("p", "jx-out", 'Now judge one yourself: a student, a tutor’s reply, one decision. <a href="../../micro-review/index.html">Try Micro-Review, about 60 seconds</a>', '轮到你来判断：一个学生，一段 Tutor 的回复，一个决定。<a href="../../micro-review/index.html">试试微评审，大约 60 秒</a>') : ""}
      <div class="essay-cite">
        <p class="kicker">${bi("Cite this essay", "引用本文")}</p>
        <p id="cite-text">${bi(esc(`Teachometry. “${citedTitle(p.title)}” Teachometry Essays, ${p.publishedDate}. https://teachometry.com/blog/${s}/`), esc(`Teachometry。《${Z(p.title)}》。Teachometry 札记，${Z(p.publishedDate)}。https://teachometry.com/zh-cn/blog/${s}/`))}</p>
        <button type="button" class="cite-copy" data-copy-from="cite-text"><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>复制</span></button>
      </div>
      <div class="essay-end-share">
          ${shareControl("share-list-end")}
      </div>
    </article>
  </div>

  ${ending}
</main>`;
  return frame({ prefix: "../../", title: `${p.title} — Teachometry`, titleZh: `${Z(p.title)} — Teachometry`, description: p.description, body: main, current: "journal", css: ["journal.css"], scripts: ["share.js", "essay.js"] });
}

// where the subject of each cover sits (per cent from the top), for the crops that are wider than the picture
const FOCUS = { "chalk.webp": 64, "compass.webp": 54, "doorbells.webp": 56, "eraser.webp": 62, "hooks.webp": 28, "hourglass.webp": 48, "ladder.webp": 46, "lens.webp": 44, "musicbox.webp": 42, "piano.webp": 38, "podium.webp": 60, "pool.webp": 46, "stones.webp": 72, "timeclock.webp": 42, "vine.webp": 32 };
/** the size a title is set at, in hundredths of the window's width: the longer it is, the smaller */
const titleSize = (length, steps, sizes) => sizes[steps.filter((n) => length > n).length];
// a short title in quotation marks is a hair too long for one line at the largest size: it stays on one, a little smaller
const zhSize = (title) => { const size = titleSize(zhWords(title), [10, 16, 22], [6, 5, 4.2, 3.6]); return size === 6 && title.startsWith("“") ? 5.5 : size; };
const titleStyle = (p) => `--en:${titleSize(p.title.length, [30, 46, 60], [6.6, 5.5, 4.6, 4])};--zh:${zhSize(Z(p.title))}`;

// a cover's 440px-wide copy, for the small plates (the contents list, the essay on the same subject)
// (declared with function: used by the figures above as well) the large copy, for 4K and high-density screens
function large(img) { return img.replace(/\.webp$/u, "-2x.webp"); }
function coverSet(up, img) { return `${up}assets/journal/${img} 900w, ${up}assets/journal/${large(img)} 1980w`; }
const thumb = (img) => img.replace(/\.webp$/u, "-440.webp");

// ---------------------------------------------------------------- contents page
// what each essay is about, for the row of subjects above the list
const SUBJECTS = [["learning", "Learning", "学习"], ["teaching", "Teaching", "教学"], ["measuring", "Measuring", "测量"], ["future", "The future", "未来"]];
const SUBJECT = {
  [TA.slug]: "learning", [AB.slug]: "teaching",
  [MS.slug]: "learning", [CL.slug]: "measuring", [DK.slug]: "future", [WL.slug]: "future", [TF.slug]: "future", [ST.slug]: "measuring",
  [slug(beyondWinning)]: "measuring", [slug(arrogance)]: "learning", [slug(learningAccess)]: "learning",
  "when-learning-starts-to-feel-like-failure": "learning", "the-classroom-does-not-need-30-robots": "teaching",
  "why-teaching-does-not-scale": "teaching", "teaching-and-supervision-are-different-jobs": "teaching",
};
// the list is laid out like a magazine's contents, in thirteen places of different sizes; a longer list
// starts again from the second. The tenth place opens on a line from its own essay.
const PLACES = 13, WIDE = new Set([1, 5, 10]);
// the newest essay begins in the list itself: its first lines, to about seventy characters
function opening(q) {
  const lines = [];
  for (const text of [...(q.intro ?? []), ...q.sections[0].paragraphs]) {
    if (/^(?:> |- )/u.test(text)) break;
    lines.push(text);
    if (lines.reduce((n, x) => n + Z(x).length, 0) >= 60) break;
  }
  return `
            <span class="jx-foot"><span class="jx-begin">${lines.map((x) => `<span class="jx-line">${bi(prose(x), prose(Z(x), true))}</span>`).join("")}<span class="text-link">${bi("Read on", "读下去")} <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span></span></span>`;
}
const placeOf = (i) => (i < PLACES ? i + 1 : ((i - PLACES) % (PLACES - 1)) + 2);
function contentsPage() {
  const entry = (q, i) => {
    const rt = readingTime(q), c = COVERS[slug(q)], place = placeOf(i), first = i === 0;
    const subject = SUBJECT[slug(q)];
    if (!subject) throw new Error(`journal: no subject for ${slug(q)}`);
    const say = place === 10 ? `\n          <span class="jx-say">${biE(q.pullQuote)}</span>` : "";
    const sizes = first ? "(max-width: 620px) 100vw, 56vw" : WIDE.has(place) ? "(max-width: 960px) 94vw, 60vw" : "(max-width: 620px) 38vw, (max-width: 960px) 45vw, 40vw";
    return `      <li class="jx-entry p${place}" data-subject="${subject}" data-slug="${slug(q)}">
        <a href="${slug(q)}/index.html">${say}
          <span class="jx-pic"><img data-cover src="../assets/journal/${c.img}" srcset="../assets/journal/${thumb(c.img)} 440w, ${coverSet("../", c.img)}" sizes="${sizes}" alt="" width="900" height="1100" style="object-position:50% ${FOCUS[c.img] ?? 50}%"${first ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}></span>
          <span class="jx-copy">
            <span class="jx-when"><time datetime="${DATE_ISO[q.publishedDate]}">${biE(q.publishedDate)}</time>${bi(`, ${rt.en} min`, `，${rt.zh} 分钟`)}</span>
            <span class="jx-title">${biE(q.title)}</span>
            <span class="jx-ex">${biE(q.excerpt)}</span>${first ? opening(q) : ""}
          </span>
        </a>
      </li>`;
  };
  const main = `<main id="main">
  <header class="wrap jx-head">
    <h1 class="essay-title">${bi(`${esc("Ideas that should become")} ${esc("testable questions.")}`, `${esc(Z("Ideas that should become"))}<wbr>${esc(Z("testable questions."))}`)}</h1>
    ${biP("p", "essay-dek", esc("The benchmark should stay evidence-first. These essays make the underlying hypotheses explicit: what teaching is, what AI might change, and what would have to be measured before stronger claims are justified."), esc(Z("The benchmark should stay evidence-first. These essays make the underlying hypotheses explicit: what teaching is, what AI might change, and what would have to be measured before stronger claims are justified.")))}
  </header>

  <section class="wrap jx-contents" aria-label="Essays" data-aria-label-en="Essays" data-aria-label-zh="札记">
    <div class="jx-subjects" role="group" aria-label="Show essays about" data-aria-label-en="Show essays about" data-aria-label-zh="按主题看" data-subjects>
      <button type="button" data-subject="" aria-pressed="true">${bi("Every essay", "全部")}<small>${BLOG_POSTS.length}</small></button>
      ${SUBJECTS.map(([k, en, zh]) => `<button type="button" data-subject="${k}" aria-pressed="false">${bi(en, zh)}<small>${BLOG_POSTS.filter((q) => SUBJECT[slug(q)] === k).length}</small></button>`).join("\n      ")}
    </div>
    <p class="visually-hidden" role="status" data-subject-said></p>
    <ol class="jx-list" data-essays>
${BLOG_POSTS.map(entry).join("\n")}
    </ol>
  </section>

  <section class="wrap jx-premise">
    <div>
      <p class="kicker">${biE("The premise")}</p>
      <h2 class="jx-h2">${biE("Questions before conclusions.")}</h2>
      ${biP("p", "jx-p", esc("The essays are a place for the ideas behind the benchmark: perspectives on teaching, AI, education, and measurement that should eventually become testable."), esc(Z("The essays are a place for the ideas behind the benchmark: perspectives on teaching, AI, education, and measurement that should eventually become testable.")))}
    </div>
    <aside class="jx-aside">
      <h2>${biE("Hypotheses are not benchmark results.")}</h2>
      ${biP("p", "", esc("These essays describe a long-run research direction. They do not establish that current AI systems have demonstrated:"), esc(Z("These essays describe a long-run research direction. They do not establish that current AI systems have demonstrated:")))}
      <ul>${["long-term learning gains", "retention or transfer", "autonomous K–12 teaching", "workforce replacement", "real classroom effectiveness"].map((x) => `<li>${biE(x)}</li>`).join("")}</ul>
      ${biP("p", "", esc("Those remain empirical questions. The benchmark keeps observable tutoring evidence separate from these broader claims."), esc(Z("Those remain empirical questions. The benchmark keeps observable tutoring evidence separate from these broader claims.")))}
    </aside>
  </section>

  <section class="wrap end end-c" aria-labelledby="essays-end">
    <h2 id="essays-end">${bi("An essay can only ask.", "文章只能提问。")}</h2>
    ${biP("p", "", "The questions we cannot answer yet are kept in the Archive. Each says what already exists, what is missing, and what would prove us wrong.", "还回答不了的问题，都收在档案馆里。每一条都写明已经有什么、还缺什么，以及什么结果会证明我们错了。")}
    <p class="cx-actions"><a class="cta cta-ink" href="../archive/questions/index.html">${bi("Read the open questions", "看看还没回答的问题")} <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a></p>
  </section>
</main>`;
  return frame({ prefix: "../", title: "Essays — Teachometry", titleZh: "札记 — Teachometry", description: "Long-form notes on AI teaching, measurement, instructional autonomy, and the future structure of education.", body: main, current: "journal", css: ["journal.css"], scripts: ["essays.js"] });
}

// ---------------------------------------------------------------- write
mkdirSync(join(PROTO, "blog"), { recursive: true });
writeFileSync(join(PROTO, "blog", "index.html"), contentsPage());
BLOG_POSTS.forEach((p, i) => {
  const dir = join(PROTO, "blog", slug(p)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), essayPage(p, i));
});
process.stdout.write(`journal: contents + ${BLOG_POSTS.length} essays\n`);
