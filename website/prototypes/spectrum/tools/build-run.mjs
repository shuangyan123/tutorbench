// Builds the Run and Docs pages of the Spectrum prototype (run/index.html, docs/index.html), in English
// and 简体中文 on one page. The copy mirrors renderRunPage and renderDocsPage in src/site/pages/developer.ts:
// every English string is looked up in the live SITE_ZH_CN_COPY, so a string that drifts from the live
// page fails the build. Commands stay exactly as the live page prints them. The dataset label, case
// count and the four case IDs come from the public artifacts, as on the live pages.
// The tabs, copy buttons, search and filters are driven by run.js, a port of the live site.js handlers.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-run.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, Z, Zor, bi, biE, biP, biPE, frame, fromRepo } from "./site-kit.mjs";

const { DOC_COUNT_TEMPLATES, formatCurrentDataset, formatCanonicalCases } = await fromRepo("dist/src/site/public-localization-formatters.js");
const { publicEvidenceCopy } = await fromRepo("dist/src/site/public-localization.js");
const benchmark = JSON.parse(readFileSync(join(REPO, "website/dist/public-data/benchmark.json"), "utf8"));
const cases = JSON.parse(readFileSync(join(REPO, "website/dist/public-data/cases.json"), "utf8"));
const GITHUB = "https://github.com/shuangyan123/tutorbench";
const repo = (path) => `${GITHUB}/blob/main/${path}`;
const DATASET = `${benchmark.dataset.id}@${benchmark.dataset.version}`;
const ALL_CASES = cases.cases;
const TUBES = ALL_CASES.slice(0, 4);   // the four the cover's labels name, in the order they stand
/** four students, each in the page's language */
const STUDENTS = ALL_CASES.filter((c) => (c.locale ?? "en") !== "zh-CN").slice(0, 4).map((en) => ({ en, zh: ALL_CASES.find((c) => (c.locale ?? "en") === "zh-CN" && c.crossLocaleGroupId === en.crossLocaleGroupId) }));
const caseHref = (id) => `../data/cases/${encodeURIComponent(id)}/index.html`;

const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
const OUT_ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>`;
const CROSS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`;
const SEARCH = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4L14 14"/></svg>`;
/** a pair of strings for one attribute, swapped by run.js when the language changes */
const attr2 = (name, en, zh = Z(en)) => `${name}="${esc(en)}" data-${name}-en="${esc(en)}" data-${name}-zh="${esc(zh)}"`;
/** two live fragments shown as one phrase (the live page breaks them with <br>) */
const lines = (parts, zhJoin = "") => bi(parts.map(esc).join("<br>"), parts.map((p) => esc(Z(p))).join(zhJoin || "<br>"));

/* ------------------------------------------------------------------ Run */

const COVER = {
  file: "tubes.webp",
  alt: [`Four glass test tubes of clear water stand in an aluminium rack on white paper, lit by one low lamp so their long shadows fall toward the camera. Each tube carries a paper label: 01 to 04, a public case ID, and the dataset ${DATASET}.`,
    `四支盛着清水的玻璃试管立在铝制试管架上，下面是白纸；一盏低处的灯把长长的影子投向镜头。每支试管贴着纸标签：编号 01 到 04、一个公开案例 ID，以及数据集 ${DATASET}。`],
};

// each way to run is a sheet of steps: what the step does, then what to type (copied one step at a time)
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
    summary: "Run the repository-only, finding-first Tutor Health workflow against an HTTP Tutor.",
    steps: [["Point it at your Tutor’s address", "填上你的 Tutor 的地址", ["node dist/src/cli/tutorbench.js health \\", "  --http https://partner.example.com/respond \\", "  --suite productive-struggle-intervention-v0.1 \\", "  --tutor-provider partner \\", "  --tutor-model production \\", "  --prompt-version v17 \\", "  --output artifacts/partner-pilot"]]],
    facts: ["Writes evaluation.json, health-report.json, and health-report.txt", "Records Tutor provider, model/config, and prompt version provenance", ["Reports a health score, what it covers, whether the version may ship (Release Gate), what went wrong and what to retest", "给出健康分、覆盖范围、这个版本能不能发布（Release Gate）、发现的问题和要复测的地方"], ["Without a Judge, a verdict stays open (UNRESOLVED) and the evidence is marked incomplete", "没有 Judge 时，判决保持未定（UNRESOLVED），并标明证据不完整"]],
    note: "The current 13-scenario suite is an authored synthetic design artifact with partial health-dimension coverage; it is not a validated general tutor-quality or learner-outcome measure.",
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
    summary: "Run the repository example, then send TutorTurnInput to POST /respond.",
    steps: [
      ["Start the example Tutor", "启动示例 Tutor", ["python examples/http-python-tutor/server.py"]],
      ["In another window, send it three cases", "另开一个窗口，发给它三个案例", ["tutorbench run --http http://127.0.0.1:8000/respond --limit 3"]],
    ],
    facts: ["TutorTurnInput JSON in; { text, metrics? } JSON out", "Default request timeout is 30 seconds", "External requests are not retried automatically", "Product Tutor evidence remains separate from canonical model evidence"],
    note: "The adapter evaluates the Tutor response at the edge; evaluator-only evidence stays inside TutorBench.",
  },
  {
    id: "advanced", label: "Advanced",
    title: ["Collect, freeze, evaluate", "先收集，再冻结，最后评测"],
    summary: "Collect Product Tutor or canonical model responses, then evaluate a frozen corpus offline.",
    steps: [
      ["Collect a product Tutor’s answers", "收集产品 Tutor 的回答", ["tutorbench collect --http http://127.0.0.1:8000/respond --provider <provider> --model <actual-model-id> --prompt-version product-config-v3 --provenance external --limit 3 --output artifacts/product/product.json"]],
      ["Collect a model’s answers", "收集模型的回答", ["tutorbench collect-model --http http://127.0.0.1:9000/generate --provider <provider> --model <actual-model-id> --limit 3 --output artifacts/real-model/model.json"]],
      ["Evaluate what was collected", "评测收集到的回答", ["tutorbench evaluate --corpus artifacts/real-model/model.json"]],
      ["Export the semantic and canonical packets", "导出语义包与标准包", ["npm run tutor:export-execution -- -- --case fraction-misconception-001", "npm run tutor:export-cases"]],
      ["Validate and replay a frozen corpus", "校验并重放冻结语料", ["npm run tutor:corpus:validate -- -- --corpus path/to/corpus.json", "npm run benchmark:corpus -- -- --corpus path/to/corpus.json"]],
      ["Try the OpenAI Judge without a network", "不联网试跑 OpenAI 评审", ["npm run judge:openai -- -- --dry-run"]],
      ["Judge part of a frozen corpus with DeepSeek", "用 DeepSeek 评审一部分冻结语料", ["node dist/src/cli/tutorbench.js evaluate \\", "  --corpus artifacts/real-model/baseline.json \\", "  --limit 1 \\", "  --judge-deepseek"]],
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
const pairOf = (v) => (Array.isArray(v) ? biE(v[0], v[1]) : biE(v));
const pairP = (tag, cls, v) => (Array.isArray(v) ? biPE(tag, cls, v[0], v[1]) : biPE(tag, cls, v));
function releaseBoundary() {
  return `<p class="rn-channel" data-release-channel-boundary>${bi(
    `Current workflows use the Node 24 repository source. Published npm 0.1.0 requires Node 22 and includes Quickstart, but has no Tutor Health CLI or API. <a class="text-link" href="${repo("docs/release.md")}#installation-channels" rel="noreferrer">Check release channels and API boundaries ${OUT_ARROW}</a>`,
    `当前工作流使用 Node 24 的仓库源码。已发布 npm 0.1.0 要求 Node 22，包含 Quickstart，但没有 Tutor Health CLI 或 API。<a class="text-link" href="${repo("docs/release.md")}#installation-channels" rel="noreferrer">查看发行渠道与 API 边界 ${OUT_ARROW}</a>`)}</p>`;
}

const COPY = `<span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>${esc(Z("Copy"))}</span>`;
function printed() {
  return `<figure class="rn-out" aria-labelledby="run-out-title">
          <figcaption id="run-out-title">${bi("What it prints", "跑完会看到")}</figcaption>
<pre tabindex="0"><code>${RESULTS.map(([, st, id, rest]) => `<b class="${st.toLowerCase()}">${st}</b>  ${esc(id)}\n      ${esc(rest)}`).join("\n")}\n\n${SUMMARY.map(esc).join("\n")}</code></pre>
          ${biP("p", "", "One of the four answers is weak on purpose, so you can see what a failure looks like.", "四个回答里有一个是故意写差的，让你看到不通过是什么样。")}
        </figure>`;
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
function panel(p, i) {
  const pkg = p.id === "quickstart" ? `
        <details class="cf-file rn-pkg" id="published-quickstart">
          <summary><h2>${bi("The npm package", "npm 包")}</h2><span>${biE("Published 0.1.0 · Node 22")}</span></summary>
          ${biPE("p", "", "Historical CLI with Quickstart; Tutor Health requires the Node 24 repository.")}
          <pre tabindex="0"><code>npm install tutor-benchmark@0.1.0\nnpx --no-install tutorbench quickstart</code></pre>
        </details>` : "";
  const all = p.steps.length > 1 ? `<button class="rn-all" type="button" data-copy-run="all"><span class="en" data-copy-label>Copy every step</span><span class="zh" lang="zh-CN" data-copy-label>复制全部步骤</span></button>` : "";
  return `<section class="rn-panel" data-run-panel="${p.id}" role="tabpanel" id="run-panel-${p.id}" aria-labelledby="run-tab-${p.id}"${i === 0 ? "" : " hidden"}>
        <div class="rn-paper">
          <ol>${p.steps.map(([en, zh, rows], k) => `<li><b class="rn-no" aria-hidden="true">${k + 1}</b><div><p>${bi(en, zh)}</p><pre tabindex="0"><code>${rows.map(esc).join("\n")}</code></pre></div><button type="button" data-copy-run ${attr2("aria-label", `Copy step ${k + 1}: ${en}`, `复制第 ${k + 1} 步：${zh}`)}>${COPY}</button></li>`).join("")}</ol>
          ${all}
        </div>
        <div class="rn-say">
          <h3>${bi(...p.title)}</h3>
          ${pairP("p", "", p.summary)}
          ${p.facts.length ? `<ul>${p.facts.map((f) => `<li>${pairOf(f)}</li>`).join("")}</ul>` : ""}
          ${pairP("p", "rn-note", p.note)}
          <p class="rn-guide"><a class="text-link" href="${repo(GUIDE[p.id])}" rel="noreferrer">${bi("Read the full guide", "读完整说明")} ${OUT_ARROW}</a></p>
        </div>${p.id === "quickstart" ? printed() : ""}${pkg}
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
      <p class="visually-hidden" role="status" data-run-said></p>
    </div>`;
}

const STEPS = [
  ["Install", "Choose Node 24 repository source or the historical Node 22 package."],
  ["Run", "Start with Quickstart; Tutor Health requires the repository build."],
  ["Inspect", "Inspect findings, evidence, coverage, and versioned artifacts before the next Tutor change."],
];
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
const NEXT_RUN = [
  ["Observatory", "Read a run's files as an atlas, in your browser.", "../observatory/index.html"],
  ["Documentation", "Setup, configuration, and usage guides.", "../docs/index.html"],
  ["Methodology", "Learn how we evaluate tutoring behavior.", "../methodology/index.html"],
  ["Results", "See benchmark results and analysis.", "../leaderboard/index.html"],
  ["Cases", "Browse and explore the evaluation scenarios.", "../data/cases/index.html"],
];

function runPage() {
  const body = `<main id="main" class="rn">
  <header class="essay-head rn-head">
    <div class="wrap essay-grid">
      <div>
        <p class="essay-meta kicker"><span class="issue">${biE("Run · Get started")}</span><span class="rule" aria-hidden="true"></span><span class="nocase">Node 24 · ${esc(DATASET)}</span></p>
        <h1 class="essay-title" id="run-title">${bi("From research questions to <em>reproducible runs.</em>", `从研究问题<wbr>走向<wbr><em>${esc(Z("reproducible runs."))}</em>`)}</h1>
        ${biPE("p", "rn-lede", "Run TutorBench locally, then connect an external Tutor to the Tutor Health workflow to diagnose concrete teaching failures in authored real-world scenarios. The canonical benchmark and frozen-evidence paths remain available as the underlying reproducibility layer.")}
        <p class="cx-actions"><a class="cta cta-ink" href="#quickstart">${biE("Run locally now")} ${ARROW}</a><a class="cta cta-line" href="../docs/index.html">${biE("View the documentation")}</a></p>
      </div>
      <figure class="cover-plate rn-tubes">
        <div class="rn-rack">
          <img fetchpriority="high" src="../assets/run/${COVER.file}" alt="${esc(COVER.alt[0])}" width="900" height="1100" data-alt-en="${esc(COVER.alt[0])}" data-alt-zh="${esc(COVER.alt[1])}">
          ${TUBES.map((c, i) => `<a href="${caseHref(c.id)}" style="--i:${i}" lang="${(c.locale ?? "en") === "zh-CN" ? "zh-CN" : "en"}" data-tube><span>“${esc(c.tutorInput.studentMessage)}”</span></a>`).join("\n          ")}
        </div>
        <figcaption>${bi("Four of the public cases. Choose a tube to meet the student in it.", "四个公开案例。选一支试管，看看里面的学生说了什么。")}</figcaption>
      </figure>
    </div>
  </header>

  <section class="rn-bench" aria-label="${esc("Run workflows")}">
    <div class="wrap">
      ${console_()}
      ${releaseBoundary()}
    </div>
  </section>

  <section class="wrap rn-flow" aria-labelledby="run-flow-title">
    <div class="rn-sec-l"><p class="kicker" id="run-flow-title">${biE("How to run")}</p><p class="rn-flow-note">${bi(`${esc("Traceable runs.")}<br><em>${esc("For better research.")}</em>`, `${esc(Z("Traceable runs."))}<br><em>${esc(Z("For better research."))}</em>`)}</p></div>
    <ol class="rn-steps">
      ${STEPS.map(([t, c], i) => `<li><span class="rn-step-n">${i + 1}</span><h3>${biE(t)}</h3>${biPE("p", "", c)}</li>`).join("\n      ")}
    </ol>
  </section>

  <section class="wrap rn-cap" id="run-capabilities" aria-labelledby="run-capabilities-title">
    <div class="rn-cap-main">
      <p class="kicker">${biE("Execution boundaries")}</p>
      <h2 id="run-capabilities-title" class="jx-h2">${biE("What can you run now?")}</h2>
      ${biPE("p", "jx-p", "Different workflows serve different purposes. Here is what is available, what requires additional components, and what remains outside the current public scope.")}
      <table class="rn-table">
        <thead><tr><td></td>${CAPS.map(([, , , , , [en, zh]]) => `<th scope="col">${bi(en, zh)}</th>`).join("")}</tr></thead>
        <tbody>${CAPS.map(([tone, , items], col) => items.map((it) => `<tr class="rn-${tone}"><th scope="row">${biE(it)}</th>${CAPS.map((c, k) => (k === col ? `<td class="on"><i aria-hidden="true"></i><span class="visually-hidden">${bi("yes", "是")}</span></td>` : "<td></td>")).join("")}</tr>`).join("")).join("")}</tbody>
      </table>
      <p class="jx-links">${CAPS.map(([, , , link, href]) => `<a href="${href}">${biE(link)}</a>`).join("")}</p>
    </div>
    <aside class="rn-principle" aria-labelledby="run-principle-title">
      <p class="kicker">${biE("Our principle")}</p>
      <blockquote id="run-principle-title">${bi("“Not just outputs, but evidence you can trust.”", esc(Z("“Not just outputs,") + Z("but evidence you") + Z("can trust.”")))}</blockquote>
      ${biPE("p", "", "We design TutorBench so benchmark conditions, evaluator boundaries, and artifacts can be inspected and reproduced. When evidence is unavailable, the system should fail closed rather than silently invent a valid score.")}
      <a class="text-link" href="../methodology/index.html">${biE("Read our methodology")} ${ARROW}</a>
    </aside>
  </section>

  <section class="rn-repro" aria-labelledby="run-repro-title">
    <div class="wrap rn-repro-in">
      <div class="rn-check">
        <p class="kicker">${biE("Make the run legible")}</p>
        <h2 id="run-repro-title" class="jx-h2">${biE("Reproducibility checklist")}</h2>
        ${biPE("p", "jx-p", "Record the following information with your results to make them easy to verify, replay, and compare.")}
        <ul class="rn-form" data-run-form>
          ${CHECKLIST.map(([t, d]) => `<li><label><input type="checkbox" data-en="${esc(t)}" data-zh="${esc(Z(t))}"><span><b>${biE(t)}</b><small>${pairOf(d)}</small></span></label></li>`).join("\n          ")}
        </ul>
        <button class="rn-all" type="button" data-copy-form hidden><span class="en" data-copy-label>Copy as a run record</span><span class="zh" lang="zh-CN" data-copy-label>复制成运行记录</span></button>
      </div>
      <figure class="rn-artifact" aria-labelledby="run-artifact-title">
        <div class="rn-sheet">
          <p class="rn-sheet-label">${esc(DATASET)}</p>
          <h3 id="run-artifact-title">${lines(["Structured cases", "for transparent evaluation."], "")}</h3>
          <ul>${STUDENTS.map(({ en, zh }) => `<li><a class="en" href="${caseHref(en.id)}">“${esc(en.tutorInput.studentMessage)}”</a><a class="zh" lang="zh-CN" href="${caseHref(zh.id)}">“${esc(zh.tutorInput.studentMessage)}”</a></li>`).join("")}</ul>
        </div>
        <figcaption>${bi("Same cases.<br>Different Tutors.<br><em>Comparable evidence.</em>", `${esc(Z("Same cases."))}<br>${esc(Z("Different Tutors."))}<br><em>${esc(Z("Comparable evidence."))}</em>`)}</figcaption>
      </figure>
    </div>
  </section>

  <nav class="wrap rn-next" aria-labelledby="run-next-title">
    <div class="rn-sec-l"><p class="kicker">${biE("Go deeper")}</p><h2 id="run-next-title" class="jx-h2">${biE("Next steps")}</h2>${biPE("p", "rn-next-sub", "Explore related resources to go deeper.")}</div>
    <ul>
      ${NEXT_RUN.map(([t, s, h]) => `<li><a href="${h}"><b>${biE(t)}</b>${biPE("span", "", s)}${ARROW}</a></li>`).join("\n      ")}
    </ul>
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

function codeBlock(label, rows) {
  return `<div class="term dc-term"><div class="term-bar"><span></span><span></span><span></span><p>${esc(label)}</p><span class="dc-lang">bash</span><button class="rn-copy" type="button" data-copy-code ${attr2("aria-label", `Copy the ${label} commands`, `复制 ${label} 的命令`)}><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>${esc(Z("Copy"))}</span></button></div>
<pre tabindex="0"><code>${rows.map(esc).join("\n")}</code></pre></div>`;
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
    <figure class="dc-band"><img fetchpriority="high" src="../assets/run/tracing.webp" srcset="../assets/run/tracing-900.webp 900w, ../assets/run/tracing.webp 1600w" sizes="100vw" alt="A sheet of vellum over the printed TutorBench Quickstart. Pencil brackets mark its parts, numbered 1 to 3 down the margin, and a teal pencil rests across the page." data-alt-en="A sheet of vellum over the printed TutorBench Quickstart. Pencil brackets mark its parts, numbered 1 to 3 down the margin, and a teal pencil rests across the page." data-alt-zh="一张硫酸纸蒙在印好的 TutorBench Quickstart 上。铅笔括出它的几个部分，页边从上到下标着 1 到 3，一支青绿色铅笔横放在纸上。" width="1600" height="560"></figure>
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
    <p class="dc-empty" data-doc-empty role="status" hidden>${biE("No documentation matches this search and category.")}</p>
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
