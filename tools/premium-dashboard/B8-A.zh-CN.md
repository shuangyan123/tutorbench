# OBS-002 B8-A · Claude 接口 0.1

[记录 Schema](../../docs/research-record.v0.1.schema.json) · [合成记录](../../examples/premium/research-record.v0.1.json) · [配套 B5 规格](../../examples/premium/evaluation-spec.v0.1.json)

## P-5 独立本地文件

作者用 eval- 加去掉连字符的小写随机 UUID 创建 evaluationId，另存 JSON，修改后以原文 SHA-256 区分版本。不要由历史批次生成。批次按声明顺序排列，single 单批，paired 恰好 A、B 两批，descriptive 多批无方向。设计只表达意图。每批使用 B5 编译返回的 sourceSha256，问题必须逐字一致。Core 另查文件安全 ID、唯一性、重复键、敏感字段和 256 KiB 上限。

同源 Helper 令牌与 JSON 沿用 B4。只读 POST /api/research-record 无查询参数，请求 {"source":"记录原文","out":"runs/premium"}。out 为同一账本根目录。先编译示例规格，未运行时示例响应形如

```json
{"schemaVersion":"0.1","evaluationId":"eval-18326ccd9770406491ec3937f7ee169c","recordSha256":"sha256:…","batches":[{"batchId":"spec-tiles","spec":"verified","batch":"unknown","calibration":"unlinked"}],"qualification":"unknown"}
```

400 research_request 表示非法输入，409 research_missing 表示缺构建，409 research_unavailable 表示读取失败。换文件、目录、计划或执行后撤销旧结果重新检查。历史无文件显示未知，不写回。仅本地使用，不进入 B6 外发白名单。

## P-6 每个目标批次分别声明

calibration 为 null 显示 unlinked。显式依赖填 {"batchId":"cal-tiles","batchSha256":"sha256:…"}，指纹取同一输出根 batches 下该批次 JSON 的原始 UTF-8 字节（含末尾 LF）。须与账本一致。只核对完整离线普通校准，范围严格等于目标规格的学生、推理设置、案例及学生提示、规则、语言、导师和回放材料。按 B5 编译材料可在执行前核对。校准配置从目标编译配置复制，仅改 batchId、purpose 和 kind（calibration）。重复次数、预算、面板等也须一致。复用 B6 的原始提交归属和 32 MiB 限制，逐一检查未评分位置、学生版本、提示和案例。没有对话重放或独立真实性保证。verified 只表示关联核验，unknown 缺证据，mismatch 冲突或超范围。批次核对使用账本身份，无法证明执行时使用的原始规格路径。禁止从系列、先后、名称推导。无校准结论或科研资格提升。

## P-8 通用预检

原 POST /api/plan 的 run 和 calibrate 响应新增 preflight。无需二次请求。示意

```json
{"schemaVersion":"0.1","checks":{"plan":"warning","materials":"pass","modelPins":"pass","casePins":"pass","budget":"unknown","authorization":"pass","comparison":"unknown","qualification":"unknown"}}
```

pass 仅本项满足，warning 有警告或部分检查，blocked 有阻断，unknown 无法确定。详情读原 plan 的 blockers、warnings、unchecked、budget 和 costEnvelopeUsd。模型固定仅指配置。单计划缺 B7 双侧实际证据，严格对照仍调用 compareControls。授权项只读 Helper 当前离线可运行条件。缺字段按未知，严禁据此启动、外发或判定科研有效。仍需当前 canRun、人工确认及 /api/run 一次性复核。无 P-9。
