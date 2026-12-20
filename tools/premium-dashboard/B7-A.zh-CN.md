# OBS-002 B7-A 对照计算 v1

浏览器和 Node 共用 model.js。B7 用 controlSides(views) 供选择，其他页面保留原有 setups(views)，传入两个选择的完整 views，包含错误、无评分和重复记录。不要按 scored 预筛，也不要用旧 compareSetups.changes 或 clear 推断严格状态。

```js
const M = globalThis.PremiumDashboardModel;
const evidence = new Map(entries.filter(e => e.system === "premium")
  .map(e => [e.batchId, e.eligibility.value]));
const sides = M.controlSides(views); // A、B 从 sides 选择，key 只作不透明标识
const result = M.compareControls(A.views, B.views, evidence);
const label = M.CONTROL_STATUS[result.status][lang]; // zh-CN | en
```

| status | zh-CN | en |
|---|---|---|
| single | 单变量对照 | Single variable |
| zero | 零变量 | No variable changed |
| multiple | 多变量 | Multiple variables |
| unknown | 条件未知 | Unknown conditions |
| incomparable | 不可比 | Incomparable |

- 返回 version: 1、status、changes（已确认的维度名数组）、unknown（缺项）、conflicts（冲突）。冲突优先于未知，只有完整时才能按维度数分类。禁止仅按 changes.length 判定。
- a / b 为所有输入的 summarize，另有 repeats（逐单元累计不同 runId 数超过 1 的部分）、missingScoring（无评分对象，可能与 error 等重叠）和 evidence（去重排序的原资格）。仅接受 Premium 档案的 synthetic、excluded、unknown，未提供或其他值为 unknown。资格独立于设置一致性，researchEligible 和 causal 均固定 false，不能凭此授权、升格或作因果解释。
- cells 按 cellKey 排序。每项有 cell、status（matched / only_a / only_b / unscored / unknown / conflict）及 a / b 全量统计。按案例 ID、版本、语言和内容指纹核对，任一侧无已评分记录就不进共同分母。matched 为共同已评分单元的 {cells, a, b, delta}，delta 为 B 减 A 的通过率，未知或不可比时为 null。完整分母另见顶层 a / b。按运行计权，单元内多次运行全部保留，不按位置或 repeat.index 配对。重复 runId 是冲突，不是独立重复。
- 模型维度含开发商、服务商、请求、固定和解析模型。按记录中的请求及解析身份比较，不证明后端权重一致。忽略名称和 ID 别名。策略按同一案例语言的实际系统提示指纹核验，独立策略登记指纹仅用于检查记录完整性（它含名称及版本）。参数、推理模式分开计。学生提示、响应格式、规则、协议、裁判版本、面板及评分参数是固定条件。无法证明推理条件的记录保持 unknown，不能补默认值。原生合成回放的执行证明见 R03。
- 仅供本机描述性分析。输入来自 runView，必须传入数据集的 supersededBy 映射。未载入的计划运行无法推算。合成示例可直接运行 `node --test --test-name-pattern=B7-A tools/premium-dashboard/model.test.mjs`。使用该文件的 control 工厂：

```js
const a = [control("a1"), control("a2", r => r.scorings[0].merged.verdict = "fail")];
const b = [control("b1", r => r.tutor.params.temperature = 1)];
const comparison = M.compareControls(a, b, new Map([["b1", "synthetic"]]));
// single, changes = ["tutorParams"], matched.cells = 1
// A 1/2, B 1/1, delta = 0.5, researchEligible = false
```

| cell.status | zh-CN | en |
|---|---|---|
| matched | 双侧均有评分 | Scored on both sides |
| only_a | 仅 A 侧有记录 | A only |
| only_b | 仅 B 侧有记录 | B only |
| unscored | 至少一侧无可用评分 | Missing score on either side |
| unknown | 案例条件未知 | Unknown case identity |
| conflict | 案例身份冲突 | Conflicting case identity |

## R01 · Claude 接入（#499 @ 315910e，第 8 节）

在 compare.js 中将整个 sides 函数替换为 `function sides(views) { return M().controlSides(views); }`。移除页面旧的签名匹配，保留 evidenceOf、checkResult 和独立选择重复运行的逻辑。不要把旧的页面 key 当成新选择。按批次分组，选项建议同时显示批次、供应商和模型，独立保留的记录还显示 Run ID。原先要求 Dune 跨批合入 3 条错误的断言需要按身份是否可证重写，继续断言全量记录恰好出现一次。

- 输入为同一数据集的评测视图，使用 buildDataset 去重后的 Run ID。输出沿用 key、setup、views、firstAt、lastAt、batches、attached、ambiguous。首个有评审配置的视图提供组标题，不能用组标题代替其他记录的评审配置。
- 只有同批次、同导师与学生 ID、完整模型路由、推理与请求、规则、协议、Runner 版本、同案例内容及语言、同实际提示和策略登记，且有唯一完整评审组，才能把没有评分对象的记录附入。跨批次或跨案例不推断。不同路由即使同名也分开。记录已有残缺评分对象时禁止代填。附入后 missingScoring、unknown 和各原始视图不变。
- attached 是附入记录数（已确认归组 / Assigned to setup）。无法证明时每条独立保留（归属未确认 / Unassigned），有多个候选时 ambiguous 为候选组数（多个可能配置 / Multiple possible setups）。不按位置匹配。其他页面不需要改用这个入口。

## R03 · Runner 原生回放

新评测记录在原 v5/v6 上增加可选的顶层 comparison v1。校准、请求、Run ID、评分、预算和执行许可均不变。对照结果仍为 v1。历史文件不重写。B6 按已核验的批次提交选择唯一回放格式。登记范围和混合续跑限制见 [B6-R05](B6-R05.zh-CN.md#r03-前后记录兼容)。

| 字段 | 信息边界 |
|---|---|
| actual | offline_replay 表示两个角色均由原生顺序 tape 回放，未执行模型推理（Recorded replay）。其他路径为 unknown（Actual mode unknown）。不从模型名、批次名、响应内容或费用推断。 |
| trackHash | 按案例、语言及导师从 tape 选出的整组轨道的 JSON SHA-256。逐单元核验。缺失时 replayTrack 未知，已知冲突时不可比。它验证记录中的输入身份，不是签名。 |
| tutorRequested | 一致的 Tutor 调用回执所记 reasoningSetting（Requested setting），否则 null。不能证明实际生效。 |
| studentRequested | 显式 studentInference 的 thinking 和 effort，或 v6 协议的 thinking 与空 effort。没有配置时 null。 |

前端须把真实执行、请求配置、未知三个含义分开。offline_replay 不代表 disabled/none，不能把离线单变量解释成真实模型效果。旧显式合成样例继续依赖自身记录，历史缺项保持未知。跨新旧来源缺 execution 证明时不能判单变量。证据资格继续从档案读取。

### 可复现的离线证据

Node 24 执行 `npm run build` 后运行 `node --import ./scripts/test-network-guard.mjs --test dist/tests/premium-controls.test.js`。测试使用 examples/premium 的合成卡、配置和 tape，经过 configSchema、runBatch、Session 和临时 Store，每批两个语言单元，读取落库结果后不改字段。下表是本次运行结果。

| 对照 control-a | 唯一的输入调整或组合 | 状态 | 共同单元 |
|---|---|---|---|
| control-b | 更改显示名 | zero | 2 |
| control-c | 加双语策略 | single · tutorPrompt | 2 |
| control-d | 加策略并调整生成参数 | multiple · tutorParams、tutorPrompt | 2 |
| control-e | 适配器重新构造等值回复，失去原回放绑定 | unknown · replayTrack、studentInference、tutorInference | 2 |

五批均为合成数据。通过率取自固定脚本，不衡量提示的有效性。禁止将合成演示身份套到真实记录上。
