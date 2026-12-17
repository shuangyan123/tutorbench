# 外部规格导入：页面需要的接口（草案，给 Codex）

OBS-002 B5-B，2026-12-17，基线 main `3ff9bc8`。本文件是前端（Claude）按交互原型提出的接口草案，供 Codex 设计第一批接口契约时参考。**它不约束 Core**：Codex 的契约到达后，以 Codex 的为准，页面跟着改，本文件随之更新或作废。

在那之前，页面用 `spec-mock/` 里的**模拟检查器**（Node 侧，和 Helper 并排运行，不在浏览器里）演示整个流程。模拟器的每个回答都带 `mock: true`、编号以 `mock-` 开头，页面在每个出现的地方标「模拟 / MOCK」；模拟编译出的计划可以阅读，**永远不能确认或启动**。模拟器的规则只是为了让示例规格有东西可看，不是方法，也不是 Core 将来要查什么的承诺。浏览器自己不检查规格：它只把文本读成预览，判定全部来自 Core（或明确标注的模拟器）。

## 1. 范围与不变的规则

外部规格（JSON 文本，人或外部 AI 起草）→ **S1 Core 检查** → 人在原文里修改、再检查 → **S2 Core 编译** → 现有 `POST /api/plan`（Core 的计划）→ B4 的计划预览、逐行勾选、确认 → 人按「开始」→ 现有 `POST /api/run`。

- 页面不验证规格、不自动修正、不自动执行；规格里写的授权、执行、资格字段一律不起作用（由 Core 报告为被忽略）。
- 规格不授予研究证据资格：检查通过、编译成功也一样。编译结果的资格固定是 `unassessed`。
- 只编译成离线回放（`offline_replay`）的计划；B-6（分级证据包、研究上下文包）不在本阶段。
- 不改现有接口：S1、S2 是新增的；计划、确认、启动仍走 B4 的同一条规则（一个计划、一次确认、一次启动）。

## 2. 规格格式（临时，`tutorbench.evaluation-spec` `0.1-proposal`）

模拟器和示例用的格式，只为原型能跑。正式格式、版本和所有权由 Codex 定。

| 字段 | 含义 | 编译到（模拟映射） |
|---|---|---|
| `schema`、`schemaVersion` | 格式名与版本 | — |
| `title`、`drafter` | 标题、起草者（人 / 外部 AI），只作说明 | 配置 `purpose` |
| `question`、`claims[]` | 研究问题、打算得出的结论 | — （结论超出协议观测范围时警告） |
| `models.tutors[]`、`student`、`judges[3]`、`alternates[]` | `id`、`label`、`developer`、`provider`、`model`、`version`（固定版本） | 配置的 `tutors` / `student` / `judges` / `alternates` |
| `cases.folder`、`ids[]`、`languages[]`、`repeats` | 卡片目录、一张或全部、语言、重复次数 | `--cards`、`--card-id`、`languages`、`repeats` |
| `scoring.contract`、`rubric` | 评委配置版本、评分材料（`fixture` 或路径） | `judgeConfigVersion`、`--judge-prompts` |
| `budget.usd`、`reserveUsd`、`hardCapUsd`、`prices{}` | 预算、预留、硬上限、价格表 | 同名配置字段 |
| `execution.mode`、`tape`、`out`、`batchId` | 只接受 `offline_replay`、回放带、输出目录、批次号 | `--tape`、`--out`、`batchId` |

## 3. S1 `POST /api/spec/check`

请求（与其他接口相同：令牌头 `x-observatory-token`、Host / Origin 检查、JSON）：

```json
{ "text": "<规格原文，UTF-8，逐字节>" }
```

回答：

```json
{
  "checkId": "…",
  "specSha256": "sha256:<对收到的 UTF-8 字节求的哈希>",
  "schema": "tutorbench.evaluation-spec", "schemaVersion": "0.1-proposal",
  "status": "pass | warn | block",
  "findings": [ { "severity": "block | warn | pass", "code": "spec.version_unpinned", "path": "/models/tutors/1/version",
                  "line": 30, "column": 20, "params": { "id": "tiles-next" }, "message": "…" } ],
  "compilable": true,
  "coreVerified": true
}
```

- `specSha256` 必须是对**收到的原文字节**求的（不规范化）。页面自己也算一遍，不一致就不编译（「Core 检查的不是页面送去的文本」）。
- `path` 用 RFC 6901 JSON Pointer，指向原文里的字段（数组下标从 0 开始）；整份规格用 `""`。`line`、`column`（从 1 开始）只在读不成 JSON 时必需，其他可选。页面用自己的扫描把 pointer 对到预览的那一行和原文的那一段，只用于显示。
- `severity`：`block` 阻断编译；`warn` 不阻断，但要人读过并勾选（每次检查一次）；`pass` 可选，用于说明哪一部分没有问题（页面按顶层字段显示 ✓）。
- `code` 稳定、可枚举，`params` 是填进页面文字的值；页面有这个 code 的中英文就用页面的词，没有就显示 `message`，code 和 message 放悬停。请给出 code 清单。
- `compilable: false` 时页面不提供编译；`coreVerified` 不是 `true` 的回答（模拟器除外，它标 `mock`）页面不编译。
- 错误：`400 spec_text`（缺 `text` 或不是字符串）、`413 spec_too_large`（页面上限 256 KiB）、`409 spec_checker_missing`（Core 没构建）。Helper 没有这个接口时回 `404 not_found`：页面显示「这个助手还没有规格检查接口」，只能导入和阅读。

## 4. S2 `POST /api/spec/compile`

请求：

```json
{ "checkId": "…", "specSha256": "sha256:…" }
```

回答：

```json
{
  "compileId": "…", "checkId": "…", "specSha256": "sha256:…",
  "config": { "path": "runs/workbench/configs/<batch>-<sha10>.json", "configSha256": "sha256:…" },
  "plan": { "target": "run", "options": [["config", "…"], ["cards", "…"], ["tape", "…"], ["judge-prompts", ""], ["card-id", "…"], ["out", "…"]] },
  "cards": [ { "id": "…", "version": "…", "contentHash": "sha256:…" } ],
  "eligibility": "unassessed"
}
```

- 编译只写配置，不计划、不运行。配置写在 Helper 已有的 `runs/workbench/configs/`（与 `POST /api/write-config` 同名规则），`configSha256` 用 Core 计划里同一个指纹（`configHash`）。
- 页面接着用 `POST /api/plan` 请求**恰好** `plan.target` 和 `plan.options` 的计划，并把计划的 `configSha256` 和卡片（id、版本、内容哈希）对回 `config.configSha256` 和 `cards`；对不上不能确认（B4 的 `differs` / `unheld`）。
- 回答的 `checkId`、`specSha256` 必须是请求里的；否则页面不采用（「编译的回答不是这份规格、这次检查的」）。
- 错误：`404 spec_check_unknown`（检查过期或 Helper 重启过）、`409 spec_changed`（哈希对不上）、`409 spec_blocked`、`409 spec_compile_refused`（编译出的配置没过 Core 的配置检查，`detail` 写原因）、`409 config_exists`、`409 spec_checker_missing`。页面都照原样说，不重试。

## 5. 页面怎么用（已在原型里实现）

- **作废**：原文的每一次改动（输入、粘贴、换文件、清空，即使改回原样）都让上一次检查、警告勾选、编译、计划作废并撤回一切确认（`neTouch` → `wbTouch`）。旧检查的结果灰着留作参考，标「上次检查已作废」，编译按钮按住；计划的门禁为 `spec_changed`。
- **迟到的回答**：检查或编译请求发出后原文（或设定）变了，回答丢弃并说明；不显示成这份原文的结果，不据此计划。
- **编译前的门**（`spCompileHold`）：没检查 / 检查已作废 / 有阻断 / 不可编译 / 不是 Core 的检查 / 哈希对不上 / 警告没勾选。
- **计划后的门**：B4 的 `wbGate`，新增两项——模拟编译的计划 `spec_mock`（只读）、原文已改 `spec_changed`。确认前 Plate IV 逐行勾选五行：规模、费用、问题、版本、来源（规格哈希、谁检查的、状态、警告数、编译出的配置）。
- **启动**：只有人按「开始」；请求里是计划的 `planId` 和编译给出的 options，与 B4 完全相同；计划用一次即作废。

## 6. 请 Codex 定的问题

1. 规格格式的所有权、名字和版本规则；是否允许旧版本规格（升级由谁做、是否算修改）。
2. 检查是否有状态：`checkId` 的有效期（Helper 重启、超时）；编译是否也接受原文本身（无状态）而不是 `checkId`。
3. 编译要不要顺带计划（一次请求），还是像本草案一样由页面再请求 `POST /api/plan`（好处：计划与确认的规则只有一条）。
4. 发现项的 code 清单和 `params`；`pass` 项是否提供、粒度到哪一层。
5. 规格里多于一张、少于全部的卡片（Core 现在只能一张或全部）：阻断，还是编译成多次计划。
6. 被忽略字段（授权、执行、资格）用 `warn` 还是 `block`；规格里出现真实 API、非回放模式时的处理。
7. 规格原文是否要随批次留存（例如写在输出目录），以便档案说明这个批次来自哪份规格；这一项属于 B-6 之前的范围讨论，本阶段页面不做。

## 7. 契约到达后的集成清单

- 去掉 `spec-mock/serve.mjs` 的用法说明里「原型」的措辞，页面改读 Codex 的字段名和错误码（`app/19-spec-import.js` 的 `spAskCheck`、`spCompileAndPlan`、`spCompileHold`，`app/01-words.js` 的 `spCode_*`、`spErr_*`）。
- 浏览器测试 `spec-import-browser.test.mjs` 的「fixture」两项改用真实 Helper；「模拟」两项保留为模拟器自己的回归，或在模拟器退役时删去。
- 模拟器保留与否由 Codex 和创始人定；保留时仍只在 Node 侧、仍标 mock、仍不可确认。
