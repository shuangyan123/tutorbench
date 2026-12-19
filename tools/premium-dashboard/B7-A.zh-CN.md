# OBS-002 B7-A 对照计算 v1

浏览器和 Node 共用 model.js。保留原有 setups(views) 供选择，传入两个选择的完整 views，包含错误、无评分和重复记录。不要按 scored 预筛，也不要用旧 compareSetups.changes 或 clear 推断严格状态。

```js
const M = globalThis.PremiumDashboardModel;
const evidence = new Map(entries.filter(e => e.system === "premium")
  .map(e => [e.batchId, e.eligibility.value]));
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
- 模型维度含开发商、服务商、请求、固定和解析模型。按记录中的请求及解析身份比较，不证明后端权重一致。忽略名称和 ID 别名。策略按同一案例语言的实际系统提示指纹核验，独立策略登记指纹仅用于检查记录完整性（它含名称及版本）。参数、推理模式分开计。学生提示、响应格式、规则、协议、裁判版本、面板及评分参数是固定条件。缺失推理信息（包括当前未记录 Tutor 思考模式的批次）保持 unknown，不能补默认值。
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
