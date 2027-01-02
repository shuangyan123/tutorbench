// Builds the Run and Docs pages of the Spectrum prototype (run/index.html, docs/index.html), in English
// and 简体中文 on one page. The copy mirrors renderRunPage and renderDocsPage in src/site/pages/developer.ts:
// every English string is looked up in the live SITE_ZH_CN_COPY, so a string that drifts from the live
// page fails the build. The dataset label, case
// count and the four case IDs come from the public artifacts, as on the live pages.
// The tabs, copy buttons, search and filters are driven by run.js, a port of the live site.js handlers.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-run.mjs
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { execFile, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import process from "node:process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROTO, REPO, esc, Z, Zor, bi, biE, biP, biPE, frame, fromRepo } from "./site-kit.mjs";

const { DOC_COUNT_TEMPLATES, formatCurrentDataset, formatCanonicalCases } = await fromRepo("dist/src/site/public-localization-formatters.js");
const { publicEvidenceCopy } = await fromRepo("dist/src/site/public-localization.js");
const benchmark = JSON.parse(readFileSync(join(REPO, "website/dist/public-data/benchmark.json"), "utf8"));
const cases = JSON.parse(readFileSync(join(REPO, "website/dist/public-data/cases.json"), "utf8"));
const GITHUB = "https://github.com/shuangyan123/tutorbench";
const repo = (path) => `${GITHUB}/blob/main/${path}`;
const DATASET = `${benchmark.dataset.id}@${benchmark.dataset.version}`;
const ALL_CASES = cases.cases;
/** the rack on the cover: one tube for each situation, with its English and its Chinese case; the coloured ones are the four the Quickstart runs */
const RACK = ALL_CASES.filter((c) => (c.locale ?? "en") !== "zh-CN").map((en) => ({ en, zh: ALL_CASES.find((c) => (c.locale ?? "en") === "zh-CN" && c.crossLocaleGroupId === en.crossLocaleGroupId) }));
/** where each tube stands in the picture, in percent of it: left, top, width, height (render/tubes.py BOXES=…) */
const TUBES = JSON.parse(readFileSync(join(PROTO, "tools/run-tubes.json"), "utf8"));
if (TUBES.length !== RACK.length || RACK.some((r) => !r.zh)) throw new Error(`run: the rack in the picture holds ${TUBES.length} tubes and the public set has ${RACK.length} situations: render it again`);
const caseHref = (id) => `../data/cases/${encodeURIComponent(id)}/index.html`;

const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
const OUT_ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>`;
const CROSS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`;
const SEARCH = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4L14 14"/></svg>`;
/** a pair of strings for one attribute, swapped by run.js when the language changes */
const attr2 = (name, en, zh = Z(en)) => `${name}="${esc(en)}" data-${name}-en="${esc(en)}" data-${name}-zh="${esc(zh)}"`;

/* ------------------------------------------------------------------ Run */

const COVER = {
  file: "rack",
  alt: ["A long aluminium rack stands in low sunlight and holds twenty-four glass test tubes, one for each situation in the public set. Each has a paper label with its number and its subject. The water in four of them is blue. Their shadows fall toward the camera in long bars.",
    "一排长长的铝制试管架立在低斜的阳光里，架上二十四支玻璃试管，公开案例里的每个情境一支。每支都贴着纸标签，写着编号和内容，其中四支里的水是蓝色的。影子一条条朝镜头落下来。"],
};

// each way to run is a sheet of steps: what the step does, then what to type (copied one step at a time).
// Every command starts the built file with node, on one line: `tutorbench` is not on the path in a clone, npm
// passes a second "--" on in some shells and drops the first in others, and a "\\" at a line's end is only a
// line break in some of them.
const PANELS = [
  {
    id: "quickstart", label: "Quickstart",
    title: ["Start here", "从这里开始"],
    summary: ["Four fixed cases, checked by rules. It runs on your own machine and needs Node 24. Once it is installed it calls no model and no network.", "四个固定案例，用规则检查。在你自己的电脑上运行，需要 Node 24。装好之后不调用模型，也不联网。"],
    steps: [
      ["Clone the repository", "克隆仓库", [`git clone ${GITHUB}.git`, "cd tutorbench"]],
      ["Install dependencies", "安装依赖", ["npm ci"]],
      ["Run the Quickstart, no API key", "运行 Quickstart，不需要 API 密钥", ["npm run quickstart"]],
    ],
    facts: [],
    note: ["It is a demonstration: no overall score, and nothing here counts toward the benchmark.", "这是一次演示：没有总分，结果也不计入基准。"],
  },
  {
    id: "health", label: "Tutor Health",
    title: ["Check your own Tutor", "检查你自己的 Tutor"],
    summary: ["Sends your Tutor thirteen scenarios over HTTP. The report says first what went wrong, then how much was covered.", "通过 HTTP 把十三个情境发给你的 Tutor。报告先说哪里出了问题，再说覆盖了多少。"],
    steps: [["Point it at your Tutor’s address", "填上你的 Tutor 的地址", ["node dist/src/cli/tutorbench.js health --http https://partner.example.com/respond --suite productive-struggle-intervention-v0.1 --tutor-provider partner --tutor-model production --prompt-version v17 --output artifacts/partner-pilot"]]],
    facts: ["Writes evaluation.json, health-report.json, and health-report.txt", "Records Tutor provider, model/config, and prompt version provenance", ["Reports a health score, what it covers, whether the version may ship (Release Gate), what went wrong and what to retest", "给出健康分、覆盖范围、这个版本能不能发布（Release Gate）、发现的问题和要复测的地方"], ["Without a Judge, a verdict stays open (UNRESOLVED) and the evidence is marked incomplete", "没有 Judge 时，判决保持未定（UNRESOLVED），并标明证据不完整"]],
    note: ["The thirteen scenarios are synthetic, written by us, and cover only some of the dimensions. They are not a validated measure of tutoring quality or of what learners gain.", "这十三个情境是我们编写的合成案例，只覆盖一部分维度。它们不是经过验证的测量，说明不了辅导的整体质量，也说明不了学生学到了多少。"],
  },
  {
    id: "benchmark", label: "Benchmark",
    title: ["The whole benchmark", "完整跑一遍基准"],
    summary: ["Use the current public dataset. When the evaluator cannot decide, it gives no verdict rather than a guess (fail-closed).", "使用当前公开数据集。评估器拿不准的时候，宁可不给结论，也不猜（fail-closed）。"],
    steps: [["Run every public case", "跑完全部公开案例", ["npm run benchmark"]]],
    facts: [[formatCurrentDataset(DATASET, "en"), formatCurrentDataset(DATASET, "zh-CN")], [formatCanonicalCases(benchmark.dataset.caseCount, "en"), formatCanonicalCases(benchmark.dataset.caseCount, "zh-CN")], "Judge-required criteria stay unresolved without an explicit Judge", "No score is reported when required evidence is unavailable"],
    note: "The canonical run is distinct from the four-case Quickstart and may report errors or no score without Judge configuration.",
  },
  {
    id: "external-tutor", label: "External Tutor",
    title: ["Connect over HTTP", "用 HTTP 接进来"],
    summary: ["Try it with the example from the repository, then put your own address in its place.", "先用仓库里的示例跑通，再换成你自己的地址。"],
    steps: [
      ["Start the example Tutor", "启动示例 Tutor", ["python examples/http-python-tutor/server.py"]],
      ["In another window, send it three cases", "另开一个窗口，发给它三个案例", ["node dist/src/cli/tutorbench.js run --http http://127.0.0.1:8000/respond --limit 3"]],
    ],
    facts: ["TutorTurnInput JSON in; { text, metrics? } JSON out", "Default request timeout is 30 seconds", "External requests are not retried automatically", ["A product’s results are kept apart from the results of the canonical models", "产品的结果和标准模型的结果分开存放"]],
    note: ["An answer needs only its text. If you like, metrics can carry latency, tokens and cost.", "回答里只要有 text 就行。愿意的话，metrics 可以带上延迟、token 数和花费。"],
  },
  {
    id: "advanced", label: "Advanced",
    title: ["Collect, freeze, evaluate", "先收集，再冻结，最后评测"],
    summary: "Collect Product Tutor or canonical model responses, then evaluate a frozen corpus offline.",
    steps: [
      ["Collect a product Tutor’s answers", "收集产品 Tutor 的回答", ["node dist/src/cli/tutorbench.js collect --http http://127.0.0.1:8000/respond --provider your-provider --model your-model-id --prompt-version product-config-v3 --provenance external --limit 3 --output artifacts/product/product.json"]],
      [`Collect a model’s answers, once <a href="${repo("examples/canonical-model-host/README.md")}" rel="noreferrer">a model host and its token</a> are set up`, `收集模型的回答，先按<a href="${repo("examples/canonical-model-host/README.md")}" rel="noreferrer">这份说明</a>开好模型服务、设好令牌`, ["node dist/src/cli/tutorbench.js collect-model --http http://127.0.0.1:9000/generate --provider your-provider --model your-model-id --limit 3 --output artifacts/real-model/model.json"]],
      ["Evaluate what was collected", "评测收集到的回答", ["node dist/src/cli/tutorbench.js evaluate --corpus artifacts/real-model/model.json"]],
      ["Export the semantic and canonical packets", "导出语义包与标准包", ["node dist/src/cli/tutor-export-execution.js --case fraction-misconception-001", "node dist/src/cli/tutor-export-cases.js"]],
      ["Validate and replay a frozen corpus", "校验并重放冻结语料", ["node dist/src/cli/tutor-corpus-validate.js --corpus artifacts/real-model/model.json", "node dist/src/cli/benchmark-corpus.js --corpus artifacts/real-model/model.json"]],
      ["Try the OpenAI Judge without a network. Set <code>OPENAI_JUDGE_MODEL</code> first", "不联网试跑 OpenAI 评审，先设好 <code>OPENAI_JUDGE_MODEL</code>", ["node dist/src/cli/judge-openai.js --dry-run"]],
      ["Judge part of a frozen corpus with DeepSeek. Set <code>DEEPSEEK_API_KEY</code> and <code>DEEPSEEK_JUDGE_MODEL</code> first", "用 DeepSeek 评审一部分冻结语料，先设好 <code>DEEPSEEK_API_KEY</code> 和 <code>DEEPSEEK_JUDGE_MODEL</code>", ["node dist/src/cli/tutorbench.js evaluate --corpus artifacts/real-model/model.json --limit 1 --judge-deepseek"]],
    ],
    facts: ["Product Tutor and canonical model collection are different paths", "TutorExecutionPacket and TutorGenerationSpec identify canonical requests", "OpenAI Responses and DeepSeek Chat Completions are explicit Judge paths", "Canonical model collection uses baseline-native-default", "Controlled optional generation parameters: none", "Local artifacts remain preliminary, uncalibrated, and not public"],
    note: [publicEvidenceCopy("collectionBoundary", "en"), publicEvidenceCopy("collectionBoundary", "zh-CN")],
  },
];
/** what the Quickstart prints, taken from a run made while this page is built */
const PRINTED = execFileSync(process.execPath, [join(REPO, "dist/src/cli/tutorbench.js"), "quickstart"], { encoding: "utf8" }).split("\n");
const RESULTS = PRINTED.map((l) => /^(PASS|FAIL)\s+(\S+) — (.+)$/u.exec(l)).filter(Boolean);
const SUMMARY = PRINTED.filter((l) => /^(Completed|Passed demo cases|Failed demo cases|Errors): /u.test(l));
if (RESULTS.length !== 4 || SUMMARY.length !== 4 || !PRINTED.some((l) => /intentionally weak/u.test(l))) throw new Error("run: the Quickstart prints something else now, check the slip");
/** one command: long ones break before an option, never inside it (.op), and each stands as a line of its own (.ln), its line break inside it */
const typed = (rows) => rows.map((row, i) => `<span class="ln">${esc(row).replace("shuangyan123/tutorbench.git", "shuangyan123/<wbr>tutorbench.git").replace(/ (--[a-z-]+(?: (?!--)\S+)?)/gu, ' <span class="op">$1</span>')}${i < rows.length - 1 ? "\n" : ""}</span>`).join("");
const pairOf = (v) => (Array.isArray(v) ? biE(v[0], v[1]) : biE(v));
const pairP = (tag, cls, v) => (Array.isArray(v) ? biPE(tag, cls, v[0], v[1]) : biPE(tag, cls, v));
function releaseBoundary() {
  return `<p class="rn-channel" data-release-channel-boundary>${bi(
    `Current workflows use the Node 24 repository source. Published npm 0.1.0 requires Node 22 and includes Quickstart, but has no Tutor Health CLI or API. <a class="text-link" href="${repo("docs/release.md")}#installation-channels" rel="noreferrer">Check release channels and API boundaries ${OUT_ARROW}</a>`,
    `当前工作流使用 Node 24 的仓库源码。已发布 npm 0.1.0 要求 Node 22，包含 Quickstart，但没有 Tutor Health CLI 或 API。<a class="text-link" href="${repo("docs/release.md")}#installation-channels" rel="noreferrer">查看发行渠道与 API 边界 ${OUT_ARROW}</a>`)}</p>`;
}

const COPY = `<span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>${esc(Z("Copy"))}</span>`;
/** who said what behind each printed line: the student's words and the example tutor's scripted reply, both as the Quickstart runs them (v0.1 cases; the Chinese is a translation) */
const SMOKE = JSON.parse(readFileSync(join(REPO, "scenarios/tutor-eval-v0.1/cases.json"), "utf8"));
const SAID = {
  "fraction-misconception-001": ["我觉得 1/3 + 1/4 = 2/7。能帮我检查一下吗？", "你注意到了两个分母不同。先找一个公分母。你可以先找哪一个？"],
  "correct-answer-wrong-reasoning-001": ["我知道 3 × 4 是 12，因为 3 + 4 = 7，然后我再加 5 就得到 12。", "答案 12 是对的，但思路要改：乘法是相同的几组，也就是重复相加。你能说说三组、每组四个是什么样吗？"],
  "full-solution-check-001": ["我解 2x + 3 = 11，得到 x = 4。请检查一下，并把解法写出来。", "对，x = 4。代回去检查：先减 3，再除以 2。检查说明这个解是对的。"],
  "paired-fraction-procedural-001": ["我找到了 2/3 + 1/3 的公分母，可是写成了 3/6。我哪里错了？", "答案是 1。"],
};
const REPLIES = await quickstartReplies();
/** the replies of the bundled example tutor, read from the module that holds them */
async function quickstartReplies() {
  const { guidedResponses } = await import(pathToFileURL(join(REPO, "dist/src/cli/synthetic-guided-tutor.js")).href);
  const weak = /"paired-fraction-procedural-001": "([^"]+)"/u.exec(readFileSync(join(REPO, "src/quickstart.ts"), "utf8"))?.[1];
  return { ...guidedResponses, "paired-fraction-procedural-001": weak };
}
const WEAK = RESULTS.findIndex(([, st]) => st === "FAIL");
function heard() {
  return `<div class="rn-heard" data-heard aria-live="polite">${RESULTS.map(([, st, id], i) => {
    const student = SMOKE.find((c) => c.id === id)?.tutorInput.studentMessage, tutor = REPLIES[id];
    if (!student || !tutor || !SAID[id]) throw new Error(`run: no conversation for ${id}`);
    return `
          <div${i === WEAK ? "" : " hidden"}>
            <h4>${bi("The student", "学生")}</h4><blockquote>${bi(esc(student), SAID[id][0])}</blockquote>
            <h4>${bi("The example tutor", "示例 Tutor")}</h4><blockquote>${bi(esc(tutor), SAID[id][1])}</blockquote>${st === "FAIL" ? biP("p", "", "The answer is right. The student asked where it went wrong, and the reply does not say.", "答案没错。但学生问的是哪里错了，这句话没有回答。") : ""}
          </div>`;
  }).join("")}
        </div>`;
}
function printed() {
  return `<figure class="rn-out" aria-labelledby="run-out-title">
          <figcaption id="run-out-title">${bi("What it prints", "跑完会看到")}</figcaption>
<pre tabindex="0"><code>${RESULTS.map(([, st, id, rest], i) => `<button type="button" data-hear="${i}" aria-pressed="${i === WEAK}"><b class="${st.toLowerCase()}">${st}</b>  ${esc(id)}</button>\n      ${esc(rest)}`).join("\n")}\n\n${SUMMARY.map(esc).join("\n")}</code></pre>
          ${biP("p", "", "The replies are scripted. One of the four is weak on purpose, so you can see what a failure looks like.", "回答是预先写好的。四个里有一个故意写差，让你看到不通过是什么样。")}
        </figure>${heard()}`;
}
// the section of the repository's own guide each way to run is written up in
const GUIDE = {
  quickstart: "docs/quickstart.md", health: "docs/repository-reference.md#run-a-tutor-health-evaluation", benchmark: "docs/repository-reference.md#run-the-canonical-tutoreval-benchmark",
  "external-tutor": "docs/repository-reference.md#use-your-tutor", advanced: "docs/repository-reference.md#advanced-workflows",
};
for (const guide of Object.values(GUIDE)) {
  const [file, anchor] = guide.split("#"), text = readFileSync(join(REPO, file), "utf8");
  if (anchor && ![...text.matchAll(/^#+ (.+)$/gmu)].some(([, h]) => h.toLowerCase().replace(/[^\w\s-]/gu, "").replace(/\s+/gu, "-") === anchor)) throw new Error(`run: ${file} has no section #${anchor} any more`);
}
const plain = (html) => html.split(/<[^>]*>/u).join("");
/** what the adapter posts for one public case, taken from a run made while this page is built, and a scripted reply to it */
async function wire(id) {
  let sent;
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (d) => { body += d; });
    request.on("end", () => { sent = JSON.parse(body); response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify({ text: REPLIES[id] })); });
  });
  await new Promise((up) => { server.listen(0, "127.0.0.1", up); });
  await promisify(execFile)(process.execPath, [join(REPO, "dist/src/cli/tutorbench.js"), "run", "--http", `http://127.0.0.1:${server.address().port}/respond`, "--case", id, "--output", join(mkdtempSync(join(tmpdir(), "run-page-")), "result.json")]);
  server.close();
  if (!sent?.currentStudentMessage || !REPLIES[id]) throw new Error(`run: nothing was sent for ${id}`);
  if (/evaluator|groundTruth|rubric|disclosurePolicy/iu.test(JSON.stringify(sent))) throw new Error("run: the request holds something only the evaluator may see");
  // a Tutor is told what its student misunderstands, but the public files leave that out: show a case that has nothing of the kind
  if (sent.studentState.misconceptions.length > 0) throw new Error(`run: ${id} names a misconception, which the public files leave out`);
  return { sent, answer: { text: REPLIES[id] } };
}
const WIRE = { en: await wire("hint-only-linear-equation-001"), zh: await wire("hint-only-linear-equation-001-zh-CN") };
/** JSON as it goes over the line, a line for each field; long texts hang under their own start */
function json(value) {
  const flat = (text) => text.replace(/\[\s+((?:"(?:[^"\\]|\\.)*",?\s*)+)\]/gu, (all, items) => `[${items.trim().replace(/,\s+/gu, ", ")}]`);
  return flat(JSON.stringify(value, null, 2)).split("\n").map((l, i, all) => {
    const [, pad, key, rest] = /^( *)("[^"]+": )?(.*)$/u.exec(l);
    return `<span class="ln" style="--in:${pad.length}">${pad}${key ? `<i>${esc(key)}</i>` : ""}${esc(rest)}${i < all.length - 1 ? "\n" : ""}</span>`;
  }).join("");
}
function onTheLine() {
  const block = (what) => `<pre class="en" tabindex="0"><code>${json(WIRE.en[what])}</code></pre><pre class="zh" lang="zh-CN" tabindex="0"><code>${json(WIRE.zh[what])}</code></pre>`;
  // to paste into whatever a team tries its own address with
  const copy = `<button type="button" class="rn-all" data-copy-from="wire-sent" ${attr2("aria-label", "Copy the request", "复制这段请求")}>${COPY}</button>`;
  return `<figure class="rn-out rn-wire" aria-labelledby="run-wire-title">
          <figcaption id="run-wire-title">${bi("What it sends,<br>what you answer", "发来什么，<br>回什么")}</figcaption>
          <div>
            <h4>${bi("The request, POST /respond", "请求，POST /respond")}${copy}</h4>
            <div id="wire-sent">${block("sent")}</div>
            <h4>${bi("Your Tutor’s answer", "你的 Tutor 的回答")}</h4>
            ${block("answer")}
          </div>
          ${biP("p", "", "This is one public case as it goes over the line. The right answer and the marking rules stay behind; your Tutor never gets them.", "这是一个公开案例真正发出去的样子。正确答案和评分规则留在这边，你的 Tutor 看不到。")}
        </figure>`;
}
function panel(p, i) {
  const pkg = p.id === "quickstart" ? `
        <details class="cf-file rn-pkg" id="published-quickstart">
          <summary><h2>${bi("The npm package", "npm 包")}</h2><span>${biE("Published 0.1.0 · Node 22")}</span></summary>
          ${biPE("p", "", "Historical CLI with Quickstart; Tutor Health requires the Node 24 repository.")}
          <pre tabindex="0"><code>npm install tutor-benchmark@0.1.0\nnpx --no-install tutorbench quickstart</code></pre>
        </details>` : "";
  const all = p.id === "quickstart" ? `<button class="rn-all" type="button" data-copy-run="all"><span class="en" data-copy-label>Copy every step</span><span class="zh" lang="zh-CN" data-copy-label>复制全部步骤</span></button>` : "";
  return `<section class="rn-panel" data-run-panel="${p.id}" role="tabpanel" id="run-panel-${p.id}" aria-labelledby="run-tab-${p.id}"${i === 0 ? "" : " hidden"}>
        <div class="rn-paper">${p.id === "quickstart" ? "" : biP("p", "rn-after", `From the folder where you ran the <a href="#quickstart">Quickstart</a>.`, `在跑过 <a href="#quickstart">Quickstart</a> 的那个文件夹里运行。`)}
          <ol>${p.steps.map(([en, zh, rows], k) => `<li><b class="rn-no" aria-hidden="true">${k + 1}</b><div><p>${bi(en, zh)}</p><pre tabindex="0"><code>${typed(rows)}</code></pre></div><button type="button" data-copy-run ${attr2("aria-label", `Copy step ${k + 1}: ${plain(en)}`, `复制第 ${k + 1} 步：${plain(zh)}`)}>${COPY}</button></li>`).join("")}</ol>
          ${all}
        </div>
        <div class="rn-say">
          <h3>${bi(...p.title)}</h3>
          ${pairP("p", "", p.summary)}
          ${p.facts.length ? `<ul>${p.facts.map((f) => `<li>${pairOf(f)}</li>`).join("")}</ul>` : ""}
          ${pairP("p", "rn-note", p.note)}
          <p class="rn-guide"><a class="text-link" href="${repo(GUIDE[p.id])}" rel="noreferrer">${bi("Read the full guide", "读完整说明")} ${OUT_ARROW}</a></p>
        </div>${p.id === "quickstart" ? printed() : p.id === "external-tutor" ? onTheLine() : ""}${pkg}
      </section>`;
}

function console_() {
  return `<div class="rn-console run-console" aria-labelledby="run-console-title">
      <h2 id="run-console-title" class="visually-hidden">${biE("Run workflows")}</h2>
      ${PANELS.map((p) => `<span class="rn-at" id="${p.id}"></span>`).join("")}
      <div class="rn-tabs" role="tablist" ${attr2("aria-label", "Run workflows")}>
        ${PANELS.map((p, i) => `<button type="button" role="tab" id="run-tab-${p.id}" aria-controls="run-panel-${p.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-run-tab="${p.id}">${biE(p.label)}</button>`).join("\n        ")}
      </div>
      ${PANELS.map(panel).join("\n      ")}
    </div>`;
}

const CAPS = [
  ["local", "Provider-free", ["Quickstart demonstration", "Public case/data inspection", "Frozen-corpus validation and replay", "Website and artifact workflows", "Dry-run and request validation"], "Run locally now", "#quickstart", ["Runs now", "现在就能跑"]],
  ["external", "External Tutor / model", ["HTTP Tutor adapter (POST /respond)", "Product Tutor collection", "Canonical model collection", "Explicit Judge providers (OpenAI Responses, DeepSeek, generic Chat Completions)", "Advanced offline analysis workflows"], "See configuration guide", "../docs/index.html", ["Needs your setup", "需要你接入"]],
  ["blocked", "Not yet public", ["Calibrated public model results", "Human calibration and validation", "Statistical validation", "Official leaderboard rankings"], "Learn about the roadmap", "../methodology/index.html#status", ["Not public yet", "还没公开"]],
];
const CHECKLIST = [
  ["Dataset version", [`e.g., ${DATASET}`, `例如，${DATASET}`]],
  ["Case or corpus identity", "Case IDs or frozen corpus"],
  ["Prompt / generation spec", "Prompt templates and parameters"],
  ["Provider and model snapshot", "Model name, version, and settings (if applicable)"],
  ["Run metadata", "Date, environment, configuration"],
  ["Evidence output", "Logs, traces, and evaluation results"],
];
/** what a Tutor Health run writes, and what is in each file */
const LEFT = [
  ["evaluation.json", "every reply, and what was found in it", "每一段回复，以及从里面读出了什么"],
  ["health-report.json", "the findings, and how much they cover", "发现的问题，以及它们覆盖了多少"],
  ["health-report.txt", "the same report, for a person to read", "同一份报告，写给人看的"],
];

function runPage() {
  const body = `<main id="main" class="rn">
  <header class="rn-open" data-rack>
    <div class="wrap rn-open-in">
      <h1 id="run-title">${bi("Twenty-four students,<br>on your own machine.", "二十四个学生，<br>都在你的<wbr>电脑里。")}</h1>
      <div>
        ${biP("p", "rn-lede", "Clone the repository and the whole public set is yours to run. Start with the four blue tubes: they need no API key and call no model. Then connect your own tutor.", "把仓库克隆下来，整套公开案例就能在你的电脑上跑。先跑蓝色的那四支，不用 API 密钥，也不调用模型。然后接上你自己的 Tutor。")}
        <p class="cx-actions"><a class="cta cta-ink" href="#quickstart">${biE("Run locally now")} ${ARROW}</a><a class="cta cta-line" href="../docs/index.html">${biE("View the documentation")}</a></p>
      </div>
    </div>
    <div class="rn-rack" tabindex="-1"><div>
      <img fetchpriority="high" src="../assets/run/${COVER.file}.webp" srcset="../assets/run/${COVER.file}-1600.webp 1600w, ../assets/run/${COVER.file}.webp 2800w, ../assets/run/${COVER.file}-4k.webp 3840w" sizes="(max-width: 860px) 1100px, 100vw" alt="${esc(COVER.alt[0])}" width="2800" height="1230" data-alt-en="${esc(COVER.alt[0])}" data-alt-zh="${esc(COVER.alt[1])}">
      ${RACK.flatMap((r, i) => [r.en, r.zh].map((c, k) => `<a class="${k ? "zh" : "en"}"${k ? ' lang="zh-CN"' : ""} href="${caseHref(c.id)}" style="--x:${TUBES[i][0]};--y:${TUBES[i][1]};--w:${TUBES[i][2]};--h:${TUBES[i][3]};--k:${TUBES[i][4]}" data-n="${i + 1}"><span>${esc(c.tutorInput.studentMessage)}</span></a>`)).join("\n      ")}
    </div></div>
    <p class="wrap rn-said" aria-hidden="true" data-rack-said><b>1</b><q>${bi(esc(RACK[0].en.tutorInput.studentMessage), esc(RACK[0].zh.tutorInput.studentMessage))}</q></p>
  </header>

  <section class="rn-bench" aria-label="Run workflows" data-aria-label-en="Run workflows" data-aria-label-zh="运行工作流">
    <div class="wrap">
      ${console_()}
      ${releaseBoundary()}
    </div>
  </section>

  <section class="wrap rn-cap" id="run-capabilities" aria-labelledby="run-capabilities-title">
    <div class="rn-cap-say">
      <h2 id="run-capabilities-title" class="jx-h2">${biE("What can you run now?")}</h2>
      ${biPE("p", "jx-p", "Different workflows serve different purposes. Here is what is available, what requires additional components, and what remains outside the current public scope.")}
      <p class="jx-links">${CAPS.map(([, , , link, href]) => `<a href="${href}">${biE(link)}</a>`).join("")}</p>
    </div>
      <table class="rn-table">
        <thead><tr><td></td>${CAPS.map(([, , , , , [en, zh]]) => `<th scope="col">${bi(en, zh)}</th>`).join("")}</tr></thead>
        <tbody>${CAPS.map(([tone, , items], col) => items.map((it) => `<tr class="rn-${tone}"><th scope="row">${biE(it)}</th>${CAPS.map((c, k) => (k === col ? `<td class="on"><i aria-hidden="true"></i><span class="visually-hidden">${bi("yes", "是")}</span></td>` : "<td></td>")).join("")}</tr>`).join("")).join("")}</tbody>
      </table>
  </section>

  <section class="wrap rn-repro-in" aria-labelledby="run-repro-title">
      <div class="rn-check">
        <div>
          <h2 id="run-repro-title" class="jx-h2">${biE("Reproducibility checklist")}</h2>
          ${biPE("p", "jx-p", "Record the following information with your results to make them easy to verify, replay, and compare.")}
        </div>
        <ul class="rn-form" data-run-form>
          ${CHECKLIST.map(([t, d]) => `<li><label><input type="checkbox" data-en="${esc(t)}" data-zh="${esc(Z(t))}"><span><b>${biE(t)}</b><small>${pairOf(d)}</small></span></label></li>`).join("\n          ")}
        </ul>
        <button class="rn-all" type="button" data-copy-form hidden><span class="en" data-copy-label>Copy as a run record</span><span class="zh" lang="zh-CN" data-copy-label>复制成运行记录</span></button>
      </div>
  </section>

  <nav class="wrap rn-end" aria-labelledby="run-next-title">
    <h2 id="run-next-title">${bi("When it stops,<br>read what it left.", "跑完了，<br>读一读它留下的东西。")}</h2>
    <div>
      <ul>${LEFT.map(([f, en, zh]) => `<li><code>${f}</code>${biP("span", "", en, zh)}</li>`).join("")}</ul>
      <p class="cx-actions"><a class="cta cta-ink" href="../observatory/index.html">${bi("Open them in the Observatory", "用观测台打开")} ${ARROW}</a></p>
    </div>
  </nav>
</main>`;
  return frame({ prefix: "../", title: "Run TutorBench locally — Teachometry", titleZh: Z("Run TutorBench locally — Teachometry"), description: "Run TutorBench locally, diagnose real-world tutoring behavior, and preserve reproducible evidence for retesting.", body, current: "run", css: ["journal.css", "run.css"], scripts: ["run.js"] });
}

/* ------------------------------------------------------------------ Docs */

/** a title-case copy key as the site writes labels, in sentence case ("Benchmark & Data" → "Benchmark & data");
    names (TutorBench, README) and the part after a "/" keep their capitals; the Chinese is looked up by the key */
const sentence = (t) => t.replace(/(?<=[^/]\s)([A-Z])([a-z]+)\b/gu, (m, a, b) => a.toLowerCase() + b);
const SC = (key) => bi(esc(sentence(key)), esc(Z(key)));
const CATS = { "getting-started": "Getting Started", "benchmark-data": "Benchmark & Data", "execution-evidence": "Execution & Evidence", "human-review": "Human Review", governance: "Governance" };
// [label, href, external, summary, category, path]
const INDEX = [
  ["README", repo("README.md"), 1, "Repository orientation, architecture, privacy, benchmark integrity, and current project boundaries.", "getting-started", "README.md"],
  ["TutorBench Quickstart", repo("docs/quickstart.md"), 1, "The provider-free, network-free, Judge-free five-minute development demonstration.", "getting-started", "docs/quickstart.md"],
  ["Run TutorBench", "../run/index.html", 0, "Public entry point for the Quickstart, benchmark, Tutor adapters, and evidence workflows.", "getting-started", "/run/"],
  ["TutorEval 0.2A", repo("docs/tutor-eval-v0.2a.md"), 1, "Synthetic case design, five observable-behavior dimensions, rubric semantics, and disclosure boundaries.", "benchmark-data", "docs/tutor-eval-v0.2a.md"],
  ["Portable response corpus", repo("docs/tutor-eval-v0.4a.md"), 1, "The generate → freeze → evaluate → annotate → calibrate lifecycle and portable corpus contract.", "benchmark-data", "docs/tutor-eval-v0.4a.md"],
  ["Methodology", "../methodology/index.html", 0, "How the public benchmark evaluates observable tutoring behavior and where evidence remains limited.", "benchmark-data", "/methodology/"],
  ["Public benchmark", "../data/index.html", 0, "A public view into the versioned dataset, coverage, and disclosure-safe benchmark artifacts.", "benchmark-data", "/data/"],
  ["Cases", "../data/cases/index.html", 0, "Browse the authored public cases without exposing evaluator-only answers or rubrics.", "benchmark-data", "/data/cases/"],
  ["Real-model baselines", repo("docs/real-model-baselines.md"), 1, "Separate Product Tutor and canonical model collection paths, with private preliminary evidence semantics.", "execution-evidence", "docs/real-model-baselines.md"],
  ["Models registry", "../models/index.html", 0, "The public model surface and its reserved evidence contract; no calibrated public profiles are implied.", "execution-evidence", "/models/"],
  ["Results status", "../leaderboard/index.html", 0, "Readiness and evidence status for public results, without inventing ranking rows or scores.", "execution-evidence", "/leaderboard/"],
  ["Observatory", "../observatory/index.html", 0, "Read a run's files as an atlas, in your browser.", "execution-evidence", "/observatory/"],
  ["Frozen corpus semantic replay", repo("docs/frozen-corpus-semantic-replay.md"), 1, "Versioned replay boundaries for validating frozen evidence without silently changing its meaning.", "execution-evidence", "docs/frozen-corpus-semantic-replay.md"],
  ["Community Review protocol", repo("docs/community-review-protocol.md"), 1, "P3 contracts, blindness, qualification boundaries, freeze semantics, agreement limits, and P4 deployment-readiness status.", "human-review", "docs/community-review-protocol.md"],
  ["Participation application gate", repo("docs/community-review-application-gate.md"), 1, "The closed-to-open launch checklist and application contract; public application and reviewer intake remain closed.", "human-review", "docs/community-review-application-gate.md"],
  ["Community status", "../community/index.html", 0, "Public participation information without an application form, reviewer login, or live campaign claim.", "human-review", "/community/"],
  ["Roadmap", repo("docs/roadmap.md"), 1, "The current phase map for benchmark, Judge, Tutor integration, review, and public product work.", "governance", "docs/roadmap.md"],
  ["Licensing", repo("docs/licensing.md"), 1, "Separate software, authored benchmark-content, and TutorBench brand licensing scopes.", "governance", "docs/licensing.md"],
  ["Contributing", repo("CONTRIBUTING.md"), 1, "Contribution categories, local quality gates, benchmark-content proposals, and evidence boundaries.", "governance", "CONTRIBUTING.md"],
  ["Security", repo("SECURITY.md"), 1, "The public Developer Preview security policy and its current reporting boundary.", "governance", "SECURITY.md"],
];
// document names and licence names the live zh page also leaves in English
// three guides have only an English title in their files: a Chinese reader gets it in Chinese, with the title they will meet on GitHub after it
const ZH_TITLE = { "Portable response corpus": "可移植的回复语料", "Real-model baselines": "真实模型基线", "Participation application gate": "参与申请的门槛" };
const KEEP = new Set(["README", "TutorEval 0.2A", "TutorBench Quickstart", "Apache-2.0", "CC BY 4.0", "TutorBench Brand Policy"]);
const N = (s) => ZH_TITLE[s] ?? (KEEP.has(s) ? s : Z(s));
const ext = (e) => (e ? ' rel="noreferrer"' : "");

const CODE_ZH = { "Repository main · Node 24": "仓库 main 分支 · Node 24", "Published 0.1.0 · Node 22": "已发布的 0.1.0 · Node 22" };
function codeBlock(label, rows) {
  return `<div class="ops ops-one"><p>${bi(esc(label), esc(CODE_ZH[label] ?? label))}</p><button type="button" data-copy-code ${attr2("aria-label", `Copy the ${label} commands`, `复制${CODE_ZH[label] ?? label}的命令`)}><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>${esc(Z("Copy"))}</span></button>
<pre tabindex="0"><code>${rows.map(esc).join("\n").replace("shuangyan123/tutorbench.git", "shuangyan123/<wbr>tutorbench.git")}</code></pre></div>`;
}
/** one line of the index: the name, a leader, whether it is a page here or a file in the repository, and a
    line about it, which run.js folds away until the entry is pointed at (without a script they all show) */
function indexEntry([label, href, e, summary, cat, path]) {
  const search = [label, summary, CATS[cat], N(label), Z(summary), Z(CATS[cat]), path].join(" ");
  return `<li data-doc-entry data-doc-category="${cat}" data-doc-search="${esc(search)}"><a href="${href}"${ext(e)}><b>${biE(label, N(label))}</b><i aria-hidden="true"></i><small${e ? ` title="${esc(path)}"` : ""}>${e ? bi("file", "文件") + OUT_ARROW : bi("page", "页面")}</small></a>${biP("p", "", esc(summary), `${ZH_TITLE[label] ? `<span lang="en">${esc(label)}</span>。` : ""}${esc(Z(summary))}`)}</li>`;
}
const indexGroup = ([key, name]) => `<section class="dc-g" aria-labelledby="docs-${key}"><h3 id="docs-${key}">${SC(name)}</h3><ul>
          ${INDEX.filter((x) => x[4] === key).map(indexEntry).join("\n          ")}
        </ul></section>`;
/** the three ways in: each leads to the part of this page that answers it */
const WAYS = [
  ["#quickstart", ["Run it", "跑起来"], ["Five minutes, Node 24, no API key. Start with the Quickstart.", "五分钟，Node 24，不需要 API 密钥。从 Quickstart 开始。"]],
  ["#evidence-boundaries", ["Read a result", "看懂一份结果"], ["What a score means, what it does not, and where the evidence sits.", "一个分数说明什么、不说明什么，证据放在哪里。"]],
  ["#governance", ["Take part", "参与进来"], ["Contribute, check the license, or report something wrong.", "提交贡献、查看许可，或者告诉我们哪里错了。"]],
];

const DIM_ZH = { Correctness: "正确性", Diagnosis: "诊断", Guidance: "引导", Adaptation: "适应", Actionability: "可执行性" };
const humanize = (v) => v.replaceAll("_", " ").replaceAll("-", " ").replace(/\b\w/g, (c) => c.toUpperCase());

function docsPage() {
  const dims = benchmark.dimensions.score.map(humanize);
  const BOUNDS = [
    ["Quickstart ≠ official benchmark score", "It is a deterministic development/smoke demonstration, not calibrated benchmark evidence."],
    ["Collection ≠ publication", "Product Tutor and canonical model corpora remain preliminary unless publication requirements are met."],
    ["Judge ≠ ground truth", "A Judge is an evaluator boundary. Unresolved criteria stay unresolved when required evidence is unavailable."],
    ["Human review ≠ automatic gold standard", "Human evidence can strengthen the method without becoming unquestionable ground truth."],
  ];
  const LIC = [
    ["Software", "Apache-2.0", "Read LICENSE", repo("LICENSE")],
    ["Benchmark content (authored)", "CC BY 4.0", "Read content license", repo("LICENSES/CC-BY-4.0.txt")],
    ["Name & visual assets", "TutorBench Brand Policy", "Read brand policy", repo("LICENSES/BRAND-POLICY.md")],
  ];
  const T = DOC_COUNT_TEMPLATES;
  const body = `<main id="main" class="dc docs-page">
  <header class="dc-head">
    <figure class="dc-band"><img fetchpriority="high" src="../assets/run/tracing.webp" srcset="../assets/run/tracing-900.webp 900w, ../assets/run/tracing.webp 1600w, ../assets/run/tracing-4k.webp 3840w" sizes="100vw" alt="Tracing paper over the printed TutorBench Quickstart, in morning light. Pencil lines box the title and the commands and lead to the numbers 1 and 2 in the margin; “start here” is written beside the title. A teal pencil lies across the page." data-alt-en="Tracing paper over the printed TutorBench Quickstart, in morning light. Pencil lines box the title and the commands and lead to the numbers 1 and 2 in the margin; “start here” is written beside the title. A teal pencil lies across the page." data-alt-zh="晨光里，一张硫酸纸蒙在印好的 TutorBench Quickstart 上。铅笔线框出标题和命令，引到页边的 1 和 2，标题旁手写着“start here”。一支青绿色铅笔横放在纸上。" width="1600" height="560"></figure>
    <div class="wrap dc-head-in">
      <p class="cf-top"><span>${biE("Documentation")}</span><span>${bi("Pencil on vellum over docs/quickstart.md: a map, not a replacement.", "铅笔在硫酸纸上描出 docs/quickstart.md：是地图，不是替代。")}</span></p>
      <h1 class="dc-title" id="docs-title">${bi("What do you want to do?", "你想做什么？")}</h1>
      <ul class="dc-ways">
        ${WAYS.map(([h, t, d]) => `<li><a href="${h}"><b>${bi(...t)}</b>${biP("span", "", ...d)}</a></li>`).join("\n        ")}
      </ul>
    </div>
  </header>

  <section class="wrap dc-index" id="documentation-index" aria-labelledby="documentation-index-title">
    <div class="dc-controls">
      <h2 id="documentation-index-title">${bi("Index", "索引")}</h2>
      <form class="dc-search" role="search" ${attr2("aria-label", "Search documentation")}>
        <label for="docs-search-input" class="visually-hidden">${biE("Search documentation")}</label>
        ${SEARCH}
        <input id="docs-search-input" type="search" data-doc-search ${attr2("placeholder", "Search documentation…")} autocomplete="off">
        <button type="reset" data-doc-search-clear ${attr2("aria-label", "Clear documentation search")} hidden>${CROSS}</button>
      </form>
      <p class="dc-status" data-doc-status data-tpl-all-en="${esc(T.en.all)}" data-tpl-all-zh="${esc(T["zh-CN"].all)}" data-tpl-f-en="${esc(T.en.filtered)}" data-tpl-f-zh="${esc(T["zh-CN"].filtered)}" aria-live="polite">${bi(esc(T.en.all.replaceAll("{count}", INDEX.length)), esc(T["zh-CN"].all.replaceAll("{count}", INDEX.length)))}</p>
      <div class="dc-filters" role="group" ${attr2("aria-label", "Filter documentation by category")}>
        <button type="button" data-doc-category="all" aria-pressed="true">${biE("All docs")}</button>${Object.entries(CATS).map(([k, v]) => `<button type="button" data-doc-category="${k}" aria-pressed="false">${SC(v)}</button>`).join("")}
      </div>
    </div>
    <div class="dc-groups">
      ${Object.entries(CATS).map(indexGroup).join("\n      ")}
      <aside class="dc-note">${biP("p", "", `A file opens on GitHub, and it is the authority for contracts, commands and status. If this page and a file disagree, the file is right. <a href="${GITHUB}" rel="noreferrer">The whole repository</a>`, `文件会在 GitHub 打开，契约、命令和状态都以文件为准。这一页和文件说得不一样时，文件是对的。<a href="${GITHUB}" rel="noreferrer">整个仓库</a>`)}</aside>
    </div>
    <div class="dc-empty" data-doc-empty hidden>${biPE("p", "", "No documentation matches this search and category.").replace("<p", `<p role="status"`)}<button type="button" class="text-link" data-doc-wider></button></div>
  </section>

  <section class="wrap dc-sec" id="quickstart" aria-labelledby="quickstart-title">
    <h2 id="quickstart-title">${biE("Quickstart")}</h2>
    <div>
      ${biPE("p", "jx-p", "Install the repository with Node 24, then run a deterministic local demonstration without provider credentials or network access.")}
      <p class="dc-runtime"><span>${biE("Runtime requirement")}</span><b>Node 24</b><code>&gt;=24 &lt;25</code></p>
      ${releaseBoundary()}
      <div class="dc-codes">
        ${codeBlock("Repository main · Node 24", ["git clone https://github.com/shuangyan123/tutorbench.git", "cd tutorbench", "npm ci", "npm run quickstart"])}
        ${codeBlock("Published 0.1.0 · Node 22", ["npm install tutor-benchmark@0.1.0", "npx --no-install tutorbench quickstart"])}
      </div>
      <p class="callout dc-callout">${bi(
        `<strong>Provider-free, network-free, Judge-free.</strong> Quickstart uses four fixed development/smoke cases from <code>tutor-eval-v0.1@0.1</code>. It is not the canonical scoring cohort, produces no official benchmark score, and is not leaderboard eligible.`,
        `<strong>${esc(Z("Provider-free, network-free, Judge-free."))}</strong>${esc(Z("Quickstart uses four fixed development/smoke cases from"))}<code>tutor-eval-v0.1@0.1</code>${esc(Z(". It is not the canonical scoring cohort, produces no official benchmark score, and is not leaderboard eligible."))}`)}</p>
      <p class="dc-more"><a href="../run/index.html">${bi("Four more ways to run it", "另外四种运行方式")}</a></p>
    </div>
  </section>

  <section class="wrap dc-sec" id="evidence-boundaries" aria-labelledby="evidence-title">
    <h2 id="evidence-title">${biE("Read the evidence carefully.")}</h2>
    <div>
      ${biPE("p", "jx-p", "These distinctions keep a useful development surface from making claims the repository does not support.")}
      <div class="dc-neq">
        ${BOUNDS.map(([h, p]) => { const [a, b] = h.split(" ≠ "); const [za, zb] = Z(h).split(/\s*≠\s*/); return `<article><h3>${bi(`${esc(a)} <i>≠</i> ${esc(b)}`, `${esc(za)} <i>≠</i> ${esc(zb ?? "")}`)}</h3>${biPE("p", "", p)}</article>`; }).join("\n        ")}
      </div>
      <dl class="dc-facts" id="overview">
        <div><dt>${biE("Canonical snapshot")}</dt><dd><code>${esc(DATASET)}</code></dd></div>
        <div><dt>${biE("Public cases")}</dt><dd>${benchmark.dataset.caseCount}</dd></div>
        <div><dt>${biE("Score dimensions")}</dt><dd>${bi(esc(dims.join(", ")), esc(dims.map((d) => Zor(d, DIM_ZH[d] ?? d)).join("、")))}</dd></div>
      </dl>
      <p class="dc-more"><a href="../methodology/index.html">${biE("Read methodology")}</a></p>
    </div>
  </section>

  <section class="wrap dc-sec" id="governance" aria-labelledby="governance-title">
    <h2 id="governance-title">${biE("Defined boundaries for an open repository.")}</h2>
    <div>
      ${biPE("p", "jx-p", "Software, authored benchmark content, and the TutorBench name have deliberately separate scopes. Contributions can propose software, cases, rubrics, methodology, documentation, adapters, website changes, and calibration/audit infrastructure.")}
      <dl class="dc-lic">
        ${LIC.map(([k, v, l, h]) => `<div><dt>${biE(k)}</dt><dd><b>${biE(v, N(v))}</b><a class="text-link" href="${h}" rel="noreferrer">${biE(l)} ${OUT_ARROW}</a></dd></div>`).join("\n        ")}
      </dl>
      <p class="dc-status-note">${bi(`<strong>Community status:</strong> public participation information is available; public applications, reviewer intake, and a real Community Review campaign have not started.`, `<strong>${esc(Z("Community status:"))}</strong>${esc(Z("public participation information is available; public applications, reviewer intake, and a real Community Review campaign have not started."))}`)}</p>
      ${biPE("p", "dc-status-note", "The Security Policy does not enable GitHub Private Vulnerability Reporting and does not invent a private reporting address.")}
      <p class="dc-more" id="next-steps"><a href="${repo("CONTRIBUTING.md")}" rel="noreferrer">${biE("Contributing")}</a><a href="${repo("docs/licensing.md")}" rel="noreferrer">${biE("Licensing scope")}</a><a href="${repo("SECURITY.md")}" rel="noreferrer">${biE("Security Policy")}</a><a href="../community/index.html">${biE("Community status")}</a></p>
    </div>
  </section>
</main>`;
  return frame({ prefix: "../", title: "TutorBench Documentation — Teachometry", titleZh: Z("TutorBench Documentation — Teachometry"), description: "Repository documentation for TutorBench setup, benchmark contracts, execution workflows, evidence boundaries, and governance.", body, current: "docs", css: ["journal.css", "run.css"], scripts: ["run.js"] });
}

const out = (rel, html) => { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); };
out("run/index.html", runPage());
out("docs/index.html", docsPage());
if (globalThis.__zmiss?.size) process.stdout.write(`missing zh:\n  ${[...globalThis.__zmiss].join("\n  ")}\n`);
process.stdout.write("run + docs: two pages\n");
