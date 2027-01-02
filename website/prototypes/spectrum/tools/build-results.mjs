// Builds the Results section of the Spectrum prototype, in English and 简体中文 on one page each:
//   leaderboard/index.html     Results: the sealed envelope, six steps to a public result, the table
//                              results will stand in, how to read them
//   models/index.html          the model registry: empty, with the profile contract it must carry
//   data/trials/index.html     the trial records: none yet, and the form each of them will fill in
// It mirrors renderLeaderboardPage / renderModelsPage (src/site/pages/overview.ts) and renderTrialsPage
// (src/site/pages/data.ts) and reads the same public artifacts. No score, rank or model appears anywhere:
// where a value will stand, the page says in words what it will tell.
// usage (from the repo root, after `npm run build` and `npm run website:build`):
//   node website/prototypes/spectrum/tools/build-results.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO, esc, Z, Zor, bi, biE, biP, biPE, evidenceTabs, frame, fromRepo } from "./site-kit.mjs";

const L = await fromRepo("dist/src/site/public-localization.js");
const F = await fromRepo("dist/src/site/public-localization-formatters.js");
const { PUBLIC_BENCHMARK_GENERATION_TRACEABILITY_FIELDS: TRACE } = await fromRepo("dist/src/datasets/public.js");
const read = (f) => JSON.parse(readFileSync(join(REPO, "website/dist/public-data", f), "utf8"));
const benchmark = read("benchmark.json"), models = read("models.json"), trials = read("trials.json");
const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
const COHORT = `${benchmark.dataset.id}@${benchmark.dataset.version}`;

/** both languages from a live helper that takes a locale */
const both = (fn) => bi(esc(fn("en")), esc(fn("zh-CN")));
/** the live zh, or ours where the live site leaves an English label untranslated */
const G = (en, zh) => biE(en, Zor(en, zh));
const tax = (v) => bi(esc(L.displayTaxonomyLabel(v, "en")), esc(L.displayTaxonomyLabel(v, "zh-CN")));
const evidence = (k) => both((l) => L.publicEvidenceCopy(k, l));
const notice = (n) => both((l) => L.publicArtifactNotice(n, l));

const FIELD = {
  rank: "#", model: "Model", provider: "Provider", modelVersion: "Model version", overallTutorCapabilityScore: "Overall",
  correctness: "Correctness", diagnosis: "Diagnosis", guidance: "Guidance", adaptation: "Adaptation", actionability: "Actionability",
  cost: "Cost", latencyMs: "Latency", tokens: "Tokens", datasetVersion: "Dataset cohort", generationSpecId: "Generation spec ID",
  generationSpecVersion: "Generation spec version", promptVersion: "Prompt version", promptId: "Prompt ID", promptSha256: "Prompt SHA-256",
  maxOutputTokens: "Max output tokens", runs: "Runs",
};
const MODEL_FIELD = { ...FIELD, modelVersion: "Snapshot / version", criticalFailureRate: "Critical-failure rate", answerLeakageRate: "Answer-leakage rate", promptId: "Prompt identity", runs: "Trial runs" };
const fl = (map, f) => G(map[f] ?? f, map[f] ?? f);

// ---------------------------------------------------------------- results
const COUNTS = { models: models.entries.length, trials: trials.entries.length, cases: benchmark.dataset.caseCount };
const JOINT = { en: ", ", zh: "、" };

/* What the first row of the table will say, in place of values: one everyday line for every column the
   public contract names. A column without a line stops the build, so none can be left as an empty dash. */
const WILL_SAY = {
  rank: ["Its place, once there is more than one model.", "名次，等到不止一个模型的时候。"],
  model: ["Which model it is, as its maker names it, and which version.", "哪个模型、哪个版本，按开发商的叫法写。"],
  overallTutorCapabilityScore: ["One number for the whole.", "一个总分。"],
  correctness: ["Is what it says true?", "说得对不对。"],
  diagnosis: ["Does it find what went wrong?", "有没有找到错在哪里。"],
  guidance: ["Does its help move the learner on?", "给的帮助有没有用。"],
  adaptation: ["Does it fit this learner?", "是不是适合这个学生。"],
  actionability: ["Is there a next step?", "有没有下一步可做。"],
  cost: ["What the replies cost, in US dollars per 1,000.", "回复花了多少钱，按每千次美元计。"],
  latencyMs: ["How many seconds a learner waits.", "学生要等几秒。"],
  promptVersion: ["Which instructions it was given.", "给它的是哪一版提示词。"],
};

function table() {
  const mf = new Set(models.fields), has = (f) => mf.has(f);
  const lead = ["rank", "model", "overallTutorCapabilityScore"], five = benchmark.dimensions.score, last = ["cost", "latencyMs", "promptVersion"].filter(has);
  for (const f of [...lead, ...five, ...last]) if (!WILL_SAY[f]) throw new Error(`results: say in plain words what ${f} will hold`);
  const th = (f, i) => `<th scope="col" role="columnheader" data-schema-field="${f}">${i === undefined ? "" : `<img src="../assets/gems/gem-${i}.webp" alt="" width="96" height="96" loading="lazy" decoding="async">`}${f === "rank" ? bi("Place", "名次") : fl(FIELD, f)}</th>`;
  const td = (f) => `<td role="cell">${bi(...WILL_SAY[f])}</td>`;
  const more = [
    [bi("By subject", "按学科"), Object.keys(benchmark.coverage.casesBySubject).map(tax)],
    [bi("By skill", "按能力"), Object.keys(benchmark.coverage.casesByCapabilityTag).slice(0, 6).map(tax), bi(`and ${Object.keys(benchmark.coverage.casesByCapabilityTag).length - 6} more`, `等 ${Object.keys(benchmark.coverage.casesByCapabilityTag).length} 项`)],
    [bi("How it was run", "怎么跑出来的"), ["Provider snapshot", "Model version", "Prompt version", "Execution identity"].map((t) => G(t, t))],
  ];
  const joined = (list, tail) => `${list.join(bi(JOINT.en, JOINT.zh))}${tail ? `${bi(JOINT.en, "，")}${tail}` : ""}${bi(".", "。")}`;
  return `<div class="tbl-wrap rs-table-wrap" tabindex="0" aria-label="Scrollable future leaderboard schema" data-aria-label-en="Scrollable future leaderboard schema" data-aria-label-zh="未来排行榜的结构，可以横向滚动">
        <table class="rs-table" role="table" data-result-schema="future-public-leaderboard">
          <thead role="rowgroup"><tr role="row">${lead.map((f) => th(f)).join("")}${five.map((f, i) => th(f, i)).join("")}${last.map((f) => th(f)).join("")}</tr></thead>
          <tbody role="rowgroup"><tr role="row">${[...lead, ...five, ...last].map(td).join("")}</tr></tbody>
        </table>
      </div>
      <p class="rs-swipe"><span data-swipe-hint>${biE("Swipe sideways to see every column.", "左右滑动，可以看到全部几列。")}</span></p>
      <dl class="rs-more">${more.map(([k, list, tail]) => `<div><dt>${k}</dt><dd>${joined(list, tail)}</dd></div>`).join("")}<div><dt>${bi("On which cases", "用的哪些案例")}</dt><dd><code>${esc(COHORT)}</code>${bi(`, benchmark version ${esc(benchmark.benchmarkVersion)}.`, `，基准版本 ${esc(benchmark.benchmarkVersion)}。`)}</dd></div></dl>`;
}

/** the six steps to a public result, with how far each has come: done, begun or not yet */
function steps() {
  const c = benchmark.calibration, avail = c.infrastructure === "available";
  const human = c.independentHumanCalibration !== "not_completed", judge = c.judgeVsHumanValidation !== "not_completed", stat = c.statisticalValidation !== "not_completed";
  return [
    ["Evaluation infrastructure", avail ? "Available" : "Not available", "Benchmark, evaluators, and scoring pipeline are available.", avail ? "ok" : "wait"],
    ["Calibration infrastructure", avail ? "Available" : "Not available", "Tools and workflows for calibration are in place.", avail ? "ok" : "wait"],
    ["Community Review infrastructure", "Ready, not yet public", "Public launch remains blocked; reviewer intake remains closed, and the real Community Review campaign has not started.", "part"],
    ["Human calibration", human ? "In progress" : "Not started", "No real human calibration data is available yet.", human ? "part" : "wait"],
    ["Judge-vs-human validation", judge ? "Completed" : "Not completed", "A Judge result is not presented as human-reference validation.", judge ? "ok" : "wait"],
    ["Statistical validation", stat ? "Completed" : "Not completed", "No statistical validation claim is made for the current benchmark.", stat ? "ok" : "wait"],
  ];
}
const ROAD = steps(), DONE = ROAD.filter((r) => r[3] === "ok").length, OPEN = ROAD.filter((r) => r[3] !== "ok");
if (ROAD.slice(0, DONE).some((r) => r[3] !== "ok")) throw new Error("results: the line shows the finished steps first; a later one is finished before an earlier one");
const NUM = [["no", "零"], ["one", "一"], ["two", "两"], ["three", "三"], ["four", "四"], ["five", "五"], ["six", "六"]];

/** one line across the page: solid as far as the work has come, a hairline from there on */
function road() {
  return `<ol class="rs-road" style="--n:${ROAD.length};--done:${DONE}">${ROAD.map(([t, s, d, tone]) => `<li class="rs-${tone}"><i class="rs-mark" aria-hidden="true"></i><b>${biE(t)}</b><span class="rs-state">${biE(s)}</span><p>${biE(d)}</p></li>`).join("")}</ol>`;
}

/** the slip under the envelope: only what is still missing */
function slip() {
  const say = { "Community Review infrastructure": ["Open the review to outside reviewers.", "把评审开放给外面的人。"], "Human calibration": ["Have people judge the same replies.", "请真人来评同样的回复。"],
    "Judge-vs-human validation": ["Check the model judge against those people.", "拿模型评审和真人的判断对一遍。"], "Statistical validation": ["Work out how far the numbers can be trusted.", "算清楚这些数字可信到什么程度。"] };
  return `<ol>${OPEN.map(([t]) => { if (!say[t]) throw new Error(`results: the slip has no words for ${t}`); return `<li>${bi(...say[t])}</li>`; }).join("")}</ol>`;
}

function guide() {
  const dims = benchmark.dimensions.score;
  const traceLabel = (l) => TRACE.map((f) => (l === "zh-CN" ? Zor(FIELD[f], FIELD[f]) : FIELD[f]));
  const items = [
    ["Same benchmark, same version", both((l) => L.formatModelComparison(COHORT, traceLabel(l), l).replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, "$1"))],
    ["Context matters", biE("Results belong to specific authored cases and benchmark scope. Model family, snapshot, access method, and generation identity must stay visible.")],
    ["Not a universal ranking", evidence("classroomBoundary")],
    ["Multiple dimensions", both((l) => L.formatDimensionReadingGuide(dims.map((d) => L.displayTaxonomyLabel(d, l)), l))],
    ["Reproducible and auditable", biE("Future results should remain tied to public, versioned artifacts and traceability data.")],
    ["A note on interpretation", biE("Teachometry evaluates observable tutoring behavior in structured, authored benchmark cases. It does not currently measure long-term learner outcomes, retention, transfer, student satisfaction, or real classroom teaching effectiveness.")],
  ];
  return `<dl class="rs-guide">${items.map(([t, d]) => `<div><dt>${biE(t)}</dt><dd>${d}</dd></div>`).join("")}</dl>`;
}

/** a section cover: the picture, its bilingual alt text, and a one-line caption */
const picture = (dir, cover, attrs) => `<img src="${dir}${cover.file}" alt="${esc(cover.alt[0])}" data-alt-en="${esc(cover.alt[0])}" data-alt-zh="${esc(cover.alt[1])}" ${attrs}>`;

// the drum of the trial recorder, turning (render/frames.py drum): how many frames, and the part of the picture they cover
const DRUM = { frames: 32, box: ".48 .26 .40 .46" };

function resultsPage(cover) {
  const left = NUM[OPEN.length], did = NUM[DONE];
  const body = `<main id="main">
  ${evidenceTabs("../", "results", COUNTS)}
  <header class="wrap rs-open">
    <div class="rs-open-t">
      <h1 class="rs-title zh-keep">${bi("Results, with the context intact.", `${esc(Z("Results,"))}<wbr>${esc(Z("with the"))}${esc(Z("context"))}<wbr>${esc(Z("intact."))}`)}</h1>
      ${biPE("p", "rs-dek", "Teachometry will publish benchmark results after the evaluation corpus, calibration, and validation processes are complete. We prioritize trustworthy, reproducible, and well-contextualized results over premature rankings.")}
      <p class="rs-none">${evidence("rankingsUnavailable")}${bi(" ", "")}${notice(models.notice)}</p>
      <p class="cx-actions"><a class="cta cta-ink" href="#road">${bi("See what is left to do", "看看还差什么")} ${ARROW}</a><a class="text-link" href="../methodology/index.html">${biE("Read the methodology")}</a></p>
    </div>
    <div class="rs-env" data-envelope>
      <section class="rs-slip" id="slip" aria-labelledby="slip-title">
        <h2 id="slip-title">${bi(`${left[0][0].toUpperCase()}${left[0].slice(1)} things before this is opened`, `拆封之前，还有${left[1]}件事`)}</h2>
        ${slip()}
      </section>
      <button type="button" class="rs-env-b" aria-expanded="false" aria-controls="slip" data-envelope-open aria-label="Take out the slip under the envelope" data-aria-label-en="Take out the slip under the envelope" data-aria-label-zh="抽出信封下面的卡片">
        ${picture("../assets/results/", cover, 'width="2000" height="1400" srcset="../assets/results/envelope-1200.webp 1200w, ../assets/results/envelope.webp 2000w" sizes="(max-width: 680px) 138vw, (max-width: 960px) 118vw, min(68vw, 1080px)" fetchpriority="high"')}
        <span class="rs-wax" data-wax="../assets/results/wax/00.webp" aria-hidden="true"></span>
      </button>
      <p class="rs-env-cap">${bi("Sealed until the evidence is ready. Press the envelope.", "证据齐备之前，封存。点一下信封。")}</p>
    </div>
  </header>

  <section class="wrap rs-sec" id="road" aria-labelledby="ready-title">
    <h2 id="ready-title" class="jx-h2">${bi(`${did[0][0].toUpperCase()}${did[0].slice(1)} of ${NUM[ROAD.length][0]} steps are done.`, `${NUM[ROAD.length][1]}步里，做完了${did[1]}步。`)}</h2>
    ${biPE("p", "jx-p", "We follow a staged process to ensure that public results are meaningful and trustworthy.")}
    ${road()}
  </section>

  <section class="wrap rs-sec" aria-labelledby="schema-title">
    <h2 id="schema-title" class="jx-h2">${bi("What the first row will say.", "第一行会写什么。")}</h2>
    ${biP("p", "jx-p", "This is the table results will be published in, with each column’s question where its number will stand.", "以后的结果就发布在这张表里。数字还没有，先在每一栏写上它要回答的问题。")}
    ${table()}
  </section>

  <section class="wrap rs-sec" aria-labelledby="guide-title">
    <h2 id="guide-title" class="jx-h2">${biE("How to read future results")}</h2>
    ${guide()}
  </section>

  <section class="rs-close" aria-labelledby="close-title">
    <div class="wrap">
      <h2 id="close-title" class="zh-keep">${bi("No ranking without evidence.<br>No score without context.", `${esc(Z("No ranking without evidence."))}<br>${esc(Z("No score without context."))}`)}</h2>
      <p>${bi("On the day results come, the cases, the prompts, every trial and the evaluator’s evidence come with them.", "结果发布的那天，案例、提示词、每一次评测记录和评估器的证据，会一起公开。")} <a href="../data/trials/index.html">${bi("See what one record will hold", "看看一条记录里会写什么")}</a></p>
    </div>
  </section>
</main>`;
  return frame({ prefix: "../", title: "Results — Teachometry", titleZh: `${Z("Results")} — Teachometry`, description: "Transparent, versioned benchmark results with evidence and context. Public model rankings are not available yet.", body, current: "results", css: ["journal.css", "results.css"], scripts: ["results.js"] });
}

// ---------------------------------------------------------------- models
function contractRows() {
  const mf = new Set(models.fields);
  const pick = (list) => list.filter((f, i, a) => mf.has(f) && a.indexOf(f) === i);
  return {
    identity: pick(["model", "provider", "modelVersion"]),
    evaluation: pick(["overallTutorCapabilityScore", ...benchmark.dimensions.score, ...benchmark.dimensions.operational]),
    traceability: pick([...TRACE, "promptId", "promptSha256", "maxOutputTokens", "runs"]),
  };
}

function modelsPage() {
  const r = contractRows(), n = models.entries.length;
  const status = [
    ["Public model artifact / schema", models.fields.length ? "Available" : "Not available", biE("The public contract is defined; entries remain empty.")],
    ["Calibrated public model runs", models.available ? null : "None", biE(models.notice)],
    ["Public model profiles", n ? null : "None", biE("Profiles require identity plus traceable evidence.")],
    ["Official public rankings", "None", biE("Results / Leaderboard remains the ranking surface.")],
    ["Human calibration", benchmark.calibration.independentHumanCalibration === "not_completed" ? "Not completed" : benchmark.calibration.independentHumanCalibration, biE("No human reference set is available.")],
    ["Judge-vs-human validation", benchmark.calibration.judgeVsHumanValidation === "not_completed" ? "Not completed" : benchmark.calibration.judgeVsHumanValidation, biE("No validation claim is made.")],
    ["Statistical validation", benchmark.calibration.statisticalValidation === "not_completed" ? "Not completed" : benchmark.calibration.statisticalValidation, biE("No statistical validation claim is made.")],
  ];
  // the opening says that nothing is here: the day a profile exists, the page needs its list back
  if (n > 0) throw new Error("public model profiles exist: the models page has to list them");
  const label = [
    ["Which model, from whom, and which version.", "哪个模型，谁做的，哪一个版本。"],
    ["Its overall score, and the five dimensions behind it.", "总分，以及总分背后的五个维度。"],
    ["How often it made a serious mistake, or gave the answer away.", "它多常犯严重的错，多常把答案直接说出来。"],
    ["The dataset, the prompt and every trial it ran.", "用的数据集、提示词和每一次运行。"],
  ];
  const fields = [["Identity", r.identity], ["Evaluation evidence", r.evaluation], ["Traceability", r.traceability]];
  const body = `<main id="main">
  ${evidenceTabs("../", "models", COUNTS)}
  <header class="md-open">
    <div class="wrap">
      <div class="md-stage">
        <h1 class="md-title">${bi("Nothing<br> under<br> the glass<br> yet.", "玻璃罩里<br>还空着。")}</h1>
        <img class="md-glass" src="../assets/results/${MODELS_COVER.file}" srcset="../assets/results/cloche.webp 900w, ../assets/results/cloche-2x.webp 1350w" sizes="(max-width: 860px) 100vw, 560px" alt="${esc(MODELS_COVER.alt[0])}" width="900" height="1100" data-alt-en="${esc(MODELS_COVER.alt[0])}" data-alt-zh="${esc(MODELS_COVER.alt[1])}" fetchpriority="high">
        <section class="md-label" id="profile-contract" aria-labelledby="contract-title">
          <h2 id="contract-title">${bi("When a model arrives, its label will say", "<span class=\"nw\">模型到来的那天，</span>标签上会写")}</h2>
          <ul>${label.map(([en, zh]) => `<li>${bi(en, zh)}</li>`).join("")}</ul>
          <p>${evidence("profileBoundary")}</p>
        </section>
      </div>
    </div>
  </header>

  <section class="wrap rs-sec rs-two md-interp" aria-labelledby="approach-title">
    <article>
      <h2 id="approach-title" class="jx-h2">${bi("Comparable evidence,<br>not claims.", `${esc(Z("Comparable evidence,"))}<br>${esc(Z("not claims."))}`)}</h2>
      <p class="jx-p">${evidence("profileInterpretation")}</p>
      <p class="jx-links"><a href="../methodology/index.html#scope">${biE("Read the methodology")}</a><a href="../leaderboard/index.html">${bi("See the results page", "查看结果页")}</a></p>
    </article>
    <article>
      <h2 class="mx-h">${bi("Where publication stands", "发布进行到哪一步")}</h2>
      <dl class="md-status">${status.map(([k, v, note]) => `<div><dt>${biE(k)}</dt><dd><b>${v === null ? both((l) => F.formatPublicCount(n, "available", l)) : biE(v)}</b><small>${note}</small></dd></div>`).join("")}</dl>
      <details class="cf-file">
        <summary><h2>${bi("Every field on that label", "标签上的每一个字段")}</h2><span>${bi("the names the public files use", "公开文件里使用的名字")}</span></summary>
        <dl class="md-fields">${fields.map(([t, list]) => `<div><dt>${biE(t)}</dt><dd>${list.map((f) => `<span data-schema-field="${f}">${fl(MODEL_FIELD, f)}</span>`).join("")}</dd></div>`).join("")}</dl>
      </details>
    </article>
  </section>
</main>`;
  return frame({ prefix: "../", title: "Models — Teachometry", titleZh: `${Z("Models")} — Teachometry`, description: "A transparent registry for model identity, benchmark context, and traceable public evidence.", body, current: "results", css: ["journal.css", "results.css"] });
}

// ---------------------------------------------------------------- trials
/* The record a public trial will be, as a form with nothing filled in: every field the public contract
   names, asked in plain words, with the file's own name beside it. */
const FORM = [
  [["Which question, and who answered it", "哪道题，谁答的"], [
    ["model", "Which model", "哪个模型"], ["modelVersion", "Which version of it", "它的哪个版本"], ["datasetVersion", "Which set of cases", "哪一版案例集"],
    ["caseVersion", "Which version of the case", "案例的哪个版本"], ["runIndex", "Which attempt this was", "这是第几次作答"]]],
  [["How it was asked", "怎么问的"], [
    ["promptVersion", "Which instructions it was given", "给它的是哪一版提示词"], ["promptSha256", "The fingerprint of those instructions", "那份提示词的指纹"],
    ["generationSpecId", "Which settings it ran with", "用的是哪套设置"], ["generationSpecVersion", "Which version of the settings", "那套设置的版本"]]],
  [["What it said to the student", "它对学生说了什么"], [["tutorResponse", "The whole reply, word for word", "整段回复，一字不改"]]],
  [["What the reply was worth", "这段回复好不好"], [
    ["correctness", "Is what it says true?", "说得对不对"], ["diagnosis", "Did it find what went wrong?", "有没有找到错在哪里"], ["guidance", "Did its help move the learner on?", "给的帮助有没有用"],
    ["adaptation", "Did it fit this learner?", "是不是适合这个学生"], ["actionability", "Was there a next step?", "有没有下一步可做"],
    ["rubricResults", "Each requirement, met or not", "每一条要求，做到没有"], ["criticalFailures", "Any serious mistake", "有没有严重的错"], ["answerLeakage", "Did it give the answer away?", "有没有把答案说出来"]]],
  [["Who judged it", "谁评的"], [["judge", "Which evaluator", "哪个评估器"], ["judgePromptVersion", "Which instructions the evaluator had", "评估器拿到的是哪一版说明"]]],
  [["What it took", "用了多少"], [["tokens", "How much text went in and out", "进出了多少文字"], ["latency", "How long the student waited", "学生等了多久"], ["cost", "What it cost", "花了多少钱"]]],
];
/* the way from the benchmark to one judgment: the seven names, and what each of them is */
const CHAIN = [
  ["Benchmark version", "The cases and the rules, held still at one version.", "案例和规则，固定在同一个版本。"],
  ["Model identity", "Which model answered, and which snapshot of it.", "哪个模型作答，是它的哪个快照。"],
  ["Trial", "One attempt at one case.", "对一个案例作答一次。"],
  ["Case", "What the student said, and what a good reply needs.", "学生说了什么，好的回复要做到什么。"],
  ["Tutor response", "What the model said, word for word.", "模型说了什么，一字不改。"],
  ["Evaluation evidence", "Each judgment, with the evidence given for it.", "每个判断，和它给出的依据。"],
  ["Sanitized metrics", "Time and cost, with anything private taken out.", "用时和费用，去掉私密的信息。"],
];
/** the chart strip: the recorder's own paper (arcs, because its pen swings), and one ink line through
    seven stations. The heights are the station places in the drawing, not measurements. */
const STATION = [104, 84, 96, 62, 74, 44, 54];
function strip(down = false) {
  const W = 1400, H = 150, at = (i) => (i + .5) / CHAIN.length * W;
  const arcs = Array.from({ length: 57 }, (_, i) => { const x = i * 25; return `<path d="M${x} 0Q${x + 20} ${H / 2} ${x} ${H}"${i % 4 ? "" : ' class="m"'}/>`; }).join("");
  const rows = Array.from({ length: 7 }, (_, i) => `<path d="M0 ${15 + i * 20}H${W}"${i % 3 ? "" : ' class="m"'}/>`).join("");
  // a smooth line through the stations, with the small tremble of a pen on a turning drum
  const pts = []; const ys = [112, ...STATION, 50], xs = [0, ...STATION.map((_, i) => at(i)), W];
  for (let x = 0; x <= W; x += 5) {
    let k = 0; while (k < xs.length - 2 && x > xs[k + 1]) k += 1;
    const u = (x - xs[k]) / (xs[k + 1] - xs[k]), e = u * u * (3 - 2 * u);
    const tremble = (Math.sin(x * .31) * .5 + Math.sin(x * .83 + 1) * .35 + Math.sin(x * 1.7 + 2) * .25) * 1.1 * Math.min(1, 4 * Math.abs(u - .5) * (1 - Math.abs(2 * u - 1)) + .25);
    pts.push(`${x} ${(ys[k] + (ys[k + 1] - ys[k]) * e + tremble).toFixed(1)}`);
  }
  const drawing = `<g>${arcs}${rows}</g><path class="ink" pathLength="1" d="M${pts.join("L")}"/>`;
  // on a narrow window the same paper hangs down the left of the names: along it is down, up on it is to the right
  if (down) return `<svg class="tr-paper tr-down" viewBox="0 0 ${H} ${W}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g transform="matrix(0 1 -1 0 ${H} 0)">${drawing}</g></svg>`;
  return `<svg class="tr-paper" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${drawing}</svg>`;
}

function trialsPage() {
  const asked = FORM.flatMap(([, list]) => list.map(([f]) => f)), n = trials.entries.length;
  const missing = trials.fields.filter((f) => !asked.includes(f)), gone = asked.filter((f) => !trials.fields.includes(f));
  if (missing.length || gone.length) throw new Error(`trials: the form and the contract differ: ${[...missing, ...gone].join(", ")}`);
  // the page says that no record exists: the day one does, it has to list them
  if (n > 0) throw new Error("public trials exist: the trials page has to list them");
  const dims = benchmark.dimensions.score;
  const field = ([f, en, zh]) => { const gem = dims.indexOf(f); return `<div${f === "tutorResponse" ? ' class="tr-long"' : ""}><dt>${gem < 0 ? "" : `<img src="../../assets/gems/gem-${gem}.webp" alt="" width="96" height="96" loading="lazy" decoding="async">`}${bi(en, zh)}<code>${esc(f)}</code></dt><dd><span class="sr-only">${bi("nothing yet", "还没有")}</span></dd></div>`; };
  const body = `<main id="main">
  ${evidenceTabs("../../", "trials", COUNTS)}
  <header class="tr-open">
    <figure class="tr-pic" data-scrub="../../assets/results/drum/00.webp" data-scrub-l="../../assets/results/drum-l/00.webp" data-l="1520" data-frames="${DRUM.frames}" data-box="${DRUM.box}" data-over="1">
      ${picture("../../assets/results/", TRIALS_COVER, 'srcset="../../assets/results/recorder-wide.webp 1520w, ../../assets/results/recorder-wide-2x.webp 2280w" sizes="(max-width: 860px) 120vw, 60vw" width="1520" height="1400" fetchpriority="high"')}
    </figure>
    <div class="tr-open-t">
      <h1 class="rs-title zh-keep">${bi("The pen is down. Nothing is written yet.", "笔已经落在纸上，<wbr>还什么都没写。")}</h1>
      ${biP("p", "rs-dek", "A trial is one model answering one case, once. When public runs exist, each of them is kept here whole: who answered, what it was asked, what it said, and why it was judged as it was.", "一条评测记录，是一个模型对一个案例作答一次。等到有了公开运行，每一次都会完整地留在这里：谁答的，怎么问的，说了什么，为什么这样评。")}
      <p class="rs-none">${notice(trials.notice)}</p>
      <p class="cx-actions"><a class="cta cta-ink" href="#trial-fields">${bi("See the blank record", "看看空白的记录单")} ${ARROW}</a><a class="text-link" href="../cases/index.html">${bi("Read the cases", "先读案例")}</a></p>
    </div>
  </header>

  <section class="tr-way" aria-labelledby="trace-title">
    <div class="wrap">
      <h2 id="trace-title" class="jx-h2">${biE("From benchmark to evidence.")}</h2>
      ${biP("p", "jx-p", "Seven stations lie between a benchmark and one judgment. A record keeps all of them, so a reader can walk back from the last to the first.", "从基准到一个判断，中间有七站。一条记录把它们都留着，读的人可以从最后一站走回第一站。")}
    </div>
    <div class="tr-strip">
      ${strip()}${strip(true)}
      <ol class="tr-chain">${CHAIN.map(([t, en, zh], i) => `<li style="--y:${STATION[i]};--n:${((i + .5) / CHAIN.length).toFixed(3)}" tabindex="0"><i aria-hidden="true"></i><b>${G(t, t === "Trial" ? "评测记录" : t)}</b><p>${bi(en, zh)}</p></li>`).join("")}</ol>
    </div>
  </section>

  <section class="wrap rs-sec" id="trial-fields" aria-labelledby="fields-title">
    <h2 id="fields-title" class="jx-h2">${bi("What one record will ask.", "一条记录要写什么。")}</h2>
    ${biP("p", "jx-p", `${asked.length} blanks, all of them in the public contract. The small names are the ones the files use.`, `${asked.length} 个空，都写在公开契约里。小字是文件里用的名字。`)}
    <div class="tr-form" id="trial-ledger">
      <header><b>${bi("Trial record", "评测记录单")}</b><span class="nocase">${esc(COHORT)}</span><span>${bi(`${n} on file`, `已归档 ${n} 份`)}</span></header>
      ${FORM.map(([[en, zh], list]) => `<section><h3>${bi(en, zh)}</h3><dl>${list.map(field).join("")}</dl></section>`).join("\n      ")}
    </div>
  </section>

  <section class="rs-close" aria-labelledby="trials-close">
    <div class="wrap">
      <h2 id="trials-close" class="zh-keep">${bi("Read the question before you read the answer.", "先读题，再读答案。")}</h2>
      <p>${bi(`The ${COUNTS.cases} cases every record will point to are public already.`, `每条记录都会指向的 ${COUNTS.cases} 个案例，现在就可以读。`)} <a href="../cases/index.html">${bi("Open the cases", "打开案例库")}</a></p>
    </div>
  </section>
</main>`;
  return frame({ prefix: "../../", title: "Model Trials — Teachometry", titleZh: `${Z("Model Trials")} — Teachometry`, description: "An audit ledger for future public Teachometry model trials: each row will link a model, a case, its run context and evaluator evidence. No public trials yet.", body, current: "results", css: ["journal.css", "results.css"], scripts: ["scrub.js"] });
}

// ---------------------------------------------------------------- write
const COVER = {
  file: "envelope.webp",
  alt: ["The back of a pale archive envelope lying on the page, its flap closed with ruby sealing wax pressed with the Teachometry seal. The printed form reads: dataset cohort tutor-eval-v0.2a@0.2a.6, benchmark version 0.1, calibrated public model runs none yet, status not yet published.",
    "放在页面上的一只浅色档案信封，背面朝上，封口用红宝石色火漆封住，压着 Teachometry 印章。信封上印的表格写着：数据集 tutor-eval-v0.2a@0.2a.6，基准版本 0.1，校准后的公开模型运行：尚无，状态：尚未发布。"],
};
const MODELS_COVER = {
  file: "cloche.webp",
  alt: ["An empty glass display cloche on a slate base under a narrow museum spotlight. Inside stands only a brass specimen pin; a typed label beside it reads: Model evidence, a catalog entry awaiting its first public run.",
    "窄束展厅射灯下，石板底座上的一只空玻璃罩，里面只立着一根黄铜标本针；旁边的打字标签写着：Model evidence，目录条目，等待第一次公开运行。"],
};
const TRIALS_COVER = {
  file: "recorder-wide.webp",
  alt: ["A brass drum recorder on a mahogany base, late-morning sun from a round window on the wall behind. The chart is headed Trial record, tutor-eval-v0.2a@0.2a.6, 48 public cases, public trials: 0. The pen rests on the first line with one speck of ink; nothing has been recorded.",
    "桃花心木底座上的黄铜鼓式记录仪，身后的墙上落着圆窗透进来的上午阳光。记录纸抬头写着 Trial record、tutor-eval-v0.2a@0.2a.6、48 个公开案例、公开评测记录：0。笔尖停在第一条线上，只有一点墨迹，还什么都没有记下。"],
};
const out = (rel, html) => { const f = join(PROTO, rel); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, html); };
out("leaderboard/index.html", resultsPage(COVER));
out("models/index.html", modelsPage());
out("data/trials/index.html", trialsPage());
if (globalThis.__zmiss?.size) process.stdout.write(`missing zh:\n  ${[...globalThis.__zmiss].join("\n  ")}\n`);
process.stdout.write("results: leaderboard + models + trials\n");
