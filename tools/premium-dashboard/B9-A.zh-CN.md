# OBS-002 B9-A · Claude 接口契约 v1（Codex 维护）

Phase A P-9 首版。仅 Local Helper，先 npm run build 再 npm run observatory。沿用 B4 的同源、X-Observatory-Token 和 application/json。以下均为 POST /api/tutor-eval/ 加操作名，禁止查询参数及额外字段。界面须展示计划并经人确认才能 run，计划和 B8 预检均不授予执行或 B6 外发权限。

## 审计与能力矩阵

| 路径 | main 376f4334 已有能力 | v1 |
|---|---|---|
| cli/tutorbench-collect | 产品 Tutor 采集并写报告和语料 | 禁止 |
| cli/tutorbench-collect-model | ExecutionPacket、生成配置、采集恢复 | 禁止 |
| runner/tutor-health-runner | vNext suite 调用 runTutorEval 后另算健康结果 | 只读旧路径 |
| cli/tutorbench-evaluate | 可选 Judge、兼容语义回放、旧结果输入 | 仅同版 RecordedTutor、无 Judge、默认评分 |
| runner/tutor-response-corpus-runner | 验证语料、可用案例按 ID 排序、显式过滤再 limit、按语料 runsPerCase 重复 | 原函数执行，runIndex 从 1 开始 |
| runner/tutor-response-corpus-resume | 解析完整结果，核对身份、选择、评分证据及非错误响应，跳过 error | 用作提交前复核，禁用续跑 |
| contracts/tutor-eval-result-validation | 校验计数、分数、Judge 证据等 | 原 v1 wrapper，另核对任务及原文 |

CLI 在 Runner 返回后一次写文件。进度不是逐任务结果检查点。拒绝 resume、unstop、模型、预算、用户指定输出和自定义评分。原 CLI 不变。旧语料未必验证 responseId，v1 额外要求所有 ID 可由 deriveTutorResponseId 重建。

## 请求和响应

plan 请求（file 是 artifacts/ 下的普通文件名，仅 ASCII 字母数字、点、下划线、短横线，以字母数字开头，后缀 .json，最大 16 MiB）

~~~json
{"file":"demo.json","caseIds":["fraction-misconception-001"],"limit":1,"attempt":1}
~~~

caseIds、limit 可省略。caseIds 为空数组时选全部可用案例，重复或不可用 ID 拒绝。limit 为正安全整数，先按 ID 排序再截取。允许 partial 语料，但选中案例须有完整的 1..runsPerCase 记录，attempt 必填正安全整数。响应节选（下文 P、H、I 代表实际返回值，禁止自行拼接）

~~~json
{"planId":"P","plan":{"protocol":"tutor-eval.offline","schemaVersion":1,"planHash":"H","judge":null,"runsPerCase":2,"output":"runs/tutor-eval/H/result.json"}}
~~~

Plan 全量 Schema（字段均必填，[评分配置](../../src/contracts/tutor-eval-scoring.ts) 和 [选择信息](../../src/contracts/tutor-response-corpus.ts) 引用现有契约）

~~~ts
type Plan = {
  schemaVersion: 1, protocol: "tutor-eval.offline", attempt: number,
  file: string, corpusId: string, corpusVersion: string, corpusSha256: string,
  datasetId: string, datasetVersion: string, datasetSha256: string,
  evaluatorVersion: string, scoring: TutorEvalScoringConfig, scoringIdentity: string,
  judge: null, selection: TutorResponseCorpusEvaluationSelection, runsPerCase: number,
  tasks: {caseId:string, caseVersion:string, runIndex:number, responseId:string, requiresJudge:boolean}[],
  planHash: string, output: string
}
~~~

语料按原始字节，数据集按加载后的 JSON，H 按上述 Plan 除 planHash、output 外的有序 JSON 取 SHA-256 小写 hex。planId 是 Helper 最近一次成功计划的一次性 UUID。run 消费后重读材料并独占创建 H 目录。相同计划不得覆盖，停止、异常或重启后检查旧目录并显式递增 attempt 重新全跑。

run 请求及响应示例

~~~json
{"planId":"P","planHash":"H","confirm":true}
{"protocol":"tutor-eval.offline","schemaVersion":1,"planHash":"H","invocationId":"I","state":"running","completed":0,"total":2,"resultSha256":null}
~~~

progress 与 stop 均提交同一身份，响应同为 Progress。轮询 progress，按 completed 读取 tasks 的已处理前缀。stop 只在任务边界生效，以终态为准。

~~~json
{"protocol":"tutor-eval.offline","planHash":"H","invocationId":"I"}
~~~

~~~ts
type Progress = {
  protocol:"tutor-eval.offline", schemaVersion:1, planHash:string, invocationId:string,
  state:"running"|"stopping"|"stopped"|"completed"|"failed",
  completed:number, total:number, resultSha256:string|null
}
~~~

I 为本次 UUID，等于 evaluation.runId。仅 completed 且账本与结果复核通过可认领文件。completed 含未评分任务。需 Judge 时 status=error、overallScore=null，保留原有确定性子项诊断，不能把空值当零或推导总分。无 Judge 需求的纯确定性任务沿用原评分。

同目录 plan.json 保存已确认计划，ledger.jsonl 记录状态快照。只查询当前 Helper 最近一次执行，重启后归属未知。缺失、截断、损坏或未提交的文件不能作完成证据。仅可信本地目录，摘要不提供签名或第三方认证。无对话、评分明细或原始错误经这些接口返回。

### 实现与使用限制

- 进程内直接调用 RecordedTutor，无模型适配器、子进程、网络请求或密钥读取。与 Premium 互斥限于同一 Helper。切换代码或重建 dist 后重启 Helper。文件名、语料内容或选择变化会产生新计划，去重仅覆盖同一 H。
- 轮询间隔建议 500 ms，可能跳过中间状态。停止响应可能已经是终态。运行期间不替换或移动输出目录。运行中进程退出可留下不完整文件，禁止仅凭路径存在展示成功。个人数据和对话可能存在于本地 result.json，禁止自动上传或纳入外发包。
- 无结果恢复权限。旧 CLI 的 --resume-evaluation 只对通过校验的结果复用合格任务，error 会重算，B9 不接受该参数。

错误体 {"error":"码"}。400 request（参数），404 plan_unknown / invocation_unknown（过期、已消费或身份不符），409 material_invalid / plan_changed / output_exists / run_busy / integrity / core_missing，500 storage。继承 Helper 通用 HTTP 错误。failed 或错误时停止自动操作，保留目录供查验。
