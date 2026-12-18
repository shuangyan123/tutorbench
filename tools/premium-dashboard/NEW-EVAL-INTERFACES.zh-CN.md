# OBS-002 B4-A / B4-C · 新评测：现有接口支持范围与新增接口需求

基线：B4-A 从 `b46c090` 开发；B4-C 在独立集成分支合入 Codex 的 B4-B（Draft PR #485，`0836ba0`，契约见 [B4-CORE.zh-CN.md](B4-CORE.zh-CN.md)）。
现有接口以仓库源码为准（`workbench-server.mjs` 在 `0836ba0` 的实现）。本轮界面没有改 `workbench-server.mjs`、`workbench.js` 或 `src/premium/`。
第 4 节的新增接口只是需求，交 Codex 核对，界面没有为它们做任何假的可用选项。

## 1. 现有接口：界面怎么用，边界在哪里

| 接口 | 新评测与工作台的用法 | 界面不做的事 |
|---|---|---|
| `GET /api/hello` | 连接、15 秒心跳；`hello.plan` 判断能否计划；`hello.run` 恢复运行状态 | 不从 hello 推断任何计划仍然有效 |
| `GET /api/suggest` | 只作路径候选（configs、cards、tapes、judgePrompts） | 不把"被列出"当作有效；漏报的路径用"其他路径…"手填 |
| `POST /api/materials`（B4-B） | 进入新评测时把全部候选配置和卡片目录一次交给 Core（各 ≤200），手填的路径单独再问。只列 Core 认可的配置，其余计数；配置显示 `configSha256` 前 8 位（悬停全量）；卡片显示 id、版本、内容指纹前 8 位（悬停全量）、规则版本；导师来自配置摘要（id、label、provider、model、version）。`compatibility` / `qualification` 原样写成"兼容待计划判定 · 资格未评估"。409 `materials_missing` 时所有材料行写"Core 的材料验证器不可用（npm run build）" | 不把结构有效解释为跨材料兼容、科研资格或执行授权；不按目录名或模型名推断 |
| `POST /api/read-config` | 只读选中那一份配置的完整内容（编辑需要）；400 `config_invalid` 写"不是精品集配置" | 不再用它读 `cards.lock.json`（B4-B 起只收合法配置），卡片清单只来自 materials |
| `POST /api/write-config` | 设定改动了配置时先写副本，取返回的 `path` | 写副本即作废旧计划（服务端与页面同样处理） |
| `POST /api/plan` | 请求体原样保存为这份计划的 `form`；记录 `coreVerified`、`canRun`、`planId`；最新 `planId` 记为本页"当前" | 不从计划回填任何参数 |
| `POST /api/run` | `{planId, target, options}`，`target` / `options` 在按下"开始"那一刻由表单重新生成；与计划请求不一致时页面不发送（`form_changed`） | 不发旧客户端的 `{planId}`；不自动重试 |
| `GET /api/run`、`GET /api/progress`、`GET/POST /api/stop`、`POST /api/unstop` | 跟随进度、按任务间停止、撤回停止（沿用）；N9-A 起 `GET /api/run` 的 `invocationId` 与 `attribution` 是执行的回执（第 4 节 N9） | `running` 只说子进程已启动；不从进度、时间、目录或同名批次推断归属 |

## 2. 两个入口同一套执行规则（app/11-workbench.js「one plan, one confirmation, one start」）

1. 只有 `coreVerified === true`、`canRun === true`、`planId` 是本页收到的最新一份、且计划之后表单没有改动时，才出现"确认这份计划"。不满足时说明原因（只读、已启动过一次、Core 未验证、只能预览及其原因、设定已改、已被更新的计划取代）。
2. 任何影响计划的编辑（工作台第一版面、新评测任一字段、换配置或目录、快速测试与完整评测之间切换）立即撤销所有确认和勾选。改回原值仍算改动。
3. 计划请求发出后表单又改了，返回的计划直接丢弃，并写"设定在计划返回前改了：这份迟到的计划已丢弃"。发出计划或写配置的那一刻，本页就不再认任何旧计划（服务端同样作废）。
4. 运行请求带 `planId`、当前 `target`、当前 `options`。
5. 不从旧计划回填：编辑后的配置路径来自本次表单写出的副本，任何编辑都会清掉它。
6. 按下"开始"后、请求发出前，本页就把这份计划标为已用，确认清空；连按两次只发一次（测试断言只有一次 `POST /api/run`）。
7. 停止后续跑：一个"继续运行"按钮重新生成计划（Core 列出剩余位置、给出费用），不动停止标记；续跑卡片列出批次与目录、剩余任务、费用和不能确认的原因；按"确认续跑"后按钮写"续跑"，按下时才撤回停止标记、确认撤掉了才启动（UX-02，DECISIONS §11 F8、F9；只用已有的 `/api/plan`、`/api/unstop`、`/api/run`）。续跑计划的原批次、输出目录、科研身份和账本一致性是 `wbGate` 的一部分，确认和启动同一道门。按 Codex 的续跑交接说明（DECISIONS §11 F10）：科研身份含配置指纹、Core 提交、逻辑 runId 和 options 顺序；只有普通人工停止（`operator_stop`、退出码 0、标记还在）才续跑；unknown、无法解释的待核验项、超预算不续跑；无剩余直接说已完成；按续跑时依次 `GET /api/run`、`GET /api/stop`、`POST /api/unstop`、`GET /api/stop`，最后 `POST /api/run`，每步不重试，其间改表单就停。
8. 404 `plan_unknown`、409 `plan_changed` / `run_busy` / `run_not_offline` / `plan_unverified` / `plan_path` / `guard_missing`、400 `run_out`、连不上助手，各有一句话说明"没有启动"和下一步；子进程非零退出单独说明；标准错误里有 `workbench.plan_changed` 时写"计划之后材料或账本变了，Core 拒绝执行，没有写入任务"。
9. `running` 只写"子进程已启动……启动不等于成功"，成功以退出码 0 和进度为准。
10. 拒绝之后页面不重试；只给"重新生成计划"按钮。

GPT 集成验收后的补充（R01–R04 与两项核验）：

- 工作台读取配置带编号：读取中不能生成计划，迟到的回答丢弃；文本框按下第一个键就撤销确认。
- 地址栏、链接、前进后退切换入口与按钮同一规则，只有真的切换才撤销确认。
- 运行、进度、停止、结果和研究档案以"输出目录 + 批次 ID"认定，能拿到 `planId` 时一并核对；同名批次的旧档案不会被当作这次运行的档案打开。
- 快速测试批次 ID 精确到秒并带随机后缀；跑完之后下一次换新批次，停止后续跑保留原批次。
- 计划所用材料与页面显示的不同（Core 的 `configSha256`、案例的版本与内容指纹）时不能确认，先重新读取再重新计划。
- 请求结果未知、明确拒绝、已启动、正常退出、批次完成、停止原因分开说；退出码 0 不等于评测通过。

离线回放退出 0 后，同一行给出研究档案入口：输出文件夹已载入时直接"打开研究档案"；否则"载入 {输出文件夹}，打开研究档案"，用页面原有的文件夹选择，读完自动打开该批次的档案。

## 3. file:// 页面与官网示例

- file://：不确认、不启动；保留下载改动后的配置、复制计划命令和运行命令。命令行运行是使用者自己的操作（B4-CORE：命令行没有助手确认语义），图版 IV 写明"本页没有连接本机助手，不能在这里确认或运行"。
- 官网示例：合成示例只读，没有计划按钮，图版 IV 写"官网示例只读"。浏览器测试断言两者都没有确认按钮和开始按钮。

## 4. 仍需新增或核对的接口（交 Codex 核对）

### N1 读取一次运行的输出，直接打开研究档案

- 场景：离线回放结束后进入对应研究档案。现在要人手再选一次输出文件夹。
- 输入：`GET /api/run-files?out=<相对路径>&batch=<batchId>`。
- 输出：`{files:[{path, size, text}], truncated:false}`，path 相对 `out`；只含 `index.jsonl` 中属于该批次的行所指的 `records/*.json`、`batches/<batchId>.json`、`progress/<batchId>.jsonl`、`index.jsonl` 本身。
- 异常：400 路径越出仓库或批次 ID 不合法；404 文件夹不存在；413 超过总量上限（建议与页面导入预算一致，单文件 16 MiB、合计 64 MiB）。
- 验收：快速测试结束后不经选择器打开档案，记录数 1；`../` 和其他批次的文件不返回；`.premium.sqlite` 从不返回；运行中调用只返回已完成的行。
- 档案归属保护（DECISIONS §11 F7）之后：N1 只省掉选文件夹这一步。没有 N9 时，读到的文件仍按"批次档案"呈现，不自动打开，也不说成这次运行的结果。

### N2 结构化的执行拒绝原因

- 场景：区分"材料或账本漂移"和其他失败。现在页面在 `stderr` 里找 `workbench.plan_changed`。
- 输入：无（`GET /api/run`）。
- 输出：增加 `refusal: "plan_changed" | null`。
- 异常：无新增。
- 验收：沿用 `confirmation binds` 的 6 种磁盘变化，`refusal` 都是 `plan_changed`；普通非零退出为 `null`。

### N3 当前计划的世代号

- 场景：另一个标签页或另一个入口生成了新计划后，本页要等按下"开始"收到 404 才知道。
- 输入：`GET /api/hello`（或单独的 `GET /api/plan-state`）。
- 输出：`plan: {generation, current:boolean}`，不含 `planId`。
- 异常：无。
- 验收：两个标签页，B 生成计划后，A 在下一次心跳内把自己的计划标为"已被更新的计划取代"，不需要点击。

### N4 `run_busy` 是否消耗计划

- 场景：服务端第一处忙碌检查在消费前返回，第二处在消费后返回；页面一律当作已用。
- 需要：在契约里写明哪一种，或统一为"409 一律已消费"。
- 验收：忙碌时返回 409 后，同一 `planId` 再启动的状态码与契约一致。

### N5 调整学生、评审面板、价格表

- 场景：完整评测的"学生及评审面板"现在只能换一份配置；`editConfig` 只能改批次、语言、重复、三项预算和已有导师子集。
- 输入：`POST /api/compose-config {base, student?, judges?, alternates?, prices?}`，模型只能从已登记、有价格覆盖的清单选。
- 输出：通过 Core 校验的新配置和逐项差异。
- 异常：未知模型、价格缺失、评审不是三家独立开发者、敏感字段、学生与导师相同。
- 验收：改评审后计划写出新面板；价格缺失时计划被阻止而不是估成 0。属于方法学变更，需要创始人授权。

### N6 批次级用途与证据资格标记

- 场景：快速测试"探索性、不作证据"现在只写在 `purpose` 文字里，研究档案只能显示"未写明"。
- 输入：配置或计划字段，例如 `intent: "quick_test" | "evaluation"`，写入批次文件。
- 输出：批次文件与记录带上这一字段。
- 异常：未知取值拒绝。
- 验收：快速测试的档案从文件读到"探索性"，而不是页面推断。

### N7 只检查、不替换当前计划

- 场景：任何 `POST /api/plan` 都会让当前可执行计划失效，预览也一样。
- 输入：`POST /api/check {target, options}`。
- 输出：与计划相同的阻碍、警告、未检查项，不签发 `planId`。
- 异常：同 `/api/plan`。
- 验收：已确认的计划在一次检查之后仍可启动。

### N8 校准与实时学生的授权交接

- 场景：混合校准、实时学生只能走既有外部启动器，页面只写"需要授权"。
- 需要：交给启动器的计划文件与配置指纹，由启动器自己核对后授权；不新增网页直接调用。
- 验收：计划之后改了配置时，启动器拒绝。

### N9 运行状态带上调用 ID（后端与接口由 Codex 实现）

- 场景：退出后判断已载入的文件夹是否就是这次运行的输出。页面现在只能用助手读到的进度文件里最新一次调用的 `invocationId` 去和已载入文件夹的进度文件比对；这次运行之后若有人在同一目录再跑同一批次（例如命令行），"最新一次"就不是它。所以在 N9 实现前，页面不把任何档案认定为这次调用的结果，只给"批次档案"，由人手打开，并写明区别（DECISIONS §11 F7）。
- 输入：无（`GET /api/run`）。
- 输出：增加 `invocationId`（子进程写入进度文件的那一个），未写入前为 `null`。
- 异常：无新增。
- 验收：两个输出目录同一批次 ID，各跑一次，各自的 `invocationId` 只出现在自己目录的进度文件里；同一目录先由助手跑、再由命令行跑同一批次，`GET /api/run` 给的是助手那一次。
- 还需 Codex 判断：`invocationId` 只能证明进度属于这次调用。要把档案里的记录对到这次调用，记录要带 `invocationId`，或进度事件要列出这次调用写出的记录 ID；目前两者都没有（`src/premium/progress.ts` 只在进度事件里写它）。页面在这之前不会把记录说成某次调用的。
- 已由 Codex 实现（N9-A，#492，`103cb74b`，契约 [N9-A.zh-CN.md](N9-A.zh-CN.md)）：`GET /api/run` 在 running 和 exited 时带 `invocationId`（Core 经子进程 IPC 回传前为 null）和 `attribution`（`verified` 时 `records` 列出这次执行提交的原始记录，`unknown` 时为空）；账本里有调用表和原始记录归属表，与原始记录同一事务提交。助手只保留当前或最近一次由它启动的子进程。
- 页面怎样用（N9-B，DECISIONS §14）：执行表加「归属」列，展开一次执行看它的任务尝试；只认 `verified`；`unknown` 不当作零；本页早先读到、此刻不算现时核验的回执（助手已不再报告、不在工作台或新评测的轮询里、连不上助手、或最近一次读取超过 10 秒）写成「本页快照」并写明原因，档案里一律如此（复审 R01）；records 只认契约的字符串、按 runId 严格递增，重复或乱序整份作废（复审 R02）；没有回执写「无回执」；本次执行与批次累计并排不相加，批次档案仍是批次累计；文件夹核对（R03 / R06 / F7）改认回执里的执行 ID。

### 不做

多张案例的任意子集：Phase A 的 B-4 只要求快速与完整入口，Core 只支持单张或全目录。完整评测写明"整个目录或其中一张，不是几张"，不做多选。

## 5. 联合验收覆盖

| 要求 | 浏览器测试（`new-eval-browser.test.mjs`，真实 helper + Core，离线回放） |
|---|---|
| 快速测试与完整评测共用 Core Plan | 第 1、2 组：两种入口的计划都在同一个计划列表里，工作台读到同一份 |
| 新旧入口启动、停止、重新计划后续跑 | 第 1 组（新评测启动一次、结束）；第 3 组（工作台：确认、启动、按任务间停止、继续运行（重新计划）、确认续跑、续跑（撤回停止并启动）到 400/400） |
| 计划生成后编辑任意关键参数 | 第 2、3 组：编辑后确认撤销，改回原值仍不可确认 |
| 异步计划响应乱序 | 第 2 组：计划返回延迟 1.5 秒，期间改表单，返回的计划被丢弃 |
| 快速与完整切换后确认失效 | 第 2 组 |
| 多次点击启动、跨页面旧计划复用 | 第 1、3 组只发一次运行请求；第 2 组：工作台的新计划使快速测试的计划"已被取代"；另一标签页的计划使本页启动收到 404 |
| 材料漂移、账本变化、验证器不可用 | 第 4 组：回放带改动、账本改动各一次，Core 退出 1，提示正确、无进度文件、不重试；验证器缺失用标明的测试夹具替换助手回答 |
| 离线成功后进入批次档案 | 第 1 组：载入输出文件夹后不自动打开；按"查看批次档案"打开，记录 1 条（F7 起） |
| file:// 与官网示例不获得执行权限 | 第 2、4 个文件页测试：没有确认按钮和开始按钮 |
| 不调用真实模型 API | 只跑离线回放，运行在网络守卫下；页面断言没有请求离开本页 |

GPT 集成验收（R01–R04 与两项核验）的反例，修复前全部失败、修复后全部通过：

| 要求 | 浏览器测试 |
|---|---|
| R01 A 的回答最后返回，B 的内容、改动、副本与计划不被覆盖 | "a config read that comes back last…" |
| R01 读取中不出计划 | "while the chosen config is read…" |
| R01 未失焦的输入也撤销确认 | "a key typed into a field of the workbench…" |
| R02 地址栏、前进后退、按钮同一规则，只在真切换时撤销，深链接打开完整评测 | "the address switches the way in…" |
| R03 同名批次另一目录的运行、进度、停止不归这份计划 | "a run in one folder is not the run…" |
| R03 同名批次另一目录的档案不当作本次输出，读错目录说明原因；任何目录都不自动打开（F7 起） | "a dossier of the same batch id from another folder is never taken for the run's output…" |
| R04 同一分钟两次快速测试不同批次 | "quick tests set up in the same minute…" |
| R04 跑完换新批次，停止后续跑保留原批次 | "a quick test run to the end gives the next one a new batch…" |
| 核验 1 配置在读取后被改 | "a config changed on disk…"（新评测）与 "the workbench holds its plan…"（工作台） |
| 核验 1 案例在列出后被改 | "a card changed on disk…" |
| 核验 2 回答丢失但已启动；无回答也无运行；明确拒绝 | "a start whose answer is lost…"、"a start with no answer and no run…" |
| R05 算指纹期间改了表单：这次按下作废，什么也不发出 | "a plan is asked for the form as it was pressed…" |
| R05 指纹拿不到时两种入口都不能确认 | "a plan whose config fingerprint the page could not work out…" |
| R05 指纹没算完就按"现在生成计划"：先等指纹，再按指纹核对 | "a plan pressed while the fingerprint is still being worked out…" |
| R06 两个同名批次输出目录一起载入：写明来自哪几个文件夹；只载入本次目录时说明消失，仍不自动打开（F7 起） | "a batch read from more than one folder is said to be mixed…" |
| R07 离开视图再回到同一份计划，轮询恢复并跟到结束（新评测与工作台），同一时间只有一条轮询 | "leaving the view during a run and coming back…" |

档案归属保护（GPT 批准 R05–R07 后，基线 `62c55bf`，DECISIONS §11 F7）的反例，在 `62c55bf` 的页面上全部失败、修复后全部通过：

| 要求 | 浏览器测试 |
|---|---|
| 1 N9 之前不把档案认定为本次运行的结果：即使载入的正是含本次进度的文件夹，也不自动打开，运行行不说"结果看研究档案" | "(attribution 1): even the folder holding the run's own progress opens no dossier by itself…" |
| 2 保留手动入口，区分批次档案与这次调用的结果：按钮"查看批次档案"和说明；从运行行打开时档案头第一条写明不是那次运行的结果，别处打开时没有 | "(attribution 2): the batch dossier is opened by hand…" |
| 3 别的输出目录里的复核与关口不算本批次证据：可靠性、导出、校准三层、复核包都标"来自别处" | "attribution 3: a review or gate output read only from another output folder…"（`dossier-browser.test.mjs`，不连助手） |

创始人 Windows 本地体验后的两处简化（UX-01、UX-02，DECISIONS §11 F8），在 `9182dc5` 的页面上全部失败、改动后全部通过：

| 要求 | 浏览器测试 |
|---|---|
| UX-01 语言只显示 English、中文；值、配置、计划仍是 `en`、`zh-CN` | "(UX-01): a language is offered by its name only…"（不连助手） |
| UX-02 停止后一键"继续运行"：同一批次与目录，剩余任务、费用、确认，确认前不启动 | "with the helper (UX-02): after a stop, Continue the run asks Core for what is left…"；工作台规则测试与 R04 的续跑步骤也改走"继续运行" |
| UX-02 材料变化或计划不可执行时写明原因，不启动；改回并重新读取后计划成立 | "with the helper (UX-02): Continue the run after the materials changed…" |

续跑的最终收尾（基线 `fecdc54`，DECISIONS §11 F9），在 `fecdc54` 的页面上全部失败、改动后全部通过：

| 要求 | 浏览器测试（真实 helper + Core） |
|---|---|
| 正常续跑：规划 → 剩余任务 → 确认 → 撤回停止并运行，顺序与次数 | "with the helper (UX-02): after a stop, Continue the run asks Core for what is left…"；工作台规则测试 |
| 修改输出目录、修改批次 ID：门禁拦下，`wbConfirm`、伪造确认、`wbLaunch` 都过不去；改回后成立 | "(final close): a resume plan of another output folder or another batch id…" |
| 账本缺失：Core 可执行的"整批重跑"被门禁拦下；只缺账本时 Core 阻碍并写白话原因；科研身份与账本不一致的源码反例 | "(final close): a missing ledger is said and held…" |
| 确认后编辑表单：确认撤销，直接启动不发请求，停止标记还在 | "(final close): an edit after the confirmation withdraws it…" |

按 Codex 的续跑交接说明逐条补齐（基线 `3a617be`，DECISIONS §11 F10），前 5 项在 `3a617be` 的页面上全部失败、改动后全部通过：

| 交接要求 | 浏览器测试（真实 helper + Core） |
|---|---|
| 第 4 步：费用行有已花（共享额度用 `sharedSpentUsd`），`withinBudget` 为 null 写"不保证够用"；警告、待核验按代码列出 | "with the helper (UX-02): after a stop, Continue the run asks Core for what is left…" |
| 第 2 步：配置指纹属于原运行身份，同样设定重存也拦下；放回原字节后成立 | "with the helper (UX-02): Continue the run after the materials changed…" |
| 第 2、3 步：配置指纹、Core 提交、runId、options 顺序；已完成位置丢失；非 `operator_stop`、退出码非 0 或未见、标记不在；unknown、无法解释的待核验、超预算；无剩余 | "(final close): a missing ledger is said and held…"（源码反例，逐条核对卡片原话） |
| 第 5 步：按续跑时仍有运行 → 不撤回不启动；标记已不在 → 不撤回不启动，再规划被拦；放回标记后，撤回途中改表单 → 撤回 1 次、启动 0 次 | "(final close, Codex's resume handover step 5): at Resume the page finds the old run exited…" |
| 所有拼出来的续跑键（门、短语、原因）中英文都有 | "every word the view uses exists in both languages" |

Codex 的反例测试（`workbench.test.mjs`、`workbench-e2e.test.mjs` 的 `confirmation binds`）和 #483 的测试隔离原样保留，在 `npm test` 中运行。
