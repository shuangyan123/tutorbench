# OBS-002 B9 · TutorEval 接入观测台：页面对 B9-A 的需求

> **已被 B9-A 取代（2026-12-21）。** 创始人 2026-12-21 批准按 Codex 的 B9-A 正式接口契约 v1（[B9-A.zh-CN.md](B9-A.zh-CN.md)，`4a315311`）正式接入；页面已删除交互原型，只按契约 v1 工作（`tutoreval.js`、`app/23-protocols.js`，决定见 [DECISIONS §21 P7–P16](DECISIONS.zh-CN.md)）。本文是接入前页面一侧的提议，只留作记录，其中的路径、键名、hello 字段、语料清单、续评、预算等以 B9-A 为准，已不适用。契约 v1 仍未提供、交给 Codex 的能力列在 [B9-B-GAPS.zh-CN.md](B9-B-GAPS.zh-CN.md)。

依据创始人 2026-12-20 的 B9-B 任务（与 Codex 的 B9-A 并行）和 Phase A 原始设计 P-9（TutorEval 的计划与其他协议的进度流）。B9-B 是观测台这一侧，只做界面和交互；TutorEval 的材料、计划、执行、进度、归属与资格，全部由 Codex 的 Core 和本机助手回答。

本文是页面一侧的**提议**，不是契约：写清页面需要什么、拿到之后怎么显示、什么情况下撤销。路径、键名、状态名以 Codex 的正式契约为准；契约到了以后，页面按它改，本文随之标为「已被 B9-A 取代」，与 B7、B8 的做法相同。

> **对照 Codex 的 B9-A 草案（Draft #502，`4a31531`，2026-12-20 15:19Z，标注「待 GPT 验收，勿合并」）。** 本文写成时草案刚到，页面还没有按它接入。两者不同之处，以 B9-A 为准；接入时原型按下面几点改：
>
> 1. 路径：`POST /api/tutor-eval/plan`、`/run`、`/progress`、`/stop`，不带查询参数、不许多余字段；不是在 `/api/plan` 里加 `protocol`。
> 2. 材料：没有语料清单接口；`file` 是 `artifacts/` 下的普通文件名，计划时由 Core 校验（`material_invalid`）。原型的「冻结回应语料」下拉框改成文件名输入。
> 3. 选择：`caseIds`、`limit`、`attempt`（必填，正整数）；部分覆盖的语料允许，但选中的案例要有完整的 `1..runsPerCase`。没有 `--full`，也没有报告语言；原型的这两行去掉，加「第几次尝试」。
> 4. 输出：固定为 `runs/tutor-eval/<planHash>/result.json`，同一计划不覆盖（`output_exists`），要重跑就把 `attempt` 加一。没有续评、没有 unstop、没有预算、没有模型。
> 5. 执行：`{planId, planHash, confirm: true}`，`planId` 一次性；进度 `state` 为 `running` / `stopping` / `stopped` / `completed` / `failed`，带 `completed`、`total`、`resultSha256`；按 `completed` 读计划 `tasks` 的已处理前缀；停止只在任务边界生效。
> 6. 评审：`judge: null`；每个任务有 `requiresJudge`；需要评审的任务 `status=error`、`overallScore=null`，页面不当 0、不推总分。
> 7. 归属：只认当前助手最近一次执行；助手重启后归属未知。只有 `completed` 且账本与结果复核通过，结果文件才可认领。
> 8. 错误：400 `request`；404 `plan_unknown` / `invocation_unknown`；409 `material_invalid` / `plan_changed` / `output_exists` / `run_busy` / `integrity` / `core_missing`；500 `storage`。
> 9. 草案没有写 hello 里怎样表明 TutorEval 可用；页面接入时需要 Codex 说明（或以 `core_missing` 判断）。

在契约到达之前，新评测里的 TutorEval 是一张带标注的交互原型（`app/23-protocols.js`）：不读取文件，不向助手或 Core 发请求，不生成计划，没有确认和启动；凡是契约要说的事，都写「契约未提供」。

## 1. 分工与总规则

- **Core 核验，页面只显示。** 哪些语料有效、选中了哪些案例、要跑几次案例运行、计分口径是什么、能不能运行、执行写下了哪些案例运行，都只来自 Core 的回答。页面不从文件名、文件夹、编号或时间推断。
- **协议各算各的。** TutorEval 以「案例运行」计（一个案例的一次运行，每个案例运行几次由语料决定），精品集以「对话」计。两个协议的分母、分数、状态和资格各自显示，不换算、不相加、不放在同一条轴上，也不把 TutorEval 的结果并进精品集的批次、对照或证据包。
- **未知不是通过，缺失不是零，「无法给出」不是 0。** 不接评审时，需要评审的规则保持「未判定」，总分是 null；页面照写「无法给出」。任何字段缺失不补默认值。
- **没有回答就是未核验。** 文件页、网站演示、助手没有这些接口、请求超时、回答不合契约：一律不显示任何核验结果。
- **失败即撤回。** 沿用 B4 到 B8 的做法：每次请求带 `x-observatory-token`，有超时（页面暂定 30 秒，沿用 `helperAsk`），超时、网络失败、非 2xx、JSON 不合规、多出或缺少键，都撤回已显示的计划、确认和核验结果；迟到的回答丢弃。
- **只做离线重放。** 页面只提供 `tutorbench evaluate` 的冻结回应重放。在线评审（`--judge-openai`、`--judge-deepseek`、`--judge-chat-completions`、`--live-judge`）和在线导师（`tutorbench run --http`）会调用外部模型，页面不提供；Core 收到这些选项应拒绝。
- **一个计划、一次确认、一次启动。** 与精品集相同：只有 `coreVerified === true`、有 `planId`、`canRun === true` 时才给本机确认；表单一改就撤回确认；启动一次即消费 `planId`。
- **不扩大 B6 授权。** 这一轮不做 TutorEval 的证据包或外发；B6 的批次授权只适用于精品集。

## 2. 协议可用性

页面要知道这台助手能做哪些 TutorEval 的事，才决定从原型换成真实入口。提议在 `GET /api/hello` 里加：

```json
{ "protocols": { "premium": { "plan": true, "run": true, "progress": true },
                 "tutoreval": { "contract": "B9-A", "version": "0.1", "materials": true, "plan": true, "run": true, "progress": true } } }
```

任何一项为 false 或缺失，对应部分仍画原型，写「契约未提供」。页面不因为 `cli` 存在就推断 TutorEval 可用。

## 3. 材料：有效的冻结回应语料

页面不扫描文件夹。提议：`GET /api/suggest` 增加 `corpora`（候选路径，同现有浅层扫描），`POST /api/materials` 接受 `{ "protocol": "tutoreval", "corpora": ["…"] }`，每项回答：

| 键 | 含义 |
|---|---|
| `path`, `valid` | 原样相对路径；无效只有这两项 |
| `corpusId`, `corpusVersion`, `sha256` | 语料身份与文件指纹（SHA-256 覆盖文件原始字节） |
| `datasetId`, `datasetVersion` | 数据集身份 |
| `coverage` | `full` 或 `partial`（语料本身的覆盖，与这次选择无关） |
| `runsPerCase` | 每个案例的运行次数（语料决定） |
| `cases` | 按稳定编号顺序的 `{ caseId, caseVersion, locale, responseCount }`；页面用它画「指定案例」的选项 |
| `missingCaseCount` | 数据集里有、语料里没有回应的案例数 |
| `tutor` | 导师描述（label、provider、model），只作显示 |

材料有效只说明结构有效，不说明能否运行、是否可作研究证据。

## 4. 计划

`POST /api/plan`：

```json
{ "protocol": "tutoreval", "target": "evaluate",
  "options": [["corpus", "…"], ["case", "…"], ["case", "…"], ["limit", 5], ["full", true], ["report-locale", "zh-CN"], ["out", "runs/…"]] }
```

信封沿用 B4（`exitCode`、`plan`、`coreVerified`、`readError`、`planId`、`planArgv`、`canRun`）。`plan` 提议一个独立的 schema（例如 `tutorbench.tutoreval-plan` 0.1），至少写明：

- **语料**：`corpusId`、`corpusVersion`、`datasetId`、`datasetVersion`、`coverage`、`sha256`。
- **选择**：与结果文件 `evaluationSelection` 同形，`mode`（`all_available` / `explicit_cases` / `available_limit` / `explicit_cases_limit`）、`requestedCaseIds`、`selectedCaseIds`、`limit`、`selectedResponseCount`；重复或未知的案例编号拒绝。
- **规模**：`selectedCaseCount`、`runsPerCase`、`caseRunCount`。页面不自己乘。
- **计分口径**：评估器版本、`scoring`（规则分值、类别权重、通过线、质量门）、`scoringProvenance.identity`。
- **评审**：`judge: "none"`，以及不接评审时保持未判定的规则（数量或编号）、`scoreAvailability`（`available` / `unavailable`）。
- **调用与费用**：Core 写明导师调用、评审调用和费用（离线重放预期为 0，但必须是 Core 说的 0，不是页面填的 0）。
- **输出**：结果文件的位置（相对检出目录）和它将怎样进入评测目录。
- **能否运行**：`blockers`、`warnings`、`unchecked`，每项带 `code`；`--full` 下语料不完整应是 blocker。
- **执行前检查**：沿用 B8-A 的 `preflight` 形状（每项 `pass | warning | blocked | unknown`，只作说明，不是闸门）。TutorEval 的检查项由 B9-A 定，页面原型暂列：计划、语料、选择、计分口径、评审、输出、授权、科研资格。

`--resume-evaluation` 和 `--allow-compatible-replay` 是否开放、如何核对，请 B9-A 决定；不开放就拒绝。

## 5. 执行

`POST /api/run`：`{ planId, protocol: "tutoreval", target, options }`，target 和 options 用**当前**表单生成，不从旧计划回填。回答沿用 B4 和 N9-A：`state`、`invocationId`、`out`、结果文件路径、`protocol`。`GET /api/run` 观察 `exited`、`exitCode`、`stderr`、`result`。同一时间只有一个执行者；与精品集的执行互斥还是并行，请 B9-A 说明。

## 6. 进度、停止与续评

提议一条 TutorEval 自己的进度流（JSONL，按 `out` 和执行编号增量读取，形状参考 Progress v1），事件至少有：

- 执行开始与结束（`invocationId`、计划指纹、选择指纹）；
- 每次案例运行的开始和结果：`caseId`、`caseVersion`、`runIndex`、`status`（`passed` / `failed` / `error`）、质量门（`PASS` / `FAIL` / `UNRESOLVED`）；
- 停止标记（在案例运行之间生效）。

页面按案例运行显示：通过、未通过、出错分开数，未完成的不算未通过；不画跨协议的进度条。续评只复用之前一次评测里有效完成的案例运行，计划必须写明复用了哪些。

## 7. 执行归属

沿用 N9-A 的思路：回执写明哪一次调用（`invocationId`）写下了哪些案例运行，以及结果文件的指纹。页面只在回执与进度流一致时，把一份结果归到这次执行；其他情况写「归属未核验」，不靠文件夹或时间猜。

## 8. 结果进入评测目录

结果文件（`TutorResponseCorpusEvaluationResult`，内含 TutorEval 结果 schemaVersion 1）已能被页面只读读取（`instruments.js` 的 `readCorpusResult`）。请 B9-A 定输出位置，让新写出的结果在打开该文件夹后出现在评测目录里，并能从档案的「执行」章连回这次执行和它的计划。

## 9. 科研资格

TutorEval 目前没有资格规则。档案写「未定，看协议」，合成样例写「合成，不作证据」。除非 Core 定义规则并在计划和结果里给出，页面一律不推断，也不沿用精品集「快速测试只作探索」的说法。

## 10. 错误码（提议）

| 情况 | 状态 | code |
|---|---|---|
| 请求形状不对、未知选项、在线评审或在线导师选项 | 400 | `tutoreval_request` |
| 助手没有 TutorEval 的 Core 读取器或计划器 | 409 | `tutoreval_missing` |
| 语料无效或不可读 | 409 | `corpus_invalid` |
| 重复或未知的案例编号、`limit` 不是正整数 | 409 | `selection_invalid` |
| `--full` 而语料不完整 | 计划 blocker | `corpus_incomplete` |
| 计划之后语料被改 | 409 或执行拒绝 | `corpus_changed` |

## 11. 契约到达后页面会做的联合测试

真实 Helper + Core，合成语料（由 B9-A 提供或约定的合成夹具），网络守卫下运行：

1. 材料：有效、无效、部分覆盖、`--full` 下的 blocker。
2. 计划：四种选择方式的 `evaluationSelection`、规模由 Core 给出；不合契约的回答（多键、少键、类型错）整段不显示。
3. 漂移：计划后改语料 → 撤回确认，执行被拒。
4. 过期与超时：助手不回答、迟到回答、心跳失败 → 撤回。
5. 执行与归属：一次执行写下的案例运行与回执一致；错误归属（同名文件夹、复制的结果）不归到这次执行。
6. 停止与续评：停止标记、续评只复用有效完成的案例运行。
7. 分数：不接评审时总分「无法给出」，任何位置都不显示 0；通过、未通过、出错分开计数。
8. 协议不混：TutorEval 的结果不进入精品集的对照、证据包和批次计数。
9. 页面不发任何外部请求，不调用模型。

## 12. 页面不做

- 不修改 Core、助手或 TutorEval 的计分；不补默认值；不重算分数。
- 不提供在线评审、在线导师、付费调用或网络访问。
- 不在原型里提供任何可执行入口：没有模拟计划、模拟进度或模拟结果。
- 不新增一级导航；协议只在新评测里选择，结果仍在评测目录和档案里。
