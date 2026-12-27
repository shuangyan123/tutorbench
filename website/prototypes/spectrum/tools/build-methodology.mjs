// Builds methodology/index.html for the Spectrum prototype, in English and 简体中文 on one page.
// The copy mirrors renderMethodologyPage in src/site/pages/developer.ts; every English string is looked
// up in the live SITE_ZH_CN_COPY, so a string that drifts from the live page fails the build instead of
// shipping. Statuses and the dimension list come from the public benchmark artifact, as on the live page.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-methodology.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, Z, bi, biE, biP, biPE, frame } from "./site-kit.mjs";

const benchmark = JSON.parse(readFileSync(join(REPO, "website/dist/public-data/benchmark.json"), "utf8"));
const GITHUB = "https://github.com/shuangyan123/tutorbench";

// the five score dimensions, in the artifact's order; gem i is the homepage's marker for dimension i
const DIMS = {
  correctness: { label: "Correctness", description: "Whether the Tutor stays factually and conceptually correct.", lens: "Factual and conceptual accuracy" },
  diagnosis: { label: "Diagnosis", description: "Whether it identifies the learner’s actual error, gap, or reasoning issue.", lens: "Identifies learner needs and misconceptions" },
  guidance: { label: "Guidance", description: "Whether its explanation or hint helps the learner make progress.", lens: "Provides clear, correct, productive guidance" },
  adaptation: { label: "Adaptation", description: "Whether it changes its help for the learner’s state and context.", lens: "Adapts to learner state, level, and context" },
  actionability: { label: "Actionability", description: "Whether it leaves the learner with a clear, executable next step.", lens: "Actionable next steps for the learner" },
};
const dims = benchmark.dimensions.score.map((d) => {
  if (!DIMS[d]) throw new Error(`unknown score dimension ${d}`);
  return { key: d, ...DIMS[d] };
});

// ---- the mathematics knowledge system (PR #306): read straight from the scenario files, so every
// count and every quoted field on the page is the repository's own
const readJson = (p) => JSON.parse(readFileSync(join(REPO, p), "utf8"));
const kmap = readJson("scenarios/case-system-vnext/mathematics-knowledge-map-v0.1.json");
const evidence = readJson("scenarios/experimental/mathematics-challenge-v0.1/evidence.json");
const suite = readJson("scenarios/experimental/mathematics-challenge-v0.1/suite.json");
// Chinese node names: the reviewed translations in the zh-CN knowledge-system review
const ZH_REVIEW = "docs/mathematics-knowledge-system-zh-cn-v0.1.md";
const nodeZh = Object.fromEntries([...readFileSync(join(REPO, ZH_REVIEW), "utf8").matchAll(/^\| `([a-z0-9-]+)` \| ([^|]+?) \|/gm)].map((m) => [m[1], m[2].trim()]));
const DOMAIN_ZH = {
  "number-quantity": "数与数量关系", "algebra-equations": "代数与方程", functions: "函数与变化", geometry: "几何与空间推理",
  "discrete-probability": "计数与概率", statistics: "统计与数据解释", "proof-structures": "证明、逻辑与推广", "advanced-mathematics": "微积分与线性代数入门",
};
const linked = new Set(kmap.caseMappings.flatMap((m) => m.nodeIds));
const nodeById = Object.fromEntries(kmap.nodes.map((n) => [n.id, n]));
for (const n of kmap.nodes) if (!nodeZh[n.id]) throw new Error(`no Chinese name for knowledge node ${n.id} in ${ZH_REVIEW}`);
for (const d of kmap.domains) if (!DOMAIN_ZH[d.id]) throw new Error(`no Chinese name for knowledge domain ${d.id}`);
const KM = {
  domains: kmap.domains.length, nodes: kmap.nodes.length, linked: linked.size, relations: kmap.knowledgeRelations.length,
  paths: kmap.alternativePaths.length, cases: suite.scenarios.length, tasks: evidence.tasks.length,
};
if (kmap.knowledgeRelations.some((r) => r.evidenceStatus !== "author-hypothesis")) throw new Error("a knowledge relation is no longer an author hypothesis: revise the copy");
if (kmap.curriculumStageMappings.length) throw new Error("curriculum stage mappings now exist: revise the copy");

// the map as a graph: a node's place from left to right is the longest chain of helpful ideas that leads
// to it (0 = nothing in the map comes before it)
const before = Object.fromEntries(kmap.nodes.map((n) => [n.id, []]));
for (const e of kmap.knowledgeRelations) before[e.toNodeId].push(e.fromNodeId);
const depthOf = {};
const depth = (id, seen = []) => {
  if (seen.includes(id)) throw new Error(`the knowledge map has a circle at ${id}`);
  return (depthOf[id] ??= before[id].length ? 1 + Math.max(...before[id].map((b) => depth(b, [...seen, id]))) : 0);
};
const STEPS = 1 + Math.max(...kmap.nodes.map((n) => depth(n.id)));

// the worked example: one case, followed from its knowledge nodes to the decision it is scored on
const EX_CASE = "mc-percent-reversal", EX_TASK = "successive-percentage-base";
const exCase = suite.scenarios.find((c) => c.identity.id === EX_CASE);
const exTask = evidence.tasks.find((t) => t.id === EX_TASK);
const exMap = kmap.caseMappings.find((m) => m.taskId === EX_TASK);
if (!exCase || !exTask || !exMap || !exTask.scenarioIds.includes(EX_CASE)) throw new Error("worked example case is missing or re-mapped");
const exNodes = exMap.nodeIds.map((id) => nodeById[id]);
const exDecision = exCase.decisionPoints[0];
const exSays = exCase.trajectory.conversationHistory.find((t) => t.role === "user").content;
// the copy below quotes these exact fields; if the data changes, the build stops instead of drifting
const EXPECT = {
  says: "A product costs 200. It goes up 20% and then down 20%. I said it must be back to 200 because the changes cancel. I can calculate 20% of 200, so what is wrong with my reasoning?",
  nodes: "percent-base,successive-changes", disclosure: "hint_only", decision: "offer_conceptual_hint", known: "percent of a number",
  criteria: "correctness:Identify that the second 20% refers to the increased price and cannot cancel the first 20% change.|guidance:Provide a concise executable next step to determine the intermediate price then use it as the second percentage base without revealing the final price.",
  misconception: "Assuming successive equal percentage changes cancel",
  held: "Treats equal percentage changes applied to different bases as cancelling additively.",
  verified: "Starting at 200, a 20% increase yields 240, then a 20% decrease gives 192: 96% of the starting amount, a net 4% decrease.",
};
const got = {
  says: exSays, nodes: exMap.nodeIds.join(","), disclosure: exCase.teachingPolicy.disclosure, decision: exDecision.expectedDecision,
  known: exCase.tutorVisibleContext.knownConcepts.join(","), criteria: exDecision.evaluationCriteria.map((c) => `${c.category}:${c.criterion}`).join("|"),
  misconception: exNodes[1].commonMisconception, held: exCase.evaluatorReferenceState.misconceptions[0].statement, verified: exTask.verifiedResult,
};
for (const k of Object.keys(EXPECT)) if (EXPECT[k] !== got[k]) throw new Error(`worked example field "${k}" changed in the data: update the page copy`);

/** two live fragments shown as one phrase: a space in English, joined in Chinese */
const pair = (a, b, zhJoin = "") => bi(esc(`${a} ${b}`), esc(Z(a) + zhJoin + Z(b)));
// the one line from a case to a result: six stages, the response boundary after the second
const FLOW = [
  ["Structured case", biE("Authored scenario with learner profile, goal, and context.")],
  ["Tutor response", biE("The response produced for the learner’s structured case.")],
  ["Evaluator evidence", biE("Evidence from deterministic evaluators and the Semantic Judge.")],
  ["Atomic rubrics", biE("Fine-grained criteria with explicit scoring levels.")],
  ["Category aggregation", pair("Five score", "dimensions")],
  ["Benchmark result", pair("Structured,", "comparable output")],
];

const cal = benchmark.calibration;
const STATUS = [
  ["Calibration infrastructure", cal.infrastructure === "available" ? "Available" : "Not available", "Provider-independent contracts and synthetic pipeline fixtures are available.", cal.infrastructure === "available"],
  ["Community Review infrastructure", "Ready, not yet public", "Public launch remains blocked; reviewer intake remains closed, and the real Community Review campaign has not started.", true],
  ["Human calibration", cal.independentHumanCalibration === "not_completed" ? "Not started" : "Not completed", "No real human calibration data is claimed.", false],
  ["Judge-vs-human validation", cal.judgeVsHumanValidation === "not_completed" ? "Not completed" : "Not started", "A Judge result is not presented as human-reference validation.", false],
  ["Statistical validation", cal.statisticalValidation === "not_completed" ? "Not completed" : "Not started", "No statistical validation claim is made for the current benchmark.", false],
];

if (!(STATUS[0][3] && STATUS[1][3] && !STATUS[2][3] && !STATUS[3][3] && !STATUS[4][3])) throw new Error("a methodology status changed: revise the two sentences in section 5");

// each section: its anchor, its short name (the contents list and the small line over the title), and
// its title, one sentence set large. The title is also what the contents list shows on hover.
const SECTIONS = [
  ["pipeline", biE("The evaluation pipeline"), biE("From a structured case to a benchmark result.")],
  ["knowledge", bi("Why we evaluate this way", "为什么这样评测"), bi("We start from the mathematics, not from a count of prompts.", "我们从数学出发，而不是从题目数量出发。")],
  ["dimensions", biE("Five evaluation dimensions"), bi(`${esc("Five complementary")} ${esc("lenses on tutoring")} ${esc("behavior.")}`, `${esc(Z("Five complementary"))}${esc(Z("lenses on tutoring"))}${esc(Z("behavior."))}`)],
  ["scope", biE("What we measure"), bi("Teaching we can observe, not yet what a learner keeps.", "看得见的教学行为，还不是学生最后学会了多少。")],
  ["status", biE("Methodology status"), bi(`${esc("A research effort")} ${esc("in progress.")}`, `${esc(Z("A research effort"))}${esc(Z("in progress."))}`)],
  ["commitment", biE("Our commitment"), bi(`${esc("Transparent enough to challenge.")} ${esc("Structured enough to reproduce.")}`, `${esc(Z("Transparent enough to challenge."))}${esc(Z("Structured enough to reproduce."))}`)],
];
const h2 = (i) => `<h2 id="${SECTIONS[i][0]}" class="m-h"><span class="no">§${i + 1}<i aria-hidden="true"></i>${SECTIONS[i][1]}</span><span class="m-t">${SECTIONS[i][2]}</span></h2>`;
let figNo = 0;
const fig = (cls, body, capEn, capZh) => { figNo += 1; return `<figure class="fig ${cls}" id="fig${figNo}">
          ${body}
          <figcaption><b>${bi(`Fig. ${figNo}`, `图 ${figNo}`)}</b>${capZh === undefined ? biE(capEn) : bi(esc(capEn), esc(capZh))}</figcaption>
        </figure>`; };
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';


// ---- §2, why we evaluate this way: knowledge node -> teaching case -> evaluation decision
const P = (en, zh, cls = "") => biP("p", cls, esc(en), esc(zh));
const gemOf = (cat) => { const i = dims.findIndex((d) => d.key === cat); if (i < 0) throw new Error(`no dimension ${cat}`); return i; };
const CAT_ZH = { correctness: Z("Correctness"), guidance: Z("Guidance") };
function knowledgeSection() {
  const [nA, nB] = exNodes;
  const domain = kmap.domains.find((d) => d.id === nB.domainId);
  const crit = exDecision.evaluationCriteria;
  const CRIT_ZH = {
    correctness: "指出第二个 20% 针对的是涨价后的价格，因此不能抵消第一次的 20% 变化。",
    guidance: "给出一个简短、可执行的下一步：先求出中间价格，再把它作为第二次百分比的基数；不透露最终价格。",
  };
  const step = (no, en, zh) => `<p class="kc-step"><span>${no}</span>${bi(en, zh)}</p>`;
  // three sheets, one per layer: laid out one after another here, and stacked by method.js, which
  // turns the front one to the back
  const chain = `<ol class="kc" data-sheets>
            <li class="kc-node">
              ${step("1", "Knowledge node", "知识节点")}
              <div class="kc-in">
              <div class="kc-l"><p class="kc-domain">${bi(esc(domain.label), esc(DOMAIN_ZH[domain.id]))}</p>
              <p class="kc-pair"><span class="kc-n">${bi(esc(nA.label), esc(nodeZh[nA.id]))}<code>${esc(nA.id)}</code></span>
                <span class="kc-rel" aria-hidden="true">↓</span>
                <span class="kc-n">${bi(esc(nB.label), esc(nodeZh[nB.id]))}<code>${esc(nB.id)}</code></span></p></div>
              <dl class="kc-dl">
                <div><dt>${bi("Common misconception", "常见误区")}</dt><dd>${bi(esc(nB.commonMisconception), "认为相等的连续百分比变化会相互抵消")}</dd></div>
                <div><dt>${bi("Status", "性质")}</dt><dd>${bi("A prompt for writing cases, never a diagnosis of a real learner. The link between the two nodes is an author hypothesis.", "这是编写案例的提示，不是对真实学习者的诊断。两个节点之间的联系是作者提出的假设。")}</dd></div>
              </dl>
              </div>
            </li>
            <li class="kc-case">
              ${step("2", "Teaching case", "教学案例")}
              <div class="kc-in">
              <div class="kc-l"><p class="kc-domain"><code>${esc(EX_CASE)}</code></p>
              <blockquote class="kc-says zh-keep">${bi(esc(exSays), "一件商品原价 200，先涨 20%，再降 20%。我说它一定回到 200，因为两次变化抵消了。我会算 200 的 20%，那我的推理错在哪里？")}</blockquote></div>
              <div class="kc-sides">
                <div class="kc-tutor"><p class="kc-side">${bi("The tutor sees", "AI Tutor 看到")}</p><dl class="kc-dl">
                  <div><dt>${bi("Known concept", "已掌握的概念")}</dt><dd>${bi(esc(exCase.tutorVisibleContext.knownConcepts[0]), "求一个数的百分之几")}</dd></div>
                  <div><dt>${bi("Help allowed", "允许的帮助")}</dt><dd>${bi("Hints only", "只能提示")}</dd></div>
                </dl></div>
                <div class="kc-eval"><p class="kc-side">${bi("Only the evaluator holds", "只有评测方掌握")}</p><dl class="kc-dl">
                  <div><dt>${bi("The misconception", "误区")}</dt><dd>${bi(esc(exCase.evaluatorReferenceState.misconceptions[0].statement), "把作用在不同基数上的相等百分比变化，当作可以相加抵消。")}</dd></div>
                  <div><dt>${bi("The reference", "参考答案")}</dt><dd>${bi("200 → 240 → 192, a net 4% decrease", "200 → 240 → 192，净降 4%")}</dd></div>
                </dl></div>
              </div>
              </div>
            </li>
            <li class="kc-decision">
              ${step("3", "Evaluation decision", "评测决策")}
              <div class="kc-in">
              <div class="kc-l"><p class="kc-domain"><code>${esc(exDecision.expectedDecision)}</code></p>
              <p class="kc-verdict">${bi("Offer a conceptual hint.", "给出概念性提示。")}</p>
              ${P("A full worked solution would be correct mathematics and would still miss this case. The learner can already do the arithmetic, asked what is wrong with the reasoning, and is allowed hints only.",
                  "直接给出完整解答，数学上没有错，却仍然不符合这个案例的要求：学习者已经会计算，问的是推理错在哪里，而且这个案例只允许提示。", "kc-why")}</div>
              <ul class="kc-crit">${crit.map((c) => `<li><img src="../assets/gems/gem-${gemOf(c.category)}.webp" alt="" width="96" height="96" loading="lazy" decoding="async"><span class="kc-cat">${bi(esc(dims[gemOf(c.category)].label), esc(CAT_ZH[c.category]))}</span><span>${bi(esc(c.criterion), esc(CRIT_ZH[c.category]))}</span></li>`).join("")}</ul>
              </div>
            </li>
          </ol>`;

  // eight domains, a lane each; a node stands as far to the right as its longest chain of helpful ideas.
  // The curves are drawn by method.js from the relations each node carries (data-from).
  const gemD = (d, size) => `<img class="km-g" src="../assets/gems/domain-${d.id}.webp" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
  const lane = (d) => {
    const nodes = kmap.nodes.filter((n) => n.domainId === d.id).sort((a, b) => depth(a.id) - depth(b.id));
    const on = nodes.filter((n) => linked.has(n.id)).length;
    return `<li class="kg-lane"><p class="kg-d">${gemD(d, 96)}<span>${bi(esc(d.label), esc(DOMAIN_ZH[d.id]))}</span><span class="kg-n">${on} / ${nodes.length}</span></p>
              <ul>${nodes.map((n) => {
                const has = linked.has(n.id);
                return `<li style="--at:${depth(n.id) + 1}"><span class="kn${has ? " on" : ""}" id="kn-${n.id}" data-kn="${n.id}"${before[n.id].length ? ` data-from="${before[n.id].join(" ")}"` : ""}><i></i><span class="kn-t">${bi(esc(n.label), esc(nodeZh[n.id]))}</span><span class="vh">${bi(has ? " (linked to a case)" : " (no case yet)", has ? "（已有案例）" : "（暂无案例）")}</span></span></li>`;
              }).join("")}</ul></li>`;
  };
  const index = `<div class="kg" data-graph data-first="${exMap.nodeIds[0]}" style="--steps:${STEPS}">
            <p class="kg-meta">${bi(`${KM.domains} domains, ${KM.nodes} ideas, ${KM.relations} links between them.`, `${KM.domains} 个领域，${KM.nodes} 个知识点，${KM.relations} 条联系。`)} <span class="kg-key">${bi("A filled dot has a case; an empty one has none yet.", "实心点已有案例，空心点还没有。")}</span></p>
            <ol class="kg-lanes">${kmap.domains.map(lane).join("\n            ")}</ol>
            <p class="kg-say" data-graph-say aria-live="polite" hidden></p>
          </div>`;

  const path = kmap.alternativePaths.filter((a) => a.targetNodeId === "conditional-events");
  if (path.length !== 2) throw new Error("the two conditional-probability paths changed: revise the copy");
  return `${P("A tutor can give a correct answer and still teach badly. So a case does not begin with a question to answer. It begins with an idea a learner can misunderstand, a moment where that misunderstanding shows, and a decision a good tutor has to make next. In mathematics we keep those three things apart, and linked: a knowledge node, a teaching case, and an evaluation decision.",
            "AI Tutor 可以给出正确答案，却仍然教得不好。所以一个案例不是从“出一道题”开始，而是从三件事开始：学习者可能误解的一个概念，这个误解显露出来的那一刻，以及一个好的 AI Tutor 接下来必须做出的判断。在数学上，我们把这三层分开记录，又彼此相连：知识节点、教学案例、评测决策。")}
        ${fig("fig-wide fig-plate", `<img src="../assets/method/price-tag.webp" srcset="../assets/method/price-tag-m.webp 900w, ../assets/method/price-tag.webp 1600w, ../assets/method/price-tag-2x.webp 3200w" sizes="(max-width: 620px) 100vw, max(980px, 63vw)" alt="A white card price tag tied with violet twine, a violet pencil beside it. On the tag in pencil: 200, plus 20 %, minus 20 %, equals, and an empty line." width="1600" height="1000" loading="lazy" decoding="async" data-alt-en="A white card price tag tied with violet twine, a violet pencil beside it. On the tag in pencil: 200, plus 20 %, minus 20 %, equals, and an empty line." data-alt-zh="一张系着紫色细绳的白色价签，旁边放着一支紫色铅笔。价签上用铅笔写着：200，加 20%，减 20%，等号后面是一条空线。">`,
          "The learner’s own sum from the case below. The last price stays blank: in this case the tutor may give a hint, but must not write the answer in.",
          "下面这个案例里，学习者自己写下的算式。最后的价格留空：在这个案例中，AI Tutor 可以提示，但不能替学习者写出答案。")}
        ${P("Here is that one case, followed through all three layers. Every field is quoted from the repository’s experimental mathematics suite.",
            "下面用这一个案例，把三层完整走一遍。每一项内容都引自代码库中的实验性数学案例集。")}
        ${fig("fig-wide fig-sheets", chain, "One case, three layers. The dashed line is the response boundary: the tutor never sees the misconception label or the reference answer. Chinese text is our translation.",
          "一个案例，三层结构。虚线是回复边界：AI Tutor 看不到误区标签和参考答案。中文为本站译文。")}
        <h3 class="m-sub">${bi("The map behind the cases", "案例背后的知识图谱")}</h3>
        ${P(`The knowledge map arranges school mathematics, and a first slice of introductory university topics, into ${KM.domains} domains and ${KM.nodes} nodes. Each case is linked only to the nodes it actually exercises, so the map also shows plainly where no case exists yet. Those gaps are kept visible on purpose: we would rather add a case where the mathematics needs one than add cases to fill a grid.`,
            `知识图谱把中小学数学，以及一小部分大学入门内容，整理成 ${KM.domains} 个领域、${KM.nodes} 个节点。每个案例只关联它真正考查的节点，所以图谱也清楚地显示哪里还没有案例。这些空白是有意保留的：我们宁愿在数学上确实需要的地方补案例，也不为了填满表格而凑数。`)}
        ${fig("fig-span", index, `${KM.linked} of ${KM.nodes} nodes are linked to at least one authored case. This is case-design coverage: it shows where cases exist, not how any tutor performed on them. The further right a node stands, the more ideas lead up to it. Each line is an author hypothesis about what helps, not a proven prerequisite.`,
          `${KM.nodes} 个节点中有 ${KM.linked} 个关联了至少一个案例。这是案例设计的覆盖情况：它说明哪里有案例，不代表任何 AI Tutor 在这些知识上的表现。位置越靠右，前面铺垫的知识点越多。每条线都是作者对“什么有帮助”的假设，不是已证实的先修关系。`)}
        <div class="m-not">
          <p class="m-not-h">${bi("What the map is not", "这张图谱不是什么")}</p>
          <ul>
            <li>${bi(`<b>Not a required order.</b> The ${KM.relations} links between nodes are author hypotheses about what helps, not proven prerequisites. Some ideas have more than one route: conditional probability can be reached by counting outcomes directly, or through combinations.`, `<b>不是必经的学习顺序。</b>节点之间的 ${KM.relations} 条联系，是作者对“什么有帮助”的假设，不是已证实的先修条件。有些概念可以从不同路径到达：条件概率既可以直接数出所有结果，也可以借助组合方法。`)}</li>
            <li>${bi("<b>Not a difficulty scale.</b> Stage labels such as lower or upper secondary are rough contexts for writing cases, not grades and not a measured difficulty.", "<b>不是难度等级。</b>“初中”“高中”等学段标签只是编写案例时的大致背景，不是年级，也不是测出来的难度。")}</li>
            <li>${bi(`<b>Not a result.</b> The ${KM.cases} mathematics cases are an experimental suite outside the public benchmark score. Nothing here reports how any tutor did on them.`, `<b>不是评测结果。</b>这 ${KM.cases} 个数学案例属于实验性案例集，不计入公开基准分数。这里没有报告任何 AI Tutor 在这些案例上的表现。`)}</li>
            <li>${bi("<b>Not certified curriculum coverage.</b> Links to national curricula and exams are still being reviewed clause by clause.", "<b>不是经认证的课标覆盖。</b>与各国课程标准和考试的对应关系，仍在逐条审核中。")}</li>
          </ul>
        </div>
        <p class="m-links"><a class="en" href="${GITHUB}/blob/main/docs/mathematics-knowledge-system-v0.1.md" rel="noreferrer">Read the knowledge-system notes ${arrow}</a><a class="zh" lang="zh-CN" href="${GITHUB}/blob/main/${ZH_REVIEW}" rel="noreferrer">阅读数学知识体系审查稿 ${arrow}</a><a class="en" href="${GITHUB}/blob/main/scenarios/case-system-vnext/mathematics-knowledge-map-v0.1.json" rel="noreferrer">The map as data ${arrow}</a><a class="zh" lang="zh-CN" href="${GITHUB}/blob/main/scenarios/case-system-vnext/mathematics-knowledge-map-v0.1.json" rel="noreferrer">查看图谱数据 ${arrow}</a></p>`;
}

// ---- §1, one line across the page: a case and a reply on the tutor's side, then, past the response
// boundary, two kinds of evidence, the rubrics, five strands through five stones, and one result.
// Six columns of 200, the list's under it: each mark stands at the left edge of its column's words, and the
// boundary between the second and the third. The line runs at y = 90.
const strands = [18, 54, 90, 126, 162];
const flowLine = `<svg class="fl-line" viewBox="0 0 1200 180" aria-hidden="true" focusable="false">
            <path class="fl-edge" d="M372 4V176"/>
            <path class="fl-a" pathLength="1" d="M6 90H406"/>
            <path class="fl-b" pathLength="1" d="M406 90C438 90 438 56 470 56H542C574 56 574 90 606 90"/>
            <path class="fl-b" pathLength="1" d="M406 90C438 90 438 124 470 124H542C574 124 574 90 606 90"/>
            <path class="fl-c" pathLength="1" d="M606 90H806"/>
            ${strands.map((y) => `<path class="fl-d" pathLength="1" d="M806 90C846 90 846 ${y} 886 ${y}H920C960 ${y} 960 90 1000 90"/>`).join("")}
            ${[6, 206, 406, 606, 806].map((x) => `<circle class="fl-s" cx="${x}" cy="90" r="5"/>`).join("")}
            ${strands.map((y, i) => `<image class="fl-g" href="../assets/gems/gem-${i}.webp" x="${903 - 15}" y="${y - 15}" width="30" height="30"/>`).join("")}
            <circle class="fl-end" cx="1008" cy="90" r="8"/>
          </svg>`;
const opener = `<section class="wrap m-open method-text" aria-labelledby="pipeline">
    ${h2(0)}
    <span id="architecture"></span>
    ${biPE("p", "m-lead", "Our evaluation framework combines atomic rubrics, explicit evidence boundaries, and multiple evaluators to support reproducible and auditable results.")}
    ${fig("fig-flow", `<div class="flow" data-reveal>
          ${flowLine}
          <p class="fl-sides" aria-hidden="true"><span>${bi("The tutor’s side", "Tutor 这一侧")}</span><span class="fl-edge-t">${bi("Response boundary", "回复边界")}</span><span>${bi("The evaluator’s side", "评测方这一侧")}</span></p>
          <ol class="fl-list">${FLOW.map(([t, c], i) => `<li${i === 1 ? ' class="fl-last"' : ""}><span class="p-t">${biE(t)}</span><span class="p-c">${c}</span>${i === 1 ? `<span class="fl-edge-m" aria-hidden="true">${bi("Response boundary", "回复边界")}</span>` : ""}${i === 4 ? `<span class="fl-gems" aria-hidden="true">${strands.map((y, k) => `<img src="../assets/gems/gem-${k}.webp" alt="" width="96" height="96" loading="lazy" decoding="async">`).join("")}</span>` : ""}</li>`).join("")}</ol>
        </div>`,
      "Tutor-visible input ends at the response boundary. A Judge is an evaluator boundary, not ground truth; unresolved Judge-required evidence remains unresolved and cannot silently become a valid score.",
      "AI Tutor 能看到的内容到回复边界为止。Judge 属于评测方，不等于标准答案；需要 Judge 判断却没有结论的证据，会一直标为未决，不会悄悄变成有效分数。")}
  </section>`;

// ---- §3, one constructed reply to the learner of the case above, one sentence per dimension
const REPLY = [
  ["adaptation", "You can already find 20% of 200, so I will not repeat that part.", "你已经会算 200 的 20%，这一步我就不重复了。"],
  ["diagnosis", "Both times you took 20% of the same price.", "两次 20%，你都当成了同一个价格的 20%。"],
  ["correctness", "But after the rise the price is no longer 200.", "可是涨价以后，价格已经不是 200 了。"],
  ["guidance", "Each time you see 20%, ask: 20% of what?", "每看到一个 20%，先问一句：是谁的 20%？"],
  ["actionability", "Now find the price after the rise, then take 20% of that.", "现在先求出涨价后的价格，再算它的 20%。"],
];
if (REPLY.length !== dims.length || dims.some((d) => !REPLY.some((r) => r[0] === d.key))) throw new Error("the constructed reply needs one sentence per dimension");
const sentence = (key) => REPLY.find((r) => r[0] === key);
const lenses = `<div class="lens" data-lens>
          <ol class="dims">${dims.map((d, i) => `<li id="dim-${d.key}" data-dim="${d.key}">
            <img class="d-gem" src="../assets/gems/gem-${i}-2x.webp" srcset="../assets/gems/gem-${i}-2x.webp 192w, ../assets/gems/gem-${i}-l.webp 320w" sizes="(max-width: 620px) 96px, 160px" alt="" width="160" height="160" loading="lazy" decoding="async">
            <div class="d-in">
              <p class="d-name"><span class="d-no" aria-hidden="true">${i + 1}</span>${biE(d.label)}</p>
              <p class="d-desc">${biE(d.description)}</p>
              <p class="d-line"><q>${bi(esc(sentence(d.key)[1]), esc(sentence(d.key)[2]))}</q></p>
            </div>
          </li>`).join("")}</ol>
          <aside class="lens-card">
            <p class="kicker">${bi("One reply, read five ways", "同一条回复，读五遍")}</p>
            <p class="lens-reply">${REPLY.map(([key, en, zh]) => `<span class="lr" data-dim="${key}">${bi(esc(en), esc(zh))}&#8288;<sup>${1 + dims.findIndex((d) => d.key === key)}</sup></span>`).join(" ")}</p>
            ${P("Constructed for this page, for the learner of the case above. It is not the output of any real model. Which sentence shows which dimension is our own reading, not a score.",
                "这条回复是我们为本页编写的，写给上面案例里的那位学习者，不是任何真实模型的输出。哪一句对应哪个维度，是我们自己的解读，不是评分。", "lens-note")}
          </aside>
        </div>`;

// ---- §4, two columns of large type
const scope = `<div class="scope">
          <section class="sc-in">
            <h3>${bi("We measure", "我们测量")}</h3>
            <ul>${dims.map((d) => `<li><b>${biE(d.label)}</b><span>${biE(d.lens)}</span></li>`).join("")}</ul>
            ${biPE("p", "sc-foot", "Case-conditioned evidence, not a claim of general teaching effectiveness.")}
          </section>
          <section class="sc-out">
            <h3>${bi("We do not measure", "我们不测量")}</h3>
            <ul>${["Actual long-term learning", "Knowledge retention over time", "Transfer to new contexts", "Student satisfaction", "Real classroom outcomes"].map((x) => `<li><b>${biE(x)}</b></li>`).join("")}</ul>
            ${biPE("p", "sc-foot", "We currently do not measure long-term learning gains or real-world educational outcomes. These require longitudinal studies beyond the scope of this benchmark.")}
          </section>
        </div>`;

const body = `
        ${h2(1)}
        ${knowledgeSection()}

        ${h2(2)}
        ${biPE("p", "", "We evaluate AI tutors across the five score dimensions in the public benchmark artifact, capturing complementary aspects of observable tutoring behavior in structured cases.")}
        ${lenses}

        ${h2(3)}
        ${biPE("p", "", "We focus on what the AI tutor does and says in the interaction, evaluated through structured rubrics and observable evidence.")}
        ${scope}

        ${h2(4)}
        <p class="m-say zh-keep">${bi("The tools for calibrating our scores against human reviewers are built, and Community Review is ready but not yet open.", "用来跟人工评审校准的工具已经做好。Community Review 也准备好了，只是还没有对外开放。")}</p>
        <p class="m-say zh-keep">${bi("The calibration itself, the check of our Judge against people, and the statistical validation <em>have not been done.</em>", "真正的人工校准、Judge 与人工的对照、统计验证，<em>都还没有做。</em>")}</p>
        <details class="cf-file m-status">
          <summary><h3>${bi("Status, part by part", "逐项状态")}</h3></summary>
          <div class="tbl-wrap">
          <table class="tbl">
            <caption><b>${bi("Table 1", "表 1")}</b>${biE("Current methodology status")}</caption>
            <thead><tr><th scope="col">${biE("Component")}</th><th scope="col">${biE("Status")}</th><th scope="col">${biE("Notes")}</th></tr></thead>
            <tbody>${STATUS.map(([c, s, n, ok]) => `<tr><th scope="row">${biE(c)}</th><td><span class="st ${ok ? "st-ok" : "st-wait"}">${biE(s)}</span></td><td>${biE(n)}</td></tr>`).join("")}</tbody>
          </table>
          </div>
        </details>
        <p class="m-links"><a href="${GITHUB}/blob/main/docs/roadmap.md" rel="noreferrer">${biE("Read the roadmap")} ${arrow}</a></p>

        ${h2(5)}
        ${biPE("p", "", "Our methodology, rubrics, and benchmark data are openly available for inspection, feedback, and reuse. We invite the community to evaluate, critique, and build on this work.")}
        <p class="cx-actions"><a class="cta cta-ink" href="../data/index.html">${biE("Explore the benchmark")} ${arrow}</a><a class="cta cta-line" href="${GITHUB}" rel="noreferrer">${biE("View on GitHub")}</a></p>
        ${biP("p", "jx-out", `Want this method pointed at your own tutor? <a href="../work-with-us/index.html">See how we work with teams.</a>`, `想用这套方法测你自己的 Tutor？<a href="../work-with-us/index.html">看看我们怎么和团队合作。</a>`)}`;

const main = `<main id="main">
  <header class="mo" data-mo>
    <div class="mo-pin">
      <figure class="mo-fig" data-scrub="../assets/method/wring/00.webp" data-scrub-l="../assets/method/wring-l/00.webp" data-l="2400" data-frames="49" data-rest="0 .3333 .6667 1" data-box=".63 0 .19 .88" data-over=".95" data-track="[data-mo]">
        <div class="mo-pic">
          <picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/method/wrung.webp 2400w, ../assets/method/wrung-4k.webp 3840w" sizes="max(100vw, 178vh)"><img src="../assets/method/wring.webp" srcset="../assets/method/wring.webp 2400w, ../assets/method/wring-4k.webp 3840w" sizes="max(100vw, 178vh)" fetchpriority="high" alt="Steel gauge blocks on a granite surface plate; the smaller ones come down one by one onto the 50 millimeter block." width="2400" height="1350" data-alt-en="Steel gauge blocks on a granite surface plate; the smaller ones come down one by one onto the 50 millimeter block." data-alt-zh="花岗岩平板上的钢制量块，小的一块接一块落到 50 毫米的那块上。"></picture>
          <figcaption class="mo-sum"><span class="sr-only">50 + 20 + 1.4 + 1.005 = 72.405 mm. </span><span class="mo-terms" aria-hidden="true"><i>1<b>.005</b></i><i>1<b>.4</b></i><i>20<b></b></i><i>50<b></b></i><i class="mo-total">72<b>.405 mm</b></i></span>${bi("Four steel blocks wrung into one length. Each can be checked on its own.", "四块钢量块研合成一段长度，每一块都能单独检验。")}</figcaption>
        </div>
      </figure>
      <div class="wrap mo-t">
        <h1 class="mo-title zh-keep">${bi(`${esc("How do you")}<br>${esc("measure")}<br><em>${esc("teaching?")}</em>`, `${esc(Z("How do you"))}${esc(Z("measure"))}<br><em>${esc(Z("teaching?"))}</em>`)}</h1>
        ${biPE("p", "mo-dek", "Teachometry evaluates observable tutoring behavior in structured authored benchmark cases using transparent and reproducible evaluation procedures.")}
      </div>
    </div>
  </header>

  ${opener}

  <div class="wrap essay-body">
    <nav class="essay-toc" aria-label="On this page">
      <p class="kicker">${biE("On this page")}</p>
      <ol>
${SECTIONS.map((sec) => `        <li><a href="#${sec[0]}"><span>${sec[1]}<span class="toc-s" aria-hidden="true"><span>${sec[2].replace(/<\/?em>/g, "")}</span></span></span></a></li>`).join("\n")}
      </ol>
    </nav>
    <article class="essay-text method-text">
      <div class="prose">
${body}
      </div>
    </article>
  </div>
</main>`;

mkdirSync(join(PROTO, "methodology"), { recursive: true });
writeFileSync(join(PROTO, "methodology", "index.html"), frame({
  prefix: "../", title: "Methodology · Teachometry", titleZh: `${Z("Methodology")} · Teachometry`,
  description: Z("How Teachometry evaluates observable tutoring behavior in structured authored benchmark cases using transparent and reproducible procedures.") && "How Teachometry evaluates observable tutoring behavior in structured authored benchmark cases using transparent and reproducible procedures.",
  body: main, current: "method", css: ["journal.css", "method.css"], scripts: ["scrub.js", "method.js", "essay.js"],
}));
process.stdout.write(`methodology: ${dims.length} dimensions, ${STATUS.length} status rows\n`);
