# OBS-002 B4-B · Core 与 Local Helper 接口

审查基线 `b46c090`。第一批集成约定，新增行为以同一 Draft PR 的实现和测试为准。
沿用 [Plan v1](../../docs/premium-plan.md)、[Progress v1](../../docs/premium-progress.md) 和本机令牌、Origin、JSON、相对路径限制。

## B4-A 接入顺序

1. GET /api/suggest 仍只返回候选路径 configs、cards、tapes、judgePrompts。浅层扫描可能漏报或误报。
2. POST /api/materials 验证指定候选（可手填，包括已保存的副本）。请求示例

   ```json
   {"configs":["examples/premium/config.json"],"cards":["examples/premium/cards"]}
   ```

   两个数组可省略，各最多 200 项。响应为 `{configs, cards, compatibility:"plan_required", qualification:"unassessed"}`。
   每项保留输入顺序和相对 path。成功配置项有 `valid:true, configSha256, config`，config 采用 workbench.js 的 readConfig 摘要（含已有 tutors 的 id、label、provider、model、version）。
   成功目录项有 `valid:true, cards:[{id,version,contentHash,rulesVersion}]`，按 lock 顺序。
   失败项只有 path 和 `valid:false`。非法请求 400，Core 读取器缺失 409。不要由目录名、模型名或结构有效性推断跨文件兼容、科研资格或授权。
3. POST /api/read-config 用 `{"path":"examples/premium/config.json"}` 取得通过 Core 检查的原配置 value 和摘要 config。用 editConfig 复制编辑，POST /api/write-config 传 `{config}` 保存新文件，取返回的 path。不得传入凭据。
4. POST /api/plan 示例

   ```json
   {"target":"run","options":[["config","examples/premium/config.json"],["cards","examples/premium/cards"],["tape","examples/premium/tape.json"],["out","runs/b4-demo"]]}
   ```

   沿用 exitCode、result、stderr、plan、coreVerified、readError、planId、planArgv。显示 blockers、warnings、unchecked 和未知费用。
   仅在 `coreVerified === true`、有 planId 且新增 `canRun === true` 时提供本机确认。任何表单变更立即清空确认，丢弃迟到响应。
5. POST /api/run 传 `{planId,target,options}`，target 和 options 使用**当前**表单生成的同序参数，不能从旧计划回填。保留旧客户端 `{planId}`，助手无法观察未提交的本地编辑。
   最新计划替换旧确认，写配置也使旧确认失效。ID 仅本次服务有效，启动一次即消费。未知或已消费 404，忙碌、参数不一致、缺验证器或不允许执行 409。
   200 running 表示子进程启动。GET /api/run 观察 exited、exitCode、stderr、result，材料或账本漂移可在子进程中拒绝，禁止自动重试。
   GET /api/progress 仍按 out、batch、from 增量读取。停止沿用 stop/unstop，恢复前重新计划并确认。CLI 独立命令没有助手确认语义。

## 能力与失败边界

|入口|读取、验证与输出|限制|
|---|---|---|
|provider.configSchema|batchId、purpose、kind、languages、repeats、maxOfflineAttempts、budgetUsd、reserveUsd、hardCapUsd、prices、tutors、student、studentInference、judgeConfigVersion、judges、alternates、syntheticJudgeRubric、servingIdentity、identityEvidence|严格结构。editConfig 仅改批次、语言、重复、三项预算、已有导师子集。写副本不覆盖原件|
|inputs.selectCards / loadCards|cards 全目录或单个 card-id。校验 lock、协议、规则、学生材料、版本和内容哈希|Phase A B-4 要求快速与完整入口，未要求任意子集。维持现有选择器，重复 card-id 在 plan 拒绝。未来如需多选，应拒绝重复和未知 ID、按 lock 顺序过滤，复用 jobs、logicalRunId 和版本绑定，另测恢复和历史身份|
|planning / batchSpec / jobs|run 或 calibrate，config、cards、tape、可选 judge-prompts、out。校准另有 student-tape 或 live-student、expectations、phase、probes、probe-id、diagnostic-budget-id、checker、calibration、report、review|按模式检查材料、面板、回放轨道、版本、预算与剩余任务。blocked 非零，partial 有未检查项，ready 也不授予权限。成本估计不保证实际费用|
|isPremiumPlan / readPlan|验证 v1 字段和内部一致性，结构无效不得启动|不读取当前磁盘。混合、外部 checker 或前序评审、账本不可用均只预览。实时流程留在既有外部授权启动器|
|runWorkbench / Store|只允许离线回放、白名单环境、网络守卫。逐任务事务、不可变记录、版本绑定、预算停止和进度流保持原义|一次只用一个执行者操作输出根。停止在任务间生效。失败可能已有提交，重新计划检查剩余位置。无 top-up、恢复许可、P1 或重新评分入口|

## 基线风险与实现

基线已有锁文件校验、既存版本绑定、事务、跳过已完成位置和并发忙碌检查。
首次运行前替换合法配置、整套卡与锁、回放或评审提示仍可能通过。Plan v1 未列全材料哈希。
账本快照没有租约。旧 ID 可重复使用，并发计划完成时共用可变计数器。缺 Core 时旧逻辑接受空验证结果。
read-config 还会返回未验证 JSON。改为严格读取，计划与实际加载的输入绑定，在首个写事务内复核账本。
不执行无法绑定的外部检查，不把完整材料放进计划、日志或发现响应。信任本地构建与工作区，禁止并发替换程序或输出目录。

### 执行确认与回归证据

助手在 plan 子进程中设置 TUTORBENCH_WORKBENCH_PLAN=1，读取仅此模式附加到标准输出的 confirmation。
摘要覆盖计划、执行输入（含卡片、规则、协议、回放哈希和探针）、评审提示哈希、解析后的 expectations 与 inflight。
沿用 Core 换行规范化。服务端保留摘要，浏览器只收到一次性 ID 和可执行标志。摘要不授予权限。
内部参数 --workbench-confirmation 紧跟 run 或 calibrate，末尾仍为 --workbench。
执行进程重算并核对摘要，直接复用这次读取的对象。写锁内复核账本逻辑投影，原来不存在的账本只接受新建空表。
不匹配时报 workbench.plan_changed，退出 1。若在取得写锁前发生竞争，可能已初始化空目录和表。
该检查限定启动边界，运行中仍按原有逐任务事务和单执行者约定工作。

在 b46c090 的实现上运行 workbench-e2e.test.mjs 的 confirmation binds 测试，改配置后执行了 4 个位置（预览 2 个）。
换回放、评审提示、合法重锁的版本或内容、改变账本，均仍执行了 2 个位置。修改参数或另存配置后也接受了旧 ID。
修复后六种磁盘变化均无进度和批次输出，两种表单变化分别返回 409 和 404。
workbench.test.mjs 覆盖并发重复启动和验证器缺失、拒绝、移除、替换。premium-planning.test.ts 覆盖写锁前插入提交。

Phase A P-8 可在此基础上另议通用预检。P-1 规格、P-2 检查、P-3 编译留给 B-5。
P-4 研究上下文、P-5 研究记录、P-6 校准关联、P-7 证据分级、P-9 其他协议计划与进度均未实现。
