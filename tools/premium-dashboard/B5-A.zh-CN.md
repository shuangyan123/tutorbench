# OBS-002 B5-A · 外部评测规格 0.1

[JSON Schema](../../docs/evaluation-spec.v0.1.schema.json) · [合成示例](../../examples/premium/evaluation-spec.v0.1.json) · [计划](../../docs/premium-plan.md) · [本机确认](B4-CORE.zh-CN.md)

## Claude 接入顺序

沿用 Helper 同源、令牌、JSON 和请求大小限制。两个 POST 的请求体都严格为 `{"source":"原始 JSON 文本"}`，UTF-8 无 BOM，最多 256 KiB，保留换行和空白，禁止重复键。不要传入凭据、私人数据或路径。请用文本节点展示内容。

1. `/api/check-spec` 仅读。200 返回 `{schemaVersion:1, valid, sourceSha256, checks, artifact:null}`。checks 按固定检查顺序列出 `{status:"ok"|"warn"|"block",code,path,suggestion}`。path 为 JSON Pointer，空串指整份文件；未知键定位父对象，避免回显私密输入。每次返回第一个阻断，修正后重查。成功示例为 ok/validated 和 warn/plan_required，后者提醒费用、条件帧、账本与科研有效性尚未确认。
2. `/api/compile-spec` 重新检查并撤销旧计划（失败也撤销）。同一响应，成功时 artifact 为 `{configPath,sourcePath,provenancePath,configSha256,target:"run",options}`。options 是有序字符串对数组，依次为 config、cards、card-id（单张时）、tape、judge-prompts（如有）。不签发 planId。检查阻断仍返回 200，外层格式错误 400/spec_request，缺构建 409/spec_missing，存储冲突或不安全 409/spec_storage。
3. 本地选择运行目录，追加一对 `["out","runs/my-eval"]`。把 target 和完整 options 交给原 /api/plan。核对 configSha256、案例和费用，按 B4 规则单独人工确认、/api/run、Progress v1、停止、重计划。编辑即撤销确认和编译引用，丢弃过期响应。规格不能确认、运行、替换命令或指定输出。检查不会撤销其他已确认的计划。

## 字段和登记

仅支持 premium.offline-replay 的 evaluation。schema 与 schemaVersion 精确匹配，所有字段必填，所有层拒绝额外字段。batchId 使用 Premium 文件安全 ID；question 写入 purpose，仅作研究问题记录。无自动结论、比较推断、学习效果判定、校准、实时调用、额外协议、自定义标准或 P-4 至 P-9。原型的 0.1-proposal、comparison、claims、primaryMetric、drafter、title 等须人工转换或移除。

materials.profile 是本机预先登记的材料包 ID。synthetic-tiles 固定对应 examples/premium。其他 ID 由维护者在 runs/workbench/profiles/<id>/ 放置已审查的 config.json、cards/（含 cards.lock.json）、tape.json 和需要时的 judge-prompts.md。登记不由导入请求完成。禁止链接和越界。三项 SHA-256 分别绑定基础配置、回放、锁文件，judgePrompts 绑定提示文件或指定基础配置已有的 fixture。材料指纹都用 UTF-8 文本 CRLF 转 LF，格式 sha256: 加 64 位小写十六进制。

cases 必须为一张或 lock 顺序的全部案例，匹配 id、version、contentHash。subjects 按指定顺序选择基础配置已有导师的唯一 id 与 pinnedVersion。学生、评审、候补、价格、推理配置和重试设置原样继承。scoring.criteria 固定 premium.default，judgeConfig 与 rulesVersion 须匹配已登记版本。languages 为不重复的 en / zh-CN，repeats 为正整数，总位置不超过 100000。budget 对应 budgetUsd、reserveUsd、hardCapUsd，精确到 nano-USD，0 ≤ reserve ≤ usd ≤ hardCap，usd > 0。模拟费用不保证够用。

## 诊断和产物

- json、version、field、unsupported、authorization、sensitive 表示解析、版本、字段、能力、越权、敏感内容错误。
- reference、drift、model、case、scoring、budget、size、replay 表示登记缺失、材料漂移、导师、案例、评分、预算、规模或回放不兼容。按 suggestion 修正，不能用替代模型或扩大范围继续。
- 构建后在仓库根执行 `node dist/src/cli/premium.js check-spec examples/premium/evaluation-spec.v0.1.json`，改用 compile-spec 即保存。与 Helper 共用响应，阻断或失败退出非零。CLI 仅读仓库内相对 JSON 文件。两个入口统一固定输出，拒绝外部 --out。
- runs/workbench/specs/<原文 SHA-256 十六进制>/ 下 source.json 原文逐字节保留，config.json 仅含严格 Premium 字段，provenance.json 为 `{schemaVersion:1,sourceSha256,configSha256,materials,options}`。只复用完全相同的文件，不覆盖，写入中断可能留部分文件。来源与批次按配置指纹和路径关联，多个规格可以产生同一配置。记录不证明作者身份或执行资格。仅限可信本地工作区，禁止并发改写登记材料和产物。
