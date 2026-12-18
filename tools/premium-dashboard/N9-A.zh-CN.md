# OBS-002 N9-A 执行归属接口

仅扩展本地 Helper，前端可并行按下列约定读取。沿用 B4/B5 的确认、路径和离线门禁。请求体不增加字段。

| 阶段 | 可用证据 | 不能推断 |
| --- | --- | --- |
| 计划 | POST /api/plan 的 planId 是一次确认凭据，绑定当前表单与快照 | 进程已启动 |
| 进程 | POST /api/run 和 GET /api/run 的 state、pid、exitCode 沿用原义 | 已进入执行器或成功提交 |
| 执行 | invocationId 非空表示 Core 通过初始账本检查、登记调用并通过该子进程的 IPC 回传 UUID，与进度 v1 共用 | 已派发 job、调用模型或完成批次 |
| 提交 | attribution.status 为 verified 时只认 records 中列出的原始记录 | 评分通过、文件已导出、后续重评也归本次 |

idle 或缺字段按未知处理。running 和 exited 均增加 invocationId（未收到为 null）和 attribution。
status 为 unknown 时 records 固定为空，禁止当作零提交。verified 的空数组表示读取时无提交，例如派发前停止或全部跳过。
运行中可继续轮询，账本忙、缺失、异常时可稍后重读。退出码非零也可能已有提交。
Helper 仅保留当前或最近由自己启动的子进程，重启后不恢复 planId。没有回执时不从进度、时间、目录或批次反推。

## 合成响应片段

```json
{"state":"running","invocationId":null,"attribution":{"status":"unknown","records":[]}}
```

```json
{"state":"exited","exitCode":1,"out":"runs/demo","batchId":"demo","invocationId":"12345678-1234-4123-8123-123456789abc","attribution":{"status":"verified","records":[{"logicalRunId":"run-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","runId":"run-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","restartOf":"run-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]}}
```

## 核对规则

以 Helper 所在工作区的 out 对应账本、batchId 和 invocationId 联合查询。按 runId 排序。
batchId 在目录间可重名。logicalRunId 仍按批次、卡、语言、对象和重复序号派生。
首条 runId 等于 logicalRunId，省略 restartOf。授权重启沿用原算法生成新 runId，restartOf 指向直接前驱。
同一记录内的重试不增加提交。停止续跑和外部 CLI 各有独立调用，不能继承之前的记录。
仅对同一输出目录和批次核对 runId，缺映射的记录一律 unknown。离线拷贝的 JSON 或进度单独不能证明归属。

Core 在 .premium.sqlite 增加调用表和原始记录归属表，和 originals 同事务提交映射。
不回填历史，不改变记录、索引、评分或计划指纹。信任本地 Core 与账本，不提供对人为篡改的密码学证明。
不增加停止、重试或启动权限。Windows PowerShell 5.1 命令不变。
