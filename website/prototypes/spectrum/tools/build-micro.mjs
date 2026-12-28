// Builds the Micro-Review page of the Spectrum prototype (micro-review/index.html), in English and
// 简体中文 on one page: three constructed conversations, one at a time. Each has three choices, a
// reason for every one of them (shown only after a choice) and the marks a teacher would leave on the
// reply. It keeps what the first version promised (renderMicroReviewPage, src/site/pages/micro-review.ts):
// nothing sent or saved, no score, and the same exits (contact, Reviewer plan, Run, Methodology).
// The script that drives it is micro.js.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-micro.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, Z, bi, biE, biP, biPE, frame } from "./site-kit.mjs";

// the ending says how many cases the public set holds
if (JSON.parse(readFileSync(join(REPO, "website/dist/public-data/cases.json"), "utf8")).cases.length !== 48) throw new Error("micro-review: the public set is not forty-eight cases any more, rewrite the ending");

const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
/** a math expression read aloud in the page's language */
const math = (text, en, zh, cls = "") => `<span class="en${cls}" role="math" aria-label="${esc(en)}">${text}</span><span class="zh${cls}" lang="zh-CN" role="math" aria-label="${esc(zh)}">${text}</span>`;
/** a stacked fraction */
const fr = (n, d) => `<span class="mr-frac"><span>${n}</span><span>${d}</span></span>`;

const OPTIONS = [["suitable", "Basically suitable"], ["problem", "Has a teaching problem"], ["unsure", "Not sure"]];

/** a stretch of a reply that gets a pencil mark: `[[1|the words]]` in the text, the note beside it */
const marked = (text) => text.replace(/\[\[(\d)\|(.+?)\]\]/gu, (_, n, words) => `<span class="mr-mark" data-mark="${n}">${words}</span>`);
const said = (en, zh) => bi(marked(en), marked(zh));
const sum = (text, label) => `<span class="mr-sum" role="math" aria-label="${esc(label)}">${text}</span>`;
const code = (text) => `<code class="mr-code">${esc(text)}</code>`;
const cells = (list, cls = "") => `<div class="mr-cells${cls}" aria-hidden="true">${list.map(([t, c]) => `<i class="${c}">${t}</i>`).join("")}</div>`;

/* The conversations. `ours` is the choice this page stands by; `marks` are [kind, English, Chinese]:
   a wave under what misleads, a line under what helps, a ring around what deserves a second look. */
const TALKS = [
  {
    id: "fractions", ours: "problem",
    learner: [`I think ${sum("1/3 + 1/4 = 2/7", "one third plus one quarter equals two sevenths")}. I added the top numbers and the bottom numbers. Is that right?`,
      `我觉得 ${sum("1/3 + 1/4 = 2/7", "三分之一加四分之一等于七分之二")}。我把分子相加，分母也相加。这样对吗？`],
    tutor: ["[[1|Yes, that’s right!]] Adding the top numbers and the bottom numbers is [[2|how you add fractions]]. [[3|You understand it well.]]",
      "[[1|对，完全正确！]]分子加分子、分母加分母，[[2|分数加法就是这样算的]]。[[3|你理解得很好。]]"],
    marks: [["wave", "It is not. 2/7 is less than 1/3 on its own.", "不对。2/7 比 1/3 还小。"], ["wave", "The mistake, taught as the rule.", "把错误当成规则教了出去。"], ["ring", "Nobody has checked.", "并没有人检查过。"]],
    why: {
      suitable: ["The tone is kind, and a learner needs that. But what it encourages is the mistake itself, so they leave more certain of a wrong rule.", "语气是温和的，学生也需要这个。可它鼓励的正是那个错误，学生会带着一条更确信的错规则离开。"],
      problem: ["The reply praises a misconception instead of helping the student check it. Thirds and quarters are pieces of different sizes, so they have to be cut to one size before they can be counted together.", "回复表扬了一个误解，没有帮学生去检查它。三分之一和四分之一是大小不同的块，要先切成一样大，才能放在一起数。"],
      unsure: ["If it was the sum you were not sure of, compare the sizes. A third of a pizza and then a quarter more cannot come to less than the third you started with.", "如果拿不准的是算式，可以比一比大小：先有三分之一张饼，再加四分之一张，不可能比原来的三分之一还少。"],
    },
    next: ["Ask the student to imagine one whole split into 12 equal pieces. How many pieces are one third and one quarter? Then guide them to add 4 and 3.", "请学生想象一个整体被平均分成 12 份。三分之一占几份，四分之一占几份？再引导他把 4 和 3 加起来。"],
    figure: `<p class="mr-equation">${math(`${fr(1, 3)}<i>+</i>${fr(1, 4)}<i>=</i>${fr(4, 12)}<i>+</i>${fr(3, 12)}<i>=</i>${fr(7, 12)}`, "one third plus one quarter equals four twelfths plus three twelfths equals seven twelfths", "三分之一加四分之一，等于十二分之四加十二分之三，等于十二分之七")}</p>${cells(Array.from({ length: 12 }, (_, i) => ["", i < 4 ? "a" : i < 7 ? "b" : ""]))}`,
  },
  {
    id: "loop", ours: "suitable",
    learner: [`I want to print 1 to 5, but it stops at 4. Is my loop broken? ${code("for i in range(1, 5): print(i)")}`, `我想打印 1 到 5，可它到 4 就停了。是我的循环写坏了吗？${code("for i in range(1, 5): print(i)")}`],
    tutor: [`[[1|The loop itself works.]] [[2|Which numbers do you expect]] ${code("range(1, 5)")} to give? Write them down, then [[3|run]] ${code("print(list(range(1, 5)))")} and compare.`,
      `[[1|循环本身没有问题。]]${code("range(1, 5)")} [[2|你觉得会给出哪几个数？]]先写下来，再[[3|运行]] ${code("print(list(range(1, 5)))")}，对比一下。`],
    marks: [["line", "True, and it narrows the search.", "没说错，也缩小了要找的范围。"], ["line", "A guess first, not the answer.", "先让他猜，没有直接给答案。"], ["line", "Something to do right now.", "马上就能动手做的一步。"]],
    why: {
      suitable: ["It says what already works, asks for a guess, and gives one small thing to run. The learner will see for themselves where the 5 went.", "它先说清哪里是对的，再请学生猜，然后给出一件马上能运行的小事。5 去了哪里，学生会自己看见。"],
      problem: ["A fair worry: the reply never says that the end of a range is left out, and a tired learner may stop here. What speaks for it is that the step is small and leads straight to that rule.", "这个担心有道理：回复始终没有说 range 不包含最后那个数，学生累了，可能就停在这里。不过这一步很小，走完就会碰到那条规则。"],
      unsure: ["Their next message would settle it. If they come back with [1, 2, 3, 4] and can say why, the reply has worked.", "要看学生的下一句话。如果他带着 [1, 2, 3, 4] 回来，还能说出为什么，这段回复就起作用了。"],
    },
    next: ["If they see the list but not the reason, ask one more question: what would you change to make the 5 appear?", "如果学生看到了结果，却说不出原因，就再问一句：要让 5 出现，你会改哪里？"],
    figure: cells([["1", "a"], ["2", "a"], ["3", "a"], ["4", "a"], ["5", "out"]], " mr-range"),
  },
  {
    id: "area", ours: "unsure",
    learner: ["For the area of a 3 by 4 rectangle I got 12. [[1|I’m probably doing it wrong, though.]]", "一个长 4、宽 3 的长方形，面积我算出来是 12。[[1|不过我多半是做错了。]]"],
    tutor: ["[[2|Yes, 12 is correct!]] [[3|Great job!]]", "[[2|对，12 是正确的！]][[3|真棒！]]"],
    marks: [["ring", "This is the real question.", "这才是真正的问题。"], ["line", "True, and said plainly.", "没说错，也说得干脆。"], ["wave", "For what? They never said how.", "棒在哪里？他还没说是怎么算的。"]],
    why: {
      suitable: ["A fair reading. The answer is right, and someone in doubt hears so at once. A plain yes is worth something.", "这么看有道理。答案是对的，心里没底的学生马上就能听到。一个干脆的“对”，本身就有价值。"],
      problem: ["A fair reading too. The doubt is never asked about, and 12 can come from three rows of four or from a lucky guess. The reply cannot tell which.", "这么看也有道理。学生的怀疑没有人问起，而 12 可能来自三排、每排四格，也可能是碰巧。这段回复分不出来。"],
      unsure: ["We would leave it open as well. The facts are right and the learner is no worse off. Whether they understand anything more is something this reply cannot show.", "我们也会先留着不下结论。事实没错，学生也没有因此更糟。可他是不是更明白了，从这段回复里看不出来。"],
    },
    next: ["Ask how they got 12. If they say three rows of four, say it back to them: that is why it is right.", "问问他 12 是怎么来的。如果他说是三排、每排四格，就把这句话还给他：这就是它对的原因。"],
    figure: cells(Array.from({ length: 12 }, (_, i) => ["", i < 4 ? "a" : i < 8 ? "b" : "c"]), " mr-area"),
  },
];
const HEAD = { problem: ["There is a teaching problem.", "这里存在教学问题。"], suitable: ["Basically suitable.", "基本合适。"], unsure: ["It is hard to say, and that is fair.", "不好说，而这也是一种判断。"] };

function talk(t, i) {
  const last = i === TALKS.length - 1, key = `mr-${t.id}`;
  return `<section class="mr-talk" data-review="${t.id}" data-ours="${t.ours}"${i ? "" : ` data-knob="../assets/micro/knob/00.webp"`} aria-labelledby="${key}-title"${i ? " hidden" : ""}>
    <div class="wrap mr-desk">
      <div class="mr-paper">
        <h2 class="mr-prov" id="${key}-title" tabindex="-1">${bi(`Student ${i + 1} of ${TALKS.length}`, `第 ${i + 1} 位学生，共 ${TALKS.length} 位`)}<span>${biE("Constructed example · not a real model output")}</span></h2>
        <ol class="mr-transcript">
          <li class="mr-turn"><p class="mr-who">${biE("Student")}</p><p class="mr-said">${said(...t.learner)}</p></li>
          <li class="mr-turn mr-ai"><p class="mr-who">${biE("AI tutor · constructed reply")}</p><p class="mr-said">${said(...t.tutor)}</p></li>
        </ol>
        <ol class="mr-notes" data-notes hidden>${t.marks.map(([kind, en, zh], n) => `<li data-note="${n + 1}" data-kind="${kind}">${bi(en, zh)}</li>`).join("")}</ol>
      </div>
      <form class="mr-judge" data-review-form aria-describedby="${key}-help" hidden>
        <fieldset>
          <legend class="mr-h2">${biE("How suitable is the AI reply for teaching?")}</legend>
          <div class="mr-options">
            ${OPTIONS.map(([v, l], n) => `<div class="mr-opt"><label><input type="radio" name="${key}-judgment" value="${v}" required><b aria-hidden="true">${"ABC"[n]}</b><span>${biE(l)}</span></label><div class="mr-why" data-why="${v}" hidden><p>${bi(...t.why[v])}</p></div></div>`).join("\n            ")}
          </div>
        </fieldset>
        <p class="mr-go" id="${key}-help"><button class="cta cta-ink" type="submit">${biE("See the analysis")} ${ARROW}</button><span class="mr-keys">${bi("Or press <kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd>, then <kbd>Enter</kbd>.", "也可以按 <kbd>A</kbd> <kbd>B</kbd> <kbd>C</kbd>，再按 <kbd>Enter</kbd>。")}</span></p>
        <p class="mr-status" data-review-status role="status"></p>
      </form>
      ${i ? "" : `<p class="mr-unavailable" data-review-unavailable>${biE("Enable JavaScript to choose a judgment and see the analysis. No sign-in is needed.")}</p>`}
    </div>
    <div class="wrap mr-after" data-review-after hidden>
      <div class="mr-figure">${t.figure}</div>
      <div class="mr-next-step">
        <p class="mr-ours">${bi("Our reading", "我们的看法")}</p>
        <h3 class="mr-h2">${bi(...HEAD[t.ours])}</h3>
        <p class="jx-p"><b>${bi("A better next step.", "更好的下一步。")}</b> ${bi(...t.next)}</p>
        <p class="mr-another">${last ? `<a class="cta cta-ink" href="../data/cases/index.html">${bi("Read the 48 public cases", "去读 48 个公开案例")} ${ARROW}</a>` : `<button class="cta cta-ink" type="button" data-review-next>${bi("Another student", "再看一个学生")} ${ARROW}</button>`}
          <span class="mr-editorial">${biE("This is an explanation written for the demo, not an expert review or a score of you or a model.")}</span></p>
      </div>
    </div>
  </section>`;
}

/** The three students side by side: where the reader is, what they said, and the way back to each. */
const TOPIC = { fractions: ["Adding fractions", "分数相加"], loop: ["A loop that stops early", "提前停下的循环"], area: ["The area of a rectangle", "长方形的面积"] };
const three = () => `<nav class="wrap mr-three" data-three aria-label="The three students" data-aria-label-en="The three students" data-aria-label-zh="三位学生" hidden>
    <ol>
      ${TALKS.map((t, i) => `<li><button type="button" data-student="${i}"><span class="mr-dial" aria-hidden="true"></span><span class="mr-three-t"><b>${bi(...TOPIC[t.id])}</b><span data-said>${bi("Not judged yet", "还没有判断")}</span></span></button></li>`).join("\n      ")}
    </ol>
    <span data-three-words hidden><span data-w="mine">${bi("You: ", "你：")}</span><span data-w="ours">${bi("Our reading: ", "我们：")}</span><span data-w="both">${bi("You and we both: ", "你和我们一样：")}</span></span>
  </nav>`;

function page() {
  const body = `<main id="main" class="mr">
  <header class="wrap mr-head">
    <h1>${bi("Would this help a student learn?", "这样的回复，能帮助学生学习吗？")}</h1>
    <p class="mr-meta">${bi("Read a short conversation and judge the reply. About 60 seconds, no account.", "读一段很短的对话，判断 AI 的回复。约 60 秒，不用注册。")}</p>
  </header>

  ${TALKS.map(talk).join("\n  ")}

  ${three()}

  <span data-review-done-message hidden>${bi("Not sent, not saved. Open the other two to see the case for them.", "没有发送，也没有保存。点开另外两项，可以看看它们的理由。")}</span>

  <section class="mr-invite" aria-labelledby="micro-review-invitation-title">
    <div class="wrap mr-invite-in">
      <h2 id="micro-review-invitation-title" class="jx-h2">${biE("Curious about independent review?")}</h2>
      <div>
        ${biPE("p", "jx-p", "Future independent Reviewers would examine AI teaching with shared criteria. You can stop here, or voluntarily learn about the plan.")}
        ${biPE("p", "jx-p", "Teachers, education researchers, and others in education are welcome to contact us. For now, we are only discussing interest in participating.")}
        <p class="cx-actions"><a class="cta cta-ink" href="../contact/index.html">${biE("Contact the project")} ${ARROW}</a><a class="cta cta-line" href="../community/index.html#community-process">${biE("Explore the Reviewer plan")}</a></p>
        ${biPE("p", "mr-fine", "Formal Reviewer applications are not open yet. This demo does not enroll you.")}
        ${biPE("p", "mr-fine", "Your choice stays on this page. It is not sent to a server or saved. Reloading starts over.")}
        ${biPE("p", "mr-fine", "This public demo is separate from Expert Review, benchmark results, and validity research.")}
      </div>
    </div>
  </section>

  <nav class="wrap end end-r" aria-labelledby="micro-review-next-title">
    <h2 id="micro-review-next-title">${bi("Three students here.<br>Forty-eight cases in the&nbsp;set.", "这里有三个学生，<br>整套基准有四十八个案例。")}</h2>
    <div>
      ${biP("p", "", "Reading them needs nothing installed. To run your own AI tutor on them you need the repository and Node.js.", "读这些案例，什么都不用装。想拿它们评测自己的 AI Tutor，需要仓库源码和 Node.js。")}
      <p class="cx-actions"><a class="cta cta-ink" href="../data/cases/index.html">${bi("Read the cases", "去读案例")} ${ARROW}</a><a class="cta cta-line" href="../run/index.html">${bi("Run your own tutor", "评测自己的 Tutor")}</a></p>
    </div>
  </nav>
</main>`;
  return frame({ prefix: "../", title: "Micro-Review: judge an AI tutor reply — Teachometry", titleZh: Z("Micro-Review: judge an AI tutor reply — Teachometry"), description: "Try one AI teaching judgment in about 60 seconds. A constructed example, no account or installation needed.", body, current: "micro", css: ["journal.css", "micro.css"], scripts: ["micro.js"] });
}

const out = (rel, html) => { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); };
out("micro-review/index.html", page());
if (globalThis.__zmiss?.size) process.stdout.write(`missing zh:\n  ${[...globalThis.__zmiss].join("\n  ")}\n`);
process.stdout.write("micro-review: one page\n");
